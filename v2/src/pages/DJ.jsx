import React, { useEffect, useRef, useState } from 'react'
import { useDB, TR, dn, cx, cl } from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Knob, Fader, Slider, Search, Empty, ULink, toast, modal } from '../lib/ui'

const blank = { on: false, tr: null, pitch: 0, hi: 0, mid: 0, lo: 0, filter: 18000, region: null, vol: 0.35 }

export default function DJ() {
  const S = useDB()
  const [dj, setDj] = useState(() => ({
    bpm: 124,
    cross: 0.5,
    a: { ...blank, on: true, tr: S.tracks[0] || null },
    b: { ...blank, on: true, tr: S.tracks[1] || null },
    bed: { ...blank, on: false, tr: S.tracks[6] || null, vol: 0.3 }
  }))
  const [running, setRunning] = useState(false)
  const crossRef = useRef(null)

  useEffect(() => onTick(() => {
    setRunning(A.kind() === 'dj' && A.playing())
  }), [])

  useEffect(() => () => { A.scratchEnd() }, [])

  const setD = (k, pt) => setDj(d => {
    const next = { ...d, [k]: { ...d[k], ...pt } }
    A.updateDJ(next)
    return next
  })
  const setR = pt => setDj(d => {
    const next = { ...d, ...pt }
    A.updateDJ(next)
    return next
  })

  const start = () => {
    if (A.kind() === 'dj' && A.playing()) { A.pause(); setRunning(false); return }
    if (!dj.a.tr && !dj.b.tr && !dj.bed.tr) {
      toast('Загрузите трек хотя бы в одну деку', { tone: 'warn' })
      return
    }
    A.updateDJ(dj)
    A.playDJ(dj)
    setRunning(true)
  }

  const openLib = deck => modal(
    'Библиотека → ' + (deck === 'bed' ? 'фоновая песня' : 'дека ' + deck.toUpperCase()),
    close => (
      <Library onPick={t => {
        const next = { ...dj, [deck]: { ...dj[deck], tr: t, region: null } }
        setDj(next)
        A.updateDJ(next)
        toast((deck === 'bed' ? 'Фон' : 'Дека ' + deck.toUpperCase()) + ': ' + t.name)
        close()
        if (A.kind() === 'dj' && A.playing()) A.playDJ(next)
      }} />
    ),
    true
  )

  const setCross = e => {
    const r = crossRef.current.getBoundingClientRect()
    setR({ cross: cl((e.clientX - r.left) / r.width, 0, 1) })
  }

  const reset = () => {
    const next = {
      ...dj, cross: 0.5,
      a: { ...dj.a, hi: 0, mid: 0, lo: 0, filter: 18000, pitch: 0 },
      b: { ...dj.b, hi: 0, mid: 0, lo: 0, filter: 18000, pitch: 0 }
    }
    setDj(next)
    A.updateDJ(next)
    toast('Пульт обнулён')
  }

  return (
    <div className="pin">
      <header className="eh">
        <div><span className="ek">диджей-пульт</span><h1 className="et">Две деки и фоновая песня</h1></div>
        <div className="etools">
          <Btn kind={running ? 'pri' : ''} icon={running ? 'pause' : 'play'} onClick={start}>
            {running ? 'Пауза пульта' : 'Запустить пульт'}
          </Btn>
          <Btn icon="stop" kind="gh" size="sm" title="Стоп" onClick={() => { A.stop(); setRunning(false) }} />
          <Btn icon="reset" kind="gh" size="sm" onClick={reset}>Обнулить</Btn>
        </div>
      </header>

      <div className="mixer">
        <Deck id="a" d={dj.a} setD={pt => setD('a', pt)} running={running} bpm={dj.bpm}
          onLib={() => openLib('a')} onEnsurePlay={() => { if (!(A.kind() === 'dj' && A.playing())) { A.updateDJ(dj); A.playDJ(dj); setRunning(true) } }} />

        <div className="panel cross">
          <span className="crossl">КРОССФЕЙДЕР</span>
          <div className="crosst" ref={crossRef} role="slider" tabIndex={0} aria-label="Кроссфейдер"
            aria-valuenow={Math.round(dj.cross * 100)} aria-valuemin={0} aria-valuemax={100}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setCross(e) }}
            onPointerMove={e => { if (e.buttons === 1) setCross(e) }}
            onKeyDown={e => {
              if (e.key === 'ArrowLeft') { e.preventDefault(); setR({ cross: cl(dj.cross - 0.05, 0, 1) }) }
              if (e.key === 'ArrowRight') { e.preventDefault(); setR({ cross: cl(dj.cross + 0.05, 0, 1) }) }
            }}>
            <i className="a" style={{ width: (1 - dj.cross) * 100 + '%' }} />
            <i className="b" style={{ width: dj.cross * 100 + '%' }} />
            <i className="cp" style={{ left: `calc(${dj.cross * 100}% - 13px)` }} />
          </div>
          <div className="crossn"><span>A {Math.round((1 - dj.cross) * 100)}</span><span>B {Math.round(dj.cross * 100)}</span></div>
          <div className="chips">
            <Btn kind="gh" size="sm" onClick={() => setR({ cross: 0 })}>Всё A</Btn>
            <Btn kind="gh" size="sm" onClick={() => setR({ cross: 0.5 })}>Центр</Btn>
            <Btn kind="gh" size="sm" onClick={() => setR({ cross: 1 })}>Всё B</Btn>
          </div>
          <Slider label="Темп пульта" value={dj.bpm} min={70} max={190} unit=" BPM" w={150} onChange={v => setR({ bpm: v })} />

          <div className="bed">
            <span className="crossl">ФОНОВАЯ ПЕСНЯ</span>
            <div className="bedr">
              <Btn icon={dj.bed.on ? 'pause' : 'play'} kind={dj.bed.on ? 'pri' : 'gh'} size="sm"
                title={dj.bed.on ? 'Выключить фон' : 'Включить фон'} onClick={() => setD('bed', { on: !dj.bed.on })} />
              <span className="bedt">{dj.bed.tr ? dj.bed.tr.name : 'не выбрана'}</span>
              <Btn icon="disc" kind="gh" size="sm" title="Выбрать" onClick={() => openLib('bed')} />
            </div>
            <Slider label="Уровень" value={dj.bed.vol} min={0} max={1} step={0.01} w={150} onChange={v => setD('bed', { vol: v })} />
          </div>
          <VU />
        </div>

        <Deck id="b" d={dj.b} setD={pt => setD('b', pt)} running={running} bpm={dj.bpm}
          onLib={() => openLib('b')} onEnsurePlay={() => { if (!(A.kind() === 'dj' && A.playing())) { A.updateDJ(dj); A.playDJ(dj); setRunning(true) } }} />
      </div>

      <p className="hint">
        Обе деки играют одновременно и сводятся кроссфейдером. Тяните джог-диск — питч уходит до ±85 % и добавляется виниловый шум.
        Протяните по волне деки, чтобы задать регион сэмплирования: он подсветится и зациклится.
      </p>
    </div>
  )
}

