import { get, set, cl, hz, inst, pattern, TR, dn, countPlay } from './core'

let ctx = null, M = null
const nz = new WeakMap(), bufCache = new Map()
const T = { kind:null, playing:false, t0:0, off:0, dur:0, bpm:110, region:null, loop:false, bs:null, timer:0, cur:0,
  onEnd:null, rate:1, proj:null, ch:null, dj:null, pat:null, tr:null, scratch:0, rec:null }

function noise(c) { if (nz.has(c)) return nz.get(c); const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; nz.set(c, b); return b }
function ir(c, dur) { const n = Math.max(1, Math.floor(c.sampleRate * cl(dur, .1, 5))), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.4) } return b }
function curve(a, w) { const n = 1024, c = new Float32Array(n), k = a * 90 + 1; for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = w > .5 ? Math.tanh(k * x) / Math.tanh(k) : (1 + k) * x / (1 + k * Math.abs(x)) } return c }

export function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null
  ctx = new AC()
  const bus = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .6
  const cv = ctx.createConvolver(); cv.buffer = ir(ctx, 2)
  const wet = ctx.createGain(), out = ctx.createGain(), cp = ctx.createDynamicsCompressor()
  cp.threshold.value = -10; cp.ratio.value = 3; cp.knee.value = 14; cp.release.value = .22
  const an = ctx.createAnalyser(); an.fftSize = 2048; an.smoothingTimeConstant = .74
  bus.connect(f); f.connect(out); f.connect(cv); cv.connect(wet); wet.connect(out); out.connect(cp); cp.connect(ctx.destination); cp.connect(an)
  const decks = {}
  for (const k of ['a','b','bed']) {
    const g = ctx.createGain(), lo = ctx.createBiquadFilter(), mid = ctx.createBiquadFilter(), hi = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), cr = ctx.createGain()
    lo.type = 'lowshelf'; lo.frequency.value = 200; mid.type = 'peaking'; mid.frequency.value = 1100; mid.Q.value = .9
    hi.type = 'highshelf'; hi.frequency.value = 4200; lp.type = 'lowpass'; lp.frequency.value = 18000; lp.Q.value = 2
    g.connect(lo); lo.connect(mid); mid.connect(hi); hi.connect(lp); lp.connect(cr); cr.connect(bus)
    decks[k] = { g, lo, mid, hi, lp, cr }
  }
  M = { bus, f, cv, wet, out, cp, an, decks }
  applyUI(); return ctx
}
export function applyUI() { if (!M) return; const u = get().ui, t = ctx.currentTime; M.out.gain.setTargetAtTime(u.sound ? u.vol : 0, t, .02); M.wet.gain.setTargetAtTime(u.verb / 100 * .5, t, .05); M.f.frequency.setTargetAtTime(u.cutoff, t, .03) }

