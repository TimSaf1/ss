import { get, set, uid, me, userById, userByName, trackById, areFriends, follows, canDM, isBlocked, ageFrom, monthKey, prevMonthKey, trackPattern, rng, seedOf, INSTRUMENTS, inst } from './core'
import { sendMail, checkCode } from './mail'

const wait = (ms = 190) => new Promise(r => setTimeout(r, ms))
const fail = m => { throw new Error(m) }

async function hash(pass, salt) {
  const data = new TextEncoder().encode(salt + '::' + pass)
  if (globalThis.crypto?.subtle) {
    const b = await crypto.subtle.digest('SHA-256', data)
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
  }
  let h = 2166136261
  for (const x of data) { h ^= x; h = Math.imul(h, 16777619) }
  return (h >>> 0).toString(16).padStart(8, '0') + data.length.toString(16)
}

export const validUsername = v => /^[a-z0-9]{3,20}$/.test(v)
export const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)

/* ---------------- auth ---------------- */
export async function register({ email, username, name, birth, password }) {
  await wait()
  email = email.trim().toLowerCase(); username = username.trim().toLowerCase()
  if (!validEmail(email)) fail('Некорректный e-mail')
  if (!validUsername(username)) fail('Логин: только a–z и 0–9, от 3 до 20 символов')
  if (!name.trim() || name.trim().length < 2) fail('Никнейм от 2 символов, любой язык')
  if (!birth) fail('Укажите дату рождения')
  const age = ageFrom(birth)
  if (age < 5) fail('Регистрация доступна с 5 лет')
  if (age > 110) fail('Проверьте дату рождения')
  if (password.length < 6) fail('Пароль от 6 символов')
  if (get().users.some(u => u.email === email)) fail('Эта почта уже занята')
  if (userByName(username)) fail('Логин уже занят')
  const salt = uid('s')
  const pass = await hash(password, salt)
  const u = {
    id: uid('u'), username, name: name.trim(), email, salt, pass, verified: false, local: false,
    birth, created: Date.now(), hue: ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8'][Math.floor(Math.random() * 8)],
    workspace: age >= 14 ? 'simple' : 'simple', bio: '', birthChanged: 0,
    privacy: { profile: 'all', dm: age >= 14 ? 'all' : 'none', stories: 'followers' }
  }
  set(s => ({ ...s, users: [...s.users, u] }))
  sendMail(email, 'verify')
  return { email, age }
}

export async function verifyEmail(email, code) {
  await wait(120)
  const err = checkCode(email, 'verify', code)
  if (err) fail(err)
  const u = get().users.find(x => x.email === email)
  if (!u) fail('Пользователь не найден')
  set(s => ({ ...s, users: s.users.map(x => x.id === u.id ? { ...x, verified: true } : x), session: u.id }))
  return u
}

export async function login(email, password) {
  await wait()
  email = email.trim().toLowerCase()
  const u = get().users.find(x => x.email === email)
  if (!u || u.local) fail('Почта не найдена. Используйте локальный вход по логину.')
  if (u.pass !== await hash(password, u.salt)) fail('Неверный пароль')
  if (!u.verified) { sendMail(email, 'verify'); return { needVerify: true, email } }
  set(s => ({ ...s, session: u.id }))
  return u
}

export async function requestReset(email) {
  await wait()
  email = email.trim().toLowerCase()
  const u = get().users.find(x => x.email === email && !x.local)
  if (!u) fail('Аккаунт с такой почтой не найден')
  sendMail(email, 'reset')
  return true
}

export async function resetPassword(email, code, password) {
  await wait(150)
  if (password.length < 6) fail('Пароль от 6 символов')
  const err = checkCode(email, 'reset', code)
  if (err) fail(err)
  const u = get().users.find(x => x.email === email)
  const salt = uid('s')
  const pass = await hash(password, salt)
  set(s => ({ ...s, users: s.users.map(x => x.id === u.id ? { ...x, salt, pass, verified: true } : x), session: u.id }))
  return u
}

export async function localLogin(username) {
  await wait(120)
  username = username.trim().toLowerCase()
  if (!validUsername(username)) fail('Логин: только a–z и 0–9, от 3 до 20 символов')
  let u = userByName(username)
  if (!u) {
    u = {
      id: uid('u'), username, name: username, email: `${username}@local`, salt: null, pass: null,
      verified: true, local: true, birth: new Date(new Date().getFullYear() - 20, 4, 12).toISOString().slice(0, 10),
      created: Date.now(), hue: '--c2', workspace: 'simple', bio: 'Локальный тестовый профиль', birthChanged: 0,
      privacy: { profile: 'all', dm: 'all', stories: 'all' }
    }
    set(s => ({ ...s, users: [...s.users, u] }))
  }
  set(s => ({ ...s, session: u.id }))
  return u
}

