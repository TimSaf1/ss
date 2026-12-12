import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react'
import { store } from '../lib/store'
import { onTick } from '../lib/ticker'
import { whoosh } from '../lib/audio'

const easeOut = t => 1 - Math.pow(1 - t, 3)
const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
const seg = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)))

const STRANDS = [
  { c: '--c1', k: 0.017, ph: 0, amp: 0.17, w: 2.6 },
  { c: '--c2', k: 0.026, ph: 1.7, amp: 0.11, w: 2.0 },
  { c: '--c3', k: 0.011, ph: 3.4, amp: 0.07, w: 1.6 }
]

export default function Stage({ route, render }) {
  const [pair, setPair] = useState({ cur: route, next: null })
  const curRef = useRef(route)
  const wrapRef = useRef(null), cvRef = useRef(null)
  const outRef = useRef(null), inRef = useRef(null)
  const animRef = useRef(null)
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 })

  useEffect(() => {
    const cv = cvRef.current, wrap = wrapRef.current
    const fit = () => {
      const r = wrap.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      sizeRef.current = { w: r.width, h: r.height, dpr }
      cv.width = Math.max(1, Math.floor(r.width * dpr))
      cv.height = Math.max(1, Math.floor(r.height * dpr))
      cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px'
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(wrap)
    return () => ro.disconnect()
  }, [])

  const clearFx = useCallback(() => {
    const cv = cvRef.current; if (!cv) return
    const g = cv.getContext('2d'); const { w, h } = sizeRef.current
    g.clearRect(0, 0, w, h)
    cv.classList.remove('live')
  }, [])

  const finish = useCallback(commit => {
    const a = animRef.current; if (!a) return
    a.stop?.(); animRef.current = null
    if (outRef.current) { outRef.current.style.transform = ''; outRef.current.style.opacity = '' }
    if (inRef.current) { inRef.current.style.transform = ''; inRef.current.style.opacity = ''; inRef.current.classList.remove('incoming') }
    clearFx()
    if (commit) setPair({ cur: curRef.current, next: null })
  }, [clearFx])

  useEffect(() => {
    if (route === curRef.current) return
    if (animRef.current) finish(true)
    const from = curRef.current
    curRef.current = route
    setPair({ cur: from, next: route })
  }, [route, finish])

  useLayoutEffect(() => {
    if (!pair.next || pair.next === pair.cur) return
    const outEl = outRef.current, inEl = inRef.current
    if (!inEl) return
    const s = store.get()
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const speed = s.master.speed
    const density = s.master.density
    const cv = cvRef.current
    const g = cv.getContext('2d')
    const css = getComputedStyle(cv)
    const cols = STRANDS.map(x => css.getPropertyValue(x.c).trim() || '#ff2f7e')
    const parts = []
    const MAX = Math.round(420 * density)
    let waveDone = false

    cv.classList.add('live')
    if (!reduced) whoosh()

    const t0 = performance.now()
    const DUR = reduced ? 240 : 1240
    inEl.classList.add('incoming')
    inEl.style.transform = reduced ? 'none' : 'translate3d(104%,0,0) scale(.965)'
    inEl.style.opacity = reduced ? '0' : '0.35'

    const spawnWave = (headX, W, H, tt) => {
      const n = Math.round(3 * density)
      for (let i = 0; i < n && parts.length < MAX; i++) {
        const x = headX + (Math.random() - 0.5) * W * 0.5
        const u = (x - headX) / (W * 0.31)
        const env = Math.exp(-u * u * 3.2)
        if (env < 0.12) continue
        const y = H * 0.5 + Math.sin(x * 0.017 + tt * 13) * H * 0.17 * env
        const dir = Math.random() < 0.5 ? -1 : 1
        parts.push({
          x, y, vx: -60 - Math.random() * 150, vy: dir * (70 + Math.random() * 210),
          life: 0, max: 0.55 + Math.random() * 0.65, r: 1.3 + Math.random() * 2.6,
          c: cols[(Math.random() * 3) | 0], kind: Math.random() < 0.22 ? 'ring' : 'dot'
        })
      }
    }
    const spawnShards = (edgeX, H) => {
      const n = Math.round(4 * density)
      for (let i = 0; i < n && parts.length < MAX; i++) {
        parts.push({
          x: Math.max(0, Math.min(sizeRef.current.w, edgeX)) + Math.random() * 12,
          y: Math.random() * H,
          vx: 90 + Math.random() * 340, vy: (Math.random() - 0.5) * 90,
          life: 0, max: 0.4 + Math.random() * 0.55, r: 1.6 + Math.random() * 4,
          rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 9,
          c: cols[(Math.random() * 3) | 0], kind: 'shard'
        })
      }
    }

    const stop = onTick((now, dt) => {
      const t = (now - t0) * speed
      const { w: W, h: H } = sizeRef.current
      g.clearRect(0, 0, W, H)

      if (!reduced) {
        const wt = seg(t, 0, 640)
        if (wt > 0 && wt < 1) {
          const headX = W * 1.18 - wt * (W * 1.42)
          const fade = Math.sin(Math.PI * wt)
          g.save()
          g.globalCompositeOperation = 'lighter'
          const grd = g.createLinearGradient(headX - 60, 0, headX + 60, 0)
          grd.addColorStop(0, 'transparent'); grd.addColorStop(0.5, cols[1] + ''); grd.addColorStop(1, 'transparent')
          g.globalAlpha = 0.16 * fade
          g.fillStyle = grd; g.fillRect(headX - 60, 0, 120, H)
          g.globalAlpha = 1
          STRANDS.forEach((st, si) => {
            g.beginPath()
            g.strokeStyle = cols[si]; g.lineWidth = st.w
            g.shadowBlur = store.get().glow ? 16 : 0; g.shadowColor = cols[si]
            g.globalAlpha = 0.9 * fade
            const half = W * 0.31
            for (let x = headX - half; x <= headX + half; x += 5) {
              const u = (x - headX) / half
              const env = Math.exp(-u * u * 3.2)
              const y = H * 0.5 + Math.sin(x * st.k + wt * 13 + st.ph) * H * st.amp * env
                + Math.sin(x * 0.043 - wt * 9) * H * 0.035 * env
              x === headX - half ? g.moveTo(x, y) : g.lineTo(x, y)
            }
            g.stroke()
          })
          g.shadowBlur = 0
          g.beginPath(); g.arc(headX, H * 0.5, 5 + 3 * fade, 0, 6.283)
          g.fillStyle = cols[2]; g.globalAlpha = fade; g.fill()
          g.restore()
          spawnWave(headX, W, H, wt)
        }

        const ot = easeInOut(seg(t, 360, 900))
        if (outEl) {
          outEl.style.transform = `translate3d(${-108 * ot}%,0,0)`
          outEl.style.opacity = String(1 - ot * 0.9)
        }
        if (t > 360 && t < 880) spawnShards(W * (1 - 1.08 * ot), H)

        const it = easeOut(seg(t, 600, 1220))
        inEl.style.transform = `translate3d(${104 * (1 - it)}%,0,0) scale(${0.965 + 0.035 * it})`
        inEl.style.opacity = String(0.35 + 0.65 * it)
      } else {
        const p = seg(t, 0, 240)
        if (outEl) outEl.style.opacity = String(1 - p)
        inEl.style.opacity = String(p)
      }

      g.save()
      g.globalCompositeOperation = 'lighter'
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]
        p.life += dt
        if (p.life >= p.max) { parts.splice(i, 1); continue }
        p.x += p.vx * dt; p.y += p.vy * dt
        p.vy *= 0.985; p.vx *= 0.99
        const a = 1 - p.life / p.max
        g.globalAlpha = a * 0.95
        g.fillStyle = p.c; g.strokeStyle = p.c
        if (store.get().glow) { g.shadowBlur = 10; g.shadowColor = p.c } else g.shadowBlur = 0
        if (p.kind === 'ring') {
          g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.y, p.r * (1 + p.life * 2.2), 0, 6.283); g.stroke()
        } else if (p.kind === 'shard') {
          p.rot += p.spin * dt
          g.save(); g.translate(p.x, p.y); g.rotate(p.rot)
          g.fillRect(-p.r, -p.r * 0.34, p.r * 2, p.r * 0.68); g.restore()
        } else {
          g.beginPath(); g.arc(p.x, p.y, p.r * a, 0, 6.283); g.fill()
        }
      }
      g.restore()

      if (t >= DUR) finish(true)
    })

    animRef.current = { stop }
    return () => { stop() }
  }, [pair.next, pair.cur, finish])

  useEffect(() => () => { animRef.current?.stop?.() }, [])

  return (
    <div className="stage-wrap" ref={wrapRef}>
      <main className="stage" id="stage">
        <div className="page" key={pair.cur} ref={outRef}>{render(pair.cur)}</div>
        {pair.next && pair.next !== pair.cur && (
          <div className="page incoming" key={pair.next} ref={inRef}>{render(pair.next)}</div>
        )}
      </main>
      <canvas className="fx" ref={cvRef} aria-hidden="true" />
    </div>
  )
}