function fx(c, type, p) {
  const i = c.createGain(), o = c.createGain(), dry = c.createGain(), wet = c.createGain(), P = {}, osc = []
  const mix = v => { dry.gain.value = 1 - v; wet.gain.value = v }
  const wetTo = n => { i.connect(dry); dry.connect(o); n.connect(wet); wet.connect(o) }
  const L = (f, d, t) => { const os = c.createOscillator(), g = c.createGain(); os.frequency.value = f; g.gain.value = d; os.connect(g); g.connect(t); os.start(); osc.push(os); return g }
  switch (type) {
    case 'reverb': { const cv = c.createConvolver(); cv.buffer = ir(c, p.size); const df = c.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = p.damp; i.connect(df); df.connect(cv); wetTo(cv); mix(p.mix); P.mix = wet.gain; P.damp = df.frequency; break }
    case 'delay': { const d = c.createDelay(2), fb = c.createGain(); d.delayTime.value = p.time; fb.gain.value = p.fb; i.connect(d); d.connect(fb); fb.connect(d); wetTo(d); mix(p.mix); P.time = d.delayTime; P.fb = fb.gain; P.mix = wet.gain; break }
    case 'chorus': { const d = c.createDelay(.06); d.delayTime.value = .018; L(p.rate, .006 * p.depth, d.delayTime); i.connect(d); wetTo(d); mix(p.mix); P.mix = wet.gain; break }
    case 'flanger': { const d = c.createDelay(.03), fb = c.createGain(); d.delayTime.value = .005; fb.gain.value = p.fb; L(p.rate, .004 * p.depth, d.delayTime); i.connect(d); d.connect(fb); fb.connect(d); wetTo(d); mix(.5); P.fb = fb.gain; break }
    case 'phaser': { let cur = i; for (let k = 0; k < Math.round(p.stages); k++) { const ap = c.createBiquadFilter(); ap.type = 'allpass'; ap.frequency.value = 700 + k * 420; ap.Q.value = 1.4; L(p.rate, 500 * p.depth, ap.frequency); cur.connect(ap); cur = ap } cur.connect(o); i.connect(dry); dry.gain.value = .5; dry.connect(o); break }
    case 'distortion': { const ws = c.createWaveShaper(); ws.curve = curve(p.drive, 0); ws.oversample = '2x'; const t = c.createBiquadFilter(); t.type = 'lowpass'; t.frequency.value = p.tone; i.connect(ws); ws.connect(t); wetTo(t); mix(p.mix); P.tone = t.frequency; P.mix = wet.gain; break }
    case 'saturation': { const ws = c.createWaveShaper(); ws.curve = curve(p.amount, p.warmth); ws.oversample = '2x'; i.connect(ws); wetTo(ws); mix(p.mix); P.mix = wet.gain; break }
    case 'bitcrusher': { const ws = c.createWaveShaper(), st = Math.pow(2, Math.round(p.bits)), n = 2048, cv2 = new Float32Array(n); for (let k = 0; k < n; k++) { const x = k * 2 / n - 1; cv2[k] = Math.round(x * st) / st } ws.curve = cv2; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200 + p.rate * 14000; i.connect(ws); ws.connect(lp); wetTo(lp); mix(p.mix); P.mix = wet.gain; P.rate = lp.frequency; break }
    case 'eq': { let cur = i; [['lowshelf',140,'low'],['peaking',620,'lowmid'],['peaking',2600,'himid'],['highshelf',8200,'high']].forEach(([t, f, k]) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = 1; b.gain.value = p[k]; cur.connect(b); cur = b; P[k] = b.gain }); cur.connect(o); break }
    case 'compressor': { const d = c.createDynamicsCompressor(); d.threshold.value = p.thresh; d.ratio.value = p.ratio; d.attack.value = p.attack; d.release.value = p.release; d.knee.value = 8; i.connect(d); d.connect(o); P.thresh = d.threshold; P.ratio = d.ratio; break }
    case 'limiter': { const d = c.createDynamicsCompressor(); d.threshold.value = p.ceiling; d.ratio.value = 20; d.attack.value = .002; d.release.value = p.release; d.knee.value = 0; i.connect(d); d.connect(o); P.ceiling = d.threshold; break }
    case 'sidechain': { const g = c.createGain(); g.gain.value = 1 - p.depth * .5; const l = L(p.rate, p.depth * .5, g.gain); i.connect(g); g.connect(o); P.depth = l.gain; break }
    case 'pitchshift': { const d = c.createDelay(.1); d.delayTime.value = .012 + Math.abs(p.semi) * .001; const g = c.createGain(); g.gain.value = 1; i.connect(d); d.connect(g); g.connect(o); break }
    case 'timestretch': { const d = c.createDelay(.2); d.delayTime.value = Math.abs(p.factor - 1) * .02; i.connect(d); d.connect(o); P.factor = d.delayTime; break }
    case 'stereo': { const pn = c.createStereoPanner ? c.createStereoPanner() : null, g = c.createGain(); g.gain.value = cl(p.width, 0, 2); i.connect(g); if (pn) { pn.pan.value = p.pan; g.connect(pn); pn.connect(o); P.pan = pn.pan } else g.connect(o); P.width = g.gain; break }
    case 'vinyl': { const s = c.createBufferSource(); s.buffer = noise(c); s.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = .7; const ng = c.createGain(); ng.gain.value = p.noise * .05; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 14000 - p.age * 9000; s.connect(bp); bp.connect(ng); ng.connect(o); s.start(); osc.push(s); i.connect(lp); lp.connect(o); const wob = c.createDelay(.05); wob.delayTime.value = .004; L(.7, p.wobble * .003, wob.delayTime); i.connect(wob); wob.connect(lp); P.noise = ng.gain; P.age = lp.frequency; break }
  }
  return { i, o, P, osc }
}
function chain(c, tr, dest) {
  const inp = c.createGain(); let cur = inp; const handles = {}
  for (const f of (tr.fx || [])) { if (!f.on) continue; const n = fx(c, f.type, f.params); cur.connect(n.i); cur = n.o; handles[f.id] = n.P }
  const g = c.createGain(); g.gain.value = tr.mute ? 0 : tr.gain
  const pn = c.createStereoPanner ? c.createStereoPanner() : null
  cur.connect(g); if (pn) { pn.pan.value = tr.pan; g.connect(pn); pn.connect(dest) } else g.connect(dest)
  return { inp, g, pn, handles }
}
function drum(c, dest, idx, t, vel, p) {
  const g = c.createGain(); g.connect(dest)
  const k = ((idx % 8) + 8) % 8, tu = p.tune || 1, de = p.decay || 1, sn = p.snap ?? .6
  const N = () => { const s = c.createBufferSource(); s.buffer = noise(c); return s }
  const O = (ty, f) => { const o = c.createOscillator(); o.type = ty; o.frequency.value = f; return o }
  if (k === 0 || k === 6) { const o = O('sine', (k === 6 ? 118 : 158) * tu); o.frequency.exponentialRampToValueAtTime((k === 6 ? 30 : 44) * tu, t + .14 * de); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(1.05 * vel, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + .4 * de); o.connect(g); o.start(t); o.stop(t + .45 * de + .05) }
  else if (k === 1) { const s = N(), bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1850 * tu; bp.Q.value = .8; const o = O('triangle', 188 * tu), og = c.createGain(); og.gain.value = .3 * sn; s.connect(bp); bp.connect(g); o.connect(og); og.connect(g); g.gain.setValueAtTime(.7 * vel, t); g.gain.exponentialRampToValueAtTime(.0001, t + .19 * de); s.start(t); s.stop(t + .2); o.start(t); o.stop(t + .2) }
  else if (k === 2 || k === 7) { const s = N(), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = (k === 7 ? 5200 : 7800) * tu; s.connect(hp); hp.connect(g); g.gain.setValueAtTime(.26 * vel * sn, t); g.gain.exponentialRampToValueAtTime(.0001, t + (k === 7 ? .13 : .05) * de); s.start(t); s.stop(t + .16) }
  else if (k === 3) { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 1.3; bp.connect(g); for (let j = 0; j < 3; j++) { const s = N(); s.connect(bp); s.start(t + j * .011); s.stop(t + j * .011 + .05) } g.gain.setValueAtTime(.58 * vel, t); g.gain.exponentialRampToValueAtTime(.0001, t + .22 * de) }
  else if (k === 4) { const o = O('sine', 232 * tu); o.frequency.exponentialRampToValueAtTime(96 * tu, t + .2); g.gain.setValueAtTime(.55 * vel, t); g.gain.exponentialRampToValueAtTime(.0001, t + .3 * de); o.connect(g); o.start(t); o.stop(t + .32) }
  else { const o = O('square', 845 * tu), hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 620; o.connect(hp); hp.connect(g); g.gain.setValueAtTime(.24 * vel, t); g.gain.exponentialRampToValueAtTime(.0001, t + .045 * de); o.start(t); o.stop(t + .06) }
}
function synth(c, dest, midi, t, len, vel, p, detune) {
  const g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = p.res
  const base = hz(midi + (p.oct || 0) * 12) * Math.pow(2, (detune || 0) / 12), cut = cl(p.cutoff * (.5 + vel), 120, 17000)
  f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(160, cut * .35), t + Math.max(.08, len))
  const o1 = c.createOscillator(), o2 = c.createOscillator(), g2 = c.createGain()
  o1.type = p.wave; o2.type = p.wave === 'sine' ? 'triangle' : p.wave
  o1.frequency.value = base; o2.frequency.value = base * (1 + p.det / 1200); g2.gain.value = .4
  o1.connect(f); o2.connect(g2); g2.connect(f)
  let node = f
  if (p.drive > .05) { const ws = c.createWaveShaper(); ws.curve = curve(p.drive, .4); f.connect(ws); node = ws }
  node.connect(g); g.connect(dest)
  const a = Math.max(.002, p.atk), d = Math.max(.05, len + p.dec * .4)
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.32 * vel, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d)
  o1.start(t); o2.start(t); o1.stop(t + a + d + .03); o2.stop(t + a + d + .03)
}
function applyAuto(c, proj, ch, t0, spb) {
  for (const a of proj.automation || []) {
    const chn = ch[a.trackId]; if (!chn) continue
    let param = null
    if (a.target === 'track.gain') param = chn.g.gain
    else if (a.target === 'track.pan') param = chn.pn?.pan
    else if (a.target.startsWith('fx:')) { const [, id, p] = a.target.split(':'); param = chn.handles[id]?.[p] }
    if (!param) continue
    const pts = [...a.points].sort((x, y) => x.t - y.t)
    param.cancelScheduledValues(t0)
    pts.forEach(p => param.linearRampToValueAtTime(a.target === 'track.pan' ? p.v * 2 - 1 : p.v, t0 + p.t * spb))
  }
}
function scheduleAll(c, proj, ch, t0, spb, from, to) {
  const solo = proj.tracks.some(t => t.solo)
  for (const tr of proj.tracks) {
    if (tr.mute || (solo && !tr.solo)) continue
    const I = inst(tr.inst)
    if (tr.kind === 'audio') {
      for (const clip of proj.clips || []) {
        if (clip.trackId !== tr.id || !clip.buf || clip.t < from - .001 || clip.t >= to) continue
        const s = c.createBufferSource(); s.buffer = clip.buf; s.playbackRate.value = clip.rate || 1
        s.connect(ch[tr.id].inp); s.start(t0 + (clip.t - from) * spb, clip.offset || 0)
      }
      continue
    }
    for (const n of proj.notes) {
      if (n.trackId !== tr.id || n.t < from - 1e-6 || n.t >= to) continue
      const at = t0 + (n.t - from) * spb
      let dest = ch[tr.id].inp
      if (n.fx && n.fx.length) {
        let cur = dest
        for (const f of n.fx) { if (!f.on) continue; const nn2 = fx(c, f.type, f.params); const tap = c.createGain(); cur.connect(tap); tap.connect(nn2.i); cur = nn2.o }
        const out = c.createGain(); cur.connect(out); out.connect(dest); dest = out
      }
      if (I.kind === 'drum') drum(c, dest, n.pitch - 36, at, n.vel, tr.params)
      else synth(c, dest, n.pitch, at, n.len * spb, n.vel, { ...tr.params, cutoff:tr.params.cutoff * (.6 + (n.tone ?? .5)), drive:cl((tr.params.drive || 0) + (n.drive || 0), 0, 1) }, 0)
    }
  }
}
const pos = () => !ctx || !T.kind ? T.off : T.playing ? cl(T.off + (ctx.currentTime - T.t0) * T.rate, T.off, T.dur) : T.off
function notify() { set(s => ({ ...s, player:{ ...s.player, playing:T.playing } })) }
function stopAll(keepOff) {
  if (T.bs) { try { T.bs.onended = null; T.bs.stop() } catch (e) {} T.bs = null }
  clearInterval(T.timer); T.timer = 0; T.playing = false; T.kind = null; T.onEnd = null; T.scratch = 0; T.rate = 1
  if (!keepOff) T.off = 0
  notify()
}
function finish() { const cb = T.onEnd; stopAll(); if (cb) cb() }
function tick() {
  if (!ctx || !T.kind || T.kind === 'buffer') return
  const spb = 60 / T.bpm, cur = pos(), beat = cur / spb, win = .25
  while (T.cur < beat + .5) {
    const from = T.cur, to = T.cur + win, t0 = ctx.currentTime + (from * spb - cur)
    if (T.kind === 'project') scheduleAll(ctx, T.proj, T.ch, t0, spb, from, to)
    else if (T.kind === 'pattern') {
      const p = T.pat, tr = T.tr, len = tr.bars * 16
      for (let s = Math.ceil(from * 4); s < to * 4; s++) {
        const i = ((s % len) + len) % len, at = t0 + (s / 4 - from) * spb
        if (p.kick[i]) drum(ctx, M.bus, 0, at, 1, inst('d909').def)
        if (p.snare[i]) drum(ctx, M.bus, 1, at, .85, inst('d909').def)
        if (p.hat[i]) drum(ctx, M.bus, 2, at, .7, inst('d909').def)
        if (p.clap[i]) drum(ctx, M.bus, 3, at, .7, inst('d909').def)
        if (p.bass[i]) synth(ctx, M.bus, 36 + tr.root, at, .22, .9, inst('b808').def, 0)
        if (p.lead[i]) synth(ctx, M.bus, p.pitch[i], at, .3, .72, inst('kpluck').def, 0)
      }
    } else if (T.kind === 'dj') {
      for (const k of ['a','b','bed']) {
        const d = T.dj[k]; if (!d.on || !d.tr) continue
        const p = d.pat, off = (d.region ? d.region.start : 0) * 4, len = d.tr.bars * 16
        for (let s = Math.ceil(from * 4); s < to * 4; s++) {
          const i = (((s + off) % len) + len) % len, at = t0 + (s / 4 - from) * spb
          const rt = Math.pow(2, d.pitch / 12) * (1 + T.scratch * 1.2)
          if (p.kick[i]) drum(ctx, M.decks[k].g, 0, at, 1, inst('d909').def)
          if (p.snare[i]) drum(ctx, M.decks[k].g, 1, at, .8, inst('d909').def)
          if (p.hat[i]) drum(ctx, M.decks[k].g, 2, at, .7, inst('d909').def)
          if (p.clap[i]) drum(ctx, M.decks[k].g, 3, at, .7, inst('d909').def)
          if (p.bass[i]) synth(ctx, M.decks[k].g, 36 + d.tr.root, at, .22, .9, { ...inst('b808').def, cutoff:700 * rt }, T.scratch * 16)
          if (p.lead[i]) synth(ctx, M.decks[k].g, p.pitch[i], at, .3, .72, { ...inst('kpluck').def, cutoff:3600 * rt }, T.scratch * 16)
        }
      }
    }
    T.cur = to
    if (T.region && T.cur >= T.region.end) { T.cur = T.region.start; T.off = T.cur * spb; T.t0 = ctx.currentTime }
    else if (T.cur >= T.dur / spb) { if (T.loop || T.kind === 'dj') { T.cur = 0; T.off = 0; T.t0 = ctx.currentTime } else { finish(); return } }
  }
}
function startBuf(buf, meta, opts) {
  stopAll(); const c = ensure(); if (!c) return false
  const s = c.createBufferSource(); s.buffer = buf; s.connect(M.bus)
  const off = cl(opts.from || 0, 0, Math.max(0, buf.duration - .05))
  s.start(0, off); T.bs = s; T.kind = 'buffer'; T.playing = true; T.t0 = c.currentTime; T.off = off; T.dur = buf.duration; T.onEnd = opts.onEnd || null
  s.onended = () => { if (T.bs !== s) return; T.bs = null; T.playing = false; const cb = T.onEnd; T.onEnd = null; T.kind = null; notify(); if (cb) cb() }
  set(x => ({ ...x, player:{ ...x.player, ...meta, playing:true } })); applyUI(); return true
}
function startLive(kind, meta, bpm, dur, opts) {
  stopAll(); const c = ensure(); if (!c) return false
  T.kind = kind; T.bpm = bpm; T.dur = dur; T.playing = true; T.t0 = c.currentTime; T.off = opts.from || 0
  T.cur = T.off / (60 / bpm); T.region = opts.region || null; T.loop = !!opts.loop; T.onEnd = opts.onEnd || null
  if (T.region && (T.cur < T.region.start || T.cur > T.region.end)) { T.cur = T.region.start; T.off = T.cur * 60 / bpm }
  T.timer = setInterval(tick, 25); tick()
  set(x => ({ ...x, player:{ ...x.player, ...meta, playing:true } })); applyUI(); return true
}
export async function renderProject(proj) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext
  if (!OAC) throw new Error('Офлайн-рендер недоступен в этом браузере')
  const spb = 60 / proj.bpm, beats = proj.bars * 4, sr = 44100
  const oc = new OAC(2, Math.ceil((beats * spb + 2.2) * sr), sr)
  const out = oc.createGain(); out.gain.value = .9
  const cp = oc.createDynamicsCompressor(); cp.threshold.value = -8; cp.ratio.value = 3
  out.connect(cp); cp.connect(oc.destination)
  const ch = {}; for (const tr of proj.tracks) ch[tr.id] = chain(oc, tr, out)
  for (const tr of proj.tracks) {
    if (tr.kind !== 'audio') continue
    for (const clip of proj.clips || []) {
      if (clip.trackId !== tr.id || clip.buf || !clip.data) continue
      try { const bin = Uint8Array.from(atob(clip.data), c => c.charCodeAt(0)); clip.buf = await oc.decodeAudioData(bin.buffer) } catch (e) {}
    }
  }
  applyAuto(oc, proj, ch, .05, spb)
  scheduleAll(oc, proj, ch, .05, spb, 0, beats + .001)
  const buf = await oc.startRendering()
  const d = buf.getChannelData(0), N = 180, peaks = [], step = Math.floor(d.length / N) || 1
  for (let i = 0; i < N; i++) { let mx = 0; for (let j = 0; j < step; j += 8) mx = Math.max(mx, Math.abs(d[i * step + j] || 0)); peaks.push(Math.min(1, mx)) }
  return { buf, peaks, duration:buf.duration }
}
export function wav(buf) {
  const ch = buf.numberOfChannels, n = buf.length, sr = buf.sampleRate, bytes = 44 + n * ch * 2
  const ab = new ArrayBuffer(bytes), v = new DataView(ab)
  const st = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  st(0, 'RIFF'); v.setUint32(4, bytes - 8, true); st(8, 'WAVE'); st(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true)
  v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); st(36, 'data'); v.setUint32(40, n * ch * 2, true)
  const dd = Array.from({ length:ch }, (_, i) => buf.getChannelData(i)); let o = 44
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const x = cl(dd[c][i], -1, 1); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true); o += 2 }
  return new Blob([ab], { type:'audio/wav' })
}
async function trackBuf(tr) { if (!tr.snap) return null; if (bufCache.has(tr.id)) return bufCache.get(tr.id); const r = await renderProject(tr.snap); bufCache.set(tr.id, r.buf); return r.buf }

