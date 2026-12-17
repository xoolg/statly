import { episodeSummary, libsynTotal } from './libsyn.js'
export const names = { ga: 'Google Analytics', yt: 'YouTube', tk: 'TikTok', libsyn: 'Libsyn' }
export const keys = Object.keys(names)
export const iso = (d) => new Date(d).toISOString().slice(0, 10)
export const shift = (d, n) => iso(Date.parse(d) + n * 86400000)
export const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1
export const yesterday = () => shift(new Date().toLocaleDateString('sv-SE'), -1)
export function period(a, b) {
  const fmt = (d, options) => new Date(d).toLocaleDateString('cs-CZ', { timeZone: 'UTC', ...options })
  const full = { day: 'numeric', month: 'long', year: 'numeric' }
  if (a === b) return fmt(b, full)
  return (
    fmt(a, {
      day: 'numeric',
      ...(a.slice(0, 7) !== b.slice(0, 7) ? { month: 'long' } : {}),
      ...(a.slice(0, 4) !== b.slice(0, 4) ? { year: 'numeric' } : {}),
    }) +
    ' – ' +
    fmt(b, full)
  )
}
export const num = (n) =>
  n.toLocaleString('cs-CZ', { maximumFractionDigits: 1, useGrouping: true }).replace(/\u00a0/g, ' ')
export const metric = (id, data) =>
  id === 'libsyn'
    ? 'downloads'
    : id === 'ga' && data?.rows.some((r) => r.sessions != null)
      ? 'sessions'
      : 'views'
export const label = (id, d) =>
  id === 'libsyn'
    ? 'Stažení IAB'
    : metric(id, d) === 'sessions'
      ? 'Návštěvy'
      : id === 'ga'
        ? 'Zobrazení'
        : d?.cohort
          ? 'Zhlédnutí vydaných videí'
          : 'Zhlédnutí'
