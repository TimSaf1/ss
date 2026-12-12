import React, { useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDB, me, caps, cx, clamp, dur, userById } from '../lib/core'
import { setUI, refreshCharts } from '../lib/api'
import * as A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { Icon, Btn, Slider, Stepper, Toggle, Scope, Avatar, UserLink } from '../lib/ui'

export const NAV = [
  { id: 'feed', label: 'Лента', hue: '--c1', adult: true },
  { id: 'studio', label: 'Студия', hue: '--c2' },
  { id: 'dj', label: 'Микшер', hue: '--c4' },
  { id: 'games', label: 'Игры', hue: '--c3' },
  { id: 'charts', label: 'Чарты', hue: '--c6' },
  { id: 'live', label: 'Эфир', hue: '--c5', adult: true },
  { id: 'chats', label: 'Чаты', hue: '--c7', adult: true },
  { id: 'profile', label: 'Профиль', hue: '--c8' }
]

const CX = 380, CY = 774, R2 = 760, R1 = 694, SPAN = 28, GAP = 1.15, RAD = Math.PI / 180
const pt = (r, a) => [CX + r * Math.sin(a * RAD), CY - r * Math.cos(a * RAD)]
const f = n => n.toFixed(2)
function sector(a0, a1, ro, ri, bow = .5) {
  const [x0, y0] = pt(ro, a0), [x1, y1] = pt(ro, a1), [x2, y2] = pt(ri, a1), [x3, y3] = pt(ri, a0)
  const rm = (ro + ri) / 2, [c1x, c1y] = pt(rm, a1 + bow), [c2x, c2y] = pt(rm, a0 - bow)
  return `M${f(x0)} ${f(y0)}A${ro} ${ro} 0 0 1 ${f(x1)} ${f(y1)}Q${f(c1x)} ${f(c1y)} ${f(x2)} ${f(y2)}A${ri} ${ri} 0 0 0 ${f(x3)} ${f(y3)}Q${f(c2x)} ${f(c2y)} ${f(x0)} ${f(y0)}Z`
}
const GLYPH = {
  feed: 'M-8 -6h9a2 2 0 0 1 2 2v9h-11a2 2 0 0 1-2-2v-9Zm11 3h4v7',
  studio: 'M-7 -7v14M0 -7v14M7 -7v14M-10 -2h6M-3 3h6M4 -5h6',
  dj: 'M-6 0a3 3 0 1 0 0-.01M6 0a3 3 0 1 0 0-.01M-10 7h20M-2 7l4-4',
  games: 'M-6 -4h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5 2h-10a3 3 0 0 1-5-2v-1a4 4 0 0 1 4-4ZM-4 -1v4M-6 1h4',
  charts: 'M-8 7V-1M-2.5 7V-7M3 7V1M8.5 7V-4',
  live: 'M0 1a2 2 0 1 0 0-.01M0 3v6M-4 -3a5 5 0 0 0 0 7M4 -3a5 5 0 0 1 0 7',
  chats: 'M-8 -6h16v10h-9l-5 4v-4h-2v-10Z',
  profile: 'M0 -1a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 0 -1ZM-7 7a7 7 0 0 1 14 0'
}

