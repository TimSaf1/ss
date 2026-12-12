import React, { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useDB, set, me, TR, pattern, rng, uid, cl, cx, OBJ } from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Field, Inp, Sel, toast } from '../lib/ui'
import { DIFF } from './Games'

export default function Editor() {
  const S = useDB(), u = me(), nav = useNavigate(), [params] = useSearchParams()
  const existing = S.levels.find(l => l.id === params.get('id') && l.ownerId === u.id)
  const [name, setName] = useState(existing?.name || ''), [trackId, setTrackId] = useState(existing?.trackId || S.tracks[0]?.id)
  const [diff, setDiff] = useState(existing?.difficulty || 'norm'), [type, setType] = useState('block')
  const [objects, setObjects] = useState(existing ? JSON.parse(JSON.stringify(existing.objects)) : [])
  const [selId, setSelId] = useState(null), [testing, setTesting] = useState(false), [cam, setCam] = useState(0)
  const cv = useRef(null), G = useRef(null), drag = useRef(null), stateRef = useRef({})
  stateRef.current = { objects, selId, testing, cam, trackId, type }
  const tr = TR(trackId)
  const finish = objects.length ? Math.max(...objects.map(o => o.x + o.w)) + 340 : 1200

  useEffect(() => {
    const k = e => {
      const st = stateRef.current
      const tag = (e.target.tagName || '').toLowerCase()
      if (st.testing) { if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); if (G.current && G.current.y <= .02) { G.current.vy = 10.2; A.blip(520, .07, 'square', .09) } } return }
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return
      if (!st.selId) return
      const step = e.shiftKey ? 10 : 1
      const move = (dx, dy) => { e.preventDefault(); setObjects(o => o.map(x => x.id === st.selId ? { ...x, x:Math.max(0, x.x + dx), y:Math.max(0, x.y + dy) } : x)) }
      if (e.key === 'ArrowLeft') move(-step, 0); if (e.key === 'ArrowRight') move(step, 0)
      if (e.key === 'ArrowUp') move(0, step); if (e.key === 'ArrowDown') move(0, -step)
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); setObjects(o => o.filter(x => x.id !== st.selId)); setSelId(null) }
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])
  useEffect(() => {
    return onTick((t, dt) => {
      const el = cv.current; if (!el) return
      const dp = Math.min(2, devicePixelRatio || 1), r = el.getBoundingClientRect()
      if (el.width !== r.width * dp) { el.width = r.width * dp; el.height = r.height * dp }
      const g = el.getContext('2d'); g.setTransform(dp, 0, 0, dp, 0, 0)
      const W = r.width, H = r.height, cs = getComputedStyle(el), ground = H - 54
      const st = stateRef.current
      const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, cs.getPropertyValue('--bg2').trim()); grd.addColorStop(1, cs.getPropertyValue('--ch2').trim())
      g.fillStyle = grd; g.fillRect(0, 0, W, H)
      let camX = st.cam
      const track = TR(st.trackId)
      if (st.testing && G.current) {
        const g2 = G.current
        g2.x += (track ? 190 * (track.bpm / 60) : 380) * dt
        camX = Math.max(0, g2.x - 130); setCam(camX)
        g2.vy -= 34 * dt
        const prev = g2.y
        g2.y = Math.max(0, g2.y + g2.vy * dt); if (g2.y === 0) g2.vy = 0
        for (const o of st.objects) {
          const oL = o.x, oR = o.x + o.w, oB = o.y, oT = o.y + o.h
          if (!(g2.x + 32 > oL + 3 && g2.x < oR - 3)) continue
          if (o.type === 'spike' || o.type === 'saw') { if (g2.y + 32 > oB + 4 && g2.y < oT - 4) {
            setTesting(false); G.current = null; A.stop(); A.blip(120, .3, 'sawtooth', .1); toast('Плейтест: столкновение на ' + Math.round(g2.x) + 'px', { tone:'warn' }); return } continue }
          if (o.type === 'spring') { if (g2.y <= oT + 6 && g2.y >= oB - 2 && g2.vy <= 0) { g2.y = oT; g2.vy = 15.5; A.blip(760, .1, 'triangle', .1) } continue }
          if (g2.y <= oT && prev >= oT - .6 && g2.vy <= 0) { g2.y = oT; g2.vy = 0; continue }
          if (g2.y + 32 > oB && g2.y < oT) { if (g2.y + 32 < oT + 14) { g2.y = oT; g2.vy = Math.max(g2.vy, 2) } else { g2.x = oL - 33; g2.vy = Math.max(g2.vy, 7) } }
        }
        const fx = st.objects.length ? Math.max(...st.objects.map(o => o.x + o.w)) + 340 : 1200
        if (g2.x >= fx) { setTesting(false); G.current = null; A.stop(); toast('Плейтест: уровень проходим до финиша') }
      }
      g.strokeStyle = cs.getPropertyValue('--ln').trim(); g.globalAlpha = .3
      for (let b = Math.floor(camX / 190); b < camX / 190 + W / 190 + 2; b++) { const x = b * 190 - camX; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ground); g.stroke() }
      g.globalAlpha = 1
      g.fillStyle = cs.getPropertyValue('--c5').trim(); g.globalAlpha = .16; g.fillRect(0, ground, W, H - ground); g.globalAlpha = 1
      g.strokeStyle = cs.getPropertyValue('--c5').trim(); g.lineWidth = 2; g.beginPath(); g.moveTo(0, ground); g.lineTo(W, ground); g.stroke()
      if (track && !st.testing) { const p = pattern(track); g.globalAlpha = .35
        for (let i = 0; i < track.bars * 16; i++) { if (!p.kick[i] && !p.snare[i]) continue
          const x = i / 4 * 190 - camX; if (x < -4 || x > W) continue
          g.fillStyle = cs.getPropertyValue(p.kick[i] ? '--c1' : '--c2').trim(); g.fillRect(x, ground + 4, 2, 12) }
        g.globalAlpha = 1 }
      const fx2 = (st.objects.length ? Math.max(...st.objects.map(o => o.x + o.w)) + 340 : 1200) - camX
      if (fx2 > -20 && fx2 < W + 40) { g.strokeStyle = cs.getPropertyValue('--c3').trim(); g.lineWidth = 3; g.setLineDash([8, 6])
        g.beginPath(); g.moveTo(fx2, 0); g.lineTo(fx2, ground); g.stroke(); g.setLineDash([])
        g.fillStyle = cs.getPropertyValue('--c3').trim(); g.font = '700 11px JetBrains Mono'; g.fillText('ФИНИШ', fx2 + 6, 20) }
      for (const o of st.objects) {
        const x = o.x - camX; if (x < -90 || x > W + 90) continue
        const oy = ground - o.y
        const col = cs.getPropertyValue(o.type === 'spike' || o.type === 'saw' ? '--c1' : o.type === 'platform' ? '--c3' : o.type === 'spring' ? '--c2' : o.type === 'portal' ? '--c5' : '--c4').trim()
        g.fillStyle = col
        if (o.type === 'saw') { g.save(); g.translate(x + o.w / 2, oy - o.h / 2); g.rotate(t / 400); g.beginPath()
          for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; g.lineTo(Math.cos(a) * (i % 2 ? o.w * .24 : o.w * .5), Math.sin(a) * (i % 2 ? o.w * .24 : o.w * .5)) }
          g.closePath(); g.fill(); g.restore() }
        else if (o.type === 'spike') { g.beginPath(); g.moveTo(x, oy); g.lineTo(x + o.w / 2, oy - o.h); g.lineTo(x + o.w, oy); g.closePath(); g.fill() }
        else { g.beginPath(); g.roundRect(x, oy - o.h, o.w, o.h, 4); g.fill() }
        if (o.id === st.selId && !st.testing) { g.strokeStyle = cs.getPropertyValue('--tx').trim(); g.lineWidth = 2; g.setLineDash([4, 3]); g.strokeRect(x - 3, oy - o.h - 3, o.w + 6, o.h + 6); g.setLineDash([]) }
      }
      if (st.testing && G.current) { const py = ground - G.current.y
        g.fillStyle = cs.getPropertyValue('--c3').trim(); g.shadowBlur = 16; g.shadowColor = g.fillStyle
        g.beginPath(); g.roundRect(130, py - 32, 32, 32, 6); g.fill(); g.shadowBlur = 0
        g.fillStyle = cs.getPropertyValue('--bg').trim(); g.fillRect(137, py - 23, 5, 5); g.fillRect(149, py - 23, 5, 5) }
    })
  }, [])
  useEffect(() => () => A.stop(), [])
  const down = e => {
    if (testing) return
    const r = cv.current.getBoundingClientRect(), x = e.clientX - r.left + cam, y = r.height - 54 - (e.clientY - r.top)
    const h = [...objects].reverse().find(o => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h)
    if (h) { setSelId(h.id); drag.current = { id:h.id, dx:x - h.x, dy:y - h.y }; cv.current.setPointerCapture(e.pointerId); return }
    const [, , , w, hh] = OBJ.find(o => o[0] === type)
    const o = { id:uid('o'), type, x:Math.max(0, x - w / 2), y:Math.max(0, y - hh / 2), w, h:hh }
    setObjects([...objects, o]); setSelId(o.id); A.blip(700, .04, 'square', .06)
  }
  const move = e => { if (!drag.current || testing) return
    const r = cv.current.getBoundingClientRect(), x = e.clientX - r.left + cam, y = r.height - 54 - (e.clientY - r.top)
    setObjects(o => o.map(z => z.id === drag.current.id ? { ...z, x:Math.max(0, x - drag.current.dx), y:Math.max(0, y - drag.current.dy) } : z)) }
  const playtest = () => {
    if (testing) { setTesting(false); G.current = null; A.stop(); return }
    if (!objects.length) { toast('Разместите хотя бы один объект', { tone:'warn' }); return }
    setTesting(true); setCam(0); G.current = { y:0, vy:0, x:0 }
    if (tr) A.playTrack(tr, { loop:true })
  }
  const sync = () => { if (!tr) return
    const p = pattern(tr), r = rng(tr.seed + 5), d = DIFF[diff].d, out = []
    for (let i = 4; i < tr.bars * 16; i += 2) { const b = i / 4
      if (p.kick[i] && r() < d) out.push({ id:uid('o'), type:r() < .22 ? 'saw' : 'block', x:b * 190, y:r() < .3 ? 70 : 0, w:46, h:46 })
      else if (p.snare[i] && r() < d * .5) out.push({ id:uid('o'), type:'spike', x:b * 190, y:0, w:40, h:32 })
      else if (p.hat[i] && r() < d * .2) out.push({ id:uid('o'), type:'platform', x:b * 190, y:110, w:130, h:16 }) }
    setObjects(out); setSelId(null); toast('Объекты расставлены по долям трека') }
  const save = () => {
    if (!name.trim()) { toast('Название обязательно', { tone:'warn' }); return }
    if (!objects.length) { toast('Разместите хотя бы один объект', { tone:'warn' }); return }
    const lv = { id:existing?.id || uid('lv'), ownerId:u.id, name:name.trim(), trackId, difficulty:diff, objects,
      plays:existing?.plays || 0, likes:existing?.likes || [], best:existing?.best || {}, createdAt:existing?.createdAt || Date.now() }
    set(s => ({ ...s, levels:[lv, ...s.levels.filter(l => l.id !== lv.id)] }))
    toast('Уровень опубликован'); nav('/games')
  }
  return <div className="pin">
    <header className="eh">
      <div><span className="ek">редактор уровня</span><h1 className="et">{existing ? 'Правка уровня' : 'Новый уровень'}</h1></div>
      <div className="etools"><Btn icon="close" kind="gh" size="sm" onClick={() => nav('/games')}>К уровням сообщества</Btn></div>
    </header>
    <div className="dawbar">
      <Field label="Название"><Inp value={name} placeholder="Прыжки по плёнке" onChange={e => setName(e.target.value)} style={{ width:190 }} /></Field>
      <Field label="Трек"><Sel value={trackId} onChange={setTrackId} opts={S.tracks.map(t => [t.id, t.name + ' · ' + t.bpm + ' BPM'])} /></Field>
      <Field label="Сложность"><Sel value={diff} onChange={setDiff} opts={Object.entries(DIFF).map(([k, v]) => [k, v.n])} /></Field>
      <Btn icon={testing ? 'stop' : 'play'} kind={testing ? 'pri' : 'gh'} size="sm" onClick={playtest}>{testing ? 'Стоп-плейтест' : 'Плейтест'}</Btn>
      <Btn icon="bolt" kind="gh" size="sm" onClick={sync}>Синхронизировать с битом</Btn>
      <Btn icon="trash" kind="gh" size="sm" onClick={() => { setObjects([]); setSelId(null); toast('Холст очищен') }}>Очистить</Btn>
      <div className="grow" /><span className="mono sub">{objects.length} объектов · финиш {Math.round(finish)}px</span>
      <Btn kind="pri" icon="save" size="sm" onClick={save}>Опубликовать уровень</Btn>
    </div>
    <canvas ref={cv} className="edcv" onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }}
      onContextMenu={e => { e.preventDefault(); if (testing) return
        const r = cv.current.getBoundingClientRect(), x = e.clientX - r.left + cam, y = r.height - 54 - (e.clientY - r.top)
        const o = [...objects].reverse().find(z => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h)
        if (o) { setObjects(objects.filter(z => z.id !== o.id)); setSelId(null); toast('Объект удалён') } }}
      onWheel={e => { e.preventDefault(); setCam(Math.max(0, cam + e.deltaY + e.deltaX)) }} />
    <div className="palette">{OBJ.map(([t, l, hue]) => <button key={t} className={cx('pobj', type === t && 'on')} style={{ '--kc':`var(${hue})` }} onClick={() => { A.click(); setType(t) }}><i />{l}</button>)}</div>
    <p className="hint">Клик — поставить объект, перетаскивание — двигать свободно без сетки. Стрелки ←↑→↓ — подгонка на 1px, с Shift — 10px. Правый клик или Delete — удалить. Колесо — прокрутка карты. Финиш считается автоматически за последним объектом. Плейтест запускает вашу карту в реальном времени.</p>
  </div>
}