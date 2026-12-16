// Libsyn Plus exposes the table in Stats → Total Daily Downloads → IAB.
const canonical = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]/g, '')
export function downloadCount(s) {
  const v = String(s).trim()
  if (!/^(?:\d+|\d{1,3}(?:[, .\u00a0\u202f]\d{3})+)$/.test(v))
    throw Error('Zadejte celý nezáporný počet stažení IAB.')
  const n = Number(v.replace(/\D/g, ''))
  if (!Number.isSafeInteger(n)) throw Error('Příliš vysoký počet stažení.')
  return n
}
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
function libsynDate(s) {
  const text = String(s)
    .trim()
    .toLowerCase()
    .replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/, '')
  const iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/)
  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  const eu = text.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/)
  const name = text.match(/^([a-z]+)\s+(\d{1,2})(?:th|st|nd|rd)?,?\s+(\d{4})$/)
  const rev = text.match(/^(\d{1,2})\s+([a-z]+),?\s+(\d{4})$/)
  const parts = iso
    ? iso.slice(1)
    : us
      ? [us[3], us[1], us[2]]
      : eu
        ? [eu[3], eu[2], eu[1]]
        : name
          ? [name[3], months.indexOf(name[1].slice(0, 3)) + 1, name[2]]
          : rev
            ? [rev[3], months.indexOf(rev[2].slice(0, 3)) + 1, rev[1]]
            : null
  if (!parts) return null
  const d = parts.map((x) => String(x).padStart(2, '0')).join('-')
  if (
    !Number.isFinite(Date.parse(d)) ||
    new Date(d).toISOString().slice(0, 10) !== d ||
    d < '2000-01-01' ||
    d > new Date().toLocaleDateString('sv-SE')
  )
    return null
  return d
}
export function libsynTable(raw, papa) {
  const text = raw.replace(/^\uFEFF/, '').trim()
  if (!text || text.length > 4000000) throw Error('Vložte denní tabulku z Libsyn včetně záhlaví.')
  const delimiter = text.includes('\t') ? '\t' : text.includes(';') ? ';' : ','
  const { data, errors } = papa.parse(text, { delimiter, skipEmptyLines: 'greedy' })
  if (errors.length) throw Error('Nepodařilo se rozpoznat sloupce tabulky.')
  const dateCols = ['date', 'day', 'datum', 'den', 'dateutc', 'dateest', 'dateedt']
  const header = data.findIndex((row) => row.some((v) => dateCols.includes(canonical(v))))
  const head = header < 0 ? [] : data[header].map(canonical)
  const dateIndex = header < 0 ? 0 : head.findIndex((h) => dateCols.includes(h))
  let valueIndex = head.findIndex((h) =>
    [
      'iab',
      'iabdownloads',
      'downloadsiab',
      'iabstazeni',
      'stazeniiab',
      'totaldownloadsiab',
      'totaliabdownloads',
      'iabdownload',
    ].includes(h),
  )
  if (
    head.some((h) =>
      ['episodetitle', 'title', 'episode', 'releasedate', 'publishdate', 'episodeid'].includes(h),
    )
  )
    throw Error('Použijte Total Daily Downloads za celý podcast, nikoli tabulku epizod.')
  if (valueIndex < 0) {
    if (head.some((h) => /unique|unikatni/.test(h)) || /unique downloads/i.test(text))
      throw Error('Přepněte v Libsyn na IAB. Údaj Unique Downloads se nepoužívá.')
    valueIndex =
      header < 0
        ? 1
        : head.findIndex((h) => ['downloads', 'totaldownloads', 'dailydownloads', 'stazeni'].includes(h))
  }
  if (valueIndex < 0) throw Error('Chybí sloupec IAB Downloads. Zkopírujte tabulku včetně záhlaví.')
  const rows = new Map()
  for (const row of data.slice(header + 1)) {
    const rawDate = row[dateIndex]
    if (['total', 'celkem', 'totals', 'grandtotal', 'totaldownloads'].includes(canonical(rawDate))) continue
    if (row.length !== (header < 0 ? 2 : head.length))
      throw Error('Zkopírujte všechny sloupce včetně záhlaví nebo jen datum a stažení IAB.')
    const date = libsynDate(rawDate)
    if (!date)
      throw Error(
        'Neplatné datum „' +
          String(rawDate).slice(0, 36) +
          '“. Použijte denní tabulku s rokem, např. 2026-11-01.',
      )
    if (rows.has(date)) throw Error('Duplicitní datum ' + date + '. Použijte tabulku Daily za celý podcast.')
    rows.set(date, { date, downloads: downloadCount(row[valueIndex]) })
  }
  if (!rows.size) throw Error('Tabulka neobsahuje denní hodnoty IAB.')
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date))
}
export function libsynTotal(source, a, b) {
  if (!source || source.kind !== 'libsyn') return null
  const exact = source.totals.find((t) => t.start === a && t.end === b)
  if (exact) return exact.value
  const rows = source.rows.filter((r) => r.date >= a && r.date <= b)
  if (
    rows.length !== 1 + (Date.parse(b) - Date.parse(a)) / 86400000 ||
    new Set(rows.map((r) => r.date)).size !== rows.length
  )
    return null
  const value = rows.reduce((n, r) => n + r.downloads, 0)
  return Number.isSafeInteger(value) ? value : null
}
export function saveLibsyn(old, rows, periodTotal = null) {
  let totals = old?.totals || []
  const byDay = new Map((old?.rows || []).map((r) => [r.date, r]))
  if (periodTotal) {
    const { start, end } = periodTotal
    totals = totals.filter((t) => t.start !== start || t.end !== end)
    const recorded = libsynTotal({ kind: 'libsyn', totals: [], rows: [...byDay.values()] }, start, end)
    if (recorded != null && recorded !== periodTotal.value)
      throw Error(
        'Součet se liší od úplných denních údajů. Zkontrolujte období a případně nahrajte opravenou tabulku.',
      )
    totals.push(periodTotal)
  } else {
    for (const r of rows) byDay.set(r.date, r)
    totals = totals.filter((t) => !rows.some((r) => r.date >= t.start && r.date <= t.end))
  }
  return {
    ...old,
    kind: 'libsyn',
    rows: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
    totals,
  }
}
export function combinedViews(downloads, views) {
  if (![downloads, views].every((v) => Number.isSafeInteger(v) && v >= 0)) return null
  return Number.isSafeInteger(downloads + views) ? downloads + views : null
}

