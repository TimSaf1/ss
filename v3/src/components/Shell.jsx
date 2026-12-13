import React, { useContext, useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react'
import { useNavigate, useLocation, UNSAFE_LocationContext as LocationContext, UNSAFE_NavigationContext as NavigationContext } from 'react-router-dom'
import { NAV, useDB, get, caps, set, cx, cl, clock, TR } from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Slider, Toggle, Av, ULink, Scope, toast, gate } from '../lib/ui'

const CX = 380, CY = 774, R2 = 760, R1 = 694, SPAN = 28, GAP = 1.15, RAD = Math.PI / 180
const pt = (r, a) => [CX + r * Math.sin(a * RAD), CY - r * Math.cos(a * RAD)]
const f = n => n.toFixed(2)
function sector(a0, a1, ro, ri, bow = 0.5) {
  const [x0, y0] = pt(ro, a0), [x1, y1] = pt(ro, a1), [x2, y2] = pt(ri, a1), [x3, y3] = pt(ri, a0)
  const rm = (ro + ri) / 2, [c1x, c1y] = pt(rm, a1 + bow), [c2x, c2y] = pt(rm, a0 - bow)
  return `M${f(x0)} ${f(y0)}A${ro} ${ro} 0 0 1 ${f(x1)} ${f(y1)}Q${f(c1x)} ${f(c1y)} ${f(x2)} ${f(y2)}A${ri} ${ri} 0 0 0 ${f(x3)} ${f(y3)}Q${f(c2x)} ${f(c2y)} ${f(x0)} ${f(y0)}Z`
}
const GL = {
  feed: 'M5 4h14v13H5zM9 8h6M9 12h4', studio: 'M6 4v16M12 4v16M18 4v16M4 9h4M10 15h4M16 7h4',
  dj: 'M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 11a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM4 20h16',
  games: 'M7 8h10a4 4 0 0 1 4 4v2a3 3 0 0 1-5.4 1.8L14.5 15h-5l-1.1.8A3 3 0 0 1 3 14v-2a4 4 0 0 1 4-4ZM8 11v3M6.5 12.5h3M16 11.5h.01M18 13.5h.01',
  charts: 'M5 20V11M10 20V5M15 20v-6M20 20V8', live: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12 14v7M8.5 9.5a5 5 0 0 0 0 5M15.5 9.5a5 5 0 0 1 0 5',
  chats: 'M4 5h16v11H10l-6 4V5ZM8 9h8M8 12h5', profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 20a7 7 0 0 1 14 0'
}

/* Векторный логотип: рисунок без подписи, читается в обеих темах */
export function Logo({ size = 38 }) {
  return (
    <span className="logobox" style={{ width: size, height: Math.round(size * 0.82) }} aria-label="SOUNDSCAPE">
      <svg viewBox="0 0 40 33" width="100%" height="100%">
        <rect x="1" y="1" width="38" height="31" rx="9" fill="var(--ch2)" stroke="var(--ln2)" strokeWidth="1.2" />
        <path d="M6 15q4-11 8 0t8 0 8 0 4 0" fill="none" stroke="var(--c1)" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M6 21q4-7 8 0t8 0 8 0 4 0" fill="none" stroke="var(--c2)" strokeWidth="1.8" strokeLinecap="round" opacity=".9" />
        <circle cx="14" cy="9" r="1.8" fill="var(--c3)" />
        <circle cx="27" cy="24" r="1.5" fill="var(--c4)" />
      </svg>
    </span>
  )
}
export function BrandBlock({ onClick, hero = false }) {
  return (
    <button type="button" className={cx('brand', hero && 'hero')} onClick={onClick} title="SOUNDSCAPE">
      <Logo size={hero ? 56 : 38} />
      {hero
        ? <span className="brandcol"><b>SOUNDSCAPE</b><span>музыкальная сеть и студия</span></span>
        : <b className="brandname">SOUNDSCAPE</b>}
    </button>
  )
}

