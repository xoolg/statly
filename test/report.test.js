import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { parseCSV, stats, paragraph, days, demo } from '../public/data.js'
const start = '2026-03-01',
  end = '2026-03-02'

test('Czech, English, BOMs, dates, GA metadata and total rows', () => {
  const ga = parseCSV(
    'ga',
    '\ufeff# GA4\nDatum;Návštěvy;Noví uživatelé;Relace s interakcí\n1. 3. 2026;1 200;300;600\n20260302;800;150;200\nCelkem;2000;450;800',
    Papa,
  )
  assert.equal(stats('ga', ga, start, end).value, 2000)
  assert.match(paragraph('ga', ga, start, end), /40 %/)
  const yt = parseCSV(
    'yt',
    'Date,Views,Watch time (hours),Subscribers\n2026-03-01,"1,250",1.25,4\n2026-03-02,5,0.5,-1',
    Papa,
  )
  assert.equal(stats('yt', yt, start, end).value, 1255)
  assert.match(paragraph('yt', yt, start, end), /1 hodinu a 45 minut.+zvýšil o 3/)
  const tk = parseCSV('tk', 'Date,Video views,Likes,Comments,Shares\n03/01/2026,16,6,2,1', Papa)
  assert.equal(stats('tk', tk, start, end).value, 16)
})
test('missing days, missing comparison and zero base are explicit', () => {
  const d = { rows: [{ date: start, views: 4 }] }
  assert.equal(stats('yt', d, start, end).delta, null)
  assert.match(paragraph('yt', d, start, end), /1 z 2/)
  d.rows.push({ date: end, views: 0 }, { date: '2026-02-28', views: 0 }, { date: '2026-02-27', views: 0 })
  assert.equal(stats('yt', d, start, end).delta, null)
  d.rows.at(-1).views = 8
  assert.equal(stats('yt', d, start, end).delta, -50)
  d.cohort = true
  assert.equal(stats('tk', d, start, end).delta, null)
})
test('rejects invalid input and duplicates without double counting', () => {
  for (const body of ['2026-02-30,4', '2026-03-01,abc', '2026-03-01,3\n2026-03-01,2', '2026-03-01,-5']) {
    assert.throws(() => parseCSV('yt', 'Date,Views\n' + body, Papa))
  }
})
test('calendar length and demo comparisons', () => {
  assert.equal(days('2024-02-28', '2024-03-01'), 3)
  const d = demo('ga', start, '2026-03-30')
  assert.equal(stats('ga', d, start, '2026-03-30').value, 12000)
  assert.match(paragraph('ga', d, start, '2026-03-30'), /20 %/)
})

test('TikTok Studio UTF-8 overview with Slovak dates, year rollover and signed comments', () => {
  const csv =
    '\ufeff"Date","Video Views","Profile Views","Likes","Comments","Shares"\r\n"31. december","100","9","4","-2","3"\r\n"1. január","60","2","1","7","0"'
  const d = parseCSV('tk', csv, Papa, { today: '2026-03-03' })
  assert.equal(d.endYear, 2026)
  assert.deepEqual(
    d.rows.map((r) => r.date),
    ['2025-12-31', '2026-01-01'],
  )
  const s = stats('tk', d, '2025-12-31', '2026-01-01')
  assert.equal(s.value, 160)
  assert.equal(s.sum('comments'), 5)
  assert.equal(s.sum('profileViews'), 11)
  const report = paragraph('tk', d, '2025-12-31', '2026-01-01')
  assert.match(report, /11 zobrazení profilu/)
  assert.match(report, /5 včetně záporných/)
  const historical = parseCSV('tk', csv, Papa, { today: '2026-03-03', endYear: 2023 })
  assert.equal(historical.rows[0].date, '2022-12-31')
})
test('TikTok year inference works in both directions and checks leap days', () => {
  const read = (rows, opts = {}) =>
    parseCSV('tk', 'Date,Video Views\n' + rows, Papa, { today: '2026-01-03', ...opts })
  assert.equal(read('14. december,7').endYear, 2025)
  assert.deepEqual(
    read('Jan 1,3\n31. prosince,4').rows.map((r) => r.date),
    ['2025-12-31', '2026-01-01'],
  )
  assert.equal(read('29. február,8').rows[0].date, '2024-02-29')
  assert.throws(() => read('29. február,8', { endYear: 2025 }))
  assert.throws(() => read('1. máj,4\n1. máj,8'))
  assert.throws(() => read('1. máj,-4'))
  assert.throws(() => read('31. apríl,8'))
  assert.equal(read('2025-01-02,4').endYear, undefined)
})

test('Fresh 30-day sample uses fictional round totals', () => {
  for (const [id, total] of Object.entries({ ga: 12000, yt: 24000, tk: 36000, libsyn: 3000 })) {
    const source = demo(id, '2025-01-01', '2025-01-30')
    assert.equal(source.kind, 'demo')
    assert.equal(
      source.rows.slice(-30).reduce((n, r) => n + (r.sessions ?? r.views ?? r.downloads), 0),
      total,
    )
  }
})
