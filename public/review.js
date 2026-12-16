import { days, iso, shift, parseDate } from './data.js'

// Generic three-column report. Never seed the export with demo values.
export const template = [
  ['Business Review'],
  ['WEBY A APLIKACE', 'NÁVŠTĚVY', 'UNIKÁTNÍ NÁVŠTĚVNÍCI'],
  ['Web A'],
  ['Web B'],
  ['Web C'],
  ['Web D'],
  [''],
  ['DALŠÍ ZDROJE', 'NÁVŠTĚVY', 'UNIKÁTNÍ NÁVŠTĚVNÍCI'],
  ['Projekt A'],
  ['Projekt B'],
  ['Aplikace A'],
  [''],
  ['Aplikace B'],
  ['REGISTRACE'],
  ['Celkový počet registrací'],
  ['Web A'],
  ['Web B'],
  ['Web C'],
  ['Web D'],
  ['Projekt A'],
  ['Projekt B'],
  [''],
  ['SOCIÁLNÍ SÍTĚ', 'PŘÍSPĚVKY ZA OBDOBÍ', 'AKTUÁLNÍ POČET SLEDUJÍCÍCH'],
  ['YouTube'],
  ['Spotify'],
  ['LinkedIn'],
  ['Facebook'],
  [''],
  ['MÉDIA', 'POČET ZA OBDOBÍ'],
  ['Zmínky v médiích'],
  ['PODCAST A VIDEO', 'POČET'],
  ['Vydané epizody'],
  ['Stažení IAB a zhlédnutí podcastu na YouTube'],
  ['Zhlédnutí ostatních videí na YouTube'],
  ['Zhlédnutí na TikToku'],
  ['AKCE', 'POČET AKCÍ', 'ÚČASTNÍCI'],
  [''],
]
export const siteRows = [3, 4, 5, 6, 9, 10, 11, 13]
export const months =
  'leden únor březen duben květen červen červenec srpen září říjen listopad prosinec'.split(' ')
export const today = () => new Date().toLocaleDateString('sv-SE')
export function rollingRange(n, limit = today()) {
  if (![7, 30, 365].includes(n)) throw Error('Neplatná předvolba.')
  return [shift(limit, -n), shift(limit, -1)]
}
export function validateRange(a, b) {
  if (
    !parseDate(a) ||
    !parseDate(b) ||
    a.length !== 10 ||
    b.length !== 10 ||
    b < a ||
    days(a, b) > 366 ||
    b > today() ||
    a < '2000-01-01'
  )
    throw Error('Zadejte platné období do dneška, nejvýše 366 dní.')
}
function czechDate(date) {
  const [y, m, d] = date.split('-').map(Number)
  return d + '.' + m + '.' + y
}
export function heading(a, b) {
  const [y, m] = a.split('-').map(Number)
  const wholeMonth = a.endsWith('-01') && b === iso(Date.UTC(y, m, 0))
  const wholeYear = a.endsWith('-01-01') && b === y + '-12-31'
  const title = wholeMonth
    ? months[m - 1].toUpperCase() + ' '
    : wholeYear
      ? 'ROK '
      : days(a, b) === 7 && new Date(a).getUTCDay() === 1
        ? 'TÝDEN '
        : ''
  return title + czechDate(a) + ' - ' + czechDate(b)
}
export function table(a, b, cells) {
  validateRange(a, b)
  const rows = template.map(([label, second = '', third = '']) => [label, second, third])
  rows[0][1] = heading(a, b)
  for (const [key, value] of Object.entries(cells)) {
    if (
      !/^(?:[BC](?:3|4|5|6|9|10|11|13|24|26|27)|B32|B33|B34|B35)$/.test(key) ||
      !Number.isSafeInteger(value) ||
      value < 0
    )
      continue
    const row = rows[Number(key.slice(1)) - 1],
      col = key[0] === 'B' ? 1 : 2
    if (row && row[col] === '') row[col] = value
  }
  return rows
}
export function toCSV(rows, papa) {
  return '\uFEFF' + papa.unparse(rows, { delimiter: ',', newline: '\r\n' }) + '\r\n'
}
// A partial sum is not a period total. A true zero is exportable.
export function dailyTotal(source, key, start, end) {
  if (!source || source.kind !== 'csv' || source.cohort) return null
  const daysByDate = new Map()
  for (const r of source.rows) {
    if (r.date < start || r.date > end) continue
    if (daysByDate.has(r.date) || !Number.isSafeInteger(r[key]) || r[key] < 0) return null
    daysByDate.set(r.date, r[key])
  }
  return daysByDate.size === days(start, end) ? [...daysByDate.values()].reduce((s, v) => s + v, 0) : null
}
