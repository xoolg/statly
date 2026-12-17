import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

test('OAuth, account isolation and all analytics requests with simulated providers', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'statly-'))
  process.env.DATA_DIR = dir
  const origin = (process.env.APP_URL = 'https://statly.example')
  const { app } = await import('../server.js')
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const local = 'http://127.0.0.1:' + server.address().port
  t.after(() => {
    server.close()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  const client = globalThis.fetch
  let cookie = ''
  const call = async (url, body, session = cookie) =>
    client(local + url, {
      redirect: 'manual',
      headers: { origin, cookie: session, 'content-type': 'application/json' },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    })
  const res = await call('/api/status')
  cookie = res.headers.get('set-cookie').split(';')[0]
  assert.match(cookie, /^__Host-statly-public=/)
  const json = Response.json.bind(Response)
  const video = {
    id: 'a',
    create_time: Date.parse('2026-03-01') / 1000,
    view_count: 60,
    like_count: 22,
    comment_count: 14,
    share_count: 9,
  }
  let refresh = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('/token')) {
      assert.equal(options.body.get('client_secret'), 'mock-secret')
      if (options.body.get('grant_type') === 'refresh_token') refresh++
      return json({ access_token: 'mock-token', refresh_token: 'mock-refresh', expires_in: 30 })
    }
    assert.equal(options.headers.Authorization, 'Bearer mock-token')
    if (url.includes('/accountSummaries'))
      return json({
        accountSummaries: [
          {
            propertySummaries: [
              { property: 'properties/123', displayName: 'Web' },
              { property: 'properties/124', displayName: 'Web 2' },
            ],
          },
        ],
      })
    if (url.includes('properties/123:runReport') && !JSON.parse(options.body).dimensions)
      return json({ rows: [{ metricValues: [{ value: '42' }, { value: '37' }] }] })
    if (url.includes('/playlistItems?'))
      return json({
        items: [
          {
            contentDetails: { videoId: 'one', videoPublishedAt: '2026-03-01T18:00:00Z' },
            snippet: { title: 'Podcast A' },
            status: { privacyStatus: 'public' },
          },
        ],
      })
    if (url.includes('/channels?part=id&mine=true')) return json({ items: [{ id: 'demo-channel' }] })
    if (
      url.includes('/v2/reports?') &&
      new URL(url).searchParams.get('metrics') === 'subscribersGained,subscribersLost'
    )
      return json({ rows: [['2026-03-02', 16, 3]] })
    if (url.includes('/channels?part=contentDetails'))
      return json({
        items: [
          {
            id: 'demo-channel',
            contentDetails: { relatedPlaylists: { uploads: 'all' } },
          },
        ],
      })
    if (url.includes('/v2/reports?') && new URL(url).searchParams.get('metrics') === 'views') {
      return json({
        rows: new URL(url).searchParams.has('filters')
          ? [[90]]
          : [
              ['2026-03-01', 50],
              ['2026-03-02', 40],
            ],
      })
    }
    if (url.includes('properties/123:runReport'))
      return json({
        rows: [
          {
            dimensionValues: [{ value: '20260301' }],
            metricValues: ['42', '70', '25', '10'].map((value) => ({ value })),
          },
        ],
      })
    if (url.includes('/channels?')) return json({ items: [{ snippet: { title: 'Channel' } }] })
    if (url.includes('/v2/reports?')) return json({ rows: [['2026-03-01', 345, 28, 5, 2, 9]] })
    if (url.includes('/user/info/'))
      return json({ data: { user: { display_name: 'Account', follower_count: 103 } } })
    if (url.includes('/video/list/')) {
      const secondPage = JSON.parse(options.body).cursor === 12345
      return json({
        data: {
          videos: secondPage ? [video, { ...video, id: 'b' }] : [video],
          has_more: !secondPage,
          cursor: 12345,
        },
        error: { code: 'ok' },
      })
    }
    throw Error('unexpected URL ' + url)
  })
  for (const id of ['ga', 'yt', 'tk']) {
    const c = await call('/api/connect/' + id, { client: 'mock-id', secret: 'mock-secret' })
    const auth = new URL((await c.json()).url)
    assert.equal(auth.searchParams.get('redirect_uri'), origin + '/auth/' + id)
    assert.ok(!auth.href.includes('mock-secret'))
    const bad = await call('/auth/' + id + '?state=bad&code=x')
    assert.match(bad.headers.get('location'), /error/)
    const good = await call('/auth/' + id + '?state=' + auth.searchParams.get('state') + '&code=x')
    assert.match(good.headers.get('location'), /connected=/)
    if (id === 'ga')
      assert.equal((await call('/api/property/ga', { property: 'properties/123' })).status, 200)
    const result = await (await call('/api/scan/' + id, { start: '2026-03-01', end: '2026-03-02' })).json()
    assert.equal(result.rows[0].date, '2026-03-01')
    assert.equal(result.rows[0].views, { ga: 70, yt: 345, tk: 120 }[id])
    if (id === 'tk') assert.equal(result.cohort, true)
    const range = { start: '2026-03-01', end: '2026-03-02' }
    if (id === 'ga') {
      const exportData = await (
        await call('/api/review/ga', { ...range, properties: ['properties/123'] })
      ).json()
      assert.deepEqual(exportData['properties/123'], { sessions: 42, totalUsers: 37 })
    }
    if (id === 'yt') {
      const report = await (await call('/api/review/yt', range)).json()
      assert.deepEqual(report, {
        classification: 'title',
        channelId: 'demo-channel',
        warnings: [],
        episodes: 1,
        podcastViews: 90,
        shorts: 0,
      })
      const balance = await (
        await call('/api/review/yt', {
          ...range,
          subscriberAnchor: { channelId: report.channelId, date: range.start, count: 100 },
        })
      ).json()
      assert.deepEqual(balance, { channelId: report.channelId, date: range.end, count: 113 })
    }
    assert.equal((await (await call('/api/status', null, '')).json())[id].name, undefined)
    assert.ok(!(await (await call('/api/status')).text()).includes('mock-secret'))
    const disk = fs.readFileSync(path.join(dir, fs.readdirSync(dir)[0]))
    assert.ok(!disk.includes('mock-token') && !disk.includes('mock-secret'))
    assert.equal((await call('/api/disconnect/' + id, {})).status, 200)
    assert.equal((await (await call('/api/status')).json())[id].name, undefined)
  }
  assert.equal(refresh, 6)
})

