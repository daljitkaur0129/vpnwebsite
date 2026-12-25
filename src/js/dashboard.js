import { servers } from './data.js'
import { createGlobe } from './globe.js'
import { plans } from './plans.js'
import { api, online } from './api.js'

async function main(await_me) {
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)]
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const DAY = 86400000

/* ---------- saved state (this browser only) ---------- */
function sample() {
  const cities = ['Mumbai', 'Singapore', 'London', 'Dubai', 'Tokyo', 'Mumbai'], mins = [42, 95, 18, 130, 64, 77]
  return cities.map((city, i) => ({ city, proto: 'WireGuard', start: Date.now() - (i + 1) * DAY, mins: mins[i], sample: true }))
}
const start = { city: servers[0].city, favs: ['Mumbai', 'Singapore', 'London'], proto: 'WireGuard', kill: true, auto: false, ads: true,
  devices: [{ name: 'My laptop', type: 'Laptop' }, { name: 'My phone', type: 'Phone' }], history: sample() }
const signed = { user: null }
let db = start, plan = 'Premium'
// signed in: the server's copy. Otherwise: this browser's copy.
if (await_me) {
  signed.user = await_me.user; plan = signed.user.plan
  db = { ...start, history: [], ...await_me.data }
} else {
  try { db = { ...start, ...JSON.parse(localStorage.getItem('lasles') || '{}') }; if (Object.hasOwn(plans, localStorage.getItem('lasles-plan'))) plan = localStorage.getItem('lasles-plan') } catch {}
}
let saver, unsaved = false
const push = () => { clearTimeout(saver); unsaved = false; return api('data', 'PUT', db).catch((e) => { unsaved = true; toast(e.status === 401 ? 'You were signed out. Sign in again.' : 'Not saved: ' + e.message) }) }
const save = () => {
  if (signed.user) { unsaved = true; clearTimeout(saver); saver = setTimeout(push, 500); return }
  try { localStorage.setItem('lasles', JSON.stringify(db)) } catch {}
}
// send the last change even if the page is closed quickly
addEventListener('pagehide', () => { if (signed.user && unsaved) { unsaved = false; fetch('api/data', { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(db) }).catch(() => {}) } })
const open30 = plans[plan].locations >= servers.length
const allowed = (s) => open30 || servers.indexOf(s) < plans[plan].locations

let toastTimer
function toast(t) { const el = $('#toast'); el.textContent = t; el.style.opacity = 1; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.style.opacity = 0 }, 2400) }

