import React, { useEffect, useRef, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { NAV, useDB, me, caps, set, cx, cl, clock, TR } from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Slider, Toggle, Av, ULink, Scope, toast, gate } from '../lib/ui'

const CX = 380, CY = 774, R2 = 760, R1 = 694, SPAN = 28, GAP = 1.15, RAD = Math.PI / 180
const pt = (r, a) => [CX + r * Math.sin(a * RAD), CY - r * Math.cos(a * RAD)]
const f = n => n.toFixed(2)
function sector(a0, a1, ro, ri, bow = .5) {
  const [x0, y0] = pt(ro, a0), [x1, y1] = pt(ro, a1), [x2, y2] = pt(ri, a1), [x3, y3] = pt(ri, a0)
  const rm = (ro + ri) / 2, [c1x, c1y] = pt(rm, a1 + bow), [c2x, c2y] = pt(rm, a0 - bow)
  return `M${f(x0)} ${f(y0)}A${ro} ${ro} 0 0 1 ${f(x1)} ${f(y1)}Q${f(c1x)} ${f(c1y)} ${f(x2)} ${f(y2)}A${ri} ${ri} 0 0 0 ${f(x3)} ${f(y3)}Q${f(c2x)} ${f(c2y)} ${f(x0)} ${f(y0)}Z`
}
const GL = { feed:'M-8 -6h9a2 2 0 0 1 2 2v9h-11a2 2 0 0 1-2-2v-9Zm11 3h4v7', studio:'M-7 -7v14M0 -7v14M7 -7v14M-10 -2h6M-3 3h6M4 -5h6', dj:'M-6 0a3 3 0 1 0 0-.01M6 0a3 3 0 1 0 0-.01M-10 7h20M-2 7l4-4', games:'M-6 -4h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5 2h-10a3 3 0 0 1-5-2v-1a4 4 0 0 1 4-4ZM-4 -1v4M-6 1h4', charts:'M-8 7V-1M-2.5 7V-7M3 7V1M8.5 7V-4', live:'M0 1a2 2 0 1 0 0-.01M0 3v6M-4 -3a5 5 0 0 0 0 7M4 -3a5 5 0 0 1 0 7', chats:'M-8 -6h16v10h-9l-5 4v-4h-2v-10Z', profile:'M0 -1a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 0 -1ZM-7 7a7 7 0 0 1 14 0' }

export function Console({ routeId }) {
  const nav = useNavigate(), c = caps()
  const keys = useMemo(() => {
    const w = (SPAN * 2 - GAP * (NAV.length - 1)) / NAV.length
    return NAV.map((n, i) => { const a0 = -SPAN + i * (w + GAP), a1 = a0 + w, mid = (a0 + a1) / 2, [px, py] = pt((R1 + R2) / 2, mid)
      return { ...n, a0, a1, mid, px, py, dx:Math.sin(mid * RAD) * 4, dy:-Math.cos(mid * RAD) * 4 } })
  }, [])
  const act = n => { if (n.adult && !c.adult) { toast(n.l + ': раздел открывается с 14 лет', { tone:'warn' }); return } A.click(); nav('/' + n.id) }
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
        return <g key={k.id} className={cx('key', on && 'on', lk && 'lk')} style={{ '--kx':k.dx + 'px', '--ky':k.dy + 'px', '--kc':`var(${k.h})` }}
          tabIndex={0} role="link" aria-current={on ? 'page' : undefined} aria-label={k.l + (lk ? ' — с 14 лет' : '')}
          onClick={() => act(k)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(k) } }}>
          <path className="bd" d={sector(k.a0, k.a1, R2, R1)} fill={on ? `url(#ka${i})` : `url(#kg${i})`} />
          <path className="fc" d={sector(k.a0 + .3, k.a1 - .3, R2 - 7, R1 + 7, .3)} />
          <g transform={`rotate(${f(k.mid)} ${f(k.px)} ${f(k.py)})`}>
            <g transform={`translate(${f(k.px)} ${f(k.py - 11)})`} className="ic"><path d={GL[k.id]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></g>
            <text className="lb" x={f(k.px)} y={f(k.py + 20)} textAnchor="middle">{k.l}</text>
          </g></g>
      })}
    </svg>
    <nav className="pads" aria-label="Главный пульт">{NAV.map(n => {
      const lk = n.adult && !c.adult
      return <button key={n.id} className={cx('pad', routeId === n.id && 'on', lk && 'lk')} style={{ '--kc':`var(${n.h})` }} onClick={() => act(n)}>
        <I n={n.id} s={18} /><span>{n.l}</span>{lk && <I n="lock" s={11} />}</button>
    })}</nav>
  </>
}