export function Console({ routeId }) {
  const nav = useNavigate(), c = caps()
  const keys = useMemo(() => {
    const w = (SPAN * 2 - GAP * (NAV.length - 1)) / NAV.length
    return NAV.map((n, i) => {
      const a0 = -SPAN + i * (w + GAP), a1 = a0 + w, mid = (a0 + a1) / 2
      const [px, py] = pt((R1 + R2) / 2, mid)
      return { ...n, a0, a1, mid, px, py, dx: Math.sin(mid * RAD) * 4, dy: -Math.cos(mid * RAD) * 4 }
    })
  }, [])
  const act = n => {
    if (n.adult && !c.adult) { toast(n.l + ': раздел открывается с 14 лет', { tone: 'warn' }); return }
    A.click(); nav('/' + n.id)
  }
  return <>
    <svg className="fan" viewBox="0 0 760 176" role="navigation" aria-label="Главный пульт">
      <defs>
        <linearGradient id="chz" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--ch1)" /><stop offset="1" stopColor="var(--ch2)" /></linearGradient>
        {keys.map((k, i) => <React.Fragment key={k.id}>
          <linearGradient id={'kg' + i} x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stopColor={`color-mix(in srgb, var(${k.h}) 24%, var(--sf2))`} /><stop offset="1" stopColor="var(--sf)" /></linearGradient>
          <linearGradient id={'ka' + i} x1="0" y1="0" x2=".3" y2="1"><stop offset="0" stopColor={`var(${k.h})`} /><stop offset="1" stopColor={`color-mix(in srgb, var(${k.h}) 45%, var(--c2))`} /></linearGradient>
        </React.Fragment>)}
      </defs>
      <path d={sector(-SPAN - 2.2, SPAN + 2.2, R2 + 10, R1 - 10, 0)} fill="url(#chz)" stroke="var(--ln)" strokeWidth="1.1" />
      {keys.map((k, i) => {
        const on = routeId === k.id, lk = k.adult && !c.adult
        return <g key={k.id} className={cx('key', on && 'on', lk && 'lk')} style={{ '--kx': k.dx + 'px', '--ky': k.dy + 'px', '--kc': `var(${k.h})` }}
          tabIndex={0} role="link" aria-current={on ? 'page' : undefined} aria-label={k.l + (lk ? ' — с 14 лет' : '')}
          onClick={e => { e.currentTarget.blur?.(); act(k) }}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(k) } }}>
          <path className="bd" d={sector(k.a0, k.a1, R2, R1)} fill={on ? `url(#ka${i})` : `url(#kg${i})`} />
          <path className="fc" d={sector(k.a0 + .3, k.a1 - .3, R2 - 7, R1 + 7, .3)} />
          {/* иконка и подпись стоят вертикально по центру клавиши — без поворота и смещения */}
          <g className="ic" transform={`translate(${f(k.px)} ${f(k.py - 12)})`}>
            <path d={GL[k.id]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <text className="lb" x={f(k.px)} y={f(k.py + 19)} textAnchor="middle">{k.l}</text>
          {lk && <g className="ic" transform={`translate(${f(k.px + 18)} ${f(k.py - 22)}) scale(.62)`}>
            <path d={GL.lock || 'M-4 0h8v6h-8zM-2 0v-2a2 2 0 0 1 4 0v2'} fill="none" stroke="currentColor" strokeWidth="2" />
          </g>}
        </g>
      })}
    </svg>
    <nav className="pads" aria-label="Главный пульт">{NAV.map(n => {
      const lk = n.adult && !c.adult
      return <button key={n.id} className={cx('pad', routeId === n.id && 'on', lk && 'lk')} style={{ '--kc': `var(${n.h})` }} onClick={e => { e.currentTarget.blur(); act(n) }}>
        <I n={n.id} s={18} /><span>{n.l}</span>{lk && <I n="lock" s={11} />}</button>
    })}</nav>
  </>
}

