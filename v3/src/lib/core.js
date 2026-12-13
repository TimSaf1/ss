import { useSyncExternalStore } from 'react'

export const uid = p => p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3)
export const cl = (v, a, b) => Math.max(a, Math.min(b, v))
export const cx = (...a) => a.filter(Boolean).join(' ')
export const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace('.', ',') + 'K' : String(n)
export const MO = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь']
export const mk = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
export const pmk = (d = new Date()) => mk(new Date(d.getFullYear(), d.getMonth() - 1, 1))
export const ml = k => { const p = k.split('-'); return MO[+p[1] - 1] + ' ' + p[0] }
export const ago = t => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'только что' : m < 60 ? m + ' мин' : m < 1440 ? Math.floor(m / 60) + ' ч' : m < 43200 ? Math.floor(m / 1440) + ' дн' : new Date(t).toLocaleDateString('ru-RU') }
export const ageOf = b => { if (!b) return 0; const d = new Date(b), n = new Date(); let a = n.getFullYear() - d.getFullYear(); const m = n.getMonth() - d.getMonth(); if (m < 0 || (m === 0 && n.getDate() < d.getDate())) a--; return Math.max(0, a) }
export const clock = s => Math.floor(Math.max(0, s) / 60) + ':' + String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')
export const nn = m => ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1)
export const hz = m => 440 * Math.pow(2, (m - 69) / 12)
export const blk = m => [1,3,6,8,10].includes(((m % 12) + 12) % 12)
export function rng(s) { let x = (Math.abs(s | 0) * 9301 + 49297) % 233280; return () => ((x = (x * 9301 + 49297) % 233280) / 233280) }
export const seedOf = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) }

export const GENRES = ['Lo-fi Hip-Hop','Boom Bap','Trap','Drill','Phonk','Cloud Rap','R&B','Neo-Soul','Pop','Synthpop','Electropop','Hyperpop','House','Deep House','Tech House','Progressive House','Future House','Bass House','Techno','Melodic Techno','Minimal Techno','Trance','Psytrance','Drum & Bass','Liquid DnB','Neurofunk','Jungle','Breakbeat','UK Garage','2-Step','Dubstep','Brostep','Riddim','Future Bass','Hardstyle','Hardcore','Gabber','Ambient','Dark Ambient','Drone','Downtempo','Trip-Hop','Chillwave','Vaporwave','Synthwave','Retrowave','IDM','Glitch','Experimental','Industrial','EBM','Post-Rock','Math Rock','Shoegaze','Metalcore','Djent','Punk','Folktronica','Ethno-Electronica','Afrobeat','Amapiano','Reggaeton','Dancehall','Latin Pop','Jazz-Fusion','Nu-Jazz','Funk','Disco','Classical Crossover','Cinematic','Video Game Music','Chiptune','Jersey Club','Baltimore Club','Footwork','Witch House','Slushwave']

