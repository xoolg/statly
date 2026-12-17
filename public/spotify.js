const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9]{22}$/.test(id)
export function showUrl(id) {
  return validId(id) ? 'https://creators.spotify.com/home/show/' + id : ''
}
export function spotifyId(input) {
  const value = input.trim()
  if (!value) return ''
  try {
    const url = new URL(value)
    const parts = url.pathname.split('/')
    const id = parts[3]
    if (
      validId(id) &&
      !url.username &&
      !url.password &&
      url.origin + url.pathname.replace(/\/$/, '') === showUrl(id)
    )
      return id
  } catch {}
  throw Error('Vložte adresu pořadu ve tvaru https://creators.spotify.com/home/show/… nebo pole vymažte.')
}

export function spotifyRow(released, count) {
  const cells = {}
  if (Number.isSafeInteger(released?.count) && released.count >= 0) cells.B25 = released.count
  if (Number.isSafeInteger(count) && count >= 0) cells.C25 = count
  return cells
}
