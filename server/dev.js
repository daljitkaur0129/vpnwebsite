// Local website + API: npm run dev. Uses DATABASE_URL if set, otherwise a small Postgres kept in .data
import http from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { useDatabase } from './db.js'
import handler from './app.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2' }

export async function start({ port = 3000, dir = path.join(root, '.data') } = {}) {
  try { process.loadEnvFile(path.join(root, '.env')) } catch {}
  if (!process.env.DATABASE_URL) {
    const { PGlite } = await import('@electric-sql/pglite')
    if (dir) mkdirSync(dir, { recursive: true })
    const lite = new PGlite(dir || undefined)
    useDatabase((q, v) => lite.query(q, v))
  }
  const server = http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://local')
    if (pathname.startsWith('/api/')) {
      const parts = []; let size = 0
      for await (const c of req) { size += c.length; if (size > 200000) { res.statusCode = 413; return res.end('{"error":"Too large."}') } parts.push(c) }
      try { req.body = JSON.parse(Buffer.concat(parts).toString() || '{}') } catch { req.body = undefined }
      return handler(req, res)
    }
    // only the website's own files, never the server folder or .env
    let name = ''
    try { name = path.posix.normalize(pathname === '/' ? '/index.html' : decodeURIComponent(pathname).replaceAll('\\', '/')) } catch {}
    const file = path.join(root, name)
    if (!/^\/(index\.html$|dashboard\.html$|admin\.html$|assets\/|src\/)/.test(name)) { res.statusCode = 404; return res.end('Not found') }
    try { const data = await readFile(file); res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(data) } catch { res.statusCode = 404; res.end('Not found') }
  })
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok))
  return server
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await start()
  console.log('Website: http://localhost:3000\nAdmin:   http://localhost:3000/admin.html')
  if (!process.env.ADMIN_PASSWORD) { process.env.ADMIN_PASSWORD = randomBytes(9).toString('hex'); console.log(`Admin password for this run: ${process.env.ADMIN_PASSWORD}\nTo choose your own, put ADMIN_PASSWORD in a file named .env`) }
}
