import { get, set, cl, hz, inst, pattern, TR, dn, countPlay } from './core'
import { getReady, sampleKey, melodicKey, MELODIC, startWarm } from './samples'

let ctx = null, M = null
const nz = new WeakMap(), bufCache = new Map()
let REG = null
let rebuildTimer = 0

const T = {
  kind: null, playing: false, t0: 0, off: 0, dur: 0, bpm: 110,
  region: null, loop: false, bs: null, timer: 0, cur: 0,
  onEnd: null, rate: 1, proj: null, ch: null, dj: null, djRaw: null,
  pat: null, tr: null, scr: { a: 0, b: 0, bed: 0 }, rec: null, restart: null, sig: null
}

export const audioCtx = () => ctx
const isAB = b => (typeof AudioBuffer !== 'undefined' && b instanceof AudioBuffer)
const fin = (v, d) => (Number.isFinite(v) ? v : d)

function saneParams(p) {
  const o = {}
  for (const k in p) { const v = p[k]; o[k] = typeof v === 'number' ? fin(v, 0) : v }
  o.cutoff = o.cutoff || 4000; o.res = o.res || 1
  o.atk = o.atk ?? 0.005; o.dec = o.dec ?? 0.3
  o.drive = o.drive || 0; o.det = o.det || 0
  o.unison = o.unison || 1; o.oscMix = o.oscMix ?? 0.4
  o.fm = o.fm || 0; o.oct = o.oct || 0
  o.tune = o.tune || 1; o.decay = o.decay || 1; o.snap = o.snap ?? 0.6
  o.wave = o.wave || 'sawtooth'
  return o
}

const R = n => {
  if (!REG) return n
  REG.push(n)
  n.onended = () => { const i = REG.indexOf(n); if (i >= 0) REG.splice(i, 1) }
  return n
}
function killReg() {
  if (!REG) { REG = []; return }
  for (const n of REG.slice()) {
    try { n.onended = null; n.stop() } catch (e) {}
    try { n.disconnect() } catch (e) {}
  }
  REG = []
}
function noise(c) {
  if (nz.has(c)) return nz.get(c)
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  nz.set(c, b); return b
}
function ir(c, dur) {
  const n = Math.max(1, Math.floor(c.sampleRate * cl(dur, 0.1, 5)))
  const b = c.createBuffer(2, n, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.4)
  }
  return b
}
function curve(a, w) {
  const n = 1024, c = new Float32Array(n), k = a * 90 + 1
  for (let i = 0; i < n; i++) {
    const x = i * 2 / n - 1
    c[i] = w > 0.5 ? Math.tanh(k * x) / Math.tanh(k) : (1 + k) * x / (1 + k * Math.abs(x))
  }
  return c
}

export function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  const bus = ctx.createGain()
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.6
  const cv = ctx.createConvolver(); cv.buffer = ir(ctx, 2)
  const wet = ctx.createGain(), out = ctx.createGain(), cp = ctx.createDynamicsCompressor()
  cp.threshold.value = -10; cp.ratio.value = 3; cp.knee.value = 14; cp.release.value = 0.22
  const an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = 0.74
  bus.connect(f); f.connect(out); f.connect(cv); cv.connect(wet); wet.connect(out)
  out.connect(cp); cp.connect(ctx.destination); cp.connect(an)
  const decks = {}
  for (const k of ['a', 'b', 'bed']) {
    const g = ctx.createGain()
    const lo = ctx.createBiquadFilter(), mid = ctx.createBiquadFilter(), hi = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), cr = ctx.createGain()
    lo.type = 'lowshelf'; lo.frequency.value = 200
    mid.type = 'peaking'; mid.frequency.value = 1100; mid.Q.value = 0.9
    hi.type = 'highshelf'; hi.frequency.value = 4200
    lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 2
    g.connect(lo); lo.connect(mid); mid.connect(hi); hi.connect(lp); lp.connect(cr); cr.connect(bus)
    decks[k] = { g, lo, mid, hi, lp, cr }
  }
  M = { bus, f, cv, wet, out, cp, an, decks }
  applyUI()
  startWarm()
  return ctx
}

export function applyUI() {
  if (!M || !ctx) return
  const u = get().ui, t = ctx.currentTime
  M.out.gain.setTargetAtTime(u.sound ? u.vol : 0, t, 0.02)
  M.wet.gain.setTargetAtTime(u.verb / 100 * 0.5, t, 0.05)
  M.f.frequency.setTargetAtTime(u.cutoff, t, 0.03)
}

