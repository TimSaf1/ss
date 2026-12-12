import { get, set, cl, hz, inst, pattern, TR, dn, countPlay } from './core'

let ctx = null, M = null
const nz = new WeakMap(), bufCache = new Map()
const T = {
  kind: null, playing: false, t0: 0, off: 0, dur: 0, bpm: 110,
  region: null, loop: false, bs: null, timer: 0, cur: 0,
  onEnd: null, rate: 1, proj: null, ch: null, dj: null, pat: null, tr: null,
  scratch: 0, rec: null, wasBuffer: false
}

/* ═══════════════════════════ helpers ═══════════════════════════ */
function noise(c) {
  if (nz.has(c)) return nz.get(c)
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  nz.set(c, b)
  return b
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
  const n = 1024
  const c = new Float32Array(n)
  const k = a * 90 + 1
  for (let i = 0; i < n; i++) {
    const x = i * 2 / n - 1
    c[i] = w > 0.5 ? Math.tanh(k * x) / Math.tanh(k) : (1 + k) * x / (1 + k * Math.abs(x))
  }
  return c
}

/* ═══════════════════════════ core setup ═══════════════════════════ */
export function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()

  const bus = ctx.createGain()
  const f = ctx.createBiquadFilter()
  f.type = 'lowpass'; f.Q.value = 0.6
  const cv = ctx.createConvolver()
  cv.buffer = ir(ctx, 2)
  const wet = ctx.createGain()
  const out = ctx.createGain()
  const cp = ctx.createDynamicsCompressor()
  cp.threshold.value = -10
  cp.ratio.value = 3
  cp.knee.value = 14
  cp.release.value = 0.22
  const an = ctx.createAnalyser()
  an.fftSize = 2048
  an.smoothingTimeConstant = 0.74

  bus.connect(f); f.connect(out); f.connect(cv); cv.connect(wet); wet.connect(out)
  out.connect(cp); cp.connect(ctx.destination); cp.connect(an)

  const decks = {}
  for (const k of ['a', 'b', 'bed']) {
    const g = ctx.createGain()
    const lo = ctx.createBiquadFilter()
    const mid = ctx.createBiquadFilter()
    const hi = ctx.createBiquadFilter()
    const lp = ctx.createBiquadFilter()
    const cr = ctx.createGain()
    lo.type = 'lowshelf'; lo.frequency.value = 200
    mid.type = 'peaking'; mid.frequency.value = 1100; mid.Q.value = 0.9
    hi.type = 'highshelf'; hi.frequency.value = 4200
    lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 2
    g.connect(lo); lo.connect(mid); mid.connect(hi); hi.connect(lp)
    lp.connect(cr); cr.connect(bus)
    decks[k] = { g, lo, mid, hi, lp, cr }
  }

  M = { bus, f, cv, wet, out, cp, an, decks }
  applyUI()
  return ctx
}

export function applyUI() {
  if (!M) return
  const u = get().ui
  const t = ctx.currentTime
  M.out.gain.setTargetAtTime(u.sound ? u.vol : 0, t, 0.02)
  M.wet.gain.setTargetAtTime(u.verb / 100 * 0.5, t, 0.05)
  M.f.frequency.setTargetAtTime(u.cutoff, t, 0.03)
}

/* ═══════════════════════════ FX (all self-stopping) ═══════════════════════════ */
/* ВАЖНО: каждый эффект получает `maxLife` — максимальную длительность ноты в секундах.
   Все LFO-осцилляторы и шумовые источники останавливаются через stop(t + maxLife + margin). */
