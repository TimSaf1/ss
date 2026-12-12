import React, { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { NAV, useDB, get, caps, set, cx, cl, clock, TR } from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Slider, Toggle, Av, ULink, Scope, toast, gate } from '../lib/ui'

const CX = 380, CY = 774, R2 = 760, R1 = 694, SPAN = 28, GAP = 1.15, RAD = Math.PI / 180
const pt = (r, a) => [CX + r * Math.sin(a * RAD), CY - r * Math.cos(a * RAD)]
const f = n => n.toFixed(2)

function sector(a0, a1, ro, ri, bow = 0.5) {
  const [x0, y0] = pt(ro, a0)
  const [x1, y1] = pt(ro, a1)
  const [x2, y2] = pt(ri, a1)
  const [x3, y3] = pt(ri, a0)
  const rm = (ro + ri) / 2
  const [c1x, c1y] = pt(rm, a1 + bow)
  const [c2x, c2y] = pt(rm, a0 - bow)
  return `M${f(x0)} ${f(y0)}A${ro} ${ro} 0 0 1 ${f(x1)} ${f(y1)}Q${f(c1x)} ${f(c1y)} ${f(x2)} ${f(y2)}A${ri} ${ri} 0 0 0 ${f(x3)} ${f(y3)}Q${f(c2x)} ${f(c2y)} ${f(x0)} ${f(y0)}Z`
}

const GL = {
  feed: 'M-8 -6h9a2 2 0 0 1 2 2v9h-11a2 2 0 0 1-2-2v-9Zm11 3h4v7',
  studio: 'M-7 -7v14M0 -7v14M7 -7v14M-10 -2h6M-3 3h6M4 -5h6',
  dj: 'M-6 0a3 3 0 1 0 0-.01M6 0a3 3 0 1 0 0-.01M-10 7h20M-2 7l4-4',
  games: 'M-6 -4h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5 2h-10a3 3 0 0 1-5-2v-1a4 4 0 0 1 4-4ZM-4 -1v4M-6 1h4',
  charts: 'M-8 7V-1M-2.5 7V-7M3 7V1M8.5 7V-4',
  live: 'M0 1a2 2 0 1 0 0-.01M0 3v6M-4 -3a5 5 0 0 0 0 7M4 -3a5 5 0 0 1 0 7',
  chats: 'M-8 -6h16v10h-9l-5 4v-4h-2v-10Z',
  profile: 'M0 -1a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 0 -1ZM-7 7a7 7 0 0 1 14 0'
}

