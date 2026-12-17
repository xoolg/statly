import express from 'express'
import { randomBytes, createHash, createCipheriv, createDecipheriv } from 'node:crypto'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { authorization, exchange, identify, scan, scopes, pageSlug } from './providers.js'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const port = Number(process.env.PORT || 3210)
const origin = new URL(process.env.APP_URL || 'http://localhost:' + port).origin
const secure = origin.startsWith('https:')
const dir = process.env.DATA_DIR || '.sessions-public'
fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
export const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.set({
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy':
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  })
  next()
})
const pageFiles = ['index.html', 'app.js', 'data.js', 'review.js', 'libsyn.js', 'spotify.js', 'style.css']
app.get(['/', '/index.html'], (req, res, next) => {
  const missing = pageFiles.filter((file) => !fs.existsSync('public/' + file))
  if (!missing.length) return next()
  res
    .status(503)
    .set('Cache-Control', 'no-store')
    .type('text')
    .send(
      'Statly – ve složce public chybí ' +
        missing.join(', ') +
        '\n\nZkopírujte celou složku public z úplného balíčku Statly vedle souboru server.js. ' +
        'Potom stránku obnovte. Složku .sessions ani cookies v prohlížeči nemažte.',
    )
})
app.use(express.static('public'))
for (const [url, path] of Object.entries({
  'icons.js': 'lucide/dist/umd/lucide.min.js',
  'csv.js': 'papaparse/papaparse.min.js',
  'latin.woff2': '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  'latin-ext.woff2': '@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2',
}))
  app.get('/' + url, (req, res) => res.sendFile(path, { root: 'node_modules' }))
if (process.env.SOURCE_ARCHIVE)
  app.get('/statly.zip', (req, res) =>
    res.download(process.env.SOURCE_ARCHIVE, 'statly.zip', (err) => {
      if (err && !res.headersSent) res.status(404).end()
    }),
  )