function fx(c, type, p, maxLife) {
  const i = c.createGain()
  const o = c.createGain()
  const dry = c.createGain()
  const wet = c.createGain()
  const P = {}
  const stop = []   // список нод, которые нужно остановить через maxLife

  const mix = v => { dry.gain.value = 1 - v; wet.gain.value = v }
  const wetTo = n => { i.connect(dry); dry.connect(o); n.connect(wet); wet.connect(o) }
  const L = (freq, depth, target, stopAt) => {
    const os = c.createOscillator()
    const g = c.createGain()
    os.frequency.value = freq
    g.gain.value = depth
    os.connect(g)
    g.connect(target)
    os.start()
    os.stop(stopAt + 0.05)
    stop.push(os)
    return g
  }

  const endAt = maxLife + 0.08

  switch (type) {
    case 'reverb': {
      const cv = c.createConvolver()
      cv.buffer = ir(c, p.size)
      const df = c.createBiquadFilter()
      df.type = 'lowpass'; df.frequency.value = p.damp
      i.connect(df); df.connect(cv); wetTo(cv); mix(p.mix)
      P.mix = wet.gain; P.damp = df.frequency
      break
    }
    case 'delay': {
      const d = c.createDelay(2)
      const fb = c.createGain()
      d.delayTime.value = p.time
      fb.gain.value = p.fb
      i.connect(d); d.connect(fb); fb.connect(d); wetTo(d); mix(p.mix)
      P.time = d.delayTime; P.fb = fb.gain; P.mix = wet.gain
      break
    }
    case 'chorus': {
      const d = c.createDelay(0.06)
      d.delayTime.value = 0.018
      L(p.rate, 0.006 * p.depth, d.delayTime, endAt)
      i.connect(d); wetTo(d); mix(p.mix)
      P.mix = wet.gain
      break
    }
    case 'flanger': {
      const d = c.createDelay(0.03)
      const fb = c.createGain()
      d.delayTime.value = 0.005
      fb.gain.value = p.fb
      L(p.rate, 0.004 * p.depth, d.delayTime, endAt)
      i.connect(d); d.connect(fb); fb.connect(d); wetTo(d); mix(0.5)
      P.fb = fb.gain
      break
    }
    case 'phaser': {
      let cur = i
      for (let k = 0; k < Math.round(p.stages); k++) {
        const ap = c.createBiquadFilter()
        ap.type = 'allpass'
        ap.frequency.value = 700 + k * 420
        ap.Q.value = 1.4
        L(p.rate, 500 * p.depth, ap.frequency, endAt)
        cur.connect(ap); cur = ap
      }
      cur.connect(o)
      i.connect(dry); dry.gain.value = 0.5; dry.connect(o)
      break
    }
    case 'distortion': {
      const ws = c.createWaveShaper()
      ws.curve = curve(p.drive, 0)
      ws.oversample = '2x'
      const t = c.createBiquadFilter()
      t.type = 'lowpass'; t.frequency.value = p.tone
      i.connect(ws); ws.connect(t); wetTo(t); mix(p.mix)
      P.tone = t.frequency; P.mix = wet.gain
      break
    }
    case 'saturation': {
      const ws = c.createWaveShaper()
      ws.curve = curve(p.amount, p.warmth)
      ws.oversample = '2x'
      i.connect(ws); wetTo(ws); mix(p.mix)
      P.mix = wet.gain
      break
    }
    case 'bitcrusher': {
      const ws = c.createWaveShaper()
      const st = Math.pow(2, Math.round(p.bits))
      const n = 2048
      const cv2 = new Float32Array(n)
      for (let k = 0; k < n; k++) { const x = k * 2 / n - 1; cv2[k] = Math.round(x * st) / st }
      ws.curve = cv2
      const lp = c.createBiquadFilter()
      lp.type = 'lowpass'; lp.frequency.value = 1200 + p.rate * 14000
      i.connect(ws); ws.connect(lp); wetTo(lp); mix(p.mix)
      P.mix = wet.gain; P.rate = lp.frequency
      break
    }
    case 'eq': {
      let cur = i
      const bands = [
        ['lowshelf', 140, 'low'],
        ['peaking', 620, 'lowmid'],
        ['peaking', 2600, 'himid'],
        ['highshelf', 8200, 'high']
      ]
      bands.forEach(([t, freq, k]) => {
        const b = c.createBiquadFilter()
        b.type = t; b.frequency.value = freq; b.Q.value = 1; b.gain.value = p[k]
        cur.connect(b); cur = b
        P[k] = b.gain
      })
      cur.connect(o)
      break
    }
    case 'compressor': {
      const d = c.createDynamicsCompressor()
      d.threshold.value = p.thresh
      d.ratio.value = p.ratio
      d.attack.value = p.attack
      d.release.value = p.release
      d.knee.value = 8
      i.connect(d); d.connect(o)
      P.thresh = d.threshold; P.ratio = d.ratio
      break
    }
    case 'limiter': {
      const d = c.createDynamicsCompressor()
      d.threshold.value = p.ceiling
      d.ratio.value = 20
      d.attack.value = 0.002
      d.release.value = p.release
      d.knee.value = 0
      i.connect(d); d.connect(o)
      P.ceiling = d.threshold
      break
    }
    case 'sidechain': {
      const g = c.createGain()
      g.gain.value = 1 - p.depth * 0.5
      const lfo = L(p.rate, p.depth * 0.5, g.gain, endAt)
      i.connect(g); g.connect(o)
      P.depth = lfo.gain
      break
    }
    case 'pitchshift': {
      const d = c.createDelay(0.1)
      d.delayTime.value = 0.012 + Math.abs(p.semi) * 0.001
      const g = c.createGain()
      g.gain.value = 1
      i.connect(d); d.connect(g); g.connect(o)
      break
    }
    case 'timestretch': {
      const d = c.createDelay(0.2)
      d.delayTime.value = Math.abs(p.factor - 1) * 0.02
      i.connect(d); d.connect(o)
      P.factor = d.delayTime
      break
    }
    case 'stereo': {
      const pn = c.createStereoPanner ? c.createStereoPanner() : null
      const g = c.createGain()
      g.gain.value = cl(p.width, 0, 2)
      i.connect(g)
      if (pn) { pn.pan.value = p.pan; g.connect(pn); pn.connect(o); P.pan = pn.pan }
      else g.connect(o)
      P.width = g.gain
      break
    }
    case 'vinyl': {
      /* Шумовой источник + полосовой фильтр + lowpass от "старости" */
      const src = c.createBufferSource()
      src.buffer = noise(c)
      src.loop = true
      const bp = c.createBiquadFilter()
      bp.type = 'bandpass'
      bp.frequency.value = 2600
      bp.Q.value = 0.7
      const ng = c.createGain()
      ng.gain.value = p.noise * 0.05
      const lp = c.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 14000 - p.age * 9000

      src.connect(bp); bp.connect(ng); ng.connect(o)
      i.connect(lp); lp.connect(o)

      /* виниловый wobble через короткий delay + LFO */
      const wob = c.createDelay(0.05)
      wob.delayTime.value = 0.004
      L(0.7, p.wobble * 0.003, wob.delayTime, endAt)
      i.connect(wob); wob.connect(lp)

      /* КРИТИЧНО: останавливаем шум ровно с концом ноты */
      src.start()
      src.stop(endAt + 0.1)
      stop.push(src)

      P.noise = ng.gain
      P.age = lp.frequency
      break
    }
  }
  return { i, o, P, stop }
}

