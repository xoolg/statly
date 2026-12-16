// Access only the tab on which the user invoked this extension. No cookies or account API.
function extractTable() {
  if (location.protocol !== 'https:' || !/(^|\.)libsyn\.com$/.test(location.hostname)) return ''
  const clean = (node) => node.innerText.replace(/\s+/g, ' ').trim()
  const tables = document.querySelectorAll('table,[role="table"],[role="grid"]')
  const candidates = []
  for (const table of tables) {
    if (!table.getClientRects().length) continue
    const rows = [...table.querySelectorAll('tr,[role="row"]')]
      .filter((r) => r.getClientRects().length)
      .map((row) =>
        [...row.querySelectorAll('th,td,[role="columnheader"],[role="cell"],[role="gridcell"]')]
          .filter((c) => c.getClientRects().length)
          .map(clean),
      )
    const header = rows.findIndex((row) => row.some((v) => /^(Date|Day)$/i.test(v)))
    if (header < 0) continue
    const cols = rows[header]
    if (cols.some((v) => /episode|title|published/i.test(v))) continue
    const date = cols.findIndex((v) => /^(Date|Day)$/i.test(v))
    let iab = cols.findIndex((v) => /^(?:Total )?IAB(?: Downloads)?$|^Downloads \(IAB\)$/i.test(v))
    if (iab < 0 && cols.some((v) => /^Distinct Listeners$/i.test(v)))
      iab = cols.findIndex((v) => /^Downloads$/i.test(v))
    if (iab < 0) continue
    const lines = []
    for (const row of rows.slice(header + 1)) {
      if (!row.length || /^totals?$/i.test(row[date])) continue
      if (!/^[a-zA-Z0-9 ,./-]{4,45}$/.test(row[date] || '') || !/^\d[\d, .]*$/.test(row[iab] || '')) return ''
      lines.push(row[date] + '\t' + row[iab])
    }
    if (lines.length) candidates.push('Date\tIAB Downloads\n' + lines.join('\n'))
  }
  return candidates.length === 1 ? candidates[0] : ''
}

const origin = 'http://localhost:3210'
async function launch(tab) {
  if (!tab.url || !/^https:\/\/([a-z0-9-]+\.)*libsyn\.com\//i.test(tab.url)) {
    await chrome.tabs.create({ url: origin + '/#libsyn-help' })
    return
  }
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractTable })
  if (!result) {
    await chrome.tabs.create({ url: origin + '/#libsyn-help' })
    return
  }
  const key = crypto.randomUUID()
  await chrome.storage.session.set({ transfer: { key, text: result, at: Date.now() } })
  await chrome.tabs.create({ url: origin + '/#libsyn-import/' + chrome.runtime.id + '/' + key })
}
chrome.action.onClicked.addListener((tab) =>
  launch(tab).catch(() => chrome.tabs.create({ url: origin + '/#libsyn-help' })),
)
chrome.runtime.onMessageExternal.addListener((message, sender, respond) => {
  if (sender.origin !== origin || sender.frameId !== 0 || message?.type !== 'statly-libsyn') return
  chrome.storage.session
    .get('transfer')
    .then(async ({ transfer }) => {
      if (!transfer || message.key !== transfer.key) return respond(null)
      await chrome.storage.session.remove('transfer')
      respond(Date.now() - transfer.at < 60000 ? transfer.text : null)
    })
    .catch(() => respond(null))
  return true
})