export function PlayerBar() {
  const S = useDB(), p = S.player, ui = S.ui
  const [pos, setPos] = useState(0), [dur, setDur] = useState(0), [playing, setPlaying] = useState(false)
  const seeking = useRef(false)
  useEffect(() => onTick(() => { if (!seeking.current) setPos(A.pos()); setDur(A.dur()); setPlaying(A.playing()) }), [])
  const uiSet = (k, v) => { set(s => ({ ...s, ui: { ...s.ui, [k]: v } })); A.applyUI() }
  const exportWav = async () => {
    if (gate()) return
    const t = p.trackId ? TR(p.trackId) : null
    if (!t?.snap) { toast('Выберите свой отрендеренный трек', { tone: 'warn' }); return }
    try { const b = await A.trackBuf(t); A.download(A.wav(b), t.name.replace(/\s+/g, '-') + '.wav'); toast('WAV выгружен') } catch (e) { toast('Экспорт: ' + e.message, { tone: 'bad' }) }
  }
  return <footer className="player" aria-label="Глобальный плеер"><div className="plin">
    <div className="pg now">
      <Btn kind={playing ? 'pri' : ''} icon={playing ? 'pause' : 'play'} title={playing ? 'Пауза' : 'Играть'}
        onClick={() => { if (A.playing()) A.pause(); else if (!A.resume()) toast('Выберите трек в ленте или чартах', { tone: 'warn' }) }} />
      <Btn kind="gh" icon="stop" title="Стоп" onClick={() => A.stop()} />
      <div className="nowt">{p.authorId ? <ULink id={p.authorId} size={28} sub={p.title} /> : <><b>{p.title || 'Ничего не играет'}</b><span className="sub">{p.author || 'Выберите трек'}</span></>}</div>
    </div>
    <div className="pg seekg">
      <span className="tm mono">{clock(pos)}</span>
      <input className="seek" type="range" min={0} max={Math.max(1, dur)} step={0.05} value={Math.min(pos, dur || 1)} aria-label="Позиция"
        style={{ '--p': (pos / Math.max(1, dur) * 100) + '%' }}
        onPointerDown={() => { seeking.current = true }} onPointerUp={() => { seeking.current = false; A.seek(pos) }}
        onChange={e => { const v = parseFloat(e.target.value); setPos(v); if (!seeking.current) A.seek(v) }} />
      <span className="tm mono">{clock(dur)}</span><Scope />
    </div>
    <div className="pg">
      <Slider label="Громкость" value={ui.vol} min={0} max={1} step={.01} w={86} onChange={v => uiSet('vol', v)} />
      <Slider label="Свинг" value={ui.swing} min={0} max={60} unit="%" w={82} onChange={v => uiSet('swing', v)} />
      <Slider label="Реверб" value={ui.verb} min={0} max={100} unit="%" w={82} onChange={v => uiSet('verb', v)} />
      <Slider label="Фильтр" value={ui.cutoff} min={300} max={18000} step={100} unit="Гц" w={100} onChange={v => uiSet('cutoff', v)} />
      <Slider label="Частицы" value={ui.density} min={0} max={2} step={.1} w={82} onChange={v => set(s => ({ ...s, ui: { ...s.ui, density: v } }))} />
      <Slider label="Переход" value={ui.speed} min={.5} max={2} step={.1} unit="×" w={82} onChange={v => set(s => ({ ...s, ui: { ...s.ui, speed: v } }))} />
      <Toggle label="Свечение" on={ui.glow} onChange={v => { set(s => ({ ...s, ui: { ...s.ui, glow: v } })); document.documentElement.dataset.glow = v ? 'on' : 'off' }} />
      <Toggle label="Звук кнопок" on={ui.clicks !== false} onChange={v => set(s => ({ ...s, ui: { ...s.ui, clicks: v } }))} />
    </div>
    <div className="pg">
      <Btn size="sm" kind="gh" icon="reset" title="Сброс" onClick={() => { set(s => ({ ...s, ui: { ...s.ui, vol: .85, swing: 10, verb: 22, cutoff: 15000, density: 1, speed: 1 } })); A.applyUI(); toast('Мастер-секция сброшена') }} />
      <Btn size="sm" kind="gh" icon="dice" title="Случайно" onClick={() => { set(s => ({ ...s, ui: { ...s.ui, swing: Math.floor(Math.random() * 45), verb: Math.floor(Math.random() * 70), cutoff: 900 + Math.floor(Math.random() * 15000) } })); A.applyUI(); toast('Мастер-секция пересобрана') }} />
      <Btn size="sm" kind="gh" icon="down" title="Скачать WAV" onClick={exportWav}>WAV</Btn>
    </div>
  </div></footer>
}

function FrozenRouter({ location, children }) {
  const nav = useContext(NavigationContext)
  const value = useMemo(() => ({ location, navigationType: 'POP' }), [location])
  return <LocationContext.Provider value={value}><NavigationContext.Provider value={nav}>{children}</NavigationContext.Provider></LocationContext.Provider>
}

const PH = { wave: 380, outA: 380, outB: 760, inA: 760, inB: 1180, end: 1200 }
const eo = t => 1 - Math.pow(1 - t, 3)
const eio = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
const sg = (t, a, b) => cl((t - a) / (b - a), 0, 1)
const STR = [{ k: .017, ph: 0, amp: .17, w: 2.6 }, { k: .026, ph: 1.7, amp: .11, w: 2 }, { k: .011, ph: 3.4, amp: .07, w: 1.6 }]

