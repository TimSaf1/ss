export const RUN = { GRAV: 2900, JUMP: 640, PW: 30, PH: 30, BASE: 268, FIXED: 1 / 120 }
export const SIZES = {
  normal: { pw: 30, ph: 30, label: 'Обычный' },
  small: { pw: 20, ph: 20, label: 'Мелкий' }
}
export { RUN_THEMES, runMode } from './ext'
import { RUN_THEMES } from './ext'

export function finishOf(objects) {
  if (!objects.length) return 1200
  return Math.max(...objects.map(o => o.x + o.w)) + 340
}

export function makeRunner(objects, bpm, opts = {}) {
  const sz = SIZES[opts.size] || SIZES.normal
  const theme = RUN_THEMES[opts.mode] || RUN_THEMES.classic
  return {
    objects, finishX: finishOf(objects),
    tempo: Math.max(0.72, Math.min(1.9, (bpm || 120) / 120)) * theme.tempo,
    pw: sz.pw, ph: sz.ph, mode: opts.mode || 'classic',
    x: 0, y: 0, vy: 0, rot: 0, grounded: true, coyote: 0.09, buffer: 0, held: false,
    speedMul: 1, boost: 0, score: 0, dead: false, won: false,
    hits: new Set(), trail: []
  }
}
export const runnerJump = p => { p.buffer = 0.13 }
export const runnerHold = (p, v) => { p.held = v; if (v) p.buffer = 0.13 }

export function stepRunner(p, dt) {
  const ev = {}
  if (p.dead || p.won) return ev
  p.boost = Math.max(0, p.boost - dt)
  if (p.boost === 0) p.speedMul = 1
  p.coyote = Math.max(0, p.coyote - dt)
  p.buffer = Math.max(0, p.buffer - dt)

  if ((p.buffer > 0 || p.held) && (p.grounded || p.coyote > 0)) {
    p.vy = RUN.JUMP; p.grounded = false; p.coyote = 0; p.buffer = 0; ev.jumped = true
  }

  p.x += RUN.BASE * p.tempo * p.speedMul * dt
  const prevY = p.y
  const wasGrounded = p.grounded
  p.vy -= RUN.GRAV * dt
  p.y += p.vy * dt
  p.grounded = false
  if (p.y <= 0) { p.y = 0; p.vy = 0; p.grounded = true }

  const L = p.x, Rr = p.x + p.pw
  for (const o of p.objects) {
    if (Rr <= o.x + 2 || L >= o.x + o.w - 2) continue
    const ot = o.y + o.h, ob = o.y, B = p.y, Tt = p.y + p.ph

    if (o.type === 'spike' || o.type === 'saw') {
      if (Tt > ob + 6 && B < ot - 6) { p.dead = true; ev.died = true; return ev }
      continue
    }
    if (o.type === 'portal') {
      if (Tt > ob && B < ot && !p.hits.has(o.id)) {
        p.hits.add(o.id); p.speedMul = 1.55; p.boost = 1.2; p.score += 80; ev.portal = true
      }
      continue
    }
    if (p.vy <= 0 && prevY >= ot - 2 && B <= ot) {
      p.y = ot; p.vy = 0; p.grounded = true
      if (o.type === 'spring') { p.vy = RUN.JUMP * 1.3; p.grounded = false; p.score += 50; ev.spring = true }
      else if (!wasGrounded) { ev.landed = true; p.score += 2 }
      continue
    }
    if (p.vy > 0 && prevY + p.ph <= ob + 2 && Tt >= ob) { p.y = ob - p.ph; p.vy = 0; continue }
    if (Tt > ob + 4 && B < ot - 4) { p.dead = true; ev.died = true; return ev }
  }

  if (p.grounded) {
    p.coyote = 0.09
    const q = Math.PI / 2
    p.rot += (Math.round(p.rot / q) * q - p.rot) * Math.min(1, dt * 22)
    if (!wasGrounded) ev.landed = true
  } else {
    p.rot += dt * 7.4
  }

  p.trail.push({ x: p.x, y: p.y, life: 0 })
  if (p.trail.length > 26) p.trail.shift()
  for (const t of p.trail) t.life += dt

  if (p.x >= p.finishX) { p.won = true; p.score += 500; ev.won = true }
  return ev
}

export function advanceRunner(p, dt) {
  const ev = {}
  let acc = Math.min(0.05, dt)
  let guard = 0
  while (acc > 0 && guard++ < 12) {
    const h = Math.min(RUN.FIXED, acc)
    const e = stepRunner(p, h)
    acc -= h
    for (const k in e) ev[k] = true
    if (p.dead || p.won) break
  }
  return ev
}