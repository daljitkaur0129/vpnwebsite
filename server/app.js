import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { sql } from './db.js'
import { servers } from '../src/js/data.js'
import { plans } from '../src/js/plans.js'

const scrypt = promisify(scryptCb), DAYS = 30
const fail = (status, message) => { throw Object.assign(new Error(message), { status }) }
const sha = (t) => createHash('sha256').update(t).digest('hex')

/* ---------- passwords: only a salted scrypt hash is stored ---------- */
async function hash(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`
}
const nobody = hash(randomBytes(12).toString('hex'))
async function matches(password, stored) {
  const made = await hash(password, stored.split(':')[0])
  return timingSafeEqual(Buffer.from(made), Buffer.from(stored))
}

/* ---------- checking what the browser sends ---------- */
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
function email(v) {
  const e = text(v, 200).toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) ? e : fail(400, 'Enter a valid email address.')
}
const cities = servers.map((s) => s.city), nearest = cities.slice(0, plans.Free.locations)
function clean(d, plan) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) fail(400, 'Nothing to save.')
  const arr = (v) => (Array.isArray(v) ? v : [])
  const allowed = plans[plan].locations < cities.length ? nearest : cities
  return {
    city: allowed.includes(d.city) ? d.city : cities[0],
    favs: [...new Set(arr(d.favs))].filter((c) => cities.includes(c)),
    proto: d.proto === 'OpenVPN' ? 'OpenVPN' : 'WireGuard',
    kill: d.kill === true, auto: d.auto === true, ads: d.ads === true,
    devices: arr(d.devices).slice(0, plans[plan].devices).map((x) => ({ name: text(x?.name, 30) || 'Device', type: ['Phone', 'Laptop', 'Tablet', 'TV'].includes(x?.type) ? x.type : 'Phone' })),
    history: arr(d.history).filter((h) => cities.includes(h?.city) && Number.isFinite(h.start) && Number.isFinite(h.mins) && !h.sample).slice(0, 60)
      .map((h) => ({ city: h.city, proto: h.proto === 'OpenVPN' ? 'OpenVPN' : 'WireGuard', start: h.start, mins: Math.min(100000, Math.max(0, Math.round(h.mins))) })),
  }
}

/* ---------- sessions and limits ---------- */
const cookie = (req) => /(?:^|;\s*)lasles=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1]
function setCookie(req, res, value, age) {
  const secure = process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''
  res.setHeader('Set-Cookie', `lasles=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`)
}
async function login(req, res, id) {
  const token = randomBytes(32).toString('hex')
  await sql(`delete from sessions where expires < now()`)
  await sql(`insert into sessions (token, user_id, expires) values ($1, $2, now() + interval '${DAYS} days')`, [sha(token), id])
  setCookie(req, res, token, DAYS * 86400)
}
async function user(req) {
  const t = cookie(req)
  const [u] = t ? await sql(`select u.* from sessions s join users u on u.id = s.user_id where s.token = $1 and s.expires > now()`, [sha(t)]) : []
  return u
}
async function limit(name, who, max) {
  const key = sha(`${name}:${who}`)
  await sql(`delete from attempts where at < now() - interval '15 minutes'`)
  await sql(`insert into attempts (key) values ($1)`, [key])
  const [{ n }] = await sql(`select count(*)::int as n from attempts where key = $1`, [key])
  if (n > max) fail(429, 'Too many tries. Please wait 15 minutes.')
}
const address = (req) => req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown'
const view = (u) => ({ user: { name: u.name, email: u.email, plan: u.plan }, data: u.data })

/* ---------- routes ---------- */
const routes = {
  'GET health': async () => { await sql('select 1'); return { ok: true } },
  // random bytes, so nothing on the way can shrink them; used by the speed test
  'GET speed': async (req) => { await limit('speed', address(req), 40); return randomBytes(3_000_000) },
  'GET me': async (req) => { const u = await user(req); return u ? view(u) : { user: null } },
  'POST signup': async (req, res, b) => {
    await limit('signup', address(req), 10)
    const e = email(b.email), name = text(b.name, 60) || fail(400, 'Enter your name.')
    if (typeof b.password !== 'string' || b.password.length < 8 || b.password.length > 200) fail(400, 'Use a password of at least 8 characters.')
    const plan = Object.hasOwn(plans, b.plan) ? b.plan : 'Free'
    const [u] = await sql(`insert into users (email, name, pass, plan, data) values ($1, $2, $3, $4, $5::text::jsonb) on conflict (email) do nothing returning *`,
      [e, name, await hash(b.password), plan, JSON.stringify(clean(b.data || {}, plan))])
    if (!u) fail(409, 'An account with this email already exists. Sign in instead.')
    await login(req, res, u.id)
    return view(u)
  },
  'POST login': async (req, res, b) => {
    const e = email(b.email)
    await limit('login-ip', address(req), 30)
    await limit('login', `${address(req)}:${e}`, 8)
    const [u] = await sql(`select * from users where email = $1`, [e])
    const ok = await matches(String(b.password || '').slice(0, 200), u?.pass || await nobody)
    if (!u || !ok) fail(401, 'The email or password is not right.')
    await login(req, res, u.id)
    return view(u)
  },
  'POST logout': async (req, res) => {
    const t = cookie(req)
    if (t) await sql(`delete from sessions where token = $1`, [sha(t)])
    setCookie(req, res, '', 0)
    return { ok: true }
  },
  'PUT data': async (req, res, b) => {
    const u = (await user(req)) || fail(401, 'Please sign in.')
    const [n] = await sql(`update users set data = $2::text::jsonb where id = $1 returning *`, [u.id, JSON.stringify(clean(b, u.plan))])
    return view(n)
  },
  // No payment is taken: this is where a payment service would confirm first
  'PUT plan': async (req, res, b) => {
    const u = (await user(req)) || fail(401, 'Please sign in.')
    if (!Object.hasOwn(plans, b.plan)) fail(400, 'Unknown plan.')
    const [n] = await sql(`update users set plan = $2, data = $3::text::jsonb where id = $1 returning *`, [u.id, b.plan, JSON.stringify(clean(u.data, b.plan))])
    return view(n)
  },
  'DELETE me': async (req, res, b) => {
    const u = (await user(req)) || fail(401, 'Please sign in.')
    await limit('delete', u.id, 8)
    if (!await matches(String(b.password || '').slice(0, 200), u.pass)) fail(401, 'The password is not right.')
    await sql(`delete from users where id = $1`, [u.id])
    setCookie(req, res, '', 0)
    return { ok: true }
  },
  'POST subscribe': async (req, res, b) => {
    await limit('subscribe', address(req), 10)
    await sql(`insert into subscribers (email) values ($1) on conflict do nothing`, [email(b.email)])
    return { ok: true }
  },
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  const done = (status, body) => { res.statusCode = status; res.end(JSON.stringify(body)) }
  try {
    const url = new URL(req.url, 'http://local')
    const path = url.searchParams.get('path') ?? url.pathname.replace(/^\/api\/?/, '')
    const route = Object.hasOwn(routes, `${req.method} ${path}`) ? routes[`${req.method} ${path}`] : fail(404, 'Not found.')
    let body = {}
    if (req.method !== 'GET') {
      // requests from other websites are refused
      const from = req.headers.origin
      if (from && new URL(from).host !== (req.headers['x-forwarded-host'] || req.headers.host)) fail(403, 'Not allowed.')
      if (!String(req.headers['content-type']).startsWith('application/json')) fail(415, 'Send JSON.')
      try { body = req.body } catch { fail(400, 'That request could not be read.') }
      if (!body || typeof body !== 'object') fail(400, 'That request could not be read.')
    }
    const out = await route(req, res, body)
    if (!Buffer.isBuffer(out)) return done(200, out)
    res.setHeader('Content-Type', 'application/octet-stream'); res.setHeader('Content-Length', out.length)
    res.end(out)
  } catch (e) {
    if (!e.status) console.error(e)
    done(e.status || 500, { error: e.status ? e.message : 'Something went wrong. Please try again.' })
  }
}
