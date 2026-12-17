import { spotifyRow, spotifyId, showUrl } from './spotify.js?v=1.5.0'
import {
  episodeSummary,
  episodeTable,
  saveEpisodes,
  downloadCount,
  libsynTable,
  libsynTotal,
  saveLibsyn,
  combinedViews,
} from './libsyn.js'
import {
  rollingRange,
  today,
  validateRange,
  template,
  siteRows,
  table,
  toCSV,
  dailyTotal,
} from './review.js?v=1.5.0'
import {
  names,
  keys,
  shift,
  days,
  yesterday,
  period,
  num,
  label,
  demo,
  parseCSV,
  stats,
  paragraph,
} from './data.js?v=1.5.0'
const $ = (s) => document.querySelector(s),
  main = $('#main'),
  dlg = $('dialog')
const icon = (name, cls = '') => `<i data-lucide="${name}" class="${cls}"></i>`
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const wrap = (body) => `<svg viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`
const note =
  'M20.1 2c.4 4.5 2.9 7.1 7.5 7.4v5.1c-2.8 0-5.3-.9-7.5-2.4v9.1a9 9 0 1 1-10-9v5.3a3.86 3.86 0 1 0 4.77 3.74V2z'
const logos = {
  spotify: wrap(
    '<circle cx="16" cy="16" r="15" fill="#1ed760"/><g fill="none" stroke="#101810" stroke-linecap="round"><path stroke-width="2.8" d="M7 11Q16 8 25 13"/><path stroke-width="2.4" d="M8 16Q16 13 23 18"/><path stroke-width="2" d="M9 21Q16 19 22 23"/></g>',
  ),
  li: wrap(
    '<rect x="1" y="1" width="30" height="30" rx="4" fill="#0a66c2"/><g fill="white"><circle cx="8.5" cy="8" r="2.5"/><path d="M6.3 12h4.4v14H6.3zM14 12h4v2q1.5-2.5 4.5-2.5 5 0 5 6V26H23v-8q0-3-2.2-3-2.5 0-2.5 3V26H14z"/></g>',
  ),
  fb: wrap(
    '<circle cx="16" cy="16" r="15" fill="#1877f2"/><path fill="white" d="M18.5 31V19.4h3.8l.6-4.4h-4.4v-2.8q0-2.4 2.6-2.4h2V6q-8.9-1.6-9.5 5.5V15H10v4.4h3.6V31z"/>',
  ),
  libsyn: wrap(
    '<rect x="1" y="1" width="30" height="30" rx="8" fill="#7055cf"/><path stroke="white" fill="none" stroke-width="2.6" stroke-linecap="round" d="M7 14v4m4.5-8v12M16 6v20m4.5-15v10M25 14v4"/>',
  ),
  ga: wrap(
    '<rect x="20" y="1" width="8.5" height="30" rx="4.25" fill="#e77100"/><rect x="10.6" y="12" width="8.5" height="19" rx="4.25" fill="#f9ab00"/><circle cx="5.6" cy="26.75" r="4.25" fill="#f9ab00"/>',
  ),
  yt: wrap(
    '<rect x="0" y="5" width="32" height="22" rx="6" fill="#ff0033"/><path fill="white" d="M13 11l9 5-9 5z"/>',
  ),
  tk: wrap(
    `<path fill="#00efed" d="${note}" transform="translate(-1.3,-1)"/><path fill="#ff004f" d="${note}" transform="translate(1.3,1)"/><path d="${note}"/>`,
  ),
}
const logo = (id) => `<span class="logo">${logos[id]}</span>`
const button = (act, txt, ic, cls = '', attr = '') =>
  `<button class="btn ${cls}" data-action="${act}" ${attr}>${ic ? icon(ic) : ''}${txt}</button>`
const activate = () => window.lucide.createIcons()
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('statly.public.' + key)) ?? fallback
  } catch {
    return fallback
  }
}
const save = (key, v) => localStorage.setItem('statly.public.' + key, JSON.stringify(v))
let connections = {},
  files = read('files', {}),
  saved = read('history', []),
  data = {},
  errors = {},
  tab = 'all',
  text = '',
  stamp
let end = yesterday(),
  start = shift(end, -29),
  busy = false,
  demoMode = true,
  version = 0,
  toastId
const previous = read('range', null)
if (previous) {
  end = previous.rolling ? yesterday() : previous.end
  start = previous.rolling ? shift(end, 1 - previous.rolling) : previous.start
}
function rememberRange(rolling = false) {
  save('range', { start, end, rolling: rolling ? days(start, end) : 0 })
}
const hasLibsynExtension = () => document.documentElement.dataset.statlyLibsyn === '2'
const autoEpisodes = () => hasLibsynExtension() && read('libsyn-auto', true) === true
const libsynLink =
  '<a target="_blank" rel="noopener noreferrer" href="https://five.libsyn.com/show/stats">Otevřít Libsyn</a>'
async function fetchEpisodes(start, end) {
  const id = crypto.randomUUID()
  const response = await new Promise((resolve) => {
    const finish = (result) => {
      clearTimeout(timer)
      document.removeEventListener('statly:libsyn-result', receive)
      resolve(result)
    }
    const receive = (event) => {
      try {
        const result = JSON.parse(event.detail)
        if (result?.id === id) finish(result)
      } catch {}
    }
    const timer = setTimeout(() => finish({ reason: 'timeout' }), 105000)
    document.addEventListener('statly:libsyn-result', receive)
    document.dispatchEvent(
      new CustomEvent('statly:libsyn-query', { detail: JSON.stringify({ id, start, end }) }),
    )
  })
  if (
    response.start === start &&
    response.end === end &&
    [response.count, response.downloads].every((v) => Number.isSafeInteger(v) && v >= 0) &&
    (response.count || !response.downloads)
  )
    return { start, end, count: response.count, downloads: response.downloads }
  throw Error(
    {
      signin: 'Přihlaste se do Libsyn ve stejném profilu Chromu.',
      missing: 'Zkontrolujte přihlášení a tabulku Episode Totals v Libsyn.',
      iab: 'U tabulky Episode Totals zkontrolujte označení IAB.',
      invalid: 'Nepodařilo se ověřit datum nebo sloupec Total v Libsyn.',
      filter: 'Zrušte filtr v tabulce Episode Totals.',
      order: 'Seřaďte díly v Libsyn od nejnovějšího.',
      pagination: 'Nepodařilo se ověřit všechny stránky Libsyn.',
      taken: 'Nechte záložku Libsyn během načítání na pozadí.',
      timeout: 'Libsyn neodpovědělo včas. Zkuste to znovu.',
      closed: 'Záložka Libsyn byla zavřena před načtením.',
      range: 'Zkontrolujte vybrané období.',
    }[response.reason] || 'Zkontrolujte oprávnění rozšíření Statly-Podcasts a obnovte Statly.',
  )
}

const active = () =>
  keys.filter((k) => connections[k]?.name || files[k] || (k === 'libsyn' && autoEpisodes()))
