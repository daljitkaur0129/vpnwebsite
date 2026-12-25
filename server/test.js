import test from 'node:test'
import assert from 'node:assert/strict'
import { start } from './dev.js'
import { sql } from './db.js'

const server = await start({ port: 0, dir: null })
const base = `http://127.0.0.1:${server.address().port}`
test.after(() => { server.close(); server.closeAllConnections(); setTimeout(() => process.exit(), 200).unref() })
let jar = ''
async function call(method, path, body, extra = {}) {
  const r = await fetch(`${base}/api/${path}`, { method, headers: { cookie: jar, ...(method !== 'GET' && { 'content-type': 'application/json' }), ...extra }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) })
  const c = r.headers.get('set-cookie'); if (c) jar = c.split(';')[0]
  return { status: r.status, cookie: c, ...(await r.json()) }
}
const asha = { name: 'Asha', email: 'Asha@Example.com', password: 'correct horse' }

test('sign up, stay signed in, sign out', async () => {
  assert.equal((await call('GET', 'health')).ok, true)
  assert.equal((await call('GET', 'me')).user, null)
  const s = await call('POST', 'signup', asha)
  assert.equal(s.status, 200); assert.equal(s.user.email, 'asha@example.com'); assert.equal(s.user.pass, undefined)
  assert.match(s.cookie, /HttpOnly; SameSite=Lax/)
  assert.equal((await call('GET', 'me')).user.name, 'Asha')
  assert.equal((await call('POST', 'signup', asha)).status, 409)
  const old = jar
  await call('POST', 'logout'); jar = old
  assert.equal((await call('GET', 'me')).user, null, 'an old cookie must stop working')
})
test('passwords and sessions are stored only as hashes', async () => {
  const [u] = await sql('select pass from users'); assert.ok(!u.pass.includes('horse'))
  const s = await call('POST', 'login', asha); assert.equal(s.status, 200)
  const rows = await sql('select token from sessions'); assert.ok(rows.every((r) => !jar.includes(r.token)))
})
test('wrong input is refused', async () => {
  const keep = jar
  assert.equal((await call('POST', 'signup', { ...asha, email: 'x' })).status, 400)
  assert.equal((await call('POST', 'signup', { ...asha, email: 'b@b.co', password: 'short' })).status, 400)
  assert.equal((await call('POST', 'login', { email: { $ne: 1 }, password: 'x' })).status, 400)
  assert.equal((await call('POST', 'login', { ...asha, password: 'nope' })).status, 401)
  assert.equal((await call('POST', 'subscribe', { email: 'a@b.co' }, { origin: 'https://evil.example' })).status, 403)
  assert.equal((await call('GET', 'constructor')).status, 404)
  jar = ''; assert.equal((await call('PUT', 'data', {})).status, 401); jar = keep
})
test('plan rules are enforced on the server', async () => {
  const devices = Array.from({ length: 12 }, (_, i) => ({ name: `d${i}`, type: 'TV' }))
  let r = await call('PUT', 'data', { city: 'London', devices, history: [{ city: 'London', start: 1, mins: 5 }, { city: '<script>', start: 1, mins: 5 }] })
  assert.equal(r.data.devices.length, 2); assert.equal(r.data.city, 'Mumbai'); assert.equal(r.data.history.length, 1)
  assert.equal((await call('PUT', 'plan', { plan: 'Gold' })).status, 400)
  r = await call('PUT', 'plan', { plan: 'Premium' }); assert.equal(r.user.plan, 'Premium')
  r = await call('PUT', 'data', { city: 'London', devices }); assert.equal(r.data.devices.length, 10); assert.equal(r.data.city, 'London')
})
test('subscribe twice keeps one row, and guessing is limited', async () => {
  await call('POST', 'subscribe', { email: 'a@b.co' }); await call('POST', 'subscribe', { email: 'A@b.co' })
  assert.equal((await sql('select * from subscribers')).length, 1)
  let last; for (let i = 0; i < 9; i++) last = await call('POST', 'login', { email: 'guess@b.co', password: 'x' })
  assert.equal(last.status, 429)
})
test('the speed test file has the right size', async () => {
  const r = await fetch(base + '/api/speed'); assert.equal(r.headers.get('content-type'), 'application/octet-stream'); assert.equal((await r.arrayBuffer()).byteLength, 3_000_000)
})
test('server files are not served, and an account can be deleted', async () => {
  for (const p of ['/server/app.js', '/.env', '/package.json', '/src/..%2fserver/app.js', '/src/%2e%2e/.env']) assert.equal((await fetch(base + p)).status, 404, p)
  assert.equal((await call('DELETE', 'me', { password: 'bad' })).status, 401)
  assert.equal((await call('DELETE', 'me', { password: asha.password })).status, 200)
  assert.equal((await sql('select * from users')).length, 0); assert.equal((await sql('select * from sessions')).length, 0)
})
