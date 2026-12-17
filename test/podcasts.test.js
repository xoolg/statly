import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { showUrl, spotifyId, spotifyRow } from '../public/spotify.js'
import { table } from '../public/review.js'
import { stats } from '../public/data.js'
const id = 'aB'.repeat(11)
const url = 'https://creators.spotify.com/home/show/' + id
test('only a valid Spotify show ID survives local settings', () => {
  assert.equal(showUrl(spotifyId(url + '/?ignored=1#ignore')), url)
  assert.equal(spotifyId(''), '')
  assert.equal(showUrl('../other'), '')
  for (const v of [
    url.replace('https', 'http'),
    url + 'e',
    url + '/more',
    url.replace('.com', '.com.example'),
    url.replace('creators', 'user@creators'),
  ])
    assert.throws(() => spotifyId(v))
})
test('completed CSV and dashboard keep zeros and distinguish missing sources', () => {
  const a = '2025-01-01',
    b = '2025-01-31'
  const live = { start: a, end: b, count: 2, downloads: 500 }
  const d = { kind: 'libsyn', rows: [], totals: [], live }
  assert.equal(stats('libsyn', d, a, b).value, 500)
  assert.equal(stats('libsyn', d, a, a).value, null)
  assert.deepEqual(table(a, b, spotifyRow(live, 0))[24], ['Spotify', 2, 0])
  assert.deepEqual(table(a, b, spotifyRow(null, 20))[24], ['Spotify', '', 20])
  assert.deepEqual(table(a, b, spotifyRow(live, null))[24], ['Spotify', 2, ''])
})
test('Spotify reads the requested show and ignores plays, new followers and abbreviated counts', () => {
  const main = { querySelector: () => ({ innerText: 'My show', parentElement: main }) }
  let listener
  const location = new URL(url)
  const chrome = { runtime: { id: 'demo', onMessage: { addListener: (fn) => (listener = fn) } } }
  runInNewContext(readFileSync(new URL('../Statly-Podcasts/header.js', import.meta.url), 'utf8'), {
    chrome,
    location,
    document: { querySelector: () => main },
  })
  function read(text, showId = id) {
    main.innerText = 'My show\n' + text
    let result
    listener({ type: 'spotify-header', showId }, { id: 'demo' }, (r) => (result = r))
    return result
  }
  assert.equal(read('20K plays\n2 100 sledovateľov').count, 2100)
  assert.equal(read('2,200 followers').count, 2200)
  assert.equal(read('0 sledujících').count, 0)
  assert.equal(read('2,200 followers', 'z'.repeat(22)).reason, 'show')
  for (const s of ['20 plays', 'new 40 followers', '2.1K followers', '1 234 followers 42 followers'])
    assert.equal(read(s).reason, 'missing')
})