/* ═══════════════════════════ FX chain builder ═══════════════════════════ */
function chain(c, tr, dest, maxLife) {
  const inp = c.createGain()
  let cur = inp
  const handles = {}
  const stopAll = []

  for (const f of tr.fx || []) {
    if (!f.on) continue
    const n = fx(c, f.type, f.params, maxLife)
    cur.connect(n.i)
    cur = n.o
    handles[f.id] = n.P
    stopAll.push(...n.stop)
  }

  const g = c.createGain()
  g.gain.value = tr.mute ? 0 : tr.gain
  const pn = c.createStereoPanner ? c.createStereoPanner() : null
  cur.connect(g)
  if (pn) { pn.pan.value = tr.pan; g.connect(pn); pn.connect(dest) }
  else g.connect(dest)

  return { inp, g, pn, handles, stopAll }
}

/* ═══════════════════════════ voices ═══════════════════════════ */
function drum(c, dest, idx, t, vel, p) {
  const g = c.createGain()
  g.connect(dest)
  const k = ((idx % 8) + 8) % 8
  const tu = p.tune || 1
  const de = p.decay || 1
  const sn = p.snap ?? 0.6

  const N = () => { const s = c.createBufferSource(); s.buffer = noise(c); return s }
  const O = (ty, f) => { const o = c.createOscillator(); o.type = ty; o.frequency.value = f; return o }

  if (k === 0 || k === 6) {
    const o = O('sine', (k === 6 ? 118 : 158) * tu)
    o.frequency.exponentialRampToValueAtTime((k === 6 ? 30 : 44) * tu, t + 0.14 * de)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(1.05 * vel, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4 * de)
    o.connect(g)
    o.start(t)
    o.stop(t + 0.45 * de + 0.05)
  } else if (k === 1) {
    const s = N()
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'; bp.frequency.value = 1850 * tu; bp.Q.value = 0.8
    const o = O('triangle', 188 * tu)
    const og = c.createGain()
    og.gain.value = 0.3 * sn
    s.connect(bp); bp.connect(g); o.connect(og); og.connect(g)
    g.gain.setValueAtTime(0.7 * vel, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19 * de)
    s.start(t); s.stop(t + 0.2)
    o.start(t); o.stop(t + 0.2)
  } else if (k === 2 || k === 7) {
    const s = N()
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = (k === 7 ? 5200 : 7800) * tu
    s.connect(hp); hp.connect(g)
    g.gain.setValueAtTime(0.26 * vel * sn, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + (k === 7 ? 0.13 : 0.05) * de)
    s.start(t); s.stop(t + 0.16)
  } else if (k === 3) {
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.3
    bp.connect(g)
    for (let j = 0; j < 3; j++) {
      const s = N()
      s.connect(bp)
      s.start(t + j * 0.011)
      s.stop(t + j * 0.011 + 0.05)
    }
    g.gain.setValueAtTime(0.58 * vel, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22 * de)
  } else if (k === 4) {
    const o = O('sine', 232 * tu)
    o.frequency.exponentialRampToValueAtTime(96 * tu, t + 0.2)
    g.gain.setValueAtTime(0.55 * vel, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3 * de)
    o.connect(g); o.start(t); o.stop(t + 0.32)
  } else {
    const o = O('square', 845 * tu)
    const hp = c.createBiquadFilter()
    hp.type = 'highpass'; hp.frequency.value = 620
    o.connect(hp); hp.connect(g)
    g.gain.setValueAtTime(0.24 * vel, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045 * de)
    o.start(t); o.stop(t + 0.06)
  }
}