function fx(c, type, p0, at0, life0) {
  const p = saneParams(p0)
  const at = fin(at0, c.currentTime)
  const life = Math.max(0.05, fin(life0, 0.5))
  const i = c.createGain(), o = c.createGain(), dry = c.createGain(), wet = c.createGain(), P = {}
  const end = at + life
  const mix = v => { const m = cl(fin(v, 0.5), 0, 1); dry.gain.value = 1 - m; wet.gain.value = m }
  const wetTo = n => { i.connect(dry); dry.connect(o); n.connect(wet); wet.connect(o) }
  const L = (fr, depth, target) => {
    const os = R(c.createOscillator()), g = c.createGain()
    os.frequency.value = Math.max(0.01, fin(fr, 1)); g.gain.value = fin(depth, 0)
    os.connect(g); g.connect(target); os.start(at); os.stop(end + 0.05)
    return g
  }
  switch (type) {
    case 'reverb': {
      const cv = c.createConvolver(); cv.buffer = ir(c, cl(p.size, 0.1, 5))
      const df = c.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = cl(p.damp, 200, 16000)
      i.connect(df); df.connect(cv); wetTo(cv); mix(p.mix)
      P.mix = wet.gain; P.damp = df.frequency; break
    }
    case 'delay': {
      const d = c.createDelay(2), fb = c.createGain()
      d.delayTime.value = cl(p.time, 0.01, 1.9); fb.gain.value = cl(p.fb, 0, 0.95)
      i.connect(d); d.connect(fb); fb.connect(d); wetTo(d); mix(p.mix)
      P.time = d.delayTime; P.fb = fb.gain; P.mix = wet.gain; break
    }
    case 'chorus': {
      const d = c.createDelay(0.06); d.delayTime.value = 0.018
      L(p.rate, 0.006 * p.depth, d.delayTime)
      i.connect(d); wetTo(d); mix(p.mix); P.mix = wet.gain; break
    }
    case 'flanger': {
      const d = c.createDelay(0.03), fb = c.createGain()
      d.delayTime.value = 0.005; fb.gain.value = cl(p.fb, 0, 0.95)
      L(p.rate, 0.004 * p.depth, d.delayTime)
      i.connect(d); d.connect(fb); fb.connect(d); wetTo(d); mix(0.5); P.fb = fb.gain; break
    }
    case 'phaser': {
      let cur = i
      const stages = cl(Math.round(p.stages), 2, 8)
      for (let k = 0; k < stages; k++) {
        const ap = c.createBiquadFilter(); ap.type = 'allpass'
        ap.frequency.value = 700 + k * 420; ap.Q.value = 1.4
        L(p.rate, 500 * p.depth, ap.frequency)
        cur.connect(ap); cur = ap
      }
      cur.connect(o); i.connect(dry); dry.gain.value = 0.5; dry.connect(o); break
    }
    case 'distortion': {
      const ws = c.createWaveShaper(); ws.curve = curve(cl(p.drive, 0, 1), 0); ws.oversample = '2x'
      const t = c.createBiquadFilter(); t.type = 'lowpass'; t.frequency.value = cl(p.tone, 200, 16000)
      i.connect(ws); ws.connect(t); wetTo(t); mix(p.mix)
      P.tone = t.frequency; P.mix = wet.gain; break
    }
    case 'saturation': {
      const ws = c.createWaveShaper(); ws.curve = curve(cl(p.amount, 0, 1), cl(p.warmth, 0, 1)); ws.oversample = '2x'
      i.connect(ws); wetTo(ws); mix(p.mix); P.mix = wet.gain; break
    }
    case 'bitcrusher': {
      const ws = c.createWaveShaper()
      const st = Math.pow(2, cl(Math.round(p.bits), 1, 16))
      const n = 2048, cv2 = new Float32Array(n)
      for (let k = 0; k < n; k++) { const x = k * 2 / n - 1; cv2[k] = Math.round(x * st) / st }
      ws.curve = cv2
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cl(1200 + p.rate * 14000, 200, 18000)
      i.connect(ws); ws.connect(lp); wetTo(lp); mix(p.mix)
      P.mix = wet.gain; P.rate = lp.frequency; break
    }
    case 'eq': {
      let cur = i
      for (const [t, fr, k] of [['lowshelf', 140, 'low'], ['peaking', 620, 'lowmid'], ['peaking', 2600, 'himid'], ['highshelf', 8200, 'high']]) {
        const b = c.createBiquadFilter(); b.type = t; b.frequency.value = fr; b.Q.value = 1
        b.gain.value = cl(p[k], -18, 18)
        cur.connect(b); cur = b; P[k] = b.gain
      }
      cur.connect(o); break
    }
    case 'compressor': {
      const d = c.createDynamicsCompressor()
      d.threshold.value = cl(p.thresh, -60, 0); d.ratio.value = cl(p.ratio, 1, 20)
      d.attack.value = cl(p.attack, 0.001, 0.3); d.release.value = cl(p.release, 0.02, 1); d.knee.value = 8
      i.connect(d); d.connect(o); P.thresh = d.threshold; P.ratio = d.ratio; break
    }
    case 'limiter': {
      const d = c.createDynamicsCompressor()
      d.threshold.value = cl(p.ceiling, -24, 0); d.ratio.value = 20
      d.attack.value = 0.002; d.release.value = cl(p.release, 0.01, 0.5); d.knee.value = 0
      i.connect(d); d.connect(o); P.ceiling = d.threshold; break
    }
    case 'sidechain': {
      const g = c.createGain(); g.gain.value = 1 - cl(p.depth, 0, 1) * 0.5
      const lfo = L(p.rate, cl(p.depth, 0, 1) * 0.5, g.gain)
      i.connect(g); g.connect(o); P.depth = lfo.gain; break
    }
    case 'pitchshift': {
      const d = c.createDelay(0.1); d.delayTime.value = 0.012 + Math.abs(cl(p.semi, -24, 24)) * 0.001
      i.connect(d); d.connect(o); break
    }
    case 'timestretch': {
      const d = c.createDelay(0.2); d.delayTime.value = Math.abs(cl(p.factor, 0.25, 2) - 1) * 0.02
      i.connect(d); d.connect(o); P.factor = d.delayTime; break
    }
    case 'stereo': {
      const pn = c.createStereoPanner ? c.createStereoPanner() : null
      const g = c.createGain(); g.gain.value = cl(p.width, 0, 2)
      i.connect(g)
      if (pn) { pn.pan.value = cl(p.pan, -1, 1); g.connect(pn); pn.connect(o); P.pan = pn.pan } else g.connect(o)
      P.width = g.gain; break
    }
    case 'vinyl': {
      const src = R(c.createBufferSource()); src.buffer = noise(c); src.loop = true
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.7
      const ng = c.createGain(); ng.gain.value = cl(p.noise, 0, 1) * 0.05
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cl(14000 - p.age * 9000, 800, 16000)
      src.connect(bp); bp.connect(ng); ng.connect(o)
      i.connect(lp); lp.connect(o)
      const wob = c.createDelay(0.05); wob.delayTime.value = 0.004
      L(0.7, cl(p.wobble, 0, 1) * 0.003, wob.delayTime)
      i.connect(wob); wob.connect(lp)
      src.start(at); src.stop(end + 0.1)
      P.noise = ng.gain; P.age = lp.frequency; break
    }
    default: i.connect(o)
  }
  return { i, o, P }
}