const patterns = {
  libsyn: [
    74, 42, 18, 14, 12, 10, 9, 83, 52, 24, 13, 16, 14, 12, 89, 48, 32, 19, 17, 14, 12, 80, 54, 30, 22, 18, 15,
    20, 99, 68,
  ],
  ga: [
    24, 30, 26, 38, 32, 45, 43, 33, 40, 55, 43, 37, 48, 64, 56, 62, 47, 51, 70, 62, 59, 75, 67, 81, 73, 62,
    72, 86, 79, 97,
  ],
  yt: [
    18, 32, 29, 44, 38, 30, 34, 48, 41, 58, 66, 45, 38, 54, 49, 60, 78, 67, 55, 64, 47, 63, 73, 58, 62, 80,
    89, 72, 78, 94,
  ],
  tk: [
    31, 40, 30, 43, 59, 39, 34, 49, 44, 66, 51, 42, 60, 77, 52, 48, 63, 42, 55, 70, 62, 83, 60, 56, 79, 65,
    84, 72, 86, 96,
  ],
}
export function demo(id, a, b) {
  const n = days(a, b),
    p = patterns[id],
    rows = []
  const total = { ga: 12000, yt: 24000, tk: 36000, libsyn: 3000 }[id],
    ratio = { ga: 1.20, yt: 1.10, tk: 1.25, libsyn: 1.15 }[id]
  for (let block = 0; block < 2; block++) {
    const vals = Array.from({ length: n }, (_, i) => p[(i + 30 - (n % 30)) % 30])
    const target = Math.round((total * n) / 30 / (block ? 1 : ratio)),
      sum = vals.reduce((s, v) => s + v, 0)
    let rest = target
    vals.forEach((v, i) => {
      const date = shift(a, i + (block - 1) * n)
      const x = i === n - 1 ? rest : Math.round((v * target) / sum)
      rest -= x
      if (id === 'ga')
        rows.push({
          date,
          sessions: x,
          newUsers: Math.round(x * 0.637),
          engaged: Math.round(x * 0.682),
          views: Math.round(x * 2.35),
        })
      if (id === 'yt')
        rows.push({
          date,
          views: x,
          minutes: Math.round(x * 3.27),
          gained: Math.round(x * 0.0064),
          lost: Math.round(x * 0.0014),
          likes: Math.round(x * 0.051),
        })
      if (id === 'libsyn') rows.push({ date, downloads: x })
      if (id === 'tk')
        rows.push({
          date,
          views: x,
          likes: Math.round(x * 0.081),
          comments: Math.round(x * 0.004),
          shares: Math.round(x * 0.009),
        })
    })
  }
  return { kind: 'demo', rows }
}
const canon = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
const columns = {
  date: ['date', 'datum', 'day', 'den', 'time', 'cas', 'dateutc', 'datumutc'],
  sessions: ['sessions', 'relace', 'navstevy', 'pocetrelaci'],
  views: [
    'views',
    'videoviews',
    'totalviews',
    'postviews',
    'screenpageviews',
    'pageviews',
    'zhlednuti',
    'zobrazeni',
    'pocetzhlednuti',
    'pocetzobrazeni',
    'zhlednutividei',
    'zhlednutividea',
    'zobrazenividea',
    'zobrazeniavidea',
    'zobrazeniavidei',
    'zhliadnutiavidea',
    'zhliadnutiavidei',
    'zobrazeniprispevku',
  ],
  newUsers: ['newusers', 'noviuzivatele'],
  totalUsers: ['totalusers', 'celkovypocetuzivatelu', 'unikatniuzivatele'],
  shorts: ['shortsviews', 'youtubeshortsviews', 'zhlednutishorts', 'zhlednutiyoutubeshorts'],
  endSubscribers: ['endofdaysubscribers', 'subscribersatendofday', 'pocetodberatelunakoncidne'],
  engaged: ['engagedsessions', 'relacesinterakci'],
  minutes: ['estimatedminuteswatched', 'watchtimeminutes', 'dobasledovaniminuty'],
  hours: ['watchtimehours', 'dobasledovanihodiny', 'celkovadobasledovanihodiny'],
  gained: ['subscribersgained', 'ziskaniodberatele'],
  lost: ['subscriberslost', 'ztraceniodberatele'],
  net: ['subscribers', 'odberatele', 'noviodberatele', 'netsubscribers', 'netfollowers', 'novisledujici'],
  likes: [
    'likes',
    'libisemi',
    'tolibisemi',
    'pocetlike',
    'oznacenilibisemi',
    'pacisami',
    'topacisami',
    'oznaceniapacisami',
  ],
  comments: ['comments', 'komentare'],
  shares: ['shares', 'sdileni', 'zdielania'],
}
export function parseDate(s) {
  const v = String(s).trim()
  const eu = v.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/)
  const us = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  const ymd = v.match(/^(\d{4})[-/]?(\d\d)[-/]?(\d\d)$/)
  const parts = eu ? [eu[3], eu[2], eu[1]] : us ? [us[3], us[1], us[2]] : ymd?.slice(1)
  if (!parts) return null
  const d = parts.map((x) => x.padStart(2, '0')).join('-')
  return Number.isFinite(Date.parse(d)) && iso(d) === d ? d : null
}
// Overview.csv can use English headings and Slovak dates such as "14. december".
// Keep parsing independent of the language, timezone and date parser of the browser.
const months = new Map(
  [
    'januar januara leden ledna led january jan',
    'februar februara unor unora uno february feb',
    'marec marca brezen brezna bre march mar',
    'april aprila duben dubna dub apr',
    'maj maja kveten kvetna kve may',
    'jun juna cerven cervna cvn june',
    'jul jula cervenec cervence cvc july',
    'august augusta srpen srpna srp aug',
    'september septembra zari zar sep sept',
    'oktober oktobra rijen rijna rij october oct okt',
    'november novembra listopad listopadu lis nov',
    'december decembra prosinec prosince pro dec',
  ].flatMap((names, i) => names.split(' ').map((m) => [m, i + 1])),
)

function studioDate(raw) {
  const full = parseDate(raw)
  if (full) return { full }
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[.,\s]+/g, ' ')
    .trim()
  const dayFirst = clean.match(/^(\d{1,2}) ([a-z]+)(?: (\d{4}))?$/)
  const monthFirst = clean.match(/^([a-z]+) (\d{1,2})(?: (\d{4}))?$/)
  const m = months.get(dayFirst?.[2] || monthFirst?.[1])
  const day = Number(dayFirst?.[1] || monthFirst?.[2])
  const year = dayFirst?.[3] || monthFirst?.[3]
  const md = String(m).padStart(2, '0') + '-' + String(day).padStart(2, '0')
  if (!m || !parseDate((year || '2000') + '-' + md))
    throw Error('Neplatné datum „' + raw.slice(0, 32) + '“. Vyberte denní přehled Overview.csv.')
  return year ? { full: year + '-' + md } : { md }
}

