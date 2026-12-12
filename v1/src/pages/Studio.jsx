import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useDB, me, caps, cx, clamp, uid, inst, INSTRUMENTS, DRUMS, GENRES, SCALES, noteName, suggestGenres, rng } from '../lib/core'
import * as API from '../lib/api'
import * as A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { Panel, Btn, Icon, Slider, Stepper, Knob, Fader, Toggle, Modal, Field, Tabs, Empty, UserLink } from '../lib/ui'

const PX_PER_BEAT = 74, ROW_H = 22, TOP_PITCH = 84, BOTTOM_PITCH = 24

export default function Studio({ toast }) {
  const u = me(), c = caps(u)
  const projects = useDB(s => s.projects).filter(p => p.ownerId === u.id)
  const [params] = useSearchParams()
  const nav = useNavigate()
  const [pid, setPid] = useState(params.get('p') || projects[0]?.id || null)
  const p = projects.find(x => x.id === pid) || projects[0] || null
  const [tab, setTab] = useState('roll')
  const [sel, setSel] = useState(null)
  const [tool, setTool] = useState('draw')
  const [zoom, setZoom] = useState(1)
  const [activeTrack, setActiveTrack] = useState(null)
  const [publish, setPublish] = useState(false)
  const [pub, setPub] = useState({ name: '', genre: '', post: true })
  const [rec, setRec] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const [regionDrag, setRegionDrag] = useState(null)
  const cv = useRef(null), wrapRef = useRef(null), drag = useRef(null), clip = useRef(null)
  const [size, setSize] = useState({ w: 900, h: 420 })
  const [scroll, setScroll] = useState(0)

  useEffect(() => { if (!p && u) { const np = API.newProject(); setPid(np.id) } }, [p, u])
  useEffect(() => { if (p) { setActiveTrack(p.tracks[0]?.id || null); setPub({ name: p.name, genre: p.genre, post: true }) } }, [p?.id])
  useEffect(() => {
    const el = wrapRef.current; if (!el) return
    const fit = () => setSize({ w: el.clientWidth, h: Math.max(300, Math.min(520, el.clientHeight || 420)) })
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect()
  }, [tab])

  const patch = useCallback(pt => { if (!p) return; API.saveProject(p.id, pt); const np = { ...p, ...pt }; A.updateProjectLive(np) }, [p])
  const ppb = PX_PER_BEAT * zoom
  const totalBeats = (p?.bars || 4) * 4
  const width = totalBeats * ppb

  useEffect(() => onTick(() => {
    if (A.isPlaying('project', p?.id)) { setPlaying(true); setPos(A.position()) }
    else { setPlaying(false) }
  }), [p?.id])

  const track = p?.tracks.find(t => t.id === activeTrack) || p?.tracks[0]
  const isDrum = track && inst(track.inst).kind === 'drum'
  const rows = isDrum ? 8 : TOP_PITCH - BOTTOM_PITCH + 1
  const rowPitch = i => isDrum ? 36 + i : TOP_PITCH - i
  const pitchRow = m => isDrum ? clamp(m - 36, 0, 7) : clamp(TOP_PITCH - m, 0, rows - 1)

  /* ---- canvas render ---- */
  useEffect(() => {
    const el = cv.current; if (!el || !p) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    el.width = size.w * dpr; el.height = size.h * dpr
    el.style.width = size.w + 'px'; el.style.height = size.h + 'px'
    const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const css = getComputedStyle(el)
    const C = k => css.getPropertyValue(k).trim()
    const draw = () => {
      const W = size.w, H = size.h
      g.clearRect(0, 0, W, H)
      g.fillStyle = C('--bg2'); g.fillRect(0, 0, W, H)
      const ox = -scroll
      for (let i = 0; i < rows; i++) {
        const y = i * ROW_H
        const black = !isDrum && [1, 3, 6, 8, 10].includes(((rowPitch(i) % 12) + 12) % 12)
        g.fillStyle = black ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.02)'
        g.fillRect(0, y, W, ROW_H)
        g.strokeStyle = C('--line'); g.globalAlpha = .35
        g.beginPath(); g.moveTo(0, y + .5); g.lineTo(W, y + .5); g.stroke(); g.globalAlpha = 1
      }
      const gridStep = p.snap ? 0.25 : 1
      for (let b = 0; b <= totalBeats; b += gridStep) {
        const x = ox + b * ppb
        if (x < -2 || x > W + 2) continue
        const major = b % 4 === 0
        g.strokeStyle = major ? C('--line2') : C('--line')
        g.globalAlpha = p.snap ? (major ? .9 : .4) : (major ? .5 : 0)
        g.lineWidth = major ? 1.4 : 1
        g.beginPath(); g.moveTo(x + .5, 0); g.lineTo(x + .5, H); g.stroke()
      }
      g.globalAlpha = 1
      if (p.region) {
        const x1 = ox + p.region.start * ppb, x2 = ox + p.region.end * ppb
        g.fillStyle = C('--c6'); g.globalAlpha = .12; g.fillRect(x1, 0, x2 - x1, H); g.globalAlpha = 1
        g.strokeStyle = C('--c6'); g.lineWidth = 2
        g.beginPath(); g.moveTo(x1, 0); g.lineTo(x1, H); g.moveTo(x2, 0); g.lineTo(x2, H); g.stroke()
      }
      for (const tr of p.tracks) {
        const I = inst(tr.inst)
        const col = C(I.hue)
        const isActive = tr.id === track?.id
        for (const n of p.notes) {
          if (n.trackId !== tr.id) continue
          if (!isDrum && I.kind === 'drum') continue
          const row = pitchRow(n.pitch)
          if (row < 0 || row >= rows) continue
          const x = ox + n.t * ppb, w = Math.max(6, n.len * ppb), y = row * ROW_H + 2
          if (x + w < 0 || x > W) continue
          g.globalAlpha = isActive ? .35 + n.vel * .65 : .16
          g.fillStyle = col
          g.beginPath(); g.roundRect(x, y, w, ROW_H - 4, 4); g.fill()
          if (isActive) {
            g.globalAlpha = 1; g.strokeStyle = sel === n.id ? C('--text') : col; g.lineWidth = sel === n.id ? 2 : 1
            g.beginPath(); g.roundRect(x, y, w, ROW_H - 4, 4); g.stroke()
            g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 2, y + ROW_H - 8, (w - 4) * n.vel, 2)
            if (sel === n.id) { g.fillStyle = C('--text'); g.fillRect(x + w - 4, y + 3, 3, ROW_H - 10) }
          }
        }
      }
      g.globalAlpha = 1
      for (const cl of p.clips || []) {
        const x = ox + cl.t * ppb, w = Math.max(20, cl.len * ppb)
        g.fillStyle = C('--c4'); g.globalAlpha = .3
        g.fillRect(x, H - 26, w, 22); g.globalAlpha = 1
        g.strokeStyle = C('--c4'); g.strokeRect(x, H - 26, w, 22)
        g.fillStyle = C('--text'); g.font = '600 10px JetBrains Mono, monospace'
        g.fillText(cl.name, x + 5, H - 11)
      }
      if (A.isPlaying('project', p.id)) {
        const x = ox + A.position() * ppb
        g.strokeStyle = C('--c1'); g.lineWidth = 2
        g.shadowBlur = 12; g.shadowColor = C('--c1')
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.shadowBlur = 0
        g.fillStyle = C('--c1'); g.beginPath(); g.moveTo(x - 5, 0); g.lineTo(x + 5, 0); g.lineTo(x, 8); g.fill()
      }
      if (regionDrag) {
        const a = Math.min(regionDrag.a, regionDrag.b), b = Math.max(regionDrag.a, regionDrag.b)
        g.fillStyle = C('--c6'); g.globalAlpha = .2; g.fillRect(ox + a * ppb, 0, (b - a) * ppb, H); g.globalAlpha = 1
      }
    }
    draw()
    return onTick(draw)
  }, [p, size, zoom, scroll, sel, track?.id, regionDrag, rows])

  /* ---- interactions ---- */
  const toBeat = x => (x + scroll) / ppb
  const snap = b => p.snap ? Math.round(b * 4) / 4 : Math.max(0, b)
  const hit = (x, y) => {
    const b = toBeat(x), row = Math.floor(y / ROW_H)
    for (const n of [...p.notes].reverse()) {
      if (n.trackId !== track?.id) continue
      if (pitchRow(n.pitch) !== row) continue
      if (b >= n.t && b <= n.t + n.len) return { n, edge: b > n.t + n.len - Math.max(0.06, 6 / ppb) }
    }
    return null
  }
  const down = e => {
    if (!p || !track) return
    const r = cv.current.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
    cv.current.setPointerCapture(e.pointerId)
    if (tool === 'region') { setRegionDrag({ a: snap(toBeat(x)), b: snap(toBeat(x)) }); return }
    const h = hit(x, y)
    if (h) {
      setSel(h.n.id)
      drag.current = { id: h.n.id, mode: h.edge ? 'resize' : 'move', x0: toBeat(x), t0: h.n.t, len0: h.n.len, row0: pitchRow(h.n.pitch) }
      A.blip(660, .04, 'sine', .05)
      return
    }
    if (tool === 'erase') { setSel(null); return }
    const row = clamp(Math.floor(y / ROW_H), 0, rows - 1)
    const n = { id: uid('n'), trackId: track.id, t: snap(toBeat(x)), len: p.snap ? 0.25 : 0.5, pitch: rowPitch(row), vel: 0.85, fx: { drive: 0.15, tone: 0.5 } }
    API.saveProject(p.id, { notes: [...p.notes, n] })
    setSel(n.id)
    const ctx = A.ensure()
    if (ctx) { if (isDrum) A.drum(ctx, ctx.destination, n.pitch - 36, ctx.currentTime, n.vel); else A.synth(ctx, ctx.destination, n.pitch, ctx.currentTime, .3, n.vel, inst(track.inst).def) }
  }
  const move = e => {
    if (!p) return
    const r = cv.current.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
    if (regionDrag) { setRegionDrag({ ...regionDrag, b: snap(toBeat(x)) }); return }
    if (!drag.current) return
    const d = drag.current, b = toBeat(x)
    const notes = p.notes.map(n => {
      if (n.id !== d.id) return n
      if (d.mode === 'resize') return { ...n, len: Math.max(p.snap ? 0.25 : 0.05, snap(d.len0 + (b - d.x0))) }
      const row = clamp(Math.floor(y / ROW_H), 0, rows - 1)
      return { ...n, t: Math.max(0, snap(d.t0 + (b - d.x0))), pitch: rowPitch(row) }
    })
    API.saveProject(p.id, { notes })
    A.updateProjectLive({ ...p, notes })
  }
  const up = () => {
    if (regionDrag) {
      const a = Math.min(regionDrag.a, regionDrag.b), b = Math.max(regionDrag.a, regionDrag.b)
      if (b - a >= 0.5) { patch({ region: { start: a, end: b } }); A.setRegion({ start: a, end: b }); toast(`Регион ${a}–${b} тактов·долей`) }
      setRegionDrag(null)
    }
    drag.current = null
  }
  const selNote = p?.notes.find(n => n.id === sel)
  const updNote = pt => { const notes = p.notes.map(n => n.id === sel ? { ...n, ...pt } : n); patch({ notes }) }
  const dupNote = () => { if (!selNote) return; const n = { ...selNote, id: uid('n'), t: selNote.t + selNote.len, fx: { ...selNote.fx } }; patch({ notes: [...p.notes, n] }); setSel(n.id); toast('Нота скопирована со всеми настройками') }
  const delNote = () => { if (!sel) return; patch({ notes: p.notes.filter(n => n.id !== sel) }); setSel(null) }

  useEffect(() => {
    const k = e => {
      const tag = (e.target.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); delNote() }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { e.preventDefault(); dupNote() }
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [sel, selNote, p])

  const addTrack = iid => {
    const I = inst(iid)
    const t = { id: uid('k'), name: I.name, inst: iid, gain: .8, pan: 0, send: .12, mute: false, solo: false, params: { ...I.def } }
    patch({ tracks: [...p.tracks, t] }); setActiveTrack(t.id); toast('Дорожка добавлена: ' + I.name)
  }
  const trackOp = (id, op) => {
    const t = p.tracks.find(x => x.id === id)
    if (op === 'del') { patch({ tracks: p.tracks.filter(x => x.id !== id), notes: p.notes.filter(n => n.trackId !== id), automation: p.automation.filter(a => a.trackId !== id) }); if (activeTrack === id) setActiveTrack(p.tracks.find(x => x.id !== id)?.id || null); toast('Дорожка удалена') }
    if (op === 'clear') { patch({ notes: p.notes.filter(n => n.trackId !== id) }); toast('Дорожка очищена') }
    if (op === 'dup') { const nt = { ...t, id: uid('k'), name: t.name + ' копия', params: { ...t.params } }; patch({ tracks: [...p.tracks, nt], notes: [...p.notes, ...p.notes.filter(n => n.trackId === id).map(n => ({ ...n, id: uid('n'), trackId: nt.id }))] }); toast('Дорожка дублирована') }
  }
  const setTrack = (id, pt) => { const tracks = p.tracks.map(t => t.id === id ? { ...t, ...pt } : t); patch({ tracks }) }
  const setParam = (id, k, v) => { const tracks = p.tracks.map(t => t.id === id ? { ...t, params: { ...t.params, [k]: v } } : t); patch({ tracks }) }

  const toggle = () => {
    if (A.isPlaying('project', p.id)) { A.pause(); setPlaying(false) }
    else { A.playProject(p, { region: p.region, loop: p.loop, from: pos }); setPlaying(true) }
  }
  const doRec = async () => {
    if (rec) {
      const cl = await A.stopRec(); setRec(false)
      if (cl) { patch({ clips: [...(p.clips || []), cl] }); toast('Запись добавлена на таймлайн') }
    } else {
      try { await A.startRec(); setRec(true); if (!A.isPlaying('project', p.id)) { A.playProject(p, { loop: true }); setPlaying(true) } toast('Идёт запись с микрофона') }
      catch (e) { toast('Микрофон: ' + e.message, { tone: 'danger' }) }
    }
  }
  const energy = useMemo(() => p ? clamp((p.notes.reduce((a, n) => a + n.vel, 0) / Math.max(1, p.notes.length)) * (p.bpm / 150), 0, 1) : 0, [p])
  const suggestions = useMemo(() => p ? suggestGenres(p.bpm, energy, p.tracks.map(t => t.inst)) : [], [p?.bpm, energy, p?.tracks.length])

  const doPublish = () => {
    try {
      const tr = API.publishTrack(p.id, { name: pub.name, genre: pub.genre || suggestions[0], makePost: pub.post })
      setPublish(false); toast(`«${tr.name}» опубликован в профиле${pub.post ? ' и в ленте' : ''}`)
    } catch (e) { toast(e.message, { tone: 'danger' }) }
  }
  const exportWav = async () => {
    try { const b = await A.renderWav({ kind: 'project', project: p, bpm: p.bpm }); A.download(b, p.name.replace(/\s+/g, '-') + '.wav'); toast('WAV выгружен') }
    catch (e) { toast('Экспорт: ' + e.message, { tone: 'danger' }) }
  }

  if (!p) return <div className="page-in"><Empty text="Проект не найден" /></div>

  return <div className="page-in studio" data-env="studio">
    <header className="env-head">
      <div><span className="env-k">студия</span>
        <input className="projname" value={p.name} onChange={e => patch({ name: e.target.value })} aria-label="Название проекта" /></div>
      <div className="env-tools">
        <select className="inp sel" value={p.id} onChange={e => { setPid(e.target.value); A.stop() }}>
          {projects.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <Btn size="sm" kind="gh" icon="plus" onClick={() => { const np = API.newProject('Проект ' + (projects.length + 1)); setPid(np.id); toast('Создан новый проект') }}>Новый</Btn>
        <Btn kind={playing ? 'pri' : ''} icon={playing ? 'pause' : 'play'} onClick={toggle}>{playing ? 'Пауза' : 'Играть'}</Btn>
        <Btn size="sm" kind="gh" icon="stop" title="Стоп" onClick={() => { A.stop(); setPlaying(false); setPos(0) }} />
        <Btn size="sm" kind={rec ? 'pri' : 'gh'} icon="mic" onClick={doRec}>{rec ? 'Стоп-запись' : 'Запись'}</Btn>
        <Btn size="sm" kind="gh" icon="down" onClick={exportWav}>WAV</Btn>
        <Btn size="sm" kind="pri" icon="up" onClick={() => { setPub({ name: p.name, genre: p.genre, post: true }); setPublish(true) }}>Опубликовать</Btn>
      </div>
    </header>

    <div className="daw-bar">
      <Stepper label="Темп" value={p.bpm} min={40} max={220} unit=" BPM" onChange={v => patch({ bpm: v })} />
      <Stepper label="Тактов" value={p.bars} min={1} max={512} onChange={v => patch({ bars: v })} w={128} />
      <Btn size="sm" kind="gh" icon="plus" onClick={() => patch({ bars: p.bars + 4 })}>+4 такта</Btn>
      <Toggle label="Магнит" on={p.snap} onChange={v => patch({ snap: v })} />
      <Toggle label="Зациклить" on={p.loop} onChange={v => { patch({ loop: v }); A.setLoop(v) }} />
      <div className="toolset">
        {[['draw', 'edit', 'Рисовать'], ['select', 'grid', 'Выбрать'], ['region', 'region', 'Регион'], ['erase', 'scissors', 'Стереть']].map(([k, ic, l]) =>
          <button key={k} className={cx('tool', tool === k && 'on')} onClick={() => { A.click(); setTool(k) }} title={l}><Icon n={ic} s={16} /><span>{l}</span></button>)}
      </div>
      <Slider label="Масштаб" value={zoom} min={.35} max={3} step={.05} unit="×" w={110} onChange={setZoom} />
      <select className="inp sel" value={p.scale} onChange={e => patch({ scale: e.target.value })}>
        {Object.keys(SCALES).map(s => <option key={s} value={s}>{{ minor: 'Минор', major: 'Мажор', penta: 'Пентатоника', dorian: 'Дорийский', phryg: 'Фригийский' }[s]}</option>)}
      </select>
      {p.region && <Btn size="sm" kind="gh" icon="close" onClick={() => { patch({ region: null }); A.setRegion(null) }}>Снять регион {p.region.start}–{p.region.end}</Btn>}
      <div className="grow" />
      <span className="mono pos">{pos.toFixed(2)} / {totalBeats} долей</span>
    </div>

    <div className="scrub">
      <input type="range" min={0} max={totalBeats} step={0.05} value={pos} style={{ '--p': (pos / totalBeats * 100) + '%' }}
        onChange={e => { const v = parseFloat(e.target.value); setPos(v); A.seek(v); const view = size.w / ppb; if (v < scroll || v > scroll + view - 1) setScroll(Math.max(0, v - view / 2)) }} aria-label="Каретка проекта" />
      <div className="scrub-ticks">{Array.from({ length: Math.min(p.bars, 64) }, (_, i) => <span key={i} style={{ left: (i * 4 / totalBeats * 100) + '%' }}>{i + 1}</span>)}</div>
    </div>

    <Tabs items={[['roll', 'Пиано-ролл'], ['mix', 'Микшер и инструменты'], ...(c.full ? [['auto', 'Автоматизация']] : []), ['tracks', 'Дорожки']]} value={tab} onChange={setTab} />

    {tab === 'roll' && <div className="roll-wrap panel">
      <header className="roll-head">
        <select className="inp sel" value={track?.id || ''} onChange={e => setActiveTrack(e.target.value)} aria-label="Дорожка">
          {p.tracks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select className="inp sel" value={track?.inst || ''} onChange={e => { setTrack(track.id, { inst: e.target.value, params: { ...inst(e.target.value).def } }); toast('Инструмент: ' + inst(e.target.value).name) }} aria-label="Инструмент">
          {INSTRUMENTS.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
        <span className="tag">{isDrum ? 'драм-машина' : 'синтезатор'}</span>
        <div className="grow" />
        <Btn size="sm" kind="gh" icon="copy" disabled={!sel} onClick={dupNote}>Дублировать ноту</Btn>
        <Btn size="sm" kind="gh" icon="trash" disabled={!sel} onClick={delNote}>Удалить</Btn>
        <Btn size="sm" kind="gh" icon="dice" onClick={() => {
          const r = rng(Date.now() % 9999), sc = SCALES[p.scale]
          const notes = Array.from({ length: 16 }, (_, i) => ({
            id: uid('n'), trackId: track.id, t: i * 0.5, len: isDrum ? .25 : (r() < .3 ? .75 : .5),
            pitch: isDrum ? 36 + [0, 1, 2, 3][Math.floor(r() * 4)] : 60 + p.root + sc[Math.floor(r() * sc.length)],
            vel: .6 + r() * .4, fx: { drive: .15, tone: .5 }
          }))
          patch({ notes: [...p.notes.filter(n => n.trackId !== track.id), ...notes] }); toast('Паттерн сгенерирован')
        }}>Заполнить</Btn>
      </header>
      <div className="roll-body">
        <div className="roll-keys" style={{ height: size.h }}>
          {Array.from({ length: rows }, (_, i) => <div key={i} className={cx('rkey', !isDrum && [1, 3, 6, 8, 10].includes(((rowPitch(i) % 12) + 12) % 12) && 'black')} style={{ height: ROW_H }}>
            <span className="mono">{isDrum ? DRUMS[i] : noteName(rowPitch(i))}</span></div>)}
        </div>
        <div className="roll-canvas" ref={wrapRef}>
          <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            onContextMenu={e => { e.preventDefault(); const r = cv.current.getBoundingClientRect(); const h = hit(e.clientX - r.left, e.clientY - r.top); if (h) { setSel(h.n.id); patch({ notes: p.notes.filter(n => n.id !== h.n.id) }) } }} />
        </div>
      </div>
      <div className="roll-foot">
        <input type="range" min={0} max={Math.max(0, width - size.w)} step={1} value={scroll} style={{ '--p': (width - size.w ? scroll / (width - size.w) * 100 : 0) + '%' }}
          onChange={e => setScroll(parseFloat(e.target.value))} aria-label="Прокрутка проекта" />
        <span className="mono sub">{p.notes.length} нот · {p.tracks.length} дорожек · {p.snap ? 'магнит 1/16' : 'свободное рисование'}</span>
      </div>
      {selNote && <div className="note-props">
        <b className="np-t">Нота {isDrum ? DRUMS[clamp(selNote.pitch - 36, 0, 7)] : noteName(selNote.pitch)}</b>
        <Slider label="Velocity" value={selNote.vel} min={.05} max={1} step={.01} w={110} onChange={v => updNote({ vel: v })} />
        <Stepper label="Высота" value={selNote.pitch} min={24} max={96} onChange={v => updNote({ pitch: v })} w={104} />
        <Slider label="Длина" value={selNote.len} min={.05} max={8} step={.05} unit=" д." w={110} onChange={v => updNote({ len: v })} />
        <Slider label="Позиция" value={selNote.t} min={0} max={totalBeats} step={.05} w={110} onChange={v => updNote({ t: v })} />
        <Slider label="FX.drive" value={selNote.fx.drive} min={0} max={1} step={.01} w={100} onChange={v => updNote({ fx: { ...selNote.fx, drive: v } })} />
        <Slider label="FX.tone" value={selNote.fx.tone} min={0} max={1} step={.01} w={100} onChange={v => updNote({ fx: { ...selNote.fx, tone: v } })} />
      </div>}
      {!c.full && <p className="hint pad14">Простая среда: магнит включён, ноты ставятся кликом. Расширенная среда в профиле добавляет свободное рисование, автоматизацию и запись.</p>}
    </div>}

    {tab === 'mix' && <div className="mixgrid">
      <Panel title="Микшер">
        <div className="strips">
          {p.tracks.map(t => <div key={t.id} className={cx('strip', activeTrack === t.id && 'on')} style={{ '--kc': `var(${inst(t.inst).hue})` }} onClick={() => setActiveTrack(t.id)}>
            <span className="strip-n">{t.name}</span>
            <Knob label="Пан" value={t.pan} min={-1} max={1} size={38} color={`var(${inst(t.inst).hue})`} onChange={v => setTrack(t.id, { pan: v })} />
            <Knob label="Сенд" value={t.send} min={0} max={.8} size={38} color={`var(${inst(t.inst).hue})`} onChange={v => setTrack(t.id, { send: v })} />
            <Fader value={t.gain} onChange={v => setTrack(t.id, { gain: v })} height={110} color={`var(${inst(t.inst).hue})`} />
            <div className="strip-b">
              <button className={cx('mini', t.mute && 'on')} onClick={e => { e.stopPropagation(); setTrack(t.id, { mute: !t.mute }) }}>M</button>
              <button className={cx('mini', t.solo && 'on')} onClick={e => { e.stopPropagation(); setTrack(t.id, { solo: !t.solo }) }}>S</button>
            </div>
          </div>)}
        </div>
      </Panel>
      {track && <Panel title={`Инструмент · ${inst(track.inst).name}`}>
        <div className="inst-rack">
          <FilterViz cutoff={track.params.cutoff} res={track.params.res} />
          <div className="knobs">
            <Knob label="Cutoff" value={track.params.cutoff} min={120} max={16000} unit="Гц" size={54} onChange={v => setParam(track.id, 'cutoff', v)} />
            <Knob label="Res" value={track.params.res} min={.5} max={18} size={54} onChange={v => setParam(track.id, 'res', v)} />
            <Knob label="Attack" value={track.params.atk} min={.001} max={.6} size={54} onChange={v => setParam(track.id, 'atk', v)} />
            <Knob label="Decay" value={track.params.dec} min={.03} max={2} size={54} onChange={v => setParam(track.id, 'dec', v)} />
            <Knob label="Detune" value={track.params.det} min={0} max={40} size={54} onChange={v => setParam(track.id, 'det', v)} />
            <Knob label="Drive" value={track.params.drive} min={0} max={1} size={54} onChange={v => setParam(track.id, 'drive', v)} />
          </div>
          <Field label="Форма волны">
            <select className="inp" value={track.params.wave} onChange={e => setParam(track.id, 'wave', e.target.value)}>
              {['sine', 'triangle', 'sawtooth', 'square'].map(w => <option key={w} value={w}>{{ sine: 'Синус', triangle: 'Треугольник', sawtooth: 'Пила', square: 'Квадрат' }[w]}</option>)}
            </select></Field>
          <Spectrum />
        </div>
      </Panel>}
    </div>}

    {tab === 'auto' && c.full && <Automation p={p} patch={patch} toast={toast} />}

    {tab === 'tracks' && <Panel title="Дорожки проекта">
      <div className="tracklist">
        {p.tracks.map(t => <div key={t.id} className={cx('trackrow', activeTrack === t.id && 'on')} style={{ '--kc': `var(${inst(t.inst).hue})` }}>
          <input className="inp tname" value={t.name} onChange={e => setTrack(t.id, { name: e.target.value })} />
          <select className="inp sel" value={t.inst} onChange={e => setTrack(t.id, { inst: e.target.value, params: { ...inst(e.target.value).def } })}>
            {INSTRUMENTS.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
          <span className="mono sub">{p.notes.filter(n => n.trackId === t.id).length} нот</span>
          <div className="grow" />
          <Btn size="sm" kind="gh" onClick={() => setActiveTrack(t.id)}>В ролл</Btn>
          <Btn size="sm" kind="gh" icon="copy" title="Дублировать" onClick={() => trackOp(t.id, 'dup')} />
          <Btn size="sm" kind="gh" icon="reset" title="Очистить" onClick={() => trackOp(t.id, 'clear')} />
          <Btn size="sm" kind="gh" icon="trash" title="Удалить" onClick={() => trackOp(t.id, 'del')} />
        </div>)}
      </div>
      <div className="addtrack">
        <span className="ctl-l">Добавить инструмент</span>
        <div className="chips">{INSTRUMENTS.map(i => <button key={i.id} className="chip" onClick={() => addTrack(i.id)}><Icon n="plus" s={13} />{i.name}</button>)}</div>
      </div>
    </Panel>}

    <Modal open={publish} onClose={() => setPublish(false)} title="Публикация трека" wide>
      <div className="form">
        <Field label="Название трека"><input className="inp" value={pub.name} onChange={e => setPub({ ...pub, name: e.target.value })} maxLength={40} /></Field>
        <div className="suggest">
          <span className="ctl-l">Подобрано по темпу {p.bpm}, агрессивности {(energy * 100).toFixed(0)}% и инструментам</span>
          <div className="chips">{suggestions.map(g => <button key={g} className={cx('chip', pub.genre === g && 'on')} onClick={() => setPub({ ...pub, genre: g })}>{g}</button>)}</div>
        </div>
        <Field label={`Жанр · ${GENRES.length} вариантов`}>
          <input className="inp" list="genres" value={pub.genre} onChange={e => setPub({ ...pub, genre: e.target.value })} placeholder="Начните вводить…" />
          <datalist id="genres">{GENRES.map(g => <option key={g} value={g} />)}</datalist>
        </Field>
        <Toggle label="Опубликовать запись в ленте («Недавние биты»)" on={pub.post} onChange={v => setPub({ ...pub, post: v })} />
        <Btn kind="pri" icon="up" onClick={doPublish}>Опубликовать</Btn>
      </div>
    </Modal>
  </div>
}

function FilterViz({ cutoff, res }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current, dpr = Math.min(2, devicePixelRatio || 1)
    const W = el.clientWidth, H = 96
    el.width = W * dpr; el.height = H * dpr
    const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const css = getComputedStyle(el)
    g.clearRect(0, 0, W, H)
    g.fillStyle = css.getPropertyValue('--bg2').trim(); g.fillRect(0, 0, W, H)
    g.strokeStyle = css.getPropertyValue('--line').trim(); g.globalAlpha = .5
    for (let i = 1; i < 6; i++) { const x = W * i / 6; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
    g.globalAlpha = 1
    const fx = Math.log2(cutoff / 20) / Math.log2(20000 / 20) * W
    g.beginPath(); g.strokeStyle = css.getPropertyValue('--c2').trim(); g.lineWidth = 2
    for (let x = 0; x <= W; x++) {
      const f = 20 * Math.pow(1000, x / W)
      const r = f / cutoff
      const mag = 1 / Math.sqrt(Math.pow(1 - r * r, 2) + Math.pow(r / Math.max(.5, res), 2))
      const peak = Math.min(3, mag)
      const y = H - 10 - Math.min(H - 16, (20 * Math.log10(peak) + 26) * (H / 46))
      x ? g.lineTo(x, y) : g.moveTo(x, y)
    }
    g.stroke()
    g.fillStyle = css.getPropertyValue('--c2').trim(); g.globalAlpha = .12
    g.lineTo(W, H); g.lineTo(0, H); g.fill(); g.globalAlpha = 1
    g.strokeStyle = css.getPropertyValue('--c1').trim(); g.setLineDash([4, 4])
    g.beginPath(); g.moveTo(fx, 0); g.lineTo(fx, H); g.stroke(); g.setLineDash([])
    g.fillStyle = css.getPropertyValue('--text3').trim(); g.font = '600 9px JetBrains Mono, monospace'
    g.fillText('20Гц', 4, H - 3); g.fillText('20кГц', W - 34, H - 3)
    g.fillText(Math.round(cutoff) + 'Гц', clamp(fx + 4, 4, W - 50), 12)
  }, [cutoff, res])
  return <canvas ref={ref} className="filterviz" />
}
function Spectrum() {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current, dpr = Math.min(2, devicePixelRatio || 1)
    const fit = () => { const W = el.clientWidth, H = 84; el.width = W * dpr; el.height = H * dpr; el.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0) }
    fit(); const ro = new ResizeObserver(fit); ro.observe(el)
    const buf = new Uint8Array(1024)
    const stop = onTick(() => {
      const g = el.getContext('2d'), W = el.clientWidth, H = 84, css = getComputedStyle(el)
      g.clearRect(0, 0, W, H)
      const an = A.analyser(); if (an) an.getByteFrequencyData(buf)
      const n = 48, bw = W / n
      for (let i = 0; i < n; i++) {
        const v = an ? buf[i * 4] / 255 : 0
        const h = Math.max(2, v * H)
        g.fillStyle = css.getPropertyValue(`--c${i % 8 + 1}`).trim()
        g.globalAlpha = .3 + v * .7
        g.fillRect(i * bw + 1, H - h, bw - 2, h)
      }
      g.globalAlpha = 1
    })
    return () => { stop(); ro.disconnect() }
  }, [])
  return <canvas ref={ref} className="spectrum" />
}
function Automation({ p, patch, toast }) {
  const [tid, setTid] = useState(p.tracks[0]?.id)
  const [param, setParam] = useState('cutoff')
  const ref = useRef(null), drag = useRef(null)
  const clip = p.automation.find(a => a.trackId === tid && a.param === param)
  const total = p.bars * 4
  useEffect(() => {
    const el = ref.current; if (!el) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    const fit = () => { const W = el.clientWidth, H = 170; el.width = W * dpr; el.height = H * dpr; el.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0) }
    fit(); const ro = new ResizeObserver(fit); ro.observe(el)
    const stop = onTick(() => {
      const g = el.getContext('2d'), W = el.clientWidth, H = 170, css = getComputedStyle(el)
      g.clearRect(0, 0, W, H); g.fillStyle = css.getPropertyValue('--bg2').trim(); g.fillRect(0, 0, W, H)
      g.strokeStyle = css.getPropertyValue('--line').trim(); g.globalAlpha = .5
      for (let b = 0; b <= total; b += 4) { const x = b / total * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
      for (let i = 1; i < 4; i++) { const y = H * i / 4; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() }
      g.globalAlpha = 1
      if (clip) {
        const pts = [...clip.points].sort((a, b) => a.t - b.t)
        g.beginPath(); g.strokeStyle = css.getPropertyValue('--c3').trim(); g.lineWidth = 2
        pts.forEach((pt, i) => { const x = pt.t / total * W, y = H - pt.v * H; i ? g.lineTo(x, y) : g.moveTo(x, y) })
        g.stroke()
        g.fillStyle = css.getPropertyValue('--c3').trim()
        pts.forEach(pt => { g.beginPath(); g.arc(pt.t / total * W, H - pt.v * H, 4.5, 0, 6.283); g.fill() })
      }
      if (A.isPlaying('project', p.id)) {
        const x = A.position() / total * W
        g.strokeStyle = css.getPropertyValue('--c1').trim(); g.lineWidth = 2
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke()
      }
    })
    return () => { stop(); ro.disconnect() }
  }, [clip, total, p.id])
  const ensure = () => {
    if (clip) return clip
    const a = { id: uid('a'), trackId: tid, param, points: [{ t: 0, v: .3 }, { t: total, v: .7 }] }
    patch({ automation: [...p.automation, a] }); return a
  }
  const pos = e => { const r = ref.current.getBoundingClientRect(); return { t: clamp((e.clientX - r.left) / r.width * total, 0, total), v: clamp(1 - (e.clientY - r.top) / r.height, 0, 1) } }
  const down = e => {
    const a = ensure(), q = pos(e)
    const near = a.points.findIndex(pt => Math.abs(pt.t - q.t) < total * .02 && Math.abs(pt.v - q.v) < .08)
    if (near >= 0) drag.current = near
    else { const points = [...a.points, q].sort((x, y) => x.t - y.t); patch({ automation: p.automation.map(x => x.id === a.id ? { ...x, points } : x) }); drag.current = points.findIndex(pt => pt === q) }
    ref.current.setPointerCapture(e.pointerId)
  }
  const move = e => {
    if (drag.current === null || !clip) return
    const q = pos(e)
    const points = clip.points.map((pt, i) => i === drag.current ? q : pt).sort((a, b) => a.t - b.t)
    patch({ automation: p.automation.map(x => x.id === clip.id ? { ...x, points } : x) })
  }
  return <Panel title="Клипы автоматизации" right={<span className="tag">расширенная среда</span>}>
    <div className="auto-bar">
      <select className="inp sel" value={tid} onChange={e => setTid(e.target.value)}>{p.tracks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      <select className="inp sel" value={param} onChange={e => setParam(e.target.value)}>
        <option value="cutoff">Срез фильтра</option><option value="gain">Громкость</option>
      </select>
      <Btn size="sm" kind="gh" icon="plus" onClick={() => { ensure(); toast('Клип создан — тяните точки') }}>Создать клип</Btn>
      {clip && <Btn size="sm" kind="gh" icon="trash" onClick={() => patch({ automation: p.automation.filter(a => a.id !== clip.id) })}>Удалить клип</Btn>}
      <span className="hint">Клик добавляет точку, перетаскивание меняет кривую. Значение применяется к дорожке при воспроизведении.</span>
    </div>
    <canvas ref={ref} className="autocv" onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null }} />
  </Panel>
}