function chain(c, tr, dest, at, life) {
  const inp = c.createGain()
  let cur = inp
  const handles = {}
  for (const f of tr.fx || []) {
    if (!f.on) continue
    const n = fx(c, f.type, f.params, at, life)
    cur.connect(n.i); cur = n.o; handles[f.id] = n.P
  }
  const g = c.createGain(); g.gain.value = tr.mute ? 0 : cl(tr.gain, 0, 2)
  const pn = c.createStereoPanner ? c.createStereoPanner() : null
  cur.connect(g)
  if (pn) { pn.pan.value = cl(tr.pan, -1, 1); g.connect(pn); pn.connect(dest) } else g.connect(dest)
  return { inp, g, pn, handles }
}

function drum(c, dest, idx0, t0, vel0, p0, instId) {
  const p = saneParams(p0)
  const t = Math.max(fin(t0, c.currentTime), c.currentTime + 0.0005)
  const vel = cl(fin(vel0, 0.9), 0, 1.5)
  const idx = Math.round(fin(idx0, 0))
  const key = instId ? sampleKey(instId, ((idx % 8) + 8) % 8) : null
  const buf = key ? getReady(key) : null
  if (isAB(buf)) {
    const s = R(c.createBufferSource()); s.buffer = buf
    s.playbackRate.value = cl(p.tune * (1 + (T.scr.a || T.scr.b || 0) * 0.3), 0.2, 4)
    const g = c.createGain(); g.gain.value = vel
    s.connect(g); g.connect(dest)
    s.start(t)
    return
  }
  const g = c.createGain(); g.connect(dest)
  const k = ((idx % 8) + 8) % 8, tu = p.tune, de = p.decay, sn = p.snap
  const N = () => { const s = R(c.createBufferSource()); s.buffer = noise(c); return s }
  const O = (ty, fq) => { const o = R(c.createOscillator()); o.type = ty; o.frequency.value = Math.max(20, fin(fq, 200)); return o }
  if (k === 0 || k === 6) {
    const o = O('sine', (k === 6 ? 118 : 158) * tu)
    o.frequency.exponentialRampToValueAtTime((k === 6 ? 30 : 44) * tu, t + 0.14 * de)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(1.05 * vel, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4 * de)
    o.connect(g); o.start(t); o.stop(t + 0.45 * de + 0.05)
  } else if (k === 1) {
    const s = N(), bp = c.createBiquadFilter(), o = O('triangle', 188 * tu), og = c.createGain()
    bp.type = 'bandpass'; bp.frequency.value = 1850 * tu; bp.Q.value = 0.8; og.gain.value = 0.3 * sn
    s.connect(bp); bp.connect(g); o.connect(og); og.connect(g)
    g.gain.setValueAtTime(0.7 * vel, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19 * de)
    s.start(t); s.stop(t + 0.2); o.start(t); o.stop(t + 0.2)
  } else if (k === 2 || k === 7) {
    const s = N(), hp = c.createBiquadFilter()
    hp.type = 'highpass'; hp.frequency.value = (k === 7 ? 5200 : 7800) * tu
    s.connect(hp); hp.connect(g)
    g.gain.setValueAtTime(0.26 * vel * sn, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + (k === 7 ? 0.13 : 0.05) * de)
    s.start(t); s.stop(t + 0.16)
  } else if (k === 3) {
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.3; bp.connect(g)
    for (let j = 0; j < 3; j++) { const s = N(); s.connect(bp); s.start(t + j * 0.011); s.stop(t + j * 0.011 + 0.05) }
    g.gain.setValueAtTime(0.58 * vel, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22 * de)
  } else if (k === 4) {
    const o = O('sine', 232 * tu)
    o.frequency.exponentialRampToValueAtTime(96 * tu, t + 0.2)
    g.gain.setValueAtTime(0.55 * vel, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3 * de)
    o.connect(g); o.start(t); o.stop(t + 0.32)
  } else {
    const o = O('square', 845 * tu), hp = c.createBiquadFilter()
    hp.type = 'highpass'; hp.frequency.value = 620
    o.connect(hp); hp.connect(g)
    g.gain.setValueAtTime(0.24 * vel, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045 * de)
    o.start(t); o.stop(t + 0.06)
  }
}

function synth(c, dest, midi0, t0, len0, vel0, p0, detune0, instId) {
  const p = saneParams(p0)
  const midi = fin(midi0, 60)
  const t = Math.max(fin(t0, c.currentTime), c.currentTime + 0.0005)
  const len = Math.max(0.02, fin(len0, 0.25))
  const vel = cl(fin(vel0, 0.8), 0, 1.5)
  const detune = fin(detune0, 0)
  const cut = cl(p.cutoff * (0.5 + vel), 120, 17000)

  const mbuf = instId ? getReady(melodicKey(instId)) : null
  if (isAB(mbuf) && MELODIC[instId]) {
    const baseMidi = MELODIC[instId].midi
    const rate = cl(Math.pow(2, (midi - baseMidi) / 12) * Math.pow(2, detune / 1200), 0.25, 4)
    const s = R(c.createBufferSource()); s.buffer = mbuf; s.playbackRate.value = rate
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = cl(p.res, 0.1, 20)
    f.frequency.setValueAtTime(cut, t)
    f.frequency.exponentialRampToValueAtTime(Math.max(160, cut * 0.35), t + Math.max(0.08, len))
    let node = f
    if (p.drive > 0.05) { const ws = c.createWaveShaper(); ws.curve = curve(p.drive, 0.4); f.connect(ws); node = ws }
    const g = c.createGain()
    s.connect(f); node.connect(g); g.connect(dest)
    const a = Math.max(0.002, p.atk), rel = Math.max(0.06, p.dec)
    const d = Math.max(0.05, len) + rel
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.5 * vel, t + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
    s.start(t); s.stop(t + a + d + 0.05)
    return
  }

  const g = c.createGain(), f = c.createBiquadFilter()
  f.type = 'lowpass'; f.Q.value = cl(p.res, 0.1, 20)
  const base = Math.max(20, hz(midi + p.oct * 12) * Math.pow(2, detune / 12))
  f.frequency.setValueAtTime(cut, t)
  f.frequency.exponentialRampToValueAtTime(Math.max(160, cut * 0.35), t + Math.max(0.08, len))
  const uni = cl(Math.round(p.unison), 1, 8), mixv = cl(p.oscMix, 0, 1)
  const oscs = []
  for (let v = 0; v < uni; v++) {
    const o = R(c.createOscillator()); o.type = p.wave
    o.frequency.value = base * Math.pow(2, ((v - (uni - 1) / 2) * p.det) / 1200)
    const og = c.createGain(); og.gain.value = v === 0 ? 1 : mixv / uni
    o.connect(og); og.connect(f); oscs.push(o)
  }
  if (p.fm > 0.01) {
    const m = R(c.createOscillator()); m.frequency.value = base * 2
    const mg = c.createGain(); mg.gain.value = p.fm * base
    m.connect(mg); mg.connect(oscs[0].frequency)
    m.start(t); m.stop(t + len + p.dec + 0.1)
  }
  let node = f
  if (p.drive > 0.05) { const ws = c.createWaveShaper(); ws.curve = curve(p.drive, 0.4); f.connect(ws); node = ws }
  node.connect(g); g.connect(dest)
  const a = Math.max(0.002, p.atk), rel = Math.max(0.06, p.dec)
  const d = Math.max(0.05, len) + rel
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.32 * vel, t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
  const stopAt = t + a + d + 0.03
  oscs.forEach(o => { o.start(t); o.stop(stopAt) })
}