export const PACKS = [
  { id:'drums', name:'Drum Kits', hue:'--c1', items:[['d808','808','drum',{tune:.9,decay:1.5,snap:.5,drive:.35,cutoff:9000,res:1}],['d909','909','drum',{tune:1,decay:1,snap:.85,drive:.4,cutoff:11000,res:1.4}],['d707','707','drum',{tune:1.1,decay:.75,snap:.7,drive:.2,cutoff:9500,res:1}],['dtrap','Trap','drum',{tune:.82,decay:1.8,snap:1,drive:.5,cutoff:12000,res:1.2}],['dlofi','Lo-Fi','drum',{tune:.95,decay:.7,snap:.35,drive:.55,cutoff:5200,res:2}],['dacou','Acoustic','drum',{tune:1.05,decay:.9,snap:.6,drive:.1,cutoff:13000,res:.8}]] },
  { id:'bass', name:'Bass', hue:'--c7', items:[['b808','808 Bass','synth',{wave:'sine',cutoff:420,res:3,atk:.004,dec:.9,det:0,drive:.5,oct:-2}],['bsyn','Synth Bass','synth',{wave:'sawtooth',cutoff:900,res:8,atk:.005,dec:.32,det:6,drive:.45,oct:-1}],['bfm','FM Bass','synth',{wave:'square',cutoff:1500,res:5,atk:.003,dec:.28,det:14,drive:.35,oct:-1}]] },
  { id:'keys', name:'Keys', hue:'--c6', items:[['kgrand','Grand Piano','synth',{wave:'triangle',cutoff:6200,res:1,atk:.003,dec:.9,det:2,drive:.06,oct:0}],['kep','Electric Piano','synth',{wave:'sine',cutoff:5400,res:1.4,atk:.004,dec:.75,det:5,drive:.14,oct:0}],['kpluck','Synth Plucks','synth',{wave:'triangle',cutoff:5600,res:7,atk:.002,dec:.2,det:4,drive:.12,oct:0}]] },
  { id:'orch', name:'Orchestra', hue:'--c5', items:[['ostr','Strings','synth',{wave:'sawtooth',cutoff:3400,res:1.6,atk:.22,dec:1.3,det:18,drive:.05,oct:0}],['obrass','Brass','synth',{wave:'square',cutoff:2900,res:2.6,atk:.07,dec:.8,det:10,drive:.3,oct:0}],['owood','Woodwinds','synth',{wave:'triangle',cutoff:4200,res:1.2,atk:.09,dec:.7,det:6,drive:.08,oct:0}],['ochoir','Choir','synth',{wave:'sine',cutoff:3000,res:1,atk:.35,dec:1.7,det:24,drive:.03,oct:0}]] },
  { id:'leads', name:'Leads', hue:'--c8', items:[['lsaw','Saw Lead','synth',{wave:'sawtooth',cutoff:5200,res:6,atk:.006,dec:.34,det:12,drive:.4,oct:0}],['lsq','Square Lead','synth',{wave:'square',cutoff:4600,res:5,atk:.008,dec:.3,det:9,drive:.32,oct:0}],['lfm','FM Lead','synth',{wave:'sine',cutoff:6400,res:3,atk:.004,dec:.4,det:20,drive:.28,oct:0}]] },
  { id:'pads', name:'Pads', hue:'--c2', items:[['pwarm','Warm Pad','synth',{wave:'sawtooth',cutoff:2200,res:1.4,atk:.4,dec:1.8,det:16,drive:.04,oct:0}],['pglass','Glass Pad','synth',{wave:'triangle',cutoff:4800,res:1,atk:.5,dec:2.2,det:22,drive:.02,oct:1}],['pdark','Dark Pad','synth',{wave:'square',cutoff:1200,res:2,atk:.6,dec:2.4,det:12,drive:.1,oct:-1}]] },
  { id:'fxp', name:'FX & Texture', hue:'--c4', items:[['fnoise','Noise Sweep','synth',{wave:'sawtooth',cutoff:3000,res:9,atk:.3,dec:1.4,det:30,drive:.2,oct:0}],['fvin','Vinyl Dust','synth',{wave:'triangle',cutoff:6800,res:2,atk:.02,dec:.5,det:4,drive:.5,oct:1}],['fperc','Percussion','drum',{tune:1.3,decay:.5,snap:.9,drive:.15,cutoff:8000,res:2}]] }
]
export const INST = PACKS.flatMap(p => p.items.map(([id,name,kind,def]) => ({ id, name, kind, def, pack:p.id, packName:p.name, hue:p.hue })))
export const inst = id => INST.find(i => i.id === id) || INST[0]
export const DRUMS = ['Бочка','Малый','Хэт','Хлопок','Том','Рим','Саб-кик','Шейкер']
export const SCALES = { minor:[0,2,3,5,7,8,10], major:[0,2,4,5,7,9,11], penta:[0,3,5,7,10], dorian:[0,2,3,5,7,9,10], phryg:[0,1,3,5,7,8,10] }
export const SCRU = { minor:'Минор', major:'Мажор', penta:'Пентатоника', dorian:'Дорийский', phryg:'Фригийский' }