function synth(c, dest, midi, t, len, vel, p, detune) {
  const g = c.createGain()
  const f = c.createBiquadFilter()
  f.type = 'lowpass'
  f.Q.value = p.res
  const base = hz(midi + (p.oct || 0) * 12) * Math.pow(2, (detune || 0) / 12)
  const cut = cl(p.cutoff * (0.5 + vel), 120, 17000)
  f.frequency.setValueAtTime(cut, t)
  f.frequency.exponentialRampToValueAtTime(Math.max(160, cut * 0.35), t + Math.max(0.08, len))

  const o1 = c.createOscillator()
  const o2 = c.createOscillator()
  const g2 = c.createGain()
  o1.type = p.wave
  o2.type = p.wave === 'sine' ? 'triangle' : p.wave
  o1.frequency.value = base
  o2.frequency.value = base * (1 + p.det / 1200)
  g2.gain.value = 0.4
  o1.connect(f); o2.connect(g2); g2.connect(f)

  let node = f
  if (p.drive > 0.05) {
    const ws = c.createWaveShaper()
    ws.curve = curve(p.drive, 0.4)
    f.connect(ws); node = ws
  }
  node.connect(g); g.connect(dest)

  const a = Math.max(0.002, p.atk)
  const d = Math.max(0.05, len + p.dec * 0.4)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.32 * vel, t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
  const stopAt = t + a + d + 0.03
  o1.start(t); o2.start(t)
  o1.stop(stopAt); o2.stop(stopAt)
}

/* ═══════════════════════════ automation ═══════════════════════════ */
function applyAuto(c, proj, ch, t0, spb) {
  for (const a of proj.automation || []) {
    const chn = ch[a.trackId]
    if (!chn) continue
    let param = null
    if (a.target === 'track.gain') param = chn.g.gain
    else if (a.target === 'track.pan') param = chn.pn?.pan
    else if (a.target.startsWith('fx:')) {
      const [, id, key] = a.target.split(':')
      param = chn.handles[id]?.[key]
    }
    if (!param) continue
    const pts = [...a.points].sort((x, y) => x.t - y.t)
    param.cancelScheduledValues(t0)
    pts.forEach(p => {
      const at = t0 + p.t * spb
      const v = a.target === 'track.pan' ? p.v * 2 - 1 : p.v
      param.linearRampToValueAtTime(v, at)
    })
  }
}

/* ═══════════════════════════ scheduler ═══════════════════════════ */
/* Возвращает список "активных нод", которые нужно остановить при finish() */
function scheduleAll(c, proj, ch, t0, spb, from, to, collectStop) {
  const solo = proj.tracks.some(t => t.solo)
  for (const tr of proj.tracks) {
    if (tr.mute || (solo && !tr.solo)) continue
    const I = inst(tr.inst)
    if (tr.kind === 'audio') {
      for (const clip of proj.clips || []) {
        if (clip.trackId !== tr.id || !clip.buf) continue
        if (clip.t < from - 0.001 || clip.t >= to) continue
        const s = c.createBufferSource()
        s.buffer = clip.buf
        s.playbackRate.value = clip.rate || 1
        s.connect(ch[tr.id].inp)
        const clipDur = clip.buf.duration - (clip.offset || 0)
        const maxPlay = Math.max(0.05, clipDur / (clip.rate || 1))
        s.start(t0 + (clip.t - from) * spb, clip.offset || 0, maxPlay)
        collectStop && collectStop.push(s)
      }
      continue
    }
    for (const n of proj.notes) {
      if (n.trackId !== tr.id) continue
      if (n.t < from - 1e-6 || n.t >= to) continue
      /* Не планируем ноты, которые начнутся после окончания проекта */
      const totalBeats = proj.bars * 4
      if (n.t >= totalBeats) continue
      const at = t0 + (n.t - from) * spb
      const noteLen = n.len * spb
      let dest = ch[tr.id].inp

      /* Цепочка нотных эффектов — с ограничением maxLife */
      if (n.fx && n.fx.length) {
        let cur = dest
        for (const f of n.fx) {
          if (!f.on) continue
          const nn2 = fx(c, f.type, f.params, noteLen + 0.3)
          const tap = c.createGain()
          cur.connect(tap)
          tap.connect(nn2.i)
          cur = nn2.o
          if (collectStop) collectStop.push(...nn2.stop)
        }
        const out = c.createGain()
        cur.connect(out); out.connect(dest); dest = out
      }

      if (I.kind === 'drum') {
        drum(c, dest, n.pitch - 36, at, n.vel, tr.params)
      } else {
        synth(c, dest, n.pitch, at, n.len * spb, n.vel, {
          ...tr.params,
          cutoff: tr.params.cutoff * (0.6 + (n.tone ?? 0.5)),
          drive: cl((tr.params.drive || 0) + (n.drive || 0), 0, 1)
        }, 0)
      }
    }
  }
}

