// The Mac app keeps this process's stdin open while its Dock icon is running.
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'

const port = Number(process.env.PORT || 3210)
if (!Number.isInteger(port) || port < 1 || port > 65535) process.exit(14)
const origin = 'http://localhost:' + port
const local = 'http://127.0.0.1:' + port
const openPage = () => {
  const cmd = spawn('/usr/bin/open', [origin], { stdio: 'ignore' })
  cmd.once('error', () => process.exit(13))
  cmd.once('exit', code => { if (code !== 0) process.exit(13) })
}
process.stdin.once('end', () => process.exit(0))
process.stdin.once('error', () => process.exit(0))
process.stdin.resume()
let serving = false
process.stdin.on('data', () => { if (serving) openPage() })

// A server from Terminal may already own the port. Never stop or take it over.
async function isStatly() {
  const get = path => fetch(local + path, { redirect: 'error', signal: AbortSignal.timeout(1300) })
  try {
    const home = await get('/')
    if (!home.ok || !/<title>Statly[ –-]/.test(await home.text())) return false
    const status = await get('/api/status')
    if (!status.ok) return false
    const data = await status.json()
    return ['ga', 'yt', 'tk'].every(id => data[id]?.redirect?.endsWith('/auth/' + id))
  } catch {
    return false
  }
}

async function start() {
  const { app } = await import(pathToFileURL(resolve('server.js')).href)
  const server = app.listen(port, '127.0.0.1')
  try {
    await once(server, 'listening')
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error
    if (!await isStatly()) {
      await sleep(220)
      if (!await isStatly()) process.exit(12)
    }
    openPage()
    process.stdin.pause()
    process.stdin.unref?.()
    return
  }
  serving = true
  openPage()
}
start().catch(() => process.exit(11))
