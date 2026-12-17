if (location.origin === 'http://localhost:3210' && location.pathname.match(/^\/(index\.html)?$/)) {
  function mark() {
    // Version 2 is the local message format expected by Statly Public 1.5.
    document.documentElement.dataset.statlyLibsyn = '2'
    document.documentElement.dataset.statlySpotify = '2'
  }
  if (document.documentElement) mark()
  else {
    const observer = new MutationObserver(() => {
      if (!document.documentElement) return
      observer.disconnect()
      mark()
    })
    observer.observe(document, { childList: true })
  }

  async function send(provider, id, request) {
    if (!document.title.startsWith('Statly') || typeof id !== 'string' || id.length > 64) return
    let response
    try {
      response = await chrome.runtime.sendMessage(request)
    } catch {
      response = { reason: 'extension' }
    }
    document.dispatchEvent(
      new CustomEvent('statly:' + provider + '-result', { detail: JSON.stringify({ id, ...response }) }),
    )
  }
  document.addEventListener('statly:libsyn-query', (e) => {
    if (!document.querySelector('.review-open') || typeof e.detail !== 'string') return
    let query
    try {
      query = JSON.parse(e.detail)
    } catch {
      return
    }
    if (!query) return
    const { id, start, end } = query
    send('libsyn', id, { type: 'libsyn-episodes', start, end })
  })
  document.addEventListener('statly:spotify-query', (e) => {
    if (!document.querySelector('dialog[open] #br-spotify') || typeof e.detail !== 'string') return
    let query
    try {
      query = JSON.parse(e.detail)
    } catch {
      return
    }
    if (query) send('spotify', query.id, { type: 'spotify-refresh', showId: query.showId })
  })
}
