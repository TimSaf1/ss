import React, { useEffect, useRef, useState } from 'react'
import { useDB, me, cx, clamp, dname, trackById } from '../lib/core'
import * as A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { Panel, Btn, Icon, Knob, Fader, Slider, Toggle, Modal, Field, Empty, UserLink } from '../lib/ui'

const blank = { on: false, track: null, pitch: 0, hi: 0, mid: 0, lo: 0, filter: 18000, region: null, vol: .35 }

export default function DJ({ toast }) {
  const tracks = useDB(s => s.tracks)
  const [dj, setDj] = useState({
    bpm: 124, cross: .5,
    a: { ...blank, on: true, track: tracks[0] || null },
    b: { ...blank, track: tracks[1] || null },
    bed: { ...blank, on: false, track: tracks[6] || null, vol: .3 }
  })
  const [lib, setLib] = useState(null)
  const [running, setRunning] = useState(false)
  const [q, setQ] = useState('')
  const upd = (k, pt) => setDj(d => { const n = { ...d, [k]: { ...d[k], ...pt } }; A.updateDJLive(n); return n })
  const setRoot = pt => setDj(d => { const n = { ...d, ...pt }; A.updateDJLive(n); return n })

  useEffect(() => { if (A.isPlaying('dj')) setRunning(true) }, [])
  useEffect(() => onTick(() => setRunning(A.isPlaying('dj'))), [])

  const start = () => {
    if (A.isPlaying('dj')) { A.pause(); setRunning(false); return }
    if (!dj.a.track && !dj.b.track && !dj.bed.track) { toast('Загрузите трек хотя бы в одну деку', { tone: 'warn' }); return }
    A.playDJ(dj); setRunning(true)
  }
  const load = (deck, tr) => {
    upd(deck, { track: tr, region: null })
    toast(`Дека ${deck.toUpperCase()}: ${tr.name}`)
    setLib(null)
    if (A.isPlaying('dj')) setTimeout(() => A.playDJ({ ...dj, [deck]: { ...dj[deck], track: tr, region: null } }), 30)
  }
  const cue = tr => { A.playTrack(tr, { author: dname(tr.ownerId), count: false }); toast('Предпрослушивание: ' + tr.name) }

  const filtered = tracks.filter(t => (t.name + dname(t.ownerId) + t.genre).toLowerCase().includes(q.toLowerCase()))

  return <div className="page-in" data-env="dj">
    <header className="env-head">
      <div><span className="env-k">диджей-пульт</span><h1 className="env-t">Две деки и фоновая песня</h1></div>
      <div className="env-tools">
        <Btn kind={running ? 'pri' : ''} icon={running ? 'pause' : 'play'} onClick={start}>{running ? 'Пауза пульта' : 'Запустить пульт'}</Btn>
        <Btn size="sm" kind="gh" icon="reset" onClick={() => { setDj(d => ({ ...d, cross: .5, a: { ...d.a, hi: 0, mid: 0, lo: 0, filter: 18000, pitch: 0 }, b: { ...d.b, hi: 0, mid: 0, lo: 0, filter: 18000, pitch: 0 } })); setTimeout(() => A.updateDJLive(dj), 0); toast('Пульт обнулён') }}>Обнулить</Btn>
      </div>
    </header>

    <div className="mixer">
      <Deck id="a" d={dj.a} upd={pt => upd('a', pt)} running={running} onLib={() => setLib('a')} bpm={dj.bpm} />
      <div className="cross panel">
        <span className="cross-l">КРОССФЕЙДЕР</span>
        <div className="cross-track" role="slider" tabIndex={0} aria-label="Кроссфейдер" aria-valuenow={Math.round(dj.cross * 100)}
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); setRoot({ cross: clamp((e.clientX - r.left) / r.width, 0, 1) }) }}
          onPointerMove={e => { if (e.buttons === 1) { const r = e.currentTarget.getBoundingClientRect(); setRoot({ cross: clamp((e.clientX - r.left) / r.width, 0, 1) }) } }}
          onKeyDown={e => { if (e.key === 'ArrowLeft') setRoot({ cross: clamp(dj.cross - .05, 0, 1) }); if (e.key === 'ArrowRight') setRoot({ cross: clamp(dj.cross + .05, 0, 1) }) }}>
          <i className="cross-a" style={{ width: (1 - dj.cross) * 100 + '%' }} />
          <i className="cross-b" style={{ width: dj.cross * 100 + '%' }} />
          <i className="cross-cap" style={{ left: `calc(${dj.cross * 100}% - 13px)` }} />
        </div>
        <div className="cross-nums mono"><span>A {Math.round((1 - dj.cross) * 100)}</span><span>B {Math.round(dj.cross * 100)}</span></div>
        <div className="cross-quick">
          <Btn size="sm" kind="gh" onClick={() => setRoot({ cross: 0 })}>Всё A</Btn>
          <Btn size="sm" kind="gh" onClick={() => setRoot({ cross: .5 })}>Центр</Btn>
          <Btn size="sm" kind="gh" onClick={() => setRoot({ cross: 1 })}>Всё B</Btn>
        </div>
        <Slider label="Темп пульта" value={dj.bpm} min={70} max={190} unit=" BPM" w={140} onChange={v => setRoot({ bpm: v })} />
        <Bed bed={dj.bed} upd={pt => upd('bed', pt)} onLib={() => setLib('bed')} />
        <VU running={running} cross={dj.cross} />
      </div>
      <Deck id="b" d={dj.b} upd={pt => upd('b', pt)} running={running} onLib={() => setLib('b')} bpm={dj.bpm} />
    </div>

    <Modal open={!!lib} onClose={() => setLib(null)} title={`Библиотека → ${lib === 'bed' ? 'фоновая песня' : 'дека ' + lib?.toUpperCase()}`} wide>
      <label className="search wide"><Icon n="search" s={16} /><input className="inp" placeholder="Трек, автор или жанр" value={q} onChange={e => setQ(e.target.value)} /></label>
      <div className="liblist">
        {filtered.map(t => <div key={t.id} className="librow">
          <div className="libi"><b>{t.name}</b><UserLink id={t.ownerId} size={22} bold={false} showAvatar={false} /></div>
          <span className="tag">{t.genre}</span><span className="mono sub">{t.bpm} BPM</span>
          <Btn size="sm" kind="gh" icon="play" title="Cue" onClick={() => cue(t)} />
          <Btn size="sm" kind="pri" icon="down" onClick={() => load(lib, t)}>Загрузить</Btn>
        </div>)}
        {!filtered.length && <Empty text="Ничего не найдено." />}
      </div>
    </Modal>
  </div>
}

