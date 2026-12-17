const test = require('node:test'),
  assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs')
const code = fs.readFileSync(__dirname + '/../Statly-Podcasts/worker.js', 'utf8')
function setup(sequence, { closed = false, occupied = false } = {}) {
  const tabs = [],
    removed = [],
    listeners = new Set()
  let onMessage,
    n = 0,
    now = 0
  const chrome = {
    runtime: { id: 'demo', onMessage: { addListener: (fn) => (onMessage = fn) } },
    tabs: {
      onActivated: { addListener: (fn) => listeners.add(fn), removeListener: (fn) => listeners.delete(fn) },
      create: async (options) => {
        tabs.push(options)
        return { id: 37 }
      },
      get: async (id) => {
        if (closed) throw Error('closed')
        return { id, status: 'complete', active: occupied }
      },
      remove: async (id) => {
        removed.push(id)
      },
      sendMessage: async (id, req) => {
        assert.equal(id, 37)
        assert.equal(req.type, 'spotify-header')
        const v = sequence[Math.min(n++, sequence.length - 1)]
        if (v === 'loading') throw Error('script not yet ready')
        return v
      },
    },
  }
  vm.runInNewContext(code, {
    chrome,
    URL,
    importScripts() {},
    Date: { now: () => now },
    setTimeout: (fn, delay) => {
      now += delay
      queueMicrotask(fn)
    },
  })
  function query(origin = 'http://localhost:3210') {
    return new Promise((resolve) => {
      if (
        !onMessage(
          { type: 'spotify-refresh', showId: 'A'.repeat(22) },
          { origin, frameId: 0, tab: { windowId: 45 }, id: 'demo' },
          resolve,
        )
      )
        resolve(null)
    })
  }
  return { query, removed, tabs, listeners }
}
test('opens a fresh background tab each time, waits for stable value and closes just that tab', async () => {
  const s = setup([
    'loading',
    { reason: 'missing' },
    { count: 0 },
    { count: 2100 },
    { count: 2100 },
    { count: 2150 },
  ])
  assert.equal((await s.query()).count, 2100)
  assert.equal((await s.query()).count, 2150)
  assert.equal(s.tabs.length, 2)
  assert.equal(s.tabs[0].active, false)
  assert.equal(s.tabs[0].windowId, 45)
  assert.equal(new URL(s.tabs[0].url).origin, 'https://creators.spotify.com')
  assert.deepEqual(s.removed, [37, 37])
  assert.equal(s.listeners.size, 0)
})
test('concurrent reads share one temporary tab, no other origin can trigger reads', async () => {
  const s = setup([{ count: 0 }])
  assert.equal(await s.query('https://unrelated.example'), null)
  assert.equal(s.tabs.length, 0)
  const r = await Promise.all([s.query(), s.query()])
  assert.deepEqual(
    r.map((x) => x.count),
    [0, 0],
  )
  assert.equal(s.tabs.length, 1)
})
test('never close a tab the user took over and never use a stale value', async () => {
  const s = setup([{ reason: 'signin' }], { occupied: true })
  assert.equal((await s.query()).reason, 'signin')
  assert.deepEqual(s.removed, [])
  for (const reason of ['missing', 'show', 'signin']) {
    const t = setup([{ reason }])
    assert.equal((await t.query()).reason, reason)
    assert.deepEqual(t.removed, [37])
  }
  assert.equal((await setup([], { closed: true }).query()).reason, 'closed')
})
