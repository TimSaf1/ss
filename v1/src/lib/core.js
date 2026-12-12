import { useSyncExternalStore } from 'react'

export const uid = p => p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3)
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
export const cx = (...a) => a.filter(Boolean).join(' ')
export const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + 'M' : n >= 1000 ? (n / 1000).toFixed(n >= 1e4 ? 0 : 1).replace('.', ',') + 'K' : String(n)
export const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
export const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
export const prevMonthKey = (d = new Date()) => monthKey(new Date(d.getFullYear(), d.getMonth() - 1, 1))
export const monthLabel = k => { const [y, m] = k.split('-'); return `${MONTHS[+m - 1]} ${y}` }
export const ago = t => { const m = Math.floor((Date.now() - t) / 6e4); if (m < 1) return 'только что'; if (m < 60) return m + ' мин'; if (m < 1440) return Math.floor(m / 60) + ' ч'; if (m < 43200) return Math.floor(m / 1440) + ' дн'; return new Date(t).toLocaleDateString('ru-RU') }
export const ageFrom = birth => { if (!birth) return 0; const b = new Date(birth), n = new Date(); let a = n.getFullYear() - b.getFullYear(); const m = n.getMonth() - b.getMonth(); if (m < 0 || (m === 0 && n.getDate() < b.getDate())) a--; return Math.max(0, a) }
export const dur = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const noteName = m => ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1)
export const hz = m => 440 * Math.pow(2, (m - 69) / 12)
export function rng(seed) { let x = (Math.abs(seed | 0) * 9301 + 49297) % 233280; return () => ((x = (x * 9301 + 49297) % 233280) / 233280) }
export const seedOf = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) }

export const GENRES = ['Lo-fi Hip-Hop', 'Boom Bap', 'Trap', 'Drill', 'Phonk', 'Cloud Rap', 'R&B', 'Neo-Soul', 'Pop', 'Synthpop', 'Electropop', 'Hyperpop', 'House', 'Deep House', 'Tech House', 'Progressive House', 'Future House', 'Bass House', 'Techno', 'Melodic Techno', 'Minimal Techno', 'Trance', 'Psytrance', 'Drum & Bass', 'Liquid DnB', 'Neurofunk', 'Jungle', 'Breakbeat', 'UK Garage', '2-Step', 'Dubstep', 'Brostep', 'Riddim', 'Future Bass', 'Hardstyle', 'Hardcore', 'Gabber', 'Ambient', 'Dark Ambient', 'Drone', 'Downtempo', 'Trip-Hop', 'Chillwave', 'Vaporwave', 'Synthwave', 'Retrowave', 'IDM', 'Glitch', 'Experimental', 'Industrial', 'EBM', 'Post-Rock', 'Math Rock', 'Shoegaze', 'Metalcore', 'Djent', 'Punk', 'Folktronica', 'Ethno-Electronica', 'Afrobeat', 'Amapiano', 'Reggaeton', 'Dancehall', 'Latin Pop', 'Jazz-Fusion', 'Nu-Jazz', 'Funk', 'Disco', 'Classical Crossover', 'Cinematic', 'Video Game Music', 'Chiptune', 'Phonk House', 'Jersey Club', 'Baltimore Club', 'Footwork', 'Witch House', 'Slushwave']