function Deck({ id, d, setD, running, bpm, onLib, onEnsurePlay }) {
  const wave = useRef(null)
  const jog = useRef(null)
  const ang = useRef(0)
  const drag = useRef(null)
  const reg = useRef(null)
  const col = id === 'a' ? '--c1' : '--c2'
  const live = d.on && running

  useEffect(() => onTick((t, dt) => {
    const el = wave.current
    if (!el) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const r = el.getBoundingClientRect()
    if (el.width !== Math.round(r.width * dpr)) {
      el.width = Math.round(r.width * dpr)
      el.height = Math.round(r.height * dpr)
    }
    const g = el.getContext('2d')
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const W = r.width, H = r.height
    const cs = getComputedStyle(el)
    g.clearRect(0, 0, W, H)

    if (!d.tr) {
      g.fillStyle = cs.getPropertyValue('--ln').trim()
      g.globalAlpha = 0.4
      g.fillRect(0, H / 2 - 1, W, 2)
      g.globalAlpha = 1
      return
    }

    const n = Math.floor(W / 3)
    const tot = d.tr.bars * 16
    const head = live ? (A.pos() / (60 / bpm) * 4 % tot) / tot : -1

    for (let i = 0; i < n; i++) {
      const idx = Math.floor(i / n * tot)
      const amp = 0.3 + Math.abs(Math.sin(idx * 0.7 + d.tr.seed)) * 0.7
      const inReg = !d.region || (idx / 4 >= d.region.start && idx / 4 <= d.region.end)
      const hh = amp * H * 0.44
      g.fillStyle = head >= 0 && i / n <= head ? cs.getPropertyValue(col).trim() : cs.getPropertyValue('--ln').trim()
      g.globalAlpha = inReg ? (head >= 0 && i / n <= head ? 0.95 : 0.6) : 0.2
      g.fillRect(i * 3, H / 2 - hh, 2, hh * 2)
    }
    g.globalAlpha = 1

    if (d.region) {
      const x1 = d.region.start / (d.tr.bars * 4) * W
      const x2 = d.region.end / (d.tr.bars * 4) * W
      g.fillStyle = cs.getPropertyValue('--c6').trim()
      g.globalAlpha = 0.12
      g.fillRect(x1, 1, x2 - x1, H - 2)
      g.globalAlpha = 1
      g.strokeStyle = cs.getPropertyValue('--c6').trim()
      g.lineWidth = 2
      g.strokeRect(x1, 1, x2 - x1, H - 2)
    }
    if (reg.current) {
      const a = Math.min(reg.current.a, reg.current.b)
      const b = Math.max(reg.current.a, reg.current.b)
      g.fillStyle = cs.getPropertyValue('--c6').trim()
      g.globalAlpha = 0.24
      g.fillRect(a / (d.tr.bars * 4) * W, 0, (b - a) / (d.tr.bars * 4) * W, H)
      g.globalAlpha = 1
    }
    if (head >= 0) {
      g.fillStyle = cs.getPropertyValue(col).trim()
      g.fillRect(head * W, 0, 2, H)
    }
    if (live) {
      ang.current += dt * (150 + d.pitch * 12) * (1 + A.scratchAmt())
      if (jog.current) jog.current.style.transform = `rotate(${ang.current}deg)`
    }
  }), [d, live, bpm, id, col])

  const jogMove = e => {
    if (!drag.current) return
    const dx = e.clientX - drag.current.x
    const dy = e.clientY - drag.current.y
    drag.current = { x: e.clientX, y: e.clientY }
    const amt = cl((dx - dy) / 60, -1.6, 1.6)
    ang.current += amt * 70
    if (jog.current) jog.current.style.transform = `rotate(${ang.current}deg)`
    A.scratch(amt)
  }
  const jogUp = () => { drag.current = null; A.scratchEnd() }

  const waveDown = e => {
    if (!d.tr) return
    wave.current.setPointerCapture(e.pointerId)
    const r = wave.current.getBoundingClientRect()
    const v = (e.clientX - r.left) / r.width * d.tr.bars * 4
    reg.current = { a: v, b: v }
  }
  const waveMove = e => {
    if (!reg.current || !d.tr) return
    const r = wave.current.getBoundingClientRect()
    reg.current.b = cl((e.clientX - r.left) / r.width * d.tr.bars * 4, 0, d.tr.bars * 4)
  }
  const waveUp = () => {
    if (!reg.current) return
    const a = Math.min(reg.current.a, reg.current.b)
    const b = Math.max(reg.current.a, reg.current.b)
    reg.current = null
    if (b - a >= 0.5) {
      const region = { start: Math.round(a * 4) / 4, end: Math.round(b * 4) / 4 }
      setD({ region })
      A.setRegion(region)
      toast('Регион деки ' + id.toUpperCase() + ': ' + region.start + '–' + region.end)
    }
  }

  return (
    <div className={cx('panel deck', live && 'live')} style={{ '--kc': `var(${col})` }}>
      <header className="deckh">
        <span className="deckid">DECK {id.toUpperCase()}</span>
        <div className="deckt">
          {d.tr ? <><b>{d.tr.name}</b><ULink id={d.tr.ownerId} size={20} /></> : <span className="sub">Дека пуста</span>}
        </div>
        <Btn icon="disc" kind="gh" size="sm" onClick={onLib}>Библиотека</Btn>
      </header>

      <div className="decktop">
        <div className="jog" ref={jog} role="slider" tabIndex={0} aria-label="Джог-диск скретч" aria-valuenow={0}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY } }}
          onPointerMove={jogMove} onPointerUp={jogUp} onPointerCancel={jogUp}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft') { e.preventDefault(); A.scratch(-0.9); ang.current -= 40; setTimeout(() => A.scratchEnd(), 170) }
            if (e.key === 'ArrowRight') { e.preventDefault(); A.scratch(0.9); ang.current += 40; setTimeout(() => A.scratchEnd(), 170) }
          }}>
          <div className="jogl">{id.toUpperCase()}</div>
          <i className="jogm" />
        </div>
        <div className="deckeq">
          <Knob label="HI" value={d.hi} min={-12} max={12} unit="дБ" onChange={v => setD({ hi: v })} />
          <Knob label="MID" value={d.mid} min={-12} max={12} unit="дБ" onChange={v => setD({ mid: v })} />
          <Knob label="LOW" value={d.lo} min={-12} max={12} unit="дБ" onChange={v => setD({ lo: v })} />
          <Knob label="FILTER" value={d.filter} min={300} max={18000} unit="Гц" size={50} onChange={v => setD({ filter: v })} />
        </div>
        <Fader value={d.pitch} min={-8} max={8} onChange={v => setD({ pitch: Math.round(v * 10) / 10 })} height={132} label="PITCH" />
      </div>

      <canvas ref={wave} className="dw" onPointerDown={waveDown} onPointerMove={waveMove} onPointerUp={waveUp} onPointerCancel={waveUp} />

      <div className="deckb">
        <Btn kind={d.on ? 'pri' : ''} icon={d.on ? 'pause' : 'play'} onClick={() => { setD({ on: !d.on }); onEnsurePlay() }}>
          {d.on ? 'В игре' : 'Включить'}
        </Btn>
        <Btn kind="gh" size="sm" onClick={() => setD({ pitch: 0 })}>CUE</Btn>
        <Btn icon="region" kind={d.region ? 'on' : 'gh'} size="sm" onClick={() => {
          if (d.region) { setD({ region: null }); A.setRegion(null) }
          else toast('Протяните по волне деки, чтобы задать регион')
        }}>{d.region ? 'Регион ' + d.region.start + '–' + d.region.end : 'Регион'}</Btn>
        <span className="mono sub" style={{ marginLeft: 'auto' }}>
          {d.tr ? Math.round(bpm * Math.pow(2, d.pitch / 12)) + ' BPM' : '—'}
        </span>
      </div>
    </div>
  )
}