export function Console({ routeId }) {
  const nav = useNavigate()
  const c = caps()
  const keys = useMemo(() => {
    const w = (SPAN * 2 - GAP * (NAV.length - 1)) / NAV.length
    return NAV.map((n, i) => {
      const a0 = -SPAN + i * (w + GAP)
      const a1 = a0 + w
      const mid = (a0 + a1) / 2
      const [px, py] = pt((R1 + R2) / 2, mid)
      return { ...n, a0, a1, mid, px, py, dx: Math.sin(mid * RAD) * 4, dy: -Math.cos(mid * RAD) * 4 }
    })
  }, [])
  const act = n => {
    if (n.adult && !c.adult) { toast(n.l + ': раздел открывается с 14 лет', { tone: 'warn' }); return }
    A.click()
    nav('/' + n.id)
  }
  return (
    <>
      <svg className="fan" viewBox="0 0 760 176" role="navigation" aria-label="Главный пульт">
        <defs>
          <linearGradient id="chz" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--ch1)" /><stop offset="1" stopColor="var(--ch2)" />
          </linearGradient>
          {keys.map((k, i) => (
            <React.Fragment key={k.id}>
              <linearGradient id={'kg' + i} x1="0" y1="0" x2=".3" y2="1">
                <stop offset="0" stopColor={`color-mix(in srgb, var(${k.h}) 24%, var(--sf2))`} />
                <stop offset="1" stopColor="var(--sf)" />
              </linearGradient>
              <linearGradient id={'ka' + i} x1="0" y1="0" x2=".3" y2="1">
                <stop offset="0" stopColor={`var(${k.h})`} />
                <stop offset="1" stopColor={`color-mix(in srgb, var(${k.h}) 45%, var(--c2))`} />
              </linearGradient>
            </React.Fragment>
          ))}
        </defs>
        <path d={sector(-SPAN - 2.2, SPAN + 2.2, R2 + 10, R1 - 10, 0)} fill="url(#chz)" stroke="var(--ln)" strokeWidth="1.1" />
        {keys.map((k, i) => {
          const on = routeId === k.id
          const lk = k.adult && !c.adult
          return (
            <g key={k.id} className={cx('key', on && 'on', lk && 'lk')}
              style={{ '--kx': k.dx + 'px', '--ky': k.dy + 'px', '--kc': `var(${k.h})` }}
              tabIndex={0} role="link" aria-current={on ? 'page' : undefined}
              aria-label={k.l + (lk ? ' — с 14 лет' : '')}
              onClick={e => { e.currentTarget.blur?.(); act(k) }}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(k) } }}>
              <path className="bd" d={sector(k.a0, k.a1, R2, R1)} fill={on ? `url(#ka${i})` : `url(#kg${i})`} />
              <path className="fc" d={sector(k.a0 + 0.3, k.a1 - 0.3, R2 - 7, R1 + 7, 0.3)} />
              <g transform={`rotate(${f(k.mid)} ${f(k.px)} ${f(k.py)})`}>
                <g transform={`translate(${f(k.px)} ${f(k.py - 11)})`} className="ic">
                  <path d={GL[k.id]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                </g>
                <text className="lb" x={f(k.px)} y={f(k.py + 20)} textAnchor="middle">{k.l}</text>
              </g>
            </g>
          )
        })}
      </svg>
      <nav className="pads" aria-label="Главный пульт">
        {NAV.map(n => {
          const lk = n.adult && !c.adult
          return (
            <button key={n.id} className={cx('pad', routeId === n.id && 'on', lk && 'lk')}
              style={{ '--kc': `var(${n.h})` }} onClick={e => { e.currentTarget.blur(); act(n) }}>
              <I n={n.id} s={18} /><span>{n.l}</span>{lk && <I n="lock" s={11} />}
            </button>
          )
        })}
      </nav>
    </>
  )
}

