import Swiper from 'swiper'
import { Navigation, Pagination, Autoplay, A11y } from 'swiper/modules'
import { servers, testimonials } from './data.js'
import { createGlobe } from './globe.js'
import { plans, yearly } from './plans.js'
import { api, online } from './api.js'
import { openAccount } from './account.js'

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)]
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const save = (k, v) => { try { localStorage.setItem(k, v) } catch {} }
const load = (k) => { try { return localStorage.getItem(k) } catch { return null } }

/* ---------- reveal and counters ---------- */
document.documentElement.classList.add('js')
const seen = new IntersectionObserver((list) => list.forEach((e) => {
  if (!e.isIntersecting) return
  seen.unobserve(e.target)
  e.target.classList.add('seen')
  e.target.querySelectorAll('[data-count]').forEach(count)
}), { threshold: 0.12 })
$$('[data-aos]').forEach((el) => seen.observe(el))
function count(el) {
  if (calm) return
  const end = +el.dataset.count, t0 = performance.now()
  requestAnimationFrame(function step(t) {
    const k = Math.min(1, Math.max(0, (t - t0) / 1100))
    el.textContent = Math.round(end * (1 - (1 - k) ** 3)) + '+'
    if (k < 1) requestAnimationFrame(step)
  })
}

/* ---------- mobile menu ---------- */
const menuBtn = $('#menu-btn'), menu = $('#menu')
const setMenu = (open) => { menu.classList.toggle('max-md:hidden', !open); menuBtn.setAttribute('aria-expanded', open) }
menuBtn.onclick = () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true')
menu.addEventListener('click', (e) => e.target.closest('a') && setMenu(false))

/* ---------- VPN demo ---------- */
let current = servers[0], state = 'off', globe, clock, wait
try { globe = createGlobe($('#globe'), (s) => choose(s)) } catch { $('#globe').innerHTML = '<img src="assets/images/map.png" alt="World map of server locations" class="w-full h-full object-contain">' }

function drawList() {
  const q = $('#server-search').value.trim().toLowerCase()
  const found = servers.filter((s) => `${s.city} ${s.country}`.toLowerCase().includes(q))
  $('#servers').innerHTML = found.map((s) => `
    <li><button class="server w-full flex items-center justify-between gap-3 text-left rounded-xl border border-line px-4 py-2.5 transition hover:border-primary-500" data-city="${s.city}" aria-pressed="${s === current}">
      <span><b class="block font-medium text-head">${s.city}</b><small class="text-sm">${s.country}</small></span>
      <span class="text-sm tabular-nums whitespace-nowrap">~${s.ping} ms</span>
    </button></li>`).join('') || '<li class="py-4">No location matches that search.</li>'
}
function show() {
  const text = { off: 'Not connected', busy: 'Connecting…', on: 'Connected' }[state]
  $$('[data-status]').forEach((el) => { el.textContent = text; el.style.color = state === 'on' ? 'var(--ok)' : '' })
  $$('[data-place]').forEach((el) => { el.textContent = `${current.city}, ${current.country}` })
  $('#power').dataset.state = state
  $('#power').setAttribute('aria-label', state === 'off' ? 'Connect' : 'Disconnect')
  $('#hero-connect').textContent = state === 'off' ? 'Connect' : 'Disconnect'
  $('#ping').textContent = `~${current.ping} ms`
  globe?.setConnected(state === 'on')
}
function connect() {
  clearTimeout(wait); clearInterval(clock)
  $('#time').textContent = '00:00:00'
  state = 'busy'; show()
  wait = setTimeout(() => {
    state = 'on'; show()
    const t0 = Date.now()
    clock = setInterval(() => { $('#time').textContent = new Date(Date.now() - t0).toISOString().slice(11, 19) }, 1000)
  }, 1400)
}
function disconnect() {
  clearTimeout(wait); clearInterval(clock)
  state = 'off'; $('#time').textContent = '00:00:00'; show()
}
function choose(s) {
  current = s
  $$('.server').forEach((b) => b.setAttribute('aria-pressed', b.dataset.city === s.city))
  globe?.select(s)
  state === 'off' ? show() : connect()
}
const toggle = () => (state === 'off' ? connect() : disconnect())
$('#power').onclick = toggle
$('#hero-connect').onclick = toggle
$('#fastest').onclick = () => { $('#server-search').value = ''; drawList(); choose(servers[0]); $('#servers').scrollTop = 0; if (state === 'off') connect() }
$('#server-search').oninput = drawList
$('#servers').onclick = (e) => { const b = e.target.closest('.server'); if (b) choose(servers.find((s) => s.city === b.dataset.city)) }
drawList(); choose(current)

