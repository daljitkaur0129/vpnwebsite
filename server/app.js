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
const cookie = (req, name = 'lasles') => new RegExp(`(?:^|;\\s*)${name}=([a-f0-9]{64})`).exec(req.headers.cookie || '')?.[1]
function setCookie(req, res, value, age, name = 'lasles') {
  const secure = process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''
  res.setHeader('Set-Cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=${name === 'lasles' ? 'Lax' : 'Strict'}; Max-Age=${age}${secure}`)
}
// "Chrome on Windows": enough to recognise a sign-in, without keeping an IP address
export function device(ua = '') {
  const has = (list) => list.find(([test]) => test.test(ua))?.[1]
  const browser = has([[/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']]) || 'Unknown browser'
  const system = has([[/Android/, 'Android'], [/iPhone|iPad/, 'iOS'], [/Windows/, 'Windows'], [/Mac OS/, 'Mac'], [/Linux/, 'Linux']])
  return system ? `${browser} on ${system}` : browser
}
async function note(req, id, kind) {
  await sql(`delete from logins where at < now() - interval '90 days'`)
  await sql(`insert into logins (user_id, kind, device) values ($1, $2, $3)`, [id, kind, device(String(req.headers['user-agent'] || ''))])
}
async function login(req, res, id, kind) {
  await note(req, id, kind)
  const token = randomBytes(32).toString('hex')
  await sql(`delete from sessions where expires < now()`)
  await sql(`insert into sessions (token, user_id, expires) values ($1, $2, now() + interval '${DAYS} days')`, [sha(token), id])
  setCookie(req, res, token, DAYS * 86400)
}
async function user(req) {
  const t = cookie(req)
  const [u] = t ? await sql(`select u.* from sessions s join users u on u.id = s.user_id where s.token = $1 and s.expires > now() and not u.blocked`, [sha(t)]) : []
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

/* ---------- admin: one password, kept in the ADMIN_PASSWORD setting ---------- */
const ADMIN_HOURS = 8, SIZE = 20
const secret = () => { const p = process.env.ADMIN_PASSWORD || ''; return p.length >= 12 ? p : fail(503, 'The admin panel is off. Add an ADMIN_PASSWORD of at least 12 characters in the server settings.') }
async function admin(req) {
  const t = cookie(req, 'lasles_admin')
  // changing ADMIN_PASSWORD signs every admin out
  const [a] = t ? await sql(`select 1 from admin_sessions where token = $1 and pass = $2 and expires > now()`, [sha(t), sha(secret())]) : []
  if (!a) fail(401, 'Please sign in as admin.')
}
const uuid = (v) => (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v) ? v : fail(400, 'Unknown user.'))
const page = (url) => Math.min(10000, Math.max(1, parseInt(url.searchParams.get('page')) || 1))
// everything except the password hash
const person = `u.id, u.name, u.email, u.plan, u.blocked, u.created, jsonb_array_length(coalesce(u.data->'devices', '[]')) as devices,
  (select max(at) from logins l where l.user_id = u.id and l.kind <> 'failed') as last_login,
  (select count(*)::int from logins l where l.user_id = u.id and l.kind <> 'failed') as logins`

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
    await login(req, res, u.id, 'signup')
    return view(u)
  },
  'POST login': async (req, res, b) => {
    const e = email(b.email)
    await limit('login-ip', address(req), 30)
    await limit('login', `${address(req)}:${e}`, 8)
    const [u] = await sql(`select * from users where email = $1`, [e])
    const ok = await matches(String(b.password || '').slice(0, 200), u?.pass || await nobody)
    if (u && !ok) await note(req, u.id, 'failed')
    if (!u || !ok) fail(401, 'The email or password is not right.')
    if (u.blocked) fail(403, 'This account is blocked. Please contact support.')
    await login(req, res, u.id, 'login')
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
  'POST admin/login': async (req, res, b) => {
    const right = secret()
    await limit('admin', address(req), 6)
    if (!timingSafeEqual(Buffer.from(sha(String(b.password || '').slice(0, 300))), Buffer.from(sha(right)))) fail(401, 'The password is not right.')
    const token = randomBytes(32).toString('hex')
    await sql(`delete from admin_sessions where expires < now()`)
    await sql(`insert into admin_sessions (token, pass, expires) values ($1, $2, now() + interval '${ADMIN_HOURS} hours')`, [sha(token), sha(right)])
    setCookie(req, res, token, ADMIN_HOURS * 3600, 'lasles_admin')
    return { ok: true }
  },
  'POST admin/logout': async (req, res) => {
    const t = cookie(req, 'lasles_admin')
    if (t) await sql(`delete from admin_sessions where token = $1`, [sha(t)])
    setCookie(req, res, '', 0, 'lasles_admin')
    return { ok: true }
  },
  'GET admin/overview': async (req) => {
    await admin(req)
    const [totals] = await sql(`select (select count(*)::int from users) as users,
      (select count(*)::int from users where created > now() - interval '7 days') as fresh,
      (select count(distinct user_id)::int from logins where kind <> 'failed' and at > now() - interval '24 hours') as active,
      (select count(*)::int from subscribers) as subscribers`)
    const byPlan = await sql(`select plan, count(*)::int as n from users group by plan`)
    const days = await sql(`select to_char(d, 'YYYY-MM-DD') as day, (select count(*)::int from users where (created at time zone 'Asia/Kolkata')::date = d::date) as n
      from generate_series((now() at time zone 'Asia/Kolkata')::date - 13, (now() at time zone 'Asia/Kolkata')::date, interval '1 day') d order by d`)
    return { totals, plans: Object.fromEntries(Object.keys(plans).map((p) => [p, byPlan.find((x) => x.plan === p)?.n || 0])), days }
  },
  'GET admin/users': async (req, res, b, url) => {
    await admin(req)
    const q = `%${text(url.searchParams.get('q'), 100).toLowerCase().replace(/[\\%_]/g, '\\$&')}%`
    const rows = await sql(`select ${person} from users u where lower(u.name) like $1 or u.email like $1 order by u.created desc, u.id limit ${SIZE} offset $2`, [q, (page(url) - 1) * SIZE])
    const [{ n }] = await sql(`select count(*)::int as n from users where lower(name) like $1 or email like $1`, [q])
    return { rows, total: n, size: SIZE }
  },
  'GET admin/user': async (req, res, b, url) => {
    await admin(req)
    const id = uuid(url.searchParams.get('id'))
    const [u] = await sql(`select ${person}, (select count(*)::int from sessions s where s.user_id = u.id and s.expires > now()) as sessions from users u where u.id = $1`, [id])
    if (!u) fail(404, 'This user no longer exists.')
    return { user: u, logins: await sql(`select kind, device, at from logins where user_id = $1 order by at desc limit 10`, [id]) }
  },
  'GET admin/logins': async (req, res, b, url) => {
    await admin(req)
    const rows = await sql(`select l.id, l.user_id, l.kind, l.device, l.at, u.name, u.email from logins l join users u on u.id = l.user_id order by l.at desc, l.id desc limit ${SIZE} offset $1`, [(page(url) - 1) * SIZE])
    const [{ n }] = await sql(`select count(*)::int as n from logins`)
    return { rows, total: n, size: SIZE }
  },
  'GET admin/subscribers': async (req, res, b, url) => {
    await admin(req)
    const rows = await sql(`select email, created from subscribers order by created desc, email limit ${SIZE} offset $1`, [(page(url) - 1) * SIZE])
    const [{ n }] = await sql(`select count(*)::int as n from subscribers`)
    return { rows, total: n, size: SIZE }
  },
  'PUT admin/user': async (req, res, b) => {
    await admin(req)
    const [u] = await sql(`select * from users where id = $1`, [uuid(b.id)])
    if (!u) fail(404, 'This user no longer exists.')
    const plan = b.plan === undefined ? u.plan : Object.hasOwn(plans, b.plan) ? b.plan : fail(400, 'Unknown plan.')
    const blocked = typeof b.blocked === 'boolean' ? b.blocked : u.blocked
    await sql(`update users set plan = $2, blocked = $3, data = $4::text::jsonb where id = $1`, [u.id, plan, blocked, JSON.stringify(clean(u.data, plan))])
    if (blocked) await sql(`delete from sessions where user_id = $1`, [u.id])
    return { ok: true }
  },
  'DELETE admin/user': async (req, res, b) => {
    await admin(req)
    const gone = await sql(`delete from users where id = $1 returning id`, [uuid(b.id)])
    if (!gone.length) fail(404, 'This user no longer exists.')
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
    const out = await route(req, res, body, url)
    if (!Buffer.isBuffer(out)) return done(200, out)
    res.setHeader('Content-Type', 'application/octet-stream'); res.setHeader('Content-Length', out.length)
    res.end(out)
  } catch (e) {
    if (!e.status) console.error(e)
    done(e.status || 500, { error: e.status ? e.message : 'Something went wrong. Please try again.' })
  }
}
