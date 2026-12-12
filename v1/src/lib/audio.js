import { get, set, trackPattern, hz, inst, clamp } from './core'
import { countPlay, nextRoomTrack } from './api'

let ctx = null, N = null
const noiseCache = new WeakMap()
export const T = {
  src: null, playing: false, pos: 0, next: 0, timer: 0, rate: 1,
  region: null, loop: false, onEnd: null, scratch: 0, rec: null, chunks: []
}

function noise(c) {
  if (noiseCache.has(c)) return noiseCache.get(c)
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  noiseCache.set(c, b); return b
}
function ir(c, dur = 2) {
  const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(2, n, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.7) }
  return b
}

export function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  const bus = ctx.createGain()
  const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.Q.value = 0.7
  const conv = ctx.createConvolver(); conv.buffer = ir(ctx)
  const wet = ctx.createGain()
  const out = ctx.createGain()
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -13; comp.ratio.value = 4; comp.knee.value = 14; comp.release.value = 0.22
  const an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.75
  bus.connect(filt); filt.connect(out); filt.connect(conv); conv.connect(wet); wet.connect(out)
  out.connect(comp); comp.connect(ctx.destination); comp.connect(an)
  const decks = {}
  for (const k of ['a', 'b', 'bed']) {
    const g = ctx.createGain(); g.gain.value = k === 'bed' ? 0.35 : 0.9
    const lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 200
    const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1100; mid.Q.value = 0.9
    const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 4200
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 2
    const cross = ctx.createGain()
    g.connect(lo); lo.connect(mid); mid.connect(hi); hi.connect(lp); lp.connect(cross); cross.connect(bus)
    decks[k] = { g, lo, mid, hi, lp, cross }
  }
  const chan = {}
  N = { bus, filt, conv, wet, out, comp, an, decks, chan }
  applyUI()
  return ctx
}
export const analyser = () => N?.an || null
export const audioCtx = () => ctx

export function applyUI() {
  if (!N) return
  const u = get().ui, t = ctx.currentTime
  N.out.gain.setTargetAtTime(u.sound ? 0.85 : 0, t, 0.02)
  N.wet.gain.setTargetAtTime((u.verb ?? 24) / 100 * 0.55, t, 0.05)
  N.filt.frequency.setTargetAtTime(u.cutoff ?? 14000, t, 0.03)
}
export function channel(id, params) {
  if (!N) return null
  if (!N.chan[id]) {
    const g = ctx.createGain()
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1
    const send = ctx.createGain(); send.gain.value = 0.15
    if (p) { g.connect(f); f.connect(p); p.connect(N.bus); p.connect(send) } else { g.connect(f); f.connect(N.bus); f.connect(send) }
    send.connect(N.conv)
    N.chan[id] = { g, p, f, send }
  }
  const c = N.chan[id], t = ctx.currentTime
  if (params) {
    c.g.gain.setTargetAtTime(params.mute ? 0 : params.gain, t, 0.02)
    if (c.p) c.p.pan.setTargetAtTime(params.pan, t, 0.03)
    c.send.gain.setTargetAtTime(params.send, t, 0.04)
    c.f.frequency.setTargetAtTime(params.params?.cutoff ?? 8000, t, 0.03)
    c.f.Q.value = params.params?.res ?? 1
  }
  return c.g
}
export function applyDecks(dj) {
  if (!N) return
  const t = ctx.currentTime
  N.decks.a.cross.gain.setTargetAtTime(Math.cos(dj.cross * Math.PI / 2), t, 0.02)
  N.decks.b.cross.gain.setTargetAtTime(Math.sin(dj.cross * Math.PI / 2), t, 0.02)
  for (const k of ['a', 'b', 'bed']) {
    const d = dj[k], n = N.decks[k]
    n.g.gain.setTargetAtTime(d.on ? (k === 'bed' ? d.vol : 0.9) : 0, t, 0.03)
    n.lo.gain.setTargetAtTime(d.lo, t, 0.03); n.mid.gain.setTargetAtTime(d.mid, t, 0.03); n.hi.gain.setTargetAtTime(d.hi, t, 0.03)
    n.lp.frequency.setTargetAtTime(d.filter, t, 0.03)
  }
}

