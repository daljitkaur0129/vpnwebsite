import { api, online } from './api.js'
import { plans } from './plans.js'
import { bars } from './chart.js'

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)]
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const when = (t) => (t ? new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Never')
const date = (t) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
const KIND = { signup: 'Created an account', login: 'Signed in', failed: 'Wrong password' }
let timer
function toast(t) { const el = $('#toast'); el.textContent = t; el.style.opacity = 1; clearTimeout(timer); timer = setTimeout(() => { el.style.opacity = 0 }, 2600) }

let dark = matchMedia('(prefers-color-scheme: dark)').matches
try { if (localStorage.getItem('theme')) dark = localStorage.getItem('theme') === 'dark' } catch {}
const theme = () => { document.documentElement.classList.toggle('dark', dark); $('#theme').setAttribute('aria-pressed', dark) }
$('#theme').onclick = () => { dark = !dark; theme(); try { localStorage.setItem('theme', dark ? 'dark' : 'light') } catch {} }
theme()

/* ---------- made-up people, only when there is no server ---------- */
function preview() {
  const H = 3600000, now = Date.now(), names = ['Aarav Mehta', 'Simran Gill', 'Kabir Rao', 'Neha Verma', 'Rohan Das', 'Isha Nair', 'Dev Malhotra', 'Meera Joshi']
  const users = names.map((name, i) => ({ id: String(i), name, email: `${name.split(' ')[0].toLowerCase()}@example.com`, plan: ['Premium', 'Free', 'Standard', 'Free', 'Standard', 'Free', 'Premium', 'Free'][i], blocked: i === 5, created: now - [2, 20, 50, 74, 78, 150, 200, 290][i] * H, last_login: now - [1, 3, 9, 30, 28, 140, 52, 100][i] * H, logins: 3 + i * 2, devices: 1 + (i % 2), sessions: 1 }))
  const logins = users.flatMap((u, i) => [{ user_id: u.id, name: u.name, email: u.email, kind: 'login', device: ['Chrome on Windows', 'Safari on iOS', 'Chrome on Android'][i % 3], at: u.last_login }, { user_id: u.id, name: u.name, email: u.email, kind: 'signup', device: 'Chrome on Windows', at: u.created }]).concat({ user_id: '3', name: names[3], email: 'neha@example.com', kind: 'failed', device: 'Firefox on Windows', at: now - 31 * H }).sort((a, b) => b.at - a.at)
  const find = (id) => users.findIndex((u) => u.id === id)
  return async (path, method = 'GET', body) => {
    const url = new URL(path, 'http://x/'), q = (url.searchParams.get('q') || '').toLowerCase(), name = url.pathname.slice(1)
    if (method === 'PUT') { Object.assign(users[find(body.id)], body); return { ok: true } }
    if (method === 'DELETE') { users.splice(find(body.id), 1); for (let i = logins.length; i--;) if (logins[i].user_id === body.id) logins.splice(i, 1); return { ok: true } }
    if (name === 'admin/overview') return { totals: { users: users.length, fresh: users.filter((u) => now - u.created < 168 * H).length, active: users.filter((u) => now - u.last_login < 24 * H).length, subscribers: 3 },
      plans: Object.fromEntries(Object.keys(plans).map((p) => [p, users.filter((u) => u.plan === p).length])),
      days: Array.from({ length: 14 }, (_, i) => { const d = new Date(now - (13 - i) * 24 * H); return { day: d.toLocaleDateString('en-CA'), n: users.filter((u) => new Date(u.created).toDateString() === d.toDateString()).length } }) }
    if (name === 'admin/user') { const u = users[find(url.searchParams.get('id'))]; return { user: u, logins: logins.filter((l) => l.user_id === u.id) } }
    const rows = name === 'admin/users' ? users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q)) : name === 'admin/logins' ? logins : ['tara', 'vikram', 'anu'].map((n, i) => ({ email: `${n}@example.com`, created: now - (i + 1) * 30 * H }))
    return { rows, total: rows.length, size: 20 }
  }
}

