// The Windows launcher supplies two private pipes. Only the launcher opens the browser.
import fs from 'node:fs'
import { join } from 'node:path'
import { once } from 'node:events'

const port = 3210
const address = '127.0.0.1'
const authority = 'localhost:' + port
let server
function stop() {
  if (!server?.listening) process.exit(0)
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 1800).unref()
}
async function run() {
  process.env.PORT = String(port)
  process.env.HOST = address
  process.env.APP_URL = 'http://' + authority
  process.env.DATA_DIR = join(process.env.LOCALAPPDATA, 'StatlyPublic', 'Sessions')
  delete process.env.SOURCE_ARCHIVE
  const { app } = await import('./server.js')
  const { createServer } = await import('node:http')
  server = createServer((req, res) => {
    if (req.headers.host?.toLowerCase() !== authority) {
      res.writeHead(421).end()
      return
    }
    app(req, res)
  })
  server.listen(port, address)
  await once(server, 'listening')
  fs.writeSync(1, 'READY')
  // EOF signals a tray exit or a launcher crash. No credentials in the IPC channel.
  fs.read(0, Buffer.alloc(1), 0, 1, null, stop)
}
run().catch((e) => process.exit(['EADDRINUSE', 'EACCES'].includes(e.code) && e.syscall === 'listen' ? 12 : 11))
