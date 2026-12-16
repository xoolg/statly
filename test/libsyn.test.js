import { test } from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { combinedViews, downloadCount, libsynTable, libsynTotal, saveLibsyn } from '../public/libsyn.js'
import { paragraph, stats, demo } from '../public/data.js'
import { table, toCSV } from '../public/review.js'
const a = '2026-03-01',
  b = '2026-03-02',
  c = '2026-03-03'
test('Libsyn Plus table counts IAB once per day, excluding listeners, unique and summary', () => {
  const rows = libsynTable(
    'Date\tDistinct Listeners\tIAB Downloads\tUnique Downloads\nMar 2nd, 2026\t59\t1,234\t111\n03/01/2026\t0\t0\t15\nTotal\t59\t1,234\t126',
    Papa,
  )
  assert.deepEqual(rows, [
    { date: a, downloads: 0 },
    { date: b, downloads: 1234 },
  ])
  const data = saveLibsyn(null, rows)
  assert.equal(libsynTotal(data, a, b), 1234)
  assert.equal(libsynTotal(data, a, a), 0)
  assert.equal(libsynTotal(data, a, c), null)
  assert.match(paragraph('libsyn', data, a, b, true), /1 234 stažení/)
  assert.equal(libsynTotal(demo('libsyn', a, b), a, b), null)
})
test('CSV, European dates, overlapping imports and period comparison', () => {
  const data = saveLibsyn(
    null,
    libsynTable('Date,IAB Downloads,Unique Downloads\n2026-03-01,10,9\n2026-03-02,"1,012",8', Papa),
  )
  const newer = saveLibsyn(data, libsynTable('Datum;Stažení IAB\n2. 3. 2026;15', Papa))
  assert.equal(libsynTotal(newer, a, b), 25)
  assert.equal(stats('libsyn', newer, b, b).delta, 50)
})
test('Exact total can fill B33 only for the chosen dates with both contributions', () => {
  const data = saveLibsyn(null, [], { start: a, end: b, value: downloadCount('3,000') })
  assert.equal(libsynTotal(data, a, a), null)
  assert.equal(stats('libsyn', data, a, b).aggregate, true)
  assert.match(paragraph('libsyn', data, a, b, true), /3 000/)
  const sum = combinedViews(libsynTotal(data, a, b), 4000)
  assert.equal(sum, 7000)
  assert.equal(Papa.parse(toCSV(table(a, b, { B33: sum }), Papa)).data[32][1], '7000')
  for (const v of [null, undefined, -1, 2.4, '1']) assert.equal(combinedViews(3, v), null)
  assert.equal(combinedViews(0, 0), 0)
  assert.equal(combinedViews(null, 45), null)
  assert.equal(libsynTotal(saveLibsyn(data, [{ date: a, downloads: 1 }]), a, b), null)
})
test('Reject episode lists, non-IAB numbers, duplicate or invalid dates, and malformed counts', () => {
  for (const t of [
    'Date,Unique Downloads\n2026-03-01,1',
    'Date,Distinct Listeners\n2026-03-01,12',
    'Title,Date,Downloads\nA,2026-03-01,1',
    'Date,IAB\n2026-03-01,1\n2026-03-01,2',
    'Date,IAB\n2026-02-29,3',
    'Date,IAB\n2026-03-01,-1',
  ])
    assert.throws(() => libsynTable(t, Papa))
  for (const n of ['', '9.5', '-1', '1,2', '1 2', 'Infinity', '03/01/2026'])
    assert.throws(() => downloadCount(n))
})
test('Period entry preserves existing daily history and reports conflicting totals', () => {
  const daily = saveLibsyn(null, [
    { date: a, downloads: 1 },
    { date: b, downloads: 2 },
  ])
  const matching = saveLibsyn(daily, [], { start: a, end: b, value: 3 })
  assert.equal(libsynTotal(matching, a, a), 1)
  assert.throws(() => saveLibsyn(matching, [], { start: a, end: b, value: 4 }))
})

import { episodeSummary, episodeTable, saveEpisodes } from '../public/libsyn.js'
test('Episode Totals use release month, retain same-day releases, ignore overlapping window columns and deduplicate re-pastes', () => {
  const text =
    'Title\tDate\tFirst 7\tFirst 30\tFirst 90\tTotal\n' +
    'A\tDec 08, 2025\tN/A\tN/A\tN/A\t1,100\n' +
    'B\tNov 24, 2025\t1,001\tN/A\tN/A\t1,200\n' +
    'C\tNov 17, 2025\t1,010\tN/A\tN/A\t1,300\n' +
    'D\tNov 10, 2025\t1,020\t1,090\tN/A\t1,400\n' +
    'E\tNov 03, 2025\t1,030\t1,070\tN/A\t1,500'
  const groups = episodeTable(text + '\n' + text.replaceAll('\t', '\n'))
  assert.deepEqual(
    groups.map((g) => [g.rows.length, g.downloads]),
    [
      [1, 1100],
      [4, 5400],
    ],
  )
  let store = saveEpisodes(null, groups[1])
  const november = ['2025-11-01', '2025-11-30']
  assert.deepEqual(episodeSummary(store, ...november), { count: 4, downloads: 5400 })
  assert.equal(episodeSummary(store, '2025-11-01', '2025-12-01'), null)
  assert.equal(stats('libsyn', store, ...november).value, 5400)
  assert.match(paragraph('libsyn', store, ...november), /5 400/)
  store = saveEpisodes(
    store,
    episodeTable(text.replace('1,500', '1,503') + '\nF Nov 03, 2025 N/A N/A N/A 10')[1],
  )
  assert.deepEqual(episodeSummary(store, ...november), { count: 5, downloads: 5413 })
  assert.deepEqual(episodeSummary(store, '2025-11-03', '2025-11-03'), { count: 2, downloads: 1513 })
})
test('Episode Totals reject ambiguous, partial and non-IAB imports', () => {
  const line = 'A Nov 01, 2025 25 65 N/A 120'
  for (const bad of [
    'Episode Totals Unique\n' + line,
    line + '\nB Nov 04, 2025 10 30',
    line + '\n' + line.replace('120', '125'),
    line.replace('120', 'N/A'),
    'Title Date First 7 First 30 First 90 Total',
  ])
    assert.throws(() => episodeTable(bad))
})