/* ---------- panel ---------- */
let call = api
const at = { users: 1, logins: 1, subscribers: 1 }
const what = (l) => `<span class="${l.kind === 'failed' ? 'text-primary-500 font-medium' : ''}">${KIND[l.kind]}</span>`
const row = {
  users: (u) => `<tr><td class="py-3 pr-4"><b class="font-medium text-head">${esc(u.name)}</b><small class="block text-sm">${esc(u.email)}</small></td><td class="py-3 pr-4">${u.plan}</td><td class="py-3 pr-4">${u.blocked ? '<b class="font-medium text-primary-500">Blocked</b>' : 'Active'}</td><td class="py-3 pr-4 whitespace-nowrap">${date(u.created)}</td><td class="py-3 pr-4 whitespace-nowrap">${when(u.last_login)}</td><td class="py-3 text-right"><button data-user="${u.id}" class="btn-line !px-5 !py-1.5" aria-label="Open ${esc(u.name)}">Open</button></td></tr>`,
  logins: (l) => `<tr><td class="py-3 pr-4"><b class="font-medium text-head">${esc(l.name)}</b><small class="block text-sm">${esc(l.email)}</small></td><td class="py-3 pr-4 whitespace-nowrap">${what(l)}</td><td class="py-3 pr-4 whitespace-nowrap">${esc(l.device)}</td><td class="py-3 whitespace-nowrap">${when(l.at)}</td></tr>`,
  subscribers: (s) => `<tr><td class="py-3 pr-4 text-head break-all">${esc(s.email)}</td><td class="py-3 whitespace-nowrap">${date(s.created)}</td></tr>`,
}
const none = { users: 'No users found.', logins: 'No sign-ins yet.', subscribers: 'No subscribers yet.' }
// a 401 means the admin session ended
const guard = (e) => { if (e.status === 401 && call === api) gate('Your session ended. Please sign in again.'); else toast(e.message) }

