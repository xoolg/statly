import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { reviewStats, isPodcastTitle } from '../providers.js'
import { rollingRange, heading, table, toCSV, dailyTotal } from '../public/review.js'
import { parseCSV, days } from '../public/data.js'

const a = '2026-03-01',
  b = '2026-03-02'
test('rolling presets end yesterday and arbitrary intervals have Czech dates', () => {
  for (const n of [7, 30, 365]) {
    const [start, end] = rollingRange(n, '2024-03-01')
    assert.equal(end, '2024-02-29')
    assert.equal(days(start, end), n)
  }
  assert.equal(heading('2026-11-01', '2026-11-30'), 'LISTOPAD 1.11.2026 - 30.11.2026')
  assert.equal(heading(a, b), '1.3.2026 - 2.3.2026')
  assert.throws(() => table(b, a, {}))
})
test('CSV uses the original grid, no example numbers or invented totals, zeros are kept', () => {
  const text = toCSV(
    table(a, b, { B3: 4, C3: 2, B15: 80, B24: 1, C24: null, B32: 0, B33: 4567, B34: 150, B35: 323 }),
    Papa,
  )
  assert.ok(text.startsWith('\uFEFFBusiness Review,'))
  const rows = Papa.parse(text.trimEnd()).data
  assert.equal(rows.length, 37)
  assert.ok(rows.every((r) => r.length === 3))
  assert.deepEqual(rows[2], ['Web A', '4', '2'])
  assert.deepEqual(rows[23], ['YouTube', '1', ''])
  assert.deepEqual(rows[31], ['Vydané epizody', '0', ''])
  assert.equal(rows[32][1], '4567')
  assert.equal(rows[33][1], '150')
  assert.equal(rows[34][1], '323')
  assert.equal(rows[14][1], '')
  assert.ok(
    table(a, b, {})
      .flat()
      .every((v) => typeof v === 'string'),
  )
})
test('daily files must cover every date, and cohort metrics and samples cannot fill B35', () => {
  const source = parseCSV('tk', 'Date,Video Views\n1. marec,0\n2. marec,123', Papa, { endYear: 2026 })
  assert.equal(dailyTotal(source, 'views', a, b), 123)
  assert.equal(dailyTotal(source, 'views', a, a), 0)
  assert.equal(dailyTotal(source, 'views', a, '2026-03-03'), null)
  assert.equal(dailyTotal({ ...source, cohort: true }, 'views', a, b), null)
  assert.equal(dailyTotal({ ...source, kind: 'demo' }, 'views', a, b), null)
})
test('GA4 report queries each authorized property once and obtains period uniques', async (t) => {
  const account = {
    token: { access: 'fake' },
    properties: [{ id: 'properties/33' }, { id: 'properties/41' }],
  }
  let count = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    count++
    const query = JSON.parse(options.body)
    assert.deepEqual(query.dateRanges, [{ startDate: a, endDate: b }])
    assert.deepEqual(
      query.metrics.map((m) => m.name),
      ['sessions', 'totalUsers'],
    )
    assert.equal(query.dimensions, undefined)
    if (url.includes('41:runReport')) return Response.json({ error: 'expired' }, { status: 403 })
    return Response.json({ rows: [{ metricValues: [{ value: '50' }, { value: '12' }] }] })
  })
  const results = await reviewStats('ga', account, a, b, {
    properties: ['properties/33', 'properties/41', 'properties/33'],
  })
  assert.deepEqual(results['properties/33'], { sessions: 50, totalUsers: 12 })
  assert.ok(results['properties/41'].error)
  await assert.rejects(reviewStats('ga', account, a, b, { properties: ['properties/99'] }))
  assert.equal(count, 2)
})
const yt = { token: { access: 'fake' } }
function video(id, title, at = '2026-03-02T18:00:00Z', privacyStatus = 'public') {
  return {
    contentDetails: { videoId: id, videoPublishedAt: at },
    snippet: { title },
    status: { privacyStatus },
  }
}
function youtube(
  t,
  pages,
  views,
  dates = [
    [a, 682],
    [b, 731],
  ],
) {
  const batches = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    const { pathname, searchParams: q } = new URL(url)
    if (pathname.endsWith('/channels'))
      return Response.json({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'all' } } }] })
    if (pathname.endsWith('/playlistItems')) {
      assert.equal(q.get('playlistId'), 'all')
      const i = Number(q.get('pageToken') || 0)
      return Response.json({
        items: pages[i],
        nextPageToken: i + 1 < pages.length ? String(i + 1) : undefined,
      })
    }
    assert.equal(pathname, '/v2/reports')
    assert.equal(q.get('startDate'), a)
    assert.equal(q.get('endDate'), b)
    assert.equal(q.get('metrics'), 'views')
    if (q.get('dimensions') === 'day') return Response.json({ rows: dates })
    assert.equal(q.has('dimensions'), false)
    assert.match(q.get('filters'), /^video==/)
    const ids = q.get('filters').slice(7).split(',')
    batches.push(ids)
    const total = views(ids)
    return Response.json({ rows: total == null ? [] : [[total]] })
  })
  return batches
}
test('Podcast phrases match anywhere, including punctuation, case, variable whitespace and Unicode accents', () => {
  for (const title of [
    'Nový rozhovor (Podcast C)',
    'Podcast B | Rozhovor',
    'Speciál: Podcast A',
    'podcast   A',
    'Podcast C'.normalize('NFD'),
  ])
    assert.equal(isPodcastTitle(title), true)
  for (const title of ['Jak se máte? 🤓', 'Klip', 'Klip rozhovor', 'Videoklip', 'Bonus'])
    assert.equal(isPodcastTitle(title), false)
})
test('All uploads are classified once. Old views count but older releases do not. Playlist settings are ignored.', async (t) => {
  const shared = video('shared', 'Debata (Podcast C)')
  const previous = '2026-03-01T02:00:00Z'
  const pages = [
    [shared, video('ep2', 'Podcast B'), video('short', 'Jak se máte? 🤓')],
    [
      shared,
      video('archive', 'Podcast A', previous),
      video('oldShort', 'Interview', previous),
      video('future', 'Podcast A', '2026-03-03T22:00:00Z'),
      video('private', 'private', previous, 'private'),
    ],
  ]
  const counts = { shared: 55, ep2: 10, archive: 24, short: 2, oldShort: 17 }
  const batches = youtube(t, pages, (ids) => ids.reduce((sum, id) => sum + counts[id], 0))
  const result = await reviewStats('yt', yt, a, b, { playlists: ['legacy'] })
  assert.deepEqual(result, {
    classification: 'title',
    warnings: [],
    episodes: 2,
    podcastViews: 89,
    shorts: 19,
  })
  assert.deepEqual(batches, [
    ['shared', 'ep2', 'archive'],
    ['short', 'oldShort'],
  ])
})
test('More than 100 videos are counted without double counting. Failure in a batch leaves the affected sum absent.', async (t) => {
  const videos = Array.from({ length: 101 }, (_, i) => video('ep' + i, 'Podcast A ' + i))
  const pages = [
    videos.slice(0, 50),
    videos.slice(50, 100),
    [videos[100], videos[0], video('other', 'other')],
  ]
  let error = false
  const batches = youtube(t, pages, (ids) => (error && ids.includes('ep100') ? null : ids.length))
  const complete = await reviewStats('yt', yt, a, b)
  assert.equal(complete.episodes, 101)
  assert.equal(complete.podcastViews, 101)
  assert.equal(complete.shorts, 1)
  assert.equal(new Set(batches.flat()).size, 102)
  assert.equal(batches.flat().length, 102)
  error = true
  const partial = await reviewStats('yt', yt, a, b)
  assert.equal(partial.podcastViews, undefined)
  assert.equal(partial.shorts, 1)
  assert.match(partial.warnings[0], /B33/)
})
test('Missing YouTube dates keep counts while withholding incomplete views', async (t) => {
  youtube(t, [[video('episode', 'Podcast A')]], () => 55, [[a, 50]])
  const result = await reviewStats('yt', yt, a, b)
  assert.equal(result.episodes, 1)
  assert.equal(result.shorts, undefined)
  assert.equal(result.podcastViews, undefined)
  assert.match(result.warnings[0], /1 z 2/)
})
test('Zero matching titles yields zero Podcast views and counts all views in the other video group', async (t) => {
  youtube(t, [[video('ordinary', 'Ukázka')]], () => 99)
  const result = await reviewStats('yt', yt, a, b)
  assert.deepEqual(result, {
    classification: 'title',
    warnings: [],
    episodes: 0,
    podcastViews: 0,
    shorts: 99,
  })
})

test('Custom episode keywords are supplied per preview and leave defaults unchanged', () => {
  assert.ok(isPodcastTitle('Ep. 5 – Můj   pořad', 'jiný, MŮJ pořad'))
  assert.ok(!isPodcastTitle('Podcast', 'Můj pořad'))
  assert.ok(isPodcastTitle('Podcast'))
})