function Deck({ id, d, upd, running, onLib, bpm }) {
  const jog = useRef(null), wave = useRef(null), ang = useRef(0), drag = useRef(null)
  useEffect(() => {
    const el = wave.current; if (!el) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    const fit = () => { const W = el.clientWidth, H = 60; el.width = W * dpr; el.height = H * dpr; el.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0) }
    fit(); const ro = new ResizeObserver(fit); ro.observe(el)
    const stop = onTick((t, dt) => {
      const g = el.getContext('2d'), W = el.clientWidth, H = 60, css = getComputedStyle(el)
      const c1 = css.getPropertyValue(id === 'a' ? '--c1' : '--c2').trim(), c2 = css.getPropertyValue('--line').trim()
      g.clearRect(0, 0, W, H)
      if (!d.track) { g.fillStyle = c2; g.globalAlpha = .4; g.fillRect(0, H / 2 - 1, W, 2); g.globalAlpha = 1; return }
      const n = Math.floor(W / 3), total = d.track.bars * 16
      const head = running && d.on ? (A.position() * 4 % total) / total : -1
      for (let i = 0; i < n; i++) {
        const idx = Math.floor(i / n * total)
        const amp = .3 + Math.abs(Math.sin(idx * .7 + d.track.seed)) * .7
        const inReg = !d.region || (idx / 4 >= d.region.start && idx / 4 <= d.region.end)
        const h = amp * H * .44
        g.fillStyle = head >= 0 && i / n <= head ? c1 : c2
        g.globalAlpha = inReg ? (head >= 0 && i / n <= head ? .95 : .6) : .2
        g.fillRect(i * 3, H / 2 - h, 2, h * 2)
      }
      g.globalAlpha = 1
      if (d.region) {
        g.strokeStyle = css.getPropertyValue('--c6').trim(); g.lineWidth = 2
        const x1 = d.region.start / (d.track.bars * 4) * W, x2 = d.region.end / (d.track.bars * 4) * W
        g.strokeRect(x1, 1, x2 - x1, H - 2)
      }
      if (head >= 0) { g.fillStyle = c1; g.fillRect(head * W, 0, 2, H) }
      if (running && d.on) { ang.current += dt * (150 + d.pitch * 12) * (1 + A.T.scratch); if (jog.current) jog.current.style.transform = `rotate(${ang.current}deg)` }
    })
    return () => { stop(); ro.disconnect() }
  }, [d, running, id])

  const jogDown = e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY } }
  const jogMove = e => {
    if (!drag.current) return
    const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y
    const amount = clamp((dx - dy) / 90, -1, 1)
    drag.current = { x: e.clientX, y: e.clientY }
    A.T.scratch = amount * 1.4
    ang.current += amount * 40
    if (jog.current) jog.current.style.transform = `rotate(${ang.current}deg)`
    A.scratchSound(amount)
    A.setRate(clamp(1 + amount * .6, .3, 1.8))
  }
  const jogUp = () => { drag.current = null; A.T.scratch = 0; A.setRate(1) }

  const setReg = () => {
    if (!d.track) return
    const total = d.track.bars * 4
    const start = d.region ? 0 : Math.floor(total / 4)
    const end = d.region ? null : Math.floor(total / 4) + 4
    upd({ region: d.region ? null : { start, end } })
    if (!d.region && A.isPlaying('dj')) A.setRegion({ start, end })
  }

  return <div className={cx('deck panel', d.on && running && 'live')} style={{ '--kc': `var(${id === 'a' ? '--c1' : '--c2'})` }}>
    <header className="deck-h">
      <span className="deck-id">DECK {id.toUpperCase()}</span>
      <div className="deck-t">{d.track ? <><b>{d.track.name}</b><UserLink id={d.track.ownerId} size={20} bold={false} showAvatar={false} /></> : <span className="sub">Дека пуста</span>}</div>
      <Btn size="sm" kind="gh" icon="disc" onClick={onLib}>Библиотека</Btn>
    </header>
    <div className="deck-top">
      <div className="jog" ref={jog} onPointerDown={jogDown} onPointerMove={jogMove} onPointerUp={jogUp} onPointerCancel={jogUp}
        role="slider" tabIndex={0} aria-label="Джог-диск скретч" aria-valuenow={0}
        onKeyDown={e => { if (e.key === 'ArrowLeft') { A.scratchSound(-.5); ang.current -= 20 } if (e.key === 'ArrowRight') { A.scratchSound(.5); ang.current += 20 } }}>
        <div className="jog-label">{id.toUpperCase()}</div><i className="jog-mark" />
      </div>
      <div className="deck-eq">
        <Knob label="HI" value={d.hi} min={-12} max={12} unit="дБ" onChange={v => upd({ hi: v })} />
        <Knob label="MID" value={d.mid} min={-12} max={12} unit="дБ" onChange={v => upd({ mid: v })} />
        <Knob label="LOW" value={d.lo} min={-12} max={12} unit="дБ" onChange={v => upd({ lo: v })} />
        <Knob label="FILTER" value={d.filter} min={300} max={18000} unit="Гц" size={50} onChange={v => upd({ filter: v })} />
      </div>
      <Fader value={d.pitch} min={-8} max={8} onChange={v => upd({ pitch: Math.round(v * 10) / 10 })} height={132} label="PITCH" />
    </div>
    <canvas ref={wave} className="deck-wave" />
    <div className="deck-b">
      <Btn kind={d.on ? 'pri' : ''} icon={d.on ? 'pause' : 'play'} onClick={() => { upd({ on: !d.on }); if (!A.isPlaying('dj')) A.playDJ({ bpm, cross: .5, a: id === 'a' ? { ...d, on: true } : { ...blank }, b: id === 'b' ? { ...d, on: true } : { ...blank }, bed: { ...blank } }) }}>{d.on ? 'В игре' : 'Включить'}</Btn>
      <Btn size="sm" kind="gh" onClick={() => upd({ pitch: 0 })}>CUE</Btn>
      <Btn size="sm" kind={d.region ? 'on' : 'gh'} icon="region" onClick={setReg}>{d.region ? `Регион ${d.region.start}–${d.region.end}` : 'Регион'}</Btn>
      <span className="mono deck-bpm">{d.track ? Math.round(bpm * Math.pow(2, d.pitch / 12)) : '—'} BPM</span>
    </div>
  </div>
}
function Bed({ bed, upd, onLib }) {
  return <div className="bed">
    <span className="cross-l">ФОНОВАЯ ПЕСНЯ</span>
    <div className="bed-row">
      <Btn size="sm" kind={bed.on ? 'pri' : 'gh'} icon={bed.on ? 'pause' : 'play'} onClick={() => upd({ on: !bed.on })} />
      <span className="bed-t">{bed.track ? bed.track.name : 'не выбрана'}</span>
      <Btn size="sm" kind="gh" icon="disc" title="Выбрать" onClick={onLib} />
    </div>
    <Slider label="Уровень" value={bed.vol} min={0} max={1} step={.01} w={140} onChange={v => upd({ vol: v })} />
  </div>
}
function VU({ running, cross }) {
  const [lvl, setLvl] = useState(0)
  useEffect(() => onTick(() => {
    const an = A.analyser(); if (!an || !running) { setLvl(0); return }
    const b = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(b)
    let s = 0; for (let i = 0; i < 64; i++) s += b[i]
    setLvl(s / 64 / 255)
  }), [running])
  return <div className="vu">{Array.from({ length: 14 }, (_, i) => <i key={i} className={cx(lvl * 14 > i && 'on', i > 10 && 'hot')} />)}</div>
}