/* -------- voices -------- */
export function drum(c, dest, i, t, vel = 1, drive = 0.2) {
  const g = c.createGain(); g.connect(dest)
  const nz = () => { const s = c.createBufferSource(); s.buffer = noise(c); return s }
  const osc = (type, f) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; return o }
  const k = i % 8
  if (k === 0 || k === 6) {
    const o = osc('sine', k === 6 ? 120 : 158)
    o.frequency.exponentialRampToValueAtTime(k === 6 ? 32 : 46, t + 0.14)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1.05 * vel, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0001, t + (k === 6 ? 0.6 : 0.4))
    o.connect(g); o.start(t); o.stop(t + 0.65)
  } else if (k === 1) {
    const s = nz(), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1850; bp.Q.value = 0.8
    const o = osc('triangle', 188), og = c.createGain(); og.gain.value = 0.32
    s.connect(bp); bp.connect(g); o.connect(og); og.connect(g)
    g.gain.setValueAtTime(0.7 * vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19)
    s.start(t); s.stop(t + 0.2); o.start(t); o.stop(t + 0.2)
  } else if (k === 2 || k === 7) {
    const s = nz(), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = k === 7 ? 5200 : 7800
    s.connect(hp); hp.connect(g)
    g.gain.setValueAtTime(0.26 * vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + (k === 7 ? 0.13 : 0.05))
    s.start(t); s.stop(t + 0.16)
  } else if (k === 3) {
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.3; bp.connect(g)
    for (let j = 0; j < 3; j++) { const s = nz(); s.connect(bp); s.start(t + j * 0.011); s.stop(t + j * 0.011 + 0.05) }
    g.gain.setValueAtTime(0.58 * vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22)
  } else if (k === 4) {
    const o = osc('sine', 232); o.frequency.exponentialRampToValueAtTime(96, t + 0.2)
    g.gain.setValueAtTime(0.55 * vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3)
    o.connect(g); o.start(t); o.stop(t + 0.32)
  } else {
    const o = osc('square', 845), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 620
    o.connect(hp); hp.connect(g)
    g.gain.setValueAtTime(0.24 * vel, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045)
    o.start(t); o.stop(t + 0.05)
  }
}
export function synth(c, dest, midi, t, len, vel, p) {
  const g = c.createGain(), f = c.createBiquadFilter()
  f.type = 'lowpass'; f.Q.value = p.res
  const base = hz(midi) * Math.pow(2, T.scratch / 12)
  const cut = clamp(p.cutoff * (0.5 + vel), 120, 17000)
  f.frequency.setValueAtTime(cut, t)
  f.frequency.exponentialRampToValueAtTime(Math.max(160, cut * 0.35), t + Math.max(0.08, len))
  const o1 = c.createOscillator(), o2 = c.createOscillator()
  o1.type = p.wave; o2.type = p.wave === 'sine' ? 'triangle' : p.wave
  o1.frequency.value = base; o2.frequency.value = base * (1 + p.det / 1200)
  const g2 = c.createGain(); g2.gain.value = 0.4
  o1.connect(f); o2.connect(g2); g2.connect(f)
  let node = f
  if (p.drive > 0.05) {
    const ws = c.createWaveShaper(), n = 256, curve = new Float32Array(n), k = p.drive * 60
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; curve[i] = (1 + k) * x / (1 + k * Math.abs(x)) }
    ws.curve = curve; f.connect(ws); node = ws
  }
  node.connect(g); g.connect(dest)
  const a = Math.max(0.002, p.atk), d = Math.max(0.05, len + p.dec * 0.4)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.32 * vel, t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
  o1.start(t); o2.start(t); o1.stop(t + a + d + 0.03); o2.stop(t + a + d + 0.03)
}

