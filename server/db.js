// Postgres. Online it uses DATABASE_URL; server/dev.js plugs in a local one.
let query, ready
export function useDatabase(q) { query = q; ready = undefined }

const schema = [
  `create table if not exists users (id uuid primary key default gen_random_uuid(), email text unique not null, name text not null,
     pass text not null, plan text not null default 'Free', data jsonb not null default '{}', created timestamptz not null default now())`,
  `create table if not exists sessions (token text primary key, user_id uuid not null references users(id) on delete cascade, expires timestamptz not null)`,
  `create table if not exists subscribers (email text primary key, created timestamptz not null default now())`,
  `create table if not exists attempts (key text not null, at timestamptz not null default now())`,
  `alter table users add column if not exists blocked boolean not null default false`,
  `create table if not exists logins (id bigserial primary key, user_id uuid not null references users(id) on delete cascade, kind text not null, device text not null, at timestamptz not null default now())`,
  `create index if not exists logins_at on logins (at desc)`,
  `create index if not exists logins_user on logins (user_id, at desc)`,
  `create table if not exists admin_sessions (token text primary key, pass text not null, expires timestamptz not null)`,
  `create index if not exists attempts_key on attempts (key, at)`,
]
async function open() {
  if (!query) {
    // Vercel can add a prefix to the name, e.g. VPN_DB_DATABASE_URL
    const env = process.env, find = (end) => env[Object.keys(env).find((k) => k.endsWith('_' + end) && /^postgres(ql)?:/.test(env[k]))]
    const url = env.DATABASE_URL || env.POSTGRES_URL || find('DATABASE_URL') || find('POSTGRES_URL')
    if (!url) throw Object.assign(new Error('No database is connected'), { status: 503 })
    const { default: pg } = await import('pg')
    const pool = new pg.Pool({ connectionString: url, max: 3 })
    pool.on('error', (e) => console.error('database', e.message))
    query = (text, values) => pool.query(text, values)
  }
  // two first visitors can create the same table at once; that is harmless
  for (const s of schema) await query(s).catch((e) => { if (!['23505', '42P07'].includes(e.code)) throw e })
}
export async function sql(text, values = []) {
  ready ??= open().catch((e) => { ready = undefined; throw e })
  await ready
  return (await query(text, values)).rows
}
