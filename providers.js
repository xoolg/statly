const google = 'https://www.googleapis.com/auth/'
const tt = 'https://open.tiktokapis.com/v2/'
const graphVersion = 'v27.0'
const graph = 'https://graph.facebook.com/' + graphVersion
const linkedIn = 'https://api.linkedin.com/rest/'

export const scopes = {
  li: 'rw_organization_admin r_organization_social',
  fb: 'pages_show_list,pages_read_engagement',
  ga: google + 'analytics.readonly',
  yt: google + 'youtube.readonly ' + google + 'yt-analytics.readonly',
  tk: 'user.info.basic,user.info.stats,video.list',
}
export function authorization(id, client, state, redirect_uri) {
  const params = { redirect_uri, scope: scopes[id], state, response_type: 'code' }
  if (id === 'li' || id === 'fb') {
    const base =
      id === 'li'
        ? 'https://www.linkedin.com/oauth/v2/authorization'
        : 'https://www.facebook.com/' + graphVersion + '/dialog/oauth'
    return base + '?' + new URLSearchParams({ ...params, client_id: client })
  }
  if (id === 'tk')
    return (
      'https://www.tiktok.com/v2/auth/authorize/?' + new URLSearchParams({ ...params, client_key: client })
    )
  return (
    'https://accounts.google.com/o/oauth2/v2/auth?' +
    new URLSearchParams({
      ...params,
      client_id: client,
      access_type: 'offline',
      prompt: 'consent select_account',
    })
  )
}

