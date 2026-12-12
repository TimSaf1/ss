import { useSyncExternalStore } from 'react'
import { seed } from './seed'

const KEY = 'rezonans.v1'
const subs = new Set()

function load() {
  const base = seed()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return base
    const p = JSON.parse(raw)
    return {
      ...base, ...p,
      master: { ...base.master, ...(p.master || {}) },
      studio: { ...base.studio, ...(p.studio || {}), mix: { ...base.studio.mix, ...((p.studio || {}).mix || {}) } },
      dj: { ...base.dj, ...(p.dj || {}), a: { ...base.dj.a, ...((p.dj || {}).a || {}) }, b: { ...base.dj.b, ...((p.dj || {}).b || {}) } },
      supa: { ...base.supa, ...(p.supa || {}), log: [] }
    }
  } catch { return base }
}

let state = load()
let timer = 0

function persist() {
  clearTimeout(timer)
  timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch {} }, 200)
}

export const store = {
  get: () => state,
  set(p) {
    state = typeof p === 'function' ? p(state) : { ...state, ...p }
    subs.forEach(f => f())
    persist()
  },
  sub(f) { subs.add(f); return () => subs.delete(f) }
}

export const useStore = (sel = s => s) =>
  useSyncExternalStore(store.sub, () => sel(state), () => sel(state))

export const patch = (k, v) => store.set(s => ({ ...s, [k]: typeof v === 'function' ? v(s[k]) : v }))

export function resetAll() {
  const u = state.user, th = state.theme
  state = { ...seed(), user: u, theme: th }
  subs.forEach(f => f()); persist()
}