function applyAuto(c, proj, ch, t0, spb) {
  for (const a of proj.automation || []) {
    const chn = ch[a.trackId]; if (!chn) continue
    let param = null
    if (a.target === 'track.gain') param = chn.g.gain
    else if (a.target === 'track.pan') param = chn.pn ? chn.pn.pan : null
    else if (a.target.startsWith('fx:')) {
      const parts = a.target.split(':')
      param = chn.handles[parts[1]] ? chn.handles[parts[1]][parts[2]] : null
    }
    if (!param) continue
    const pts = [...a.points].sort((x, y) => x.t - y.t)
    param.cancelScheduledValues(t0)
    for (const p of pts) param.linearRampToValueAtTime(a.target === 'track.pan' ? p.v * 2 - 1 : p.v, t0 + p.t * spb)
  }
}

function noteLen(proj, tr, n, spb) {
  const I = inst(tr.inst)
  const cap = I.sustain || (I.model && I.model.sustain)
  if (!cap || tr.sustain === false) return n.len * spb
  let next = Infinity
  for (const m of proj.notes) {
    if (m.trackId !== tr.id) continue
    if (m.t > n.t + 1e-6 && m.t < next) next = m.t
  }
  const until = next === Infinity ? n.len : next - n.t
  return Math.max(n.len, until) * spb + 0.35
}

function scheduleAll(c, proj, ch, t0, spb, from, to) {
  const solo = proj.tracks.some(t => t.solo)
  const totalBeats = proj.bars * 4
  for (const tr of proj.tracks) {
    if (tr.mute || (solo && !tr.solo)) continue
    const I = inst(tr.inst)
    if (tr.kind === 'audio') {
      for (const clip of proj.clips || []) {
        if (clip.trackId !== tr.id || !isAB(clip.buf)) continue
        if (clip.t < from - 0.001 || clip.t >= to || clip.t >= totalBeats) continue
        const s = R(c.createBufferSource()); s.buffer = clip.buf; s.playbackRate.value = cl(clip.rate || 1, 0.25, 4)
        s.connect(ch[tr.id].inp)
        const dur = Math.max(0.05, (clip.buf.duration - (clip.offset || 0)) / (clip.rate || 1))
        s.start(Math.max(c.currentTime + 0.0005, t0 + (clip.t - from) * spb), clip.offset || 0, dur)
      }
      continue
    }
    for (const n of proj.notes) {
      if (n.trackId !== tr.id || n.t < from - 1e-6 || n.t >= to || n.t >= totalBeats) continue
      const at = Math.max(t0 + (n.t - from) * spb, c.currentTime + 0.0005)
      const len = noteLen(proj, tr, n, spb)
      let dest = ch[tr.id].inp
      if (n.fx && n.fx.length) {
        const nin = c.createGain()
        let cur = nin
        for (const f of n.fx) {
          if (!f.on) continue
          const node = fx(c, f.type, f.params, at, len + 0.4)
          cur.connect(node.i); cur = node.o
        }
        cur.connect(dest); dest = nin
      }
      if (I.kind === 'drum') drum(c, dest, n.pitch - 36, at, n.vel, tr.params, tr.inst)
      else synth(c, dest, n.pitch, at, len, n.vel, {
        ...tr.params,
        cutoff: (tr.params.cutoff ?? 4000) * (0.6 + (n.tone ?? 0.5)),
        drive: cl((tr.params.drive || 0) + (n.drive || 0), 0, 1)
      }, 0, tr.inst)
    }
  }
}

const pos = () => (!ctx || !T.kind) ? T.off : (T.playing ? cl(T.off + (ctx.currentTime - T.t0) * T.rate, T.off, T.dur) : T.off)
const notify = () => set(s => ({ ...s, player: { ...s.player, playing: T.playing } }))

function teardown() {
  clearInterval(T.timer); T.timer = 0
  clearTimeout(rebuildTimer); rebuildTimer = 0
  killReg()
  if (T.bs) { try { T.bs.onended = null; T.bs.stop() } catch (e) {} T.bs = null }
  T.playing = false
}
function stopAll() {
  teardown()
  T.kind = null; T.off = 0; T.dur = 0; T.region = null; T.loop = false
  T.onEnd = null; T.restart = null; T.rate = 1; T.sig = null
  T.scr = { a: 0, b: 0, bed: 0 }
  T.proj = null; T.ch = null; T.dj = null; T.djRaw = null; T.pat = null; T.tr = null
  notify()
}
function finish() { const cb = T.onEnd; stopAll(); if (cb) cb() }