// Episode Totals is a release-date report. Each value is the cumulative Total
// captured at import, never the sum of the overlapping First 7/30/90 columns.
export function episodeTable(raw) {
  const text = raw
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
  if (!text || text.length > 1000000) throw Error('Vložte tabulku Episode Totals z Libsyn.')
  if (/episode\s+totals\s*unique|unique downloads/i.test(text)) throw Error('Přepněte tabulku na IAB.')
  const cleaned = text
    .replace(/\btitle\s+date\s+first\s*7\s+first\s*30\s+first\s*90\s+total\b/gi, '\n')
    .replace(
      /(?:episode\s+totals\s*(?:iab)?|^\s*search\s*$|^\s*previous\s+\d+\s+of\s+\d+\s+next\s*$)/gim,
      '\n',
    )
    .replace(/\s+/g, ' ')
    .trim()
  const datePattern =
    '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\s+\\d{1,2},?\\s+\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}/\\d{4}'
  const value = '(?:N/A|[–—-]|\\d[\\d,]*)'
  const pattern = new RegExp(
    '(?:^|\\s)(' +
      datePattern +
      ')\\s+' +
      value +
      '\\s+' +
      value +
      '\\s+' +
      value +
      '\\s+(' +
      value +
      ')(?=\\s|$)',
    'gi',
  )
  const rows = new Map()
  let offset = 0
  for (const match of cleaned.matchAll(pattern)) {
    const title = cleaned.slice(offset, match.index).trim()
    if (!title || new RegExp('(?:^|\\s)(' + datePattern + ')\\s+' + value + '(?:\\s|$)', 'i').test(title))
      throw Error('Chybí část řádku. Zkopírujte všechny sloupce od Title po Total.')
    const date = libsynDate(match[1])
    if (!date) throw Error('Zkontrolujte datum vydání ' + match[1] + '.')
    if (!/^\d/.test(match[2])) throw Error('U některého dílu chybí hodnota Total.')
    const downloads = downloadCount(match[2])
    const key = date + ' ' + title
    if (rows.has(key) && rows.get(key).downloads !== downloads)
      throw Error('Jeden díl má dvě různé hodnoty Total. Zkopírujte jen aktuální řádek.')
    rows.set(key, { date, title, downloads })
    offset = match.index + match[0].length
  }
  if (!rows.size || cleaned.slice(offset).trim())
    throw Error('Zkopírujte řádky z Episode Totals včetně názvu, data a všech čtyř číselných sloupců.')
  const groups = new Map()
  for (const row of rows.values()) {
    const key = row.date.slice(0, 7)
    if (!groups.has(key)) groups.set(key, { key, rows: [], downloads: 0 })
    const group = groups.get(key)
    group.rows.push(row)
    group.downloads += row.downloads
    if (!Number.isSafeInteger(group.downloads)) throw Error('Součet je příliš vysoký.')
  }
  return [...groups.values()].sort((a, b) => b.key.localeCompare(a.key))
}
export function episodeRange(key, today = new Date().toLocaleDateString('sv-SE')) {
  const [year, month] = key.split('-').map(Number)
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
  return { start: key + '-01', end: end > today ? today : end }
}
export function saveEpisodes(old, group) {
  const last = episodeRange(group.key)
  const batches = { ...old?.batches, [group.key]: { rows: group.rows, end: last.end } }
  return { ...old, kind: 'libsyn', rows: old?.rows || [], totals: old?.totals || [], batches, last }
}
export function episodeSummary(source, a, b) {
  if (!source?.batches) return null
  let cursor = a,
    count = 0,
    downloads = 0
  while (cursor <= b) {
    const batch = source.batches[cursor.slice(0, 7)]
    if (!batch) return null
    const through = episodeRange(cursor.slice(0, 7), b).end
    if (batch.end < through) return null
    for (const row of batch.rows) {
      if (row.date >= cursor && row.date <= through) {
        count++
        downloads += row.downloads
      }
    }
    cursor = new Date(Date.parse(through) + 86400000).toISOString().slice(0, 10)
  }
  return { count, downloads }
}