export function logout() { set(s => ({ ...s, session: null })) }

export async function changePassword(oldPass, newPass) {
  await wait()
  const u = me(); if (!u) fail('Нет сессии')
  if (u.local) fail('У локального профиля нет пароля. Привяжите почту в настройках.')
  if (u.pass !== await hash(oldPass, u.salt)) fail('Текущий пароль неверен')
  if (newPass.length < 6) fail('Новый пароль от 6 символов')
  const salt = uid('s'), pass = await hash(newPass, salt)
  set(s => ({ ...s, users: s.users.map(x => x.id === u.id ? { ...x, salt, pass } : x) }))
  return true
}

export function requestBirthChange(birth) {
  const u = me(); if (!u) fail('Нет сессии')
  const age = ageFrom(birth)
  if (age < 5 || age > 110) fail('Возраст должен быть от 5 до 110 лет')
  const cooldown = 30 * 864e5
  if (u.birthChanged && Date.now() - u.birthChanged < cooldown) {
    const left = Math.ceil((cooldown - (Date.now() - u.birthChanged)) / 864e5)
    fail(`Дату рождения можно менять раз в 30 дней. Осталось ${left} дн.`)
  }
  const crossing = (ageFrom(u.birth) < 14) !== (age < 14)
  if (crossing && !u.local) { sendMail(u.email, 'age', { birth }); return { needCode: true, birth } }
  applyBirth(birth)
  return { needCode: false }
}
export function confirmBirthChange(code, birth) {
  const u = me()
  const err = checkCode(u.email, 'age', code)
  if (err) fail(err)
  applyBirth(birth)
}
function applyBirth(birth) {
  const u = me(), age = ageFrom(birth)
  set(s => ({
    ...s, users: s.users.map(x => x.id === u.id ? {
      ...x, birth, birthChanged: Date.now(),
      privacy: age < 14 ? { ...x.privacy, dm: 'none', stories: 'friends' } : x.privacy
    } : x)
  }))
}

export function updateProfile(patch) {
  const u = me()
  if (patch.username) {
    const v = patch.username.trim().toLowerCase()
    if (!validUsername(v)) fail('Логин: только a–z и 0–9, от 3 до 20 символов')
    const other = userByName(v)
    if (other && other.id !== u.id) fail('Логин занят')
    patch.username = v
  }
  if (patch.name !== undefined && patch.name.trim().length < 2) fail('Никнейм от 2 символов')
  set(s => ({ ...s, users: s.users.map(x => x.id === u.id ? { ...x, ...patch } : x) }))
}
export function setPrivacy(k, v) {
  const u = me()
  if (ageFrom(u.birth) < 14 && k === 'dm' && v !== 'none') fail('До 14 лет личные сообщения закрыты')
  set(s => ({ ...s, users: s.users.map(x => x.id === u.id ? { ...x, privacy: { ...x.privacy, [k]: v } } : x) }))
}
export function setWorkspace(w) { const u = me(); set(s => ({ ...s, users: s.users.map(x => x.id === u.id ? { ...x, workspace: w } : x) })) }
export function setUI(patch) { set(s => ({ ...s, ui: { ...s.ui, ...patch } })) }

