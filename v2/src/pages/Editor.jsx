import React, { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useDB, set, me, TR, pattern, rng, uid, cl, cx, OBJ } from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { makeRunner, runnerHold, advanceRunner, finishOf, RUN } from '../lib/run'
import { drawRun, DIFF } from './Games'
import { I, Btn, Field, Inp, Sel, toast } from '../lib/ui'

export default function Editor() {
  const S = useDB(), u = me(), nav = useNavigate(), [params] = useSearchParams()
  const existing = S.levels.find(l => l.id === params.get('id') && l.ownerId === u.id)
  const [name, setName] = useState(existing?.name || '')
  const [trackId, setTrackId] = useState(existing?.trackId || S.tracks[0]?.id || '')
  const [diff, setDiff] = useState(existing?.difficulty || 'norm')
  const [type, setType] = useState('block')
  const [objects, setObjects] = useState(existing ? JSON.parse(JSON.stringify(existing.objects)) : [])
  const [selId, setSelId] = useState(null)
  const [testing, setTesting] = useState(false)
  const [cam, setCam] = useState(0)
  const cv = useRef(null), drag = useRef(null), P = useRef(null)
  const st = useRef({})
  st.current = { objects, selId, testing, cam, trackId, type }
  const tr = TR(trackId)
  const finish = finishOf(objects)

  useEffect(() => {
    const down = e => {
      const s = st.current
      const tag = (e.target.tagName || '').toLowerCase()
      if (s.testing) {
        if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); if (P.current) runnerHold(P.current, true) }
        if (e.key === 'Escape') { setTesting(false); P.current = null; A.stop() }
        return
      }
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return
      if (!s.selId) return
      const step = e.shiftKey ? 10 : 1
      const move = (dx, dy) => { e.preventDefault(); setObjects(o => o.map(x => x.id === s.selId ? { ...x, x: Math.max(0, x.x + dx), y: Math.max(0, x.y + dy) } : x)) }
      if (e.key === 'ArrowLeft') move(-step, 0)
      if (e.key === 'ArrowRight') move(step, 0)
      if (e.key === 'ArrowUp') move(0, step)
      if (e.key === 'ArrowDown') move(0, -step)
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); setObjects(o => o.filter(x => x.id !== s.selId)); setSelId(null) }
    }
    const up = e => { if (e.code === 'Space' || e.key === 'ArrowUp') { if (P.current) runnerHold(P.current, false) } }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [])

  useEffect(() => () => A.stop(), [])

  useEffect(() => {
    return onTick((t, dt) => {
      const el = cv.current; if (!el) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const r = el.getBoundingClientRect()
      if (el.width !== Math.round(r.width * dpr)) { el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr) }
      const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
      const W = r.width, H = r.height, cs = getComputedStyle(el), s = st.current
      const track = TR(s.trackId)

      if (s.testing && P.current) {
        const p = P.current
        const ev = advanceRunner(p, dt)
        if (ev.jumped) A.blip(520, 0.06, 'square', 0.07)
        if (ev.spring) A.blip(780, 0.1, 'triangle', 0.09)
        if (ev.died) { A.stop(); A.blip(120, 0.3, 'sawtooth', 0.1); setTesting(false); P.current = null; toast('Плейтест: столкновение на ' + Math.round(p.x) + 'px', { tone: 'warn' }); return }
        if (ev.won) { A.stop(); setTesting(false); P.current = null; toast('Плейтест: уровень проходим до финиша'); return }
        setCam(Math.max(0, p.x - 130))
        drawRun(g, W, H, cs, p, Math.max(0, p.x - 130), t, 0)
        return
      }

      const camX = s.cam, ground = H - 54
      const grd = g.createLinearGradient(0, 0, 0, H)
      grd.addColorStop(0, cs.getPropertyValue('--bg2').trim())
      grd.addColorStop(1, cs.getPropertyValue('--ch2').trim())
      g.fillStyle = grd; g.fillRect(0, 0, W, H)
      g.strokeStyle = cs.getPropertyValue('--ln').trim(); g.globalAlpha = 0.3
      for (let b = Math.floor(camX / 190); b < camX / 190 + W / 190 + 2; b++) {
        const x = b * 190 - camX
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ground); g.stroke()
      }
      g.globalAlpha = 1
      g.fillStyle = cs.getPropertyValue('--c5').trim(); g.globalAlpha = 0.16
      g.fillRect(0, ground, W, H - ground); g.globalAlpha = 1
      g.strokeStyle = cs.getPropertyValue('--c5').trim(); g.lineWidth = 2
      g.beginPath(); g.moveTo(0, ground); g.lineTo(W, ground); g.stroke()

      if (track) {
        const p = pattern(track)
        g.globalAlpha = 0.35
        for (let i = 0; i < track.bars * 16; i++) {
          if (!p.kick[i] && !p.snare[i]) continue
          const x = i / 4 * 190 - camX
          if (x < -4 || x > W) continue
          g.fillStyle = cs.getPropertyValue(p.kick[i] ? '--c1' : '--c2').trim()
          g.fillRect(x, ground + 4, 2, 12)
        }
        g.globalAlpha = 1
      }
      const fx = finishOf(s.objects) - camX
      if (fx > -20 && fx < W + 40) {
        g.strokeStyle = cs.getPropertyValue('--c3').trim(); g.lineWidth = 3; g.setLineDash([8, 6])
        g.beginPath(); g.moveTo(fx, 0); g.lineTo(fx, ground); g.stroke(); g.setLineDash([])
        g.fillStyle = cs.getPropertyValue('--c3').trim(); g.font = '700 11px JetBrains Mono, monospace'
        g.fillText('ФИНИШ', fx + 6, 20)
      }
      for (const o of s.objects) {
        const x = o.x - camX
        if (x < -90 || x > W + 90) continue
        const oy = ground - o.y
        const col = cs.getPropertyValue(o.type === 'spike' || o.type === 'saw' ? '--c1' : o.type === 'platform' ? '--c3' : o.type === 'spring' ? '--c2' : o.type === 'portal' ? '--c5' : '--c4').trim()
        g.fillStyle = col
        if (o.type === 'saw') {
          g.save(); g.translate(x + o.w / 2, oy - o.h / 2); g.rotate(t / 400)
          g.beginPath()
          for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; g.lineTo(Math.cos(a) * (i % 2 ? o.w * 0.24 : o.w * 0.5), Math.sin(a) * (i % 2 ? o.w * 0.24 : o.w * 0.5)) }
          g.closePath(); g.fill(); g.restore()
        } else if (o.type === 'spike') {
          g.beginPath(); g.moveTo(x, oy); g.lineTo(x + o.w / 2, oy - o.h); g.lineTo(x + o.w, oy); g.closePath(); g.fill()
        } else {
          g.beginPath(); g.roundRect(x, oy - o.h, o.w, o.h, 4); g.fill()
        }
        if (o.id === s.selId) {
          g.strokeStyle = cs.getPropertyValue('--tx').trim(); g.lineWidth = 2; g.setLineDash([4, 3])
          g.strokeRect(x - 3, oy - o.h - 3, o.w + 6, o.h + 6); g.setLineDash([])
        }
      }
      g.fillStyle = cs.getPropertyValue('--c3').trim(); g.globalAlpha = 0.35
      g.beginPath(); g.roundRect(130, ground - RUN.PH, RUN.PW, RUN.PH, 6); g.fill()
      g.globalAlpha = 1
    })
  }, [])

  const down = e => {
    if (testing) { if (P.current) runnerHold(P.current, true); return }
    const r = cv.current.getBoundingClientRect()
    const x = e.clientX - r.left + cam, y = r.height - 54 - (e.clientY - r.top)
    const h = [...objects].reverse().find(o => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h)
    if (h) { setSelId(h.id); drag.current = { id: h.id, dx: x - h.x, dy: y - h.y }; cv.current.setPointerCapture(e.pointerId); return }
    const spec = OBJ.find(o => o[0] === type)
    const o = { id: uid('o'), type, x: Math.max(0, x - spec[3] / 2), y: Math.max(0, y - spec[4] / 2), w: spec[3], h: spec[4] }
    setObjects([...objects, o]); setSelId(o.id); A.blip(700, 0.04, 'square', 0.06)
  }
  const move = e => {
    if (testing || !drag.current) return
    const r = cv.current.getBoundingClientRect()
    const x = e.clientX - r.left + cam, y = r.height - 54 - (e.clientY - r.top)
    setObjects(o => o.map(z => z.id === drag.current.id ? { ...z, x: Math.max(0, x - drag.current.dx), y: Math.max(0, y - drag.current.dy) } : z))
  }
  const playtest = () => {
    if (testing) { setTesting(false); P.current = null; A.stop(); return }
    if (!objects.length) { toast('Разместите хотя бы один объект', { tone: 'warn' }); return }
    P.current = makeRunner(objects, tr?.bpm || 120)
    setTesting(true); setCam(0)
    if (tr) A.playTrack(tr, { loop: true })
  }
  const sync = () => {
    if (!tr) return
    const p = pattern(tr), r = rng(tr.seed + 5), d = DIFF[diff].d, out = []
    for (let i = 4; i < tr.bars * 16; i += 2) {
      const b = i / 4
      if (p.kick[i] && r() < d) out.push({ id: uid('o'), type: r() < 0.22 ? 'saw' : 'block', x: b * 190, y: r() < 0.3 ? 70 : 0, w: 46, h: 46 })
      else if (p.snare[i] && r() < d * 0.5) out.push({ id: uid('o'), type: 'spike', x: b * 190, y: 0, w: 40, h: 32 })
      else if (p.hat[i] && r() < d * 0.2) out.push({ id: uid('o'), type: 'platform', x: b * 190, y: 110, w: 130, h: 16 })
    }
    setObjects(out); setSelId(null); toast('Объекты расставлены по долям трека')
  }
  const save = () => {
    if (!name.trim()) { toast('Название обязательно', { tone: 'warn' }); return }
    if (!objects.length) { toast('Разместите хотя бы один объект', { tone: 'warn' }); return }
    const lv = {
      id: existing?.id || uid('lv'), ownerId: u.id, name: name.trim(), trackId, difficulty: diff, objects,
      plays: existing?.plays || 0, likes: existing?.likes || [], best: existing?.best || {}, createdAt: existing?.createdAt || Date.now()
    }
    set(s => ({ ...s, levels: [lv, ...s.levels.filter(l => l.id !== lv.id)] }))
    toast('Уровень опубликован'); nav('/games')
  }

  return (
    <div className="pin">
      <header className="eh">
        <div><span className="ek">редактор уровня</span><h1 className="et">{existing ? 'Правка уровня' : 'Новый уровень'}</h1></div>
        <div className="etools"><Btn icon="close" kind="gh" size="sm" onClick={() => nav('/games')}>К уровням сообщества</Btn></div>
      </header>
      <div className="dawbar">
        <Field label="Название"><Inp value={name} placeholder="Прыжки по плёнке" onChange={e => setName(e.target.value)} style={{ width: 190 }} /></Field>
        <Field label="Трек"><Sel value={trackId} onChange={setTrackId} opts={S.tracks.map(t => [t.id, t.name + ' · ' + t.bpm + ' BPM'])} /></Field>
        <Field label="Сложность"><Sel value={diff} onChange={setDiff} opts={Object.entries(DIFF).map(([k, v]) => [k, v.n])} /></Field>
        <Btn icon={testing ? 'stop' : 'play'} kind={testing ? 'pri' : 'gh'} size="sm" onClick={playtest}>{testing ? 'Стоп-плейтест' : 'Плейтест'}</Btn>
        <Btn icon="bolt" kind="gh" size="sm" onClick={sync}>Синхронизировать с битом</Btn>
        <Btn icon="trash" kind="gh" size="sm" onClick={() => { setObjects([]); setSelId(null); toast('Холст очищен') }}>Очистить</Btn>
        <div className="grow" /><span className="mono sub">{objects.length} объектов · финиш {Math.round(finish)}px</span>
        <Btn kind="pri" icon="save" size="sm" onClick={save}>Опубликовать уровень</Btn>
      </div>
      <canvas ref={cv} className="edcv"
        onPointerDown={down} onPointerMove={move}
        onPointerUp={() => { drag.current = null; if (P.current) runnerHold(P.current, false) }}
        onPointerCancel={() => { drag.current = null; if (P.current) runnerHold(P.current, false) }}
        onContextMenu={e => {
          e.preventDefault(); if (testing) return
          const r = cv.current.getBoundingClientRect()
          const x = e.clientX - r.left + cam, y = r.height - 54 - (e.clientY - r.top)
          const o = [...objects].reverse().find(z => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h)
          if (o) { setObjects(objects.filter(z => z.id !== o.id)); setSelId(null); toast('Объект удалён') }
        }}
        onWheel={e => { e.preventDefault(); if (!testing) setCam(Math.max(0, cam + e.deltaY + e.deltaX)) }} />
      <div className="palette">
        {OBJ.map(([t, l, hue]) => (
          <button key={t} className={cx('pobj', type === t && 'on')} style={{ '--kc': `var(${hue})` }} onClick={() => { A.click(); setType(t) }}><i />{l}</button>
        ))}
      </div>
      <p className="hint">
        Клик — поставить объект, перетаскивание — двигать свободно без сетки. Стрелки ←↑→↓ — подгонка на 1px, с Shift — 10px.
        Правый клик или Delete — удалить. Колесо — прокрутка карты. Финиш считается автоматически за последним объектом.
        Плейтест: удерживайте Space или палец на холсте, Esc — выход.
      </p>
    </div>
  )
}