export function Stage({ routeKey, children }) {
  const loc = useLocation()
  const wrap = useRef(null), cv = useRef(null), outRef = useRef(null), inRef = useRef(null)
  const committed = useRef({ key: routeKey, node: children, loc })
  const latest = useRef(children), latestLoc = useRef(loc), prevChildren = useRef(children)
  const inTrans = useRef(false), stopRaf = useRef(null)
  const [pair, setPair] = useState(null)

  useLayoutEffect(() => { latest.current = children; latestLoc.current = loc })

  const clearCanvas = () => {
    const el = cv.current
    if (el) { const r = el.getBoundingClientRect(); el.getContext('2d').clearRect(0, 0, r.width, r.height); el.classList.remove('live') }
  }
  const resetIn = () => {
    const el = inRef.current
    if (!el) return
    el.style.transform = ''; el.style.opacity = ''; el.style.visibility = ''; el.style.pointerEvents = ''
  }
  const cancelAnim = () => { if (stopRaf.current) { stopRaf.current(); stopRaf.current = null } clearCanvas() }

  useLayoutEffect(() => {
    if (pair && pair.inKey === routeKey) return
    if (!pair && routeKey === committed.current.key) return
    cancelAnim()
    /* прерывание: входящая страница становится исходящей — сбрасываем её стили,
       уходящий узел не трогаем (он размонтируется), поэтому вспышки нет */
    if (pair) resetIn()
    const out = pair ? { key: pair.inKey, node: prevChildren.current, loc: pair.inLoc } : committed.current
    committed.current = { key: routeKey, node: children, loc }
    inTrans.current = true
    setPair({ outKey: out.key, outNode: out.node, outLoc: out.loc, inKey: routeKey, inLoc: loc })
  }, [routeKey])

  useLayoutEffect(() => { if (!inTrans.current) committed.current = { key: routeKey, node: children, loc } })
  useLayoutEffect(() => { prevChildren.current = children })

  useLayoutEffect(() => {
    if (!pair || !inRef.current) return
    const outEl = outRef.current, inEl = inRef.current
    const ui = get().ui
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const speed = ui.speed ?? 1, dens = ui.density ?? 1
    const r = wrap.current.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1)
    const el = cv.current
    el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr)
    el.style.width = r.width + 'px'; el.style.height = r.height + 'px'
    const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const cs = getComputedStyle(el)
    const cols = ['--c1', '--c2', '--c3'].map(c => cs.getPropertyValue(c).trim())
    const W = r.width, H = r.height, parts = [], MAX = Math.round(400 * dens)
    el.classList.add('live'); if (!reduced) A.whoosh()
    const t0 = performance.now()
    inEl.style.visibility = 'hidden'; inEl.style.pointerEvents = 'none'; inEl.style.opacity = '0'
    inEl.style.transform = reduced ? 'none' : 'translate3d(104%,0,0) scale(.97)'
    if (outEl) { outEl.style.transform = 'none'; outEl.style.opacity = '1' }
    const settle = () => {
      cancelAnim()
      resetIn()
      inTrans.current = false
      committed.current = { key: pair.inKey, node: latest.current, loc: latestLoc.current }
      setPair(null)
    }
    const stop = onTick(now => {
      const t = (now - t0) * speed
      g.clearRect(0, 0, W, H)
      if (reduced) {
        const half = 110
        if (outEl) outEl.style.opacity = String(1 - sg(t, 0, half))
        if (t >= half) { inEl.style.visibility = 'visible'; inEl.style.opacity = String(sg(t, half, half * 2)) }
        if (t >= half * 2) settle()
        return
      }
      const wt = sg(t, 0, PH.wave)
      if (wt > 0 && wt < 1) {
        const hx = W * 1.18 - wt * W * 1.42, fade = Math.sin(Math.PI * wt)
        g.save(); g.globalCompositeOperation = 'lighter'
        const grd = g.createLinearGradient(hx - 60, 0, hx + 60, 0)
        grd.addColorStop(0, 'transparent'); grd.addColorStop(.5, cols[1]); grd.addColorStop(1, 'transparent')
        g.globalAlpha = .15 * fade; g.fillStyle = grd; g.fillRect(hx - 60, 0, 120, H); g.globalAlpha = 1
        STR.forEach((st, si) => {
          g.beginPath(); g.strokeStyle = cols[si]; g.lineWidth = st.w; g.shadowBlur = ui.glow ? 15 : 0; g.shadowColor = cols[si]; g.globalAlpha = .9 * fade
          const half = W * .31
          for (let x = hx - half; x <= hx + half; x += 6) {
            const u2 = (x - hx) / half, env = Math.exp(-u2 * u2 * 3.2)
            const y = H * .5 + Math.sin(x * st.k + wt * 13 + st.ph) * H * st.amp * env + Math.sin(x * .043 - wt * 9) * H * .035 * env
            if (x === hx - half) g.moveTo(x, y); else g.lineTo(x, y)
          }
          g.stroke()
        })
        g.shadowBlur = 0; g.globalAlpha = fade; g.fillStyle = cols[2]
        g.beginPath(); g.arc(hx, H * .5, 5 + 3 * fade, 0, 6.283); g.fill(); g.restore()
        for (let i = 0, sp = Math.round(3 * dens); i < sp && parts.length < MAX; i++) {
          const x = hx + (Math.random() - .5) * W * .5, u2 = (x - hx) / (W * .31), env = Math.exp(-u2 * u2 * 3.2)
          if (env < .12) continue
          parts.push({ x, y: H * .5 + Math.sin(x * .017 + wt * 13) * H * .17 * env, vx: -60 - Math.random() * 150, vy: (Math.random() < .5 ? -1 : 1) * (70 + Math.random() * 210), life: 0, max: .5 + Math.random() * .6, r: 1.3 + Math.random() * 2.6, c: cols[(Math.random() * 3) | 0], kind: Math.random() < .22 ? 'ring' : 'dot' })
        }
      }
      const ot = eio(sg(t, PH.outA, PH.outB))
      if (outEl) { outEl.style.transform = `translate3d(${-108 * ot}%,0,0)`; outEl.style.opacity = String(1 - ot) }
      if (t > PH.outA && t < PH.outB - 20) for (let i = 0, sp = Math.round(4 * dens); i < sp && parts.length < MAX; i++)
        parts.push({ x: cl(W * (1 - 1.08 * ot), 0, W) + Math.random() * 12, y: Math.random() * H, vx: 90 + Math.random() * 340, vy: (Math.random() - .5) * 90, life: 0, max: .4 + Math.random() * .5, r: 1.6 + Math.random() * 4, rot: Math.random() * 6.28, spin: (Math.random() - .5) * 9, c: cols[(Math.random() * 3) | 0], kind: 'shard' })
      if (t >= PH.inA) {
        const it = eo(sg(t, PH.inA, PH.inB))
        inEl.style.visibility = 'visible'
        inEl.style.transform = `translate3d(${104 * (1 - it)}%,0,0) scale(${.97 + .03 * it})`
        inEl.style.opacity = String(it)
        if (it > .97) inEl.style.pointerEvents = ''
      }
      g.save(); g.globalCompositeOperation = 'lighter'
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.life += 1 / 60
        if (p.life >= p.max) { parts.splice(i, 1); continue }
        p.x += p.vx / 60; p.y += p.vy / 60; p.vy *= .985; p.vx *= .99
        const a = 1 - p.life / p.max
        g.globalAlpha = a * .95; g.fillStyle = p.c; g.strokeStyle = p.c; g.shadowBlur = ui.glow ? 10 : 0; g.shadowColor = p.c
        if (p.kind === 'ring') { g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.y, p.r * (1 + p.life * 2.2), 0, 6.283); g.stroke() }
        else if (p.kind === 'shard') { p.rot += p.spin / 60; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.r, -p.r * .34, p.r * 2, p.r * .68); g.restore() }
        else { g.beginPath(); g.arc(p.x, p.y, p.r * a, 0, 6.283); g.fill() }
      }
      g.restore()
      if (t >= PH.end) settle()
    })
    stopRaf.current = stop
    return () => { stop(); if (stopRaf.current === stop) stopRaf.current = null }
  }, [pair])

  useEffect(() => () => cancelAnim(), [])

  return (
    <div className="stagew" ref={wrap}>
      <div className="stage">
        {pair ? <>
          <div className="page" key={pair.outKey} ref={outRef} aria-hidden="true"><FrozenRouter location={pair.outLoc}>{pair.outNode}</FrozenRouter></div>
          <div className="page in" key={pair.inKey} ref={inRef}><FrozenRouter location={pair.inLoc}>{children}</FrozenRouter></div>
        </> : <div className="page" key={routeKey}><FrozenRouter location={loc}>{children}</FrozenRouter></div>}
      </div>
      <canvas className="fx" ref={cv} aria-hidden="true" />
    </div>
  )
}