export function PlayerBar() {
  const S = useDB(), p = S.player, ui = S.ui
  const [pos, setPos] = useState(0), [dur, setDur] = useState(0), [playing, setPlaying] = useState(false)
  const seeking = useRef(false)
  useEffect(() => onTick(() => {
    if (!seeking.current) setPos(A.pos())
    setDur(A.dur()); setPlaying(A.playing())
  }), [])
  const uiSet = (k, v) => { set(s => ({ ...s, ui:{ ...s.ui, [k]:v } })); A.applyUI() }
  const exportWav = async () => {
    if (gate()) return
    const t = p.trackId ? TR(p.trackId) : null
    if (!t?.snap) { toast('Выберите свой отрендеренный трек', { tone:'warn' }); return }
    try { const b = await A.trackBuf(t); A.download(A.wav(b), t.name.replace(/\s+/g, '-') + '.wav'); toast('WAV выгружен') }
    catch (e) { toast('Экспорт: ' + e.message, { tone:'bad' }) }
  }
  return <footer className="player" aria-label="Глобальный плеер">
    <div className="plin">
      <div className="pg now">
        <Btn kind={playing ? 'pri' : ''} icon={playing ? 'pause' : 'play'} title={playing ? 'Пауза' : 'Играть'}
          onClick={() => { if (A.playing()) A.pause(); else if (!A.resume()) toast('Выберите трек в каталоге, ленте или чартах', { tone:'warn' }) }} />
        <Btn kind="gh" icon="stop" title="Стоп" onClick={() => A.stop()} />
        <div className="nowt">{p.authorId ? <ULink id={p.authorId} size={28} sub={p.title} /> : <><b>{p.title || 'Ничего не играет'}</b><span className="sub">{p.author || 'Выберите трек'}</span></>}</div>
      </div>
      <div className="pg seekg">
        <span className="tm mono">{clock(pos)}</span>
        <input className="seek" type="range" min={0} max={Math.max(1, dur)} step={.05} value={Math.min(pos, dur || 1)} aria-label="Позиция воспроизведения"
          style={{ '--p':(pos / Math.max(1, dur) * 100) + '%' }}
          onPointerDown={() => { seeking.current = true }} onPointerUp={() => { seeking.current = false; A.seek(pos) }}
          onChange={e => { const v = parseFloat(e.target.value); setPos(v); A.seek(v) }} />
        <span className="tm mono">{clock(dur)}</span><Scope />
      </div>
      <div className="pg">
        <Slider label="Громкость" value={ui.vol} min={0} max={1} step={.01} w={86} onChange={v => uiSet('vol', v)} />
        <Slider label="Свинг" value={ui.swing} min={0} max={60} unit="%" w={82} onChange={v => uiSet('swing', v)} />
        <Slider label="Реверб" value={ui.verb} min={0} max={100} unit="%" w={82} onChange={v => uiSet('verb', v)} />
        <Slider label="Фильтр" value={ui.cutoff} min={300} max={18000} step={100} unit="Гц" w={100} onChange={v => uiSet('cutoff', v)} />
        <Slider label="Частицы" value={ui.density} min={0} max={2} step={.1} w={82} onChange={v => set(s => ({ ...s, ui:{ ...s.ui, density:v } }))} />
        <Slider label="Переход" value={ui.speed} min={.5} max={2} step={.1} unit="×" w={82} onChange={v => set(s => ({ ...s, ui:{ ...s.ui, speed:v } }))} />
        <Toggle label="Свечение" on={ui.glow} onChange={v => { set(s => ({ ...s, ui:{ ...s.ui, glow:v } })); document.documentElement.dataset.glow = v ? 'on' : 'off' }} />
      </div>
      <div className="pg">
        <Btn size="sm" kind="gh" icon="reset" title="Сбросить мастер-секцию" onClick={() => { set(s => ({ ...s, ui:{ ...s.ui, vol:.85, swing:10, verb:22, cutoff:15000, density:1, speed:1 } })); A.applyUI(); toast('Мастер-секция сброшена') }} />
        <Btn size="sm" kind="gh" icon="dice" title="Случайные настройки" onClick={() => { set(s => ({ ...s, ui:{ ...s.ui, swing:Math.floor(Math.random() * 45), verb:Math.floor(Math.random() * 70), cutoff:900 + Math.floor(Math.random() * 15000) } })); A.applyUI(); toast('Мастер-секция пересобрана') }} />
        <Btn size="sm" kind="gh" icon="down" title="Скачать WAV" onClick={exportWav}>WAV</Btn>
      </div>
    </div>
  </footer>
}