export const INSTRUMENTS = [
  { id: 'poly', name: 'Поли-синт', kind: 'synth', hue: '--c2', def: { wave: 'sawtooth', cutoff: 3200, res: 4, atk: 0.01, dec: 0.4, det: 8, drive: 0.2 } },
  { id: 'pluck', name: 'Плак', kind: 'synth', hue: '--c3', def: { wave: 'triangle', cutoff: 5200, res: 7, atk: 0.003, dec: 0.18, det: 3, drive: 0.1 } },
  { id: 'bass', name: 'Бас-синт', kind: 'synth', hue: '--c7', def: { wave: 'square', cutoff: 900, res: 9, atk: 0.005, dec: 0.3, det: 2, drive: 0.45 } },
  { id: 'pad', name: 'Пэд', kind: 'synth', hue: '--c5', def: { wave: 'sawtooth', cutoff: 2100, res: 2, atk: 0.35, dec: 1.4, det: 14, drive: 0.05 } },
  { id: 'lead', name: 'Лид', kind: 'synth', hue: '--c8', def: { wave: 'square', cutoff: 4400, res: 6, atk: 0.008, dec: 0.34, det: 11, drive: 0.35 } },
  { id: 'keys', name: 'Электро-пиано', kind: 'synth', hue: '--c6', def: { wave: 'sine', cutoff: 6000, res: 1, atk: 0.004, dec: 0.7, det: 1, drive: 0.08 } },
  { id: 'kit', name: 'Драм-машина', kind: 'drum', hue: '--c1', def: { wave: 'sine', cutoff: 9000, res: 1, atk: 0.001, dec: 0.3, det: 0, drive: 0.3 } },
  { id: 'perc', name: 'Перкуссия', kind: 'drum', hue: '--c4', def: { wave: 'sine', cutoff: 7000, res: 2, atk: 0.001, dec: 0.16, det: 0, drive: 0.15 } }
]
export const DRUMS = ['Бочка', 'Малый', 'Хэт', 'Хлопок', 'Том', 'Рим', 'Кик-саб', 'Шейкер']
export const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], penta: [0, 3, 5, 7, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phryg: [0, 1, 3, 5, 7, 8, 10] }
export const inst = id => INSTRUMENTS.find(i => i.id === id) || INSTRUMENTS[0]

/* ---------------- store ---------------- */
const KEY = 'rezonans.db.v3'
const subs = new Set()
let state = null
let timer = 0

function persist() { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch (e) { console.warn('persist', e) } }, 180) }
export function get() { return state }
export function set(fn) { state = fn(state); subs.forEach(f => f()); persist() }
export function init(seedFn) {
  try { const raw = localStorage.getItem(KEY); state = raw ? JSON.parse(raw) : seedFn() } catch { state = seedFn() }
  if (!state || state.v !== 3) state = seedFn()
  persist()
}
export function useDB(sel = s => s) { return useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => sel(state), () => sel(state)) }
export function wipe() { state = null; localStorage.removeItem(KEY); location.reload() }

/* ---------------- selectors ---------------- */
export const me = () => state.users.find(u => u.id === state.session) || null
export const userById = id => state.users.find(u => u.id === id) || null
export const userByName = n => state.users.find(u => u.username === String(n).toLowerCase()) || null
export const trackById = id => state.tracks.find(t => t.id === id) || null
export const projectById = id => state.projects.find(p => p.id === id) || null
export const uname = id => userById(id)?.username || 'unknown'
export const dname = id => userById(id)?.name || 'Удалённый автор'

export function caps(u = me()) {
  if (!u) return { social: false, full: false, adult: false, age: 0 }
  const age = ageFrom(u.birth)
  const adult = age >= 14
  return { age, adult, social: adult, full: adult && u.workspace === 'full' }
}
export function isBlocked(a, b) { return state.blocks.some(x => (x.from === a && x.to === b) || (x.from === b && x.to === a)) }
export function follows(a, b) { return state.follows.some(f => f.from === a && f.to === b) }
export function friendship(a, b) { return state.friends.find(f => (f.a === a && f.b === b) || (f.a === b && f.b === a)) || null }
export function areFriends(a, b) { const f = friendship(a, b); return !!f && f.state === 'accepted' }
export function canSeeProfile(viewer, owner) {
  if (!viewer) return owner.privacy.profile === 'all'
  if (viewer.id === owner.id) return true
  if (isBlocked(viewer.id, owner.id)) return false
  if (owner.privacy.profile === 'all') return true
  if (owner.privacy.profile === 'followers') return follows(viewer.id, owner.id) || areFriends(viewer.id, owner.id)
  return areFriends(viewer.id, owner.id)
}
export function canSeeStory(viewer, story) {
  if (!viewer) return false
  if (viewer.id === story.authorId) return true
  if (isBlocked(viewer.id, story.authorId)) return false
  if (story.audience === 'all') return true
  if (story.audience === 'followers') return follows(viewer.id, story.authorId) || areFriends(viewer.id, story.authorId)
  return areFriends(viewer.id, story.authorId)
}
export function canDM(from, to) {
  if (!from || from.id === to.id || isBlocked(from.id, to.id)) return false
  if (to.privacy.dm === 'none') return false
  if (to.privacy.dm === 'friends') return areFriends(from.id, to.id)
  return true
}