export function blip(f = 880, d = 0.05, type = 'square', v = 0.08) {
  if (!get().ui.sound) return
  const c = ensure(); if (!c) return
  const t = c.currentTime, o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.value = f
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, t + d)
  o.connect(g); g.connect(N.bus); o.start(t); o.stop(t + d + 0.02)
}
export const click = () => blip(720, 0.045, 'square', 0.06)
let lastHover = 0
export const hover = () => { const n = performance.now(); if (n - lastHover < 80) return; lastHover = n; blip(1380, 0.025, 'sine', 0.03) }
export function whoosh() {
  if (!get().ui.sound) return
  const c = ensure(); if (!c) return
  const t = c.currentTime, s = c.createBufferSource(); s.buffer = noise(c)
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.3
  bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(5000, t + 0.4)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.14, t + 0.07); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52)
  s.connect(bp); bp.connect(g); g.connect(N.bus); s.start(t); s.stop(t + 0.55)
}
export function scratchSound(amount) {
  if (!get().ui.sound) return
  const c = ensure(); if (!c) return
  const t = c.currentTime, s = c.createBufferSource(); s.buffer = noise(c)
  s.playbackRate.value = clamp(0.4 + Math.abs(amount) * 2.5, 0.2, 3)
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900 + Math.abs(amount) * 2600; bp.Q.value = 3
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(clamp(Math.abs(amount) * 0.5, 0.02, 0.22), t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14)
  s.connect(bp); bp.connect(g); g.connect(N.bus); s.start(t); s.stop(t + 0.16)
}

/* -------- single transport -------- */
function player(patch) { set(s => ({ ...s, player: { ...s.player, ...patch } })) }

function scheduleWindow(from, to, when) {
  const src = T.src; if (!src) return
  const spb = 60 / src.bpm
  if (src.kind === 'project') {
    const p = src.project
    const anySolo = p.tracks.some(t => t.solo)
    for (const tr of p.tracks) {
      if (tr.mute || (anySolo && !tr.solo)) continue
      const dest = channel(tr.id, tr)
      const I = inst(tr.inst)
      const auto = p.automation.filter(a => a.trackId === tr.id)
      for (const a of auto) {
        const pts = a.points
        let v = pts[0]?.v ?? 0.5
        for (let i = 0; i < pts.length - 1; i++) {
          if (from >= pts[i].t && from <= pts[i + 1].t) {
            const k = (from - pts[i].t) / Math.max(0.001, pts[i + 1].t - pts[i].t)
            v = pts[i].v + (pts[i + 1].v - pts[i].v) * k
          }
        }
        if (a.param === 'cutoff' && N.chan[tr.id]) N.chan[tr.id].f.frequency.setTargetAtTime(200 + v * 12000, when, 0.05)
        if (a.param === 'gain' && N.chan[tr.id]) N.chan[tr.id].g.gain.setTargetAtTime(v, when, 0.05)
      }
      for (const n of p.notes) {
        if (n.trackId !== tr.id || n.t < from - 1e-6 || n.t >= to - 1e-6) continue
        const at = when + (n.t - from) * spb
        if (I.kind === 'drum') drum(ctx, dest, n.pitch - 36, at, n.vel, tr.params.drive)
        else synth(ctx, dest, n.pitch, at, n.len * spb, n.vel, { ...tr.params, cutoff: tr.params.cutoff * (0.6 + n.fx.tone), drive: clamp(tr.params.drive + n.fx.drive, 0, 1) })
      }
    }
    for (const cl of p.clips || []) {
      if (cl.t >= from && cl.t < to && cl.buffer) {
        const s = ctx.createBufferSource(); s.buffer = cl.buffer
        const g = ctx.createGain(); g.gain.value = 0.9
        s.connect(g); g.connect(N.bus); s.start(when + (cl.t - from) * spb)
      }
    }
  } else if (src.kind === 'dj') {
    for (const k of ['a', 'b', 'bed']) {
      const d = src.dj[k]; if (!d.on || !d.track) continue
      const pat = d.pat
      const steps = src.djSteps || 16
      for (let s = Math.ceil(from * 4); s < to * 4; s++) {
        const off = d.region ? d.region.start * 4 : 0
        const i = (s + off) % (d.track.bars * 16)
        const at = when + (s / 4 - from) * spb
        const rate = Math.pow(2, d.pitch / 12)
        const dest = N.decks[k].g
        if (pat.kick[i]) drum(ctx, dest, 0, at)
        if (pat.snare[i]) drum(ctx, dest, 1, at, 0.8)
        if (pat.hat[i]) drum(ctx, dest, 2, at, 0.7)
        if (pat.clap[i]) drum(ctx, dest, 3, at, 0.7)
        if (pat.bass[i]) synth(ctx, dest, 36 + d.track.root, at, 0.2, 0.9, { ...inst('bass').def, cutoff: 700 * rate })
        if (pat.lead[i]) synth(ctx, dest, pat.pitch[i], at, 0.3, 0.7, { ...inst('pluck').def, cutoff: 3600 * rate })
      }
    }
  } else {
    const tr = src.track, pat = src.pat
    for (let s = Math.ceil(from * 4); s < to * 4; s++) {
      const i = s % (tr.bars * 16)
      const at = when + (s / 4 - from) * spb
      if (pat.kick[i]) drum(ctx, N.bus, 0, at)
      if (pat.snare[i]) drum(ctx, N.bus, 1, at, 0.85)
      if (pat.hat[i]) drum(ctx, N.bus, 2, at, 0.7)
      if (pat.clap[i]) drum(ctx, N.bus, 3, at, 0.7)
      if (pat.bass[i]) synth(ctx, N.bus, 36 + tr.root, at, 0.22, 0.9, inst('bass').def)
      if (pat.lead[i]) synth(ctx, N.bus, pat.pitch[i], at, 0.3, 0.72, inst('pluck').def)
    }
  }
}