const ttl = 30 * 86400 * 1000
function cleanup() {
  for (const name of fs.readdirSync(dir))
    if (/^[a-f0-9]{64}$/.test(name) && Date.now() - fs.statSync(dir + '/' + name).mtimeMs > ttl)
      fs.unlinkSync(dir + '/' + name)
}
cleanup()
setInterval(cleanup, 86400000).unref()
const cookie = secure ? '__Host-statly-public' : 'statly-public'
const random = () => randomBytes(32).toString('hex')
const type = (id) => ({ tk: 'tiktok', li: 'linkedin', fb: 'facebook' })[id] || 'google'
const redirect = (id) => origin + '/auth/' + id
function credentials(db, id) {
  const name = type(id),
    key = name.toUpperCase()
  return db[name] || { client: process.env[key + '_CLIENT_ID'], secret: process.env[key + '_CLIENT_SECRET'] }
}
app.use(['/api', '/auth'], express.json({ limit: '10kb' }), (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (req.method !== 'GET' && (req.headers.origin !== origin || !req.is('application/json')))
    return res.status(403).json({ error: 'Adresa aplikace neodpovídá APP_URL. Otevřete ' + origin })
  let value = req.headers.cookie
    ?.split('; ')
    .find((x) => x.startsWith(cookie + '='))
    ?.split('=')[1]
  if (!/^[a-f0-9]{64}$/.test(value)) value = random()
  res.cookie(cookie, value, { maxAge: ttl, secure, httpOnly: true, sameSite: 'lax', path: '/' })
  // Encryption key exists only in this browser cookie, never in the data directory.
  const key = Buffer.from(value, 'hex')
  const file = dir + '/' + createHash('sha256').update(key).digest('hex')
  req.load = () => {
    if (!fs.existsSync(file)) return {}
    const buf = fs.readFileSync(file)
    const decipher = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12))
    decipher.setAuthTag(buf.subarray(12, 28))
    return JSON.parse(Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString())
  }
  req.save = (patch) => {
    const db = { ...req.load(), ...patch }
    const iv = randomBytes(12),
      cipher = createCipheriv('aes-256-gcm', key, iv)
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(db)), cipher.final()])
    fs.writeFileSync(file + '.tmp', Buffer.concat([iv, cipher.getAuthTag(), encrypted]), { mode: 0o600 })
    fs.renameSync(file + '.tmp', file)
  }
  next()
})
app.param('id', (req, res, next, id) => (Object.hasOwn(scopes, id) ? next() : res.sendStatus(404)))
app.get('/api/status', (req, res) => {
  const db = req.load(),
    result = {}
  for (const id of Object.keys(scopes)) {
    const c = credentials(db, id),
      a = db[id]
    result[id] = {
      ready: !!(c.client && c.secret),
      redirect: redirect(id),
      name: a?.name,
      properties: a?.properties,
      property: a?.property,
    }
  }
  res.json(result)
})
app.post('/api/connect/:id', (req, res) => {
  const { id } = req.params,
    db = req.load()
  const { client, secret } = req.body
  const config = client && secret ? { client, secret } : { ...credentials(db, id) }
  if (id === 'li' || id === 'fb') config.target = pageSlug(req.body.target)
  if (!config.client || !config.secret) throw Error('Vyplňte přístupové údaje aplikace.')
  if (id === 'tk' && !secure)
    throw Error('TikTok vyžaduje HTTPS. Nastavte APP_URL na registrovanou HTTPS adresu.')
  const state = random()
  req.save({ pending: { id, state, config, at: Date.now() } })
  res.json({ url: authorization(id, config.client, state, redirect(id)) })
})
app.get('/auth/:id', async (req, res) => {
  const { id } = req.params,
    { pending } = req.load()
  const fail = (msg) => res.redirect('/?error=' + encodeURIComponent(msg) + '#sources')
  if (!pending || pending.id !== id || req.query.state !== pending.state || Date.now() - pending.at > 600000)
    return fail('Přihlášení vypršelo. Zkuste to znovu.')
  req.save({ pending: null })
  if (!req.query.code) return fail('Připojení nebylo dokončeno.')
  try {
    const token = await exchange(id, pending.config, null, req.query.code, redirect(id))
    const info = await identify(id, token.access, pending.config.target)
    req.save({ [type(id)]: pending.config, [id]: { ...info, token, config: pending.config } })
    res.redirect('/?connected=' + id + '#sources')
  } catch (e) {
    return fail(e.message)
  }
})
// Optional Page/organization token for admins who already have one.
app.post('/api/page-token/:id', async (req, res) => {
  const { id } = req.params
  if (id !== 'li' && id !== 'fb') return res.sendStatus(404)
  const access = req.body.access
  if (typeof access !== 'string' || !/^[!-~]{8,8192}$/.test(access))
    throw Error('Zkontrolujte přístupový token.')
  const info = await identify(id, access, req.body.target)
  req.save({ [id]: { ...info, token: { access } }, pending: null })
  res.json({ ok: true })
})
app.post('/api/property/ga', (req, res) => {
  const { ga } = req.load()
  const p = ga?.properties.find((x) => x.id === req.body.property)
  if (!p) throw Error('Neplatná služba GA4.')
  req.save({ ga: { ...ga, property: p.id, name: p.name } })
  res.json({ ok: true })
})
app.post('/api/disconnect/:id', (req, res) => {
  const { id } = req.params,
    db = req.load()
  const patch = { [id]: null, pending: null }
  if (type(id) !== 'google' || !db[id === 'ga' ? 'yt' : 'ga']) patch[type(id)] = null
  req.save(patch)
  res.json({ ok: true })
})
async function withAccount(req, res, next) {
  const { id } = req.params,
    { start, end } = req.body,
    account = req.load()[id]
  if (!account) throw Error('Nejdříve připojte účet.')
  for (const d of [start, end])
    if (!/^\d{4}-\d\d-\d\d$/.test(d) || isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d)
      throw Error('Neplatné datum.')
  if (start > end || Date.parse(end) - Date.parse(start) > 732 * 86400000) throw Error('Neplatné období.')
  if (account.token.expires < Date.now() + 60000) {
    if (!account.token.refresh) throw Error('Připojte účet znovu.')
    const token = await exchange(id, account.config, account.token)
    if (req.load()[id]?.token.access !== account.token.access)
      throw Error('Připojení se změnilo. Zkuste to znovu.')
    account.token = token
    req.save({ [id]: account })
  }
  req.account = account
  next()
}
app.post('/api/scan/:id', withAccount, async (req, res) => {
  const { id } = req.params,
    { start, end } = req.body,
    account = req.account
  if (id === 'li' || id === 'fb') return res.sendStatus(404)
  res.json({ ...(await scan(id, account, start, end)), name: account.name, kind: 'api' })
})
// Finder can replace providers.js while the Mac launcher is still running.
// Node caches ES modules by URL. Key the report module by the installed file
// contents so a corrected provider is used on the very next preview.
async function reportProvider() {
  const url = new URL('./providers.js', import.meta.url)
  const source = await fs.promises.readFile(url)
  url.searchParams.set('revision', createHash('sha256').update(source).digest('hex'))
  return import(url.href)
}
app.post('/api/review/:id', withAccount, async (req, res) => {
  const { start, end } = req.body
  if (Date.parse(end) - Date.parse(start) > 365 * 86400000) throw Error('Vyberte nejvýše 366 dní.')
  const provider = await reportProvider()
  res.json(await provider.reviewStats(req.params.id, req.account, start, end, req.body))
})
app.use((err, req, res, next) =>
  res.status(400).json({
    error:
      err.name === 'Error' && !err.code
        ? err.message
        : 'Požadavek se nezdařil. Zkontrolujte připojení a nastavení.',
  }),
)
if (process.argv[1] === fileURLToPath(import.meta.url))
  app.listen(port, process.env.HOST || '127.0.0.1', () => console.log('Statly ' + origin))