export function PlayerBar() {
  const S = useDB()
  const p = S.player
  const ui = S.ui
  const [pos, setPos] = useState(0)
  const [dur, setDur] = useState(0)
  const [playing, setPlaying] = useState(false)
  const seeking = useRef(false)

  useEffect(() => onTick(() => {
    if (!seeking.current) setPos(A.pos())
    setDur(A.dur())
    setPlaying(A.playing())
  }), [])

  const uiSet = (k, v) => { set(s => ({ ...s, ui: { ...s.ui, [k]: v } })); A.applyUI() }
  const exportWav = async () => {
    if (gate()) return
    const t = p.trackId ? TR(p.trackId) : null
    if (!t?.snap) { toast('Выберите свой отрендеренный трек', { tone: 'warn' }); return }
    try {
      const b = await A.trackBuf(t)
      A.download(A.wav(b), t.name.replace(/\s+/g, '-') + '.wav')
      toast('WAV выгружен')
    } catch (e) { toast('Экспорт: ' + e.message, { tone: 'bad' }) }
  }

  return (
    <footer className="player" aria-label="Глобальный плеер">
      <div className="plin">
        <div className="pg now">
          <Btn kind={playing ? 'pri' : ''} icon={playing ? 'pause' : 'play'} title={playing ? 'Пауза' : 'Играть'}
            onClick={() => {
              if (A.playing()) A.pause()
              else if (!A.resume()) toast('Выберите трек в ленте, чартах или каталоге прослушивания', { tone: 'warn' })
            }} />
          <Btn kind="gh" icon="stop" title="Стоп" onClick={() => A.stop()} />
          <div className="nowt">
            {p.authorId
              ? <ULink id={p.authorId} size={28} sub={p.title} />
              : <><b>{p.title || 'Ничего не играет'}</b><span className="sub">{p.author || 'Выберите трек'}</span></>}
          </div>
        </div>
        <div className="pg seekg">
          <span className="tm mono">{clock(pos)}</span>
          <input className="seek" type="range" min={0} max={Math.max(1, dur)} step={0.05}
            value={Math.min(pos, dur || 1)} aria-label="Позиция воспроизведения"
            style={{ '--p': (pos / Math.max(1, dur) * 100) + '%' }}
            onPointerDown={() => { seeking.current = true }}
            onPointerUp={() => { seeking.current = false; A.seek(pos) }}
            onChange={e => { const v = parseFloat(e.target.value); setPos(v); A.seek(v) }} />
          <span className="tm mono">{clock(dur)}</span>
          <Scope />
        </div>
        <div className="pg">
          <Slider label="Громкость" value={ui.vol} min={0} max={1} step={0.01} w={86} onChange={v => uiSet('vol', v)} />
          <Slider label="Свинг" value={ui.swing} min={0} max={60} unit="%" w={82} onChange={v => uiSet('swing', v)} />
          <Slider label="Реверб" value={ui.verb} min={0} max={100} unit="%" w={82} onChange={v => uiSet('verb', v)} />
          <Slider label="Фильтр" value={ui.cutoff} min={300} max={18000} step={100} unit="Гц" w={100} onChange={v => uiSet('cutoff', v)} />
          <Slider label="Частицы" value={ui.density} min={0} max={2} step={0.1} w={82} onChange={v => set(s => ({ ...s, ui: { ...s.ui, density: v } }))} />
          <Slider label="Переход" value={ui.speed} min={0.5} max={2} step={0.1} unit="×" w={82} onChange={v => set(s => ({ ...s, ui: { ...s.ui, speed: v } }))} />
          <Toggle label="Свечение" on={ui.glow} onChange={v => {
            set(s => ({ ...s, ui: { ...s.ui, glow: v } }))
            document.documentElement.dataset.glow = v ? 'on' : 'off'
          }} />
        </div>
        <div className="pg">
          <Btn size="sm" kind="gh" icon="reset" title="Сбросить мастер-секцию" onClick={() => {
            set(s => ({ ...s, ui: { ...s.ui, vol: 0.85, swing: 10, verb: 22, cutoff: 15000, density: 1, speed: 1 } }))
            A.applyUI(); toast('Мастер-секция сброшена')
          }} />
          <Btn size="sm" kind="gh" icon="dice" title="Случайные настройки" onClick={() => {
            set(s => ({ ...s, ui: { ...s.ui, swing: Math.floor(Math.random() * 45), verb: Math.floor(Math.random() * 70), cutoff: 900 + Math.floor(Math.random() * 15000) } }))
            A.applyUI(); toast('Мастер-секция пересобрана')
          }} />
          <Btn size="sm" kind="gh" icon="down" title="Скачать WAV" onClick={exportWav}>WAV</Btn>
        </div>
      </div>
    </footer>
  )
}

/* ═══ переход: 1) текущая страница + волна  2) сдвиг текущей  3) выезд новой ═══ */
const PH = { wave: 520, outA: 560, outB: 980, inA: 1040, inB: 1560, end: 1580 }
const eo = t => 1 - Math.pow(1 - t, 3)
const eio = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
const sg = (t, a, b) => cl((t - a) / (b - a), 0, 1)
const STR = [
  { k: 0.017, ph: 0, amp: 0.17, w: 2.6 },
  { k: 0.026, ph: 1.7, amp: 0.11, w: 2 },
  { k: 0.011, ph: 3.4, amp: 0.07, w: 1.6 }
]