/* ═══════════════════════════ transport state ═══════════════════════════ */
const pos = () => !ctx || !T.kind
  ? T.off
  : T.playing ? cl(T.off + (ctx.currentTime - T.t0) * T.rate, T.off, T.dur) : T.off

function notify() {
  set(s => ({ ...s, player: { ...s.player, playing: T.playing } }))
}

function stopAll(keepOff) {
  if (T.bs) {
    try { T.bs.onended = null; T.bs.stop() } catch (e) {}
    T.bs = null
  }
  clearInterval(T.timer)
  T.timer = 0
  T.playing = false
  T.kind = null
  T.onEnd = null
  T.scratch = 0
  T.rate = 1
  T.wasBuffer = false
  if (!keepOff) T.off = 0
  notify()
}

function finish() {
  const cb = T.onEnd
  stopAll()
  if (cb) cb()
}

/* ═══════════════════════════ tick (live playback) ═══════════════════════════ */
function tick() {
  if (!ctx || !T.kind || T.kind === 'buffer' || !T.playing) return
  const spb = 60 / T.bpm
  const cur = pos()
  const beat = cur / spb
  const win = 0.25
  const totalBeats = T.dur / spb

  /* Защита от вызова после окончания трека */
  if (beat >= totalBeats + 0.5) {
    if (T.loop) {
      T.cur = 0
      T.off = 0
      T.t0 = ctx.currentTime
    } else {
      finish()
    }
    return
  }

  while (T.cur < beat + 0.5) {
    const from = T.cur
    const to = Math.min(T.cur + win, totalBeats + 0.01)
    if (to <= from) break
    const t0 = ctx.currentTime + (from * spb - cur)

    if (T.kind === 'project') {
      scheduleAll(ctx, T.proj, T.ch, t0, spb, from, to, null)
    } else if (T.kind === 'pattern') {
      const p = T.pat
      const tr = T.tr
      const len = tr.bars * 16
      for (let s = Math.ceil(from * 4); s < to * 4; s++) {
        const i = ((s % len) + len) % len
        const at = t0 + (s / 4 - from) * spb
        if (at < ctx.currentTime) continue  // пропустить уже прошедшие
        if (p.kick[i]) drum(ctx, M.bus, 0, at, 1, inst('d909').def)
        if (p.snare[i]) drum(ctx, M.bus, 1, at, 0.85, inst('d909').def)
        if (p.hat[i]) drum(ctx, M.bus, 2, at, 0.7, inst('d909').def)
        if (p.clap[i]) drum(ctx, M.bus, 3, at, 0.7, inst('d909').def)
        if (p.bass[i]) synth(ctx, M.bus, 36 + tr.root, at, 0.22, 0.9, inst('b808').def, 0)
        if (p.lead[i]) synth(ctx, M.bus, p.pitch[i], at, 0.3, 0.72, inst('kpluck').def, 0)
      }
    } else if (T.kind === 'dj') {
      for (const k of ['a', 'b', 'bed']) {
        const d = T.dj[k]
        if (!d.on || !d.tr) continue
        const p = d.pat
        const off = (d.region ? d.region.start : 0) * 4
        const len = d.tr.bars * 16
        for (let s = Math.ceil(from * 4); s < to * 4; s++) {
          const i = (((s + off) % len) + len) % len
          const at = t0 + (s / 4 - from) * spb
          if (at < ctx.currentTime) continue
          const rt = Math.pow(2, d.pitch / 12) * (1 + T.scratch * 1.2)
          if (p.kick[i]) drum(ctx, M.decks[k].g, 0, at, 1, inst('d909').def)
          if (p.snare[i]) drum(ctx, M.decks[k].g, 1, at, 0.8, inst('d909').def)
          if (p.hat[i]) drum(ctx, M.decks[k].g, 2, at, 0.7, inst('d909').def)
          if (p.clap[i]) drum(ctx, M.decks[k].g, 3, at, 0.7, inst('d909').def)
          if (p.bass[i]) synth(ctx, M.decks[k].g, 36 + d.tr.root, at, 0.22, 0.9, { ...inst('b808').def, cutoff: 700 * rt }, T.scratch * 16)
          if (p.lead[i]) synth(ctx, M.decks[k].g, p.pitch[i], at, 0.3, 0.72, { ...inst('kpluck').def, cutoff: 3600 * rt }, T.scratch * 16)
        }
      }
    }

    T.cur = to

    if (T.region && T.cur >= T.region.end) {
      T.cur = T.region.start
      T.off = T.cur * spb
      T.t0 = ctx.currentTime
    } else if (T.cur >= totalBeats) {
      if (T.loop || T.kind === 'dj') {
        T.cur = 0
        T.off = 0
        T.t0 = ctx.currentTime
      } else {
        finish()
        return
      }
    }
  }
}

