// Talks to the server in /api. "online" is false when there is none (a file opened from disk, or no database yet).
export async function api(path, method = 'GET', body) {
  let r, d
  try {
    r = await fetch('api/' + path, method === 'GET' ? {} : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
    d = await r.json()
  } catch { throw new Error('Could not reach the server. Check your internet and try again.') }
  if (!r.ok) throw Object.assign(new Error(d?.error || 'Something went wrong.'), { status: r.status })
  return d
}
export const online = location.protocol.startsWith('http') ? api('health').then((d) => d?.ok === true).catch(() => false) : Promise.resolve(false)