async function request(url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data || (data.error && data.error.code !== 'ok')) {
    if (res.status === 429) throw Error('Byl překročen limit API. Zkuste to později.')
    if (res.status === 403) throw Error('Přístup byl zamítnut. Zkontrolujte oprávnění účtu a aktivaci API.')
    if (res.status === 401 || data?.error?.code === 190 || data?.error === 'invalid_grant')
      throw Error('Platnost přihlášení vypršela. Připojte účet znovu.')
    throw Error('API požadavek odmítlo (' + res.status + '). Zkontrolujte nastavení aplikace a oprávnění.')
  }
  return data
}
export async function exchange(id, app, old, code, redirect_uri) {
  const params = code
    ? { grant_type: 'authorization_code', code, redirect_uri }
    : { grant_type: 'refresh_token', refresh_token: old.refresh }
  if (id === 'fb') return facebookExchange(app, code, redirect_uri)
  const endpoint = { tk: tt + 'oauth/token/', li: 'https://www.linkedin.com/oauth/v2/accessToken' }
  const data = await request(endpoint[id] || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      ...params,
      [id === 'tk' ? 'client_key' : 'client_id']: app.client,
      client_secret: app.secret,
    }),
  })
  if (!data.access_token) throw Error('Chybí přístupový token.')
  return {
    access: data.access_token,
    refresh: data.refresh_token || old?.refresh,
    expires: Date.now() + 1000 * data.expires_in,
  }
}
function api(token, url, body) {
  return request(url, {
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
  })
}
export function pageSlug(value) {
  const name = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (!/^[a-z0-9][a-z0-9._-]{0,149}$/.test(name)) throw Error('Vyplňte krátký název stránky z její adresy.')
  return name
}
export async function identify(id, token, target) {
  const company = id === 'li' || id === 'fb' ? pageSlug(target) : null
  if (id === 'li') {
    const data = await linkedinGet(token, 'organizations?q=vanityName&vanityName=' + company)
    const page = data.elements?.find((p) => p.vanityName?.toLowerCase() === company)
    if (!page || !/^\d+$/.test(page.id)) throw Error('Účet nemá přístup k požadované stránce na LinkedIn.')
    return { page: String(page.id), name: page.localizedName || company }
  }
  if (id === 'fb') {
    const page = await api(token, graph + '/me?fields=id,name,username,link')
    if (!isFacebookPage(page, company)) throw Error('Vyberte token zadané stránky na Facebooku.')
    return { page: String(page.id), name: page.name || company }
  }
  if (id === 'ga') {
    const properties = []
    let pageToken
    do {
      const data = await api(
        token,
        'https://analyticsadmin.googleapis.com/v1beta/accountSummaries?' +
          new URLSearchParams({ pageSize: 200, ...(pageToken ? { pageToken } : {}) }),
      )
      for (const a of data.accountSummaries || [])
        for (const p of a.propertySummaries || []) {
          if (/^properties\/\d+$/.test(p.property))
            properties.push({ id: p.property, name: p.displayName + ' (' + p.property.split('/')[1] + ')' })
        }
      pageToken = data.nextPageToken
    } while (pageToken)
    if (!properties.length) throw Error('Účet nemá přístup k žádné službě GA4.')
    return {
      properties,
      property: properties.length === 1 ? properties[0].id : null,
      name: properties.length === 1 ? properties[0].name : 'Vyberte službu GA4',
    }
  }
  if (id === 'yt') {
    const data = await api(token, 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true')
    if (!data.items?.length) throw Error('Účet nemá kanál YouTube.')
    return { name: data.items[0].snippet.title }
  }
  return { name: (await profile(token)).display_name }
}
async function profile(token) {
  return (await api(token, tt + 'user/info/?fields=display_name,follower_count,likes_count,video_count')).data
    .user
}
function iso(d) {
  return d.toISOString().slice(0, 10)
}
export async function scan(id, account, start, end) {
  const token = account.token.access
  if (id === 'ga') {
    if (!account.property) throw Error('Vyberte službu GA4 na kartě Zdroje dat.')
    const data = await api(
      token,
      'https://analyticsdata.googleapis.com/v1beta/' + account.property + ':runReport',
      {
        dateRanges: [{ startDate: start, endDate: end }],
        dimensions: [{ name: 'date' }],
        metrics: ['sessions', 'screenPageViews', 'newUsers', 'engagedSessions'].map((name) => ({ name })),
        keepEmptyRows: true,
      },
    )
    return {
      rows: (data.rows || []).map((r) => {
        const [sessions, views, newUsers, engaged] = r.metricValues.map((m) => Number(m.value))
        return {
          date: r.dimensionValues[0].value.replace(/^(....)(..)(..)$/, '$1-$2-$3'),
          sessions,
          views,
          newUsers,
          engaged,
        }
      }),
      note: data.metadata?.subjectToThresholding ? 'Google může omezit údaje kvůli ochraně soukromí.' : '',
    }
  }
  if (id === 'yt') {
    const params = new URLSearchParams({
      ids: 'channel==MINE',
      startDate: start,
      endDate: end,
      dimensions: 'day',
      metrics: 'views,estimatedMinutesWatched,subscribersGained,subscribersLost,likes',
      sort: 'day',
    })
    const data = await api(token, 'https://youtubeanalytics.googleapis.com/v2/reports?' + params)
    return {
      rows: (data.rows || []).map(([date, views, minutes, gained, lost, likes]) => ({
        date,
        views,
        minutes,
        gained,
        lost,
        likes,
      })),
    }
  }
  // Display API exposes today's cumulative totals grouped by upload day.
  const user = await profile(token)
  const byDay = new Map(),
    seen = new Set()
  let cursor,
    more = true,
    pages = 0
  while (more) {
    if (++pages > 50) throw Error('Příliš mnoho videí. Zkraťte období nebo použijte CSV.')
    const { data } = await api(
      token,
      tt + 'video/list/?fields=id,create_time,view_count,like_count,comment_count,share_count',
      { max_count: 20, ...(cursor ? { cursor } : {}) },
    )
    more = data.has_more
    cursor = data.cursor
    for (const v of data.videos) {
      const date = iso(new Date(v.create_time * 1000))
      if (date < start) more = false
      if (date < start || date > end || seen.has(v.id)) continue
      seen.add(v.id)
      const day = byDay.get(date) || { date, views: 0, likes: 0, comments: 0, shares: 0, posts: 0 }
      for (const [key, field] of Object.entries({
        views: 'view_count',
        likes: 'like_count',
        comments: 'comment_count',
        shares: 'share_count',
      })) {
        if (!Number.isFinite(v[field])) throw Error('TikTok neposkytl všechny metriky videa.')
        day[key] += v[field]
      }
      day.posts++
      byDay.set(date, day)
    }
    if (more && !cursor) throw Error('Neúplná odpověď služby TikTok.')
  }
  return {
    rows: [...byDay.values()],
    cohort: true,
    followers: user.follower_count,
    note: 'TikTok uvádí dosavadní zhlédnutí veřejných videí podle data vydání (UTC). Starší videa měla na získání zhlédnutí více času.',
  }
}

// A property-wide aggregate is needed for unique users. Daily totals cannot be summed.
async function reviewProperties(account, start, end, properties) {
  if (
    !Array.isArray(properties) ||
    properties.length > 12 ||
    properties.some((id) => !account.properties.some((p) => p.id === id))
  )
    throw Error('Zkontrolujte přiřazení služeb GA4.')
  const output = {}
  const queue = [...new Set(properties)]
  const metrics = ['sessions', 'totalUsers']
  const worker = async () => {
    while (queue.length) {
      const property = queue.shift()
      try {
        const data = await api(
          account.token.access,
          'https://analyticsdata.googleapis.com/v1beta/' + property + ':runReport',
          {
            dateRanges: [{ startDate: start, endDate: end }],
            metrics: metrics.map((name) => ({ name })),
            keepEmptyRows: true,
          },
        )
        const values = data.rows?.[0]?.metricValues
        if (!values?.length) throw Error('GA4 nevrátilo žádný součet.')
        const result = {}
        for (const [i, name] of metrics.entries()) {
          const value = values[i]?.value
          if (/^\d+$/.test(value) && Number.isSafeInteger(Number(value))) result[name] = Number(value)
        }
        if (data.metadata?.subjectToThresholding)
          result.warning = 'GA4 může omezit údaje kvůli ochraně soukromí.'
        output[property] = result
      } catch (e) {
        output[property] = { error: e.message }
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
  return output
}

// Use YouTube's reporting timezone for publication dates as well as analytics.
const youtubeDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles' })
async function publishedVideos(token, playlist, start, end) {
  if (!playlist) throw Error('Chybí seznam nahraných videí.')
  const found = new Map()
  let pageToken
  const seenPages = new Set()
  do {
    const params = new URLSearchParams({
      playlistId: playlist,
      part: 'contentDetails,snippet,status',
      maxResults: 50,
      ...(pageToken ? { pageToken } : {}),
    })
    const data = await api(token, 'https://www.googleapis.com/youtube/v3/playlistItems?' + params)
    if (!Array.isArray(data.items)) throw Error('Chybí seznam videí YouTube.')
    for (const entry of data.items) {
      if (entry.status?.privacyStatus !== 'public') continue
      const { videoId, videoPublishedAt } = entry.contentDetails || {}
      if (!videoId || !videoPublishedAt) throw Error('U videa chybí datum vydání.')
      const day = youtubeDay.format(new Date(videoPublishedAt))
      if (day < start || day > end) continue
      const title = entry.snippet?.title
      if (typeof title !== 'string' || !title.trim()) throw Error('YouTube nevrátil název veřejného videa.')
      found.set(videoId, { id: videoId, date: day, title })
    }
    pageToken = data.nextPageToken
    if (pageToken && seenPages.has(pageToken)) throw Error('Neúplný seznam videí YouTube.')
    seenPages.add(pageToken)
  } while (pageToken)
  return [...found.values()]
}

function cleanTitle(value) {
  return String(value || '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase('cs-CZ')
}
export function isPodcastTitle(title, keywords = 'podcast') {
  const clean = cleanTitle(title)
  const terms = String(keywords).split(',').map(cleanTitle).filter(Boolean)
  if (!terms.length) terms.push('podcast')
  return terms.some((term) => clean.includes(term))
}
async function analytics(token, start, end, params) {
  const query = new URLSearchParams({
    ids: 'channel==MINE',
    startDate: start,
    endDate: end,
    metrics: 'views',
    ...params,
  })
  const data = await api(token, 'https://youtubeanalytics.googleapis.com/v2/reports?' + query)
  return data.rows || []
}

// Only report view totals when YouTube has released statistics for the full range.
async function checkViewDates(token, start, end) {
  const rows = await analytics(token, start, end, { dimensions: 'day', sort: 'day' })
  const dates = new Set()
  for (const [date, views] of rows) {
    if (
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      date < start ||
      date > end ||
      !Number.isSafeInteger(views) ||
      views < 0
    )
      throw Error('Neplatné denní údaje YouTube.')
    dates.add(date)
  }
  const expected = (Date.parse(end) - Date.parse(start)) / 86400000 + 1
  if (dates.size !== expected)
    throw Error(
      'YouTube vrátil údaje za ' + dates.size + ' z ' + expected + ' dnů. Zkontrolujte zpoždění statistik.',
    )
}

async function groupViews(token, start, end, ids) {
  let total = 0
  for (let offset = 0; offset < ids.length; offset += 100) {
    const rows = await analytics(token, start, end, {
      filters: 'video==' + ids.slice(offset, offset + 100).join(','),
    })
    const count = rows[0]?.[0]
    if (
      rows.length !== 1 ||
      !Number.isSafeInteger(count) ||
      count < 0 ||
      !Number.isSafeInteger(total + count)
    )
      throw Error('YouTube nevrátil úplný součet zhlédnutí.')
    total += count
  }
  return total
}

// YouTube rounds channels.statistics.subscriberCount down to three significant
// digits, even for the channel owner. Start from a confirmed closing balance.
// Both endpoints are closing dates in Pacific time, so exclude the earlier day.
async function subscriberBalance(account, end, anchor) {
  const { date, count, channelId } = anchor
  const toISO = (ms) => new Date(ms).toISOString().slice(0, 10)
  const today = youtubeDay.format(new Date())
  for (const day of [date, end]) {
    const ms = Date.parse(day)
    if (
      typeof day !== 'string' ||
      !Number.isFinite(ms) ||
      toISO(ms) !== day ||
      day < '2000-01-01' ||
      day >= today
    )
      throw Error('Vyberte ukončený den podle pacifického času YouTube.')
  }
  if (!Number.isSafeInteger(count) || count < 0 || !channelId || typeof channelId !== 'string')
    throw Error('Zkontrolujte kanál a výchozí počet odběratelů.')
  const token = account.token.access
  const mine = await api(token, 'https://www.googleapis.com/youtube/v3/channels?part=id&mine=true')
  if (mine.items?.length !== 1 || mine.items[0].id !== channelId)
    throw Error('Kanál YouTube se změnil. Otevřete nový náhled.')
  const dayMs = 86400000
  const first = Math.min(Date.parse(date), Date.parse(end)) + dayMs
  const last = Math.max(Date.parse(date), Date.parse(end))
  let delta = 0
  for (let begin = first; begin <= last; begin += dayMs * 365) {
    const through = Math.min(begin + 364 * dayMs, last)
    const rows = await analytics(token, toISO(begin), toISO(through), {
      metrics: 'subscribersGained,subscribersLost',
      dimensions: 'day',
      sort: 'day',
    })
    if (!Array.isArray(rows) || rows.length !== (through - begin) / dayMs + 1)
      throw Error(
        'YouTube zatím neposkytl všechny dny. Zkuste to později nebo zadejte stav přímo k datu „Do“.',
      )
    for (const [i, row] of rows.entries()) {
      if (
        !Array.isArray(row) ||
        row.length !== 3 ||
        row[0] !== toISO(begin + i * dayMs) ||
        !row.slice(1).every((n) => Number.isSafeInteger(n) && n >= 0)
      )
        throw Error('Neúplné nebo neplatné denní změny odběratelů.')
      delta += row[1] - row[2]
      if (!Number.isSafeInteger(delta)) throw Error('Neplatná změna počtu odběratelů.')
    }
  }
  const total = date > end ? count - delta : count + delta
  if (!Number.isSafeInteger(total) || total < 0) throw Error('Zkontrolujte výchozí počet odběratelů a datum.')
  return { channelId, date: end, count: total }
}

// The channel API only supplies a rounded total. Analytics exposes integer
// events. Their cumulative difference is a reconstruction, not a snapshot.
async function subscriberEstimate(account, end, channelId) {
  if (!channelId || typeof channelId !== 'string' || end >= youtubeDay.format(new Date()))
    throw Error('Vyberte ukončený den podle pacifického času YouTube.')
  const token = account.token.access
  const mine = await api(token, 'https://www.googleapis.com/youtube/v3/channels?part=id,snippet&mine=true')
  if (mine.items?.length !== 1 || mine.items[0].id !== channelId)
    throw Error('Kanál YouTube se změnil. Otevřete nový náhled.')
  const created = Date.parse(mine.items[0].snippet?.publishedAt)
  if (!Number.isFinite(created)) throw Error('Chybí datum založení kanálu.')
  const first = youtubeDay.format(new Date(created))
  if (first > end) throw Error('K vybranému datu kanál ještě neexistoval.')
  const metrics = 'subscribersGained,subscribersLost'
  const valid = (value) => Number.isSafeInteger(value) && value >= 0
  // Aggregate queries may silently stop before endDate if YouTube is delayed.
  const day = await analytics(token, end, end, { metrics, dimensions: 'day' })
  if (
    !Array.isArray(day) ||
    day.length !== 1 ||
    !Array.isArray(day[0]) ||
    day[0].length !== 3 ||
    day[0][0] !== end ||
    !valid(day[0][1]) ||
    !valid(day[0][2])
  )
    throw Error(
      'YouTube zatím neposkytl změny odběratelů pro den „Do“. Zkuste to později nebo zadejte stav z YouTube Studia.',
    )
  const totals = await analytics(token, first, end, { metrics })
  if (
    !Array.isArray(totals) ||
    totals.length !== 1 ||
    !Array.isArray(totals[0]) ||
    totals[0].length !== 2 ||
    !totals[0].every(valid) ||
    totals[0][0] < day[0][1] ||
    totals[0][1] < day[0][2] ||
    totals[0][0] < totals[0][1]
  )
    throw Error('YouTube nevrátil platné součty za historii kanálu.')
  const [gained, lost] = totals[0]
  return { channelId, date: end, first, gained, lost, count: gained - lost, source: 'lifetime-net' }
}

async function reviewChannel(account, start, end, keywords) {
  const token = account.token.access
  const data = await api(
    token,
    'https://www.googleapis.com/youtube/v3/channels?part=contentDetails,id&mine=true',
  )
  const uploads = data.items?.[0]?.contentDetails?.relatedPlaylists?.uploads
  // Older videos can earn views in the requested period. Only new releases
  // count for B24 and the B32 fallback. publishedVideos deduplicates by ID.
  const result = { classification: 'title', warnings: [] }
  if (data.items?.length === 1 && data.items[0].id) result.channelId = data.items[0].id
  let videos
  try {
    videos = await publishedVideos(token, uploads, '2000-01-01', end)
  } catch (e) {
    result.warnings.push('YouTube · ' + e.message)
    return result
  }
  const podcast = [],
    shorts = []
  result.episodes = 0
  for (const video of videos) {
    if (isPodcastTitle(video.title, keywords)) {
      podcast.push(video.id)
      if (video.date >= start) result.episodes++
    } else shorts.push(video.id)
  }
  try {
    if (videos.length) await checkViewDates(token, start, end)
  } catch (e) {
    result.warnings.push('B33, B34 · ' + e.message)
    return result
  }
  async function sum(key, label, ids) {
    try {
      result[key] = await groupViews(token, start, end, ids)
    } catch (e) {
      result.warnings.push(label + ' · ' + e.message)
    }
  }
  await Promise.all([sum('podcastViews', 'B33', podcast), sum('shorts', 'B34', shorts)])
  return result
}
export async function reviewStats(id, account, start, end, options = {}) {
  if (id === 'li' || id === 'fb') return socialReview(id, account, start, end)
  if (id === 'ga') return reviewProperties(account, start, end, options.properties)
  if (id === 'yt' && options.estimateChannelId)
    return subscriberEstimate(account, end, options.estimateChannelId)
  if (id === 'yt' && options.subscriberAnchor)
    return subscriberBalance(account, end, options.subscriberAnchor)
  if (id === 'yt') return reviewChannel(account, start, end, options.keywords)
  throw Error('Pro TikTok použijte denní soubor Overview.csv.')
}

function validCount(value) {
  return (
    (typeof value === 'number' || typeof value === 'string') &&
    /^\d+$/.test(value) &&
    Number.isSafeInteger(Number(value))
  )
}
function linkedinGet(token, path) {
  return request(linkedIn + path, {
    headers: {
      Authorization: 'Bearer ' + token,
      'LinkedIn-Version': process.env.LINKEDIN_VERSION || '202611',
      'X-Restli-Protocol-Version': '2.0.0',
    },
  })
}
function isFacebookPage(page, slug) {
  if (!/^\d+$/.test(page.id)) return false
  if (String(page.id) === slug || page.username?.toLowerCase() === slug) return true
  const link = /^https:\/\/(?:www\.|m\.)?facebook\.com\/([a-z0-9._-]+)\/?(?:\?.*)?$/i.exec(page.link)
  return link?.[1].toLowerCase() === slug
}
async function facebookExchange(app, code, redirect_uri) {
  const exchangeToken = (params) =>
    request(graph + '/oauth/access_token', {
      method: 'POST',
      body: new URLSearchParams({ client_id: app.client, client_secret: app.secret, ...params }),
    })
  const user = await exchangeToken({ code, redirect_uri })
  if (!user.access_token) throw Error('Facebook nevrátil přístupový token.')
  const extended = await exchangeToken({
    grant_type: 'fb_exchange_token',
    fb_exchange_token: user.access_token,
  })
  if (!extended.access_token) throw Error('Nepodařilo se prodloužit přístup k Facebooku.')
  // Store only the matching Page credential. Other managed pages and the
  // account-wide user token never enter the saved session.
  for await (const pages of facebookPages(extended.access_token, '/me/accounts', {
    fields: 'id,name,username,link,access_token',
    limit: 100,
  })) {
    const target = pages.find((page) => isFacebookPage(page, pageSlug(app.target)))
    if (target?.access_token) return { access: target.access_token }
  }
  throw Error('Povolte Statly přístup k vybrané stránce při přihlášení na Facebook.')
}

const incomplete = 'API nevrátilo úplné údaje. Zkuste připojení obnovit.'
async function* facebookPages(token, path, params) {
  let url = graph + path + '?' + new URLSearchParams(params)
  const seen = new Set()
  while (url) {
    if (seen.has(url) || seen.size >= 300) throw Error(incomplete)
    seen.add(url)
    const page = await api(token, url)
    if (!Array.isArray(page.data)) throw Error(incomplete)
    yield page.data
    if (!page.paging?.next) return
    // Time-based pages may include an updated until value. Accept only the
    // same Graph edge and use the Authorization header for the next request.
    const next = new URL(page.paging.next)
    const edge = next.pathname.slice(('/' + graphVersion).length)
    const validPath = edge === path || (path === '/me/accounts' && /^\/\d+\/accounts$/.test(edge))
    if (
      next.origin !== 'https://graph.facebook.com' ||
      !next.pathname.startsWith('/' + graphVersion + '/') ||
      !validPath
    )
      throw Error(incomplete)
    next.searchParams.delete('access_token')
    url = next.href
  }
}
const prague = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' })
function inRange(time, start, end) {
  if (!Number.isFinite(time)) throw Error(incomplete)
  const day = prague.format(time)
  return day >= start && day <= end
}
async function facebookPosts(token, page, start, end) {
  const ids = new Set()
  // Pad UTC boundaries then check the exact local date, including DST changes.
  for await (const rows of facebookPages(token, '/' + page + '/published_posts', {
    fields: 'id,created_time',
    limit: 100,
    since: Date.parse(start) / 1000 - 86400,
    until: Date.parse(end) / 1000 + 86400,
  })) {
    for (const post of rows) {
      if (!post.id) throw Error(incomplete)
      if (inRange(Date.parse(post.created_time), start, end)) ids.add(post.id)
    }
  }
  return ids.size
}
async function linkedinPosts(token, author, start, end) {
  const ids = new Set(),
    seen = new Set()
  let offset = 0
  for (let i = 0; i < 300; i++) {
    const { elements, paging } = await linkedinGet(
      token,
      'posts?' +
        new URLSearchParams({
          q: 'author',
          author,
          start: offset,
          count: 100,
          sortBy: 'CREATED',
        }),
    )
    if (!Array.isArray(elements) || (paging?.start != null && paging.start !== offset))
      throw Error(incomplete)
    for (const post of elements) {
      if (!post.id || !post.author || !post.lifecycleState) throw Error(incomplete)
      if (
        post.author !== author ||
        post.lifecycleState !== 'PUBLISHED' ||
        post.distribution?.feedDistribution === 'NONE'
      )
        continue
      if (inRange(post.publishedAt ?? post.createdAt, start, end)) ids.add(post.id)
    }
    const next = paging?.links?.some((link) => link.rel === 'next')
    if (!next && elements.length < (paging?.count || 100)) {
      if (paging?.total > offset + elements.length) throw Error(incomplete)
      return ids.size
    }
    const signature = elements.map((p) => p.id).join(',')
    if (!elements.length || seen.has(signature)) throw Error(incomplete)
    seen.add(signature)
    offset += elements.length
  }
  throw Error(incomplete)
}
async function socialReview(id, account, start, end) {
  const {
    page,
    token: { access },
  } = account
  if (!/^\d+$/.test(page)) throw Error('Připojte stránku znovu.')
  const li = id === 'li',
    row = li ? 26 : 27
  const author = 'urn:li:organization:' + page
  const [posts, followers] = await Promise.allSettled([
    li ? linkedinPosts(access, author, start, end) : facebookPosts(access, page, start, end),
    li
      ? linkedinGet(access, 'networkSizes/' + author + '?edgeType=COMPANY_FOLLOWED_BY_MEMBER').then(
          (v) => v.firstDegreeSize,
        )
      : api(access, graph + '/' + page + '?fields=followers_count').then((v) => v.followers_count),
  ])
  const result = { warnings: [] }
  for (const [field, col, response] of [
    ['posts', 'B', posts],
    ['followers', 'C', followers],
  ]) {
    if (response.status === 'fulfilled' && validCount(response.value)) result[field] = Number(response.value)
    else result.warnings.push(col + row + ' · ' + (response.reason?.message || incomplete))
  }
  return result
}