export const FXD = {
  reverb:{n:'Reverb',h:'--c2',p:{size:[.2,4,1.8,'с'],mix:[0,1,.3,''],damp:[400,12000,6000,'Гц']}},
  delay:{n:'Delay',h:'--c3',p:{time:[.03,1.2,.28,'с'],fb:[0,.9,.35,''],mix:[0,1,.28,'']}},
  chorus:{n:'Chorus',h:'--c5',p:{rate:[.05,8,.8,'Гц'],depth:[0,1,.45,''],mix:[0,1,.5,'']}},
  flanger:{n:'Flanger',h:'--c6',p:{rate:[.05,6,.35,'Гц'],depth:[0,1,.7,''],fb:[0,.9,.5,'']}},
  phaser:{n:'Phaser',h:'--c7',p:{rate:[.05,8,.5,'Гц'],depth:[0,1,.6,''],stages:[2,8,4,'']}},
  distortion:{n:'Distortion',h:'--c1',p:{drive:[0,1,.4,''],tone:[300,12000,5000,'Гц'],mix:[0,1,1,'']}},
  saturation:{n:'Saturation',h:'--c4',p:{amount:[0,1,.35,''],warmth:[0,1,.5,''],mix:[0,1,1,'']}},
  bitcrusher:{n:'Bitcrusher',h:'--c8',p:{bits:[1,16,8,'бит'],rate:[.05,1,.6,''],mix:[0,1,1,'']}},
  eq:{n:'EQ 4-band',h:'--c6',p:{low:[-18,18,0,'дБ'],lowmid:[-18,18,0,'дБ'],himid:[-18,18,0,'дБ'],high:[-18,18,0,'дБ']}},
  compressor:{n:'Compressor',h:'--c3',p:{thresh:[-60,0,-18,'дБ'],ratio:[1,20,4,':1'],attack:[.001,.3,.01,'с'],release:[.02,1,.2,'с']}},
  limiter:{n:'Limiter',h:'--c1',p:{ceiling:[-24,0,-1,'дБ'],release:[.01,.5,.08,'с']}},
  sidechain:{n:'Sidechain',h:'--c5',p:{rate:[.25,4,1,'Гц'],depth:[0,1,.6,''],shape:[0,1,.5,'']}},
  pitchshift:{n:'Pitch Shift',h:'--c7',p:{semi:[-24,24,0,'пт'],cents:[-100,100,0,'цент']}},
  timestretch:{n:'Time Stretch',h:'--c4',p:{factor:[.25,2,1,'×']}},
  stereo:{n:'Stereo Imaging',h:'--c2',p:{width:[0,2,1,''],pan:[-1,1,0,'']}},
  vinyl:{n:'Vinyl Simulator',h:'--c8',p:{noise:[0,1,.25,''],wobble:[0,1,.3,''],age:[0,1,.4,'']}}
}
export const FXT = Object.keys(FXD)
export const fxDef = t => Object.fromEntries(Object.entries(FXD[t].p).map(([k, v]) => [k, v[2]]))
export const newFX = t => ({ id: uid('fx'), type: t, on: true, params: fxDef(t) })
export const autoTargets = tr => [
  { k:'track.gain', l:'Громкость дорожки' }, { k:'track.pan', l:'Панорама' },
  ...Object.keys(tr.params || {}).map(k => ({ k:'inst.' + k, l:'Инструмент · ' + k })),
  ...(tr.fx || []).flatMap(f => Object.keys(FXD[f.type].p).map(p => ({ k:`fx:${f.id}:${p}`, l:`${FXD[f.type].n} · ${p}` })))
]
export const LIMIT = { dm:2, small:15, large:100, community:Infinity }
export const CRU = { dm:'Личный чат', small:'Малая группа', large:'Большая группа', community:'Сообщество' }
export const PERMS = [['write','Писать'],['deleteAny','Удалять чужие'],['kick','Кикать'],['ban','Банить'],['pin','Закреплять'],['settings','Настройки']]
export const NAV = [
  { id:'feed', l:'Лента', h:'--c1', adult:true }, { id:'studio', l:'Студия', h:'--c2' },
  { id:'dj', l:'Микшер', h:'--c4' }, { id:'games', l:'Игры', h:'--c3' },
  { id:'charts', l:'Чарты', h:'--c6' }, { id:'live', l:'Эфир', h:'--c5', adult:true },
  { id:'chats', l:'Чаты', h:'--c7', adult:true }, { id:'profile', l:'Профиль', h:'--c8' }
]
export const OBJ = [['block','Блок','--c4',46,46],['platform','Платформа','--c3',130,16],['spike','Шип','--c1',40,32],['saw','Пила','--c1',40,40],['spring','Пружина','--c2',36,18],['portal','Портал','--c5',30,70]]

/* ---------------- store ---------------- */
const KEY = 'soundscape.v6'
let state = null, timer = 0
const subs = new Set()
function persist() { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch (e) { console.warn(e) } }, 160) }
export const get = () => state
export function set(fn) { state = fn(state); subs.forEach(f => f()); persist() }
export const subscribe = f => { subs.add(f); return () => subs.delete(f) }
export function useDB() { return useSyncExternalStore(subscribe, get, get) }
export function init() {
  try { const raw = localStorage.getItem(KEY); state = raw ? JSON.parse(raw) : seed(); if (!state || state.v !== 6) state = seed() }
  catch { state = seed() }
  persist()
}

