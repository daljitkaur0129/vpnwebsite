import { api, online } from './api.js'
import { plans } from './plans.js'

const $ = (s) => document.querySelector(s)
const head = (t) => `<div class="flex justify-between items-start gap-4 mb-2"><h2 id="account-title" class="text-2xl font-medium">${t}</h2><button type="button" data-close class="text-2xl leading-none text-head" aria-label="Close">×</button></div>`
const input = (name, label, type, auto, more = '') => `<label class="block text-head mb-4">${label}<input class="field mt-1.5" name="${name}" type="${type}" required autocomplete="${auto}" ${more}></label>`

$('#account').addEventListener('click', (e) => { if (e.target === e.currentTarget || e.target.closest('[data-close]')) e.currentTarget.close() })

// mode: 'up', 'in', or 'plan' (already signed in and choosing a plan)
export async function openAccount(mode, plan) {
  const body = $('#account-body')
  if (!(await online)) {
    try { localStorage.setItem('lasles-plan', plan || 'Premium') } catch {}
    body.innerHTML = `${head(plan ? `${plan} plan` : 'Preview')}<p class="mb-5">Accounts are not available in this preview. You can still use the full dashboard, and your choices stay in this browser.</p><a href="dashboard.html" class="btn w-full">Open the dashboard</a>`
  } else if (mode === 'plan') {
    body.innerHTML = `${head(`Switch to ${plan}?`)}<p class="mb-5">You get ${plans[plan].devices} devices and ${plans[plan].locations} locations. This is a demo, so nothing is charged. A smaller plan keeps only the devices it has room for.</p><p role="alert" class="mb-3 text-head"></p><button class="btn w-full">Switch to ${plan}</button>`
    body.querySelector('.btn').onclick = async (e) => { e.target.disabled = true; try { await api('plan', 'PUT', { plan }); location.href = 'dashboard.html#account' } catch (x) { body.querySelector('[role=alert]').textContent = x.message; e.target.disabled = false } }
  } else {
    const up = mode === 'up'
    body.innerHTML = `${head(up ? 'Create your account' : 'Welcome back')}
      <p class="mb-5">${up ? (plan ? `You are starting with the ${plan} plan. This is a demo, so nothing is charged.` : 'Start with the Free plan. You can change it later.') : 'Sign in to see your dashboard.'}</p>
      <form>${up ? input('name', 'Name', 'text', 'name', 'maxlength="60"') : ''}${input('email', 'Email', 'email', 'email')}
      ${input('password', up ? 'Password, at least 8 characters' : 'Password', 'password', up ? 'new-password' : 'current-password', up ? 'minlength="8" maxlength="200"' : '')}
      <p role="alert" class="text-head mb-3"></p><button class="btn w-full">${up ? 'Create account' : 'Sign in'}</button></form>
      ${up ? '<p class="text-sm mt-3">The site owner can see your name, email, plan and sign-in times. Your password is never visible to anyone.</p>' : ''}
      <p class="mt-4">${up ? 'Already have an account?' : 'New here?'} <button type="button" id="swap" class="text-head underline underline-offset-4">${up ? 'Sign in' : 'Create an account'}</button></p>`
    $('#swap').onclick = () => openAccount(up ? 'in' : 'up', plan)
    body.querySelector('form').onsubmit = async (e) => {
      e.preventDefault()
      const f = e.target, b = f.querySelector('button'), send = Object.fromEntries(new FormData(f))
      if (up) { send.plan = plan || 'Free'; try { send.data = JSON.parse(localStorage.getItem('lasles') || '{}') } catch {} }
      b.disabled = true; f.querySelector('[role=alert]').textContent = ''
      try { await api(up ? 'signup' : 'login', 'POST', send); location.href = 'dashboard.html' }
      catch (x) { f.querySelector('[role=alert]').textContent = x.message; b.disabled = false }
    }
  }
  if (!$('#account').open) $('#account').showModal()
}