export function Console({ route, go, denied }) {
  const u = me(), c = caps(u)
  const keys = React.useMemo(() => {
    const w = (SPAN * 2 - GAP * (NAV.length - 1)) / NAV.length
    return NAV.map((n, i) => {
      const a0 = -SPAN + i * (w + GAP), a1 = a0 + w, mid = (a0 + a1) / 2
      const [px, py] = pt((R1 + R2) / 2, mid)
      return { ...n, a0, a1, mid, px, py, dx: Math.sin(mid * RAD) * 4, dy: -Math.cos(mid * RAD) * 4 }
    })
  }, [])
  const act = n => { if (n.adult && !c.adult) { denied(n); return } A.click(); go(n.id) }
  return <>
    <svg className="fan" viewBox="0 0 760 176" role="navigation" aria-label="Главный пульт">
      <defs>
        <linearGradient id="chassis" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--chassis1)" /><stop offset="1" stopColor="var(--chassis2)" /></linearGradient>
        {keys.map((k, i) => <linearGradient key={k.id} id={'kg' + i} x1="0" y1="0" x2=".3" y2="1">
          <stop offset="0" stopColor={`color-mix(in srgb, var(${k.hue}) 24%, var(--surface2))`} /><stop offset="1" stopColor="var(--surface)" /></linearGradient>)}
        {keys.map((k, i) => <linearGradient key={'a' + k.id} id={'ka' + i} x1="0" y1="0" x2=".3" y2="1">
          <stop offset="0" stopColor={`var(${k.hue})`} /><stop offset="1" stopColor={`color-mix(in srgb, var(${k.hue}) 45%, var(--c2))`} /></linearGradient>)}
      </defs>
      <path d={sector(-SPAN - 2.2, SPAN + 2.2, R2 + 10, R1 - 10, 0)} fill="url(#chassis)" stroke="var(--line)" strokeWidth="1.1" />
      {keys.map((k, i) => {
        const active = route === k.id, lock = k.adult && !c.adult
        return <g key={k.id} className={cx('key', active && 'active', lock && 'locked')}
          style={{ '--kx': k.dx + 'px', '--ky': k.dy + 'px', '--kc': `var(${k.hue})` }}
          tabIndex={0} role="link" aria-current={active ? 'page' : undefined} aria-label={k.label + (lock ? ' — с 14 лет' : '')}
          onClick={() => act(k)} onMouseEnter={A.hover}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(k) } }}>
          <path className="key-body" d={sector(k.a0, k.a1, R2, R1)} fill={active ? `url(#ka${i})` : `url(#kg${i})`} />
          <path className="key-face" d={sector(k.a0 + .3, k.a1 - .3, R2 - 7, R1 + 7, .3)} />
          <g transform={`rotate(${f(k.mid)} ${f(k.px)} ${f(k.py)})`}>
            <g transform={`translate(${f(k.px)} ${f(k.py - 11)})`} className="key-ico">
              <path d={GLYPH[k.id]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></g>
            <text className="key-label" x={f(k.px)} y={f(k.py + 20)} textAnchor="middle">{k.label}</text>
            {lock && <g transform={`translate(${f(k.px + 16)} ${f(k.py - 19)})`} className="key-lock">
              <path d="M-4 0h8v6h-8zM-2 0v-2a2 2 0 0 1 4 0v2" fill="none" stroke="currentColor" strokeWidth="1.3" /></g>}
          </g></g>
      })}
    </svg>
    <nav className="pads" aria-label="Главный пульт">
      {NAV.map(n => {
        const lock = n.adult && !c.adult
        return <button key={n.id} className={cx('pad', route === n.id && 'active', lock && 'locked')} style={{ '--kc': `var(${n.hue})` }}
          onClick={() => act(n)} aria-current={route === n.id ? 'page' : undefined}>
          <Icon n={n.id} s={18} /><span>{n.label}</span>{lock && <Icon n="lock" s={11} />}
        </button>
      })}
    </nav>
  </>
}