const eo = t => 1 - Math.pow(1 - t, 3)
const eio = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
const sg = (t, a, b) => cl((t - a) / (b - a), 0, 1)
const STR = [{ k:.017, ph:0, amp:.17, w:2.6 }, { k:.026, ph:1.7, amp:.11, w:2 }, { k:.011, ph:3.4, amp:.07, w:1.6 }]

export function Stage({ routeKey, children }) {
  const wrap = useRef(null), cv = useRef(null), outRef = useRef(null), inRef = useRef(null)
  const [pair, setPair] = useState({ cur:routeKey, next:null, node:children })
  const nodes = useRef({ cur:children, next:null })
  const anim = useRef(null), curKey = useRef(routeKey)
  nodes.current.cur = pair.next ? nodes.current.cur : children
  if (pair.next) nodes.current.next = children

  useEffect(() => {
    if (routeKey === curKey.current) { nodes.current.cur = children; setPair(p => ({ ...p, node:children })); return }
    if (anim.current) anim.current()
    const prevKey = curKey.current, prevNode = nodes.current.cur
    curKey.current = routeKey
    nodes.current = { cur:prevNode, next:children }
    setPair({ cur:prevKey, next:routeKey, node:children })
  }, [routeKey])

  useEffect(() => {
    if (!pair.next || !inRef.current) return
    const outEl = outRef.current, inEl = inRef.current
    const ui = JSON.parse(localStorage.getItem('soundscape.v6') || '{}').ui || { speed:1, density:1, glow:true }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const speed = ui.speed ?? 1, dens = ui.density ?? 1
    const r = wrap.current.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1)
    cv.current.width = r.width * dpr; cv.current.height = r.height * dpr
    cv.current.style.width = r.width + 'px'; cv.current.style.height = r.height + 'px'
    const g = cv.current.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const cs = getComputedStyle(cv.current), cols = ['--c1','--c2','--c3'].map(c => cs.getPropertyValue(c).trim())
    const W = r.width, H = r.height, parts = [], MAX = Math.round(400 * dens)
    cv.current.classList.add('live'); if (!reduced) A.whoosh()
    const t0 = performance.now(), DUR = reduced ? 240 : 1240
    inEl.classList.add('in')
    inEl.style.transform = reduced ? 'none' : 'translate3d(104%,0,0) scale(.965)'
    inEl.style.opacity = reduced ? '0' : '.35'
    const done = () => {
      stop(); anim.current = null
      if (outEl) { outEl.style.transform = ''; outEl.style.opacity = '' }
      inEl.style.transform = ''; inEl.style.opacity = ''; inEl.classList.remove('in')
      g.clearRect(0, 0, W, H); cv.current.classList.remove('live')
      nodes.current.cur = nodes.current.next
      setPair({ cur:curKey.current, next:null, node:nodes.current.next })
    }
    const stop = onTick(now => {
      const t = (now - t0) * speed
      g.clearRect(0, 0, W, H)
      if (!reduced) {
        const wt = sg(t, 0, 640)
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
            for (let x = hx - half; x <= hx + half; x += 6) {
              const u2 = (x - hx) / half, env = Math.exp(-u2 * u2 * 3.2)
              const y = H * .5 + Math.sin(x * st.k + wt * 13 + st.ph) * H * st.amp * env + Math.sin(x * .043 - wt * 9) * H * .035 * env
              x === hx - half ? g.moveTo(x, y) : g.lineTo(x, y)
            }
            g.stroke()
          })
          g.shadowBlur = 0; g.globalAlpha = fade; g.fillStyle = cols[2]
          g.beginPath(); g.arc(hx, H * .5, 5 + 3 * fade, 0, 6.283); g.fill(); g.restore()
          for (let i = 0; i < Math.round(3 * dens) && parts.length < MAX; i++) {
            const x = hx + (Math.random() - .5) * W * .5, u2 = (x - hx) / (W * .31), env = Math.exp(-u2 * u2 * 3.2)
            if (env < .12) continue
            parts.push({ x, y:H * .5 + Math.sin(x * .017 + wt * 13) * H * .17 * env, vx:-60 - Math.random() * 150, vy:(Math.random() < .5 ? -1 : 1) * (70 + Math.random() * 210), life:0, max:.55 + Math.random() * .65, r:1.3 + Math.random() * 2.6, c:cols[(Math.random() * 3) | 0], kind:Math.random() < .22 ? 'ring' : 'dot' })
          }
        }
        const ot = eio(sg(t, 360, 900))
        if (outEl) { outEl.style.transform = `translate3d(${-108 * ot}%,0,0)`; outEl.style.opacity = String(1 - ot * .9) }
        if (t > 360 && t < 880) for (let i = 0; i < Math.round(4 * dens) && parts.length < MAX; i++)
          parts.push({ x:cl(W * (1 - 1.08 * ot), 0, W) + Math.random() * 12, y:Math.random() * H, vx:90 + Math.random() * 340, vy:(Math.random() - .5) * 90, life:0, max:.4 + Math.random() * .55, r:1.6 + Math.random() * 4, rot:Math.random() * 6.28, spin:(Math.random() - .5) * 9, c:cols[(Math.random() * 3) | 0], kind:'shard' })
        const it = eo(sg(t, 600, 1220))
        inEl.style.transform = `translate3d(${104 * (1 - it)}%,0,0) scale(${.965 + .035 * it})`
        inEl.style.opacity = String(.35 + .65 * it)
      } else { const p = sg(t, 0, 240); if (outEl) outEl.style.opacity = String(1 - p); inEl.style.opacity = String(p) }
      g.save(); g.globalCompositeOperation = 'lighter'
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.life += 1 / 60
        if (p.life >= p.max) { parts.splice(i, 1); continue }
        p.x += p.vx / 60; p.y += p.vy / 60; p.vy *= .985; p.vx *= .99
        const a = 1 - p.life / p.max
        g.globalAlpha = a * .95; g.fillStyle = p.c; g.strokeStyle = p.c
        g.shadowBlur = ui.glow ? 10 : 0; g.shadowColor = p.c
        if (p.kind === 'ring') { g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.y, p.r * (1 + p.life * 2.2), 0, 6.283); g.stroke() }
        else if (p.kind === 'shard') { p.rot += p.spin / 60; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-p.r, -p.r * .34, p.r * 2, p.r * .68); g.restore() }
        else { g.beginPath(); g.arc(p.x, p.y, p.r * a, 0, 6.283); g.fill() }
      }
      g.restore()
      if (t >= DUR) done()
    })
    anim.current = done
    return () => stop()
  }, [pair.next])

  return <div className="stagew" ref={wrap}>
    <div className="stage">
      {pair.next
        ? <><div className="page" key={pair.cur} ref={outRef}>{nodes.current.cur}</div><div className="page" key={pair.next} ref={inRef}>{nodes.current.next}</div></>
        : <div className="page" key={pair.cur}>{children}</div>}
    </div>
    <canvas className="fx" ref={cv} aria-hidden="true" />
  </div>
}