function VU() {
  const ref = useRef(null)
  useEffect(() => {
    const b = new Uint8Array(1024)
    return onTick(() => {
      const el = ref.current
      if (!el) return
      const an = A.analyser()
      if (!an || !A.playing()) {
        for (const x of el.children) x.classList.remove('on')
        return
      }
      an.getByteFrequencyData(b)
      let s = 0
      for (let i = 0; i < 64; i++) s += b[i]
      const lvl = s / 64 / 255
      Array.from(el.children).forEach((x, i) => x.classList.toggle('on', lvl * 16 > i))
    })
  }, [])
  return <div className="vu" ref={ref}>{Array.from({ length: 14 }, (_, i) => <i key={i} className={i > 10 ? 'hot' : ''} />)}</div>
}

function Library({ onPick }) {
  const S = useDB()
  const [q, setQ] = useState('')
  const list = S.tracks.filter(t => (t.name + dn(t.ownerId) + t.genre).toLowerCase().includes(q.toLowerCase()))
  return (
    <div>
      <Search ph="Трек, автор или жанр" value={q} onInput={setQ} />
      <div className="liblist" style={{ marginTop: 12 }}>
        {list.map(t => (
          <div className="librow" key={t.id}>
            <div className="libi"><b>{t.name}</b><ULink id={t.ownerId} size={20} /></div>
            <span className="tag">{t.genre}</span>
            <span className="mono sub">{t.bpm} BPM</span>
            <Btn icon="play" kind="gh" size="sm" title="Cue" onClick={() => { A.playTrack(t, { count: false }); toast('Предпрослушивание: ' + t.name) }} />
            <Btn icon="down" kind="pri" size="sm" onClick={() => onPick(t)}>Загрузить</Btn>
          </div>
        ))}
        {!list.length && <Empty text="Ничего не найдено." />}
      </div>
    </div>
  )
}