/* ---------------- social ---------------- */
export function createPost(text, trackId) {
  const u = me(); if (!u) fail('Нет сессии')
  if (!text.trim()) fail('Пустой пост не публикуется')
  const p = { id: uid('p'), authorId: u.id, text: text.trim(), at: Date.now(), trackId: trackId || null, repostOf: null, likes: [], comments: [] }
  set(s => ({ ...s, posts: [p, ...s.posts] }))
  return p
}
export function deletePost(id) {
  const prev = get().posts.find(p => p.id === id)
  set(s => ({ ...s, posts: s.posts.filter(p => p.id !== id) }))
  return () => set(s => ({ ...s, posts: [prev, ...s.posts].sort((a, b) => b.at - a.at) }))
}
export function toggleLike(id) {
  const u = me()
  set(s => ({ ...s, posts: s.posts.map(p => p.id === id ? { ...p, likes: p.likes.includes(u.id) ? p.likes.filter(x => x !== u.id) : [...p.likes, u.id] } : p) }))
}
export function addComment(id, text) {
  const u = me(); if (!text.trim()) return
  set(s => ({ ...s, posts: s.posts.map(p => p.id === id ? { ...p, comments: [...p.comments, { id: uid('c'), authorId: u.id, at: Date.now(), text: text.trim() }] } : p) }))
}
export function deleteComment(pid, cid) {
  set(s => ({ ...s, posts: s.posts.map(p => p.id === pid ? { ...p, comments: p.comments.filter(c => c.id !== cid) } : p) }))
}
export function repost(pid) {
  const u = me(), src = get().posts.find(p => p.id === pid)
  const p = { id: uid('p'), authorId: u.id, text: src.text, at: Date.now(), trackId: src.trackId, repostOf: src.authorId, likes: [], comments: [] }
  set(s => ({ ...s, posts: [p, ...s.posts] }))
  return p
}
export function ensureDM(otherId) {
  const u = me()
  let c = get().chats.find(c => c.kind === 'dm' && c.members.length === 2 && c.members.includes(u.id) && c.members.includes(otherId))
  if (!c) { c = { id: uid('ch'), kind: 'dm', title: '', members: [u.id, otherId], msgs: [] }; set(s => ({ ...s, chats: [...s.chats, c] })) }
  return c
}
export function createGroup(title, members) {
  const u = me()
  if (!title.trim()) fail('Название чата обязательно')
  const c = { id: uid('ch'), kind: 'group', title: title.trim(), members: [...new Set([u.id, ...members])], msgs: [] }
  set(s => ({ ...s, chats: [...s.chats, c] }))
  return c
}
export function sendMsg(chatId, text, attach) {
  const u = me()
  const c = get().chats.find(x => x.id === chatId)
  if (!c) fail('Чат не найден')
  if (c.kind === 'dm') { const other = c.members.find(m => m !== u.id); if (!canDM(u, userById(other))) fail('Пользователь ограничил личные сообщения') }
  if (!text.trim() && !attach) return
  set(s => ({ ...s, chats: s.chats.map(x => x.id === chatId ? { ...x, msgs: [...x.msgs, { id: uid('m'), authorId: u.id, at: Date.now(), text: text.trim(), attach: attach || null }] } : x) }))
}
export function shareToChat(chatId, pid) {
  const p = get().posts.find(x => x.id === pid)
  sendMsg(chatId, 'Поделился записью', { type: 'post', id: pid, text: p.text.slice(0, 90), trackId: p.trackId })
}
export function follow(id) { const u = me(); set(s => ({ ...s, follows: follows(u.id, id) ? s.follows.filter(f => !(f.from === u.id && f.to === id)) : [...s.follows, { from: u.id, to: id }] })) }
export function friendRequest(id) {
  const u = me()
  if (u.id === id) fail('Нельзя добавить себя')
  const ex = get().friends.find(f => (f.a === u.id && f.b === id) || (f.a === id && f.b === u.id))
  if (ex) { if (ex.state === 'pending') fail('Заявка уже отправлена'); return }
  set(s => ({ ...s, friends: [...s.friends, { id: uid('f'), a: u.id, b: id, state: 'pending', by: u.id }] }))
}
export function friendRespond(fid, accept) {
  set(s => ({ ...s, friends: accept ? s.friends.map(f => f.id === fid ? { ...f, state: 'accepted' } : f) : s.friends.filter(f => f.id !== fid) }))
}
export function friendRemove(id) { const u = me(); set(s => ({ ...s, friends: s.friends.filter(f => !((f.a === u.id && f.b === id) || (f.a === id && f.b === u.id))) })) }
export function block(id) {
  const u = me()
  set(s => ({
    ...s, blocks: [...s.blocks, { from: u.id, to: id }],
    follows: s.follows.filter(f => !(f.from === u.id && f.to === id) && !(f.from === id && f.to === u.id)),
    friends: s.friends.filter(f => !((f.a === u.id && f.b === id) || (f.a === id && f.b === u.id)))
  }))
}
export function unblock(id) { const u = me(); set(s => ({ ...s, blocks: s.blocks.filter(b => !(b.from === u.id && b.to === id)) })) }
export function report(targetType, targetId, reason) {
  const u = me()
  if (!reason.trim()) fail('Опишите причину')
  set(s => ({ ...s, reports: [...s.reports, { id: uid('rp'), by: u.id, targetType, targetId, reason: reason.trim(), at: Date.now(), status: 'на рассмотрении' }] }))
}