let turn = 0
async function table(kind) {
  const id = ++turn, q = kind === 'users' ? `&q=${encodeURIComponent($('#q').value.trim())}` : ''
  try {
    const d = await call(`admin/${kind}?page=${at[kind]}${q}`), pages = Math.max(1, Math.ceil(d.total / d.size))
    if (id !== turn) return
    if (at[kind] > pages) { at[kind] = pages; return table(kind) }
    $(`#${kind}-rows`).innerHTML = d.rows.map(row[kind]).join('') || `<tr><td class="py-4" colspan="6">${none[kind]}</td></tr>`
    $(`#${kind}-pager`).innerHTML = `<span>${d.total} in total</span>${pages > 1 ? `<span class="flex items-center gap-3"><button data-go="${kind},-1" class="btn-line !px-4 !py-1" ${at[kind] === 1 ? 'disabled' : ''}>Previous</button>${at[kind]} of ${pages}<button data-go="${kind},1" class="btn-line !px-4 !py-1" ${at[kind] === pages ? 'disabled' : ''}>Next</button></span>` : ''}`
  } catch (e) { guard(e) }
}
async function overview() {
  try {
    const [d, l] = await Promise.all([call('admin/overview'), call('admin/logins?page=1')])
    $('#tiles').innerHTML = [['All users', d.totals.users], ['New in 7 days', d.totals.fresh], ['Signed in, last 24 hours', d.totals.active], ['Subscribers', d.totals.subscribers]].map(([t, n]) => `<div class="bg-panel border border-line rounded-2xl p-5"><dt>${t}</dt><dd class="text-4xl font-medium text-head mt-1">${n}</dd></div>`).join('')
    bars($('#chart'), d.days.map((x) => { const t = new Date(x.day + 'T12:00').toLocaleDateString([], { day: 'numeric', month: 'short' }); return { n: x.n, label: t, tip: `${t}: ${x.n} new` } }), 4, 'New accounts each day')
    $('#mix').innerHTML = Object.entries(d.plans).map(([p, n]) => `<div><dt class="flex justify-between mb-2"><span class="text-head">${p}</span><span>${n}</span></dt><dd class="h-2.5 rounded bg-soft"><i class="block h-full rounded bg-primary-500" style="width:${d.totals.users ? n / d.totals.users * 100 : 0}%"></i></dd></div>`).join('')
    $('#latest').innerHTML = l.rows.slice(0, 6).map((x) => `<li class="py-3 flex flex-wrap justify-between gap-x-4"><span><b class="font-medium text-head">${esc(x.name)}</b>, ${what(x)}</span><span>${esc(x.device)}, ${when(x.at)}</span></li>`).join('') || '<li class="py-3">No sign-ins yet.</li>'
  } catch (e) { guard(e) }
}
const view = () => ($$('[data-view]').some((v) => v.dataset.view === location.hash.slice(1)) ? location.hash.slice(1) : 'overview')
function route() {
  const id = view()
  $$('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== id })
  $$('.side a').forEach((a) => (a.hash === '#' + id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')))
  id === 'overview' ? overview() : table(id)
}

/* ---------- one user ---------- */
const box = $('#user')
box.onclick = (e) => { if (e.target === box || e.target.closest('[data-close]')) box.close() }
async function open(id) {
  try {
    const { user: u, logins } = await call('admin/user?id=' + encodeURIComponent(id))
    const facts = [['Joined', date(u.created)], ['Last sign-in', when(u.last_login)], ['Times signed in', u.logins], ['Devices added', u.devices], ['Open sessions', u.sessions], ['Status', u.blocked ? 'Blocked' : 'Active']]
    $('#user-body').innerHTML = `<div class="flex justify-between gap-4"><div class="min-w-0"><h2 id="user-name" class="text-2xl font-medium break-words">${esc(u.name)}</h2><p class="break-all">${esc(u.email)}</p></div><button data-close class="text-2xl leading-none text-head self-start" aria-label="Close">×</button></div>
      <dl class="grid grid-cols-2 gap-3 my-5">${facts.map(([a, b]) => `<div class="bg-soft rounded-xl px-4 py-3"><dt class="text-sm">${a}</dt><dd class="text-head">${b}</dd></div>`).join('')}</dl>
      <label class="block text-head mb-5">Plan<select id="u-plan" class="field mt-1.5">${Object.keys(plans).map((p) => `<option ${p === u.plan ? 'selected' : ''}>${p}</option>`).join('')}</select></label>
      <h3 class="font-medium mb-1">Recent sign-ins</h3><ul class="divide-y divide-line mb-6 max-h-44 overflow-y-auto">${logins.map((l) => `<li class="py-2 flex flex-wrap justify-between gap-x-3">${what(l)}<span class="text-sm">${esc(l.device)}, ${when(l.at)}</span></li>`).join('') || '<li class="py-2">None yet.</li>'}</ul>
      <div class="flex flex-wrap gap-3"><button id="u-block" class="btn-line !rounded-xl !px-6">${u.blocked ? 'Unblock' : 'Block'}</button><button id="u-del" class="btn !px-6">Delete user</button></div>`
    const act = async (fn, text, close) => { try { await fn(); toast(text); close ? box.close() : await open(id); route() } catch (e) { guard(e) } }
    $('#u-plan').onchange = (e) => act(() => call('admin/user', 'PUT', { id, plan: e.target.value }), 'Plan changed')
    $('#u-block').onclick = () => act(() => call('admin/user', 'PUT', { id, blocked: !u.blocked }), u.blocked ? 'User unblocked' : 'User blocked and signed out')
    $('#u-del').onclick = (e) => { // second press confirms
      const b = e.currentTarget
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Press again to delete forever'; return }
      act(() => call('admin/user', 'DELETE', { id }), 'User deleted', true)
    }
    if (!box.open) box.showModal()
  } catch (e) { guard(e) }
}
document.addEventListener('click', (e) => {
  const u = e.target.closest('[data-user]'), g = e.target.closest('[data-go]')
  if (u) open(u.dataset.user)
  if (g) { const [k, n] = g.dataset.go.split(','); at[k] += +n; table(k) }
})
let typing
$('#q').oninput = () => { clearTimeout(typing); typing = setTimeout(() => { at.users = 1; table('users') }, 250) }
$('#csv').onclick = async () => {
  try {
    const all = []
    for (let p = 1; ; p++) { const d = await call(`admin/users?page=${p}`); all.push(...d.rows); if (all.length >= d.total || !d.rows.length) break }
    // a leading ' stops a spreadsheet from running a name as a formula
    const cell = (v) => { const t = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"` }
    const iso = (t) => (t ? new Date(t).toISOString() : '')
    const text = ['name,email,plan,status,joined,last sign-in,times signed in'].concat(all.map((u) => [u.name, u.email, u.plan, u.blocked ? 'blocked' : 'active', iso(u.created), iso(u.last_login), u.logins].map(cell).join(','))).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })); a.download = 'laslesvpn-users.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  } catch (e) { guard(e) }
}
$('#out').onclick = async () => { try { if (call === api) await api('admin/logout', 'POST'); location.href = 'index.html' } catch (e) { toast(e.message) } }

/* ---------- sign in ---------- */
function gate(note = '') {
  if (box.open) box.close()
  $('#panel').hidden = true; $('#gate').hidden = false
  $('#gate').innerHTML = `<form class="bg-panel border border-line rounded-2xl p-8 w-full max-w-sm"><img src="assets/images/logo.png" alt="" class="h-9 mb-5"><h1 class="text-2xl font-medium mb-5">Admin sign in</h1>
    <label class="block text-head">Admin password<input class="field mt-1.5" type="password" name="password" required autocomplete="current-password"></label><p role="alert" class="text-head my-3">${esc(note)}</p><button class="btn w-full">Sign in</button></form>`
  $('#gate form').onsubmit = async (e) => {
    e.preventDefault()
    const f = e.target, b = f.querySelector('button')
    b.disabled = true
    try { await api('admin/login', 'POST', { password: f.password.value }); enter() } catch (x) { f.querySelector('[role=alert]').textContent = x.message; b.disabled = false }
  }
}
function enter() { $('#gate').hidden = true; $('#gate').innerHTML = ''; $('#panel').hidden = false; route() }
addEventListener('hashchange', () => { if (!$('#panel').hidden) route() })
online.then(async (on) => {
  if (!on) { call = preview(); $('#sample').hidden = false; return enter() }
  try { await api('admin/overview'); enter() } catch (e) { gate(e.status === 401 ? '' : e.message) }
})
