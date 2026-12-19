import { audioCtx, ensure } from './audio'

const LSKEY = 'soundscape.samples.local.v1'
const GLOB = import.meta.glob('../samples/*.wav', { eager: true, query: '?url', import: 'default' })
const FILE_URL = {}
for (const path in GLOB) { const name = path.split('/').pop(); FILE_URL[name] = GLOB[path] }
if (!Object.keys(FILE_URL).length) console.warn('[samples] папка src/samples пуста — ударные останутся на синтезе')

/* порядок падов = DRUMS: 0 бочка, 1 малый, 2 хэт, 3 хлопок, 4 том, 5 рим, 6 саб, 7 шейкер */
export const SAMPLE_MAP = {
  d808: ['kick_deep_01.wav', 'snare_808_01.wav', 'hat_closed_tight.wav', 'clap_808_01.wav', 'tom_low_01.wav', 'rim_01.wav', '808_sub_c1.wav', 'shaker_01.wav'],
  d909: ['kick_house_01.wav', 'snare_house_01.wav', 'hat_closed_01.wav', 'clap_classic_01.wav', 'tom_01.wav', 'rim_01.wav', 'kick_lo_tune_01.wav', 'shaker_02.wav'],
  d707: ['kick_clicky_01.wav', 'snare_pop_01.wav', 'hat_closed_02.wav', 'clap_pop_01.wav', 'tom_02.wav', 'clave_01.wav', 'kick_short_01.wav', 'cowbell_01.wav'],
  dtrap: ['kick_trappy_01.wav', 'snare_trappy_01.wav', 'hat_closed_03.wav', 'clap_trappy_01.wav', 'tom_03.wav', 'rim_01.wav', '808_sub_d1.wav', 'shaker_03.wav'],
  dlofi: ['kick_lofi_01.wav', 'snare_lofi_01.wav', 'hat_closed_lofi.wav', 'clap_lofi_01.wav', 'tom_04.wav', 'perc_wood_01.wav', 'kick_lo_tune_01.wav', 'vinyl_crackle_01.wav'],
  dacou: ['kick_boom_01.wav', 'snare_acoustic_01.wav', 'hat_closed_04.wav', 'clap_classic_01.wav', 'tom_01.wav', 'rim_01.wav', 'kick_punch_01.wav', 'shaker_01.wav'],
  fperc: ['perc_click_01.wav', 'perc_tribal_01.wav', 'perc_wood_01.wav', 'cowbell_01.wav', 'clave_01.wav', 'rim_01.wav', 'impact_short_01.wav', 'shaker_02.wav'],
  ddrill: ['kick_drill_01.wav', 'snare_drill_01.wav', 'hat_closed_phonk.wav', 'clap_drill_01.wav', 'tom_low_01.wav', 'rim_01.wav', '808_sub_a1.wav', 'shaker_02.wav'],
  dphonk: ['kick_phonk_01.wav', 'snare_808_01.wav', 'hat_closed_phonk.wav', 'clap_808_01.wav', 'cowbell_01.wav', 'rim_01.wav', '808_sub_g1.wav', 'shaker_03.wav'],
  dhouse: ['kick_edm_01.wav', 'snare_house_01.wav', 'hat_open_01.wav', 'clap_house_01.wav', 'tom_02.wav', 'rim_01.wav', 'sub_sine_deep.wav', 'shaker_01.wav'],
  dtechno: ['kick_techno_01.wav', 'snare_tight_01.wav', 'hat_closed_tight.wav', 'clap_tight_01.wav', 'tom_03.wav', 'rim_01.wav', 'sub_square_01.wav', 'shaker_02.wav'],
  dtex: ['crash_01.wav', 'riser_01.wav', 'impact_01.wav', 'vinyl_crackle_02.wav', 'sweep_up_01.wav', 'downlifter_01.wav', 'club_sub_rumble_01.wav', 'riser_noise_01.wav']
}
export const MELODIC = {
  b808: { file: '808_sub_c1.wav', midi: 36 },
  bsyn: { file: 'sub_reese.wav', midi: 36 },
  bfm: { file: 'sub_square_01.wav', midi: 36 }
}

const ready = {}, loading = {}, failed = new Set()
let store = null, warmStarted = false

export const sampleKey = (instId, pad) => instId + ':' + pad
export const melodicKey = instId => 'm:' + instId
export const sampleFile = (instId, pad) => (SAMPLE_MAP[instId] || [])[pad] || null
export const getReady = key => (ready[key] ? ready[key] : null)
export const hasSample = key => !!ready[key] || !!ls()[key]
export const listSamples = () => Object.keys(ls())
export const kitReady = instId => !!ready[sampleKey(instId, 0)]
export const bundledList = () => Object.keys(FILE_URL).sort()