const A = {
  ensure, applyUI, renderProject, wav, trackBuf,
  analyser: () => M?.an || null, pos, dur: () => T.dur, playing: () => T.playing, kind: () => T.kind,
  curTrack: () => get().player.trackId, scratchAmt: () => T.scratch,
  stop() { stopAll() },
  pause() { T.off = pos(); clearInterval(T.timer); T.timer = 0; if (T.bs) { try { T.bs.onended = null; T.bs.stop() } catch (e) {} T.bs = null; T.wasBuffer = T.kind === 'buffer' } T.playing = false; notify() },
  resume() {
    if (!T.kind) return false
    const c = ensure(); if (!c) return false
    if (T.wasBuffer) { const tr = TR(get().player.trackId); if (tr) { A.playTrack(tr, { from:T.off, count:false }); return true } return false }
    T.playing = true; T.t0 = c.currentTime; T.cur = T.off / (60 / T.bpm); T.timer = setInterval(tick, 25); tick(); notify(); return true
  },
  async playTrack(tr, opts = {}) {
    if (!tr) return false
    ensure()
    if (tr.snap) { try { const b = await trackBuf(tr); if (startBuf(b, { title:tr.name, author:dn(tr.ownerId), authorId:tr.ownerId, trackId:tr.id }, opts)) { if (opts.count !== false) countPlay(tr.id); return true } } catch (e) {} }
    T.tr = tr; T.pat = pattern(tr)
    const ok = startLive('pattern', { title:tr.name, author:dn(tr.ownerId), authorId:tr.ownerId, trackId:tr.id }, tr.bpm, tr.bars * 4 * 60 / tr.bpm, { ...opts, region:opts.region ?? tr.region })
    if (ok && opts.count !== false) countPlay(tr.id)
    return ok
  },
  playProject(p, opts = {}) {
    const c = ensure(); if (!c) return false
    const ch = {}; for (const tr of p.tracks) ch[tr.id] = chain(c, tr, M.bus)
    T.proj = p; T.ch = ch; applyAuto(c, p, ch, c.currentTime, 60 / p.bpm)
    return startLive('project', { title:p.name, author:'Студия', authorId:null, trackId:null }, p.bpm, p.bars * 4 * 60 / p.bpm, { ...opts, region:opts.region ?? p.region, loop:opts.loop ?? p.loop })
  },
  playDJ(dj, opts = {}) {
    const c = ensure(); if (!c) return false
    const d = {}; for (const k of ['a','b','bed']) d[k] = { ...dj[k], pat:dj[k].tr ? pattern(dj[k].tr) : null }
    T.dj = d; A.updateDJ(dj)
    return startLive('dj', { title:'Диджей-пульт', author:'Микшер', authorId:null, trackId:null }, dj.bpm, 16 * 60 / dj.bpm, { ...opts, loop:true })
  },
  updateDJ(dj) {
    if (!M) return
    if (T.kind === 'dj') { T.dj = dj; T.bpm = dj.bpm }
    const t = ctx.currentTime
    for (const k of ['a','b','bed']) { const d = dj[k], n = M.decks[k]
      n.g.gain.setTargetAtTime(d.on ? (k === 'bed' ? d.vol : .9) : 0, t, .03)
      n.lo.gain.setTargetAtTime(d.lo, t, .03); n.mid.gain.setTargetAtTime(d.mid, t, .03); n.hi.gain.setTargetAtTime(d.hi, t, .03)
      n.lp.frequency.setTargetAtTime(d.filter, t, .03) }
    M.decks.a.cr.gain.setTargetAtTime(Math.cos(dj.cross * Math.PI / 2), t, .02)
    M.decks.b.cr.gain.setTargetAtTime(Math.sin(dj.cross * Math.PI / 2), t, .02)
  },
  updateProject(p) { if (T.kind !== 'project') return; T.proj = p; for (const tr of p.tracks) { const c = T.ch[tr.id]; if (!c) continue; c.g.gain.setTargetAtTime(tr.mute ? 0 : tr.gain, ctx.currentTime, .02); if (c.pn) c.pn.pan.setTargetAtTime(tr.pan, ctx.currentTime, .03) } },
  seek(sec) {
    if (!T.kind) return
    if (T.kind === 'buffer') { const tr = TR(get().player.trackId); const was = T.playing; stopAll(true); if (tr && was) A.playTrack(tr, { from:sec, count:false }); else T.off = sec; return }
    T.off = cl(sec, 0, T.dur); T.cur = T.off / (60 / T.bpm); T.t0 = ctx.currentTime
    if (T.region && (T.cur < T.region.start || T.cur > T.region.end)) { T.cur = T.region.start; T.off = T.cur * 60 / T.bpm }
  },
  setRegion(r) { T.region = r; if (r) { const spb = 60 / T.bpm; if (T.cur < r.start || T.cur > r.end) { T.cur = r.start; T.off = T.cur * spb; T.t0 = ctx.currentTime } } },
  setLoop(v) { T.loop = v }, setRate(v) { T.rate = cl(v, .2, 3) },
  scratch(amt) {
    T.scratch = cl(amt, -1.6, 1.6)
    const c = ensure(); if (!c || !get().ui.sound) return
    const t = c.currentTime, s = c.createBufferSource(); s.buffer = noise(c)
    s.playbackRate.value = cl(.35 + Math.abs(amt) * 2.6, .2, 3.4)
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700 + Math.abs(amt) * 3400; bp.Q.value = 2.4
    const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(cl(Math.abs(amt) * .34, .02, .3), t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + .17)
    s.connect(bp); bp.connect(g); g.connect(M.bus); s.start(t); s.stop(t + .19)
    A.setRate(cl(1 + amt * .85, .22, 2.4))
  },
  scratchEnd() { T.scratch = 0; A.setRate(1) },
  blip(f = 880, d = .05, ty = 'square', v = .08) {
    if (!get().ui.sound) return
    const c = ensure(); if (!c) return
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain()
    o.type = ty; o.frequency.value = f
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + d)
    o.connect(g); g.connect(M.bus); o.start(t); o.stop(t + d + .02)
  },
  click() { A.blip(720, .045, 'square', .06) },
  note(midi, tr) { const c = ensure(); if (!c) return; const I = inst(tr?.inst || 'kgrand'); if (I.kind === 'drum') drum(c, M.bus, midi - 36, c.currentTime, .9, tr?.params || I.def); else synth(c, M.bus, midi, c.currentTime, .4, .85, tr?.params || I.def, 0) },
  whoosh() {
    if (!get().ui.sound) return
    const c = ensure(); if (!c) return
    const t = c.currentTime, s = c.createBufferSource(); s.buffer = noise(c)
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.3
    bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(5000, t + .4)
    const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.13, t + .07); g.gain.exponentialRampToValueAtTime(.0001, t + .52)
    s.connect(bp); bp.connect(g); g.connect(M.bus); s.start(t); s.stop(t + .55)
  },
  async rec() {
    const c = ensure(); if (!c) throw new Error('Аудио недоступно')
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Микрофон не поддерживается браузером')
    const st = await navigator.mediaDevices.getUserMedia({ audio:true }), mr = new MediaRecorder(st), ch = []
    mr.ondataavailable = e => ch.push(e.data)
    T.rec = { mr, st, ch, beat:pos() / (60 / (T.bpm || 110)) }; mr.start(); return true
  },
  async recStop() {
    if (!T.rec) return null
    const { mr, st, ch, beat } = T.rec
    const blob = await new Promise(r => { mr.onstop = () => r(new Blob(ch, { type:'audio/webm' })); mr.stop() })
    st.getTracks().forEach(t => t.stop()); T.rec = null
    const ab = await blob.arrayBuffer(), buf = await ctx.decodeAudioData(ab.slice(0))
    let bin = ''; const u8 = new Uint8Array(ab)
    for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192))
    return { id:uid('cl'), name:'Вокал ' + new Date().toLocaleTimeString('ru-RU'), t:beat, len:buf.duration * (T.bpm || 110) / 60, offset:0, rate:1, buf, data:btoa(bin) }
  },
  download(blob, name) { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000) }
}
export default A