export function PlayerBar({ toast }) {
  const p = useDB(s => s.player), ui = useDB(s => s.ui)
  const [busy, setBusy] = useState(false)
  const nav = useNavigate()
  useEffect(() => { A.applyUI() }, [ui.sound, ui.verb, ui.cutoff])
  useEffect(() => onTick(() => { if (A.isPlaying('track') || A.isPlaying('project') || A.isPlaying('dj')) A.syncPlayer() }), [])
  const total = p.len || 1
  const exportWav = async () => {
    setBusy(true)
    try {
      const src = A.T.src
      if (!src) { toast('Сначала включите трек или проект', { tone: 'warn' }); return }
      const blob = await A.renderWav(src.kind === 'project' ? { kind: 'project', project: src.project, bpm: src.bpm } : { kind: 'track', track: src.track || src.dj.a.track, bpm: src.bpm })
      A.download(blob, `rezonans-${(p.title || 'track').replace(/\s+/g, '-')}.wav`)
      toast('WAV выгружен')
    } catch (e) { toast('Экспорт: ' + e.message, { tone: 'danger' }) } finally { setBusy(false) }
  }
  return <footer className="player" aria-label="Глобальный плеер">
    <div className="player-in">
      <div className="pgroup now">
        <Btn kind={p.playing ? 'pri' : ''} icon={p.playing ? 'pause' : 'play'} title={p.playing ? 'Пауза' : 'Играть'}
          onClick={() => { if (A.T.playing) A.pause(); else if (!A.resume()) toast('Выберите трек в ленте, чартах или студии', { tone: 'warn' }) }} />
        <Btn kind="gh" icon="stop" title="Стоп" onClick={() => A.stop()} />
        <div className="now-t">
          {p.authorId ? <UserLink id={p.authorId} size={30} sub={p.title} /> : <><b>{p.title || 'Ничего не играет'}</b><span className="sub">{p.author || 'Выберите трек'}</span></>}
        </div>
      </div>
      <div className="pgroup seekgroup">
        <span className="mono t">{dur(p.pos * 60 / (A.T.src?.bpm || 110))}</span>
        <input className="seek" type="range" min={0} max={A.beatsTotal()} step={0.25} value={p.pos}
          style={{ '--p': (p.pos / A.beatsTotal() * 100) + '%' }} onChange={e => A.seek(parseFloat(e.target.value))} aria-label="Позиция" />
        <span className="mono t">{dur(total)}</span>
        <Scope />
      </div>
      <div className="pgroup">
        <Slider label="Громкость" value={ui.vol ?? 0.85} min={0} max={1} step={.01} onChange={v => { setUI({ vol: v }); A.applyUI() }} w={88} />
        <Slider label="Свинг" value={ui.swing ?? 10} min={0} max={60} unit="%" onChange={v => setUI({ swing: v })} w={84} />
        <Slider label="Реверб" value={ui.verb ?? 24} min={0} max={100} unit="%" onChange={v => { setUI({ verb: v }); A.applyUI() }} w={84} />
        <Slider label="Фильтр" value={ui.cutoff ?? 14000} min={300} max={18000} step={100} unit="Гц" w={100} onChange={v => { setUI({ cutoff: v }); A.applyUI() }} />
        <Slider label="Частицы" value={ui.density} min={0} max={2} step={.1} onChange={v => setUI({ density: v })} w={84} />
        <Slider label="Переход" value={ui.speed} min={.5} max={2} step={.1} unit="×" onChange={v => setUI({ speed: v })} w={84} />
        <Toggle label="Свечение" on={ui.glow} onChange={v => setUI({ glow: v })} />
      </div>
      <div className="pgroup">
        <Btn size="sm" kind="gh" icon="reset" title="Сбросить мастер-секцию" onClick={() => { setUI({ vol: .85, swing: 10, verb: 24, cutoff: 14000, density: 1, speed: 1 }); A.applyUI(); toast('Мастер-секция сброшена') }} />
        <Btn size="sm" kind="gh" icon="dice" title="Случайные настройки" onClick={() => { setUI({ swing: Math.floor(Math.random() * 45), verb: Math.floor(Math.random() * 70), cutoff: 900 + Math.floor(Math.random() * 15000) }); A.applyUI(); toast('Мастер-секция пересобрана') }} />
        <Btn size="sm" kind="gh" icon="down" title="Скачать WAV" disabled={busy} onClick={exportWav}>{busy ? '…' : 'WAV'}</Btn>
      </div>
    </div>
  </footer>
}