const route = () => (['#sources', '#history'].includes(location.hash) ? location.hash.slice(1) : 'overview')
async function api(url, body) {
  const res = await fetch(
    '/api/' + url,
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {},
  )
  const obj = await res.json()
  if (!res.ok) throw Error(obj.error || 'Požadavek se nezdařil.')
  return obj
}
function toast(msg) {
  clearTimeout(toastId)
  $('#toast').textContent = msg
  toastId = setTimeout(() => ($('#toast').textContent = ''), 4200)
}
function show(title, html) {
  dlg.className = ''
  dlg.scrollTop = 0
  dlg.innerHTML = `<div class="between"><h2>${title}</h2><button class="icon" aria-label="Zavřít" data-action="close">${icon('x')}</button></div>${html}<div class="error" role="alert"></div>`
  activate()
  if (!dlg.open) dlg.showModal()
}
const sampleGA = {
  properties: [
    { id: 'web-a', name: 'Web A' },
    { id: 'web-b', name: 'Web B' },
  ],
  property: 'web-a',
}
function sampleData(id) {
  const item = demo(id, start, end)
  if (id !== 'ga') return item
  item.name = sampleGA.properties.find((p) => p.id === sampleGA.property).name
  if (sampleGA.property === 'web-b') {
    const n = days(start, end)
    item.rows = item.rows.map(({ date }, i, rows) => {
      const day = rows[(i < n ? n : 2 * n) - 1 - (i % n)]
      const sessions = Math.round(day.sessions * (i < n ? 0.65 : 0.48))
      return {
        date,
        sessions,
        newUsers: Math.round(sessions * 0.51),
        engaged: Math.round(sessions * 0.72),
        views: sessions * 2,
      }
    })
  }
  return item
}
async function refresh(report = false, gaOnly = false) {
  const rev = ++version
  busy = true
  if (gaOnly) {
    delete data.ga
    delete errors.ga
  } else {
    errors = {}
    data = {}
  }
  render()
  const src = gaOnly ? ['ga'] : demoMode ? keys : active()
  await Promise.all(
    src.map(async (id) => {
      try {
        if (
          id === 'ga' &&
          !demoMode &&
          !files.ga &&
          connections.ga?.properties?.length &&
          !connections.ga.property
        ) {
          if (version === rev) errors.ga = 'Vyberte službu GA4 v nabídce vedle názvu Google Analytics.'
          return
        }
        if (id === 'libsyn' && !demoMode && autoEpisodes()) {
          if (route() !== 'overview' || location.hash.startsWith('#libsyn-')) return
          const live = await fetchEpisodes(start, end)
          if (version === rev) data.libsyn = { kind: 'libsyn', live, rows: [], totals: [] }
          return
        }
        const item = demoMode
          ? sampleData(id)
          : files[id] || (await api('scan/' + id, { start: shift(start, -days(start, end)), end }))
        if (version === rev) data[id] = item
      } catch (e) {
        if (version === rev) errors[id] = e.message
      }
    }),
  )
  if (rev !== version) return
  busy = false
  stamp = new Date()
  if (!data[tab]) tab = 'all'
  render()
  if (report)
    toast(
      demoMode
        ? 'Ukázkový report byl aktualizován.'
        : Object.keys(errors).length
          ? 'Některé zdroje se nepodařilo načíst.'
          : 'Data byla aktualizována.',
    )
}
const colors = { ga: '#ff970a', yt: '#ff3747', tk: '#00b7af', libsyn: '#7055cf' }
function spark(id, series) {
  const color = colors[id],
    vals = series.filter((x) => x != null)
  if (!vals.length) return ''
  const low = Math.min(...vals),
    high = Math.max(...vals),
    step = 360 / Math.max(1, series.length - 1)
  let groups = [],
    points = []
  series.forEach((v, i) => {
    if (v == null) {
      points = []
      return
    }
    if (!points.length) groups.push(points)
    points.push([
      series.length === 1 ? 180 : i * step,
      high === low ? 40 : 65 - (56 * (v - low)) / (high - low),
    ])
  })
  const paths = groups.map((arr) => {
    if (arr.length === 1) return `<circle cx="${arr[0][0]}" cy="${arr[0][1]}" r="3" fill="${color}"/>`
    let d = 'M' + arr[0]
    for (let i = 1; i < arr.length; i++) {
      const [x, y] = arr[i],
        [px, py] = arr[i - 1]
      const prev = arr[i - 2] || arr[i - 1],
        next = arr[i + 1] || arr[i]
      d += ` C${px + step * 0.38} ${py + (y - prev[1]) * 0.16},${x - step * 0.38} ${y - (next[1] - py) * 0.16},${x} ${y}`
    }
    return `<path d="${d} V90 H${arr[0][0]} Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${color}" stroke-width="2.35" vector-effect="non-scaling-stroke" stroke-linecap="round"/>`
  })
  return `<svg class="spark" viewBox="0 0 360 84" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".23"/><stop offset="1" stop-color="${color}" stop-opacity=".015"/></linearGradient></defs>${paths.join('')}</svg>`
}
function propertySelect(c, compact = false) {
  const current = c.properties.find((p) => p.id === c.property)
  const select = `<select aria-label="Služba GA4" id="property" ${busy ? 'disabled' : ''} title="${esc(current?.name || 'Vyberte službu GA4')}">
    <option value="" disabled ${!current ? 'selected' : ''}>Vyberte službu GA4</option>
    ${c.properties.map((p) => `<option value="${esc(p.id)}" ${p.id === current?.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
  </select>`
  if (!compact) return select
  const label = current?.name.replace(/\s+\(\d+\)$/, '') || 'Vybrat'
  return `<span class="property-picker"><span aria-hidden="true">${esc(label)}</span>${icon('chevron-down')}${select}</span>`
}
function card(id) {
  const d = data[id],
    s = d && stats(id, d, start, end)
  const ga = demoMode ? sampleGA : connections.ga
  const picker =
    id === 'ga' && (demoMode || !files.ga) && ga?.properties?.length ? propertySelect(ga, true) : ''
  const title = `<div class="cardtop"><span class="row">${logo(id)}${names[id]}</span>${picker}${icon('arrow-up-right')}</div>`
  // Keep the select outside the detail button so choosing a property never opens a report.
  function shell(body, attrs) {
    if (!picker) return `<button class="panel card" ${attrs}>${title}${body}</button>`
    return `<section class="panel card ga-card">${title}<button class="ga-card-action" ${attrs}>${body}</button></section>`
  }
  if (id === 'libsyn' && !demoMode && autoEpisodes() && s?.value == null)
    return shell(
      `<div class="emptyCard">${busy ? 'Načítám Episode Totals · IAB…' : esc(errors.libsyn || 'Načíst vydané díly z Libsyn.')} ${busy ? '' : '<span class="link">Načíst znovu ' + icon('refresh-cw') + '</span>'}</div>`,
      busy ? 'disabled' : 'data-action="refresh"',
    )
  if (id === 'libsyn' && !busy && s?.value == null)
    return shell(
      `<div class="emptyCard">${d ? 'Za toto období chybí údaje.' : 'Vydané díly a jejich stažení IAB.'}<span class="link">Vložit tabulku ${icon('arrow-right')}</span></div>`,
      'data-action="libsyn"',
    )
  if (s?.value == null)
    return shell(
      `<div class="emptyCard">${busy ? 'Načítání…' : errors[id] ? esc(errors[id]) : d ? 'Pro toto období nejsou data.' : 'Zdroj není připojen.'}${!busy ? `<span class="link">${d ? 'Změnit období' : 'Spravovat zdroj'}${icon('arrow-right')}</span>` : ''}</div>`,
      `data-action="${d ? 'dates' : 'sources'}"`,
    )
  if (s.episodes != null)
    return shell(
      `<div class="number">${num(s.value)}</div><div class="label">Stažení IAB dosud</div><div class="episode-count"><strong>${num(s.episodes)}</strong> ${s.episodes === 1 ? 'vydaný díl' : s.episodes >= 2 && s.episodes <= 4 ? 'vydané díly' : 'vydaných dílů'}</div>`,
      'data-action="detail" data-id="libsyn" aria-label="Libsyn · přehled vydaných dílů"',
    )
  const delta = s.delta,
    flat = Math.abs(delta) < 0.05
  const pct =
    delta == null
      ? ''
      : `<span class="pct ${flat ? 'flat' : delta < 0 ? 'down' : ''}" title="Oproti období ${period(shift(start, -s.n), shift(start, -1))}">${icon(flat ? 'minus' : delta < 0 ? 'trending-down' : 'trending-up')}${num(Math.abs(delta))} %</span>`
  return shell(
    `<div class="row number ${num(s.value).length > 10 ? 'small' : ''}">${num(s.value)}${pct}</div><div class="label">${label(id, d)}${s.count < s.n ? ' · ' + s.count + '/' + s.n + ' dní' : ''}</div>${s.aggregate ? '<span class="ls-aggregate">' + icon('calendar-days') + 'Součet za celé období</span>' : spark(id, s.series)}`,
    `data-action="detail" data-id="${id}" aria-label="Zobrazit detail pro ${names[id]}"`,
  )
}
function report() {
  const ids = busy ? [] : keys.filter((k) => data[k])
  if (!busy && !ids.length && !active().length && hasSources())
    return '<section class="panel empty"><h2>Sociální sítě jsou připojené</h2><p class="subtitle">Jejich statistiky se načtou v náhledu Business Review CSV.</p></section>'
  if (!ids.length)
    return `<section class="panel empty">${icon(busy ? 'loader-circle' : 'file-text', busy ? 'loading' : '')}<h2>${busy ? 'Načítám data…' : 'Žádná dostupná data'}</h2>${busy ? '' : button('sources', 'Spravovat zdroje', 'database', 'primary')}</section>`
  const chosen = tab === 'all' ? ids : [tab],
    pars = chosen.map((id) => [
      names[id] + (data[id].name ? ' (' + data[id].name.replace(/[\r\n]+/g, ' ') + ')' : ''),
      paragraph(id, data[id], start, end, tab !== 'all'),
    ])
  text =
    (demoMode ? 'UKÁZKOVÁ DATA\n' : '') +
    'Přehled výkonu | ' +
    period(start, end) +
    '\n\n' +
    pars.map(([name, p]) => name + '\n' + p).join('\n\n')
  if (Object.keys(errors).length)
    text +=
      '\n\nNepodařilo se načíst ' +
      Object.keys(errors)
        .map((k) => names[k])
        .join(', ') +
      '.'
  const time = stamp.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })
  return `<section class="panel report" id="report">
   <div class="reportHead"><h2 class="row">${icon('file-text')}Textový report</h2><div class="actions">${button('copy', 'Kopírovat', 'copy')}${button('download', 'Stáhnout .txt', 'download', 'primary')}</div></div>
   <div class="tabs">${['all', ...ids].map((k) => `<button data-action="tab" data-id="${k}" class="${k === tab ? 'active' : ''}" aria-pressed="${k === tab}">${k === 'all' ? icon('layers') + 'Souhrn' : logo(k) + (k === 'ga' ? '<span class="long">Google Analytics</span><span class="short">GA4</span>' : names[k])}</button>`).join('')}</div>
   <div class="copy">${pars.map(([name, p]) => `<p><strong>${esc(name)}</strong> — ${esc(p).replace(/\d+(?: \d{3})*(?:,\d+)?(?: %)?/g, '<b>$&</b>')}</p>`).join('')}</div>
   <div class="between foot"><span class="row">${icon('clock-3')}Aktualizováno v ${time}</span><button class="link" data-action="save">${icon('bookmark')}Uložit do historie</button></div>
  </section>`
}
function overview() {
  const n = days(start, end)
  const title =
    end === yesterday() && [7, 14, 30, 90, 365].includes(n) ? 'Posledních ' + n + ' dní' : 'Vlastní období'
  return `<div class="title"><div><h1>Přehled výkonu</h1><p class="subtitle">${period(start, end)}</p></div><div class="actions">${button('review', 'Business Review CSV', 'file-spreadsheet', 'review-open', busy ? 'disabled' : '')}${button('dates', title + icon('chevron-down'), 'calendar-days')}${button('refresh', busy ? 'Načítám…' : 'Aktualizovat', null, 'primary', busy ? 'disabled' : '').replace('>', '>' + icon('refresh-cw', busy ? 'loading' : ''))}</div></div>
  <div class="grid">${keys.map(card).join('')}</div>${report()}`
}
const pages = {
  li: { name: 'LinkedIn', row: 26 },
  fb: { name: 'Facebook', row: 27 },
}
const pageIds = Object.keys(pages)
const hasSources = () => active().length || pageIds.some((id) => connections[id]?.name)
function pageSources() {
  return `<section class="panel page-sources"><h2>Business Review · sociální sítě</h2>
  <p class="subtitle">Statly při každém náhledu načte počet příspěvků za vybrané období a aktuální počet sledujících.</p>
  ${pageIds
    .map((id) => {
      const { name, row } = pages[id],
        connected = connections[id]?.name
      return `<div class="between page-entry">
      <div class="row">${logo(id)}<div><strong>${name}</strong>${connected ? ' · ' + esc(connected) : ''}
      <p class="subtitle">B${row} · příspěvky &nbsp; C${row} · sledující</p></div></div>
      <div class="actions">${connected ? '<span class="tag live">Připojeno</span>' + button('remove', 'Odpojit', 'unlink', 'danger', 'data-id="' + id + '"') : ''}
      ${button('connect', connected ? 'Obnovit přístup' : 'Připojit stránku', 'link-2', connected ? '' : 'primary', 'data-id="' + id + '"')}</div>
    </div>`
    })
    .join('')}</section>`
}
function pageConnection(id, edit) {
  const c = connections[id]
  if (!c?.redirect)
    throw Error('Ukončete Statly, nahraďte server.js, providers.js a složku public a spusťte Statly znovu.')
  const li = id === 'li',
    setup = edit || !c.ready
  const details = li
    ? 'V <a href="https://www.linkedin.com/developers/apps" target="_blank" rel="noopener noreferrer">LinkedIn Developers</a> vyberte aplikaci se schváleným přístupem k Community Management API. V části Auth přidejte adresu níže. Potřebná oprávnění jsou rw_organization_admin a r_organization_social.'
    : 'V <a href="https://developers.facebook.com/apps/" target="_blank" rel="noopener noreferrer">Meta for Developers</a> vyberte aplikaci s Facebook Login a přidejte adresu níže do Valid OAuth Redirect URIs. Povolte pages_show_list a pages_read_engagement.'
  show(
    'Připojit ' + pages[id].name,
    `<p>Přihlaste se jako správce své stránky. Statly pouze čte statistiky a příspěvky. Nic nezveřejňuje.</p>
    <label>Krátký název stránky z adresy<input id="page-slug" maxlength="150" autocomplete="off" placeholder="moje-stranka"></label>
    <p>Zadejte pouze část za ${li ? 'linkedin.com/company/' : 'facebook.com/'}. U Facebooku lze zadat i číselné ID stránky.</p>
    ${
      setup
        ? `<p>${details}</p>
      <label>Adresa pro přesměrování<span class="field">${esc(c.redirect)}</span></label>
      <label>${li ? 'Client ID' : 'App ID'}<input id="client" autocomplete="off"></label>
      <label>${li ? 'Client secret' : 'App secret'}<input id="secret" type="password" autocomplete="off"></label>`
        : `<button class="link" data-action="edit" data-id="${id}">Změnit údaje aplikace</button>`
    }
    <div class="actions">${button('close', 'Zrušit')}${button('authorize', 'Pokračovat', 'arrow-right', 'primary', 'data-id="' + id + '"')}</div>
    <details class="rules"><summary>Už mám přístupový token</summary>
      <p>${li ? 'Použijte členský token správce s uvedenými oprávněními.' : 'Použijte Page Access Token pro svou stránku s oprávněním pages_read_engagement.'} Po vypršení platnosti je nutný nový token.</p>
      <label>Access token<input id="page-token" type="password" autocomplete="off"></label>
      <div class="actions">${button('page-token', 'Připojit tokenem', 'link-2', '', 'data-id="' + id + '"')}</div>
    </details>`,
  )
}
function pageSettings() {
  const connected = pageIds.filter((id) => !demoMode && connections[id]?.name)
  return `<details class="rules"><summary>${logo('li')}${logo('fb')}LinkedIn a Facebook · ${connected.length}/2 připojeno</summary>
    <p>B26 a B27 · zveřejněné příspěvky stránek za období v pražském čase. C26 a C27 · aktuální počty sledujících.</p>
    ${pageIds.map((id) => `<p>${pages[id].name} · ${esc(connected.includes(id) ? connections[id].name : 'bez dat')}</p>`).join('')}
    <button class="link" data-action="sources">Spravovat ve Zdrojích dat</button></details>`
}

function sources() {
  return `<div class="title"><div><h1>Zdroje dat</h1><p class="subtitle">Připojte své účty nebo nahrajte denní statistiky ze souboru CSV.</p></div>${button('overview', 'Zobrazit přehled', 'layout-dashboard', 'primary')}</div>
    ${demoMode ? `<div class="notice">${icon('info')}Zobrazují se ukázková data. Po přidání prvního zdroje uvidíte pouze vlastní data.</div>` : ''}
    <div class="grid">${keys
      .map((id) => {
        if (id === 'libsyn') return libsynSource(files.libsyn)
        const c = connections[id] || {},
          file = files[id],
          live = c.name || file
        const info = {
          ga: 'Návštěvy, noví uživatelé a míra zapojení ve službě GA4.',
          yt: 'Zhlédnutí, doba sledování a změny počtu odběratelů kanálu.',
          tk: 'Dosavadní zhlédnutí veřejných videí podle data vydání a aktuální počet sledujících.',
        }
        return `<section class="source panel"><div class="cardtop"><span class="row">${logo(id)}${names[id]}</span></div>
        <span class="tag ${live ? 'live' : ''}">${file ? 'Soubor CSV' : live ? 'Připojeno' : 'Nepřipojeno'}</span>
        <p>${file ? esc(file.name) + '<br>' + period(file.rows[0].date, file.rows.at(-1).date) : c.name ? esc(c.name) : info[id]}</p>
        ${c.properties?.length ? propertySelect(c) : ''}
        <div class="buttons">${!file ? button('connect', live ? 'Znovu připojit' : 'Připojit účet', 'link-2', live ? '' : 'primary', 'data-id="' + id + '"') : ''}${!c.name ? button('import', file ? 'Nahradit CSV' : 'Nahrát CSV', 'upload', '', 'data-id="' + id + '"') : ''}${live ? button('remove', file ? 'Odebrat soubor' : 'Odpojit účet', 'unlink', 'danger', 'data-id="' + id + '"') : ''}</div></section>`
      })
      .join('')}</div>
    ${pageSources()}
    <div class="between foot"><span class="row">${icon('lock-keyhole')}Statly data pouze čte.</span><button class="link" data-action="help">${icon('circle-help')}Jak připojit účty</button></div>`
}
function historyPage() {
  return `<div class="title"><div><h1>Historie</h1><p class="subtitle">Reporty uložené v tomto prohlížeči</p></div>${button('overview', 'Zobrazit přehled', 'layout-dashboard', 'primary')}</div>${saved.length ? `<section class="panel list">${saved.map((r, i) => `<article class="between"><div><h3>${esc(r.name)}</h3><div class="subtitle">${new Date(r.date).toLocaleString('cs-CZ')}${r.demo ? ' · Ukázková data' : ''}</div></div><div class="actions">${button('open', 'Otevřít', 'file-text', '', 'data-id="' + i + '"')}<button class="icon" aria-label="Smazat" data-action="delete" data-id="${i}">${icon('trash-2')}</button></div></article>`).join('')}</section>` : `<div class="panel empty">${icon('history')}<h2>Zatím tu nejsou žádné reporty</h2><p class="subtitle">V přehledu klikněte na „Uložit do historie“.</p></div>`}`
}
function render() {
  const page = route()
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.hash === '#' + page))
  $('#mode').textContent = demoMode ? 'Ukázková data' : 'Vlastní data'
  $('#mode').className = demoMode ? '' : 'live'
  main.innerHTML = { overview, sources, history: historyPage }[page]()
  document.title = 'Statly – ' + $('h1').textContent
  activate()
}

function dateFields(a, b, main = false) {
  const n = days(a, b)
  const controls = [
    ['custom', 'Vlastní'],
    [7, 'Týden · 7 dní'],
    [30, 'Měsíc · 30 dní'],
    [365, 'Rok · 365 dní'],
  ]
  const selected = b === yesterday() && [7, 30, 365].includes(n) ? n : 'custom'
  return `<div class="calendar-controls">
   <div class="range modes">${controls.map(([kind, title]) => `<button type="button" class="${kind === selected ? 'selected' : ''}" data-period="${kind}" aria-pressed="${kind === selected}">${title}</button>`).join('')}</div>
   <div class="dates"><label>Od<input type="date" id="start" min="2000-01-01" max="${today()}" value="${a}"></label><label>Do<input type="date" id="end" min="2000-01-01" max="${today()}" value="${b}"></label></div>
   <p class="subtitle">Předvolby zahrnují poslední celé dny do včerejška.${main ? ' Porovnáváme se stejně dlouhým předchozím obdobím.' : ''}</p>
   ${main ? `<div class="range shortcuts">${[14, 90].map((t) => `<button data-action="preset" data-id="${t}" class="${n === t && b === yesterday() ? 'selected' : ''}">${t} dní</button>`).join('')}</div>` : ''}
   </div>`
}
function setupDates() {
  const root = dlg.querySelector('.calendar-controls'),
    first = $('#start'),
    last = $('#end')
  const modes = [...root.querySelectorAll('[data-period]')]
  function changeMode(kind) {
    for (const mode of modes) {
      const on = mode.dataset.period === kind
      mode.classList.toggle('selected', on)
      mode.setAttribute('aria-pressed', String(on))
    }
    root.querySelectorAll('.shortcuts button').forEach((button) => button.classList.remove('selected'))
    if (kind === 'custom') return
    ;[first.value, last.value] = rollingRange(Number(kind))
  }
  for (const mode of modes) mode.onclick = () => changeMode(mode.dataset.period)
  first.oninput = last.oninput = () => changeMode('custom')
}
function dateDialog() {
  show(
    'Vyberte období',
    dateFields(start, end, true) +
      `<div class="actions">${button('close', 'Zrušit')}${button('apply', 'Použít', null, 'primary')}</div>`,
  )
  setupDates()
}
// Store only explicitly confirmed totals. A calculated value never becomes
// the basis of another calculation and is always rechecked against Analytics.
function subscriberEditor(root, channelId, end, update, csvCount) {
  const key = channelId ? 'yt-closing.' + channelId : null
  const todayPT = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles' }).format(new Date())
  const caption = period(end, end)
  if (end >= todayPT) {
    root.innerHTML =
      '<p class="subtitle">C24 · Den ' +
      caption +
      ' ještě v pacifickém čase YouTube neskončil. Stav zůstává prázdný.</p>'
    return
  }
  const balances = key ? read(key, {}) : {}
  const valid = (n) => Number.isSafeInteger(n) && n >= 0
  if (!key && valid(csvCount)) balances[end] = csvCount
  const nearest = () =>
    Object.keys(balances)
      .filter((d) => /^\d{4}-\d\d-\d\d$/.test(d) && d < todayPT && valid(balances[d]))
      .sort(
        (l, r) => Math.abs(Date.parse(l) - Date.parse(end)) - Math.abs(Date.parse(r) - Date.parse(end)),
      )[0]
  root.innerHTML = `<details class="rules" id="yt-balance">
    <summary>${logo('yt')}<span id="yt-summary"></span></summary>
    <p id="yt-explain" role="status"></p>
    <p>Pro přesný stav můžete zadat celkový počet odběratelů na konci dne podle pacifického času YouTube. Nepoužívejte denní přírůstek ani zaokrouhlený veřejný údaj.</p>
    <p><a href="https://studio.youtube.com/" target="_blank" rel="noopener noreferrer">YouTube Studio</a> → Analytika → Přehled → V reálném čase → Zobrazit aktuální počet. V grafu vyberte ukončený den.</p>
    ${key ? '<p>Stačí jeden známý stav. Pro ostatní data Statly přičte nebo odečte úplné denní změny z YouTube Analytics. Zadané stavy si zapamatuje tento prohlížeč pro tento kanál.</p>' : '<p>Bez ověřeného připojení ke kanálu můžete zadat jen stav k datu „Do“ pro tento export.</p>'}
    <form id="yt-confirm">
      <div class="dates"><label>Datum známého stavu<input id="yt-day" type="date" min="2000-01-01" max="${shift(todayPT, -1)}" value="${end}" required ${key ? '' : 'disabled'}></label>
      <label>Odběratelé celkem<input id="yt-count" type="text" inputmode="numeric" required autocomplete="off"></label></div>
      <div class="actions"><button type="button" class="link" id="yt-remove" hidden>Odstranit tento stav</button><button type="submit" class="btn primary">${key ? 'Uložit a použít' : 'Použít pro C24'}</button></div>
    </form>
  </details>`
  const box = root.querySelector('details'),
    form = root.querySelector('form'),
    day = root.querySelector('#yt-day'),
    count = root.querySelector('#yt-count'),
    message = root.querySelector('#yt-explain'),
    summary = root.querySelector('#yt-summary'),
    remove = root.querySelector('#yt-remove'),
    download = $('#br-save')
  function refreshInput() {
    count.value = balances[day.value] ?? ''
    remove.hidden = !key || !valid(balances[day.value])
  }
  function display(value, explanation) {
    update(value)
    summary.textContent =
      'C24 · ' + caption + ' · ' + (value == null ? 'Chybí stav odběratelů' : num(value) + ' odběratelů')
    message.textContent = explanation
    box.open = value == null
  }
  async function resolve() {
    const date = nearest()
    if (!date && !key)
      return display(
        null,
        'Rozhraní API YouTube neposkytuje přesný historický stav. Bez výchozího údaje zůstane C24 prázdné.',
      )
    if (date === end)
      return display(
        balances[end],
        !key && csvCount === balances[end]
          ? 'Stav k datu „Do“ ze sloupce End of day subscribers v CSV.'
          : 'Použit potvrzený stav přímo k datu „Do“.',
      )
    const anchor = date ? { channelId, date, count: balances[date] } : null
    update(null)
    summary.textContent = 'C24 · Ověřuji denní změny odběratelů…'
    message.textContent = ''
    const controls = [download, $('#br-back'), ...form.elements].filter(Boolean)
    controls.forEach((el) => {
      el.disabled = true
    })
    try {
      const query = anchor ? { subscriberAnchor: anchor } : { estimateChannelId: channelId }
      const result = await api('review/yt', { start: end, end, ...query })
      if (result.channelId !== channelId || result.date !== end || !valid(result.count))
        throw Error('Výsledek neodpovídá zvolenému datu nebo kanálu.')
      if (!anchor) {
        if (
          result.source !== 'lifetime-net' ||
          !valid(result.gained) ||
          !valid(result.lost) ||
          result.count !== result.gained - result.lost
        )
          throw Error('Chybí údaje pro odhad z YouTube Analytics. Zkontrolujte aktualizaci Statly.')
        display(
          result.count,
          'YouTube Analytics od založení kanálu (' +
            period(result.first, result.first) +
            ') do zvoleného dne eviduje ' +
            num(result.gained) +
            ' získaných a ' +
            num(result.lost) +
            ' ztracených odběratelů. Rozdíl se může kvůli neúplné historii nebo opravám YouTube lišit od Studia. Do CSV se uloží číslo bez zaokrouhlení.',
        )
        summary.textContent = 'C24 · ' + caption + ' · odhad z YouTube Analytics · ' + num(result.count)
        return
      }
      const diff = result.count - anchor.count
      const info =
        'Výpočet ze stavu ' +
        num(anchor.count) +
        ' k ' +
        period(date, date) +
        ' a denních změn z YouTube Analytics (' +
        (diff > 0 ? '+' : '') +
        num(diff) +
        ').'
      display(result.count, info)
      summary.textContent += ' · výpočet z ' + period(date, date)
    } catch (e) {
      display(null, e.message)
    } finally {
      controls.forEach((el) => {
        el.disabled = false
      })
    }
  }
  function change(value) {
    const next = { ...balances }
    if (value == null) delete next[day.value]
    else next[day.value] = value
    try {
      if (key) save(key, next)
    } catch {
      message.textContent = 'Stav se nepodařilo uložit v prohlížeči.'
      return
    }
    if (value == null) delete balances[day.value]
    else balances[day.value] = value
    day.value = end
    refreshInput()
    resolve()
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    const raw = count.value.trim()
    const value = Number(raw.replace(/[\s,]/g, ''))
    if (!/^(?:\d+|\d{1,3}(?:\s\d{3})+|\d{1,3}(?:,\d{3})+)$/.test(raw) || !valid(value)) {
      message.textContent = 'Zadejte celý nezáporný počet odběratelů.'
      return
    }
    change(value)
  }
  day.onchange = refreshInput
  remove.onclick = () => change(null)
  refreshInput()
  resolve()
}

function spotifySection(settings) {
  const url = showUrl(settings.spotifyId)
  const available = document.documentElement.dataset.statlySpotify === '2'
  return `<details class="rules" id="br-spotify">
  <summary>${logo('spotify')}<span>Spotify · B25 a C25 · ${available && url ? 'Automaticky' : 'Nastavení'}</span></summary>
  <p>B25 · Počet vydaných dílů podle seznamu Libsyn za vybrané období.</p>
  <p>C25 · Při každém náhledu načte Statly aktuální počet sledujících pro všechna období. Záložku Spotify otevře a zavře na pozadí.</p>
  <label>Adresa pořadu ve Spotify for Creators<input type="url" autocomplete="off" id="sp-url" value="${esc(url)}" placeholder="https://creators.spotify.com/home/show/…" /></label>
  <p>Vložte adresu domovské stránky pořadu z <a href="https://creators.spotify.com/" target="_blank" rel="noopener noreferrer">Spotify for Creators</a>. Při náhledu se v tomto prohlížeči uloží pouze ID pořadu. Vymazáním pole načítání vypnete.</p>
  <p id="sp-status" role="status">${available ? 'Rozšíření je připravené.' : 'Načtěte v Chromu rozšíření Statly-Podcasts a obnovte Statly.'}</p>
 </details>`
}

async function refreshSpotify(showId) {
  if (!showId) return { note: 'V části Spotify zadejte adresu pořadu ze Spotify for Creators.' }
  if (document.documentElement.dataset.statlySpotify !== '2')
    return { note: 'V Chromu načtěte rozšíření Statly-Podcasts a obnovte Statly.' }
  const status = $('#sp-status')
  const id = crypto.randomUUID()
  status.textContent = 'Načítám aktuální počet sledujících…'
  const response = await new Promise((resolve) => {
    const finish = (data) => {
      clearTimeout(timer)
      document.removeEventListener('statly:spotify-result', receive)
      resolve(data)
    }
    const receive = (e) => {
      try {
        const response = JSON.parse(e.detail)
        if (response?.id === id) finish(response)
      } catch {}
    }
    const timer = setTimeout(() => finish({ reason: 'timeout' }), 24000)
    document.addEventListener('statly:spotify-result', receive)
    document.dispatchEvent(
      new CustomEvent('statly:spotify-query', { detail: JSON.stringify({ id, showId }) }),
    )
  })
  if (Number.isSafeInteger(response?.count) && response.count >= 0) {
    const note = 'Spotify for Creators · načteno ' + new Date().toLocaleTimeString('cs-CZ')
    status.textContent = num(response.count) + ' sledujících · ' + note
    return { count: response.count, note }
  }
  const note =
    {
      signin: 'Přihlaste se do Spotify for Creators ve stejném profilu Chromu a zkuste náhled znovu.',
      show: 'Spotify otevřelo jiný pořad. Zkontrolujte adresu pořadu a zkuste to znovu.',
      timeout: 'Spotify neodpovědělo včas. Zkuste náhled znovu.',
      closed: 'Záložka Spotify byla zavřena před načtením. Zkuste náhled znovu.',
      extension: 'Zkontrolujte oprávnění rozšíření Statly-Podcasts a obnovte Statly.',
    }[response?.reason] ||
    'Nepodařilo se ověřit přesný počet sledujících. Zkontrolujte přihlášení do Spotify.'
  status.textContent = note
  return { note }
}

function reviewDialog() {
  const settings = read('review-settings', {})
  const sourceFiles = demoMode ? {} : files
  const properties = demoMode ? [] : connections.ga?.properties || []
  const gaFile = sourceFiles.ga
  const ytApi = !demoMode && connections.yt?.name
  const availableGA = gaFile || properties.length
  const propertyChoices = gaFile ? [['csv', gaFile.name]] : properties.map((p) => [p.id, p.name])
  const pick = (key, caption, items, blank = 'Nevyplňovat') =>
    `<label class="mapping"><span>${esc(caption)}</span><select data-key="${key}"><option value="">${blank}</option>${items.map(([v, name]) => `<option value="${esc(v)}" ${settings[key] === v ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>`
  const mapping = availableGA
    ? `<details class="rules" ${!siteRows.some((i) => propertyChoices.some(([key]) => settings['row' + i] === key)) ? 'open' : ''}>
    <summary>${logo('ga')}Google Analytics · přiřazení webů</summary>
    <p>Každému webu vyberte vlastní zdroj. Nastavení si zapamatuje tento prohlížeč.</p>
    <p>B · celkové návštěvy (relace). C · unikátní návštěvníci za celé období.</p>
    <hr>${siteRows.map((i) => pick('row' + i, i + ' · ' + template[i - 1][0], propertyChoices)).join('')}
    ${gaFile ? '<p>Denní CSV nelze použít k výpočtu unikátních uživatelů za více dní. Pro tento údaj připojte GA4.</p>' : ''}</details>`
    : ''
  const yt =
    ytApi || sourceFiles.yt
      ? `<details class="rules">
  <summary>${logo('yt')}YouTube · ${esc(ytApi || sourceFiles.yt.name)}</summary>
  ${ytApi ? `<label>Výrazy v názvu epizod (oddělte čárkou)<input id="podcast-keywords" maxlength="300" value="${esc(settings.keywords || 'podcast')}"></label><p>B24 · nová videa s některým z těchto výrazů. C24 · stav k datu „Do“ v pacifickém čase. Bez potvrzeného stavu se použije odhad z YouTube Analytics od založení kanálu. B33 · zhlédnutí epizod a stažení IAB z Libsyn. B34 · zhlédnutí všech ostatních videí.</p>` : '<p>B34 vyžaduje sloupec Shorts views. C24 používá hodnotu End of day subscribers k datu „Do“. Lze ji doplnit i v náhledu.</p>'}</details>`
      : ''
  const podcast = sourceFiles.libsyn
  const automatic = !demoMode && autoEpisodes()
  const libsyn = automatic
    ? `<details class="rules" id="br-libsyn"><summary>${logo('libsyn')}<span>Libsyn · IAB · Automaticky</span></summary>
    <p>B25 a B32 · počet dílů vydaných ve zvoleném období. B33 · jejich dosavadní stažení ze sloupce Total včetně pozdějších stažení a zhlédnutí podcastu na YouTube za období.</p>
    <p>Statly načte Episode Totals u aktivního pořadu na pozadí. ${libsynLink}</p></details>`
    : podcast
      ? `<div class="br-source">${logo('libsyn')}<div><strong>Libsyn · IAB</strong><p>${podcast.batches ? 'B32 · počet vydaných dílů. B33 · jejich dosavadní stažení IAB včetně pozdějších stažení a zhlédnutí podcastu na YouTube za období.' : 'B33 · stažení všech epizod a zhlédnutí podcastu na YouTube'}</p><button class="link" id="br-libsyn-dates">Použít poslední import · ${period(podcast.last.start, podcast.last.end)}</button></div></div>`
      : ''
  const tk = sourceFiles.tk
    ? `<div class="br-source">${logo('tk')}<div><strong>TikTok · ${esc(sourceFiles.tk.name)}</strong><p>B35 · denní zhlédnutí · ${period(sourceFiles.tk.rows[0].date, sourceFiles.tk.rows.at(-1).date)}</p><button id="br-file-dates" class="link">Použít období souboru</button></div></div>`
    : ''
  show(
    'Business Review · CSV',
    `<section id="br-config">
    ${dateFields(start, end)}
    <div class="br-settings">${mapping}${yt}${demoMode ? '' : spotifySection(settings)}${tk}${libsyn}${pageSettings()}</div>
    ${demoMode ? '<div class="notice">Ukázková čísla do CSV nevkládáme. Pro vyplnění přidejte vlastní zdroje.</div>' : ''}
    ${!demoMode && connections.tk?.name ? '<p>Pro B35 nahrajte denní Overview.csv. TikTok API uvádí dosavadní zhlédnutí videí podle data vydání.</p>' : ''}
    <p class="subtitle">Chybějící údaje zůstanou prázdné. Nuly označují skutečně naměřené hodnoty.</p>
    <div class="actions">${button('close', 'Zrušit')}<button class="btn primary" id="br-fetch">${icon('table-2')}Zobrazit náhled</button></div>
  </section><section id="br-result" hidden></section>`,
  )
  dlg.className = 'review-modal'
  setupDates()
  const config = $('#br-config'),
    result = $('#br-result'),
    submit = $('#br-fetch'),
    error = dlg.querySelector('.error')
  if (podcast && !automatic)
    $('#br-libsyn-dates').onclick = () => {
      $('[data-period=custom]').click()
      $('#start').value = podcast.last.start
      $('#end').value = podcast.last.end
    }
  if (sourceFiles.tk)
    $('#br-file-dates').onclick = () => {
      $('[data-period=custom]').click()
      $('#start').value = sourceFiles.tk.rows[0].date
      $('#end').value = sourceFiles.tk.rows.at(-1).date
    }
  submit.onclick = async () => {
    error.textContent = ''
    const a = $('#start').value,
      b = $('#end').value
    const opts = Object.fromEntries(
      [...config.querySelectorAll('select[data-key]')].map((e) => [e.dataset.key, e.value]),
    )
    delete settings.playlist
    delete settings.playlists
    try {
      validateRange(a, b)
      const assignments = siteRows.map((i) => opts['row' + i]).filter(Boolean)
      if (new Set(assignments).size !== assignments.length)
        throw Error('Stejný zdroj GA4 je přiřazen více řádkům. Vyberte ho pouze jednou.')

      if (ytApi) opts.keywords = $('#podcast-keywords').value.trim() || 'podcast'
      if (!demoMode) {
        try {
          opts.spotifyId = spotifyId($('#sp-url').value)
        } catch (e) {
          $('#br-spotify').open = true
          $('#sp-url').focus()
          throw e
        }
      }
      if (!demoMode) save('review-settings', { ...settings, ...opts })
      const warnings = [],
        cells = {}
      const missing = (key) => warnings.push(key + ' · Pro zvolené období nejsou k dispozici úplná data.')
      const fill = (key, value) => {
        if (Number.isSafeInteger(value) && value >= 0) cells[key] = value
        else missing(key)
      }
      const pending = config.querySelectorAll('button,input,select')
      pending.forEach((el) => (el.disabled = true))
      submit.textContent = automatic ? 'Načítám Libsyn a další zdroje…' : 'Načítám data…'
      const request = async (id, payload) => {
        try {
          return await api('review/' + id, { start: a, end: b, ...payload })
        } catch (e) {
          warnings.push((pages[id]?.name || names[id]) + ' · ' + e.message)
          return null
        }
      }
      const [liveEpisodes, spotify, ga, ytResponse, ...social] = await Promise.all([
        automatic
          ? fetchEpisodes(a, b).catch((e) => {
              warnings.push('Libsyn · ' + e.message + ' B25, B32 a B33 zůstávají prázdné.')
              return null
            })
          : null,
        demoMode ? null : refreshSpotify(opts.spotifyId),
        assignments.length && !gaFile ? request('ga', { properties: assignments }) : null,
        ytApi ? request('yt', { keywords: opts.keywords }) : null,
        ...pageIds.map((id) => (!demoMode && connections[id]?.name ? request(id, {}) : null)),
      ])
      if (!config.isConnected || !dlg.open) return
      social.forEach((value, i) => {
        if (!value) return
        const { row } = pages[pageIds[i]]
        if (value.posts != null) fill('B' + row, value.posts)
        if (value.followers != null) fill('C' + row, value.followers)
        warnings.push(...(value.warnings || []))
      })
      for (const row of siteRows) {
        const property = opts['row' + row]
        if (!property) continue
        const metrics = ga?.[property]
        if (metrics?.error) {
          warnings.push('Řádek ' + row + ' · ' + metrics.error)
          continue
        }
        if (metrics?.warning) warnings.push('Řádek ' + row + ' · ' + metrics.warning)
        if (!metrics && !gaFile) continue
        fill('B' + row, gaFile ? dailyTotal(gaFile, 'sessions', a, b) : metrics.sessions)
        fill(
          'C' + row,
          gaFile ? (a === b ? dailyTotal(gaFile, 'totalUsers', a, b) : null) : metrics.totalUsers,
        )
      }
      if (sourceFiles.tk) {
        const views = dailyTotal(sourceFiles.tk, 'views', a, b)
        if (views == null)
          warnings.push(
            'B35 · V souboru TikTok chybí data za část období. Vyberte období souboru nebo nahrajte aktuální Overview.csv.',
          )
        else fill('B35', views)
      }
      if (sourceFiles.yt) {
        if (sourceFiles.yt.rows.some((r) => r.shorts != null))
          fill('B34', dailyTotal(sourceFiles.yt, 'shorts', a, b))
      }
      // A server left running from an older release can return playlist totals
      // or YouTube's own Shorts split. Neither can be used for title-based figures.
      const channel = ytResponse?.classification === 'title' ? ytResponse : null
      const legacyYouTube = ytResponse && !channel
      if (legacyYouTube) {
        warnings.push(
          'YouTube · Server stále používá starší pravidla. Jeho údaje jsme vynechali. Ukončete Statly v Docku i případný server v Terminálu. Ověřte, že aktuální providers.js leží vedle server.js, a spusťte Statly znovu.',
        )
      }
      if (channel) {
        warnings.push(...(channel.warnings || []))
        if (channel.shorts != null) fill('B34', channel.shorts)
        if (channel.episodes != null) {
          fill('B24', channel.episodes)
          if (!automatic) fill('B32', channel.episodes)
        }
      }
      const released = automatic ? liveEpisodes : episodeSummary(podcast, a, b)
      if (released) fill('B32', released.count)
      if (spotify) {
        Object.assign(cells, spotifyRow(released, spotify.count))
        if (!released && !automatic)
          warnings.push('B25 · Doplňte v Libsyn seznam Episode Totals za celé období.')
        if (spotify.count == null) warnings.push('C25 zůstává prázdné. ' + spotify.note.trim())
      }
      const downloads = released?.downloads ?? (automatic ? null : libsynTotal(podcast, a, b))
      const combined = combinedViews(downloads, channel?.podcastViews)
      if (combined != null) fill('B33', combined)
      else if ((automatic ? released : podcast || channel?.podcastViews != null) && !legacyYouTube) {
        const needed = []
        if (downloads == null) needed.push('úplná data IAB z Libsyn')
        if (channel?.podcastViews == null) needed.push('zhlédnutí podcastu na YouTube')
        warnings.push('B33 zůstává prázdné. Pro toto období chybí ' + needed.join(' a ') + '.')
      }
      config.hidden = true
      result.hidden = false
      result.innerHTML = `<div class="between"><strong>${period(a, b)}</strong><button class="link" id="br-back">${icon('pencil')}Upravit</button></div>
       ${downloads != null ? `<div class="notice">${logo('libsyn')}<div><strong>Libsyn · ${released ? num(released.count) + ' ' + episodeWord(released.count) + ' · ' : ''}${num(downloads)} stažení IAB${released ? ' dosud' : ''}</strong>${combined != null ? `<br>B33 · ${num(downloads)} + ${num(channel.podcastViews)} = <strong>${num(combined)}</strong>` : ''}</div></div>` : ''}
       ${channel?.podcastViews != null ? `<div class="notice">${logo('yt')}<div><strong>Podcast · ${num(channel.podcastViews)} zhlédnutí na YouTube</strong>${channel.shorts != null ? '<br>Ostatní videa · ' + num(channel.shorts) + ' zhlédnutí' : ''}</div></div>` : ''}
       ${spotify && (released || spotify.count != null) ? `<div class="notice" id="sp-result">${logo('spotify')}<div><strong>Spotify${released ? ' · B25 · ' + num(released.count) + ' ' + episodeWord(released.count) + ' podle Libsyn' : ''}</strong>${spotify.count != null ? '<br>C25 · ' + num(spotify.count) + ' sledujících · ' + esc(spotify.note.trim()) : ''}</div></div>` : ''}
       ${ytApi || sourceFiles.yt ? '<section id="br-subs"></section>' : ''}
       ${cells.C26 != null || cells.C27 != null ? '<p class="subtitle">C26 a C27 · stav sledujících při načtení náhledu.</p>' : ''}
       ${cells.B27 != null ? '<p class="subtitle">Facebook může omezit historii na přibližně 600 příspěvků za rok.</p>' : ''}
       ${warnings.length ? `<div class="notice warn">${warnings.map(esc).join('<br>')}</div>` : ''}
       <div class="br-info between"><span id="filled"></span><button class="btn primary" id="br-save">${icon('download')}Stáhnout CSV</button></div>
       <div class="br-scroll"><table class="br-table" aria-label="Náhled Business Review"></table></div>`
      result.querySelector('#br-back').onclick = () => {
        config.hidden = false
        result.hidden = true
        dlg.scrollTop = 0
      }
      const renderTable = (value) => {
        if (value == null) delete cells.C24
        else fill('C24', value)
        const rows = table(a, b, cells)
        result.querySelector('#filled').textContent = 'Vyplněno · ' + Object.keys(cells).length
        result.querySelector('table').innerHTML =
          `<thead><tr><th></th><th>A</th><th>B</th><th>C</th></tr></thead><tbody>${rows.map((row, i) => `<tr class="${[0, 1, 13, 22, 28, 30, 35].includes(i) ? 'br-section' : ''}"><th>${i + 1}</th>${row.map((v) => (typeof v === 'number' ? `<td class="br-value">${num(v)}</td>` : `<td>${esc(v)}</td>`)).join('')}</tr>`).join('')}</tbody>`
        result.querySelector('#br-save').onclick = () =>
          download(
            toCSV(rows, window.Papa),
            'Business Review - DATASET ' + a + ' - ' + b + '.csv',
            'text/csv',
          )
      }
      renderTable(null)
      if (ytApi || sourceFiles.yt)
        subscriberEditor(
          result.querySelector('#br-subs'),
          channel?.channelId,
          b,
          renderTable,
          !ytApi && sourceFiles.yt ? dailyTotal(sourceFiles.yt, 'endSubscribers', b, b) : null,
        )
      activate()
      dlg.scrollTop = 0
    } catch (e) {
      error.textContent = e.message
    } finally {
      config.querySelectorAll('button,input,select').forEach((el) => (el.disabled = false))
      submit.innerHTML = icon('table-2') + 'Zobrazit náhled'
      activate()
    }
  }
}
function libsynSource(file) {
  if (autoEpisodes())
    return `<section class="source panel"><div class="cardtop"><span class="row">${logo('libsyn')}Libsyn</span></div>
    <span class="tag live">Automaticky · Chrome</span><p>Statly čte Episode Totals · IAB u aktivního pořadu. Při načítání nechte záložku na pozadí.</p>
    <div class="buttons">${libsynLink}${button('libsyn-toggle', 'Přejít na ruční import', 'clipboard-paste')}</div></section>`
  const daily = file?.rows || []
  const last = file?.last
  return `<section class="source panel"><div class="cardtop"><span class="row">${logo('libsyn')}Libsyn</span></div>
  <span class="tag ${file ? 'live' : ''}">${file ? 'Uložená data' : 'Nepřipojeno'}</span>
  <p>${file ? 'Poslední import<br>' + period(last.start, last.end) : 'Vložte tabulku Episode Totals. Statly spočítá vydané díly a jejich stažení IAB.'}</p>
  ${daily.length ? '<small>Denní údaje · ' + daily.length + ' ' + (daily.length === 1 ? 'den' : daily.length < 5 ? 'dny' : 'dní') + '</small>' : ''}
  <div class="buttons">${hasLibsynExtension() ? button('libsyn-toggle', 'Načítat automaticky', 'refresh-cw') : ''}${button('libsyn', 'Vložit tabulku', 'clipboard-paste', 'primary')}
  ${file ? button('remove', 'Odebrat data', 'unlink', 'danger', 'data-id="libsyn"') : '<a class="btn" target="_blank" rel="noopener noreferrer" href="https://five.libsyn.com/">Otevřít Libsyn ' + icon('external-link') + '</a>'}</div></section>`
}
function episodeDialog(initial = '') {
  show(
    'Libsyn · Episode Totals',
    `
    <p>V Libsyn zkopírujte tabulku <strong>Episode Totals · IAB</strong> od názvu dílu až po <strong>Total</strong>. Můžete vložit více stránek najednou.</p>
    <textarea id="episode-input" class="field" rows="4" aria-label="Episode Totals" placeholder="Vložte tabulku pomocí Ctrl + V (Mac ⌘ V)" spellcheck="false"></textarea>
    <div id="episode-months" aria-live="polite"></div>
    <div class="between episode-bottom"><button class="link" data-action="libsyn-daily">Denní statistiky</button><button class="btn" data-action="close">Zavřít</button></div>`,
  )
  const input = $('#episode-input'),
    result = $('#episode-months'),
    error = dlg.querySelector('.error')
  input.oninput = () => {
    error.textContent = ''
    result.innerHTML = ''
    if (!input.value.trim()) return
    try {
      const groups = episodeTable(input.value)
      result.innerHTML = `<p>Vyberte měsíc k uložení. Ověřte, že jste vložili všechny jeho díly.</p>
      <div class="episode-grid"><div><span>Měsíc vydání</span><span>Díly</span><span>Stažení IAB</span></div>
      ${groups.map((g) => `<button data-month="${g.key}"><span>${monthLabel(g.key)}</span><strong>${num(g.rows.length)}</strong><strong>${num(g.downloads)}</strong>${icon('arrow-right')}</button>`).join('')}</div>
      <p class="subtitle">Sloupec Total zahrnuje i stažení po skončení měsíce. Nové vložení stejného měsíce nahradí jeho dřívější hodnoty.</p>`
      activate()
      for (const row of result.querySelectorAll('button')) {
        row.onclick = async () => {
          try {
            const selected = groups.find((g) => g.key === row.dataset.month)
            const item = saveEpisodes(files.libsyn, selected)
            const next = { ...files, libsyn: item }
            save('files', next)
            files = next
            start = item.last.start
            end = item.last.end
            rememberRange()
            demoMode = false
            tab = 'all'
            go('overview')
            await refresh()
            toast(
              monthLabel(selected.key) +
                ' · ' +
                selected.rows.length +
                ' ' +
                episodeWord(selected.rows.length) +
                ' · ' +
                num(selected.downloads) +
                ' stažení IAB',
            )
          } catch (e) {
            handle(e)
          }
        }
      }
    } catch (e) {
      error.textContent = e.message
    }
  }
  input.value = initial
  input.oninput()
  input.focus()
}
const monthLabel = (key) =>
  new Intl.DateTimeFormat('cs-CZ', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(key + '-01'),
  )
const episodeWord = (n) => (n === 1 ? 'díl' : n >= 2 && n <= 4 ? 'díly' : 'dílů')
document.addEventListener('paste', (e) => {
  if (dlg.open || route() === 'history' || e.target.closest('input,textarea,[contenteditable]')) return
  const pasted = e.clipboardData?.getData('text/plain') || ''
  if (!/first\s*7\s+first\s*30\s+first\s*90\s+total/i.test(pasted)) {
    try {
      episodeTable(pasted)
    } catch {
      return
    }
  }
  e.preventDefault()
  episodeDialog(pasted)
})

function libsynDialog(incoming = '') {
  show(
    'Libsyn · stažení IAB',
    `
    <p>V <a target="_blank" rel="noopener noreferrer" href="https://five.libsyn.com/">Libsyn</a> otevřete <strong>Stats → Statistics By Date Range</strong>. Vyberte období a zkontrolujte, že graf <strong>Total Daily Downloads</strong> zobrazuje IAB za celý podcast.</p>
    <div class="range modes lib-modes"><button id="ls-daily" class="selected" aria-pressed="true">Denní tabulka</button><button id="ls-period" aria-pressed="false">Celkový počet</button></div>
    <div id="ls-daily-body">
    <p>Vyberte <strong>Daily → View Table</strong>. Zkopírujte tabulku se záhlavím a vložte ji sem. Zkontrolujte, že tabulka pokrývá všechny dny a datum obsahuje rok.</p>
    <label>Datum a počet stažení<textarea class="field" rows="5" id="ls-table" spellcheck="false" placeholder="Date&#9;IAB Downloads&#10;2025-01-01&#9;100&#10;2025-01-02&#9;120"></textarea></label>
    <label class="ls-upload">Nebo vyberte denní CSV / TSV<input id="ls-file" type="file" accept=".csv,.tsv,.txt"></label></div>
    <div id="ls-period-body" hidden>
      <p>Zadejte součet z grafu za období vybrané v Libsyn. Součet platí pouze pro přesně toto období.</p>
      ${dateFields(start, end)}
      <label>Celkový počet stažení IAB<input type="text" inputmode="numeric" id="ls-count" placeholder="3 000"></label>
    </div>
    <div id="ls-preview" aria-live="polite"></div>
    <p class="subtitle">Údaje zůstanou v tomto prohlížeči. Přidávejte vždy stejný podcast. Při změně podcastu nejprve odeberte původní data.</p>
    <div class="actions">${button('close', 'Zrušit')}<button class="btn primary" id="ls-save" disabled>${icon('check')}Uložit a zobrazit</button></div>`,
  )
  setupDates()
  const field = $('#ls-table'),
    count = $('#ls-count'),
    preview = $('#ls-preview'),
    submit = $('#ls-save'),
    err = dlg.querySelector('.error')
  let daily = true,
    pending = null
  function update() {
    submit.disabled = true
    pending = null
    err.textContent = ''
    preview.innerHTML = ''
    if (!(daily ? field : count).value.trim()) return
    try {
      const rows = daily ? libsynTable(field.value, window.Papa) : []
      const a = daily ? rows[0].date : $('#start').value
      const b = daily ? rows.at(-1).date : $('#end').value
      if (!daily) validateRange(a, b)
      const total = daily ? rows.reduce((s, r) => s + r.downloads, 0) : downloadCount(count.value)
      if (!Number.isSafeInteger(total)) throw Error('Příliš velký součet.')
      const previous = files.libsyn
      const item = saveLibsyn(previous, rows, daily ? null : { start: a, end: b, value: total })
      item.last = { start: a, end: b }
      const missing = daily && libsynTotal(item, a, b) == null
      const overlap =
        previous &&
        (item.rows.length < previous.rows.length + rows.length ||
          item.totals.length < previous.totals.length + (daily ? 0 : 1))
      preview.innerHTML = `<div class="notice ${missing ? 'warn' : ''}"><div><strong>${num(total)} stažení IAB</strong><br>${period(a, b)}${daily ? ' · ' + rows.length + ' / ' + days(a, b) + ' dní' : ''}
       ${missing ? '<br>V tabulce chybí dny. Za neúplné období se součet do B33 nezapíše.' : ''}
       ${overlap ? '<br>Uložením nahradíte překrývající se údaje.' : ''}</div></div>`
      pending = item
      submit.disabled = false
    } catch (e) {
      err.textContent = e.message
    }
  }
  function toggle(mode) {
    daily = mode
    for (const [id, active] of [
      ['ls-daily', daily],
      ['ls-period', !daily],
    ]) {
      $('#' + id).classList.toggle('selected', active)
      $('#' + id).setAttribute('aria-pressed', String(active))
      $('#' + id + '-body').hidden = !active
    }
    update()
  }
  $('#ls-daily').onclick = () => toggle(true)
  $('#ls-period').onclick = () => toggle(false)
  for (const el of [field, count, $('#start'), $('#end')]) el.addEventListener('input', update)
  dlg.querySelector('.calendar-controls').addEventListener('click', update)
  $('#ls-file').onchange = async (e) => {
    const f = e.target.files[0]
    if (!f) return
    field.value = ''
    update()
    if (f.size > 4000000) {
      err.textContent = 'Vyberte soubor do 4 MB.'
      return
    }
    field.value = await f.text()
    update()
  }
  submit.onclick = async () => {
    update()
    if (!pending) return
    try {
      const next = { ...files, libsyn: pending }
      save('files', next)
      files = next
      end = pending.last.end
      start = days(pending.last.start, end) > 366 ? shift(end, -365) : pending.last.start
      rememberRange()
      demoMode = false
      tab = 'all'
      go('overview')
      await refresh()
      toast('Stažení IAB byla uložena.')
    } catch (e) {
      handle(e)
    }
  }
  if (incoming) {
    field.value = incoming
    update()
  }
}

function connect(id, edit = false) {
  if (pages[id]) return pageConnection(id, edit)
  const c = connections[id],
    tk = id === 'tk'
  const setup = edit || !c.ready
  show(
    'Připojit ' + names[id],
    `<p>${tk ? 'Použijte aplikaci TikTok s Login Kit a Display API. Vyžaduje oprávnění user.info.basic, user.info.stats a video.list.' : 'Přihlásíte se přes Google a povolíte přístup pouze pro čtení.'}</p>
   ${
     setup
       ? `<p>${tk ? '<a target="_blank" rel="noopener" href="https://developers.tiktok.com/apps/">TikTok for Developers</a> vyžaduje registrovanou HTTPS adresu.' : 'V <a target="_blank" rel="noopener" href="https://console.cloud.google.com/auth/clients">Google Cloud</a> vytvořte klienta OAuth typu Webová aplikace. Zapněte ' + (id === 'ga' ? 'Google Analytics Admin API a Google Analytics Data API' : 'YouTube Analytics API a YouTube Data API v3') + '. Do seznamu testovacích uživatelů přidejte svůj účet.'}</p>
   <label>Adresa pro přesměrování (Redirect URI)<span class="field">${esc(c.redirect)}</span></label>
   ${!tk ? `<p>Pro oba zdroje Google registrujte i druhou adresu <span class="field">${esc(connections[id === 'ga' ? 'yt' : 'ga'].redirect)}</span></p>` : ''}
   <label>${tk ? 'Client key' : 'Client ID'}<input id="client" autocomplete="off"></label>
   <label>Client secret<input id="secret" type="password" autocomplete="off"></label>`
       : `<button class="link" style="margin-top:16px" data-action="edit" data-id="${id}">Změnit údaje aplikace</button>`
   }
   <div class="actions">${button('close', 'Zrušit')}${button('authorize', 'Pokračovat', 'arrow-right', 'primary', 'data-id="' + id + '"')}</div>`,
  )
}
const headers = {
  ga: 'Datum;Návštěvy;Noví uživatelé;Relace s interakcí;Zobrazení',
  yt: 'Datum;Zhlédnutí;Doba sledování (hodiny);Odběratelé;To se mi líbí',
  tk: 'Datum;Zhlédnutí;To se mi líbí;Komentáře;Sdílení',
}
function fileDialog(id) {
  const tk = id === 'tk'
  const description = tk
    ? '<p>Vyberte původní <strong>Overview.csv</strong> z TikTok Studia. Sloupce ani data nemusíte upravovat.</p>'
    : '<p>Vyberte export s jedním řádkem za každý den. První dva sloupce šablony jsou povinné. Podporujeme české i anglické názvy a datum RRRR-MM-DD.</p><span class="field">' +
      headers[id] +
      '</span><br>'
  show(
    'Nahrát CSV · ' + names[id],
    `${description}
   <button class="link" style="margin-top:10px" data-action="template" data-id="${id}">${icon('download')}Stáhnout šablonu pro vlastní CSV</button>
   <label>Denní export (max. 4 MB)<input type="file" id="file" accept=".csv,.tsv,text/csv"></label>
   ${
     tk
       ? `<div id="year-wrap" hidden><label>Rok posledního dne exportu<select id="tk-year"></select></label><p class="subtitle">V souboru chybí rok. Zkontrolujte odhad podle období zvoleného v TikTok Studiu.</p></div>
    <div id="tk-preview" aria-live="polite"></div>
    <div id="range-wrap" hidden><label class="row"><input type="checkbox" id="tk-range" style="width:auto;margin:0" checked>Zobrazit celé období souboru</label></div>`
       : ''
   }
   <p class="subtitle">Data zůstanou v tomto prohlížeči. Pro srovnání nahrajte i předchozí období.</p>
   <div class="actions">${button('close', 'Zrušit')}${button('load', 'Nahrát data', 'upload', 'primary', 'data-id="' + id + '"')}</div>`,
  )
  if (!tk) return
  const picker = $('#file'),
    year = $('#tk-year'),
    summary = $('#tk-preview'),
    load = dlg.querySelector('[data-action="load"]')
  const err = dlg.querySelector('.error')
  load.disabled = true
  let csv = ''
  function preview() {
    load.disabled = true
    summary.innerHTML = ''
    err.textContent = ''
    $('#range-wrap').hidden = true
    try {
      const data = parseCSV('tk', csv, window.Papa, { endYear: year.value ? Number(year.value) : undefined })
      if (data.endYear) {
        const max = new Date().getFullYear()
        year.innerHTML = Array.from(
          { length: max - 1999 },
          (_, i) => '<option>' + (max - i) + '</option>',
        ).join('')
        year.value = String(data.endYear)
        $('#year-wrap').hidden = false
      }
      const first = data.rows[0].date,
        last = data.rows.at(-1).date
      const views = data.rows.reduce((total, row) => total + row.views, 0)
      const negative = data.rows.filter((row) => row.comments < 0).length
      summary.innerHTML = `<div class="notice" style="margin:16px 0 0"><div><strong>${period(first, last)}</strong><br>${num(data.rows.length)} řádků · ${num(views)} zhlédnutí${negative ? '<br>Záporné hodnoty komentářů započítáme se znaménkem.' : ''}</div></div>`
      $('#range-wrap').hidden = days(first, last) > 366
      load.disabled = false
    } catch (error) {
      err.textContent = error.message
    }
  }
  picker.onchange = async () => {
    load.disabled = true
    year.innerHTML = ''
    $('#year-wrap').hidden = true
    $('#range-wrap').hidden = true
    summary.innerHTML = ''
    err.textContent = ''
    const file = picker.files[0]
    if (!file) return
    if (file.size > 4194304) {
      err.textContent = 'Vyberte CSV do 4 MB.'
      return
    }
    try {
      const content = await file.text()
      if (!picker.isConnected || picker.files[0] !== file) return
      csv = content
      preview()
    } catch {
      err.textContent = 'Soubor se nepodařilo přečíst.'
    }
  }
  year.onchange = preview
}
function download(body, name, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([body], { type: type + ';charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
async function copy(body) {
  try {
    await navigator.clipboard.writeText(body)
  } catch {
    const area = document.createElement('textarea')
    area.value = body
    ;(dlg.open ? dlg : document.body).append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    if (!ok) throw Error('Povolte v prohlížeči přístup ke schránce.')
  }
  if (dlg.open) dlg.close()
  toast('Report byl zkopírován.')
}
function help() {
  show(
    'Nápověda',
    `<div class="help"><h3>Jak začít</h3><p>Ve Zdrojích dat připojte účet přes vlastní aplikaci Google Cloud nebo TikTok for Developers. Můžete také nahrát CSV bez nastavení API. Údaje z ukázky se s vašimi daty nemíchají.</p>
  <h3>Jak číst výsledky</h3><p>Čáry ukazují denní hodnoty. Procenta porovnávají dvě úplná, stejně dlouhá období. Pokud data chybí nebo je výchozí hodnota nulová, procenta neuvádíme. YouTube může mít několik dní zpoždění.</p>
  <p>TikTok API vrací dosavadní zhlédnutí veřejných videí vydaných ve zvoleném období. Pro denní zhlédnutí všech videí nahrajte přímo Overview.csv z TikTok Studia. Pokud chybí rok, zkontrolujte rok posledního dne v náhledu.</p>
  <h3>Libsyn</h3><p>V Chromu načtěte rozbalené rozšíření Statly-Podcasts a přihlaste se do Libsyn. Po obnovení Statly načte přehled i náhled CSV data automaticky. Ruční import lze zapnout ve Zdrojích dat. Zkopírujte řádky z Episode Totals v režimu IAB. V přehledu stiskněte Ctrl + V (Mac ⌘ V) a klikněte na měsíc, za který jste vložili všechny díly. Sloupec Total zahrnuje všechna stažení těchto dílů i po skončení měsíce. Pro aktualizaci vložte tabulku znovu.</p>
  <h3>Business Review CSV</h3><p>V přehledu zvolte Business Review CSV a vyberte období. Přiřaďte jednotlivé služby GA4. V nastavení YouTube zadejte výrazy z názvů podcastových epizod. Výchozí výraz je „podcast“. LinkedIn a Facebook připojte ve Zdrojích dat. B25 přebírá počet dílů z Libsyn. C25 načte ze Spotify for Creators aktuální počet sledujících bez ohledu na období. Při chybě zůstane prázdné. C26 a C27 uvádějí aktuální počty sledujících. C24 používá stav na konci dne „Do“ v pacifickém čase. Statly automaticky odhadne počet odběratelů z přírůstků a úbytků od založení kanálu. Pokud zadáte potvrzený stav, výpočet použije tento stav a denní změny. Výpočty se mohou lišit od údajů po dodatečných opravách YouTube. Přímé zadání pro zvolený den má přednost. Po kontrole zeleně vyznačených hodnot v náhledu stáhněte CSV. Uložení předvoleb a výběr období exportu nemění nastavení hlavního přehledu.</p>
  <h3>Soukromí</h3><p>CSV a historie jsou v prohlížeči. Přihlašovací tokeny jsou na serveru šifrované klíčem z vašeho prohlížeče. Reporty vznikají bez odesílání dat do externí služby AI.</p>
  <a href="/statly.zip" download class="link" id="zip">${icon('download')}Zdrojový kód a český návod</a></div>
  <div class="actions">${button('sources', 'Zdroje dat', 'database', 'primary')}</div>`,
  )
  fetch('/statly.zip', { method: 'HEAD' }).then((r) => {
    if (!r.ok) $('#zip')?.remove()
  })
}
function mode() {
  show(
    demoMode ? 'Ukázková data' : 'Vlastní data',
    `<p>${demoMode ? 'Přehled obsahuje smyšlené hodnoty pro vyzkoušení reportů. Přidejte vlastní zdroje přes API nebo CSV.' : 'V přehledu se zobrazují pouze vaše přidané zdroje. Přepnutí na ukázku je neodpojí.'}</p><div class="actions">${hasSources() ? button('switch', demoMode ? 'Vlastní data' : 'Vyzkoušet ukázku') : ''}${button('sources', 'Zdroje dat', 'database', 'primary')}</div>`,
  )
}
async function sync() {
  connections = await api('status')
  demoMode = !hasSources()
  await refresh()
}
function go(page) {
  dlg.close()
  if (route() === page) render()
  else location.hash = page
}
async function act(action, id, target) {
  switch (action) {
    case 'overview':
    case 'sources':
      return go(action)
    case 'close':
      return dlg.close()
    case 'mode':
      return mode()
    case 'switch':
      demoMode = !demoMode
      go('overview')
      return refresh()
    case 'help':
      return help()
    case 'review':
      return reviewDialog()
    case 'dates':
      return dateDialog()
    case 'preset':
      $('[data-period=custom]').click()
      $('#end').value = yesterday()
      $('#start').value = shift(yesterday(), 1 - Number(id))
      document
        .querySelectorAll('.shortcuts button')
        .forEach((el) => el.classList.toggle('selected', el === target))
      return
    case 'apply': {
      const a = $('#start').value,
        b = $('#end').value
      validateRange(a, b)
      start = a
      end = b
      rememberRange(
        b === yesterday() &&
          [7, 14, 30, 90, 365].includes(days(a, b)) &&
          !!dlg.querySelector('.range .selected:not([data-period=custom])'),
      )
      dlg.close()
      return refresh()
    }
    case 'refresh':
      return refresh(true)
    case 'detail':
    case 'tab':
      tab = id
      render()
      document
        .querySelector('.tabs .active')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
      if (action === 'detail') $('#report')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      return
    case 'save': {
      if (saved.some((r) => r.text === text)) return toast('Tento report je již uložen.')
      const list = [
        {
          name: (names[tab] || 'Souhrn') + ' · ' + period(start, end),
          date: Date.now(),
          demo: demoMode,
          text,
          end,
        },
        ...saved,
      ]
      save('history', list)
      saved = list
      return toast('Report byl uložen do historie.')
    }
    case 'copy':
      return copy(id != null ? saved[id].text : text)
    case 'download':
      return download(
        id != null ? saved[id].text : text,
        'statly-' + (id != null ? saved[id].end : end) + '.txt',
      )
    case 'open':
      return show(
        'Uložený report',
        `<div class="preview">${esc(saved[id].text)}</div><div class="actions">${button('copy', 'Kopírovat', 'copy', '', 'data-id="' + id + '"')}${button('download', 'Stáhnout .txt', 'download', 'primary', 'data-id="' + id + '"')}</div>`,
      )
    case 'delete':
      return show(
        'Smazat report?',
        `<p>${esc(saved[id].name)}</p><div class="actions">${button('close', 'Zrušit')}${button('erase', 'Smazat', 'trash-2', 'danger', 'data-id="' + id + '"')}</div>`,
      )
    case 'erase': {
      const list = saved.filter((_, i) => i !== Number(id))
      save('history', list)
      saved = list
      dlg.close()
      return render()
    }
    case 'connect':
    case 'edit':
      return connect(id, action === 'edit')
    case 'page-token': {
      const field = $('#page-token')
      if (!field.value.trim()) throw Error('Vložte přístupový token.')
      await api('page-token/' + id, { access: field.value.trim(), target: $('#page-slug').value })
      field.value = ''
      dlg.close()
      await sync()
      toast('Stránka byla připojena.')
      return
    }
    case 'authorize': {
      const client = $('#client')?.value.trim(),
        secret = $('#secret')?.value.trim()
      if ($('#client') && (!client || !secret)) throw Error('Vyplňte oba údaje aplikace.')
      const { url } = await api('connect/' + id, { client, secret, target: $('#page-slug')?.value })
      location.assign(url)
      return
    }
    case 'libsyn-toggle':
      save('libsyn-auto', !autoEpisodes())
      return sync()
    case 'libsyn':
      return episodeDialog()
    case 'libsyn-daily':
      return libsynDialog()
    case 'import':
      return fileDialog(id)
    case 'template':
      return download('\uFEFF' + headers[id] + '\r\n', 'statly-' + id + '.csv', 'text/csv')
    case 'load': {
      const file = $('#file').files[0]
      if (!file || file.size > 4194304) throw Error('Vyberte CSV do 4 MB.')
      const year = $('#tk-year')?.value
      const fullRange = id === 'tk' && !$('#range-wrap').hidden && $('#tk-range').checked
      const item = parseCSV(id, await file.text(), window.Papa, { endYear: year ? Number(year) : undefined })
      item.name = file.name
      if (id === 'ga') {
        const settings = read('review-settings', {})
        for (const row of siteRows) delete settings['row' + row]
        save('review-settings', settings)
      }
      const next = { ...files, [id]: item }
      save('files', next)
      files = next
      const first = item.rows[0].date,
        last = item.rows.at(-1).date
      if (fullRange) {
        start = first
        end = last
      } else if (demoMode || last < start || first > end) {
        end = last
        start = days(first, last) > 30 ? shift(last, -29) : first
      }
      rememberRange()
      demoMode = false
      tab = 'all'
      go('overview')
      await refresh()
      return toast('Soubor byl načten.')
    }
    case 'remove':
      return show(
        'Odebrat zdroj ' + (pages[id]?.name || names[id]) + '?',
        `<p>${files[id] ? 'Importovaná data budou smazána z tohoto prohlížeče.' : 'Přístupové tokeny se smažou z této aplikace. Oprávnění můžete také zrušit přímo u poskytovatele.'} Uložené reporty zůstanou v historii.</p><div class="actions">${button('close', 'Zrušit')}${button('confirm', 'Odebrat', 'trash-2', 'danger', 'data-id="' + id + '"')}</div>`,
      )
    case 'confirm':
      if (files[id]) {
        const next = { ...files }
        delete next[id]
        save('files', next)
        files = next
      } else await api('disconnect/' + id, {})
      if (
        !Object.keys(files).length &&
        ![...keys, ...pageIds].some((k) => k !== id && connections[k]?.name)
      ) {
        end = yesterday()
        start = shift(end, -29)
        rememberRange(true)
      }
      dlg.close()
      return sync()
  }
}
function handle(e) {
  const msg =
    e.name === 'QuotaExceededError'
      ? 'V prohlížeči není místo. Smažte starší reporty nebo použijte menší CSV.'
      : e.message
  if (dlg.open) dlg.querySelector('.error').textContent = msg
  else toast(msg)
}
document.addEventListener('click', async (e) => {
  const target = e.target.closest('button[data-action]')
  if (!target) return
  try {
    target.disabled = true
    await act(target.dataset.action, target.dataset.id, target)
  } catch (err) {
    handle(err)
  } finally {
    target.disabled = false
  }
})
document.addEventListener('change', async (e) => {
  if (e.target.id !== 'property' || busy) return
  const picker = e.target
  const onCard = !!picker.closest('.ga-card')
  const isSample = onCard && demoMode
  const ga = isSample ? sampleGA : connections.ga
  const next = ga.properties.find((p) => p.id === picker.value)
  if (!next || next.id === ga.property) return
  picker.disabled = true
  try {
    if (!isSample) await api('property/ga', { property: next.id })
    ga.property = next.id
    ga.name = next.name
    if (!onCard && demoMode) {
      demoMode = false
      await refresh()
    } else {
      await refresh(false, true)
    }
    if (!errors.ga) toast('Google Analytics · ' + next.name)
  } catch (err) {
    picker.value = ga.property || ''
    picker.disabled = false
    handle(err)
  } finally {
    if (!busy && route() === (onCard ? 'overview' : 'sources') && document.activeElement === document.body)
      $('#property')?.focus({ preventScroll: true })
  }
})
window.addEventListener('hashchange', () => {
  dlg.close()
  if (route() === 'overview' && autoEpisodes() && !demoMode && !busy && !data.libsyn && !errors.libsyn)
    refresh()
  else render()
  window.scrollTo(0, 0)
})
const qs = new URLSearchParams(location.search)
if (location.search) window.history.replaceState(null, '', location.pathname + location.hash)
try {
  await sync()
} catch {
  await refresh()
  toast('Server je nedostupný. Zkontrolujte připojení.')
}
if (qs.has('connected')) toast('Účet byl připojen.')
if (qs.has('error')) toast(qs.get('error'))
// Optional Chrome helper supplies only visible dates and IAB counts, after a toolbar click.
const incomingLibsyn = location.hash.match(/^#libsyn-import\/([a-p]{32})\/([a-f0-9-]{36})$/)
if (incomingLibsyn || location.hash === '#libsyn-help') {
  history.replaceState(null, '', location.pathname + '#sources')
  render()
  let content = ''
  if (incomingLibsyn && location.origin === 'http://localhost:3210') {
    try {
      const payload = await window.chrome.runtime.sendMessage(incomingLibsyn[1], {
        type: 'statly-libsyn',
        key: incomingLibsyn[2],
      })
      if (typeof payload === 'string') content = payload
    } catch {}
  }
  libsynDialog(content)
  if (!content)
    dlg.querySelector('.error').textContent =
      'Tabulku se nepodařilo načíst. V Libsyn vyberte Daily → View Table a klikněte na rozšíření znovu, případně vložte údaje ručně.'
}