/* ---------------- selectors ---------------- */
export const me = () => state.users.find(u => u.id === state.session) || null
export const guest = () => !state.session
export const U = id => state.users.find(u => u.id === id) || null
export const UN = n => state.users.find(u => u.username === String(n).toLowerCase()) || null
export const TR = id => state.tracks.find(t => t.id === id) || null
export const dn = id => U(id)?.name || 'Неизвестный автор'
export function caps() { const u = me(); if (!u) return { age:0, adult:false, full:false, guest:true }; const a = ageOf(u.birth); return { age:a, adult:a >= 14, full:a >= 14 && u.workspace === 'full', guest:false } }
export const blocked = (a, b) => state.blocks.some(x => (x.from === a && x.to === b) || (x.from === b && x.to === a))
export const foll = (a, b) => state.follows.some(f => f.from === a && f.to === b)
export const fr = (a, b) => state.friends.find(f => (f.a === a && f.b === b) || (f.a === b && f.b === a)) || null
export const friends = (a, b) => fr(a, b)?.state === 'accepted'
export function seeProfile(v, o) { if (v && v.id === o.id) return true; if (!v) return o.privacy.profile === 'all'; if (blocked(v.id, o.id)) return false; return o.privacy.profile === 'all' || (o.privacy.profile === 'followers' && (foll(v.id, o.id) || friends(v.id, o.id))) || friends(v.id, o.id) }
export function seeStory(v, s) { if (!v) return false; if (v.id === s.authorId) return true; if (blocked(v.id, s.authorId)) return false; return s.audience === 'all' || (s.audience === 'followers' && (foll(v.id, s.authorId) || friends(v.id, s.authorId))) || friends(v.id, s.authorId) }
export function canDM(f, t) { if (!f || !t || f.id === t.id || blocked(f.id, t.id)) return false; return t.privacy.dm === 'all' || (t.privacy.dm === 'friends' && friends(f.id, t.id)) }
export const member = (c, id) => c.members.find(m => m.userId === id) || null
export function role(c, id) { if (c.ownerId === id) return { id:'owner', name:'Создатель', hue:'--c1', perms:Object.fromEntries(PERMS.map(([k]) => [k, true])) }; const m = member(c, id); return m ? c.roles.find(r => r.id === m.roleId) || c.roles[c.roles.length - 1] : null }
export const can = (c, id, p) => !!role(c, id)?.perms?.[p]
export function pattern(tr) {
  const r = rng(tr.seed), n = tr.bars * 16, e = tr.energy ?? .5
  const g = { kick:[], snare:[], hat:[], clap:[], bass:[], lead:[] }
  for (let i = 0; i < n; i++) {
    g.kick[i] = i % 8 === 0 || (i % 16 === 10 && r() < e * .7); g.snare[i] = i % 8 === 4
    g.hat[i] = i % 2 === 0 ? r() < .85 : r() < e * .5; g.clap[i] = i % 16 === 12 || (i % 16 === 6 && r() < .3)
    g.bass[i] = i % 4 === 0 || (i % 8 === 3 && r() < e * .6); g.lead[i] = r() < .2 + e * .3
  }
  const sc = SCALES[tr.scale] || SCALES.minor
  g.pitch = Array.from({ length:n }, () => 60 + (tr.root || 0) + sc[Math.floor(r() * sc.length)])
  return g
}
export function suggest(bpm, en, ids) {
  const dr = ids.some(i => inst(i).kind === 'drum')
  const T = [['Lo-fi Hip-Hop',70,95,.1,.45],['Boom Bap',85,100,.2,.5],['Trap',130,155,.5,.9],['Drill',138,148,.6,.95],['Phonk',130,160,.65,1],['House',118,128,.35,.7],['Deep House',118,124,.2,.5],['Tech House',124,130,.45,.8],['Techno',128,145,.6,1],['Trance',132,142,.5,.85],['Drum & Bass',168,180,.6,1],['Liquid DnB',170,178,.3,.65],['Dubstep',138,145,.7,1],['Future Bass',140,160,.45,.85],['Ambient',60,90,0,.2],['Downtempo',80,105,.1,.4],['Trip-Hop',80,100,.2,.5],['Synthwave',100,120,.3,.65],['Chiptune',120,165,.4,.8],['Hardstyle',148,155,.8,1],['UK Garage',130,138,.4,.75],['Amapiano',110,118,.3,.6],['Jersey Club',130,145,.55,.9],['Cinematic',60,110,.1,.5],['Video Game Music',110,160,.35,.8]]
  return T.map(([g, lo, hi, a, b]) => ({ g, s:(bpm >= lo && bpm <= hi ? 1 : Math.max(0, 1 - Math.min(Math.abs(bpm - lo), Math.abs(bpm - hi)) / 40)) * .55 + (1 - Math.abs(en - (a + b) / 2)) * .3 + (dr ? 1 : .65) * .15 })).sort((x, y) => y.s - x.s).slice(0, 4).map(x => x.g)
}