function totalBeats() {
  const s = T.src; if (!s) return 16
  if (s.kind === 'project') return s.project.bars * 4
  if (s.kind === 'dj') return 16
  return s.track.bars * 4
}
function pump() {
  if (!ctx || !T.src) return
  const spb = 60 / T.src.bpm
  const total = totalBeats()
  while (T.next < ctx.currentTime + 0.12) {
    const swing = Math.round(T.pos * 4) % 2 === 1 ? 0.25 * ((get().ui.swing ?? 10) / 100) * 0.6 : 0
    scheduleWindow(T.pos, T.pos + 0.25, T.next + swing * spb)
    T.pos = +(T.pos + 0.25).toFixed(4)
    const reg = T.region
    if (reg && T.pos >= reg.end - 1e-6) T.pos = reg.start
    else if (T.pos >= total - 1e-6) {
      if (T.loop || T.src.kind === 'dj') T.pos = reg ? reg.start : 0
      else { finish(); return }
    }
    T.next += 0.25 * spb * (1 / T.rate)
  }
}
function finish() {
  const cb = T.onEnd
  stop(false)
  if (cb) cb()
}

export function stop(update = true) {
  clearInterval(T.timer); T.timer = 0; T.playing = false; T.src = null; T.onEnd = null
  if (N) { const t = ctx.currentTime; N.out.gain.cancelScheduledValues(t) }
  if (update) player({ playing: false, src: null, pos: 0 })
  else player({ playing: false })
}
export function pause() {
  clearInterval(T.timer); T.timer = 0; T.playing = false; player({ playing: false })
}
export function resume() {
  if (!T.src) return false
  const c = ensure(); if (!c) return false
  T.playing = true; T.next = c.currentTime + 0.05
  T.timer = setInterval(pump, 25); pump(); player({ playing: true })
  return true
}
function start(src, opts = {}) {
  stop(false)
  const c = ensure(); if (!c) return false
  T.src = src; T.pos = opts.from ?? 0; T.region = opts.region || null; T.loop = !!opts.loop
  T.onEnd = opts.onEnd || null; T.playing = true; T.rate = 1
  T.next = c.currentTime + 0.06
  applyUI()
  if (src.kind === 'dj') applyDecks(src.dj)
  T.timer = setInterval(pump, 25); pump()
  player({
    src: src.kind === 'project' ? 'project:' + src.project.id : src.kind === 'dj' ? 'dj' : 'track:' + src.track.id,
    playing: true, pos: 0, len: totalBeats() * 60 / src.bpm,
    title: src.kind === 'project' ? src.project.name : src.kind === 'dj' ? 'Диджей-пульт' : src.track.name,
    author: src.kind === 'project' ? 'Студия' : src.kind === 'dj' ? 'Микшер' : src.author,
    authorId: src.kind === 'track' ? src.track.ownerId : null
  })
  return true
}
export function playTrack(track, opts = {}) {
  if (!track) return false
  const pat = trackPattern(track)
  const ok = start({ kind: 'track', track, pat, bpm: track.bpm, author: opts.author || '' }, { ...opts, region: opts.region ?? track.region })
  if (ok && opts.count !== false) countPlay(track.id)
  return ok
}
export function playProject(project, opts = {}) {
  for (const tr of project.tracks) channel(tr.id, tr)
  return start({ kind: 'project', project, bpm: project.bpm }, { ...opts, region: opts.region ?? project.region, loop: opts.loop ?? project.loop })
}
export function playDJ(dj, opts = {}) {
  const prepared = { ...dj }
  for (const k of ['a', 'b', 'bed']) if (prepared[k].track) prepared[k].pat = trackPattern(prepared[k].track)
  return start({ kind: 'dj', dj: prepared, bpm: dj.bpm }, { ...opts, loop: true })
}
export function isPlaying(kind, id) {
  if (!T.playing || !T.src) return false
  if (kind === 'track') return T.src.kind === 'track' && T.src.track.id === id
  if (kind === 'project') return T.src.kind === 'project' && T.src.project.id === id
  return T.src.kind === kind
}
export function toggleTrack(track, author) {
  if (isPlaying('track', track.id)) { pause(); return false }
  return playTrack(track, { author })
}
export function seek(beats) {
  if (!T.src) return
  T.pos = clamp(beats, 0, totalBeats() - 0.25)
  player({ pos: T.pos })
}
export function setRegion(r) { T.region = r; if (r && (T.pos < r.start || T.pos > r.end)) T.pos = r.start }
export function setLoop(v) { T.loop = v }
export function setRate(v) { T.rate = clamp(v, 0.25, 2) }
export function position() { return T.pos }
export function beatsTotal() { return totalBeats() }
export function syncPlayer() { if (T.src) player({ pos: T.pos, len: totalBeats() * 60 / T.src.bpm }) }
export function updateProjectLive(p) { if (T.src?.kind === 'project') { T.src.project = p; for (const tr of p.tracks) channel(tr.id, tr) } }
export function updateDJLive(dj) {
  if (T.src?.kind !== 'dj') return
  for (const k of ['a', 'b', 'bed']) {
    T.src.dj[k] = { ...dj[k], pat: T.src.dj[k].pat }
    if (dj[k].track && T.src.dj[k].track?.id !== dj[k].track.id) T.src.dj[k].pat = trackPattern(dj[k].track)
  }
  T.src.bpm = dj.bpm
  applyDecks(dj)
}