/* ---------- pages ---------- */
function route() {
  const id = $$('[data-view]').some((v) => v.dataset.view === location.hash.slice(1)) ? location.hash.slice(1) : 'overview'
  $$('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== id })
  $$('.side a').forEach((a) => (a.hash === '#' + id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')))
  scrollTo(0, 0)
}
addEventListener('hashchange', route); route()

/* ---------- connection ---------- */
let server = servers.find((s) => s.city === db.city && allowed(s)) || servers[0], state = 'off', t0 = 0, clock, wait, globe
try { globe = createGlobe($('#globe'), pick) } catch { $('#globe').innerHTML = '<img src="assets/images/map.png" alt="World map of server locations" class="w-full h-full object-contain">' }
const ping = (s) => Math.round(s.ping * (db.proto === 'OpenVPN' ? 1.15 : 1))

function show() {
  $('#status').textContent = { off: 'Not connected', busy: 'Connecting…', on: 'Connected' }[state]
  $('#status').style.color = state === 'on' ? 'var(--ok)' : ''
  $('#place').textContent = `${server.city}, ${server.country}`
  $('#ping').textContent = `~${ping(server)} ms`
  $('#power').dataset.state = state
  $('#power').setAttribute('aria-label', state === 'off' ? 'Connect' : 'Disconnect')
  globe?.setConnected(state === 'on')
}
function finish() {
  clearTimeout(wait); clearInterval(clock)
  if (state === 'on') {
    db.history.unshift({ city: server.city, proto: db.proto, start: t0, mins: Math.max(1, Math.round((Date.now() - t0) / 60000)) })
    db.history = db.history.slice(0, 60); save(); history(); chart()
  }
  $('#time').textContent = '00:00:00'
}
function connect() {
  finish(); state = 'busy'; $('#paused').hidden = true; show()
  wait = setTimeout(() => {
    state = 'on'; t0 = Date.now(); show()
    clock = setInterval(() => { $('#time').textContent = new Date(Date.now() - t0).toISOString().slice(11, 19) }, 1000)
  }, 1200)
}
function disconnect() { finish(); state = 'off'; $('#paused').hidden = !db.kill; show() }
function pick(s, go) {
  if (!allowed(s)) return toast(`${s.city} is on the Standard and Premium plans`)
  const live = state !== 'off'
  if (live) finish()
  if (live) state = 'busy'
  server = s; db.city = s.city; save(); globe?.select(s); list(); favs()
  live || go ? connect() : show()
}
$('#power').onclick = () => (state === 'off' ? connect() : disconnect())
$('#resume').onclick = () => { $('#paused').hidden = true }

/* ---------- locations and favourites ---------- */
const star = (s) => `<button data-fav="${s.city}" aria-pressed="${db.favs.includes(s.city)}" aria-label="Favourite ${s.city}" class="size-10 grid place-items-center text-xl ${db.favs.includes(s.city) ? 'text-primary-500' : ''}">${db.favs.includes(s.city) ? '★' : '☆'}</button>`
function list() {
  const q = $('#find').value.trim().toLowerCase(), by = $('#sort').value
  const found = servers.filter((s) => `${s.city} ${s.country}`.toLowerCase().includes(q)).sort((a, b) => (by === 'ping' ? a.ping - b.ping : a[by].localeCompare(b[by])))
  $('#list').innerHTML = found.map((s) => `<li class="server bg-panel border border-line rounded-2xl flex items-center pr-2" ${s === server ? 'aria-current="true"' : ''}>
    <button data-pick="${s.city}" class="grow text-left p-4 min-w-0"><b class="block font-medium text-head">${s.city}${s === server ? ' <small class="text-sm font-normal">(selected)</small>' : ''}</b><span class="text-sm">${s.country}, ${allowed(s) ? `~${ping(s)} ms` : 'Standard plan and up'}</span></button>${star(s)}</li>`).join('') || '<li>No location matches that search.</li>'
}
function favs() {
  $('#favs').innerHTML = servers.filter((s) => db.favs.includes(s.city)).map((s) => `<li class="flex items-center justify-between gap-3 py-2"><span><b class="font-medium text-head">${s.city}</b><small class="block text-sm">${allowed(s) ? `~${ping(s)} ms` : "Standard plan and up"}</small></span><button data-pick="${s.city}" class="btn-line !px-5 !py-1.5">Connect</button></li>`).join('') || '<li class="py-3">Press the star beside a location to keep it here.</li>'
}
document.addEventListener('click', (e) => {
  const p = e.target.closest('[data-pick]'), f = e.target.closest('[data-fav]')
  if (p) { const s = servers.find((x) => x.city === p.dataset.pick); pick(s, true); if (allowed(s)) location.hash = 'overview' }
  if (f) {
    const c = f.dataset.fav
    db.favs = db.favs.includes(c) ? db.favs.filter((x) => x !== c) : [...db.favs, c]
    save(); list(); favs(); $(`[data-fav="${c}"]`)?.focus()
  }
})
$('#find').oninput = list; $('#sort').onchange = list
$('#best').onclick = () => { pick(servers[0], true); location.hash = 'overview' }

/* ---------- devices ---------- */
const MAX = plans[plan].devices
function devices() {
  $('#dev-count').textContent = `${db.devices.length} of ${MAX} devices in use`
  $('#devs').innerHTML = db.devices.map((d, i) => `<li class="flex items-center justify-between gap-4 py-3"><span class="min-w-0 break-words"><b class="font-medium text-head">${esc(d.name)}</b><small class="block text-sm">${esc(d.type)}</small></span><button data-del="${i}" class="text-head underline underline-offset-4 px-2 py-2" aria-label="Remove ${esc(d.name)}">Remove</button></li>`).join('') || '<li class="py-3">No devices yet. Add your first one above.</li>'
}
$('#dev-form').onsubmit = (e) => {
  e.preventDefault()
  const name = $('#dev-name').value.trim()
  if (!name) return
  if (db.devices.length >= MAX) return toast(`Your ${plan} plan has room for ${MAX} devices`)
  db.devices.push({ name, type: $('#dev-type').value }); save(); devices(); e.target.reset(); toast('Device added')
}
$('#devs').onclick = (e) => { const b = e.target.closest('[data-del]'); if (b) { db.devices.splice(+b.dataset.del, 1); save(); devices(); toast('Device removed') } }

/* ---------- security ---------- */
$$('[data-set]').forEach((el) => { el.checked = db[el.dataset.set]; el.onchange = () => { db[el.dataset.set] = el.checked; save(); if (el.dataset.set === 'kill' && !el.checked) $('#paused').hidden = true } })
$$('[name=proto]').forEach((el) => { el.checked = el.value === db.proto; el.onchange = () => { if (state !== 'off') { finish(); state = 'busy' } db.proto = el.value; save(); list(); favs(); state === 'busy' ? connect() : show() } })
function password() {
  let set = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ'
  if ($('#num').checked) set += '23456789'
  if ($('#sym').checked) set += '!@#$%^&*-_=+?'
  const n = +$('#len').value, max = 256 - (256 % set.length)
  let out = ''
  while (out.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < max && out.length < n) out += set[b % set.length] // no bias
  const bits = Math.floor(n * Math.log2(set.length))
  $('#pass').textContent = out; $('#len-text').textContent = n
  $('#strength').textContent = `${bits < 60 ? 'Weak' : bits < 90 ? 'Good' : 'Very strong'}: about ${bits} bits of randomness`
}
;['#len', '#num', '#sym'].forEach((s) => { $(s).oninput = password })
$('#again').onclick = password
$('#copy').onclick = async () => { try { await navigator.clipboard.writeText($('#pass').textContent); toast('Password copied') } catch { getSelection().selectAllChildren($('#pass')); toast('Selected. Press Ctrl+C to copy.') } }

/* ---------- activity ---------- */
const when = (t) => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
function history() {
  $('#rows').innerHTML = db.history.map((h) => `<tr><td class="py-3 pr-4 whitespace-nowrap">${when(h.start)}${h.sample ? ' (sample)' : ''}</td><td class="py-3 pr-4 text-head">${h.city}</td><td class="py-3 pr-4">${h.proto}</td><td class="py-3 text-right tabular-nums">${h.mins}</td></tr>`).join('') || '<tr><td colspan="4" class="py-4">Nothing here yet. Connect once and it will appear.</td></tr>'
}
$('#clear').onclick = () => { if (confirm('Clear the connection history on this browser?')) { db.history = []; save(); history(); chart() } }
$('#csv').onclick = () => {
  const text = 'started,location,protocol,minutes,sample\n' + db.history.map((h) => [new Date(h.start).toISOString(), h.city, h.proto, h.mins, !!h.sample].join(',')).join('\n')
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = 'laslesvpn-activity.csv'; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function chart() {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 6 + i); return d })
  const v = days.map((d) => db.history.filter((h) => new Date(h.start).toDateString() === d.toDateString()).reduce((s, h) => s + h.mins, 0))
  const top = Math.max(60, Math.ceil(Math.max(...v) / 60) * 60), H = 170, W = 520, y = (n) => 10 + H - (n / top) * H
  const best = v.indexOf(Math.max(...v))
  const name = (d) => d.toLocaleDateString([], { weekday: 'short' })
  $('#chart-note').textContent = db.history.some((h) => h.sample) ? 'Sample data, plus your own demo sessions' : 'Your demo sessions'
  $('#chart').innerHTML = `<svg viewBox="0 0 ${W} 215" class="w-full" role="group" aria-label="Minutes connected each day">
    ${[0, top / 2, top].map((n) => `<line x1="40" x2="${W}" y1="${y(n)}" y2="${y(n)}" stroke="var(--line)"/><text x="32" y="${y(n) + 4}" text-anchor="end" font-size="13" fill="var(--body)">${n}</text>`).join('')}
    ${v.map((n, i) => { const x = 40 + i * 68.5 + 22, h = y(0) - y(n), r = Math.min(4, h)
      return `<rect class="bar-hit" data-tip="${name(days[i])}: ${n} minutes" data-x="${(x + 12) / W * 100}" data-y="${y(n) / 215 * 100}" x="${40 + i * 68.5}" y="0" width="68" height="${y(0)}" fill="transparent" tabindex="0" role="img" aria-label="${name(days[i])}: ${n} minutes"/>
      <path class="bar" pointer-events="none" d="M${x} ${y(0)}V${y(n) + r}q0 ${-r} ${r} ${-r}h${24 - 2 * r}q${r} 0 ${r} ${r}V${y(0)}z"/>
      <text x="${x + 12}" y="205" text-anchor="middle" font-size="13" fill="var(--body)">${name(days[i])}</text>${i === best && n ? `<text x="${x + 12}" y="${y(n) - 6}" text-anchor="middle" font-size="13" fill="var(--head)">${n}</text>` : ''}` }).join('')}
  </svg><span id="tip" class="absolute -translate-x-1/2 -translate-y-full bg-head text-page text-sm rounded-lg px-3 py-1.5 whitespace-nowrap pointer-events-none" hidden></span>`
  $$('.bar-hit').forEach((b) => {
    const on = () => { const t = $('#tip'); t.textContent = b.dataset.tip; t.style.left = Math.min(86, Math.max(14, b.dataset.x)) + '%'; t.style.top = Math.max(18, b.dataset.y) + '%'; t.hidden = false }
    const off = () => { $('#tip').hidden = true }
    b.onmouseenter = on; b.onfocus = on; b.onmouseleave = off; b.onblur = off
  })
}

/* ---------- dark mode, shared with the home page ---------- */
let dark = matchMedia('(prefers-color-scheme: dark)').matches
try { if (localStorage.getItem('theme')) dark = localStorage.getItem('theme') === 'dark' } catch {}
const theme = () => { document.documentElement.classList.toggle('dark', dark); $('#theme').setAttribute('aria-pressed', dark); globe?.paint() }
$('#theme').onclick = () => { dark = !dark; theme(); try { localStorage.setItem('theme', dark ? 'dark' : 'light') } catch {} }

theme(); globe?.select(server); show(); list(); favs(); devices(); password(); history(); chart()
if (db.auto) connect()

/* ---------- account ---------- */
$('#plan-name').textContent = plan
$('#who').textContent = signed.user ? signed.user.name : 'Preview'
$('#acc-in').hidden = !signed.user; $('#acc-out').hidden = !!signed.user
$('#saved-note').textContent = signed.user ? 'Your choices are saved in your account.' : 'Your choices stay in this browser.'
$('#plan-text').textContent = `${plans[plan].devices} devices and ${plans[plan].locations} locations`
if (signed.user) {
  $('#acc-email').textContent = signed.user.email
  $('#sign-out').onclick = async () => { try { if (unsaved) await push(); await api('logout', 'POST'); location.href = 'index.html' } catch (e) { toast(e.message) } }
  $('#delete-form').onsubmit = async (e) => {
    e.preventDefault()
    try { await api('me', 'DELETE', { password: $('#delete-pass').value }); unsaved = false; location.href = 'index.html' } catch (x) { $('#delete-note').textContent = x.message }
  }
}
}
online.then((on) => (on ? api('me') : null)).catch(() => null).then((d) => main(d?.user ? d : null))