/* ═══════════════════════════ start buffer / live ═══════════════════════════ */
function startBuf(buf, meta, opts) {
  stopAll()
  const c = ensure()
  if (!c) return false
  const s = c.createBufferSource()
  s.buffer = buf
  s.connect(M.bus)
  const off = cl(opts.from || 0, 0, Math.max(0, buf.duration - 0.05))
  s.start(0, off)
  T.bs = s
  T.kind = 'buffer'
  T.playing = true
  T.t0 = c.currentTime
  T.off = off
  T.dur = buf.duration
  T.onEnd = opts.onEnd || null
  T.wasBuffer = true
  s.onended = () => {
    if (T.bs !== s) return
    T.bs = null
    T.playing = false
    const cb = T.onEnd
    T.onEnd = null
    T.kind = null
    notify()
    if (cb) cb()
  }
  set(x => ({ ...x, player: { ...x.player, ...meta, playing: true } }))
  applyUI()
  return true
}

function startLive(kind, meta, bpm, dur, opts) {
  stopAll()
  const c = ensure()
  if (!c) return false
  T.kind = kind
  T.bpm = bpm
  T.dur = dur
  T.playing = true
  T.t0 = c.currentTime
  T.off = opts.from || 0
  T.cur = T.off / (60 / bpm)
  T.region = opts.region || null
  T.loop = !!opts.loop
  T.onEnd = opts.onEnd || null
  if (T.region && (T.cur < T.region.start || T.cur > T.region.end)) {
    T.cur = T.region.start
    T.off = T.cur * 60 / bpm
  }
  T.timer = setInterval(tick, 25)
  tick()
  set(x => ({ ...x, player: { ...x.player, ...meta, playing: true } }))
  applyUI()
  return true
}

/* ═══════════════════════════ offline render ═══════════════════════════ */
export async function renderProject(proj) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext
  if (!OAC) throw new Error('Офлайн-рендер недоступен в этом браузере')
  const spb = 60 / proj.bpm
  const beats = proj.bars * 4
  const sr = 44100
  /* Добавляем 0.5 сек хвоста, чтобы ревербератор и delay успели затухнуть */
  const tail = 0.5
  const oc = new OAC(2, Math.ceil((beats * spb + tail) * sr), sr)
  const out = oc.createGain()
  out.gain.value = 0.9
  const cp = oc.createDynamicsCompressor()
  cp.threshold.value = -8
  cp.ratio.value = 3
  out.connect(cp)
  cp.connect(oc.destination)

  const ch = {}
  for (const tr of proj.tracks) {
    ch[tr.id] = chain(oc, tr, out, beats * spb + tail)
  }

  /* Декодируем аудиоклипы в офлайн-контексте */
  for (const tr of proj.tracks) {
    if (tr.kind !== 'audio') continue
    for (const clip of proj.clips || []) {
      if (clip.trackId !== tr.id || clip.buf || !clip.data) continue
      try {
        const bin = Uint8Array.from(atob(clip.data), c => c.charCodeAt(0))
        clip.buf = await oc.decodeAudioData(bin.buffer)
      } catch (e) {
        console.warn('Не удалось декодировать клип:', e)
      }
    }
  }

  applyAuto(oc, proj, ch, 0.05, spb)
  scheduleAll(oc, proj, ch, 0.05, spb, 0, beats + 0.001, null)

  const buf = await oc.startRendering()
  const d = buf.getChannelData(0)
  const N = 180
  const peaks = []
  const step = Math.floor(d.length / N) || 1
  for (let i = 0; i < N; i++) {
    let mx = 0
    for (let j = 0; j < step; j += 8) {
      mx = Math.max(mx, Math.abs(d[i * step + j] || 0))
    }
    peaks.push(Math.min(1, mx))
  }
  return { buf, peaks, duration: buf.duration }
}

