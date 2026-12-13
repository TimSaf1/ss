import { audioCtx, ensure } from './audio'

const SKEY = 'soundscape.samples.v1'
const ready = {}
let store = null

function load() {
  if (!store) {
    try { store = JSON.parse(localStorage.getItem(SKEY) || '{}') } catch (e) { store = {} }
  }
  return store
}
function save() {
  try { localStorage.setItem(SKEY, JSON.stringify(store)) } catch (e) { console.warn('samples: хранилище переполнено', e) }
}

export const sampleKey = (instId, pad) => instId + ':' + pad
export const hasSample = key => !!load()[key] || !!ready[key]
export const listSamples = () => Object.keys(load())
export const getReady = key => ready[key] || null

export async function decodeInto(key) {
  if (ready[key]) return ready[key]
  const data = load()[key]
  if (!data) return null
  const c = audioCtx() || ensure()
  if (!c) return null
  try {
    const raw = data.indexOf(',') >= 0 ? data.split(',')[1] : data
    const bin = Uint8Array.from(atob(raw), ch => ch.charCodeAt(0))
    const buf = await c.decodeAudioData(bin.buffer.slice(0))
    ready[key] = buf
    return buf
  } catch (e) {
    return null
  }
}

export async function importSample(key, file) {
  const okType = /audio\/(wav|x-wav|mpeg|ogg|webm)/.test(file.type) || /\.wav$/i.test(file.name)
  if (!okType) throw new Error('Нужен .wav файл')
  if (file.size > 700 * 1024) throw new Error('Файл больше 700 КБ — возьмите короткий одноударный сэмпл')
  const url = await new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(r.result)
    r.onerror = rej
    r.readAsDataURL(file)
  })
  store = load()
  store[key] = url
  save()
  return decodeInto(key)
}

export function removeSample(key) {
  store = load()
  delete store[key]
  delete ready[key]
  save()
}

export async function preloadInst(instId, pads = 8) {
  for (let i = 0; i < pads; i++) await decodeInto(sampleKey(instId, i))
}