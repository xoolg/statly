function spotifyFollowers(text) {
  const clean = String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .trim()
  const header = clean.slice(0, 240)
  const integer = (s) => {
    if (!/^([0-9]+|[0-9]{1,3}(?: [0-9]{3})+|[0-9]{1,3}(?:,[0-9]{3})+|[0-9]{1,3}(?:\.[0-9]{3})+)$/.test(s))
      return null
    const n = Number(s.replace(/[ ,.]/g, ''))
    return Number.isSafeInteger(n) ? n : null
  }
  const label = '(?:sledovatelov|sledovatelia|sledovatel|sledujicich|sledujici|followers?)'
  const matches = [
    ...header.matchAll(new RegExp('(?:^|[^0-9.,+–−-])([0-9][0-9., ]{0,24}?) *' + label + '\\b', 'g')),
  ]
  if (
    matches.length === 1 &&
    !/(new|gained|novych|novi|ziskanych) *$/.test(header.slice(0, matches[0].index).trim())
  ) {
    const n = integer(matches[0][1].trim())
    if (n !== null) return n
  }
  return null
}

// Verify the requested show from the URL and read only its visible header.
function readHeader(showId) {
  if (location.origin !== 'https://creators.spotify.com') return { reason: 'missing' }
  if (/\/(?:login|signin|sign-in)(?:\/|$)/i.test(location.pathname)) return { reason: 'signin' }
  if (!/^[a-zA-Z0-9]{22}$/.test(showId) || location.pathname.replace(/\/$/, '') !== '/home/show/' + showId)
    return { reason: 'show' }
  const main = document.querySelector('main,[role=main]') || document.body
  const heading = main.querySelector('h1,[role=heading][aria-level="1"]')
  const title = heading?.innerText.trim()
  if (!title) return { reason: 'missing' }
  for (let node = heading.parentElement; node; node = node.parentElement) {
    const text = node.innerText.trim()
    const pos = text.indexOf(title)
    if (pos >= 0) {
      const section = text.slice(pos + title.length).trim()
      const count = spotifyFollowers(section)
      if (count !== null) return { count }
      if (section.length > 240) break
    }
    if (node === main) break
  }
  return { reason: 'missing' }
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id === chrome.runtime.id && message?.type === 'spotify-header') reply(readHeader(message.showId))
})