/* ---------------- stories ---------------- */
export function createStory(data) {
  const u = me()
  const s0 = { id: uid('st'), authorId: u.id, at: Date.now(), expires: Date.now() + 864e5, reactions: [], views: [], audience: u.privacy.stories, ...data }
  set(s => ({ ...s, stories: [s0, ...s.stories] }))
  return s0
}
export function viewStory(id) { const u = me(); set(s => ({ ...s, stories: s.stories.map(x => x.id === id && !x.views.includes(u.id) ? { ...x, views: [...x.views, u.id] } : x) })) }
export function reactStory(id, emoji) {
  const u = me()
  set(s => ({ ...s, stories: s.stories.map(x => x.id === id ? { ...x, reactions: [...x.reactions.filter(r => r.userId !== u.id), { userId: u.id, emoji }] } : x) }))
}
export function votePoll(id, idx) {
  const u = me()
  set(s => ({
    ...s, stories: s.stories.map(x => x.id === id ? {
      ...x, poll: { ...x.poll, a: x.poll.a.map((a, i) => ({ ...a, votes: i === idx ? [...new Set([...a.votes, u.id])] : a.votes.filter(v => v !== u.id) })) }
    } : x)
  }))
}
export function deleteStory(id) { set(s => ({ ...s, stories: s.stories.filter(x => x.id !== id) })) }

/* ---------------- projects & tracks ---------------- */
export function newProject(name = 'Новый проект') {
  const u = me()
  const p = {
    id: uid('pr'), ownerId: u.id, name, bpm: 110, bars: 4, genre: 'Lo-fi Hip-Hop', root: 0, scale: 'minor',
    snap: true, region: null, loop: false, clips: [], automation: [], updatedAt: Date.now(),
    tracks: [
      { id: uid('k'), name: 'Драм-машина', inst: 'kit', gain: 0.9, pan: 0, send: 0.1, mute: false, solo: false, params: { ...INSTRUMENTS[6].def } },
      { id: uid('k'), name: 'Бас', inst: 'bass', gain: 0.8, pan: 0, send: 0.08, mute: false, solo: false, params: { ...INSTRUMENTS[2].def } }
    ],
    notes: []
  }
  set(s => ({ ...s, projects: [p, ...s.projects] }))
  return p
}
export function saveProject(id, patch) {
  set(s => ({ ...s, projects: s.projects.map(p => p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p) }))
}
export function deleteProject(id) {
  const prev = get().projects.find(p => p.id === id)
  set(s => ({ ...s, projects: s.projects.filter(p => p.id !== id) }))
  return () => set(s => ({ ...s, projects: [prev, ...s.projects] }))
}
export function publishTrack(projectId, { name, genre, makePost }) {
  const u = me(), p = get().projects.find(x => x.id === projectId)
  if (!name.trim()) fail('Название трека обязательно')
  const energy = Math.min(1, (p.notes.reduce((a, n) => a + n.vel, 0) / Math.max(1, p.notes.length)) * (p.bpm / 150))
  const tr = {
    id: uid('t'), ownerId: u.id, projectId, name: name.trim(), genre, bpm: p.bpm, bars: p.bars,
    seed: seedOf(projectId + name), scale: p.scale, root: p.root, energy,
    likes: [], createdAt: Date.now(), plays: { [monthKey()]: 0 }, region: p.region
  }
  set(s => ({ ...s, tracks: [tr, ...s.tracks] }))
  if (makePost) createPost(`Новый трек «${tr.name}» — ${genre}, ${p.bpm} BPM. Забирайте луп.`, tr.id)
  return tr
}
export function countPlay(trackId) {
  const k = monthKey()
  set(s => ({ ...s, tracks: s.tracks.map(t => t.id === trackId ? { ...t, plays: { ...t.plays, [k]: (t.plays[k] || 0) + 1 } } : t) }))
}
export function likeTrack(id) {
  const u = me()
  set(s => ({ ...s, tracks: s.tracks.map(t => t.id === id ? { ...t, likes: t.likes.includes(u.id) ? t.likes.filter(x => x !== u.id) : [...t.likes, u.id] } : t) }))
}