function studioDates(values, { endYear, today = new Date().toLocaleDateString('sv-SE') }) {
  const parts = values.map(studioDate)
  if (parts.every((p) => p.full)) return { dates: parts.map((p) => p.full) }
  if (parts.some((p) => p.full)) throw Error('V jednom souboru nelze kombinovat data s rokem a bez roku.')
  const md = parts.map((p) => p.md)
  if (new Set(md).size !== md.length)
    throw Error('Datum bez roku se opakuje. Vyberte denní přehled s jedním řádkem na den.')
  // Determine direction in the original order before sorting. The native daily
  // export is chronological and can straddle a single New Year.
  const dayNumber = (key) => Date.parse('2000-' + key) / 86400000
  let direction = 0
  for (let i = 1; i < md.length; i++) {
    let step = dayNumber(md[i]) - dayNumber(md[i - 1])
    if (Math.abs(step) > 183) step -= 366 * Math.sign(step)
    if (direction && Math.sign(step) !== direction)
      throw Error('U dat bez roku zachovejte pořadí dnů z TikTok Studia.')
    direction = Math.sign(step)
  }
  if (direction < 0) md.reverse()
  const last = md.at(-1)
  const currentYear = Number(today.slice(0, 4))
  const latest = currentYear - Number(last > today.slice(5))
  const build = (year) => md.map((key) => year - Number(key > last) + '-' + key)
  const valid = (dates) => dates.every((d, i) => parseDate(d) && (!i || dates[i - 1] < d))
  let year = endYear ?? latest
  if (!Number.isInteger(year) || year < 2000 || year > currentYear)
    throw Error('Zkontrolujte rok posledního dne exportu.')
  // A leap day without a year must stay February 29, never become March 1.
  if (endYear == null && md.includes('02-29')) {
    while (year > 2000 && !valid(build(year))) year--
  }
  const dates = build(year)
  if (!valid(dates)) throw Error('Data neodpovídají vybranému roku. Zkontrolujte pořadí dnů a přestupný rok.')
  if (dates.at(-1) > today) throw Error('Období končí v budoucnosti. Vyberte dřívější rok.')
  return { dates: direction < 0 ? dates.reverse() : dates, endYear: year }
}