function scheduleKind(from, to, at, spb) {
  if (T.kind === 'project') {
    if (T.proj && T.ch) scheduleAll(ctx, T.proj, T.ch, at, spb, from, to)
    return
  }
  if (T.kind === 'pattern') {
    if (!T.pat || !T.tr) return
    const p = T.pat, tr = T.tr, len = Math.max(1, tr.bars * 16)
    for (let s = Math.ceil(from * 4); s < to * 4; s++) {
      const i = ((s % len) + len) % len
      const t = Math.max(at + (s / 4 - from) * spb, ctx.currentTime + 0.0005)
      if (p.kick[i]) drum(ctx, M.bus, 0, t, 1, inst('d909').def, 'd909')
      if (p.snare[i]) drum(ctx, M.bus, 1, t, 0.85, inst('d909').def, 'd909')
      if (p.hat[i]) drum(ctx, M.bus, 2, t, 0.7, inst('d909').def, 'd909')
      if (p.clap[i]) drum(ctx, M.bus, 3, t, 0.7, inst('d909').def, 'd909')
      if (p.bass[i]) synth(ctx, M.bus, 36 + tr.root, t, 0.22, 0.9, inst('b808').def, 0, 'b808')
      if (p.lead[i]) synth(ctx, M.bus, p.pitch[i], t, 0.3, 0.72, inst('kpluck').def, 0, 'kpluck')
    }
    return
  }
  if (T.kind === 'dj') {
    if (!T.dj) return
    const s0 = Math.ceil(from * 4)
    for (const k of ['a', 'b', 'bed']) {
      const d = T.dj[k]
      if (!d || !d.on || !d.tr || !d.pat) continue
      const p = d.pat, len = Math.max(1, d.tr.bars * 16)
      const base = d.region ? d.region.start * 4 : 0
      const span = d.region ? Math.max(4, (d.region.end - d.region.start) * 4) : len
      const wrapIdx = x => base + ((((x - base) % span) + span) % span)
      const scr = T.scr[k] || 0
      const rt = Math.pow(2, (d.pitch || 0) / 12) * (1 + (k === 'bed' ? 0 : scr * 1.2))
      const baseIdx = Math.floor(d.posBeats ?? base)
      for (let s = s0; s < to * 4; s++) {
        const i = wrapIdx(baseIdx + (s - s0))
        const t = Math.max(at + (s / 4 - from) * spb, ctx.currentTime + 0.0005)
        const dest = M.decks[k].g
        if (p.kick[i]) drum(ctx, dest, 0, t, 1, inst('d909').def, 'd909')
        if (p.snare[i]) drum(ctx, dest, 1, t, 0.8, inst('d909').def, 'd909')
        if (p.hat[i]) drum(ctx, dest, 2, t, 0.7, inst('d909').def, 'd909')
        if (p.clap[i]) drum(ctx, dest, 3, t, 0.7, inst('d909').def, 'd909')
        if (p.bass[i]) synth(ctx, dest, 36 + d.tr.root, t, 0.22, 0.9, { ...inst('b808').def, cutoff: cl(700 * rt, 120, 16000) }, scr * 16, 'b808')
        if (p.lead[i]) synth(ctx, dest, p.pitch[i], t, 0.3, 0.72, { ...inst('kpluck').def, cutoff: cl(3600 * rt, 120, 16000) }, scr * 16, 'kpluck')
      }
    }
  }
}

function advanceDecks(stepBeats) {
  if (!T.dj) return
  for (const k of ['a', 'b', 'bed']) {
    const d = T.dj[k]; if (!d) continue
    const len = d.tr ? Math.max(1, d.tr.bars * 16) : 16
    const base = d.region ? d.region.start * 4 : 0
    const span = d.region ? Math.max(4, (d.region.end - d.region.start) * 4) : len
    const rate = cl(d.scrRate || 1, 0.2, 3) * Math.pow(2, (d.pitch || 0) / 12)
    let pb = (d.posBeats ?? base) + stepBeats * 4 * rate
    pb = base + (((pb - base) % span) + span) % span
    d.posBeats = pb
  }
}

function tick() {
  if (!ctx || !T.kind || T.kind === 'buffer' || !T.playing) return
  const spb = 60 / T.bpm, cur = pos(), beat = cur / spb, total = T.dur / spb
  let guard = 0
  while (T.cur < beat + 0.5 && guard++ < 24) {
    const from = T.cur, to = Math.min(T.cur + 0.25, total)
    if (to <= from + 1e-9) {
      if (T.loop || T.kind === 'dj') { T.cur = (T.region && T.kind !== 'dj') ? T.region.start : 0; T.off = T.cur * spb; T.t0 = ctx.currentTime; break }
      finish(); return
    }
    scheduleKind(from, to, ctx.currentTime + (from * spb - cur), spb)
    if (T.kind === 'dj') advanceDecks(to - from)
    T.cur = to
    if (T.region && T.kind !== 'dj' && T.cur >= T.region.end - 1e-6) { T.cur = T.region.start; T.off = T.cur * spb; T.t0 = ctx.currentTime; break }
    if (T.cur >= total - 1e-6) {
      if (T.loop || T.kind === 'dj') { T.cur = (T.region && T.kind !== 'dj') ? T.region.start : 0; T.off = T.cur * spb; T.t0 = ctx.currentTime; break }
      finish(); return
    }
  }
}

function startBuf(buf, meta, opts) {
  stopAll()
  const c = ensure(); if (!c || !isAB(buf)) return false
  REG = []
  const s = R(c.createBufferSource()); s.buffer = buf; s.connect(M.bus)
  const off = cl(opts.from || 0, 0, Math.max(0, buf.duration - 0.05))
  s.start(0, off)
  T.bs = s; T.kind = 'buffer'; T.playing = true; T.t0 = c.currentTime; T.off = off; T.dur = buf.duration
  T.onEnd = opts.onEnd || null
  T.restart = from => A.playTrack(T.tr, { ...opts, from, count: false })
  s.onended = () => {
    if (T.bs !== s) return
    T.bs = null
    const cb = T.onEnd
    stopAll()
    if (cb) cb()
  }
  set(x => ({ ...x, player: { ...x.player, ...meta, playing: true } }))
  applyUI()
  return true
}