/* ---------------- live rooms ---------------- */
export function createRoom(name, playlist, logic) {
  const u = me()
  if (!name.trim()) fail('Название комнаты обязательно')
  if (!playlist.length) fail('Добавьте хотя бы один трек в плейлист')
  const r = { id: uid('rm'), ownerId: u.id, name: name.trim(), live: true, playlist, logic, index: 0, listeners: [u.id], msgs: [] }
  set(s => ({ ...s, rooms: [r, ...s.rooms] }))
  return r
}
export function updateRoom(id, patch) { set(s => ({ ...s, rooms: s.rooms.map(r => r.id === id ? { ...r, ...patch } : r) })) }
export function joinRoom(id) {
  const u = me()
  set(s => ({ ...s, rooms: s.rooms.map(r => r.id === id ? { ...r, listeners: r.listeners.includes(u.id) ? r.listeners : [...r.listeners, u.id] } : r) }))
}
export function leaveRoom(id) { const u = me(); set(s => ({ ...s, rooms: s.rooms.map(r => r.id === id ? { ...r, listeners: r.listeners.filter(x => x !== u.id) } : r) })) }
export function roomMsg(id, text) {
  const u = me(); if (!text.trim()) return
  set(s => ({ ...s, rooms: s.rooms.map(r => r.id === id ? { ...r, msgs: [...r.msgs, { id: uid('rm_m'), authorId: u.id, at: Date.now(), text: text.trim() }] } : r) }))
}
export function nextRoomTrack(id) {
  const r = get().rooms.find(x => x.id === id); if (!r || !r.playlist.length) return null
  let i = r.index
  if (r.logic === 'shuffle') i = Math.floor(Math.random() * r.playlist.length)
  else if (r.logic === 'one') i = r.index
  else i = (r.index + 1) % r.playlist.length
  updateRoom(id, { index: i })
  return trackById(r.playlist[i])
}

/* ---------------- levels ---------------- */
export function saveLevel(data) {
  const u = me()
  if (!data.name.trim()) fail('Название уровня обязательно')
  if (!data.trackId) fail('Выберите трек')
  if (!data.obstacles.length) fail('Добавьте препятствия')
  const lv = { id: data.id || uid('lv'), ownerId: u.id, at: Date.now(), best: {}, ...data }
  set(s => ({ ...s, levels: [lv, ...s.levels.filter(l => l.id !== lv.id)] }))
  return lv
}
export function levelBest(id, score) {
  const u = me()
  set(s => ({ ...s, levels: s.levels.map(l => l.id === id ? { ...l, best: { ...l.best, [u.id]: Math.max(score, l.best[u.id] || 0) } } : l) }))
}
export function generateObstacles(trackId, difficulty) {
  const tr = trackById(trackId); if (!tr) return []
  const pat = trackPattern(tr)
  const dens = { easy: 0.35, norm: 0.6, hard: 0.85 }[difficulty]
  const r = rng(tr.seed + 5)
  const out = []
  for (let i = 4; i < tr.bars * 16; i += 2) {
    if (pat.kick[i] && r() < dens) out.push({ beat: i / 4, lane: Math.floor(r() * 3), type: r() < 0.25 ? 'saw' : 'block' })
    else if (pat.snare[i] && r() < dens * 0.5) out.push({ beat: i / 4, lane: 2, type: 'saw' })
  }
  return out
}

/* ---------------- charts ---------------- */
export function refreshCharts() {
  const s = get(), cm = monthKey(), pm = prevMonthKey()
  const total = t => (t.plays[cm] || 0)
  const ranked = [...s.tracks].sort((a, b) => total(b) - total(a))
  const rank = {}; ranked.forEach((t, i) => rank[t.id] = i + 1)
  let prevRank = s.charts.prevRank
  if (s.charts.month !== cm) {
    const prevRanked = [...s.tracks].sort((a, b) => (b.plays[pm] || 0) - (a.plays[pm] || 0))
    prevRank = {}; prevRanked.forEach((t, i) => prevRank[t.id] = i + 1)
  } else if (!Object.keys(prevRank).length) {
    const prevRanked = [...s.tracks].sort((a, b) => (b.plays[pm] || 0) - (a.plays[pm] || 0))
    prevRank = {}; prevRanked.forEach((t, i) => prevRank[t.id] = i + 1)
  }
  set(x => ({ ...x, charts: { month: cm, rank, prevRank } }))
}
export function authorRanking() {
  const s = get(), cm = monthKey(), pm = prevMonthKey()
  const agg = {}
  s.tracks.forEach(t => {
    agg[t.ownerId] = agg[t.ownerId] || { id: t.ownerId, cur: 0, prev: 0, tracks: 0 }
    agg[t.ownerId].cur += t.plays[cm] || 0
    agg[t.ownerId].prev += t.plays[pm] || 0
    agg[t.ownerId].tracks++
  })
  const list = Object.values(agg).sort((a, b) => b.cur - a.cur)
  const prevList = [...list].sort((a, b) => b.prev - a.prev)
  return list.map((a, i) => ({ ...a, pos: i + 1, delta: prevList.findIndex(x => x.id === a.id) + 1 - (i + 1) }))
}