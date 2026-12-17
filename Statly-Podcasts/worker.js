// Retain the toolbar's existing user-initiated daily import.
importScripts('import.js')
const statsURL = 'https://five.libsyn.com/show/stats'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const scans = new Map()
function validDay(s) {
  return (
    typeof s === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  )
}
// Each request can open only its provider's fixed URL. The two tabs have independent lifetimes.
async function withTab(windowId, url, read) {
  const temp = await chrome.tabs.create({ url, active: false, windowId })
  let taken = false
  const keep = ({ tabId }) => {
    if (tabId === temp.id) taken = true
  }
  chrome.tabs.onActivated.addListener(keep)
  try {
    return await read(temp.id, () => taken)
  } finally {
    const tab = await chrome.tabs.get(temp.id).catch(() => null)
    chrome.tabs.onActivated.removeListener(keep)
    if (tab && !tab.active && !tab.pinned && !taken) await chrome.tabs.remove(temp.id).catch(() => {})
  }
}
async function libsyn(tabId, isTaken, start, end) {
  let last = 'timeout',
    deadline = Date.now() + 24000
  const limit = Date.now() + 100000
  while (Date.now() < Math.min(deadline, limit)) {
    await sleep(450)
    const tab = await chrome.tabs.get(tabId).catch(() => null)
    if (!tab) return { reason: 'closed' }
    if (isTaken() || tab.active) return { reason: 'taken' }
    if (tab.status !== 'complete') continue
    const result = await chrome.tabs
      .sendMessage(tabId, { type: 'libsyn-step', start, end }, { frameId: 0 })
      .catch(() => null)
    if (!result) {
      last = 'signin'
      continue
    }
    if (result.done) {
      if (![result.downloads, result.count].every((v) => Number.isSafeInteger(v) && v >= 0))
        return { reason: 'invalid' }
      return { start, end, count: result.count, downloads: result.downloads }
    }
    if (result.failed) return { reason: result.reason }
    if (result.next) deadline = Date.now() + 15000
    last = result.reason || 'timeout'
  }
  return { reason: last }
}
async function spotify(tabId, showId) {
  let candidate,
    reason = 'timeout'
  const deadline = Date.now() + 20000
  while (Date.now() < deadline) {
    await sleep(500)
    const tab = await chrome.tabs.get(tabId).catch(() => null)
    if (!tab) return { reason: 'closed' }
    if (tab.status !== 'complete') {
      candidate = undefined
      continue
    }
    const result = await chrome.tabs
      .sendMessage(tabId, { type: 'spotify-header', showId }, { frameId: 0 })
      .catch(() => null)
    if (!result) {
      if (reason === 'signin' && Date.now() > deadline - 15500) return { reason: 'signin' }
      reason = 'signin'
      candidate = undefined
      continue
    }
    if (result.reason === 'signin') return { reason: 'signin' }
    if (Number.isSafeInteger(result.count) && result.count >= 0) {
      if (candidate === result.count) return { count: candidate }
      candidate = result.count
    } else {
      candidate = undefined
      reason = result.reason || 'missing'
    }
  }
  return { reason }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (
    sender.id !== chrome.runtime.id ||
    sender.origin !== 'http://localhost:3210' ||
    sender.frameId !== 0 ||
    !sender.tab
  )
    return
  const { windowId } = sender.tab
  let key, run
  if (message?.type === 'spotify-refresh') {
    const { showId } = message
    if (typeof showId !== 'string' || !/^[a-zA-Z0-9]{22}$/.test(showId)) {
      reply({ reason: 'show' })
      return
    }
    const home = 'https://creators.spotify.com/home/show/' + showId
    key = ['spotify', windowId, showId].join('/')
    run = () => withTab(windowId, home, (tabId) => spotify(tabId, showId))
  } else if (message?.type === 'libsyn-episodes') {
    const { start, end } = message
    if (
      !validDay(start) ||
      !validDay(end) ||
      start > end ||
      Date.parse(end) - Date.parse(start) > 365 * 86400000
    ) {
      reply({ reason: 'range' })
      return
    }
    key = ['libsyn', windowId, start, end].join('/')
    run = () => withTab(windowId, statsURL, (tabId, isTaken) => libsyn(tabId, isTaken, start, end))
  } else return
  if (!scans.has(key)) {
    scans.set(
      key,
      run()
        .catch(() => ({ reason: 'extension' }))
        .finally(() => scans.delete(key)),
    )
  }
  scans.get(key).then(reply)
  return true
})