/* ---------------- pattern generation from track seed ---------------- */
export function trackPattern(tr) {
  const r = rng(tr.seed)
  const g = { kick: [], snare: [], hat: [], clap: [], bass: [], lead: [] }
  const n = tr.bars * 16
  const dense = tr.energy ?? 0.5
  for (let i = 0; i < n; i++) {
    g.kick[i] = i % 8 === 0 || (i % 16 === 10 && r() < dense * 0.7)
    g.snare[i] = i % 8 === 4
    g.hat[i] = i % 2 === 0 ? r() < 0.85 : r() < dense * 0.5
    g.clap[i] = i % 16 === 12 || (i % 16 === 6 && r() < 0.3)
    g.bass[i] = i % 4 === 0 || (i % 8 === 3 && r() < dense * 0.6)
    g.lead[i] = r() < 0.2 + dense * 0.3
  }
  const sc = SCALES[tr.scale] || SCALES.minor
  g.pitch = Array.from({ length: n }, () => 60 + (tr.root || 0) + sc[Math.floor(r() * sc.length)])
  return g
}

export function suggestGenres(bpm, energy, instruments) {
  const drums = instruments.some(i => inst(i).kind === 'drum')
  const synths = instruments.filter(i => inst(i).kind === 'synth').length
  const table = [
    ['Lo-fi Hip-Hop', 70, 95, 0.1, 0.45], ['Boom Bap', 85, 100, 0.2, 0.5], ['Trap', 130, 155, 0.5, 0.9],
    ['Drill', 138, 148, 0.6, 0.95], ['Phonk', 130, 160, 0.65, 1], ['House', 118, 128, 0.35, 0.7],
    ['Deep House', 118, 124, 0.2, 0.5], ['Tech House', 124, 130, 0.45, 0.8], ['Techno', 128, 145, 0.6, 1],
    ['Melodic Techno', 120, 128, 0.35, 0.7], ['Trance', 132, 142, 0.5, 0.85], ['Drum & Bass', 168, 180, 0.6, 1],
    ['Liquid DnB', 170, 178, 0.3, 0.65], ['Dubstep', 138, 145, 0.7, 1], ['Future Bass', 140, 160, 0.45, 0.85],
    ['Ambient', 60, 90, 0, 0.2], ['Downtempo', 80, 105, 0.1, 0.4], ['Trip-Hop', 80, 100, 0.2, 0.5],
    ['Synthwave', 100, 120, 0.3, 0.65], ['Chiptune', 120, 165, 0.4, 0.8], ['Hardstyle', 148, 155, 0.8, 1],
    ['UK Garage', 130, 138, 0.4, 0.75], ['Amapiano', 110, 118, 0.3, 0.6], ['Jersey Club', 130, 145, 0.55, 0.9],
    ['Cinematic', 60, 110, 0.1, 0.5], ['Video Game Music', 110, 160, 0.35, 0.8]
  ]
  return table.map(([g, lo, hi, eLo, eHi]) => {
    const bpmFit = bpm >= lo && bpm <= hi ? 1 : Math.max(0, 1 - Math.min(Math.abs(bpm - lo), Math.abs(bpm - hi)) / 40)
    const eFit = 1 - Math.abs(energy - (eLo + eHi) / 2)
    const instFit = drums ? 1 : 0.65
    return { g, score: bpmFit * 0.55 + eFit * 0.3 + instFit * 0.15 + Math.min(synths, 3) * 0.02 }
  }).sort((a, b) => b.score - a.score).slice(0, 4).map(x => x.g)
}