export function parseCSV(id, text, papa, options = {}) {
  const clean = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith('#'))
    .join('\n')
  const parsed = papa.parse(clean, { skipEmptyLines: 'greedy', delimitersToGuess: [',', ';', '\t'] })
  if (parsed.errors.length) throw Error('Zkontrolujte formát CSV a oddělovače sloupců.')
  const [head, ...records] = parsed.data,
    indexes = {}
  for (const [key, aliases] of Object.entries(columns)) {
    const index = (head || []).findIndex((h) => aliases.includes(canon(h)))
    if (index >= 0) indexes[key] = index
  }
  const main = id === 'ga' && indexes.sessions != null ? 'sessions' : 'views'
  if (indexes.date == null || indexes[main] == null)
    throw Error(
      'Soubor musí obsahovat sloupec Datum a ' +
        (id === 'ga' ? 'Návštěvy nebo Zobrazení.' : 'Zhlédnutí.') +
        ' Použijte denní export.',
    )
  const byDate = new Map()
  const daily = records.filter(
    (row) => !['total', 'celkem', 'soucet', 'grandtotal'].includes(canon(row[indexes.date])),
  )
  let studio
  if (id === 'tk') {
    const profile = head.findIndex((h) =>
      ['profileviews', 'profilevisits', 'zobrazeniprofilu', 'zobrazeniaprofilu', 'navstevyprofilu'].includes(
        canon(h),
      ),
    )
    if (profile >= 0) indexes.profileViews = profile
    studio = studioDates(
      daily.map((row) => row[indexes.date] || ''),
      options,
    )
  }
  for (const [index, row] of daily.entries()) {
    const raw = row[indexes.date] || ''
    const date = studio?.dates[index] ?? parseDate(raw)
    if (!date) throw Error('Neplatné datum „' + raw.slice(0, 32) + '“. Použijte RRRR-MM-DD.')
    if (byDate.has(date)) throw Error('Pro datum ' + date + ' je více řádků. Použijte jeden součet za den.')
    const entry = { date }
    for (const [key, i] of Object.entries(indexes)) {
      if (key === 'date') continue
      let v = (row[i] || '').replace('−', '-').trim().replace(/\s/g, '')
      if (v === '' || v === '-') continue
      if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v) && key !== 'hours') v = v.replaceAll(',', '')
      else v = v.replace(',', '.')
      if (
        !/^[+-]?\d+(\.\d+)?$/.test(v) ||
        !Number.isFinite(+v) ||
        (+v < 0 && key !== 'net' && !(id === 'tk' && key === 'comments' && Number.isInteger(+v)))
      )
        throw Error('Neplatná hodnota ve sloupci ' + head[i] + ' pro ' + date + '.')
      entry[key] = Number(v)
    }
    if (entry[main] == null) continue
    if (entry.hours != null) entry.minutes = entry.hours * 60
    byDate.set(date, entry)
  }
  if (!byDate.size) throw Error('Soubor neobsahuje denní hodnoty.')
  return {
    kind: 'csv',
    ...(studio?.endYear ? { endYear: studio.endYear } : {}),
    rows: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
  }
}
export function stats(id, d, a, b) {
  const n = days(a, b),
    field = metric(id, d)
  if (id === 'libsyn') {
    const selected = d.live?.start === a && d.live.end === b ? d.live : episodeSummary(d, a, b)
    if (selected)
      return {
        field,
        n,
        count: n,
        episodes: selected.count,
        value: selected.downloads,
        series: [],
        delta: null,
      }
  }
  const map = new Map(d.rows.map((r) => [r.date, r]))
  const range = (offset) =>
    Array.from({ length: n }, (_, i) => {
      const date = shift(a, i + offset)
      return (
        map.get(date) || (d.cohort ? { date, posts: 0, views: 0, likes: 0, comments: 0, shares: 0 } : null)
      )
    })
  const curr = range(0),
    prev = range(-n),
    valid = curr.filter(Boolean)
  const sum = (key, list = valid) =>
    list.length && list.every((r) => r?.[key] != null) ? list.reduce((s, r) => s + r[key], 0) : null
  const podcast = d.kind === 'libsyn'
  const value = podcast ? libsynTotal(d, a, b) : sum(field),
    old = podcast ? libsynTotal(d, shift(a, -n), shift(a, -1)) : sum(field, prev)
  const aggregate = podcast && value != null && valid.length !== n
  const delta =
    value != null && (aggregate || valid.length === n) && old > 0 && !d.cohort
      ? (value / old - 1) * 100
      : null
  const top = valid.reduce((x, r) => (!x || x[field] < r[field] ? r : x), null)
  return {
    field,
    series: curr.map((r) => r?.[field] ?? null),
    aggregate,
    count: aggregate ? n : valid.length,
    n,
    value,
    old,
    delta,
    sum,
    top,
  }
}
function word(n, a, b, c) {
  return n === 1 ? a : n >= 2 && n <= 4 ? b : c
}
export function paragraph(id, d, a, b, detail = false) {
  const { field, count, value, delta, sum, top, n, old, episodes } = stats(id, d, a, b)
  if (episodes != null) {
    if (!episodes) return 'V tomto období nebyl vydán žádný díl.'
    const release =
      episodes === 1
        ? 'Vyšel 1 díl'
        : episodes <= 4
          ? 'Vyšly ' + num(episodes) + ' díly'
          : 'Vyšlo ' + num(episodes) + ' dílů'
    return (
      release +
      ' s celkovým počtem ' +
      num(value) +
      (d.live ? ' stažení IAB k datu načtení.' : ' stažení IAB k datu importu.')
    )
  }
  if (id === 'libsyn' && value == null) return 'Pro vybrané období chybí údaje z Libsyn.'
  if (value == null) return 'Pro toto období nejsou dostupná žádná data.'
  let sentences = []
  const v = num(value),
    change =
      delta == null
        ? ''
        : Math.abs(delta) < 0.05
          ? ', přibližně stejně jako v předchozím období'
          : ', o ' + num(Math.abs(delta)) + ' % ' + (delta > 0 ? 'více' : 'méně') + ' než v předchozím období'
  if (id === 'ga') {
    sentences.push(
      'Web zaznamenal ' +
        v +
        ' ' +
        (field === 'sessions' ? word(value, 'návštěvu', 'návštěvy', 'návštěv') : 'zobrazení') +
        change +
        '.',
    )
    if (sum('newUsers') != null) sentences.push('Počet nových uživatelů byl ' + num(sum('newUsers')) + '.')
    if (sum('engaged') != null && sum('sessions') > 0)
      sentences.push('Míra zapojení byla ' + num((100 * sum('engaged')) / sum('sessions')) + ' %.')
    if (detail && sum('views') != null && field === 'sessions')
      sentences.push('Celkový počet zobrazení stránek a obrazovek byl ' + num(sum('views')) + '.')
  } else if (id === 'libsyn') {
    sentences.push(
      'Všechny epizody podcastu zaznamenaly celkem ' + v + ' stažení podle metodiky IAB' + change + '.',
    )
    if (detail && n > 1) sentences.push('Denní průměr činil ' + num(value / n) + ' stažení.')
  } else if (id === 'yt') {
    sentences.push('Videa získala ' + v + ' zhlédnutí' + change + '.')
    if (sum('minutes') != null) {
      const hours = Math.floor(Math.round(sum('minutes')) / 60),
        minutes = Math.round(sum('minutes')) % 60
      const duration = [
        hours ? num(hours) + ' ' + word(hours, 'hodinu', 'hodiny', 'hodin') : '',
        minutes || !hours ? num(minutes) + ' ' + word(minutes, 'minutu', 'minuty', 'minut') : '',
      ]
        .filter(Boolean)
        .join(' a ')
      sentences.push('Celková doba sledování činila ' + duration + '.')
    }
    const net =
      sum('net') ?? (sum('gained') != null && sum('lost') != null ? sum('gained') - sum('lost') : null)
    if (net != null)
      sentences.push(
        net
          ? 'Počet odběratelů se ' + (net > 0 ? 'zvýšil' : 'snížil') + ' o ' + num(Math.abs(net)) + '.'
          : 'Počet odběratelů se nezměnil.',
      )
    if (detail && sum('likes') != null)
      sentences.push('Počet označení „To se mi líbí“ dosáhl ' + num(sum('likes')) + '.')
  } else {
    sentences.push(
      d.cohort
        ? 'Počet veřejných videí vydaných v tomto období byl ' +
            num(sum('posts')) +
            '. Dosud získala ' +
            v +
            ' zhlédnutí.'
        : 'Příspěvky měly ' + v + ' zhlédnutí' + change + '.',
    )
    const signedComments =
      sum('comments') != null && d.rows.some((r) => r.date >= a && r.date <= b && r.comments < 0)
    const parts = [
      ['profileViews', 'zobrazení profilu'],
      ['likes', 'označení „To se mi líbí“'],
      ['comments', word(sum('comments'), 'komentář', 'komentáře', 'komentářů')],
      ['shares', 'sdílení'],
    ]
      .filter(([k]) => sum(k) != null && !(k === 'comments' && signedComments))
      .map(([k, l]) => num(sum(k)) + ' ' + l)
    if (parts.length) sentences.push('TikTok zaznamenal ' + new Intl.ListFormat('cs').format(parts) + '.')
    if (signedComments)
      sentences.push(
        'Součet denních hodnot ve sloupci komentářů byl ' +
          num(sum('comments')) +
          ' včetně záporných hodnot.',
      )
    if (d.followers != null)
      sentences.push(
        'Účet má nyní ' +
          num(d.followers) +
          ' ' +
          word(d.followers, 'sledujícího', 'sledující', 'sledujících') +
          '.',
      )
    if (sum('net') != null) sentences.push('Čistá změna počtu sledujících byla ' + num(sum('net')) + '.')
  }
  if (detail && count > 1 && top?.[field] > 0)
    sentences.push(
      (d.cohort ? 'Nejvíce zhlédnutí mají videa ze dne ' : 'Nejvyšší denní hodnota připadla na ') +
        period(top.date, top.date) +
        ' (' +
        num(top[field]) +
        ').',
    )
  if (detail && old != null && !d.cohort) sentences.push('Hodnota za předchozí období byla ' + num(old) + '.')
  if (count < n) sentences.push('Součet zahrnuje jen dostupné dny (' + count + ' z ' + n + ').')
  if (d.note) sentences.push(d.note)
  return sentences.join(' ')
}