/* ---------- dark mode ---------- */
const root = document.documentElement
function theme(dark) {
  root.classList.toggle('dark', dark)
  $('#theme').setAttribute('aria-pressed', dark)
  globe?.paint()
}
theme(load('theme') ? load('theme') === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches)
$('#theme').onclick = () => { const d = !root.classList.contains('dark'); theme(d); save('theme', d ? 'dark' : 'light') }

/* ---------- plans ---------- */
$$('[name=billing]').forEach((r) => { r.onchange = () => {
  const year = r.value === 'yearly'
  $$('[data-month]').forEach((el) => {
    const m = +el.dataset.month, to = year ? yearly(m) : m, b = el.querySelector('b'), from = +b.textContent.slice(1), t0 = performance.now()
    el.querySelector('small').textContent = year ? `$${(to * 12).toFixed(2)} billed once a year` : 'Billed every month'
    const id = (el.run = (el.run || 0) + 1)
    if (calm) { b.textContent = '$' + to.toFixed(2); return }
    requestAnimationFrame(function step(t) {
      if (id !== el.run) return
      const k = Math.min(1, Math.max(0, (t - t0) / 450))
      b.textContent = '$' + (from + (to - from) * (1 - (1 - k) ** 3)).toFixed(2)
      if (k < 1) requestAnimationFrame(step)
    })
  })
} })
function suggest() {
  const n = +$('#need').value, name = Object.keys(plans).find((p) => plans[p].devices >= n)
  $('#need-text').textContent = n
  $('#need-plan').textContent = `${name} covers up to ${plans[name].devices} devices${plans[name].month ? '' : ', at no cost'}.`
  $$('.plan').forEach((c) => { const on = c.dataset.name === name; c.classList.toggle('picked', on); c.querySelector('.fit').hidden = !on })
}
$('#need').oninput = suggest; suggest()
$$('.plan').forEach((c) => {
  if (calm) return
  c.onpointermove = (e) => {
    if (e.pointerType === 'touch') return
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
    c.style.setProperty('--ry', `${(x - 0.5) * 9}deg`); c.style.setProperty('--rx', `${(0.5 - y) * 7}deg`)
    c.style.setProperty('--mx', `${x * 100}%`); c.style.setProperty('--my', `${y * 100}%`)
  }
  c.onpointerleave = () => { c.style.setProperty('--ry', '0deg'); c.style.setProperty('--rx', '0deg') }
})
function confetti(box) {
  if (calm) return
  const r = box.getBoundingClientRect()
  for (let i = 0; i < 34; i++) {
    const el = document.createElement('i'), a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, d = 90 + Math.random() * 170
    el.className = 'confetti'
    el.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + 40}px;background:${['#f53838', '#ffb648', '#1a8f57', '#ff9b9b'][i % 4]}`
    document.body.append(el)
    const x = Math.cos(a) * d, y = Math.sin(a) * d
    el.animate([{ transform: 'none' }, { transform: `translate(${x}px,${y}px) rotate(${x * 2}deg)`, offset: 0.4, easing: 'ease-in' }, { transform: `translate(${x * 1.4}px,${y + 330}px) rotate(${x * 5}deg)`, opacity: 0 }], { duration: 1300 + Math.random() * 500, easing: 'ease-out' }).onfinish = () => el.remove()
  }
}
let me = null
online.then(async (on) => { if (on) { me = (await api('me')).user; $$('.signed-in').forEach((e) => { e.hidden = !me }); $$('.signed-out').forEach((e) => { e.hidden = !!me }) } }).catch(() => {})
$('#plans').onclick = (e) => {
  const b = e.target.closest('[data-choose]')
  if (!b) return
  confetti(b.closest('.plan').querySelector('.plan-box'))
  setTimeout(() => openAccount(me ? 'plan' : 'up', b.dataset.choose), calm ? 0 : 550)
}

/* ---------- testimonials ---------- */
$('.testimonialSwiper .swiper-wrapper').innerHTML = testimonials.map((t) => `
  <div class="swiper-slide !h-auto"><div class="p-7 border-2 border-line bg-panel rounded-2xl h-full transition hover:border-primary-500">
    <div class="flex items-center justify-between gap-3 mb-6">
      <div class="flex items-center gap-4">
        ${t.image ? `<img src="assets/images/${t.image}.png" alt="" class="size-12 rounded-full">`
          : `<span class="grid place-items-center size-12 rounded-full bg-primary-500/15 text-head font-medium">${t.name.split(' ').map((w) => w[0]).join('')}</span>`}
        <div><h3 class="font-medium text-lg">${t.name}</h3><p class="text-sm">${t.location}</p></div>
      </div>
      <span class="flex items-center gap-1.5 text-head">${t.rating}<img src="assets/images/star.png" alt="stars" class="size-4"></span>
    </div>
    <p class="leading-relaxed">“${t.comment}”</p>
  </div></div>`).join('')
new Swiper('.testimonialSwiper', {
  modules: [Navigation, Pagination, Autoplay, A11y], slidesPerView: 1, spaceBetween: 28, rewind: true,
  autoplay: calm ? false : { delay: 4500, pauseOnMouseEnter: true, disableOnInteraction: true },
  pagination: { el: '.swiper-pagination', clickable: true },
  navigation: { nextEl: '.t-next', prevEl: '.t-prev' },
  breakpoints: { 768: { slidesPerView: 2 }, 1024: { slidesPerView: 3 } },
})

/* ---------- sign in, sign up and newsletter ---------- */
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-open]')
  if (b) { setMenu(false); me ? (location.href = 'dashboard.html') : openAccount(b.dataset.open) }
})
$('#subscribe-form').onsubmit = async (e) => {
  e.preventDefault()
  const f = e.target, note = $('#subscribe-note'), btn = f.querySelector('button')
  btn.disabled = true
  try {
    if (await online) { await api('subscribe', 'POST', { email: f.querySelector('input').value }); note.textContent = 'Thank you! You are on the list.' }
    else note.textContent = 'Thank you! This is a preview, so your email was not saved.'
    f.reset()
  } catch (x) { note.textContent = x.message }
  btn.disabled = false
}

/* ---------- hero: signals moving between points ---------- */
{
  const c = $('#net'), g = c.getContext('2d'), art = $('#hero-art')
  let w, h, pts = [], seen = false
  const size = () => { w = c.width = c.offsetWidth; h = c.height = c.offsetHeight; pts = Array.from({ length: 26 }, (_, i) => ({ x: ((i * 0.618) % 1) * w, y: ((i * 0.381 + 0.13) % 1) * h, a: i })); paint(0) }
  function paint(t) {
    g.clearRect(0, 0, w, h)
    const p = pts.map((q) => ({ x: q.x + Math.sin(t / 2600 + q.a) * 12, y: q.y + Math.cos(t / 3100 + q.a) * 12 }))
    p.forEach((a, i) => p.slice(i + 1).forEach((b, j) => {
      const d = Math.hypot(a.x - b.x, a.y - b.y)
      if (d > 135) return
      g.strokeStyle = `rgba(245,56,56,${0.28 * (1 - d / 135)})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke()
      if ((i + j) % 4 === 0) { const k = (t / 2200 + i * 0.37) % 1; g.fillStyle = '#f53838'; g.beginPath(); g.arc(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, 2.2, 0, 7); g.fill() }
    }))
    g.fillStyle = 'rgba(245,56,56,.45)'; p.forEach((a) => { g.beginPath(); g.arc(a.x, a.y, 2.6, 0, 7); g.fill() })
  }
  const loop = (t) => { if (!seen) return; paint(t); requestAnimationFrame(loop) }
  new ResizeObserver(size).observe(c)
  if (!calm) {
    new IntersectionObserver(([e]) => { const go = e.isIntersecting && !seen; seen = e.isIntersecting; if (go) requestAnimationFrame(loop) }).observe(c)
    $('#home').addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') art.style.transform = `translate(${(e.clientX / innerWidth - 0.5) * -16}px,${(e.clientY / innerHeight - 0.5) * -12}px)` })
    art.style.transition = 'transform .4s ease-out'
  }
}

