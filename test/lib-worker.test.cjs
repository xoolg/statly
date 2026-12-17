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
        assert.equal(req.type, 'libsyn-step')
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
    Date: class extends Date {
      static now() {
        return now
      }
    },
    setTimeout: (fn, delay) => {
      now += delay
      queueMicrotask(fn)
    },
  })
  function query(origin = 'http://localhost:3210') {
    return new Promise((resolve) => {
      if (
        !onMessage(
          { type: 'libsyn-episodes', start: '2025-11-01', end: '2025-11-30' },
          { origin, frameId: 0, tab: { windowId: 45 }, id: 'demo' },
          resolve,
        )
      )
        resolve(null)
    })
  }
  return { query, removed, tabs, listeners }
}
test('reads the temporary tab in the background, coalesces overlapping calls and then rescans', async () => {
  const s = setup([
    'loading',
    { reason: 'missing' },
    { next: true },
    { done: true, count: 4, downloads: 800 },
  ])
  const values = await Promise.all([s.query(), s.query()])
  assert.equal(s.tabs.length, 1)
  assert.equal(s.tabs[0].url, 'https://five.libsyn.com/show/stats')
  assert.equal(s.tabs[0].active, false)
  assert.equal(s.tabs[0].windowId, 45)
  for (const v of values)
    assert.deepEqual({ ...v }, { count: 4, downloads: 800, start: '2025-11-01', end: '2025-11-30' })
  assert.deepEqual(s.removed, [37])
  assert.equal(s.listeners.size, 0)
  await s.query()
  assert.equal(s.tabs.length, 2)
})
test('unrelated origins cannot open a tab or access results', async () => {
  const s = setup([])
  assert.equal(await s.query('http://localhost:3211'), null)
  assert.equal(s.tabs.length, 0)
})
test('never closes a tab in use or reports partial counts', async () => {
  for (const reason of ['taken', 'closed']) {
    const s = setup([], { occupied: reason === 'taken', closed: reason === 'closed' })
    assert.equal((await s.query()).reason, reason)
    assert.equal(s.removed.length, 0)
  }
  for (const reason of ['pagination', 'invalid', 'order', 'iab']) {
    const s = setup([{ reason, count: 1, downloads: 10 }])
    assert.deepEqual({ ...(await s.query()) }, { reason })
    assert.deepEqual(s.removed, [37])
  }
})
test('zeroes are distinct from errors, a redirect to login cannot produce a count', async () => {
  assert.equal((await setup([{ done: true, count: 0, downloads: 0 }]).query()).count, 0)
  assert.equal((await setup(['loading']).query()).reason, 'signin')
  assert.equal((await setup([{ done: true, count: -1, downloads: 0 }]).query()).reason, 'invalid')
})