export function wav(buf) {
  const ch = buf.numberOfChannels
  const n = buf.length
  const sr = buf.sampleRate
  const bytes = 44 + n * ch * 2
  const ab = new ArrayBuffer(bytes)
  const v = new DataView(ab)
  const st = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  st(0, 'RIFF'); v.setUint32(4, bytes - 8, true)
  st(8, 'WAVE'); st(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true)
  v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true)
  v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true)
  st(36, 'data'); v.setUint32(40, n * ch * 2, true)
  const dd = Array.from({ length: ch }, (_, i) => buf.getChannelData(i))
  let o = 44
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const x = cl(dd[c][i], -1, 1)
      v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true)
      o += 2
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

/* ═══════════════════════════ public API ═══════════════════════════ */
const A = {
  ensure,
  applyUI,
  renderProject,
  wav,
  trackBuf,
  analyser: () => M?.an || null,
  pos,
  dur: () => T.dur,
  playing: () => T.playing,
  kind: () => T.kind,
  curTrack: () => get().player.trackId,
  scratchAmt: () => T.scratch,

  stop() { stopAll() },

  pause() {
    T.off = pos()
    clearInterval(T.timer)
    T.timer = 0
    if (T.bs) {
      try { T.bs.onended = null; T.bs.stop() } catch (e) {}
      T.bs = null
      T.wasBuffer = T.kind === 'buffer'
    }
    T.playing = false
    notify()
  },

  resume() {
    if (!T.kind) return false
    const c = ensure()
    if (!c) return false
    if (T.wasBuffer) {
      const tr = TR(get().player.trackId)
      if (tr) { A.playTrack(tr, { from: T.off, count: false }); return true }
      return false
    }
    T.playing = true
    T.t0 = c.currentTime
    T.cur = T.off / (60 / T.bpm)
    T.timer = setInterval(tick, 25)
    tick()
    notify()
    return true
  },

  async playTrack(tr, opts = {}) {
    if (!tr) return false
    ensure()
    if (tr.snap) {
      try {
        const b = await trackBuf(tr)
        if (startBuf(b, { title: tr.name, author: dn(tr.ownerId), authorId: tr.ownerId, trackId: tr.id }, opts)) {
          if (opts.count !== false) countPlay(tr.id)
          return true
        }
      } catch (e) { /* fallback to pattern */ }
    }
    T.tr = tr
    T.pat = pattern(tr)
    const ok = startLive(
      'pattern',
      { title: tr.name, author: dn(tr.ownerId), authorId: tr.ownerId, trackId: tr.id },
      tr.bpm,
      tr.bars * 4 * 60 / tr.bpm,
      { ...opts, region: opts.region ?? tr.region }
    )
    if (ok && opts.count !== false) countPlay(tr.id)
    return ok
  },

  playProject(p, opts = {}) {
    const c = ensure()
    if (!c) return false
    const ch = {}
    const totalSec = p.bars * 4 * 60 / p.bpm
    for (const tr of p.tracks) {
      ch[tr.id] = chain(c, tr, M.bus, totalSec + 0.3)
    }
    T.proj = p
    T.ch = ch
    applyAuto(c, p, ch, c.currentTime, 60 / p.bpm)
    return startLive(
      'project',
      { title: p.name, author: 'Студия', authorId: null, trackId: null },
      p.bpm,
      totalSec,
      { ...opts, region: opts.region ?? p.region, loop: opts.loop ?? p.loop }
    )
  },

  playDJ(dj, opts = {}) {
    const c = ensure()
    if (!c) return false
    const d = {}
    for (const k of ['a', 'b', 'bed']) {
      d[k] = { ...dj[k], pat: dj[k].tr ? pattern(dj[k].tr) : null }
    }
    T.dj = d
    A.updateDJ(dj)
    return startLive(
      'dj',
      { title: 'Диджей-пульт', author: 'Микшер', authorId: null, trackId: null },
      dj.bpm,
      16 * 60 / dj.bpm,
      { ...opts, loop: true }
    )
  },

  updateDJ(dj) {
    if (!M) return
    if (T.kind === 'dj') {
      T.dj = dj
      T.bpm = dj.bpm
    }
    const t = ctx.currentTime
    for (const k of ['a', 'b', 'bed']) {
      const d = dj[k]
      const n = M.decks[k]
      /* ВАЖНО: применяем gain всегда, даже если дека выключена (иначе gain остаётся от прошлого трека) */
      const targetGain = d.on ? (k === 'bed' ? d.vol : 0.9) : 0
      n.g.gain.setTargetAtTime(targetGain, t, 0.03)
      n.lo.gain.setTargetAtTime(d.lo, t, 0.03)
      n.mid.gain.setTargetAtTime(d.mid, t, 0.03)
      n.hi.gain.setTargetAtTime(d.hi, t, 0.03)
      n.lp.frequency.setTargetAtTime(d.filter, t, 0.03)
    }
    M.decks.a.cr.gain.setTargetAtTime(Math.cos(dj.cross * Math.PI / 2), t, 0.02)
    M.decks.b.cr.gain.setTargetAtTime(Math.sin(dj.cross * Math.PI / 2), t, 0.02)
  },

  updateProject(p) {
    if (T.kind !== 'project') return
    T.proj = p
    for (const tr of p.tracks) {
      const c = T.ch[tr.id]
      if (!c) continue
      c.g.gain.setTargetAtTime(tr.mute ? 0 : tr.gain, ctx.currentTime, 0.02)
      if (c.pn) c.pn.pan.setTargetAtTime(tr.pan, ctx.currentTime, 0.03)
    }
  },

  seek(sec) {
    if (!T.kind) return
    if (T.kind === 'buffer') {
      const tr = TR(get().player.trackId)
      const was = T.playing
      stopAll(true)
      if (tr && was) A.playTrack(tr, { from: sec, count: false })
      else T.off = sec
      return
    }
    T.off = cl(sec, 0, T.dur)
    T.cur = T.off / (60 / T.bpm)
    T.t0 = ctx.currentTime
    if (T.region && (T.cur < T.region.start || T.cur > T.region.end)) {
      T.cur = T.region.start
      T.off = T.cur * 60 / T.bpm
    }
  },

  setRegion(r) {
    T.region = r
    if (r) {
      const spb = 60 / T.bpm
      if (T.cur < r.start || T.cur > r.end) {
        T.cur = r.start
        T.off = T.cur * spb
        T.t0 = ctx.currentTime
      }
    }
  },
  setLoop(v) { T.loop = v },
  setRate(v) { T.rate = cl(v, 0.2, 3) },

  scratch(amt) {
    T.scratch = cl(amt, -1.6, 1.6)
    const c = ensure()
    if (!c || !get().ui.sound) return
    const t = c.currentTime
    const s = c.createBufferSource()
    s.buffer = noise(c)
    s.playbackRate.value = cl(0.35 + Math.abs(amt) * 2.6, 0.2, 3.4)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 700 + Math.abs(amt) * 3400
    bp.Q.value = 2.4
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(cl(Math.abs(amt) * 0.34, 0.02, 0.3), t + 0.008)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17)
    s.connect(bp); bp.connect(g); g.connect(M.bus)
    s.start(t); s.stop(t + 0.19)
    A.setRate(cl(1 + amt * 0.85, 0.22, 2.4))
  },
  scratchEnd() { T.scratch = 0; A.setRate(1) },

  blip(f = 880, d = 0.05, ty = 'square', v = 0.08) {
    if (!get().ui.sound) return
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = ty; o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(v, t + 0.005)
    g.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(g); g.connect(M.bus)
    o.start(t); o.stop(t + d + 0.02)
  },
  click() { A.blip(720, 0.045, 'square', 0.06) },

  note(midi, tr) {
    const c = ensure()
    if (!c) return
    const I = inst(tr?.inst || 'kgrand')
    if (I.kind === 'drum') drum(c, M.bus, midi - 36, c.currentTime, 0.9, tr?.params || I.def)
    else synth(c, M.bus, midi, c.currentTime, 0.4, 0.85, tr?.params || I.def, 0)
  },

  whoosh() {
    if (!get().ui.sound) return
    const c = ensure()
    if (!c) return
    const t = c.currentTime
    const s = c.createBufferSource()
    s.buffer = noise(c)
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'; bp.Q.value = 1.3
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
    const c = ensure()
    if (!c) throw new Error('Аудио недоступно')
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Микрофон не поддерживается браузером')
    const st = await navigator.mediaDevices.getUserMedia({ audio: true })
    const mr = new MediaRecorder(st)
    const ch = []
    mr.ondataavailable = e => ch.push(e.data)
    T.rec = { mr, st, ch, beat: pos() / (60 / (T.bpm || 110)) }
    mr.start()
    return true
  },
  async recStop() {
    if (!T.rec) return null
    const { mr, st, ch, beat } = T.rec
    const blob = await new Promise(r => { mr.onstop = () => r(new Blob(ch, { type: 'audio/webm' })); mr.stop() })
    st.getTracks().forEach(t => t.stop())
    T.rec = null
    const ab = await blob.arrayBuffer()
    const buf = await ctx.decodeAudioData(ab.slice(0))
    let bin = ''
    const u8 = new Uint8Array(ab)
    for (let i = 0; i < u8.length; i += 8192) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192))
    }
    return {
      id: 'clip_' + Math.random().toString(36).slice(2, 9),
      name: 'Вокал ' + new Date().toLocaleTimeString('ru-RU'),
      t: beat, len: buf.duration * (T.bpm || 110) / 60,
      offset: 0, rate: 1, buf, data: btoa(bin)
    }
  },

  download(blob, name) {
    const u = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = u; a.download = name
    document.body.append(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(u), 4000)
  }
}

export default A