/* ---------- tunnel: packets lock when protection is on ---------- */
{
  const box = $('#tunnel'), n = 9
  $('#packets').innerHTML = Array.from({ length: n }, () => '<g><rect x="-13" y="-10" width="26" height="20" rx="5"/><path d="M-5 -1h10v7H-5zM-3 -1v-2a3 3 0 0 1 6 0v2" fill="none" stroke="#fff" stroke-width="1.6"/></g>').join('')
  const packs = [...$('#packets').children]
  let seen = false
  function place(t) {
    const on = $('#protect').checked
    box.classList.toggle('open', !on)
    packs.forEach((p, i) => {
      const x = 110 + ((t / 7000 + i / n) % 1) * 780, locked = on && x < 500
      p.setAttribute('transform', `translate(${x} 90)`)
      p.children[0].setAttribute('fill', locked ? '#1a8f57' : on ? '#5b6b8c' : '#d32323'); p.children[1].style.display = locked ? '' : 'none'
    })
  }
  const loop = (t) => { if (!seen) return; place(t); requestAnimationFrame(loop) }
  place(300)
  $('#protect').addEventListener('change', () => calm && place(300))
  if (!calm) new IntersectionObserver(([e]) => { const go = e.isIntersecting && !seen; seen = e.isIntersecting; if (go) requestAnimationFrame(loop) }).observe(box)
}