test('Social connections are independent and tokens stay on the server', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'statly-social-'))
  process.env.DATA_DIR = dir
  const origin = (process.env.APP_URL = 'http://localhost:3210')
  const { app } = await import('../server.js?social')
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const local = 'http://127.0.0.1:' + server.address().port
  t.after(() => {
    server.close()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  const client = globalThis.fetch
  let cookie = ''
  const call = (path, body) =>
    client(local + path, {
      redirect: 'manual',
      headers: { cookie, origin, 'content-type': 'application/json' },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    })
  cookie = (await call('/api/status')).headers.get('set-cookie').split(';')[0]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/accessToken'))
      return Response.json({ access_token: 'linkedin-sample', expires_in: 3600 })
    if (url.includes('organizations?'))
      return Response.json({ elements: [{ vanityName: 'demo-page', id: 42 }] })
    if (url.includes('/me?')) return Response.json({ id: '73', username: 'demo-page' })
    if (url.includes('networkSizes/')) return Response.json({ firstDegreeSize: 123 })
    if (url.includes('/posts?')) return Response.json({ elements: [] })
    assert.equal(options.headers.Authorization, 'Bearer facebook-sample')
    if (url.includes('published_posts')) return Response.json({ data: [] })
    return Response.json({ followers_count: 456 })
  })
  const { url } = await (
    await call('/api/connect/li', { client: 'sample', secret: 'example-secret', target: 'demo-page' })
  ).json()
  const state = new URL(url).searchParams.get('state')
  const callback = await call('/auth/li?code=test&state=' + state)
  assert.match(callback.headers.get('location'), /connected=li/)
  assert.equal(
    (await call('/api/page-token/fb', { access: 'facebook-sample', target: 'demo-page' })).status,
    200,
  )
  const status = await (await call('/api/status')).text()
  assert.doesNotMatch(status, /example-secret|facebook-sample|linkedin-sample/)
  for (const [id, n] of [
    ['li', 123],
    ['fb', 456],
  ]) {
    const report = await (await call('/api/review/' + id, { start: '2026-03-01', end: '2026-03-02' })).json()
    assert.deepEqual(report, { posts: 0, followers: n, warnings: [] })
    assert.equal((await call('/api/disconnect/' + id, {})).status, 200)
  }
})