/* -------- recording -------- */
export async function startRec() {
  const c = ensure(); if (!c) throw new Error('Аудио недоступно')
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Микрофон не поддерживается браузером')
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const mr = new MediaRecorder(stream)
  T.chunks = []
  mr.ondataavailable = e => T.chunks.push(e.data)
  T.rec = { mr, stream, started: ctx.currentTime, beat: T.pos }
  mr.start()
  return true
}
export async function stopRec() {
  if (!T.rec) return null
  const { mr, stream, beat } = T.rec
  const blob = await new Promise(res => { mr.onstop = () => res(new Blob(T.chunks, { type: 'audio/webm' })); mr.stop() })
  stream.getTracks().forEach(t => t.stop())
  T.rec = null
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
  return { id: 'cl_' + Math.random().toString(36).slice(2, 8), name: 'Запись ' + new Date().toLocaleTimeString('ru-RU'), t: beat, len: buf.duration * (T.src?.bpm || 110) / 60, buffer: buf, bufferRef: buf }
}

/* -------- offline export -------- */
export async function renderWav(source) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext
  if (!OAC) throw new Error('Офлайн-рендер недоступен')
  const bpm = source.bpm, beats = (source.bars || 4) * 4, spb = 60 / bpm
  const sr = 44100, len = Math.ceil((beats * spb + 1.6) * sr)
  const oc = new OAC(2, len, sr)
  const out = oc.createGain(); out.gain.value = 0.85; out.connect(oc.destination)
  const conv = oc.createConvolver(); conv.buffer = ir(oc)
  const wet = oc.createGain(); wet.gain.value = 0.2; conv.connect(wet); wet.connect(out)
  if (source.kind === 'project') {
    const p = source.project, chans = {}
    p.tracks.forEach(tr => {
      const g = oc.createGain(); g.gain.value = tr.mute ? 0 : tr.gain
      const f = oc.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = tr.params.cutoff; f.Q.value = tr.params.res
      const pn = oc.createStereoPanner ? oc.createStereoPanner() : null
      if (pn) { pn.pan.value = tr.pan; g.connect(f); f.connect(pn); pn.connect(out); pn.connect(conv) } else { g.connect(f); f.connect(out); f.connect(conv) }
      chans[tr.id] = g
    })
    const I = t => inst(t.inst)
    for (const n of p.notes) {
      const tr = p.tracks.find(t => t.id === n.trackId); if (!tr || tr.mute) continue
      const at = 0.05 + n.t * spb
      if (I(tr).kind === 'drum') drum(oc, chans[tr.id], n.pitch - 36, at, n.vel, tr.params.drive)
      else synth(oc, chans[tr.id], n.pitch, at, n.len * spb, n.vel, tr.params)
    }
  } else {
    const tr = source.track, pat = trackPattern(tr)
    for (let i = 0; i < tr.bars * 16; i++) {
      const at = 0.05 + i * spb / 4
      if (pat.kick[i]) drum(oc, out, 0, at)
      if (pat.snare[i]) drum(oc, out, 1, at, 0.85)
      if (pat.hat[i]) drum(oc, out, 2, at, 0.7)
      if (pat.clap[i]) drum(oc, out, 3, at, 0.7)
      if (pat.bass[i]) synth(oc, out, 36 + tr.root, at, 0.22, 0.9, inst('bass').def)
      if (pat.lead[i]) synth(oc, out, pat.pitch[i], at, 0.3, 0.72, inst('pluck').def)
    }
  }
  const buf = await oc.startRendering()
  const ch = buf.numberOfChannels, n = buf.length, bytes = 44 + n * ch * 2
  const ab = new ArrayBuffer(bytes), v = new DataView(ab)
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, bytes - 8, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true)
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, n * ch * 2, true)
  const data = Array.from({ length: ch }, (_, i) => buf.getChannelData(i))
  let o = 44
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const x = clamp(data[c][i], -1, 1); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2 }
  return new Blob([ab], { type: 'audio/wav' })
}
export function download(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
export function roomAdvance(roomId) {
  const tr = nextRoomTrack(roomId)
  if (tr) playTrack(tr, { onEnd: () => roomAdvance(roomId), author: 'Эфир' })
}