const easeOut = t => 1 - Math.pow(1 - t, 3)
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1)
const STR = [{ c: '--c1', k: .017, ph: 0, amp: .17, w: 2.6 }, { c: '--c2', k: .026, ph: 1.7, amp: .11, w: 2 }, { c: '--c3', k: .011, ph: 3.4, amp: .07, w: 1.6 }]

export function Stage({ route, render }) {
  const [pair, setPair] = useState({ cur: route, next: null })
  const curRef = useRef(route), wrap = useRef(null), cv = useRef(null), out = useRef(null), inc = useRef(null)
  const anim = useRef(null), size = useRef({ w: 0, h: 0 })
  useEffect(() => {
    const fit = () => {
      const r = wrap.current.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1)
      size.current = { w: r.width, h: r.height }
      cv.current.width = Math.max(1, r.width * dpr); cv.current.height = Math.max(1, r.height * dpr)
      cv.current.style.width = r.width + 'px'; cv.current.style.height = r.height + 'px'
      cv.current.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    fit(); const ro = new ResizeObserver(fit); ro.observe(wrap.current); return () => ro.disconnect()
  }, [])
  const clear = useCallback(() => { const { w, h } = size.current; cv.current.getContext('2d').clearRect(0, 0, w, h); cv.current.classList.remove('live') }, [])
  const finish = useCallback(commit => {
    const a = anim.current; if (!a) return
    a.stop(); anim.current = null
    if (out.current) { out.current.style.transform = ''; out.current.style.opacity = '' }
    if (inc.current) { inc.current.style.transform = ''; inc.current.style.opacity = ''; inc.current.classList.remove('incoming') }
    clear(); if (commit) setPair({ cur: curRef.current, next: null })
  }, [clear])
  useEffect(() => {
    if (route === curRef.current) return
    if (anim.current) finish(true)
    const from = curRef.current; curRef.current = route
    setPair({ cur: from, next: route })
  }, [route, finish])
  useLayoutEffect(() => {
    if (!pair.next || pair.next === pair.cur || !inc.current) return
    const outEl = out.current, inEl = inc.current
    const ui = JSON.parse(localStorage.getItem('rezonans.db.v3') || '{}').ui || { speed: 1, density: 1, glow: true }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const speed = ui.speed ?? 1, density = ui.density ?? 1
    const g = cv.current.getContext('2d'), css = getComputedStyle(cv.current)
    const cols = STR.map(s => css.getPropertyValue(s.c).trim() || '#ff2f7e')
    const parts = [], MAX = Math.round(420 * density)
    cv.current.classList.add('live')
    if (!reduced) A.whoosh()
    const t0 = performance.now(), DUR = reduced ? 240 : 1240
    inEl.classList.add('incoming')
    inEl.style.transform = reduced ? 'none' : 'translate3d(104%,0,0) scale(.965)'
    inEl.style.opacity = reduced ? '0' : '.35'
    const stop = onTick((now, dt) => {
      const t = (now - t0) * speed, { w: W, h: H } = size.current
      g.clearRect(0, 0, W, H)
      if (!reduced) {
        const wt = seg(t, 0, 640)
        if (wt > 0 && wt < 1) {
          const hx = W * 1.18 - wt * W * 1.42, fade = Math.sin(Math.PI * wt)
          g.save(); g.globalCompositeOperation = 'lighter'
          const grd = g.createLinearGradient(hx - 60, 0, hx + 60, 0)
          grd.addColorStop(0, 'transparent'); grd.addColorStop(.5, cols[1]); grd.addColorStop(1, 'transparent')
          g.globalAlpha = .15 * fade; g.fillStyle = grd; g.fillRect(hx - 60, 0, 120, H); g.globalAlpha = 1
          STR.forEach((st, si) => {
            g.beginPath(); g.strokeStyle = cols[si]; g.lineWidth = st.w
            g.shadowBlur = ui.glow ? 15 : 0; g.shadowColor = cols[si]; g.globalAlpha = .9 * fade
            const half = W * .31
            for (let x = hx - half; x <= hx + half; x += 5) {
              const u = (x - hx) / half, env = Math.exp(-u * u * 3.2)
              const y = H * .5 + Math.sin(x * st.k + wt * 13 + st.ph) * H * st.amp * env + Math.sin(x * .043 - wt * 9) * H * .035 * env
              x === hx - half ? g.moveTo(x, y) : g.lineTo(x, y)
            }
            g.stroke()
          })
          g.shadowBlur = 0; g.globalAlpha = fade; g.fillStyle = cols[2]
          g.beginPath(); g.arc(hx, H * .5, 5 + 3 * fade, 0, 6.283); g.fill(); g.restore()
          for (let i = 0; i < Math.round(3 * density) && parts.length < MAX; i++) {
            const x = hx + (Math.random() - .5) * W * .5, u = (x - hx) / (W * .31), env = Math.exp(-u * u * 3.2)
            if (env < .12) continue
            parts.push({ x, y: H * .5 + Math.sin(x * .017 + wt * 13) * H * .17 * env, vx: -60 - Math.random() * 150, vy: (Math.random() < .5 ? -1 : 1) * (70 + Math.random() * 210), life: 0, max: .55 + Math.random() * .65, r: 1.3 + Math.random() * 2.6, c: cols[(Math.random() * 3) | 0], kind: Math.random() < .22 ? 'ring' : 'dot' })
          }
        }
        const ot = easeInOut(seg(t, 360, 900))
        if (outEl) { outEl.style.transform = `translate3d(${-108 * ot}%,0,0)`; outEl.style.opacity = String(1 - ot * .9) }
        if (t > 360 && t < 880) for (let i = 0; i < Math.round(4 * density) && parts.length < MAX; i++)
          parts.push({ x: clamp(W * (1 - 1.08 * ot), 0, W) + Math.random() * 12, y: Math.random() * H, vx: 90 + Math.random() * 340, vy: (Math.random() - .5) * 90, life: 0, max: .4 + Math.random() * .55, r: 1.6 + Math.random() * 4, rot: Math.random() * 6.28, spin: (Math.random() - .5) * 9, c: cols[(Math.random() * 3) | 0], kind: 'shard' })
        const it = easeOut(seg(t, 600, 1220))
        inEl.style.transform = `translate3d(${104 * (1 - it)}%,0,0) scale(${.965 + .035 * it})`
        inEl.style.opacity = String(.35 + .65 * it)
      } else {
        const p = seg(t, 0, 240)
        if (outEl) outEl.style.opacity = String(1 - p)
        inEl.style.opacity = String(p)
      }
      g.save(); g.globalCompositeOperation = 'lighter'
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.life += dt
        if (p.life >= p.max) { parts.splice(i, 1); continue }
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy *= .985; p.vx *= .99
        const a = 1 - p.life / p.max
        g.globalAlpha = a * .95; g.fillStyle = p.c; g.strokeStyle = p.c
        g.shadowBlur = ui.glow ? 10 : 0; g.shadowColor = p.c
        if (p.kind === 'ring') { g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.y, p.r * (1 + p.life * 2.2), 0, 6.283); g.stroke() }
        else if (p.kind === 'shard') { p.rot += p.spin * dt; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.r, -p.r * .34, p.r * 2, p.r * .68); g.restore() }
        else { g.beginPath(); g.arc(p.x, p.y, p.r * a, 0, 6.283); g.fill() }
      }
      g.restore()
      if (t >= DUR) finish(true)
    })
    anim.current = { stop }
    return () => stop()
  }, [pair.next, pair.cur, finish])
  return <div className="stage-wrap" ref={wrap}>
    <main className="stage">
      <div className="page" key={pair.cur} ref={out}>{render(pair.cur)}</div>
      {pair.next && pair.next !== pair.cur && <div className="page incoming" key={pair.next} ref={inc}>{render(pair.next)}</div>}
    </main>
    <canvas className="fx" ref={cv} aria-hidden="true" />
  </div>
}