function startLive(kind, meta, bpm, dur, opts, setup, restart) {
  stopAll()
  const c = ensure(); if (!c) return false
  REG = []
  T.kind = kind; T.bpm = bpm; T.dur = Math.max(0.25, dur); T.playing = true; T.t0 = c.currentTime
  T.off = cl(opts.from || 0, 0, T.dur); T.cur = T.off / (60 / bpm)
  T.region = opts.region || null; T.loop = !!opts.loop; T.onEnd = opts.onEnd || null; T.restart = restart
  if (T.region && T.kind !== 'dj' && (T.cur < T.region.start || T.cur > T.region.end)) { T.cur = T.region.start; T.off = T.cur * 60 / bpm }
  if (setup) setup()
  T.timer = setInterval(tick, 25)
  tick()
  set(x => ({ ...x, player: { ...x.player, ...meta, playing: true } }))
  applyUI()
  return true
}

function peaksOf(buf, n) {
  const d = buf.getChannelData(0)
  const step = Math.floor(d.length / n) || 1
  const peaks = []
  for (let i = 0; i < n; i++) {
    let mx = 0
    for (let j = 0; j < step; j += 8) mx = Math.max(mx, Math.abs(d[i * step + j] || 0))
    peaks.push(Math.min(1, mx))
  }
  return peaks
}

export async function renderProject(proj) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext
  if (!OAC) throw new Error('Офлайн-рендер недоступен')
  const spb = 60 / proj.bpm, beats = proj.bars * 4, sr = 44100, tail = 0.8
  const oc = new OAC(2, Math.ceil((beats * spb + tail) * sr), sr)
  const out = oc.createGain(); out.gain.value = 0.85
  const cp = oc.createDynamicsCompressor()
  cp.threshold.value = -6; cp.ratio.value = 2; cp.knee.value = 6; cp.release.value = 0.25
  out.connect(cp); cp.connect(oc.destination)
  const prev = REG; REG = null
  const ch = {}
  for (const tr of proj.tracks) ch[tr.id] = chain(oc, tr, out, 0.05, beats * spb + tail)
  for (const tr of proj.tracks) {
    if (tr.kind !== 'audio') continue
    for (const clip of proj.clips || []) {
      if (clip.trackId !== tr.id || !clip.data) continue
      if (isAB(clip.buf)) continue
      clip.buf = null
      try {
        const bin = Uint8Array.from(atob(clip.data), ch2 => ch2.charCodeAt(0))
        const decoded = await oc.decodeAudioData(bin.buffer)
        if (isAB(decoded)) clip.buf = decoded
      } catch (e) { clip.buf = null }
    }
  }
  applyAuto(oc, proj, ch, 0.05, spb)
  scheduleAll(oc, proj, ch, 0.05, spb, 0, beats + 0.001)
  const buf = await oc.startRendering()
  REG = prev
  return { buf, peaks: peaksOf(buf, 180), duration: buf.duration }
}

export async function renderTrack(tr) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext
  if (!OAC) throw new Error('Офлайн-рендер недоступен')
  const spb = 60 / tr.bpm, beats = tr.bars * 4, sr = 44100, tail = 0.5
  const oc = new OAC(2, Math.ceil((beats * spb + tail) * sr), sr)
  const out = oc.createGain(); out.gain.value = 0.85
  const cp = oc.createDynamicsCompressor()
  cp.threshold.value = -6; cp.ratio.value = 2; cp.knee.value = 6; cp.release.value = 0.25
  out.connect(cp); cp.connect(oc.destination)
  const prev = REG; REG = null
  const p = pattern(tr), len = Math.max(1, tr.bars * 16)
  for (let s = 0; s < beats * 4; s++) {
    const i = s % len, t = 0.05 + (s / 4) * spb
    if (p.kick[i]) drum(oc, out, 0, t, 1, inst('d909').def, 'd909')
    if (p.snare[i]) drum(oc, out, 1, t, 0.85, inst('d909').def, 'd909')
    if (p.hat[i]) drum(oc, out, 2, t, 0.7, inst('d909').def, 'd909')
    if (p.clap[i]) drum(oc, out, 3, t, 0.7, inst('d909').def, 'd909')
    if (p.bass[i]) synth(oc, out, 36 + tr.root, t, 0.22, 0.9, inst('b808').def, 0, 'b808')
    if (p.lead[i]) synth(oc, out, p.pitch[i], t, 0.3, 0.72, inst('kpluck').def, 0, 'kpluck')
  }
  const buf = await oc.startRendering()
  REG = prev
  return { buf, peaks: peaksOf(buf, 180), duration: buf.duration }
}

export function wav(buf) {
  const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate, bytes = 44 + n * ch * 2
  const ab = new ArrayBuffer(bytes), v = new DataView(ab)
  const st = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  st(0, 'RIFF'); v.setUint32(4, bytes - 8, true); st(8, 'WAVE'); st(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true)
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true)
  st(36, 'data'); v.setUint32(40, n * ch * 2, true)
  const dd = Array.from({ length: ch }, (_, i) => buf.getChannelData(i))
  let o = 44
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const x = cl(dd[c][i], -1, 1)
      v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2
    }
  }
  return new Blob([ab], { type: 'audio/wav' })
}

async function trackBuf(tr) {
  if (!tr.snap) return null
  if (bufCache.has(tr.id)) return bufCache.get(tr.id)
  const r = await renderProject(tr.snap)
  bufCache.set(tr.id, r.buf)
  return r.buf
}

