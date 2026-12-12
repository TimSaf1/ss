let client = null, cu = '', ck = ''

export const configured = (u, k) => /^https?:\/\/.+\..+/.test(u || '') && (k || '').length > 20

export async function getClient(u, k) {
  if (client && cu === u && ck === k) return client
  const { createClient } = await import('@supabase/supabase-js')
  client = createClient(u, k, { auth: { persistSession: false } })
  cu = u; ck = k
  return client
}

export async function ping(u, k) {
  const r = await fetch(`${u.replace(/\/$/, '')}/rest/v1/`, {
    headers: { apikey: k, Authorization: `Bearer ${k}` }
  })
  if (!r.ok) throw new Error(`HTTP ${r.status} — проверь URL и anon key`)
  return true
}

export async function pushPosts(u, k, table, posts) {
  const c = await getClient(u, k)
  const rows = posts.map(p => ({
    id: p.id, author: p.name, handle: p.handle, body: p.text,
    likes: p.likes, tags: p.tags, track: p.track, created_at: new Date(p.time).toISOString()
  }))
  const { data, error } = await c.from(table).upsert(rows).select()
  if (error) throw new Error(error.message)
  return data?.length ?? rows.length
}

export async function pullPosts(u, k, table) {
  const c = await getClient(u, k)
  const { data, error } = await c.from(table).select('*').limit(50)
  if (error) throw new Error(error.message)
  return (data || []).map(r => ({
    id: String(r.id), name: r.author || 'Гость', handle: r.handle || 'guest', color: '--c2',
    text: r.body || '', time: r.created_at ? Date.parse(r.created_at) : Date.now(),
    track: r.track || null, likes: r.likes || 0, liked: false, reposts: 0, reposted: false,
    tags: r.tags || [], comments: []
  }))
}

export const SQL = `create table if not exists public.posts (
  id text primary key,
  author text not null,
  handle text,
  body text not null,
  likes int default 0,
  tags text[] default '{}',
  track jsonb,
  created_at timestamptz default now()
);

alter table public.posts enable row level security;

create policy "read all" on public.posts
  for select using (true);

create policy "insert all" on public.posts
  for insert with check (true);

create policy "update all" on public.posts
  for update using (true) with check (true);`