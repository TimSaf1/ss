import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  useDB, set, get, me, caps, uid, cl, cx, inst, INST, PACKS, DRUMS, SCALES, SCRU,
  GENRES, FXD, FXT, newFX, autoTargets, nn, blk, rng, seedOf, suggest, blankProject, mk
} from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Panel, Tabs, Field, Inp, Sel, Slider, Stepper, Toggle, Knob, Fader, Empty, toast, modal } from '../lib/ui'

const ROW = 22
const PPB = 74

export default function Studio() {
  const S = useDB()
  const u = me()
  const c = caps()
  const [params] = useSearchParams()
  const my = S.projects.filter(p => p.ownerId === u.id)
  const [pid, setPid] = useState(() => params.get('p') || my[0]?.id || null)

  useEffect(() => {
    const exists = get().projects.find(p => p.id === pid && p.ownerId === u.id)
    if (exists) return
    const np = blankProject(u.id)
    set(s => ({ ...s, projects: [np, ...s.projects] }))
    setPid(np.id)
  }, [])

  const P = S.projects.find(p => p.id === pid) || my[0]

  const [tab, setTab] = useState('roll')
  const [tool, setTool] = useState('draw')
  const [zoom, setZoom] = useState(1)
  const [sx, setSx] = useState(0)
  const [sy, setSy] = useState(0)
  const [selNote, setSelNote] = useState(null)
  const [activeTr, setActiveTr] = useState(P?.tracks[0]?.id)
  const [rec, setRec] = useState(false)
  const [autoTarget, setAutoTarget] = useState('track.gain')
  const [autoSel, setAutoSel] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const [dims, setDims] = useState({ w: 800, h: 420 })

  const cv = useRef(null)
  const wrap = useRef(null)
  const drag = useRef(null)
  const regDrag = useRef(null)
  const autoCv = useRef(null)
  const autoDrag = useRef(null)

  const patch = useCallback(pt => {
    set(s => ({ ...s, projects: s.projects.map(x => x.id === pid ? { ...x, ...pt, updatedAt: Date.now() } : x) }))
    if (P) A.updateProject({ ...P, ...pt })
  }, [pid, P])

  if (!P) return <div className="pin"><Empty text="Проект не загружается…" /></div>

  const tr = P.tracks.find(t => t.id === activeTr) || P.tracks[0]
  const isDrum = tr ? inst(tr.inst).kind === 'drum' : false
  const rows = isDrum ? 8 : 72
  const rowPitch = i => isDrum ? 36 + i : 95 - i
  const pitchRow = m => isDrum ? cl(m - 36, 0, 7) : cl(95 - m, 0, 71)
  const total = P.bars * 4
  const ppb = PPB * zoom
  const width = total * ppb
  const content = rows * ROW
  const maxSx = Math.max(0, width - dims.w)
  const maxSy = Math.max(0, content - dims.h)
  const frac = Math.min(1, dims.h / content)

  /* ---------- transport readout ---------- */
  useEffect(() => onTick(() => {
    const live = A.kind() === 'project'
    setPlaying(live && A.playing())
    setPos(live ? A.pos() / (60 / P.bpm) : 0)
  }), [P.bpm])

  /* ---------- canvas sizing ---------- */
  useEffect(() => {
    if (tab !== 'roll') return
    const el = wrap.current
    if (!el) return
    const fit = () => {
      const r = el.getBoundingClientRect()
      const w = Math.max(200, r.width - 13)
      const h = r.height || 420
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const canvas = cv.current
      if (!canvas) return
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = w + 'px'
      canvas.style.height = h + 'px'
      canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
      setDims(prev => (Math.abs(prev.w - w) > 1 || Math.abs(prev.h - h) > 1) ? { w, h } : prev)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [tab])

  /* ---------- piano roll paint ---------- */
  useEffect(() => {
    if (tab !== 'roll') return
    return onTick(() => {
      const canvas = cv.current
      if (!canvas) return
      const g = canvas.getContext('2d')
      const W = dims.w
      const H = dims.h
      const cs = getComputedStyle(canvas)
      const C = k => cs.getPropertyValue(k).trim()

      g.clearRect(0, 0, W, H)
      g.fillStyle = C('--bg2')
      g.fillRect(0, 0, W, H)

      const start = Math.floor(sy / ROW)
      const vis = Math.ceil(H / ROW) + 1
      for (let i = start; i < Math.min(rows, start + vis); i++) {
        const y = i * ROW - sy
        const dark = !isDrum && blk(rowPitch(i))
        g.fillStyle = dark ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.02)'
        g.fillRect(0, y, W, ROW)
        g.strokeStyle = C('--ln')
        g.globalAlpha = 0.35
        g.beginPath()
        g.moveTo(0, y + 0.5)
        g.lineTo(W, y + 0.5)
        g.stroke()
        g.globalAlpha = 1
      }

      const gridStep = P.snap ? 0.25 : 1
      for (let b = 0; b <= total; b += gridStep) {
        const x = b * ppb - sx
        if (x < -2 || x > W + 2) continue
        const major = b % 4 === 0
        g.strokeStyle = major ? C('--ln2') : C('--ln')
        if (P.snap) g.globalAlpha = major ? 0.9 : 0.4
        else g.globalAlpha = major ? 0.5 : 0
        g.lineWidth = major ? 1.4 : 1
        g.beginPath()
        g.moveTo(x + 0.5, 0)
        g.lineTo(x + 0.5, H)
        g.stroke()
      }
      g.globalAlpha = 1

      if (P.region) {
        const x1 = P.region.start * ppb - sx
        const x2 = P.region.end * ppb - sx
        g.fillStyle = C('--c6')
        g.globalAlpha = 0.12
        g.fillRect(x1, 0, x2 - x1, H)
        g.globalAlpha = 1
        g.strokeStyle = C('--c6')
        g.lineWidth = 2
        g.beginPath()
        g.moveTo(x1, 0); g.lineTo(x1, H)
        g.moveTo(x2, 0); g.lineTo(x2, H)
        g.stroke()
      }

      for (const t of P.tracks) {
        const col = C(inst(t.inst).hue)
        const active = t.id === activeTr
        for (const n of P.notes) {
          if (n.trackId !== t.id) continue
          const r = pitchRow(n.pitch)
          if (r < 0 || r >= rows) continue
          const x = n.t * ppb - sx
          const w = Math.max(6, n.len * ppb)
          const y = r * ROW - sy + 2
          if (x + w < 0 || x > W) continue
          if (y + ROW < 0 || y > H) continue
          g.globalAlpha = active ? 0.35 + n.vel * 0.65 : 0.16
          g.fillStyle = col
          g.beginPath()
          g.roundRect(x, y, w, ROW - 4, 4)
          g.fill()
          if (!active) continue
          g.globalAlpha = 1
          g.strokeStyle = selNote === n.id ? C('--tx') : col
          g.lineWidth = selNote === n.id ? 2 : 1
          g.beginPath()
          g.roundRect(x, y, w, ROW - 4, 4)
          g.stroke()
          g.fillStyle = 'rgba(255,255,255,.5)'
          g.fillRect(x + 2, y + ROW - 8, (w - 4) * n.vel, 2)
          if (selNote === n.id) {
            g.fillStyle = C('--tx')
            g.fillRect(x + w - 4, y + 3, 3, ROW - 10)
          }
        }
      }
      g.globalAlpha = 1

      for (const clip of P.clips || []) {
        const x = clip.t * ppb - sx
        const w = Math.max(24, clip.len * ppb)
        g.fillStyle = C('--c4')
        g.globalAlpha = 0.28
        g.fillRect(x, H - 28, w, 24)
        g.globalAlpha = 1
        g.strokeStyle = C('--c4')
        g.strokeRect(x, H - 28, w, 24)
        g.fillStyle = C('--tx')
        g.font = '600 10px JetBrains Mono, monospace'
        g.fillText(clip.name, x + 5, H - 12)
      }

      if (A.kind() === 'project' && A.playing()) {
        const x = A.pos() / (60 / P.bpm) * ppb - sx
        g.strokeStyle = C('--c1')
        g.lineWidth = 2
        g.shadowBlur = 12
        g.shadowColor = C('--c1')
        g.beginPath()
        g.moveTo(x, 0)
        g.lineTo(x, H)
        g.stroke()
        g.shadowBlur = 0
        g.fillStyle = C('--c1')
        g.beginPath()
        g.moveTo(x - 5, 0)
        g.lineTo(x + 5, 0)
        g.lineTo(x, 8)
        g.fill()
      }

      if (regDrag.current) {
        const a = Math.min(regDrag.current.a, regDrag.current.b)
        const b = Math.max(regDrag.current.a, regDrag.current.b)
        g.fillStyle = C('--c6')
        g.globalAlpha = 0.2
        g.fillRect(a * ppb - sx, 0, (b - a) * ppb, H)
        g.globalAlpha = 1
      }
    })
  }, [tab, P, sx, sy, zoom, selNote, activeTr, rows, isDrum, dims])

  /* ---------- pointer helpers ---------- */
  const toBeat = x => (x + sx) / ppb
  const snapB = b => P.snap ? Math.round(b * 4) / 4 : Math.max(0, b)

  const hitTest = (x, y) => {
    const b = toBeat(x)
    const r = Math.floor((y + sy) / ROW)
    const list = [...P.notes].reverse()
    for (const n of list) {
      if (n.trackId !== activeTr) continue
      if (pitchRow(n.pitch) !== r) continue
      if (b < n.t || b > n.t + n.len) continue
      const edge = b > n.t + n.len - Math.max(0.06, 6 / ppb)
      return { n, edge }
    }
    return null
  }

  const onDown = e => {
    const r = cv.current.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    cv.current.setPointerCapture(e.pointerId)

    if (tool === 'region') {
      const b = snapB(toBeat(x))
      regDrag.current = { a: b, b }
      return
    }
    const h = hitTest(x, y)
    if (h) {
      setSelNote(h.n.id)
      drag.current = { id: h.n.id, mode: h.edge ? 'resize' : 'move', x0: toBeat(x), t0: h.n.t, len0: h.n.len }
      A.blip(660, 0.04, 'sine', 0.05)
      return
    }
    if (tool === 'erase') { setSelNote(null); return }

    const row = cl(Math.floor((y + sy) / ROW), 0, rows - 1)
    const n = {
      id: uid('n'), trackId: activeTr, t: snapB(toBeat(x)),
      len: P.snap ? 0.25 : 0.5, pitch: rowPitch(row),
      vel: 0.85, fx: [], drive: 0.15, tone: 0.5
    }
    patch({ notes: [...P.notes, n] })
    setSelNote(n.id)
    A.note(n.pitch, tr)
  }

  const onMove = e => {
    const r = cv.current.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    if (regDrag.current) { regDrag.current.b = snapB(toBeat(x)); return }
    if (!drag.current) return
    const d = drag.current
    const b = toBeat(x)
    const notes = P.notes.map(n => {
      if (n.id !== d.id) return n
      if (d.mode === 'resize') {
        const raw = d.len0 + (b - d.x0)
        const min = P.snap ? 0.25 : 0.05
        return { ...n, len: Math.max(min, snapB(raw)) }
      }
      const row = cl(Math.floor((y + sy) / ROW), 0, rows - 1)
      return { ...n, t: Math.max(0, snapB(d.t0 + (b - d.x0))), pitch: rowPitch(row) }
    })
    patch({ notes })
  }

  const onUp = () => {
    if (regDrag.current) {
      const a = Math.min(regDrag.current.a, regDrag.current.b)
      const b = Math.max(regDrag.current.a, regDrag.current.b)
      regDrag.current = null
      if (b - a >= 0.5) {
        patch({ region: { start: a, end: b } })
        A.setRegion({ start: a, end: b })
        toast('Регион ' + a + '–' + b)
      }
    }
    drag.current = null
  }

  const onWheel = e => {
    e.preventDefault()
    if (e.shiftKey) setSx(cl(sx + e.deltaY, 0, maxSx))
    else setSy(cl(sy + e.deltaY, 0, maxSy))
  }

  const onContext = e => {
    e.preventDefault()
    const r = cv.current.getBoundingClientRect()
    const h = hitTest(e.clientX - r.left, e.clientY - r.top)
    if (!h) return
    patch({ notes: P.notes.filter(n => n.id !== h.n.id) })
    setSelNote(null)
  }

  const startVScroll = e => {
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const apply = ev => {
      const r = el.getBoundingClientRect()
      const ratio = (ev.clientY - r.top) / r.height
      setSy(cl(ratio * content - dims.h / 2, 0, maxSy))
    }
    apply(e)
    const mv = ev => { if (ev.buttons === 1) apply(ev) }
    const up = () => {
      el.removeEventListener('pointermove', mv)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
    el.addEventListener('pointermove', mv)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  const note = P.notes.find(n => n.id === selNote)
  const updNote = pt => patch({ notes: P.notes.map(n => n.id === selNote ? { ...n, ...pt } : n) })
  const dupNote = () => {
    if (!note) return
    const d = { ...note, id: uid('n'), t: note.t + note.len, fx: JSON.parse(JSON.stringify(note.fx || [])) }
    patch({ notes: [...P.notes, d] })
    setSelNote(d.id)
    toast('Нота скопирована со всеми настройками')
  }
  const setTrack = (id, pt) => patch({ tracks: P.tracks.map(t => t.id === id ? { ...t, ...pt } : t) })
  const fxModal = (list, apply, title) => modal(title, close => <FxChain initial={list} apply={l => { apply(l); close() }} />, true)

  /* ---------- keyboard ---------- */
  useEffect(() => {
    const k = e => {
      const tag = (e.target.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      const del = e.key === 'Delete' || e.key === 'Backspace'
      if (tab === 'roll' && del && selNote) {
        e.preventDefault()
        patch({ notes: P.notes.filter(n => n.id !== selNote) })
        setSelNote(null)
      }
      if (tab === 'roll' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selNote) {
        e.preventDefault()
        dupNote()
      }
      if (tab === 'auto' && del && autoSel != null) {
        e.preventDefault()
        delVertex()
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [tab, selNote, autoSel, P])

  /* ---------- publish / record ---------- */
  const energy = cl((P.notes.reduce((a, n) => a + n.vel, 0) / Math.max(1, P.notes.length)) * (P.bpm / 150), 0, 1)
  const sug = useMemo(() => suggest(P.bpm, energy, P.tracks.map(t => t.inst)), [P.bpm, energy, P.tracks.length])
  const publish = () => modal('Публикация трека', close => <PublishForm P={P} sug={sug} close={close} />, true)

  const doRec = async () => {
    if (rec) {
      try {
        const clip = await A.recStop()
        setRec(false)
        if (!clip) return
        let vt = P.tracks.find(t => t.kind === 'audio')
        if (!vt) {
          vt = {
            id: uid('k'), name: 'Вокал', kind: 'audio', inst: 'kgrand',
            gain: 0.9, pan: 0, mute: false, solo: false,
            params: { ...inst('kgrand').def }, fx: [newFX('compressor'), newFX('reverb')]
          }
          patch({ tracks: [...P.tracks, vt], clips: [...(P.clips || []), { ...clip, trackId: vt.id }] })
          toast('Создана отдельная аудио-дорожка «Вокал»')
        } else {
          patch({ clips: [...(P.clips || []), { ...clip, trackId: vt.id }] })
        }
        setActiveTr(vt.id)
        setTab('tracks')
      } catch (err) {
        setRec(false)
        toast('Запись: ' + err.message, { tone: 'bad' })
      }
      return
    }
    try {
      await A.rec()
      setRec(true)
      if (!(A.kind() === 'project' && A.playing())) A.playProject(P, { loop: true })
      toast('Идёт запись с микрофона')
    } catch (err) {
      toast('Микрофон: ' + err.message, { tone: 'bad' })
    }
  }

  /* ---------- automation ---------- */
  const clip = P.automation.find(a => a.trackId === activeTr && a.target === autoTarget)
  const targets = tr ? autoTargets(tr) : []
  useEffect(() => {
    if (!tr) return
    if (!targets.find(x => x.k === autoTarget)) setAutoTarget(targets[0]?.k || 'track.gain')
  }, [activeTr, tr?.fx?.length])

  const ensureClip = () => {
    if (clip) return clip
    const a = { id: uid('a'), trackId: activeTr, target: autoTarget, points: [{ t: 0, v: 0.3 }, { t: total, v: 0.7 }] }
    patch({ automation: [...P.automation, a] })
    return a
  }
  const delVertex = () => {
    if (!clip || autoSel == null) return
    patch({ automation: P.automation.map(x => x.id === clip.id ? { ...x, points: x.points.filter((_, j) => j !== autoSel) } : x) })
    setAutoSel(null)
    toast('Вершина удалена')
  }
  const autoPos = e => {
    const r = autoCv.current.getBoundingClientRect()
    const t = cl((e.clientX - r.left) / r.width * total, 0, total)
    const v = cl(1 - (e.clientY - r.top) / r.height, 0, 1)
    return { t, v }
  }

  useEffect(() => {
    if (tab !== 'auto') return
    return onTick(() => {
      const el = autoCv.current
      if (!el) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const r = el.getBoundingClientRect()
      if (el.width !== Math.round(r.width * dpr)) {
        el.width = Math.round(r.width * dpr)
        el.height = Math.round(r.height * dpr)
      }
      const g = el.getContext('2d')
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      const W = r.width
      const H = r.height
      const cs = getComputedStyle(el)
      g.clearRect(0, 0, W, H)
      g.fillStyle = cs.getPropertyValue('--bg2').trim()
      g.fillRect(0, 0, W, H)
      g.strokeStyle = cs.getPropertyValue('--ln').trim()
      g.globalAlpha = 0.5
      for (let b = 0; b <= total; b += 4) {
        const x = b / total * W
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke()
      }
      for (let i = 1; i < 4; i++) {
        const y = H * i / 4
        g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke()
      }
      g.globalAlpha = 1
      if (clip) {
        const pts = [...clip.points].sort((a, b) => a.t - b.t)
        g.beginPath()
        g.strokeStyle = cs.getPropertyValue('--c3').trim()
        g.lineWidth = 2
        pts.forEach((p, i) => {
          const x = p.t / total * W
          const y = H - p.v * H
          if (i) g.lineTo(x, y); else g.moveTo(x, y)
        })
        g.stroke()
        pts.forEach((p, i) => {
          g.fillStyle = i === autoSel ? cs.getPropertyValue('--tx').trim() : cs.getPropertyValue('--c3').trim()
          g.beginPath()
          g.arc(p.t / total * W, H - p.v * H, i === autoSel ? 6 : 4.5, 0, 6.283)
          g.fill()
        })
      }
      if (A.kind() === 'project' && A.playing()) {
        const x = A.pos() / (60 / P.bpm) / total * W
        g.strokeStyle = cs.getPropertyValue('--c1').trim()
        g.lineWidth = 2
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke()
      }
    })
  }, [tab, clip, autoSel, total, P.bpm])

  const autoDown = e => {
    const c2 = ensureClip()
    const q = autoPos(e)
    const near = c2.points.findIndex(p => Math.abs(p.t - q.t) < total * 0.022 && Math.abs(p.v - q.v) < 0.09)
    if (near >= 0) {
      setAutoSel(near)
      autoDrag.current = near
    } else {
      const np = [...c2.points, q].sort((a, b) => a.t - b.t)
      patch({ automation: P.automation.map(x => x.id === c2.id ? { ...x, points: np } : x) })
      const idx = np.findIndex(p => p === q)
      setAutoSel(idx)
      autoDrag.current = idx
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const autoMove = e => {
    if (autoDrag.current == null || !clip) return
    const q = autoPos(e)
    const np = clip.points.map((p, i) => i === autoDrag.current ? q : p).sort((a, b) => a.t - b.t)
    patch({ automation: P.automation.map(x => x.id === clip.id ? { ...x, points: np } : x) })
    const idx = np.findIndex(p => p === q)
    setAutoSel(idx)
    autoDrag.current = idx
  }
  const autoDbl = e => {
    const c2 = ensureClip()
    const q = autoPos(e)
    const np = [...c2.points, q].sort((a, b) => a.t - b.t)
    patch({ automation: P.automation.map(x => x.id === c2.id ? { ...x, points: np } : x) })
    setAutoSel(np.findIndex(p => p === q))
    toast('Вершина добавлена')
  }
  const autoContext = e => {
    e.preventDefault()
    if (!clip) return
    const q = autoPos(e)
    const i = clip.points.findIndex(p => Math.abs(p.t - q.t) < total * 0.03 && Math.abs(p.v - q.v) < 0.1)
    if (i < 0) return
    patch({ automation: P.automation.map(x => x.id === clip.id ? { ...x, points: x.points.filter((_, j) => j !== i) } : x) })
    setAutoSel(null)
    toast('Вершина удалена')
  }

  /* ---------- visible key rows ---------- */
  const keyRows = []
  if (tab === 'roll') {
    const start = Math.floor(sy / ROW)
    const vis = Math.ceil(dims.h / ROW) + 1
    for (let i = start; i < Math.min(rows, start + vis); i++) {
      const m = rowPitch(i)
      keyRows.push(
        <button
          key={i}
          className={cx('keyrow', !isDrum && blk(m) && 'bl')}
          style={{ height: ROW }}
          title={'Прослушать ' + nn(m)}
          onClick={() => A.note(m, tr)}
        >{isDrum ? DRUMS[i] : nn(m)}</button>
      )
    }
  }

  const fillTrack = () => {
    const r = rng(Date.now() % 9999)
    const sc = SCALES[P.scale]
    const ns = Array.from({ length: 16 }, (_, i) => ({
      id: uid('n'), trackId: activeTr, t: i * 0.5,
      len: isDrum ? 0.25 : (r() < 0.3 ? 0.75 : 0.5),
      pitch: isDrum ? 36 + [0, 1, 2, 3][Math.floor(r() * 4)] : 60 + P.root + sc[Math.floor(r() * sc.length)],
      vel: 0.6 + r() * 0.4, fx: [], drive: 0.15, tone: 0.5
    }))
    patch({ notes: [...P.notes.filter(n => n.trackId !== activeTr), ...ns] })
    toast('Паттерн сгенерирован')
  }

  const addInstrument = i => {
    const nt = {
      id: uid('k'), name: i.name, kind: 'inst', inst: i.id,
      gain: 0.8, pan: 0, mute: false, solo: false, params: { ...i.def }, fx: []
    }
    patch({ tracks: [...P.tracks, nt] })
    setActiveTr(nt.id)
    toast('Добавлено: ' + i.name)
  }

  return (
    <div className="pin">
      <header className="eh">
        <div>
          <span className="ek">студия</span>
          <input className="projname" value={P.name} aria-label="Название проекта" onChange={e => patch({ name: e.target.value })} />
        </div>
        <div className="etools">
          <Sel value={pid} onChange={v => {
            setPid(v)
            A.stop()
            const next = get().projects.find(p => p.id === v)
            setActiveTr(next?.tracks[0]?.id)
            setSelNote(null)
          }} opts={my.map(x => [x.id, x.name])} />
          <Btn icon="plus" kind="gh" size="sm" onClick={() => {
            const np = blankProject(u.id, 'Проект ' + (my.length + 1))
            set(s => ({ ...s, projects: [np, ...s.projects] }))
            setPid(np.id)
            setActiveTr(np.tracks[0].id)
            toast('Создан новый проект')
          }}>Новый</Btn>
          <Btn kind={playing ? 'pri' : ''} icon={playing ? 'pause' : 'play'} onClick={() => {
            if (A.kind() === 'project' && A.playing()) A.pause()
            else A.playProject(P)
          }}>{playing ? 'Пауза' : 'Играть'}</Btn>
          <Btn icon="stop" kind="gh" size="sm" title="Стоп" onClick={() => A.stop()} />
          <Btn icon="mic" kind={rec ? 'pri' : 'gh'} size="sm" onClick={doRec}>{rec ? 'Стоп-запись' : 'Запись'}</Btn>
          <Btn icon="up" kind="pri" size="sm" onClick={publish}>Опубликовать</Btn>
        </div>
      </header>

      <div className="scrub">
        <input
          type="range" min={0} max={total} step={0.05} value={pos}
          style={{ '--p': (pos / total * 100) + '%' }}
          aria-label="Каретка проекта"
          onChange={e => {
            const v = parseFloat(e.target.value)
            A.seek(v * 60 / P.bpm)
            const view = dims.w / ppb
            if (v < sx / ppb || v > sx / ppb + view - 1) setSx(Math.max(0, v * ppb - dims.w / 2))
          }}
        />
      </div>

      <div className="dawbar">
        <Stepper label="Темп" value={P.bpm} min={20} max={300} unit="BPM" onChange={v => patch({ bpm: v })} />
        <Stepper label="Тактов" value={P.bars} min={1} max={512} w={124} onChange={v => patch({ bars: v })} />
        <Btn icon="plus" kind="gh" size="sm" onClick={() => patch({ bars: P.bars + 4 })}>+4 такта</Btn>
        <Toggle label="Магнит" on={P.snap} onChange={v => { patch({ snap: v }); toast(v ? 'Магнит 1/16 включён' : 'Свободное рисование') }} />
        <Toggle label="Зациклить" on={P.loop} onChange={v => { patch({ loop: v }); A.setLoop(v) }} />
        <div className="tools">
          {[['draw', 'edit', 'Рисовать'], ['select', 'grid', 'Выбрать'], ['region', 'region', 'Регион'], ['erase', 'scissors', 'Стереть']].map(([k, ic, l]) => (
            <button key={k} className={cx('tool', tool === k && 'on')} title={l} onClick={() => { A.click(); setTool(k) }}>
              <I n={ic} s={16} /><span>{l}</span>
            </button>
          ))}
        </div>
        <Slider label="Масштаб" value={zoom} min={0.35} max={3} step={0.05} unit="×" w={108} onChange={setZoom} />
        <Sel value={P.scale} onChange={v => patch({ scale: v })} opts={Object.entries(SCRU)} />
        {P.region && (
          <Btn icon="close" kind="gh" size="sm" onClick={() => { patch({ region: null }); A.setRegion(null) }}>
            Снять регион {P.region.start}–{P.region.end}
          </Btn>
        )}
        <div className="grow" />
        <span className="mono sub">{pos.toFixed(2)} / {total} долей</span>
      </div>

      <Tabs
        items={[['roll', 'Пиано-ролл'], ['mix', 'Микшер и инструменты'], ['auto', 'Автоматизация'], ['tracks', 'Дорожки'], ['lib', 'Паки инструментов']]}
        value={tab} onChange={setTab}
      />

      {tab === 'roll' && (
        <section className="panel roll">
          <header className="rollh">
            <Sel value={activeTr} onChange={v => { setActiveTr(v); setSy(0) }} opts={P.tracks.map(t => [t.id, t.name])} />
            <Sel value={tr?.inst} onChange={v => {
              setTrack(activeTr, { inst: v, params: { ...inst(v).def } })
              setSy(0)
              toast('Инструмент: ' + inst(v).name)
            }} opts={INST.map(i => [i.id, i.packName + ' · ' + i.name])} />
            <span className="tag">{isDrum ? 'драм-машина' : 'синтезатор'}</span>
            <div className="grow" />
            <Btn icon="bolt" kind="gh" size="sm" onClick={() => fxModal(tr.fx || [], l => setTrack(activeTr, { fx: l }), 'FX дорожки · ' + tr.name)}>
              FX дорожки · {tr.fx?.length || 0}
            </Btn>
            <Btn icon="dice" kind="gh" size="sm" onClick={fillTrack}>Заполнить</Btn>
          </header>

          <div className="rollb">
            <div className="keys" style={{ paddingTop: Math.floor(sy / ROW) * ROW - sy }}>{keyRows}</div>
            <div className="rollc" ref={wrap}>
              <canvas
                ref={cv}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                onContextMenu={onContext}
                onWheel={onWheel}
              />
              {maxSy > 0 && (
                <div className="vsc" onPointerDown={startVScroll}>
                  <div className="vth" style={{ height: frac * 100 + '%', top: sy / maxSy * (100 - frac * 100) + '%' }} />
                </div>
              )}
            </div>
          </div>

          <div className="rollf">
            <input type="range" min={0} max={maxSx} step={1} value={sx} aria-label="Прокрутка проекта" onChange={e => setSx(parseFloat(e.target.value))} />
            <span className="mono sub">{P.notes.length} нот · {P.tracks.length} дорожек · {P.snap ? 'магнит 1/16' : 'свободное рисование'}</span>
          </div>

          {note && (
            <div className="nprops">
              <b className="npt">Нота {isDrum ? DRUMS[cl(note.pitch - 36, 0, 7)] : nn(note.pitch)}</b>
              <Slider label="Velocity" value={note.vel} min={0.05} max={1} step={0.01} w={104} onChange={v => updNote({ vel: v })} />
              <Stepper label="Высота" value={note.pitch} min={24} max={107} w={104} onChange={v => updNote({ pitch: v })} />
              <Slider label="Длина" value={note.len} min={0.05} max={8} step={0.05} unit=" д." w={104} onChange={v => updNote({ len: v })} />
              <Slider label="Позиция" value={note.t} min={0} max={total} step={0.05} w={104} onChange={v => updNote({ t: v })} />
              <Slider label="Drive" value={note.drive ?? 0} min={0} max={1} step={0.01} w={96} onChange={v => updNote({ drive: v })} />
              <Slider label="Tone" value={note.tone ?? 0.5} min={0} max={1} step={0.01} w={96} onChange={v => updNote({ tone: v })} />
              <Btn icon="bolt" kind="gh" size="sm" onClick={() => fxModal(note.fx || [], l => updNote({ fx: l }), 'FX звука')}>
                FX звука · {note.fx?.length || 0}
              </Btn>
              <Btn icon="copy" kind="gh" size="sm" onClick={dupNote}>Дублировать</Btn>
              <Btn icon="trash" kind="gh" size="sm" title="Удалить" onClick={() => { patch({ notes: P.notes.filter(n => n.id !== selNote) }); setSelNote(null) }} />
            </div>
          )}

          <p className="hint" style={{ padding: '10px 13px' }}>
            Клик по левой клавише — мгновенное прослушивание тона. Колесо — вертикальная прокрутка, Shift+колесо — горизонтальная.
            Магнит выключен — ноты двигаются и тянутся свободно.
          </p>
        </section>
      )}

      {tab === 'mix' && (
        <div className="mixg">
          <Panel title="Микшер">
            <div className="strips">
              {P.tracks.map(t => (
                <div key={t.id} className={cx('strip', activeTr === t.id && 'on')} style={{ '--kc': `var(${inst(t.inst).hue})` }} onClick={() => setActiveTr(t.id)}>
                  <span className="stripn">{t.name}</span>
                  <Knob label="Пан" value={t.pan} min={-1} max={1} size={38} color={`var(${inst(t.inst).hue})`} onChange={v => setTrack(t.id, { pan: v })} />
                  <Fader value={t.gain} onChange={v => setTrack(t.id, { gain: v })} height={108} color={`var(${inst(t.inst).hue})`} />
                  <div className="stripb">
                    <button className={cx('mini', t.mute && 'on')} onClick={e => { e.stopPropagation(); setTrack(t.id, { mute: !t.mute }) }}>M</button>
                    <button className={cx('mini', t.solo && 'on')} onClick={e => { e.stopPropagation(); setTrack(t.id, { solo: !t.solo }) }}>S</button>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          {tr && (
            <Panel title={'Инструмент · ' + inst(tr.inst).name}>
              <div className="instrack">
                <FilterViz cutoff={tr.params.cutoff || 3000} res={tr.params.res || 1} />
                <div className="knobs">
                  {Object.entries(tr.params).filter(([, v]) => typeof v === 'number').map(([k, v]) => {
                    const R = { cutoff: [120, 16000], res: [0.5, 18], atk: [0.001, 0.8], dec: [0.03, 2.5], det: [0, 40], drive: [0, 1], tune: [0.5, 1.6], decay: [0.3, 2.5], snap: [0, 1], oct: [-3, 3] }
                    const range = R[k] || [0, 1]
                    return <Knob key={k} label={k} value={v} min={range[0]} max={range[1]} size={52} onChange={nv => setTrack(tr.id, { params: { ...tr.params, [k]: nv } })} />
                  })}
                </div>
                {tr.kind === 'inst' && inst(tr.inst).kind === 'synth' && (
                  <Field label="Форма волны">
                    <Sel value={tr.params.wave} onChange={v => setTrack(tr.id, { params: { ...tr.params, wave: v } })}
                      opts={[['sine', 'Синус'], ['triangle', 'Треугольник'], ['sawtooth', 'Пила'], ['square', 'Квадрат']]} />
                  </Field>
                )}
                <Spectrum />
                <Btn icon="bolt" kind="gh" size="sm" onClick={() => fxModal(tr.fx || [], l => setTrack(tr.id, { fx: l }), 'FX дорожки · ' + tr.name)}>
                  Цепочка эффектов · {tr.fx?.length || 0}
                </Btn>
              </div>
            </Panel>
          )}
        </div>
      )}

      {tab === 'auto' && (
        <Panel title="Клипы автоматизации" right={<span className="tag">{c.full ? 'расширенная среда' : 'базовый просмотр'}</span>}>
          <div className="dawbar" style={{ marginBottom: 12 }}>
            <Sel value={activeTr} onChange={v => { setActiveTr(v); setAutoSel(null) }} opts={P.tracks.map(t => [t.id, t.name])} />
            <Sel value={autoTarget} onChange={v => { setAutoTarget(v); setAutoSel(null) }} opts={targets.map(x => [x.k, x.l])} />
            <Btn icon="plus" kind="gh" size="sm" onClick={() => { ensureClip(); toast('Клип создан — тяните вершины') }}>Создать клип</Btn>
            {clip && <Btn icon="trash" kind="gh" size="sm" onClick={() => { patch({ automation: P.automation.filter(a => a.id !== clip.id) }); setAutoSel(null) }}>Удалить клип</Btn>}
          </div>
          <canvas
            ref={autoCv} className="autocv"
            onPointerDown={autoDown}
            onPointerMove={autoMove}
            onPointerUp={() => { autoDrag.current = null }}
            onDoubleClick={autoDbl}
            onContextMenu={autoContext}
          />
          <p className="hint" style={{ marginTop: 10 }}>
            Клик — выбрать или добавить вершину · Delete или правый клик — удалить · двойной клик по линии — новая вершина.
            Автоматизация доступна для инструмента целиком и для каждого параметра каждого эффекта в цепочке.
          </p>
        </Panel>
      )}

      {tab === 'tracks' && (
        <>
          <Panel title="Дорожки проекта">
            <div className="tlist">
              {P.tracks.map(t => {
                const clipCount = (P.clips || []).filter(x => x.trackId === t.id).length
                return (
                  <div key={t.id} className={cx('trow', activeTr === t.id && 'on')} style={{ '--kc': `var(${inst(t.inst).hue})` }}>
                    <input className="inp tname" value={t.name} onChange={e => setTrack(t.id, { name: e.target.value })} />
                    {t.kind === 'audio'
                      ? <span className="tag">аудио-дорожка</span>
                      : <Sel value={t.inst} onChange={v => setTrack(t.id, { inst: v, params: { ...inst(v).def } })} opts={INST.map(i => [i.id, i.packName + ' · ' + i.name])} />}
                    <span className="mono sub">
                      {P.notes.filter(n => n.trackId === t.id).length} нот{clipCount ? ' · ' + clipCount + ' клипов' : ''}
                    </span>
                    <div className="grow" />
                    <Btn kind="gh" size="sm" onClick={() => { setActiveTr(t.id); setTab('roll') }}>В ролл</Btn>
                    <Btn icon="bolt" kind="gh" size="sm" onClick={() => fxModal(t.fx || [], l => setTrack(t.id, { fx: l }), 'FX · ' + t.name)}>FX · {t.fx?.length || 0}</Btn>
                    <Btn icon="copy" kind="gh" size="sm" title="Дублировать" onClick={() => {
                      const nt = { ...t, id: uid('k'), name: t.name + ' копия', params: { ...t.params }, fx: JSON.parse(JSON.stringify(t.fx || [])) }
                      const copied = P.notes.filter(n => n.trackId === t.id).map(n => ({ ...n, id: uid('n'), trackId: nt.id }))
                      patch({ tracks: [...P.tracks, nt], notes: [...P.notes, ...copied] })
                      toast('Дорожка дублирована')
                    }} />
                    <Btn icon="reset" kind="gh" size="sm" title="Очистить" onClick={() => {
                      patch({ notes: P.notes.filter(n => n.trackId !== t.id), clips: (P.clips || []).filter(x => x.trackId !== t.id) })
                      toast('Дорожка очищена')
                    }} />
                    <Btn icon="trash" kind="gh" size="sm" title="Удалить" onClick={() => {
                      patch({
                        tracks: P.tracks.filter(x => x.id !== t.id),
                        notes: P.notes.filter(n => n.trackId !== t.id),
                        clips: (P.clips || []).filter(x => x.trackId !== t.id),
                        automation: P.automation.filter(a => a.trackId !== t.id)
                      })
                      if (activeTr === t.id) setActiveTr(P.tracks.find(x => x.id !== t.id)?.id)
                      toast('Дорожка удалена')
                    }} />
                  </div>
                )
              })}
            </div>
            <div style={{ marginTop: 14 }}>
              <span className="ctl-l">Добавить инструмент</span>
              <div className="chips">
                {INST.map(i => (
                  <button key={i.id} className="chip" style={{ '--e1': `var(${i.hue})` }} onClick={() => addInstrument(i)}>
                    <I n="plus" s={13} />{i.name}
                  </button>
                ))}
              </div>
            </div>
          </Panel>

          {(P.clips || []).length > 0 && (
            <Panel title="Аудио-клипы">
              <div className="tlist">
                {P.clips.map(cl2 => {
                  const maxOffset = Math.max(0.1, (cl2.buf?.duration || 3) - 0.1)
                  return (
                    <div className="trow" key={cl2.id}>
                      <span className="tag">аудио</span><b>{cl2.name}</b>
                      <Slider label="Позиция" value={cl2.t} min={0} max={total} step={0.05} unit=" д." w={130}
                        onChange={v => patch({ clips: P.clips.map(x => x.id === cl2.id ? { ...x, t: v } : x) })} />
                      <Slider label="Обрезка" value={cl2.offset || 0} min={0} max={maxOffset} step={0.01} unit="с" w={120}
                        onChange={v => patch({ clips: P.clips.map(x => x.id === cl2.id ? { ...x, offset: v } : x) })} />
                      <Slider label="Скорость" value={cl2.rate || 1} min={0.25} max={2} step={0.01} unit="×" w={110}
                        onChange={v => patch({ clips: P.clips.map(x => x.id === cl2.id ? { ...x, rate: v } : x) })} />
                      <Btn icon="trash" kind="gh" size="sm" onClick={() => patch({ clips: P.clips.filter(x => x.id !== cl2.id) })} />
                    </div>
                  )
                })}
              </div>
            </Panel>
          )}
        </>
      )}

      {tab === 'lib' && (
        <Panel title="Библиотека инструментов" right={<span className="sub">{INST.length} инструментов в {PACKS.length} паках</span>}>
          <div className="packgrid">
            {PACKS.map(pk => (
              <div className="pack" key={pk.id} style={{ '--kc': `var(${pk.hue})` }}>
                <h4>{pk.name}</h4>
                <div className="packlist">
                  {pk.items.map(([id, nm, kind, def]) => (
                    <div className="packrow" key={id}>
                      <span className="grow"><b>{nm}</b><span className="sub">{kind === 'drum' ? 'драм-машина' : 'синтезатор'}</span></span>
                      <Btn icon="play" kind="gh" size="sm" title="Прослушать" onClick={() => {
                        if (kind === 'drum') {
                          for (let i = 0; i < 4; i++) setTimeout(() => A.note(36 + i * 2, { inst: id, params: def }), i * 140)
                        } else {
                          [60, 64, 67].forEach((m, i) => setTimeout(() => A.note(m, { inst: id, params: def }), i * 160))
                        }
                      }} />
                      <Btn icon="plus" kind="gh" size="sm" title="Добавить дорожку" onClick={() => {
                        const nt = { id: uid('k'), name: nm, kind: 'inst', inst: id, gain: 0.8, pan: 0, mute: false, solo: false, params: { ...def }, fx: [] }
                        patch({ tracks: [...P.tracks, nt] })
                        setActiveTr(nt.id)
                        toast('Дорожка добавлена: ' + nm)
                      }} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  )
}

function FxChain({ initial, apply }) {
  const [arr, setArr] = useState(() => JSON.parse(JSON.stringify(initial)))
  const upd = (i, pt) => setArr(arr.map((f, j) => j === i ? { ...f, ...pt } : f))
  const swap = (i, j) => { const a = [...arr]; const t = a[i]; a[i] = a[j]; a[j] = t; setArr(a) }
  return (
    <div>
      <div className="fxlist">
        {arr.map((f, i) => {
          const D = FXD[f.type]
          return (
            <div className={cx('fxrow', !f.on && 'off')} key={f.id} style={{ '--kc': `var(${D.h})` }}>
              <span className="nm">{i + 1}. {D.n}</span>
              <Toggle label="" on={f.on} onChange={v => upd(i, { on: v })} />
              <Btn icon="arrowUp" kind="gh" size="sm" title="Выше" disabled={i === 0} onClick={() => swap(i, i - 1)} />
              <Btn icon="arrowDn" kind="gh" size="sm" title="Ниже" disabled={i === arr.length - 1} onClick={() => swap(i, i + 1)} />
              <Btn icon="trash" kind="gh" size="sm" title="Удалить" onClick={() => setArr(arr.filter((_, j) => j !== i))} />
              <div className="fxparams">
                {Object.entries(D.p).map(([k, spec]) => {
                  const mn = spec[0], mx = spec[1], un = spec[3]
                  return (
                    <Slider key={k} label={k} value={f.params[k]} min={mn} max={mx}
                      step={(mx - mn) / 200} unit={un} w={104}
                      onChange={v => upd(i, { params: { ...f.params, [k]: v } })} />
                  )
                })}
              </div>
            </div>
          )
        })}
        {!arr.length && <Empty text="Эффектов нет. Добавьте из списка ниже." />}
      </div>
      <div style={{ marginTop: 12 }}>
        <span className="ctl-l">Добавить эффект</span>
        <div className="chips">
          {FXT.map(t => (
            <button key={t} className="chip" style={{ '--e1': `var(${FXD[t].h})` }} onClick={() => setArr([...arr, newFX(t)])}>
              <I n="plus" s={13} />{FXD[t].n}
            </button>
          ))}
        </div>
      </div>
      <div className="chips" style={{ marginTop: 14 }}>
        <Btn kind="pri" icon="check" onClick={() => { apply(arr); toast('Цепочка эффектов применена') }}>Применить</Btn>
      </div>
    </div>
  )
}

function PublishForm({ P, sug, close }) {
  const u = me()
  const [name, setName] = useState(P.name)
  const [genre, setGenre] = useState(P.genre)
  const [recent, setRecent] = useState(false)
  const [busy, setBusy] = useState(false)
  const energy = cl((P.notes.reduce((a, n) => a + n.vel, 0) / Math.max(1, P.notes.length)) * (P.bpm / 150), 0, 1)

  const run = async downloadOnly => {
    if (!name.trim()) { toast('Название трека обязательно', { tone: 'warn' }); return }
    if (!P.notes.length && !(P.clips || []).length) { toast('В проекте нет нот — нечего публиковать', { tone: 'warn' }); return }
    setBusy(true)
    try {
      const r = await A.renderProject(P)
      if (downloadOnly) {
        A.download(A.wav(r.buf), name.replace(/\s+/g, '-') + '.wav')
        toast('WAV выгружен')
        setBusy(false)
        return
      }
      const snapshot = { ...P, clips: (P.clips || []).map(c2 => ({ ...c2, buf: null })) }
      const track = {
        id: uid('t'), ownerId: u.id, projectId: P.id, name: name.trim(), genre: genre || sug[0],
        bpm: P.bpm, bars: P.bars, seed: seedOf(P.id + name), scale: P.scale, root: P.root, energy,
        snap: JSON.parse(JSON.stringify(snapshot)), peaks: r.peaks, duration: r.duration, bouncedAt: Date.now(),
        likes: [], createdAt: Date.now(), plays: { [mk()]: 0 }, recent, region: null
      }
      set(s => ({ ...s, tracks: [track, ...s.tracks] }))
      close()
      toast('«' + track.name + '» отрендерен со всеми эффектами и опубликован в профиль' + (recent ? ' и в «Недавние биты»' : ''))
    } catch (err) {
      setBusy(false)
      toast('Рендер: ' + err.message, { tone: 'bad' })
    }
  }

  return (
    <div className="form">
      <Field label="Название трека"><Inp value={name} maxLength={40} onChange={e => setName(e.target.value)} /></Field>
      <div>
        <span className="ctl-l">Подобрано по темпу {P.bpm}, агрессивности {Math.round(energy * 100)}% и инструментам</span>
        <div className="chips">
          {sug.map(g => <button key={g} className={cx('chip', genre === g && 'on')} onClick={() => setGenre(g)}>{g}</button>)}
        </div>
      </div>
      <Field label={'Жанр · ' + GENRES.length + ' вариантов'}>
        <>
          <input className="inp" list="glist" value={genre} onChange={e => setGenre(e.target.value)} placeholder="Начните вводить…" />
          <datalist id="glist">{GENRES.map(g => <option key={g} value={g} />)}</datalist>
        </>
      </Field>
      <div className="pubnote">
        <p className="hint">Трек всегда попадает в «Мои биты/треки» вашего профиля. В ленту он не публикуется автоматически.</p>
        <Toggle label="Также показать в секции «Недавние биты»" on={recent} onChange={setRecent} />
      </div>
      {busy && (
        <div className="rendering">
          <span className="tag">офлайн-рендер…</span>
          <div className="meter" style={{ flex: 1 }}><i style={{ width: '70%' }} /></div>
        </div>
      )}
      <div className="chips">
        <Btn kind="pri" icon="up" disabled={busy} onClick={() => run(false)}>{busy ? 'Рендерим…' : 'Отрендерить и опубликовать'}</Btn>
        <Btn kind="gh" icon="down" disabled={busy} onClick={() => run(true)}>Скачать WAV</Btn>
      </div>
    </div>
  )
}

function FilterViz({ cutoff, res }) {
  const ref = useRef(null)
  useEffect(() => onTick(() => {
    const el = ref.current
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
    g.fillStyle = cs.getPropertyValue('--bg2').trim()
    g.fillRect(0, 0, W, H)
    g.strokeStyle = cs.getPropertyValue('--ln').trim()
    g.globalAlpha = 0.5
    for (let i = 1; i < 6; i++) {
      const x = W * i / 6
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke()
    }
    g.globalAlpha = 1
    g.beginPath()
    g.strokeStyle = cs.getPropertyValue('--c2').trim()
    g.lineWidth = 2
    for (let x = 0; x <= W; x++) {
      const f = 20 * Math.pow(1000, x / W)
      const rr = f / cutoff
      const denom = Math.pow(1 - rr * rr, 2) + Math.pow(rr / Math.max(0.5, res), 2)
      const mag = 1 / Math.sqrt(denom)
      const db = 20 * Math.log10(Math.min(3, mag)) + 26
      const y = H - 10 - Math.min(H - 16, db * (H / 46))
      if (x) g.lineTo(x, y); else g.moveTo(x, y)
    }
    g.stroke()
    const fx = Math.log2(cutoff / 20) / Math.log2(1000) * W
    g.strokeStyle = cs.getPropertyValue('--c1').trim()
    g.setLineDash([4, 4])
    g.beginPath(); g.moveTo(fx, 0); g.lineTo(fx, H); g.stroke()
    g.setLineDash([])
    g.fillStyle = cs.getPropertyValue('--tx3').trim()
    g.font = '600 9px JetBrains Mono, monospace'
    g.fillText('20Гц', 4, H - 4)
    g.fillText('20кГц', W - 36, H - 4)
    g.fillText(Math.round(cutoff) + 'Гц', cl(fx + 4, 4, W - 52), 12)
  }), [cutoff, res])
  return <canvas ref={ref} className="viz" />
}

function Spectrum() {
  const ref = useRef(null)
  useEffect(() => {
    const buf = new Uint8Array(1024)
    return onTick(() => {
      const el = ref.current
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
      const an = A.analyser()
      if (an) an.getByteFrequencyData(buf)
      const n = 48, bw = W / n
      for (let i = 0; i < n; i++) {
        const v = an && A.playing() ? buf[i * 4] / 255 : 0
        const hh = Math.max(2, v * H)
        g.fillStyle = cs.getPropertyValue('--c' + (i % 8 + 1)).trim()
        g.globalAlpha = 0.3 + v * 0.7
        g.fillRect(i * bw + 1, H - hh, bw - 2, hh)
      }
      g.globalAlpha = 1
    })
  }, [])
  return <canvas ref={ref} className="viz" />
}