export function categoryOf(file) {
  const n = String(file).toLowerCase()
  if (n.startsWith('kick')) return 'Бочка'
  if (n.startsWith('snare')) return 'Малый'
  if (n.startsWith('hat_closed')) return 'Хэт закр.'
  if (n.startsWith('hat_open')) return 'Хэт откр.'
  if (n.startsWith('clap')) return 'Хлопок'
  if (n.startsWith('tom')) return 'Том'
  if (n.startsWith('rim')) return 'Рим'
  if (n.startsWith('shaker')) return 'Шейкер'
  if (n.startsWith('perc') || n.startsWith('conga') || n.startsWith('cowbell') || n.startsWith('clave')) return 'Перкуссия'
  if (n.startsWith('crash') || n.startsWith('ride')) return 'Тарелки'
  if (n.startsWith('808') || n.startsWith('sub')) return 'Бас/808'
  if (n.startsWith('loop')) return 'Лупы'
  if (n.startsWith('riser') || n.startsWith('sweep') || n.startsWith('downlifter') || n.startsWith('impact')) return 'FX/переходы'
  if (n.startsWith('vinyl') || n.startsWith('hum') || n.startsWith('club')) return 'Текстуры'
  return 'Прочее'
}

function ls() { if (!store) { try { store = JSON.parse(localStorage.getItem(LSKEY) || '{}') } catch (e) { store = {} } } return store }
function saveLs() { try { localStorage.setItem(LSKEY, JSON.stringify(store)) } catch (e) {} }
async function decodeBytes(ab) { const c = audioCtx() || ensure(); if (!c) return null; try { return await c.decodeAudioData(ab.slice(0)) } catch (e) { return null } }
async function decodeDataUrl(data) { const raw = data.indexOf(',') >= 0 ? data.split(',')[1] : data; const bin = Uint8Array.from(atob(raw), ch => ch.charCodeAt(0)); return decodeBytes(bin.buffer) }
function decodeBundled(file) {
  const url = FILE_URL[file]
  if (!url || failed.has(file)) return Promise.resolve(null)
  if (loading[file]) return loading[file]
  const p = (async () => {
    try {
      const res = await fetch(url); if (!res.ok) throw new Error('HTTP ' + res.status)
      const ab = await res.arrayBuffer(); const buf = await decodeBytes(ab)
      if (!buf) failed.add(file); return buf
    } catch (e) { failed.add(file); return null } finally { delete loading[file] }
  })()
  loading[file] = p; return p
}
export async function decodeFile(file) { const key = 'file:' + file; if (ready[key]) return ready[key]; const b = await decodeBundled(file); if (b) ready[key] = b; return b }
export async function previewFile(file) {
  const buf = await decodeFile(file); if (!buf) return 0
  const c = audioCtx() || ensure(); if (!c) return 0
  const s = c.createBufferSource(); s.buffer = buf
  const g = c.createGain(); g.gain.value = 0.9
  s.connect(g); g.connect(c.destination); s.start(); return buf.duration
}
export async function preloadInst(instId) {
  const files = SAMPLE_MAP[instId] || []; if (!files.length) return 0
  const jobs = files.map((file, i) => (async () => {
    const key = sampleKey(instId, i)
    if (ready[key]) return true
    const local = ls()[key]
    if (local) { const b = await decodeDataUrl(local); if (b) { ready[key] = b; return true } }
    const b = await decodeBundled(file); if (b) { ready[key] = b; return true }
    return false
  })())
  const res = await Promise.all(jobs); return res.filter(Boolean).length
}
export async function preloadMelodic(instId) {
  const m = MELODIC[instId]; if (!m) return 0
  const key = melodicKey(instId); if (ready[key]) return 1
  const local = ls()[key]
  if (local) { const b = await decodeDataUrl(local); if (b) { ready[key] = b; return 1 } }
  const b = await decodeBundled(m.file); if (b) { ready[key] = b; return 1 }
  return 0
}
export async function preloadKits(ids) { let n = 0; for (const id of ids) { n += await preloadInst(id); n += await preloadMelodic(id) } return n }
export const preloadAll = () => preloadKits(Object.keys(SAMPLE_MAP).concat(Object.keys(MELODIC)))
export const startWarm = () => { if (warmStarted) return; warmStarted = true; preloadAll().catch(() => {}) }
if (typeof window !== 'undefined') setTimeout(() => startWarm(), 400)

export async function importSample(key, file) {
  const okType = /audio\/(wav|x-wav|mpeg|ogg|webm)/.test(file.type) || /\.wav$/i.test(file.name)
  if (!okType) throw new Error('Нужен .wav файл')
  if (file.size > 700 * 1024) throw new Error('Файл больше 700 КБ — возьмите короткий одноударный сэмпл')
  const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file) })
  store = ls(); store[key] = url; saveLs()
  const b = await decodeDataUrl(url); if (b) ready[key] = b; return b
}
export function removeSample(key) { store = ls(); delete store[key]; delete ready[key]; saveLs() }
export async function decodeInto(key) { if (ready[key]) return ready[key]; const local = ls()[key]; if (!local) return null; const b = await decodeDataUrl(local); if (b) ready[key] = b; return b }