export function Stage({ routeKey, children }) {
  const wrap = useRef(null)
  const cv = useRef(null)
  const outRef = useRef(null)
  const inRef = useRef(null)

  /* committed — то, что реально стоит на экране; обновляется только вне перехода */
  const committed = useRef({ key: routeKey, node: children })
  const latest = useRef(children)
  const trans = useRef(null)
  const stopRaf = useRef(null)
  const [out, setOut] = useState(null)

  const clearFx = () => {
    const el = cv.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.getContext('2d').clearRect(0, 0, r.width, r.height)
    el.classList.remove('live')
  }

  const settle = key => {
    if (stopRaf.current) { stopRaf.current(); stopRaf.current = null }
    if (outRef.current) { outRef.current.style.transform = ''; outRef.current.style.opacity = '' }
    if (inRef.current) {
      inRef.current.style.transform = ''
      inRef.current.style.opacity = ''
      inRef.current.style.pointerEvents = ''
    }
    clearFx()
    trans.current = null
    committed.current = { key, node: latest.current }
    setOut(null)
  }

  /* 1 — старт перехода ДО отрисовки кадра, старая страница замораживается */
  useLayoutEffect(() => {
    if (routeKey === committed.current.key) return
    if (trans.current) settle(trans.current.to)
    const frozen = committed.current
    trans.current = { from: frozen.key, to: routeKey }
    setOut(frozen)
  }, [routeKey])

  /* 2 — анимация */
  useLayoutEffect(() => {
    if (!out || !inRef.current) return
    const outEl = outRef.current
    const inEl = inRef.current
    const ui = get().ui
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const speed = ui.speed ?? 1
    const dens = ui.density ?? 1
    const r = wrap.current.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const el = cv.current
    el.width = Math.round(r.width * dpr)
    el.height = Math.round(r.height * dpr)
    el.style.width = r.width + 'px'
    el.style.height = r.height + 'px'
    const g = el.getContext('2d')
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const cs = getComputedStyle(el)
    const cols = ['--c1', '--c2', '--c3'].map(c => cs.getPropertyValue(c).trim())
    const W = r.width, H = r.height
    const parts = []
    const MAX = Math.round(400 * dens)
    el.classList.add('live')
    if (!reduced) A.whoosh()
    const t0 = performance.now()

    /* новая страница скрыта и не принимает ввод, пока не наступит третья фаза */
    inEl.style.pointerEvents = 'none'
    inEl.style.transform = reduced ? 'none' : 'translate3d(104%,0,0) scale(.965)'
    inEl.style.opacity = '0'
    if (outEl) { outEl.style.transform = 'none'; outEl.style.opacity = '1' }

    const stop = onTick(now => {
      const t = (now - t0) * speed
      g.clearRect(0, 0, W, H)

      if (reduced) {
        const half = 130
        if (outEl) outEl.style.opacity = String(1 - sg(t, 0, half))
        inEl.style.opacity = String(sg(t, half, half * 2))
        if (t >= half * 2) settle(routeKey)
        return
      }

      /* фаза 1 — волна поверх текущей страницы, обе страницы неподвижны */
      const wt = sg(t, 0, PH.wave)
      if (wt > 0 && wt < 1) {
        const hx = W * 1.18 - wt * W * 1.42
        const fade = Math.sin(Math.PI * wt)
        g.save()
        g.globalCompositeOperation = 'lighter'
        const grd = g.createLinearGradient(hx - 60, 0, hx + 60, 0)
        grd.addColorStop(0, 'transparent')
        grd.addColorStop(0.5, cols[1])
        grd.addColorStop(1, 'transparent')
        g.globalAlpha = 0.15 * fade
        g.fillStyle = grd
        g.fillRect(hx - 60, 0, 120, H)
        g.globalAlpha = 1
        STR.forEach((st, si) => {
          g.beginPath()
          g.strokeStyle = cols[si]
          g.lineWidth = st.w
          g.shadowBlur = ui.glow ? 15 : 0
          g.shadowColor = cols[si]
          g.globalAlpha = 0.9 * fade
          const half = W * 0.31
          for (let x = hx - half; x <= hx + half; x += 6) {
            const u2 = (x - hx) / half
            const env = Math.exp(-u2 * u2 * 3.2)
            const y = H * 0.5 + Math.sin(x * st.k + wt * 13 + st.ph) * H * st.amp * env + Math.sin(x * 0.043 - wt * 9) * H * 0.035 * env
            if (x === hx - half) g.moveTo(x, y); else g.lineTo(x, y)
          }
          g.stroke()
        })
        g.shadowBlur = 0
        g.globalAlpha = fade
        g.fillStyle = cols[2]
        g.beginPath()
        g.arc(hx, H * 0.5, 5 + 3 * fade, 0, 6.283)
        g.fill()
        g.restore()
        const spawn = Math.round(3 * dens)
        for (let i = 0; i < spawn && parts.length < MAX; i++) {
          const x = hx + (Math.random() - 0.5) * W * 0.5
          const u2 = (x - hx) / (W * 0.31)
          const env = Math.exp(-u2 * u2 * 3.2)
          if (env < 0.12) continue
          parts.push({
            x, y: H * 0.5 + Math.sin(x * 0.017 + wt * 13) * H * 0.17 * env,
            vx: -60 - Math.random() * 150,
            vy: (Math.random() < 0.5 ? -1 : 1) * (70 + Math.random() * 210),
            life: 0, max: 0.55 + Math.random() * 0.65, r: 1.3 + Math.random() * 2.6,
            c: cols[(Math.random() * 3) | 0], kind: Math.random() < 0.22 ? 'ring' : 'dot'
          })
        }
      }

      /* фаза 2 — текущая страница уезжает влево, сзади вылетают частицы */
      const ot = eio(sg(t, PH.outA, PH.outB))
      if (outEl) {
        outEl.style.transform = `translate3d(${-108 * ot}%,0,0)`
        outEl.style.opacity = String(1 - ot * 0.92)
      }
      if (t > PH.outA && t < PH.outB - 30) {
        const spawn = Math.round(4 * dens)
        for (let i = 0; i < spawn && parts.length < MAX; i++) {
          parts.push({
            x: cl(W * (1 - 1.08 * ot), 0, W) + Math.random() * 12, y: Math.random() * H,
            vx: 90 + Math.random() * 340, vy: (Math.random() - 0.5) * 90,
            life: 0, max: 0.4 + Math.random() * 0.55, r: 1.6 + Math.random() * 4,
            rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 9,
            c: cols[(Math.random() * 3) | 0], kind: 'shard'
          })
        }
      }

      /* фаза 3 — новая страница выезжает справа */
      if (t >= PH.inA) {
        const it = eo(sg(t, PH.inA, PH.inB))
        inEl.style.transform = `translate3d(${104 * (1 - it)}%,0,0) scale(${0.965 + 0.035 * it})`
        inEl.style.opacity = String(it)
        if (it > 0.97) inEl.style.pointerEvents = ''
      }

      g.save()
      g.globalCompositeOperation = 'lighter'
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]
        p.life += 1 / 60
        if (p.life >= p.max) { parts.splice(i, 1); continue }
        p.x += p.vx / 60
        p.y += p.vy / 60
        p.vy *= 0.985
        p.vx *= 0.99
        const a = 1 - p.life / p.max
        g.globalAlpha = a * 0.95
        g.fillStyle = p.c
        g.strokeStyle = p.c
        g.shadowBlur = ui.glow ? 10 : 0
        g.shadowColor = p.c
        if (p.kind === 'ring') {
          g.lineWidth = 1.2
          g.beginPath()
          g.arc(p.x, p.y, p.r * (1 + p.life * 2.2), 0, 6.283)
          g.stroke()
        } else if (p.kind === 'shard') {
          p.rot += p.spin / 60
          g.save()
          g.translate(p.x, p.y)
          g.rotate(p.rot)
          g.fillRect(-p.r, -p.r * 0.34, p.r * 2, p.r * 0.68)
          g.restore()
        } else {
          g.beginPath()
          g.arc(p.x, p.y, p.r * a, 0, 6.283)
          g.fill()
        }
      }
      g.restore()
      if (t >= PH.end) settle(routeKey)
    })

    stopRaf.current = stop
    return () => { stop(); if (stopRaf.current === stop) stopRaf.current = null }
  }, [out])

  /* 3 — держим committed актуальным, пока перехода нет */
  useEffect(() => {
    if (!trans.current) committed.current = { key: routeKey, node: children }
  })
  useEffect(() => { latest.current = children })
  useEffect(() => () => { if (stopRaf.current) stopRaf.current() }, [])

  return (
    <div className="stagew" ref={wrap}>
      <div className="stage">
        {out && <div className="page" key={out.key} ref={outRef}>{out.node}</div>}
        <div className={cx('page', out && 'in')} key={routeKey} ref={out ? inRef : null}>{children}</div>
      </div>
      <canvas className="fx" ref={cv} aria-hidden="true" />
    </div>
  )
}