/* ---------------- shared mutations ---------------- */
export function ensureDM(other) {
  const u = me()
  let c = state.chats.find(c => c.kind === 'dm' && c.members.length === 2 && member(c, u.id) && member(c, other))
  if (!c) {
    c = { id:uid('ch'), kind:'dm', title:'', ownerId:u.id, topic:'', tags:[], banned:[], pinned:null, roles:[], createdAt:Date.now(),
      members:[{ userId:u.id, roleId:'r_admin', joinedAt:Date.now() }, { userId:other, roleId:'r_admin', joinedAt:Date.now() }], msgs:[] }
    set(s => ({ ...s, chats:[...s.chats, c] }))
  }
  return c
}
export function sendMsg(cid, text, attach) {
  const u = me(), c = state.chats.find(x => x.id === cid)
  if (!c) throw new Error('Чат не найден')
  if (c.kind === 'dm') { const o = c.members.find(m => m.userId !== u.id); if (!canDM(u, U(o.userId))) throw new Error('Пользователь ограничил личные сообщения') }
  else if (!can(c, u.id, 'write')) throw new Error('Ваша роль не может писать сообщения')
  if (!text.trim() && !attach) return
  set(s => ({ ...s, chats:s.chats.map(x => x.id === cid ? { ...x, msgs:[...x.msgs, { id:uid('m'), authorId:u.id, at:Date.now(), text:text.trim(), attach:attach || null }] } : x) }))
}
export function refreshCharts() {
  const cm = mk(), pm = pmk()
  const ranked = [...state.tracks].sort((a, b) => (b.plays[cm] || 0) - (a.plays[cm] || 0)), rank = {}
  ranked.forEach((t, i) => rank[t.id] = i + 1)
  let prev = state.charts.prevRank
  if (state.charts.month !== cm || !Object.keys(prev).length) {
    const pr = [...state.tracks].sort((a, b) => (b.plays[pm] || 0) - (a.plays[pm] || 0)); prev = {}
    pr.forEach((t, i) => prev[t.id] = i + 1)
  }
  set(s => ({ ...s, charts:{ month:cm, rank, prevRank:prev } }))
}
export function countPlay(id) { const k = mk(); set(s => ({ ...s, tracks:s.tracks.map(t => t.id === id ? { ...t, plays:{ ...t.plays, [k]:(t.plays[k] || 0) + 1 } } : t) })) }
export const baseRoles = () => [
  { id:'r_admin', name:'Админ', hue:'--c1', perms:{ write:true, deleteAny:true, kick:true, ban:true, pin:true, settings:true } },
  { id:'r_mod', name:'Модератор', hue:'--c4', perms:{ write:true, deleteAny:true, kick:true, ban:false, pin:true, settings:false } },
  { id:'r_mem', name:'Участник', hue:'--c2', perms:{ write:true, deleteAny:false, kick:false, ban:false, pin:false, settings:false } }
]
export function blankProject(ownerId, name = 'Новый проект') {
  return { id:uid('pr'), ownerId, name, bpm:110, bars:4, genre:'Lo-fi Hip-Hop', root:0, scale:'minor', snap:true, region:null, loop:false,
    updatedAt:Date.now(), clips:[], automation:[], notes:[],
    tracks:[
      { id:uid('k'), name:'Драм-машина 909', kind:'inst', inst:'d909', gain:.9, pan:0, mute:false, solo:false, params:{ ...inst('d909').def }, fx:[] },
      { id:uid('k'), name:'Саб-бас', kind:'inst', inst:'b808', gain:.82, pan:0, mute:false, solo:false, params:{ ...inst('b808').def }, fx:[] }
    ] }
}

/* ---------------- mail ---------------- */
const TTL = 6e5
const MAILTXT = {
  verify:['Подтверждение почты SOUNDSCAPE', c => `Ваш код подтверждения: ${c}. Действует 10 минут.`],
  login:['Код входа SOUNDSCAPE', c => `Код для входа: ${c}. Действует 10 минут.`],
  reset:['Сброс пароля SOUNDSCAPE', c => `Код сброса пароля: ${c}. Действует 10 минут.`],
  age:['Изменение даты рождения', c => `Код подтверждения: ${c}. Изменение возраста влияет на доступ к разделам.`]
}
export function sendMail(to, kind, payload = {}) {
  const code = String(Math.floor(100000 + Math.random() * 900000)), [su, bd] = MAILTXT[kind]
  set(s => ({ ...s,
    codes:[...s.codes.filter(x => !(x.email === to && x.kind === kind)), { email:to, kind, code, exp:Date.now() + TTL, used:false }],
    mail:[{ id:uid('ml'), to, kind, subject:su, body:bd(code), code, at:Date.now(), read:false, payload }, ...s.mail].slice(0, 60) }))
  return code
}
export function checkCode(email, kind, code) {
  const c = state.codes.find(x => x.email === email && x.kind === kind && !x.used)
  if (!c) return 'Код не запрашивался. Отправьте письмо заново.'
  if (c.exp < Date.now()) return 'Срок кода истёк. Запросите новый.'
  if (c.code !== String(code).trim()) return 'Код не совпадает. Проверьте письмо.'
  set(s => ({ ...s, codes:s.codes.map(x => x === c ? { ...x, used:true } : x) }))
  return null
}
export const readMail = id => set(s => ({ ...s, mail:s.mail.map(m => m.id === id ? { ...m, read:true } : m) }))
export async function hashPass(p, salt) {
  const d = new TextEncoder().encode(salt + '::' + p)
  if (globalThis.crypto?.subtle) { const b = await crypto.subtle.digest('SHA-256', d); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') }
  let h = 2166136261; for (const x of d) { h ^= x; h = Math.imul(h, 16777619) }
  return (h >>> 0).toString(16) + d.length.toString(16)
}
export const okUN = v => /^[a-z0-9]{3,20}$/.test(v)
export const okEM = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)

