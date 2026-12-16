import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewStats, identify, exchange, authorization } from '../providers.js'
import { table, toCSV } from '../public/review.js'
import papa from 'papaparse'
const account = { page: '123', token: { access: 'page-example' } }
const start = '2026-11-01',
  end = '2026-11-30'
const first = Date.parse('2026-10-31T23:00:00Z'),
  last = Date.parse('2026-11-30T22:59:59Z')
const json = Response.json.bind(Response)
const linked = (id, publishedAt, attrs = {}) => ({
  id,
  author: 'urn:li:organization:123',
  lifecycleState: 'PUBLISHED',
  publishedAt,
  ...attrs,
})
const fb = (id, time) => ({ id, created_time: new Date(time).toISOString() })

test('LinkedIn author paging, deduplication, publication dates in Prague and current network size', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const u = new URL(url)
    assert.equal(u.host, 'api.linkedin.com')
    assert.ok(options.headers['LinkedIn-Version'])
    if (u.pathname.includes('/networkSizes/')) {
      assert.equal(u.searchParams.get('edgeType'), 'COMPANY_FOLLOWED_BY_MEMBER')
      return json({ firstDegreeSize: 4000 })
    }
    assert.equal(u.searchParams.get('author'), 'urn:li:organization:123')
    if (u.searchParams.get('start') === '0')
      return json({
        elements: [
          linked('a', last + 1000),
          linked('b', last),
          linked('c', last, { distribution: { feedDistribution: 'NONE' } }),
          linked('d', last, { lifecycleState: 'DRAFT' }),
          linked('e', last, { author: 'urn:li:organization:5' }),
        ],
        paging: { links: [{ rel: 'next' }] },
      })
    assert.equal(u.searchParams.get('start'), '5')
    return json({ elements: [linked('b', last), linked('f', first), linked('g', first - 1)] })
  })
  assert.deepEqual(await reviewStats('li', account, start, end), { posts: 2, followers: 4000, warnings: [] })
})
test('Facebook only published Page posts, across pages, and current followers instead of likes', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, opt) => {
    const u = new URL(url)
    assert.equal(opt.headers.Authorization, 'Bearer page-example')
    if (!u.pathname.endsWith('/published_posts')) {
      assert.equal(u.searchParams.get('fields'), 'followers_count')
      return json({ followers_count: 2000, fan_count: 123 })
    }
    if (u.searchParams.get('after')) {
      assert.ok(!u.searchParams.has('access_token'))
      return json({ data: [fb('b', last), fb('c', first), fb('d', first - 1)] })
    }
    return json({
      data: [fb('a', last + 1000), fb('b', last)],
      paging: { next: url + '&after=X&access_token=X' },
    })
  })
  assert.deepEqual(await reviewStats('fb', account, start, end), { posts: 2, followers: 2000, warnings: [] })
})
test('Partial data stays blank, genuine zero is exported and unsafe paging links are never followed', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('published_posts'))
      return json({ data: [fb('b', last)], paging: { next: 'https://example.com/next' } })
    if (url.includes('networkSizes')) return json({ error: {} }, { status: 403 })
    if (url.includes('/posts?')) return json({ elements: [] })
    return json({ followers_count: 0 })
  })
  const a = await reviewStats('fb', account, start, end)
  const b = await reviewStats('li', account, start, end)
  assert.equal(a.posts, undefined)
  assert.match(a.warnings[0], /^B27/)
  assert.equal(b.followers, undefined)
  assert.match(b.warnings[0], /^C26/)
  const csv = toCSV(
    table(start, end, { C24: 12300, B26: b.posts, C26: b.followers, B27: a.posts, C27: a.followers }),
    papa,
  )
  const rows = papa.parse(csv, { skipEmptyLines: true }).data
  assert.equal(rows.length, 37)
  assert.deepEqual(
    rows.slice(23, 27).map((r) => r.slice(1)),
    [
      ['', '12300'],
      ['', ''],
      ['0', ''],
      ['', '0'],
    ],
  )
})
test('YouTube uses the current subscriberCount even for old ranges and failed uploads', async (t) => {
  let value = '10900'
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.ok(new URL(url).searchParams.get('part').includes('statistics'))
    return json({ items: [{ statistics: { subscriberCount: value } }] })
  })
  for (const n of ['10900', '0', null, undefined, '']) {
    value = n
    const result = await reviewStats('yt', account, '2023-01-01', '2023-01-01')
    assert.equal(result.episodes, undefined)
    assert.equal(result.subscribers, n ? Number(n) : undefined)
  }
})
test('Admin login selects the two exact company pages and keeps only the Facebook Page token', async (t) => {
  const config = { client: 'sample-id', secret: 'sample-secret', target: 'demo-page' }
  for (const id of ['li', 'fb']) {
    const u = new URL(authorization(id, config.client, 'state', 'http://localhost:3210/auth/' + id))
    assert.equal(u.hostname, id === 'li' ? 'www.linkedin.com' : 'www.facebook.com')
    assert.equal(u.searchParams.get('state'), 'state')
    assert.ok(
      u.searchParams.get('scope').includes(id === 'li' ? 'r_organization_social' : 'pages_read_engagement'),
    )
  }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('access_token'))
      return json({ access_token: options.body.get('fb_exchange_token') ? 'long-user' : 'short-user' })
    if (url.includes('/me/accounts')) {
      assert.equal(options.headers.Authorization, 'Bearer long-user')
      return json({
        data: [
          { id: '333', username: 'other', access_token: 'wrong' },
          { id: '123', link: 'https://www.facebook.com/demo-page/', access_token: 'page-example' },
        ],
      })
    }
    if (url.includes('/me?'))
      return json({
        id: '123',
        username: options.headers.Authorization === 'Bearer page-example' ? 'demo-page' : 'other',
        name: 'Example Page',
      })
    assert.ok(url.includes('vanityName=demo-page'))
    return json({
      elements: [
        { id: 333, vanityName: 'other' },
        { id: 123, vanityName: 'demo-page', localizedName: 'Example Page' },
      ],
    })
  })
  const token = await exchange('fb', config, null, 'code', 'http://localhost:3210/auth/fb')
  assert.deepEqual(token, account.token)
  await assert.rejects(identify('fb', 'other', 'demo-page'))
  for (const id of ['li', 'fb'])
    assert.deepEqual(await identify(id, token.access, 'demo-page'), { page: '123', name: 'Example Page' })
})