const sigOf = p => p.tracks.map(t =>
  t.id + ':' + t.inst + ':' + t.kind + ':' + (t.fx || []).map(f => f.id + f.type + (f.on ? 1 : 0)).join(',')
).join('|')

function liveUpdateParams(p, chMap) {
  const t = ctx.currentTime
  for (const tr of p.tracks) {
    const chn = chMap[tr.id]; if (!chn) continue
    chn.g.gain.setTargetAtTime(tr.mute ? 0 : cl(tr.gain, 0, 2), t, 0.02)
    if (chn.pn) chn.pn.pan.setTargetAtTime(cl(tr.pan, -1, 1), t, 0.02)
    for (const f of tr.fx || []) {
      const P = chn.handles[f.id]; if (!P) continue
      for (const k in P) {
        const v = f.params ? f.params[k] : undefined
        if (typeof v === 'number' && Number.isFinite(v)) {
          try { P[k].setTargetAtTime(v, t, 0.03) } catch (e) {}
        }
      }
    }
  }
}

const A = {
  ensure, applyUI, renderProject, renderTrack, wav, trackBuf, isAB,
  analyser: () => (M ? M.an : null),
  pos, dur: () => T.dur, playing: () => T.playing, kind: () => T.kind,
  curTrack: () => get().player.trackId,
  scratchOf: k => T.scr[k] || 0,
  scratchAmt: () => (Math.abs(T.scr.a || 0) >= Math.abs(T.scr.b || 0) ? (T.scr.a || 0) : (T.scr.b || 0)),
  deckBeats: k => (T.dj && T.dj[k] ? (T.dj[k].posBeats ?? 0) : null),
  async renderAny(tr) { return tr.snap ? renderProject(tr.snap) : renderTrack(tr) },

  stop() { stopAll() },
  pause() { if (!T.kind) return; T.off = pos(); teardown(); notify() },
  resume() { if (!T.kind || !T.restart) return false; return T.restart(T.off) },

  scrubTo(sec) {
    const v = Math.max(0, sec)
    if (T.playing && T.restart) { T.restart(cl(v, 0, T.dur)); return }
    T.off = v
    if (T.dur < v) T.dur = v
    if (T.kind && T.kind !== 'buffer' && ctx) { T.cur = v / (60 / T.bpm); T.t0 = ctx.currentTime }
    notify()
  },

  async playTrack(tr, opts = {}) {
    if (!tr) return false
    ensure()
    T.tr = tr
    const meta = { title: tr.name, author: dn(tr.ownerId), authorId: tr.ownerId, trackId: tr.id }
    const restart = from => A.playTrack(tr, { ...opts, from, count: false })
    if (tr.snap) {
      try {
        const b = await trackBuf(tr)
        if (b) {
          const ok = startBuf(b, meta, opts)
          T.tr = tr; T.restart = restart
          if (ok && opts.count !== false) countPlay(tr.id)
          return ok
        }
      } catch (e) {}
    }
    const pat = pattern(tr)
    const ok = startLive('pattern', meta, tr.bpm, tr.bars * 4 * 60 / tr.bpm,
      { ...opts, region: opts.region ?? tr.region }, () => { T.tr = tr; T.pat = pat }, restart)
    if (ok && opts.count !== false) countPlay(tr.id)
    return ok
  },

  playProject(p, opts = {}) {
    const c = ensure(); if (!c || !p) return false
    const totalSec = p.bars * 4 * 60 / p.bpm
    const region = opts.region ?? p.region
    const loop = opts.loop ?? p.loop
    const restart = from => A.playProject(p, { ...opts, from, region, loop })
    return startLive('project', { title: p.name, author: 'Студия', authorId: null, trackId: null },
      p.bpm, totalSec, { ...opts, region, loop },
      () => {
        const ch = {}
        for (const tr of p.tracks) ch[tr.id] = chain(c, tr, M.bus, c.currentTime, totalSec + 0.6)
        T.proj = p; T.ch = ch; T.sig = sigOf(p)
        applyAuto(c, p, ch, c.currentTime, 60 / p.bpm)
      }, restart)
  },

  playDJ(dj, opts = {}) {
    const c = ensure(); if (!c || !dj) return false
    const restart = from => A.playDJ(T.djRaw || dj, { ...opts, from })
    return startLive('dj', { title: 'Диджей-пульт', author: 'Микшер', authorId: null, trackId: null },
      dj.bpm, 16 * 60 / dj.bpm, { ...opts, loop: true },
      () => {
        T.djRaw = dj; T.dj = {}
        const spb = 60 / dj.bpm
        const fromSteps = Math.floor((T.off / spb) * 4)
        for (const k of ['a', 'b', 'bed']) {
          const reg = dj[k].region
          const base = reg ? reg.start * 4 : 0
          const span = reg ? Math.max(4, (reg.end - reg.start) * 4) : Math.max(1, dj[k].tr ? dj[k].tr.bars * 16 : 16)
          T.dj[k] = {
            ...dj[k],
            pat: dj[k].tr ? pattern(dj[k].tr) : null,
            scrRate: 1,
            posBeats: base + (((fromSteps % span) + span) % span)
          }
        }
        A.updateDJ(dj)
      }, restart)
  },

  updateDJ(dj) {
    if (!M || !ctx || !dj) return
    if (T.kind === 'dj' && T.dj) {
      T.djRaw = dj
      for (const k of ['a', 'b', 'bed']) {
        const prev = T.dj[k] || {}, next = dj[k] || {}
        const changed = (prev.tr && prev.tr.id) !== (next.tr && next.tr.id)
        T.dj[k] = {
          ...next,
          scrRate: prev.scrRate || 1,
          posBeats: changed ? (next.region ? next.region.start * 4 : 0) : (prev.posBeats ?? 0),
          pat: changed ? (next.tr ? pattern(next.tr) : null) : (prev.pat || (next.tr ? pattern(next.tr) : null))
        }
      }
      T.bpm = dj.bpm
    }
    const t = ctx.currentTime
    for (const k of ['a', 'b', 'bed']) {
      const d = dj[k]; if (!d) continue
      const n = M.decks[k]
      n.g.gain.setTargetAtTime(d.on ? (k === 'bed' ? cl(d.vol, 0, 1) : 0.9) : 0, t, 0.03)
      n.lo.gain.setTargetAtTime(cl(d.lo, -12, 12), t, 0.03)
      n.mid.gain.setTargetAtTime(cl(d.mid, -12, 12), t, 0.03)
      n.hi.gain.setTargetAtTime(cl(d.hi, -12, 12), t, 0.03)
      n.lp.frequency.setTargetAtTime(cl(d.filter, 60, 20000), t, 0.03)
    }
    M.decks.a.cr.gain.setTargetAtTime(Math.cos(cl(dj.cross, 0, 1) * Math.PI / 2), t, 0.02)
    M.decks.b.cr.gain.setTargetAtTime(Math.sin(cl(dj.cross, 0, 1) * Math.PI / 2), t, 0.02)
    M.decks.bed.cr.gain.setTargetAtTime(1, t, 0.02)
  },

  updateProject(p) {
    if (T.kind !== 'project' || !T.ch) return
    T.proj = p
    const sig = sigOf(p)
    if (sig === T.sig) { liveUpdateParams(p, T.ch); return }
    T.sig = sig
    clearTimeout(rebuildTimer)
    rebuildTimer = setTimeout(() => {
      if (T.kind !== 'project' || T.proj !== p) return
      const from = pos()
      A.playProject(p, { from, region: T.region, loop: T.loop })
    }, 160)
  },

  seek(sec) { if (!T.kind || !T.restart) return; T.restart(cl(sec, 0, T.dur)) },
  setRegion(r) {
    T.region = r
    if (r && T.kind && T.kind !== 'dj' && T.restart) {
      const spb = 60 / T.bpm
      if (T.cur < r.start || T.cur > r.end) T.restart(r.start * spb)
    }
  },
  setLoop(v) { T.loop = v },
  setRate(v) { T.rate = cl(v, 0.2, 3) },

  scratch(amt, deck = 'a') {
    const v = cl(amt, -1.6, 1.6)
    T.scr[deck] = v
    if (T.dj && T.dj[deck]) T.dj[deck].scrRate = cl(1 + v * 0.85, 0.22, 2.4)
    const c = ensure(); if (!c || !get().ui.sound) return
    const t = c.currentTime, s = c.createBufferSource(); s.buffer = noise(c)
    s.playbackRate.value = cl(0.35 + Math.abs(v) * 2.6, 0.2, 3.4)
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'
    bp.frequency.value = 700 + Math.abs(v) * 3400; bp.Q.value = 2.4
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(cl(Math.abs(v) * 0.34, 0.02, 0.3), t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17)
    s.connect(bp); bp.connect(g)
    g.connect(M.decks && M.decks[deck] ? M.decks[deck].g : M.bus)
    s.start(t); s.stop(t + 0.19)
  },
  scratchEnd(deck = 'a') {
    T.scr[deck] = 0
    if (T.dj && T.dj[deck]) T.dj[deck].scrRate = 1
  },

  blip(f = 880, d = 0.05, ty = 'square', v = 0.08) {
    const u = get().ui
    if (!u.sound || u.clicks === false) return
    const c = ensure(); if (!c) return
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain()
    o.type = ty; o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(v, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(g); g.connect(M.bus)
    o.start(t); o.stop(t + d + 0.02)
  },
  click() { A.blip(720, 0.045, 'square', 0.06) },

  note(midi, tr) {
    const c = ensure(); if (!c) return
    const I = inst(tr && tr.inst ? tr.inst : 'kgrand')
    const prev = REG; REG = null
    if (I.kind === 'drum') drum(c, M.bus, midi - 36, c.currentTime, 0.9, (tr && tr.params) || I.def, (tr && tr.inst) || 'kgrand')
    else synth(c, M.bus, midi, c.currentTime, 0.4, 0.85, (tr && tr.params) || I.def, 0, tr && tr.inst)
    REG = prev
  },

  whoosh() {
    const u = get().ui; if (!u.sound) return
    const c = ensure(); if (!c) return
    const t = c.currentTime, s = c.createBufferSource(); s.buffer = noise(c)
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.3
    bp.frequency.setValueAtTime(300, t)
    bp.frequency.exponentialRampToValueAtTime(5000, t + 0.4)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.13, t + 0.07)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52)
    s.connect(bp); bp.connect(g); g.connect(M.bus)
    s.start(t); s.stop(t + 0.55)
  },

  async rec() {
    const c = ensure(); if (!c) throw new Error('Аудио недоступно')
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Микрофон не поддерживается')
    const st = await navigator.mediaDevices.getUserMedia({ audio: true })
    const mr = new MediaRecorder(st), ch = []
    mr.ondataavailable = e => ch.push(e.data)
    T.rec = { mr, st, ch, beat: pos() / (60 / (T.bpm || 110)) }
    mr.start()
    return true
  },
  async recStop() {
    if (!T.rec) return null
    const rec = T.rec
    const blob = await new Promise(r => { rec.mr.onstop = () => r(new Blob(rec.ch, { type: 'audio/webm' })); rec.mr.stop() })
    rec.st.getTracks().forEach(t => t.stop())
    T.rec = null
    const ab = await blob.arrayBuffer()
    const buf = await ctx.decodeAudioData(ab.slice(0))
    let bin = ''
    const u8 = new Uint8Array(ab)
    for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192))
    return {
      id: 'clip_' + Math.random().toString(36).slice(2, 9),
      name: 'Вокал ' + new Date().toLocaleTimeString('ru-RU'),
      t: rec.beat, len: buf.duration * (T.bpm || 110) / 60,
      offset: 0, rate: 1, buf, peaks: peaksOf(buf, 120), data: btoa(bin)
    }
  },

  download(blob, name) {
    const u = URL.createObjectURL(blob), a = document.createElement('a')
    a.href = u; a.download = name
    document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(u), 4000)
  }
}

export default A