/* ---------------- seed ---------------- */
export function seed() {
  const now = Date.now(), cm = mk(), pm = pmk()
  const PP = [['kasseta91','Кассета 91','--c1'],['notabene','Нота Бене','--c2'],['djfri','DJ Пятница','--c4'],['mirage','Мираж','--c5'],['loopych','Луп Лупыч','--c3'],['sonya','Соня Синтез','--c6'],['timbeats','Битмейкер Тим','--c7'],['nordchoir','Хор Севера','--c8']]
  const IN = ['битмейкинг','сведение','синтезаторы','диджеинг','вокал','игры','лоу-фай','оркестр']
  const users = PP.map((p, i) => ({ id:'u' + i, username:p[0], name:p[1], hue:p[2], email:p[0] + '@soundscape.local', salt:null, pass:null, verified:true, local:true,
    birth:new Date(1993 + i % 9, i % 12, 8 + i).toISOString().slice(0, 10), birthChanged:0, createdAt:now - (i + 4) * 864e5, workspace:i % 3 === 0 ? 'full' : 'simple',
    interests:[IN[i % 8], IN[(i + 3) % 8]],
    bio:['Собираю биты из плёнки и дождя.','Сведение — это терпение.','Пятница значит пятницу.','Тихая музыка для громких мыслей.','Лупы, лупы и ещё раз лупы.','Синтезаторы вместо слов.','Бас прежде всего.','Поём севером.'][i],
    privacy:{ profile:'all', dm:i % 4 === 0 ? 'friends' : 'all', stories:i % 3 === 0 ? 'followers' : 'all', groups:i % 5 !== 0 } }))
  const TT = ['Плёнка 04','Северный бас','Трамвай в 6 утра','Пыль на виниле','Мокрый асфальт','Радиокухня','Тихий район','Стекло и медь','Полярный день','Автобус 27','Комната 12','Кассета nights','Ночная смена','Ленточный шум']
  const GG = ['Lo-fi Hip-Hop','Drum & Bass','Trip-Hop','Boom Bap','Deep House','Lo-fi Hip-Hop','Ambient','Synthwave','Downtempo','UK Garage','Techno','Trap','Tech House','Phonk']
  const BB = [88,174,92,96,122,84,70,112,86,134,130,145,126,150]
  const tracks = TT.map((n, i) => { const r = rng(100 + i * 13); return { id:'t' + i, ownerId:users[i % 8].id, name:n, genre:GG[i], bpm:BB[i], bars:4, seed:21 + i * 7,
    scale:['minor','dorian','penta','major'][i % 4], root:[0,5,7,3][i % 4], energy:.25 + (i % 6) * .13, snap:null, peaks:null, duration:16 * 60 / BB[i],
    likes:[], createdAt:now - (30 - i) * 864e5, plays:{ [pm]:Math.round(7000 + r() * 40000), [cm]:Math.round(9000 + r() * 42000) }, recent:i % 3 === 0, region:null } })
  const PB = [
    ['Собрал бит из записи дождя на балконе. Бочку пропустил через ленту — стало тепло. Луп прикрепила, забирайте в свою студию.',0,0,null],
    ['Три часа сводил бас с бочкой. Секрет скучный: сайдчейн и минус 3 дБ на 120 Гц.',1,1,null],
    ['Какой лид оставить в новом треке? Голосуйте — соберу финал по результату.',3,2,{ q:'Какой лид оставить?', options:[{ id:'o1', t:'Сломанная карусель', votes:['u1','u4'] },{ id:'o2', t:'Стеклянный синт', votes:['u2'] },{ id:'o3', t:'Вообще без лида', votes:[] }] }],
    ['Сегодня в эфире разбираю ваши треки. Приносите то, что не получается.',2,null,null],
    ['Пятилетний брат сел за простую студию и за десять минут собрал петлю, которую я бы не собрал.',4,4,null],
    ['Свёл трек целиком в браузере и выгрузил WAV. Ни одного внешнего плагина.',5,5,null],
    ['Плейлист для ночной дороги: восемь треков, все медленные. Порядок важен.',6,null,null],
    ['Ищем баса на запись. Читать ноты не обязательно, слышать — обязательно.',7,8,null]]
  const posts = PB.map((b, i) => ({ id:'p' + i, authorId:users[b[1]].id, text:b[0], at:now - (i + 1) * 42e5, trackId:b[2] == null ? null : tracks[b[2]].id, repostOf:null, poll:b[3],
    likes:users.slice(0, (i * 3 + 2) % 8).map(u => u.id),
    comments:[{ id:'c' + i, authorId:users[(i + 3) % 8].id, at:now - (i + 1) * 36e5, text:['Бочка сидит идеально.','Забрал в сет, спасибо.','Голосовал за первый.','Буду слушать.','Вот это поворот.','Экспорт проверил — чисто.','Порядок решает.','Написал в личку.'][i] }] }))
  const stories = users.slice(0, 5).map((u, i) => ({ id:'s' + i, authorId:u.id, at:now - i * 36e5, expires:now + 864e5,
    kind:i === 1 ? 'track' : i === 3 ? 'poll' : 'text', text:['Зал пустой, звук огромный.','Новый трек уже в профиле.','Первый паттерн готов.','','Экспорт прямо из браузера.'][i],
    trackId:i === 1 ? tracks[1].id : null, poll:i === 3 ? { q:'Какой бас оставить?', options:[{ id:'a', t:'Сабовый', votes:['u2'] },{ id:'b', t:'Плёночный', votes:['u4','u5'] }] } : null,
    audience:u.privacy.stories, reactions:[], views:[] }))
  const follows = [], frs = []
  users.forEach((u, i) => users.forEach((v, j) => { if (i !== j && (i + j) % 3 === 0) follows.push({ from:u.id, to:v.id }) }))
  frs.push({ id:'f0', a:'u0', b:'u1', state:'accepted', by:'u0' }, { id:'f1', a:'u0', b:'u4', state:'accepted', by:'u4' }, { id:'f2', a:'u2', b:'u0', state:'pending', by:'u2' })
  const mkc = (kind, title, owner, mem, tags) => ({ id:uid('ch'), kind, title, ownerId:owner, topic:'', tags, banned:[], pinned:null, roles:baseRoles(), createdAt:now - 6 * 864e5,
    members:mem.map((m, i) => ({ userId:m, roleId:m === owner ? 'r_admin' : i === 1 ? 'r_mod' : 'r_mem', joinedAt:now - (6 - i) * 864e5 })), msgs:[] })
  const small = mkc('small', 'Сведение по ночам', 'u1', ['u1','u0','u4','u5'], ['сведение','лоу-фай'])
  small.msgs = [{ id:'m0', authorId:'u1', at:now - 72e5, text:'Кто слушал новый бас? Он слишком узкий?', attach:null },
    { id:'m1', authorId:'u4', at:now - 66e5, text:'Узкий, но качает. Добавь верх на 3 кГц.', attach:{ type:'track', id:'t1' } },
    { id:'m2', authorId:'u0', at:now - 60e5, text:'Правило: сначала слушаем, потом спорим.', attach:null }]
  small.pinned = 'm2'
  const comm = mkc('community', 'Лоу-фай мастерская', 'u5', ['u5','u0','u2','u6','u7'], ['лоу-фай','битмейкинг','синтезаторы'])
  comm.topic = 'Плёночные текстуры, лупы и пресеты.'
  comm.msgs = [{ id:'cm0', authorId:'u5', at:now - 90e5, text:'Делимся лупами и не выкладываем чужое без разрешения.', attach:null },
    { id:'cm1', authorId:'u6', at:now - 80e5, text:'Собрал 808 с ленточной сатурацией — звучит как кассета.', attach:{ type:'track', id:'t11' } }]
  comm.pinned = 'cm0'
  const comm2 = mkc('community', 'Оркестр в браузере', 'u7', ['u7','u3'], ['оркестр','вокал'])
  comm2.topic = 'Струнные, медные и хоры на встроенных инструментах.'
  const large = mkc('large', 'Диджейская пятница', 'u2', ['u2','u3','u4'], ['диджеинг'])
  const proj = { id:'pr0', ownerId:'u0', name:'Дождь на балконе', bpm:88, bars:4, genre:'Lo-fi Hip-Hop', root:0, scale:'minor', snap:true,
    region:{ start:0, end:8 }, loop:false, updatedAt:now - 36e5, clips:[],
    tracks:[
      { id:'k1', name:'Ленточные барабаны', kind:'inst', inst:'dlofi', gain:.9, pan:0, mute:false, solo:false, params:{ ...inst('dlofi').def }, fx:[{ ...newFX('vinyl'), params:{ noise:.3, wobble:.35, age:.55 } }, newFX('compressor')] },
      { id:'k2', name:'Саб-бас', kind:'inst', inst:'b808', gain:.82, pan:-.12, mute:false, solo:false, params:{ ...inst('b808').def }, fx:[{ ...newFX('saturation'), params:{ amount:.4, warmth:.6, mix:1 } }, newFX('sidechain')] },
      { id:'k3', name:'Стеклянный пэд', kind:'inst', inst:'pglass', gain:.5, pan:.2, mute:false, solo:false, params:{ ...inst('pglass').def }, fx:[{ ...newFX('reverb'), params:{ size:2.6, mix:.45, damp:5200 } }, newFX('chorus')] }],
    notes:[], automation:[] }
  const r0 = rng(7)
  proj.notes = Array.from({ length:44 }, (_, i) => { const tk = proj.tracks[i % 3], dr = inst(tk.inst).kind === 'drum'
    return { id:'n' + i, trackId:tk.id, t:Math.floor(i / 3) * .5 + (i % 3) * .125, len:dr ? .25 : .5 + r0() * .75,
      pitch:dr ? 36 + (i % 4) * 2 : 48 + [0,3,7,10,12][Math.floor(r0() * 5)], vel:.55 + r0() * .45, fx:[], drive:.2, tone:.5 } })
  proj.automation = [{ id:'a0', trackId:'k3', target:'inst.cutoff', points:[{ t:0, v:.25 },{ t:8, v:.85 },{ t:16, v:.4 }] },
    { id:'a1', trackId:'k3', target:'fx:' + proj.tracks[2].fx[0].id + ':mix', points:[{ t:0, v:.2 },{ t:12, v:.7 },{ t:16, v:.3 }] }]
  const levels = [
    { id:'lv0', ownerId:'u4', name:'Прыжки по плёнке', trackId:'t13', difficulty:'norm', plays:128, likes:['u0','u2'], best:{}, createdAt:now - 5 * 864e5,
      objects:Array.from({ length:30 }, (_, i) => ({ id:'o' + i, type:i % 6 === 5 ? 'saw' : i % 4 === 3 ? 'spike' : i % 5 === 4 ? 'platform' : 'block',
        x:420 + i * 190, y:i % 6 === 5 ? 120 : i % 5 === 4 ? 96 : i % 4 === 3 ? 0 : (i % 3) * 34, w:i % 5 === 4 ? 130 : 46, h:i % 5 === 4 ? 16 : 46 })) },
    { id:'lv1', ownerId:'u2', name:'Ночной разгон', trackId:'t10', difficulty:'hard', plays:341, likes:['u1'], best:{}, createdAt:now - 2 * 864e5,
      objects:Array.from({ length:42 }, (_, i) => ({ id:'q' + i, type:i % 3 === 0 ? 'spike' : i % 7 === 6 ? 'spring' : 'block', x:400 + i * 165, y:i % 4 === 1 ? 70 : 0, w:44, h:44 })) }]
  const rooms = [
    { id:'rm0', ownerId:'u2', name:'Ночная смена', live:true, playlist:['t10','t12','t6'], logic:'order', index:0, listeners:['u0','u4','u5'],
      msgs:[{ id:'r0', authorId:'u1', at:now - 30e5, text:'Бочка чуть громче остальных, но качает.' },{ id:'r1', authorId:'u4', at:now - 24e5, text:'Кто автор второго? Забрал в сет.' }] },
    { id:'rm1', ownerId:'u3', name:'Тихая комната', live:false, playlist:['t8','t6'], logic:'shuffle', index:0, listeners:['u6'], msgs:[] }]
  return { v:6, users, session:null, mail:[], codes:[], posts, stories, tracks, projects:[proj], chats:[small, large, comm, comm2],
    follows, friends:frs, blocks:[], reports:[], levels, rooms, charts:{ month:cm, rank:{}, prevRank:{} },
    player:{ title:'', author:'', authorId:null, trackId:null, playing:false },
    ui:{ theme:'dark', sound:true, glow:true, density:1, speed:1, vol:.85, swing:10, verb:22, cutoff:15000 } }
}