/* ---------- speed test ---------- */
{
  const ticks = [0, 5, 10, 25, 50, 100, 250, 500], shown = { v: 0 }
  const place = (v) => { for (let i = 1; i < ticks.length; i++) if (v <= ticks[i]) return (i - 1 + (v - ticks[i - 1]) / (ticks[i] - ticks[i - 1])) / 7; return 1 }
  const nice = (v) => (v < 10 ? v.toFixed(1) : String(Math.round(v)))
  function draw(v) {
    shown.v = v
    $('#dial').setAttribute('stroke-dasharray', `${place(v) * 100} 200`); $('#dial').style.opacity = v ? 1 : 0
    $('#needle').setAttribute('transform', `rotate(${place(v) * 180 - 90} 200 200)`); $('#mbps').textContent = v ? nice(v) : '0'
  }
  let sweep = 0
  const glide = (to, ms = 500) => new Promise((ok) => {
    const id = ++sweep, from = shown.v, t0 = performance.now()
    if (calm) { draw(to); return ok() }
    const step = (t) => { if (id !== sweep) return ok(); const k = Math.min(1, Math.max(0, (t - t0) / ms)); draw(from + (to - from) * (1 - (1 - k) ** 3)); k < 1 ? requestAnimationFrame(step) : ok() }
    requestAnimationFrame(step)
  })
  // real measurement: download random bytes from this website's server
  async function measure() {
    let ping = Infinity, best = 0
    for (let i = 0; i < 6; i++) { const t = performance.now(); await fetch('assets/images/arrow-right.png', { cache: 'no-store' }); ping = Math.min(ping, performance.now() - t) }
    const begin = performance.now()
    for (let i = 0; i < 4 && performance.now() - begin < 8000; i++) {
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 10000)
      let size = 0, t0 = 0, first = 0
      try {
        const r = await fetch('api/speed', { cache: 'no-store', signal: stop.signal })
        if (!r.ok) throw new Error((await r.json()).error)
        const reader = r.body.getReader()
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          if (!t0) { t0 = performance.now(); first = value.length } // start the clock when data arrives
          size += value.length
          const s = (performance.now() - t0) / 1000
          if (s > 0.15) glide((size - first) * 8 / 1e6 / s, 250)
        }
      } catch (e) { if (e.name !== 'AbortError') throw e }
      clearTimeout(timer)
      const s = (performance.now() - t0) / 1000
      if (t0 && s > 0.005) best = Math.max(best, (size - first) * 8 / 1e6 / s)
    }
    if (!best) throw new Error('The test could not finish. Please try again.')
    return { mbps: best, ping: Math.round(ping), real: true }
  }
  let result
  // a guess, not a measurement: encryption costs about 7%, and distance costs more
  const withVpn = (r, s) => ({ mbps: r.mbps * (0.93 - Math.min(0.45, s.ping / 600)), ping: r.ping + s.ping })
  function report() {
    if (!result) return
    const s = servers[+$('#speed-city').value], v = withVpn(result, s)
    $('#speed-out').hidden = false
    $('#sp-off').textContent = `${nice(result.mbps)} Mbps, ${result.ping} ms`; $('#sp-on').textContent = `~${nice(v.mbps)} Mbps, ~${v.ping} ms`
    $('#sp-name').textContent = `With VPN in ${s.city} (estimate)`
    requestAnimationFrame(() => { $('#bar-off').style.width = '100%'; $('#bar-on').style.width = v.mbps / result.mbps * 100 + '%' })
    $('#speed-note').textContent = `${result.real ? 'Measured now between your device and this website.' : 'Sample numbers, because this is a preview. The live website measures your real connection.'} The VPN line is an estimate from distance and encryption.`
  }
  $('#speed-city').innerHTML = servers.map((s, i) => `<option value="${i}">${s.city}, ${s.country}</option>`).join('')
  $('#speed-city').onchange = report
  $('#speed-go').onclick = async (e) => {
    const b = e.currentTarget
    b.disabled = true; $('#speed-state').textContent = 'Measuring…'; await glide(0, 300)
    try {
      if (await online) result = await measure()
      else { for (const v of [38, 71, 96, 80]) await glide(v, 450); result = { mbps: 85, ping: 14, real: false } }
      await glide(result.mbps, 600)
      $('#speed-state').textContent = result.real ? 'Your speed right now' : 'Sample result'; b.textContent = 'Test again'; report()
    } catch (x) { glide(0); $('#speed-state').textContent = x.message }
    b.disabled = false
  }
  draw(0)
}

/* ---------- encryption demo: real AES-256-GCM ---------- */
let key, run = 0
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(' ')
async function encrypt(fresh) {
  const id = ++run, text = $('#msg').value, on = $('#protect').checked
  if (!on) {
    $('#wire').textContent = text || '(nothing yet)'; $('#opened').textContent = 'No VPN server is in use.'
    $('#wire-note').textContent = 'Readable by others'; $('#rekey').disabled = true
    return
  }
  $('#rekey').disabled = false
  try {
    if (!key || fresh) key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text))
    const opened = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, sealed))
    if (id !== run) return
    $('#wire').textContent = hex(sealed); $('#opened').textContent = opened || '(nothing yet)'
    $('#wire-note').textContent = 'Unreadable without the key'
  } catch { $('#wire').textContent = 'This browser needs a secure (https) page to run the demo.' }
}
$('#msg').oninput = () => encrypt()
$('#protect').onchange = () => encrypt()
$('#rekey').onclick = () => encrypt(true)
encrypt()
