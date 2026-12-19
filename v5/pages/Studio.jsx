import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  useDB, set, get, me, caps, uid, cl, cx, inst, INST, PACKS, DRUMS, SCALES, SCRU,
  GENRES, FXD, FXT, newFX, autoTargets, nn, blk, rng, seedOf, suggest, blankProject, mk
} from '../lib/core'
import { preloadKits, kitReady, bundledList, categoryOf, decodeFile, previewFile } from '../lib/samples'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Panel, Tabs, Field, Inp, Sel, Slider, Stepper, Toggle, Knob, Fader, Empty, Search, toast, modal } from '../lib/ui'

const ROW = 22
const PPB = 74
const AUDIO_LANES = 12
const VOCAL_CAT = 'Вокал'
const energyOf = p => cl((p.notes.reduce((a, n) => a + n.vel, 0) / Math.max(1, p.notes.length)) * (p.bpm / 150), 0, 1)
const viewOf = t => (t && t.view) ? { hidden: !!t.view.hidden, ghost: cl(Number.isFinite(t.view.ghost) ? t.view.ghost : 0.35, 0.05, 1) } : { hidden: false, ghost: 0.35 }
const peaks120 = buf => {
  const d = buf.getChannelData(0), step = Math.floor(d.length / 120) || 1, out = []
  for (let i = 0; i < 120; i++) { let mx = 0; for (let j = 0; j < step; j += 4) mx = Math.max(mx, Math.abs(d[i * step + j] || 0)); out.push(Math.min(1, mx)) }
  return out
}
const blobToDataUrl = b => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(b) })
const freeRow = (clips, t, len) => {
  for (let r = 0; r < AUDIO_LANES; r++) {
    if (!clips.some(c => (c.row ?? 4) === r && t < c.t + c.len && t + len > c.t)) return r
  }
  return clips.length % AUDIO_LANES
}

/* ══════════ ЛЁГКАЯ СТУДИЯ: СЕТКА-СЕПКВЕНСОР ══════════ */
const PITCH_OPTS = Array.from({ length: 25 }, (_, i) => [String(48 + i), nn(48 + i)])

function TrackPicker({ onPick }) {
  const [q, setQ] = useState('')
  const sources = useMemo(() => {
    const out = []
    PACKS.forEach(pk => pk.items.forEach(([id, nm, kind]) => {
      if (kind === 'drum') DRUMS.forEach((d, i) => out.push({ key: id + ':' + i, label: nm + ' · ' + d, instId: id, kind: 'drum', pad: i }))
      else out.push({ key: id, label: nm, instId: id, kind: 'synth', pad: 0 })
    }))
    return out
  }, [])
  const list = sources.filter(s => !q || s.label.toLowerCase().includes(q.toLowerCase()))
  return <div>
    <Search ph="Поиск звука (пак, пэд, синт)" value={q} onInput={setQ} />
    <div className="picklist" style={{ marginTop: 10, maxHeight: 320 }}>
      {list.slice(0, 90).map(s => (
        <button key={s.key} className="pick" onClick={() => onPick(s)}>
          <span className="grow"><b>{s.label}</b><span className="sub">{s.kind === 'drum' ? 'пэд ударных' : 'синтезатор · тональность в ряду'}</span></span>
          <I n="plus" s={15} />
        </button>
      ))}
      {!list.length && <Empty text="Ничего не найдено." />}
    </div>
  </div>
}

function LightStudio({ onSwitch }) {
  const S = useDB(), u = me()
  const [bars, setBars] = useState(2)
  const [bpm, setBpm] = useState(110)
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState(-1)
  const [startStep, setStartStep] = useState(0)
  const [tracks, setTracks] = useState(() => [
    { id: uid('sq'), name: 'Бочка', kind: 'drum', instId: 'd909', pad: 0, pitch: 60, vol: 0.95, mute: false, fx: [], cells: Array(32).fill(false).map((_, i) => i % 8 === 0) },
    { id: uid('sq'), name: 'Малый', kind: 'drum', instId: 'd909', pad: 1, pitch: 60, vol: 0.85, mute: false, fx: [], cells: Array(32).fill(false).map((_, i) => i % 8 === 4) },
    { id: uid('sq'), name: 'Хэт', kind: 'drum', instId: 'd909', pad: 2, pitch: 60, vol: 0.7, mute: false, fx: [], cells: Array(32).fill(false).map((_, i) => i % 4 === 2) },
    { id: uid('sq'), name: 'Бас', kind: 'synth', instId: 'b808', pad: 0, pitch: 48, vol: 0.9, mute: false, fx: [], cells: Array(32).fill(false).map((_, i) => i === 0 || i === 14) }
  ])
  const tracksRef = useRef(tracks); tracksRef.current = tracks
  const paint = useRef(null)
  const steps = bars * 16

  useEffect(() => {
    setTracks(ts => ts.map(t => {
      const cells = t.cells.slice(0, steps)
      while (cells.length < steps) cells.push(false)
      return { ...t, cells }
    }))
    setStartStep(s => cl(s, 0, steps - 1))
  }, [steps])

  useEffect(() => {
    const up = () => { paint.current = null }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  }, [])

  useEffect(() => {
    if (!playing) { setStep(-1); return }
    const spb = 60 / bpm
    const stepDur = spb / 4
    const total = steps
    const t0 = performance.now()
    let next = cl(startStep, 0, total - 1)
    setStep(next % total)
    const iv = setInterval(() => {
      const cur = Math.floor((performance.now() - t0) / 1000 / stepDur) + cl(startStep, 0, total - 1)
      while (next <= cur) {
        const s = next % total
        for (const t of tracksRef.current) {
          if (t.mute || !t.cells[s]) continue
          const I = inst(t.instId)
          if (t.kind === 'drum') A.note(36 + (t.pad || 0), { inst: t.instId, params: I.def })
          else A.note(t.pitch || 60, { inst: t.instId, params: I.def })
        }
        next++
      }
      setStep(cur % total)
    }, 25)
    return () => clearInterval(iv)
  }, [playing, bpm, steps, startStep])

  const upd = (id, pt) => setTracks(ts => ts.map(t => t.id === id ? { ...t, ...pt } : t))
  const setCell = (id, i, val) => setTracks(ts => ts.map(t => {
    if (t.id !== id) return t
    const cells = t.cells.slice(0, steps)
    while (cells.length < steps) cells.push(false)
    cells[i] = val
    return { ...t, cells }
  }))
  const addTrackModal = () => modal('Новая дорожка сетки', close => (
    <TrackPicker onPick={s => {
      setTracks(ts => [...ts, { id: uid('sq'), name: s.label, kind: s.kind, instId: s.instId, pad: s.pad, pitch: 48, vol: 0.85, mute: false, fx: [], cells: Array(steps).fill(false) }])
      toast('Дорожка добавлена: ' + s.label)
      close()
    }} />
  ), true)
  const fxModal = t => modal('Эффекты · ' + t.name, close => <GridFx initial={t.fx} apply={fx => { upd(t.id, { fx }); close(); toast('Эффекты применены') }} />, true)
  const buildProject = name => {
    const p = blankProject(u.id, name)
    p.bpm = bpm; p.bars = bars; p.loop = true
    p.tracks = tracks.map(t => ({ id: t.id, name: t.name, kind: 'inst', inst: t.instId, gain: t.vol, pan: 0, mute: t.mute, solo: false, params: { ...inst(t.instId).def }, fx: JSON.parse(JSON.stringify(t.fx || [])) }))
    p.notes = []
    tracks.forEach(t => {
      t.cells.forEach((on, i) => {
        if (!on || i >= steps) return
        p.notes.push({ id: uid('n'), trackId: t.id, t: i / 4, len: t.kind === 'drum' ? 0.25 : 0.5, pitch: t.kind === 'drum' ? 36 + (t.pad || 0) : (t.pitch || 60), vel: 0.85, fx: [], drive: 0.15, tone: 0.5 })
      })
    })
    return p
  }
  const publish = () => {
    const any = tracks.some(t => t.cells.some(Boolean))
    if (!any) { toast('Отметьте хотя бы одну ячейку', { tone: 'warn' }); return }
    const p = buildProject('Сетка ' + new Date().toLocaleTimeString('ru-RU').slice(0, 5))
    modal('Публикация', close => <GridPublish P={p} close={close} />, true)
  }

  return <div className="pin">
    <header className="eh">
      <div><span className="ek">лёгкая студия · сетка</span><h1 className="et">Секвенсор с ячейками</h1></div>
      <div className="etools">
        <Btn icon="studio" kind="gh" size="sm" onClick={onSwitch}>Профессиональная студия</Btn>
        <Btn kind={playing ? 'pri' : ''} icon={playing ? 'stop' : 'play'} onClick={() => setPlaying(!playing)}>{playing ? 'Стоп' : 'Играть'}</Btn>
        <Btn icon="plus" kind="gh" size="sm" onClick={addTrackModal}>Дорожка</Btn>
        <Btn icon="up" kind="pri" size="sm" onClick={publish}>Опубликовать</Btn>
      </div>
    </header>
    <div className="dawbar">
      <Stepper label="Темп" value={bpm} min={60} max={200} unit="BPM" onChange={setBpm} />
      <Stepper label="Тактов" value={bars} min={1} max={16} w={110} onChange={v => setBars(v)} />
      <Stepper label="Старт с шага" value={startStep} min={0} max={steps - 1} w={130} onChange={v => setStartStep(v)} />
      <Btn icon="reset" kind="gh" size="sm" title="Старт с начала" onClick={() => setStartStep(0)}>В начало</Btn>
      <span className="tag">{steps} шагов · 1/16</span>
      <div className="grow" />
      <span className="mono sub">{tracks.length} дорожек · {tracks.reduce((a, t) => a + t.cells.filter(Boolean).length, 0)} ячеек</span>
    </div>
    <Panel title="Сетка" right={<span className="sub">клик по линейке тактов — выбрать точку старта</span>}>
      <div className="seqwrap">
        <div className="seqruler">
          <span className="seqhead ghost" />
          <div className="seqcells ruler">
            {Array.from({ length: steps }, (_, i) => (
              <button key={i} title={'Старт с шага ' + (i + 1)}
                className={cx('rcell', i % 16 === 0 && 'bar', i === step && 'now', i === startStep && 'start')}
                onClick={() => setStartStep(i)}>
                {i % 16 === 0 ? Math.floor(i / 16) + 1 : (i === startStep ? '▶' : '')}
              </button>
            ))}
          </div>
        </div>
        {tracks.map(t => (
          <div className="seqrow" key={t.id}>
            <div className="seqhead" style={{ '--kc': t.kind === 'drum' ? 'var(--c1)' : `var(${inst(t.instId).hue})` }}>
              <span className="layname" title={t.name}>{t.name}</span>
              {t.kind === 'synth' && <Sel className="small" value={String(t.pitch)} onChange={v => { const p2 = parseInt(v, 10); upd(t.id, { pitch: p2 }); A.note(p2, { inst: t.instId, params: inst(t.instId).def }) }} opts={PITCH_OPTS} />}
              <button className={cx('mini', t.mute && 'on')} title="Mute" onClick={() => upd(t.id, { mute: !t.mute })}>M</button>
              <Btn icon="bolt" kind="gh" size="sm" title="Эффекты" onClick={() => fxModal(t)}>{t.fx.length || ''}</Btn>
              <Btn icon="copy" kind="gh" size="sm" title="Дублировать" onClick={() => setTracks(ts => [...ts, { ...t, id: uid('sq'), name: t.name + ' копия', cells: t.cells.slice(), fx: JSON.parse(JSON.stringify(t.fx || [])) }])} />
              <Btn icon="trash" kind="gh" size="sm" title="Удалить" onClick={() => setTracks(ts => ts.filter(x => x.id !== t.id))} />
            </div>
            <div className="seqcells">
              {Array.from({ length: steps }, (_, i) => (
                <button key={i}
                  className={cx('cell', t.cells[i] && 'on', i % 16 === 0 && 'bar', i === step && 'now', t.kind === 'synth' && 'mel')}
                  style={{ '--kc': t.kind === 'drum' ? 'var(--c1)' : `var(${inst(t.instId).hue})` }}
                  onPointerDown={e => {
                    e.preventDefault()
                    const v = !t.cells[i]
                    paint.current = { id: t.id, v }
                    setCell(t.id, i, v)
                    if (v) { const I = inst(t.instId); if (t.kind === 'drum') A.note(36 + (t.pad || 0), { inst: t.instId, params: I.def }); else A.note(t.pitch || 60, { inst: t.instId, params: I.def }) }
                  }}
                  onPointerEnter={e => { if (paint.current && paint.current.id === t.id && e.buttons === 1 && t.cells[i] !== paint.current.v) setCell(t.id, i, paint.current.v) }}
                />
              ))}
            </div>
          </div>
        ))}
        {!tracks.length && <Empty text="Добавьте первую дорожку со звуком." action={<Btn kind="pri" icon="plus" onClick={addTrackModal}>Дорожка</Btn>} />}
      </div>
      <p className="hint">Каждая дорожка — один звук из паков. Такты задаются произвольно (1–16), старт воспроизведения — кликом по линейке или степпером. Для синт-дорожек селектор в шапке ряда меняет тональность ноты.</p>
    </Panel>
  </div>
}

function GridFx({ initial, apply }) {
  const [arr, setArr] = useState(() => JSON.parse(JSON.stringify(initial || [])))
  return <div>
    <div className="fxlist">
      {arr.map((f, i) => {
        const D = FXD[f.type]
        return <div className={cx('fxrow', !f.on && 'off')} key={f.id} style={{ '--kc': `var(${D.h})` }}>
          <span className="nm">{i + 1}. {D.n}</span>
          <Toggle label="" on={f.on} onChange={v => setArr(a => a.map((x, j) => j === i ? { ...x, on: v } : x))} />
          <Btn icon="trash" kind="gh" size="sm" onClick={() => setArr(a => a.filter((_, j) => j !== i))} />
          <div className="fxparams">
            {Object.entries(D.p).slice(0, 3).map(([k, spec]) => (
              <Slider key={k} label={k} value={f.params[k]} min={spec[0]} max={spec[1]} step={(spec[1] - spec[0]) / 100} unit={spec[3]} w={104}
                onChange={v => setArr(a => a.map((x, j) => j === i ? { ...x, params: { ...x.params, [k]: v } } : x))} />
            ))}
          </div>
        </div>
      })}
      {!arr.length && <Empty text="Эффектов нет — добавьте ниже." />}
    </div>
    <div className="chips" style={{ marginTop: 12 }}>
      {['reverb', 'delay', 'chorus', 'distortion', 'compressor', 'bitcrusher', 'vinyl', 'eq'].map(t => (
        <button key={t} className="chip" style={{ '--e1': `var(${FXD[t].h})` }} onClick={() => setArr(a => [...a, newFX(t)])}><I n="plus" s={13} />{FXD[t].n}</button>
      ))}
    </div>
    <div className="chips" style={{ marginTop: 14 }}><Btn kind="pri" icon="check" onClick={() => apply(arr)}>Применить</Btn></div>
  </div>
}

function GridPublish({ P, close }) {
  const u = me()
  const [name, setName] = useState(P.name)
  const [genre, setGenre] = useState('')
  const [recent, setRecent] = useState(false)
  const [busy, setBusy] = useState(false)
  const sug = suggest(P.bpm, 0.5, [...new Set(P.tracks.map(t => t.inst))])
  const run = async mode => {
    if (!name.trim()) { toast('Название обязательно', { tone: 'warn' }); return }
    if (mode !== 'project') setBusy(true)
    try {
      if (mode === 'project') {
        set(s => ({ ...s, projects: [P, ...s.projects] }))
        close(); toast('Сохранено как проект — откроется в pro-студии'); return
      }
      const r = await A.renderProject(P)
      if (mode === 'wav') { A.download(A.wav(r.buf), name.replace(/\s+/g, '-') + '.wav'); toast('WAV выгружен'); setBusy(false); return }
      const track = {
        id: uid('t'), ownerId: u.id, projectId: P.id, name: name.trim(), genre: genre || sug[0],
        bpm: P.bpm, bars: P.bars, seed: seedOf(P.id + name), scale: 'minor', root: 0, energy: energyOf(P),
        snap: JSON.parse(JSON.stringify({ ...P, name: name.trim() })), peaks: r.peaks, duration: r.duration, bouncedAt: Date.now(),
        likes: [], createdAt: Date.now(), plays: { [mk()]: 0 }, recent, region: null
      }
      set(s => ({ ...s, tracks: [track, ...s.tracks] }))
      close(); toast('Сетка отрендерена и опубликована' + (recent ? ' и в «Недавние биты»' : ''))
    } catch (e) { setBusy(false); toast('Рендер: ' + e.message, { tone: 'bad' }) }
  }
  return <div className="form">
    <Field label="Название"><Inp value={name} maxLength={40} onChange={e => setName(e.target.value)} /></Field>
    <div><span className="ctl-l">Подобранный жанр</span>
      <div className="chips">{sug.map(g => <button key={g} className={cx('chip', genre === g && 'on')} onClick={() => setGenre(g)}>{g}</button>)}</div></div>
    <Toggle label="Также в «Недавние биты»" on={recent} onChange={setRecent} />
    {busy && <div className="rendering"><span className="tag">офлайн-рендер…</span><div className="meter" style={{ flex: 1 }}><i style={{ width: '70%' }} /></div></div>}
    <div className="chips">
      <Btn kind="pri" icon="up" disabled={busy} onClick={() => run('feed')}>В ленту/профиль</Btn>
      <Btn kind="gh" icon="save" onClick={() => run('project')}>Как проект</Btn>
      <Btn kind="gh" icon="down" disabled={busy} onClick={() => run('wav')}>WAV</Btn>
    </div>
  </div>
}

/* ══════════ PRO-СТУДИЯ ══════════ */
function ProStudio({ onSwitch }) {
  const S = useDB()
  const u = me()
  const c = caps()
  const [params] = useSearchParams()
  const my = S.projects.filter(p => p.ownerId === u.id)

  const [pid, setPid] = useState(() => params.get('p') || my[0]?.id || null)
  const [tab, setTab] = useState('roll')
  const [tool, setTool] = useState('draw')
  const [zoom, setZoom] = useState(1)
  const [sx, setSx] = useState(0)
  const [sy, setSy] = useState(0)
  const [selIds, setSelIds] = useState([])
  const [selClip, setSelClip] = useState(null)
  const [activeTr, setActiveTr] = useState(null)
  const [rec, setRec] = useState(false)
  const [autoTarget, setAutoTarget] = useState('track.gain')
  const [autoSel, setAutoSel] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [pos, setPos] = useState(0)
  const [dims, setDims] = useState({ w: 800, h: 420 })
  const [showAuto, setShowAuto] = useState(false)
  const [histVer, setHistVer] = useState(0)
  const [sampVer, setSampVer] = useState(0)
  const [sampQ, setSampQ] = useState('')
  const [sampCat, setSampCat] = useState('')

  const cv = useRef(null), wrap = useRef(null), autoCv = useRef(null)
  const drag = useRef(null), regDrag = useRef(null), marquee = useRef(null), erase = useRef(null)
  const autoDrag = useRef(null), keys = useRef({ ctrl: false })
  const hist = useRef({ past: [], future: [] })

  useEffect(() => {
    const exists = get().projects.find(p => p.id === pid && p.ownerId === u.id)
    if (exists) return
    const np = blankProject(u.id)
    set(s => ({ ...s, projects: [np, ...s.projects] }))
    setPid(np.id)
  }, [])

  const P = S.projects.find(p => p.id === pid) || my[0]

  const mutableSnap = p => ({ notes: p.notes, clips: p.clips, tracks: p.tracks, automation: p.automation, bars: p.bars, bpm: p.bpm, region: p.region, snap: p.snap, loop: p.loop, scale: p.scale })
  const sameSnap = (a, b) => a && b && a.notes === b.notes && a.clips === b.clips && a.tracks === b.tracks && a.automation === b.automation && a.bars === b.bars && a.bpm === b.bpm && a.region === b.region && a.snap === b.snap && a.loop === b.loop && a.scale === b.scale
  const pushHist = () => {
    if (!P) return
    const h = hist.current, s = mutableSnap(P)
    if (sameSnap(h.past[h.past.length - 1], s)) return
    h.past.push(s)
    if (h.past.length > 60) h.past.shift()
    h.future.length = 0
    setHistVer(v => v + 1)
  }
  const applySnap = o => {
    set(s => ({ ...s, projects: s.projects.map(x => x.id === pid ? { ...x, ...o, updatedAt: Date.now() } : x) }))
    const cur = get().projects.find(x => x.id === pid)
    if (cur) A.updateProject(cur)
    setSelIds([]); setSelClip(null)
  }
  const patch = useCallback(pt => {
    pushHist()
    set(s => ({ ...s, projects: s.projects.map(x => x.id === pid ? { ...x, ...pt, updatedAt: Date.now() } : x) }))
    const cur = get().projects.find(x => x.id === pid)
    if (cur) A.updateProject(cur)
  }, [pid, P])
  const patchMeta = useCallback(pt => {
    set(s => ({ ...s, projects: s.projects.map(x => x.id === pid ? { ...x, ...pt, updatedAt: Date.now() } : x) }))
    const cur = get().projects.find(x => x.id === pid)
    if (cur) A.updateProject(cur)
  }, [pid])
  const undo = () => {
    const h = hist.current
    if (!P || !h.past.length) { toast('Нечего отменять', { tone: 'warn' }); return }
    h.future.push(mutableSnap(P)); applySnap(h.past.pop()); setHistVer(v => v + 1); toast('Отменено')
  }
  const redo = () => {
    const h = hist.current
    if (!P || !h.future.length) { toast('Нечего возвращать', { tone: 'warn' }); return }
    h.past.push(mutableSnap(P)); applySnap(h.future.pop()); setHistVer(v => v + 1); toast('Возвращено')
  }

  const tr = P ? (P.tracks.find(t => t.id === activeTr) || P.tracks[0] || null) : null
  const isAudio = tr ? tr.kind === 'audio' : false
  const isDrum = tr ? (!isAudio && inst(tr.inst).kind === 'drum') : false
  const rows = isAudio ? AUDIO_LANES : (isDrum ? 8 : 72)
  const total = P ? P.bars * 4 : 16
  const ppb = PPB * zoom
  const width = total * ppb
  const content = rows * ROW
  const maxSx = Math.max(0, width - dims.w)
  const maxSy = Math.max(0, content - dims.h)
  const frac = Math.min(1, dims.h / Math.max(1, content))
  const targets = tr ? autoTargets(tr) : []
  const clip = P ? (P.automation.find(a => a.trackId === activeTr && a.target === autoTarget) || null) : null
  const sug = useMemo(() => (P ? suggest(P.bpm, energyOf(P), P.tracks.filter(t => t.kind !== 'audio').map(t => t.inst)) : []), [P?.bpm, P?.notes.length, P?.tracks.length])
  const rowPitch = i => (isDrum ? 36 + i : 95 - i)
  const pitchRow = m => (isDrum ? cl(m - 36, 0, 7) : cl(95 - m, 0, 71))
  const drumKits = useMemo(() => [...new Set((P?.tracks || []).filter(t => t.kind !== 'audio' && inst(t.inst).kind === 'drum').map(t => t.inst))], [P?.tracks])
  const bundled = useMemo(() => bundledList(), [sampVer])
  const sampCats = useMemo(() => [...new Set(bundled.map(categoryOf))], [bundled])
  const sampRows = useMemo(() => bundled.filter(f =>
    (!sampCat || categoryOf(f) === sampCat) && (!sampQ || f.toLowerCase().includes(sampQ.toLowerCase()))), [bundled, sampQ, sampCat])

  useEffect(() => { if (P && !P.tracks.find(t => t.id === activeTr)) setActiveTr(P.tracks[0]?.id) }, [P?.id, P?.tracks.length])
  useEffect(() => { if (tr && !targets.find(x => x.k === autoTarget)) setAutoTarget(targets[0]?.k || 'track.gain') }, [activeTr, tr?.fx?.length, tr?.inst])
  useEffect(() => { hist.current = { past: [], future: [] }; setHistVer(v => v + 1) }, [pid])
  useEffect(() => {
    let alive = true
    preloadKits(drumKits.length ? drumKits : ['d909']).then(() => { if (alive) setSampVer(v => v + 1) })
    return () => { alive = false }
  }, [drumKits.join(',')])

  useEffect(() => onTick(() => {
    if (!P) return
    const live = A.kind() === 'project'
    setPlaying(live && A.playing())
    setPos(A.pos() / (60 / P.bpm))
  }), [P?.bpm, P?.id])

  useEffect(() => {
    if (tab !== 'roll') return
    const el = wrap.current
    if (!el) return
    const fit = () => {
      const r = el.getBoundingClientRect()
      const w = Math.max(200, r.width - 13), h = r.height || 420
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const canvas = cv.current
      if (!canvas) return
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr)
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px'
      canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
      setDims(prev => (Math.abs(prev.w - w) > 1 || Math.abs(prev.h - h) > 1) ? { w, h } : prev)
    }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(el)
    return () => ro.disconnect()
  }, [tab, P?.id])

  useEffect(() => {
    const d = e => { if (e.ctrlKey || e.metaKey) keys.current.ctrl = true }
    const up = () => { keys.current.ctrl = false }
    window.addEventListener('keydown', d); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', up) }
  }, [])

  useEffect(() => {
    if (tab !== 'roll' || !P || !tr) return
    return onTick(() => {
      const canvas = cv.current
      if (!canvas) return
      const g = canvas.getContext('2d')
      const W = dims.w, H = dims.h
      const cs = getComputedStyle(canvas)
      const C = k => cs.getPropertyValue(k).trim()
      g.clearRect(0, 0, W, H)
      g.fillStyle = C('--bg2'); g.fillRect(0, 0, W, H)
      const start = Math.floor(sy / ROW), vis = Math.ceil(H / ROW) + 1
      for (let i = start; i < Math.min(rows, start + vis); i++) {
        const y = i * ROW - sy
        g.fillStyle = !isDrum && !isAudio && blk(rowPitch(i)) ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.02)'
        g.fillRect(0, y, W, ROW)
        g.strokeStyle = C('--ln'); g.globalAlpha = 0.35
        g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke(); g.globalAlpha = 1
      }
      const gridStep = P.snap ? 0.25 : 1
      for (let b = 0; b <= total; b += gridStep) {
        const x = b * ppb - sx
        if (x < -2 || x > W + 2) continue
        const maj = b % 4 === 0
        g.strokeStyle = maj ? C('--ln2') : C('--ln')
        g.globalAlpha = P.snap ? (maj ? 0.9 : 0.4) : (maj ? 0.5 : 0)
        g.lineWidth = maj ? 1.4 : 1
        g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke()
      }
      g.globalAlpha = 1
      if (P.region) {
        const x1 = P.region.start * ppb - sx, x2 = P.region.end * ppb - sx
        g.fillStyle = C('--c6'); g.globalAlpha = 0.12; g.fillRect(x1, 0, x2 - x1, H); g.globalAlpha = 1
        g.strokeStyle = C('--c6'); g.lineWidth = 2
        g.beginPath(); g.moveTo(x1, 0); g.lineTo(x1, H); g.moveTo(x2, 0); g.lineTo(x2, H); g.stroke()
      }
      for (const t of P.tracks) {
        if (t.kind === 'audio') continue
        const active = t.id === tr.id
        const vw = viewOf(t)
        if (!active && vw.hidden) continue
        const col = C(inst(t.inst).hue)
        for (const n of P.notes) {
          if (n.trackId !== t.id) continue
          if (!Number.isFinite(n.t) || !Number.isFinite(n.pitch)) continue
          const r = pitchRow(n.pitch)
          if (r < 0 || r >= rows) continue
          const x = n.t * ppb - sx, w = Math.max(6, (n.len || 0.25) * ppb), y = r * ROW - sy + 2
          if (x + w < 0 || x > W || y + ROW < 0 || y > H) continue
          const sel = active && selIds.includes(n.id)
          if (active) g.globalAlpha = sel ? 0.85 : 0.35 + n.vel * 0.5
          else g.globalAlpha = vw.ghost * (0.25 + n.vel * 0.45)
          g.fillStyle = col
          g.beginPath(); g.roundRect(x, y, w, ROW - 4, 4); g.fill()
          if (!active) continue
          g.globalAlpha = 1
          g.strokeStyle = sel ? C('--tx') : col
          g.lineWidth = sel ? 2 : 1
          g.beginPath(); g.roundRect(x, y, w, ROW - 4, 4); g.stroke()
          g.fillStyle = 'rgba(255,255,255,.5)'
          g.fillRect(x + 2, y + ROW - 8, (w - 4) * n.vel, 2)
        }
      }
      g.globalAlpha = 1
      for (const cl2 of P.clips || []) {
        if (!Number.isFinite(cl2.t) || !Number.isFinite(cl2.row)) continue
        const host = P.tracks.find(t => t.id === cl2.trackId)
        const active = cl2.trackId === tr.id
        const vw = viewOf(host)
        if (!active && vw.hidden) continue
        const x = cl2.t * ppb - sx, w = Math.max(18, cl2.len * ppb)
        const y = cl2.row * ROW - sy + 2
        if (x + w < 0 || x > W || y + ROW < 0 || y > H) continue
        const sel = active && selClip === cl2.id
        g.fillStyle = C('--c4')
        g.globalAlpha = active ? (sel ? 0.34 : 0.22) : vw.ghost * 0.18
        g.beginPath(); g.roundRect(x, y, w, ROW - 4, 5); g.fill()
        if (cl2.peaks && cl2.peaks.length) {
          const pk = cl2.peaks
          g.beginPath(); g.strokeStyle = C('--c4'); g.lineWidth = 1
          g.globalAlpha = active ? 1 : vw.ghost * 0.7
          for (let i = 0; i < w - 6; i += 2) {
            const v = pk[Math.floor(i / w * pk.length)] || 0
            const hh = v * (ROW - 8) / 2
            g.moveTo(x + 3 + i, y + (ROW - 4) / 2 - hh)
            g.lineTo(x + 3 + i, y + (ROW - 4) / 2 + hh)
          }
          g.stroke()
        }
        g.globalAlpha = active ? 1 : vw.ghost * 0.8
        g.strokeStyle = sel ? C('--tx') : C('--c4'); g.lineWidth = sel ? 2 : (active ? 1.4 : 1)
        g.beginPath(); g.roundRect(x, y, w, ROW - 4, 5); g.stroke()
        if (active) {
          g.fillStyle = C('--tx'); g.globalAlpha = 0.85
          g.fillRect(x, y, 3, ROW - 4); g.fillRect(x + w - 3, y, 3, ROW - 4)
          g.globalAlpha = 1
          g.font = '600 9px JetBrains Mono, monospace'
          g.fillText(cl2.name, x + 6, y + 9)
        }
      }
      g.globalAlpha = 1
      if (showAuto && clip) {
        const pts = [...clip.points].sort((a, b) => a.t - b.t)
        g.beginPath(); g.strokeStyle = C('--c3'); g.lineWidth = 2; g.globalAlpha = 0.85
        pts.forEach((p2, i) => { const x = p2.t * ppb - sx, y = H - p2.v * H; i ? g.lineTo(x, y) : g.moveTo(x, y) })
        g.stroke(); g.globalAlpha = 1
        pts.forEach((p2, i) => { g.fillStyle = i === autoSel ? C('--tx') : C('--c3'); g.beginPath(); g.arc(p2.t * ppb - sx, H - p2.v * H, i === autoSel ? 5 : 3.5, 0, 6.283); g.fill() })
      }
      if (A.kind() === 'project' && A.playing()) {
        const x = A.pos() / (60 / P.bpm) * ppb - sx
        g.strokeStyle = C('--c1'); g.lineWidth = 2; g.shadowBlur = 12; g.shadowColor = C('--c1')
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.shadowBlur = 0
        g.fillStyle = C('--c1'); g.beginPath(); g.moveTo(x - 5, 0); g.lineTo(x + 5, 0); g.lineTo(x, 8); g.fill()
      } else if (A.kind() !== 'project') {
        const x = pos * ppb - sx
        g.strokeStyle = C('--c1'); g.globalAlpha = 0.5; g.lineWidth = 1.5
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.globalAlpha = 1
      }
      if (marquee.current) {
        const m = marquee.current
        const a = Math.min(m.x0, m.x1), b = Math.max(m.x0, m.x1)
        const c2 = Math.min(m.y0, m.y1), d2 = Math.max(m.y0, m.y1)
        g.fillStyle = C('--c7'); g.globalAlpha = 0.18; g.fillRect(a, c2, b - a, d2 - c2); g.globalAlpha = 1
        g.strokeStyle = C('--c7'); g.lineWidth = 1.5; g.setLineDash([4, 3])
        g.strokeRect(a, c2, b - a, d2 - c2); g.setLineDash([])
      }
      if (regDrag.current) {
        const a = Math.min(regDrag.current.a, regDrag.current.b), b = Math.max(regDrag.current.a, regDrag.current.b)
        g.fillStyle = C('--c6'); g.globalAlpha = 0.2; g.fillRect(a * ppb - sx, 0, (b - a) * ppb, H); g.globalAlpha = 1
      }
    })
  }, [tab, P, tr, sx, sy, zoom, selIds, selClip, activeTr, rows, isDrum, isAudio, dims, total, ppb, showAuto, clip, autoSel, pos])

  useEffect(() => {
    if (tab !== 'auto' || !P) return
    return onTick(() => {
      const el = autoCv.current
      if (!el) return
      const dpr = Math.min(2, window.devicePixelRatio || 1), r = el.getBoundingClientRect()
      if (el.width !== Math.round(r.width * dpr)) { el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr) }
      const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
      const W = r.width, H = r.height, cs = getComputedStyle(el)
      g.clearRect(0, 0, W, H)
      g.fillStyle = cs.getPropertyValue('--bg2').trim(); g.fillRect(0, 0, W, H)
      g.strokeStyle = cs.getPropertyValue('--ln').trim(); g.globalAlpha = 0.5
      for (let b = 0; b <= total; b += 4) { const x = b / total * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
      for (let i = 1; i < 4; i++) { const y = H * i / 4; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke() }
      g.globalAlpha = 1
      if (clip) {
        const pts = [...clip.points].sort((a, b) => a.t - b.t)
        g.beginPath(); g.strokeStyle = cs.getPropertyValue('--c3').trim(); g.lineWidth = 2
        pts.forEach((p2, i) => { const x = p2.t / total * W, y = H - p2.v * H; i ? g.lineTo(x, y) : g.moveTo(x, y) })
        g.stroke()
        pts.forEach((p2, i) => { g.fillStyle = i === autoSel ? cs.getPropertyValue('--tx').trim() : cs.getPropertyValue('--c3').trim(); g.beginPath(); g.arc(p2.t / total * W, H - p2.v * H, i === autoSel ? 6 : 4.5, 0, 6.283); g.fill() })
      }
      if (A.kind() === 'project' && A.playing()) {
        const x = A.pos() / (60 / P.bpm) / total * W
        g.strokeStyle = cs.getPropertyValue('--c1').trim(); g.lineWidth = 2
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke()
      }
    })
  }, [tab, clip, autoSel, total, P?.bpm, P?.id])

  const toBeat = x => (x + sx) / ppb
  const snapB = b => (P && P.snap ? Math.round(b * 4) / 4 : Math.max(0, b))
  const hitNote = (x, y) => {
    if (!P || !tr || isAudio) return null
    const b = toBeat(x), r = Math.floor((y + sy) / ROW)
    const edgeBeats = Math.max(0.18, 14 / ppb)
    for (const n of [...P.notes].reverse()) {
      if (n.trackId !== tr.id || pitchRow(n.pitch) !== r) continue
      if (b < n.t || b > n.t + n.len) continue
      return { n, edge: b > n.t + n.len - edgeBeats }
    }
    return null
  }
  const hitClip = (x, y) => {
    if (!P || !tr) return null
    const b = toBeat(x), r = Math.floor((y + sy) / ROW)
    for (const cl2 of [...(P.clips || [])].reverse()) {
      if (cl2.trackId !== tr.id) continue
      const row = Number.isFinite(cl2.row) ? cl2.row : 4
      if (r !== row) continue
      if (b < cl2.t || b > cl2.t + cl2.len) continue
      const x0 = cl2.t * ppb - sx
      if (x - x0 < 8) return { clip: cl2, mode: 'trimL' }
      if (x0 + cl2.len * ppb - x < 8) return { clip: cl2, mode: 'trimR' }
      return { clip: cl2, mode: 'move', x0: x, y0: y, t0: cl2.t, r0: row }
    }
    return null
  }
  const eraseAt = (x, y) => {
    if (!P || !tr) return
    const hc = hitClip(x, y)
    if (hc) { patch({ clips: P.clips.filter(c2 => c2.id !== hc.clip.id) }); setSelClip(null); return }
    const h = hitNote(x, y)
    if (h) { patch({ notes: P.notes.filter(n => n.id !== h.n.id) }); setSelIds(s => s.filter(v => v !== h.n.id)) }
  }
  const onDown = e => {
    if (!P || !tr) return
    const r = cv.current.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    cv.current.setPointerCapture(e.pointerId)
    if (tool === 'region') { const b = snapB(toBeat(x)); regDrag.current = { a: b, b }; return }
    const hc = hitClip(x, y)
    if (hc) { setSelClip(hc.clip.id); setSelIds([]); drag.current = { kind: 'clip', ...hc }; return }
    const h = hitNote(x, y)
    if (h) {
      if (keys.current.ctrl) setSelIds(s => s.includes(h.n.id) ? s.filter(v => v !== h.n.id) : [...s, h.n.id])
      else if (!selIds.includes(h.n.id)) setSelIds([h.n.id])
      setSelClip(null)
      drag.current = { kind: 'note', id: h.n.id, mode: h.edge ? 'resize' : 'move', x0: toBeat(x), y0: y, t0: h.n.t, len0: h.n.len, movedRows: 0 }
      A.blip(660, 0.04, 'sine', 0.05)
      return
    }
    if (tool === 'select') {
      marquee.current = { x0: x, y0: y, x1: x, y1: y, add: keys.current.ctrl }
      if (!keys.current.ctrl) { setSelIds([]); setSelClip(null) }
      return
    }
    if (tool === 'erase') { erase.current = true; eraseAt(x, y); return }
    if (isAudio) { setSelIds([]); setSelClip(null); return }
    setSelClip(null)
    const row = cl(Math.floor((y + sy) / ROW), 0, rows - 1)
    const n = { id: uid('n'), trackId: tr.id, t: snapB(toBeat(x)), len: P.snap ? 0.25 : 0.5, pitch: rowPitch(row), vel: 0.85, fx: [], drive: 0.15, tone: 0.5 }
    patch({ notes: [...P.notes, n] })
    setSelIds([n.id])
    A.note(n.pitch, tr)
  }
  const onMove = e => {
    if (!P) return
    const r = cv.current.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    if (regDrag.current) { regDrag.current.b = snapB(toBeat(x)); return }
    if (drag.current?.kind === 'clip') {
      const d = drag.current, c2 = d.clip
      if (d.mode === 'move') {
        const nt = Math.max(0, snapB(d.t0 + (x - d.x0) / ppb))
        const nr = cl(d.r0 + Math.round((y - d.y0) / ROW), 0, rows - 1)
        patch({ clips: P.clips.map(c3 => c3.id === c2.id ? { ...c3, t: nt, row: nr } : c3) })
      } else if (d.mode === 'trimL') {
        const nt = cl(snapB(toBeat(x)), 0, c2.t + c2.len - 0.25)
        const add = c2.t - nt
        patch({ clips: P.clips.map(c3 => c3.id === c2.id ? { ...c3, t: nt, offset: Math.max(0, (c2.offset || 0) + add * 60 / P.bpm), len: c2.len + add } : c3) })
      } else {
        patch({ clips: P.clips.map(c3 => c3.id === c2.id ? { ...c3, len: Math.max(0.25, snapB(toBeat(x)) - c2.t) } : c3) })
      }
      return
    }
    if (marquee.current) { marquee.current = { ...marquee.current, x1: x, y1: y }; return }
    if (erase.current) { eraseAt(x, y); return }
    if (!drag.current || drag.current.kind !== 'note') return
    const d = drag.current, b = toBeat(x)
    const ids = selIds.length ? selIds : [d.id]
    const dBeats = b - d.x0
    const dRows = Math.round((d.y0 - y) / ROW)
    d.movedRows = dRows
    patch({
      notes: P.notes.map(n => {
        if (!ids.includes(n.id)) return n
        if (n.id === d.id && d.mode === 'resize') return { ...n, len: Math.max(P.snap ? 0.25 : 0.05, snapB(d.len0 + dBeats)) }
        return { ...n, t: Math.max(0, snapB(n.t + dBeats)), pitch: rowPitch(cl(pitchRow(n.pitch) + dRows, 0, rows - 1)) }
      })
    })
    if (d.mode !== 'resize') { d.x0 = b; d.y0 = y }
  }
  const onUp = () => {
    if (regDrag.current && P) {
      const a = Math.min(regDrag.current.a, regDrag.current.b), b = Math.max(regDrag.current.a, regDrag.current.b)
      regDrag.current = null
      if (b - a >= 0.5) { patch({ region: { start: a, end: b } }); toast('Регион ' + a + '–' + b) }
    }
    if (marquee.current) {
      const m = marquee.current
      marquee.current = null
      if (P && tr && !isAudio) {
        const b0 = toBeat(Math.min(m.x0, m.x1)), b1 = toBeat(Math.max(m.x0, m.x1))
        const r0 = Math.floor((Math.min(m.y0, m.y1) + sy) / ROW), r1 = Math.floor((Math.max(m.y0, m.y1) + sy) / ROW)
        const hits = P.notes.filter(n => n.trackId === tr.id && n.t + n.len >= b0 && n.t <= b1 && pitchRow(n.pitch) >= r0 && pitchRow(n.pitch) <= r1).map(n => n.id)
        setSelIds(s => (m.add ? [...new Set([...s, ...hits])] : hits))
      }
    }
    if (drag.current?.kind === 'note' && drag.current.mode === 'move' && drag.current.movedRows && tr && !isDrum) {
      const cur = get().projects.find(x => x.id === pid)
      const n0 = cur?.notes.find(n => n.id === drag.current.id)
      if (n0) A.note(n0.pitch, tr)
    }
    drag.current = null
    erase.current = false
  }
  const onWheel = e => { e.preventDefault(); if (e.shiftKey) setSx(cl(sx + e.deltaY, 0, maxSx)); else setSy(cl(sy + e.deltaY, 0, maxSy)) }
  const onContext = e => {
    e.preventDefault()
    if (!P) return
    const r = cv.current.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    const hc = hitClip(x, y)
    if (hc) { patch({ clips: P.clips.filter(c2 => c2.id !== hc.clip.id) }); setSelClip(null); return }
    const h = hitNote(x, y)
    if (h) { patch({ notes: P.notes.filter(n => n.id !== h.n.id) }); setSelIds(s => s.filter(id => id !== h.n.id)) }
  }
  const startVScroll = e => {
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    const apply = ev => {
      const r = el.getBoundingClientRect()
      setSy(cl((ev.clientY - r.top) / r.height * content - dims.h / 2, 0, maxSy))
    }
    apply(e)
    const mv = ev => { if (ev.buttons === 1) apply(ev) }
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up) }
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
  }

  const note = P ? P.notes.find(n => n.id === selIds[0]) : null
  const selClipObj = P && P.clips ? P.clips.find(x => x.id === selClip) : null
  const updNote = pt => {
    patch({ notes: P.notes.map(n => selIds.includes(n.id) ? { ...n, ...pt } : n) })
    if (pt.pitch !== undefined && tr && !isDrum && !isAudio) A.note(pt.pitch, tr)
  }
  const dupNote = () => {
    const src = P.notes.filter(n => selIds.includes(n.id))
    if (!src.length) return
    const last = Math.max(...src.map(n => n.t + n.len)), first = Math.min(...src.map(n => n.t))
    const dupes = src.map(n => ({ ...n, id: uid('n'), t: n.t + (last - first), fx: JSON.parse(JSON.stringify(n.fx || [])) }))
    patch({ notes: [...P.notes, ...dupes] }); setSelIds(dupes.map(n => n.id)); toast('Скопировано: ' + dupes.length)
  }
  const dupClip = c2 => {
    if (!c2 || !P) return
    const mine = (P.clips || []).filter(x => x.trackId === c2.trackId)
    const t0 = Math.round((c2.t + c2.len) * 4) / 4
    const copy = { ...c2, id: uid('cl'), t: t0, row: freeRow(mine, t0, c2.len) }
    patch({ clips: [...(P.clips || []), copy] })
    setSelClip(copy.id)
    const host = P.tracks.find(t => t.id === c2.trackId)
    toast('Клип скопирован в дорожку «' + (host ? host.name : 'аудио') + '»')
  }
  const setTrack = (id, pt) => patch({ tracks: P.tracks.map(t => t.id === id ? { ...t, ...pt } : t) })
  const setView = (id, pt) => {
    const t = P.tracks.find(x => x.id === id)
    if (!t) return
    setTrack(id, { view: { ...viewOf(t), ...pt } })
  }
  const fxModal = (list, apply, title) => modal(title, close => <FxChain initial={list} apply={l => { apply(l); close() }} />, true)
  const addAudioTrack = () => {
    const nt = { id: uid('k'), name: 'Аудио-дорожка ' + (P.tracks.filter(t => t.kind === 'audio' && !t.cat).length + 1), kind: 'audio', cat: 'Общая', inst: 'kgrand', gain: 0.9, pan: 0, mute: false, solo: false, params: { ...inst('kgrand').def }, fx: [newFX('compressor')] }
    patch({ tracks: [...P.tracks, nt] }); setActiveTr(nt.id); toast('Аудио-дорожка добавлена')
  }
  const addInstrument = i => {
    const nt = { id: uid('k'), name: i.name, kind: 'inst', inst: i.id, gain: 0.8, pan: 0, mute: false, solo: false, params: { ...i.def }, fx: [] }
    patch({ tracks: [...P.tracks, nt] }); setActiveTr(nt.id); toast('Добавлено: ' + i.name)
  }
  const addSampleToProject = async file => {
    if (!P) return
    const buf = await decodeFile(file)
    if (!buf) { toast('Не удалось декодировать ' + file, { tone: 'bad' }); return }
    const cat = categoryOf(file)
    let vt = P.tracks.find(t => t.kind === 'audio' && (t.cat || 'Общая') === cat)
    if (!vt) {
      vt = { id: uid('k'), name: 'Сэмплы · ' + cat, kind: 'audio', cat, inst: 'kgrand', gain: 0.9, pan: 0, mute: false, solo: false, params: { ...inst('kgrand').def }, fx: [newFX('compressor')] }
      patch({ tracks: [...P.tracks, vt] })
      toast('Создана дорожка категории «' + cat + '»')
    }
    const dataUrl = await blobToDataUrl(A.wav(buf))
    const data = dataUrl.indexOf(',') >= 0 ? dataUrl.split(',')[1] : dataUrl
    const t0 = Math.round(pos * 4) / 4
    const len = buf.duration * P.bpm / 60
    const mine = (P.clips || []).filter(c2 => c2.trackId === vt.id)
    const clipNew = { id: uid('cl'), name: file.replace(/\.wav$/i, ''), trackId: vt.id, t: t0, len, offset: 0, rate: 1, row: freeRow(mine, t0, len), buf, peaks: peaks120(buf), data }
    patch({ clips: [...(P.clips || []), clipNew] })
    setActiveTr(vt.id); setSelClip(clipNew.id); setTab('roll')
    toast('Сэмпл «' + clipNew.name + '» → дорожка «' + vt.name + '»')
  }

  const ensureClip = () => {
    if (clip) return clip
    const a = { id: uid('a'), trackId: activeTr, target: autoTarget, points: [{ t: 0, v: 0.3 }, { t: total, v: 0.7 }] }
    patch({ automation: [...P.automation, a] }); return a
  }
  const delVertex = () => {
    if (!clip || autoSel == null) return
    patch({ automation: P.automation.map(x => x.id === clip.id ? { ...x, points: x.points.filter((_, j) => j !== autoSel) } : x) })
    setAutoSel(null); toast('Вершина удалена')
  }
  const autoPos = e => {
    const r = autoCv.current.getBoundingClientRect()
    return { t: cl((e.clientX - r.left) / r.width * total, 0, total), v: cl(1 - (e.clientY - r.top) / r.height, 0, 1) }
  }
  const autoDown = e => {
    const c2 = ensureClip(), q = autoPos(e)
    const near = c2.points.findIndex(p2 => Math.abs(p2.t - q.t) < total * 0.022 && Math.abs(p2.v - q.v) < 0.09)
    if (near >= 0) { setAutoSel(near); autoDrag.current = near }
    else {
      const np = [...c2.points, q].sort((a, b) => a.t - b.t)
      patch({ automation: P.automation.map(x => x.id === c2.id ? { ...x, points: np } : x) })
      const idx = np.findIndex(p2 => p2 === q); setAutoSel(idx); autoDrag.current = idx
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const autoMove = e => {
    if (autoDrag.current == null || !clip) return
    const q = autoPos(e)
    const np = clip.points.map((p2, i) => i === autoDrag.current ? q : p2).sort((a, b) => a.t - b.t)
    patch({ automation: P.automation.map(x => x.id === clip.id ? { ...x, points: np } : x) })
    const idx = np.findIndex(p2 => p2 === q); setAutoSel(idx); autoDrag.current = idx
  }
  const autoDbl = e => {
    const c2 = ensureClip(), q = autoPos(e)
    const np = [...c2.points, q].sort((a, b) => a.t - b.t)
    patch({ automation: P.automation.map(x => x.id === c2.id ? { ...x, points: np } : x) })
    setAutoSel(np.findIndex(p2 => p2 === q)); toast('Вершина добавлена')
  }
  const autoContext = e => {
    e.preventDefault()
    if (!clip) return
    const q = autoPos(e)
    const i = clip.points.findIndex(p2 => Math.abs(p2.t - q.t) < total * 0.03 && Math.abs(p2.v - q.v) < 0.1)
    if (i >= 0) { patch({ automation: P.automation.map(x => x.id === clip.id ? { ...x, points: x.points.filter((_, j) => j !== i) } : x) }); setAutoSel(null); toast('Вершина удалена') }
  }

  useEffect(() => {
    const k = e => {
      const tag = (e.target.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return }
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return }
      if (e.key === 'Escape') { setSelIds([]); setSelClip(null); marquee.current = null; return }
      const del = e.key === 'Delete' || e.key === 'Backspace'
      if (tab === 'roll' && del && selIds.length) { e.preventDefault(); patch({ notes: P.notes.filter(n => !selIds.includes(n.id)) }); setSelIds([]) }
      if (tab === 'roll' && del && selClip) { e.preventDefault(); patch({ clips: P.clips.filter(x => x.id !== selClip) }); setSelClip(null) }
      if (tab === 'roll' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        if (selClipObj) dupClip(selClipObj)
        else if (selIds.length) dupNote()
      }
      if (tab === 'roll' && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && P && tr && !isAudio) { e.preventDefault(); setSelIds(P.notes.filter(n => n.trackId === tr.id).map(n => n.id)) }
      if (tab === 'auto' && del && autoSel != null) { e.preventDefault(); delVertex() }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [tab, selIds, selClip, autoSel, P, histVer])

  const publish = () => modal('Публикация трека', close => <PublishForm P={P} sug={sug} close={close} />, true)
  const doRec = async () => {
    if (!P) return
    if (rec) {
      try {
        const cl2 = await A.recStop()
        setRec(false)
        if (!cl2) return
        let vt = P.tracks.find(t => t.kind === 'audio' && (t.cat === VOCAL_CAT || t.name === 'Вокал'))
        if (!vt) {
          vt = { id: uid('k'), name: 'Вокал', kind: 'audio', cat: VOCAL_CAT, inst: 'kgrand', gain: 0.9, pan: 0, mute: false, solo: false, params: { ...inst('kgrand').def }, fx: [newFX('compressor'), newFX('reverb')] }
          patch({ tracks: [...P.tracks, vt] })
          toast('Создана отдельная аудио-дорожка «Вокал»')
        }
        const mine = (P.clips || []).filter(x => x.trackId === vt.id)
        const withRow = { ...cl2, trackId: vt.id, row: freeRow(mine, cl2.t, cl2.len) }
        patch({ clips: [...(P.clips || []), withRow] })
        setActiveTr(vt.id); setSelClip(withRow.id)
      } catch (err) { setRec(false); toast('Запись: ' + err.message, { tone: 'bad' }) }
      return
    }
    try {
      await A.rec(); setRec(true)
      if (!(A.kind() === 'project' && A.playing())) A.playProject(P, { loop: true, from: A.pos() })
      toast('Запись от позиции каретки')
    } catch (err) { toast('Микрофон: ' + err.message, { tone: 'bad' }) }
  }
  const fillTrack = () => {
    if (!tr || isAudio) return
    const r = rng(Date.now() % 9999), sc = SCALES[P.scale]
    const ns = Array.from({ length: 16 }, (_, i) => ({
      id: uid('n'), trackId: tr.id, t: i * 0.5, len: isDrum ? 0.25 : (r() < 0.3 ? 0.75 : 0.5),
      pitch: isDrum ? 36 + [0, 1, 2, 3][Math.floor(r() * 4)] : 60 + P.root + sc[Math.floor(r() * sc.length)],
      vel: 0.6 + r() * 0.4, fx: [], drive: 0.15, tone: 0.5
    }))
    patch({ notes: [...P.notes.filter(n => n.trackId !== tr.id), ...ns] }); toast('Паттерн сгенерирован')
  }
  const onScrub = v => {
    A.scrubTo(v * 60 / P.bpm)
    const view = dims.w / ppb
    if (v < sx / ppb || v > sx / ppb + view - 1) setSx(Math.max(0, v * ppb - dims.w / 2))
  }
  const changeTool = k => { A.click(); setTool(k); setSelIds([]); setSelClip(null); marquee.current = null }
  const kitsLoaded = drumKits.filter(k => kitReady(k)).length

  if (!P || !tr) return <div className="pin"><Empty text="Проект создаётся…" /></div>

  const keyRows = []
  if (tab === 'roll') {
    const start = Math.floor(sy / ROW), vis = Math.ceil(dims.h / ROW) + 1
    for (let i = start; i < Math.min(rows, start + vis); i++) {
      const m = rowPitch(i)
      keyRows.push(
        <button key={i} className={cx('keyrow', !isDrum && !isAudio && blk(m) && 'bl')} style={{ height: ROW }}
          title={isAudio ? ('Ряд ' + (i + 1)) : ('Прослушать ' + nn(m))}
          onClick={() => { if (!isAudio) A.note(m, tr) }}>
          {isAudio ? 'A' + (i + 1) : (isDrum ? DRUMS[i] : nn(m))}
        </button>
      )
    }
  }

  return <div className="pin">
    <header className="eh">
      <div><span className="ek">студия · pro</span><input className="projname" value={P.name} aria-label="Название проекта" onChange={e => patchMeta({ name: e.target.value })} /></div>
      <div className="etools">
        <Btn icon="grid" kind="gh" size="sm" onClick={onSwitch}>Лёгкая студия</Btn>
        <Btn icon="reset" kind="gh" size="sm" title="Отменить (Ctrl+Z)" disabled={!hist.current.past.length} onClick={undo}>Назад</Btn>
        <Btn icon="up" kind="gh" size="sm" title="Вернуть (Ctrl+Y)" disabled={!hist.current.future.length} onClick={redo}>Вперёд</Btn>
        <Sel value={pid} onChange={v => { setPid(v); A.stop(); const nx = get().projects.find(p => p.id === v); setActiveTr(nx?.tracks[0]?.id); setSelIds([]); setSelClip(null) }} opts={my.map(x => [x.id, x.name])} />
        <Btn icon="plus" kind="gh" size="sm" onClick={() => { const np = blankProject(u.id, 'Проект ' + (my.length + 1)); set(s => ({ ...s, projects: [np, ...s.projects] })); setPid(np.id); setActiveTr(np.tracks[0].id); toast('Создан новый проект') }}>Новый</Btn>
        <Btn kind={playing ? 'pri' : ''} icon={playing ? 'pause' : 'play'} onClick={() => { if (A.kind() === 'project' && A.playing()) A.pause(); else A.playProject(P, { from: A.pos() }) }}>{playing ? 'Пауза' : 'Играть'}</Btn>
        <Btn icon="stop" kind="gh" size="sm" title="Стоп" onClick={() => A.stop()} />
        <Btn icon="mic" kind={rec ? 'pri' : 'gh'} size="sm" onClick={doRec}>{rec ? 'Стоп-запись' : 'Запись'}</Btn>
        <Btn icon="up" kind="pri" size="sm" onClick={publish}>Опубликовать</Btn>
      </div>
    </header>

    <div className="scrub">
      <input type="range" min={0} max={total} step={0.05} value={pos} style={{ '--p': (pos / total * 100) + '%' }} aria-label="Каретка проекта"
        onChange={e => onScrub(parseFloat(e.target.value))} />
    </div>

    <div className="dawbar">
      <Stepper label="Темп" value={P.bpm} min={20} max={300} unit="BPM" onChange={v => patch({ bpm: v })} />
      <Stepper label="Тактов" value={P.bars} min={1} max={512} w={124} onChange={v => patch({ bars: v })} />
      <Btn icon="plus" kind="gh" size="sm" onClick={() => patch({ bars: P.bars + 4 })}>+4 такта</Btn>
      <Toggle label="Магнит" on={P.snap} onChange={v => patch({ snap: v })} />
      <Toggle label="Зациклить" on={P.loop} onChange={v => { patch({ loop: v }); A.setLoop(v) }} />
      <div className="tools">
        {[['draw', 'edit', 'Рисовать'], ['select', 'grid', 'Выбрать'], ['erase', 'scissors', 'Стереть'], ['region', 'region', 'Регион']].map(([k, ic, l]) => (
          <button key={k} className={cx('tool', tool === k && 'on')} title={l} onClick={() => changeTool(k)}><I n={ic} s={16} /><span>{l}</span></button>
        ))}
      </div>
      <Slider label="Масштаб" value={zoom} min={0.35} max={3} step={0.05} unit="×" w={108} onChange={setZoom} />
      <Sel value={P.scale} onChange={v => patch({ scale: v })} opts={Object.entries(SCRU)} />
      <Toggle label="Кривая" on={showAuto} onChange={setShowAuto} />
      {P.region && <Btn icon="close" kind="gh" size="sm" onClick={() => patch({ region: null })}>Снять регион {P.region.start}–{P.region.end}</Btn>}
      <div className="grow" />
      <span className="tag" title="Ударные паки из src/samples">сэмплы {kitsLoaded}/{drumKits.length || 1}</span>
      <span className="mono sub">{pos.toFixed(2)} / {total} долей</span>
    </div>

    <Tabs items={[['roll', 'Пиано-ролл'], ['mix', 'Микшер и инструменты'], ['auto', 'Автоматизация'], ['tracks', 'Дорожки'], ['lib', 'Паки и сэмплы']]} value={tab} onChange={setTab} />

    {tab === 'roll' && (
      <section className="panel roll">
        <header className="rollh">
          <Sel value={tr.id} onChange={v => { setActiveTr(v); setSy(0); setSelIds([]); setSelClip(null) }} opts={P.tracks.map(t => [t.id, t.name + (t.kind === 'audio' ? ' (' + (t.cat || 'аудио') + ')' : '')])} />
          {!isAudio && <Sel value={tr.inst} onChange={v => { setTrack(tr.id, { inst: v, params: { ...inst(v).def } }); setSy(0); toast('Инструмент: ' + inst(v).name) }} opts={INST.map(i => [i.id, i.packName + ' · ' + i.name])} />}
          <span className="tag">{isAudio ? (tr.cat || 'аудио') : (isDrum ? 'драм-машина' : 'синтезатор')}</span>
          {!isAudio && <Toggle label="Сустейн" on={tr.sustain !== false} onChange={v => setTrack(tr.id, { sustain: v })} />}
          {(selIds.length > 0 || selClip) && <Btn icon="close" kind="gh" size="sm" onClick={() => { setSelIds([]); setSelClip(null) }}>Снять выделение</Btn>}
          <div className="grow" />
          <Btn icon="bolt" kind="gh" size="sm" onClick={() => fxModal(tr.fx || [], l => setTrack(tr.id, { fx: l }), 'FX дорожки · ' + tr.name)}>FX · {tr.fx?.length || 0}</Btn>
          {!isAudio && <Btn icon="dice" kind="gh" size="sm" onClick={fillTrack}>Заполнить</Btn>}
        </header>
        <div className="layers">
          <span className="ctl-l">Слои</span>
          {P.tracks.map(t => {
            const vw = viewOf(t)
            const on = t.id === tr.id
            return <div key={t.id} className={cx('layer', on && 'on')} style={{ '--kc': t.kind === 'audio' ? 'var(--c4)' : `var(${inst(t.inst).hue})` }}>
              <button className="laydot" title={'Сделать активным: ' + t.name} onClick={() => { setActiveTr(t.id); setSelIds([]); setSelClip(null) }}><i /></button>
              <span className="layname" title={t.name + (t.kind === 'audio' ? ' · ' + (t.cat || 'Общая') : '')}>{t.name}</span>
              <Btn icon="eye" kind={vw.hidden ? 'gh' : 'on'} size="sm" title={vw.hidden ? 'Показать слой' : 'Скрыть слой'}
                onClick={() => {
                  if (on && !vw.hidden) { toast('Активный слой всегда виден — сначала выберите другой', { tone: 'warn' }); return }
                  setView(t.id, { hidden: !vw.hidden })
                }} />
              <Slider label="Прозр." value={vw.ghost} min={0.05} max={1} step={0.05} w={74} onChange={v => setView(t.id, { ghost: v })} />
              <button className={cx('mini', t.mute && 'on')} title="Mute слоя" onClick={() => setTrack(t.id, { mute: !t.mute })}>M</button>
              <button className={cx('mini', t.solo && 'on')} title="Solo слоя" onClick={() => setTrack(t.id, { solo: !t.solo })}>S</button>
            </div>
          })}
        </div>
        <div className="rollb">
          <div className="keys" style={{ paddingTop: Math.floor(sy / ROW) * ROW - sy }}>{keyRows}</div>
          <div className="rollc" ref={wrap}>
            <canvas ref={cv} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={onContext} onWheel={onWheel} />
            {maxSy > 0 && <div className="vsc" onPointerDown={startVScroll}><div className="vth" style={{ height: frac * 100 + '%', top: sy / maxSy * (100 - frac * 100) + '%' }} /></div>}
          </div>
        </div>
        <div className="rollf">
          <input type="range" min={0} max={maxSx} step={1} value={sx} aria-label="Прокрутка проекта" onChange={e => setSx(parseFloat(e.target.value))} />
          <span className="mono sub">{P.notes.length} нот · {(P.clips || []).length} клипов · {P.tracks.length} слоёв{selIds.length ? ' · выбрано ' + selIds.length : ''}</span>
        </div>
        {note && !isAudio && (
          <div className="nprops">
            <b className="npt">Нота {isDrum ? DRUMS[cl(note.pitch - 36, 0, 7)] : nn(note.pitch)}{selIds.length > 1 ? ' (' + selIds.length + ')' : ''}</b>
            <Slider label="Velocity" value={note.vel} min={0.05} max={1} step={0.01} w={104} onChange={v => updNote({ vel: v })} />
            <Stepper label="Высота" value={note.pitch} min={24} max={107} w={104} onChange={v => updNote({ pitch: v })} />
            <Slider label="Длина" value={note.len} min={0.05} max={8} step={0.05} unit=" д." w={104} onChange={v => updNote({ len: v })} />
            <Slider label="Позиция" value={note.t} min={0} max={total} step={0.05} w={104} onChange={v => updNote({ t: v })} />
            <Slider label="Drive" value={note.drive ?? 0} min={0} max={1} step={0.01} w={96} onChange={v => updNote({ drive: v })} />
            <Slider label="Tone" value={note.tone ?? 0.5} min={0} max={1} step={0.01} w={96} onChange={v => updNote({ tone: v })} />
            <Btn icon="bolt" kind="gh" size="sm" onClick={() => fxModal(note.fx || [], l => updNote({ fx: l }), 'FX звука')}>FX · {note.fx?.length || 0}</Btn>
            <Btn icon="copy" kind="gh" size="sm" onClick={dupNote}>Дублировать</Btn>
            <Btn icon="trash" kind="gh" size="sm" title="Удалить" onClick={() => { patch({ notes: P.notes.filter(n => !selIds.includes(n.id)) }); setSelIds([]) }} />
          </div>
        )}
        {selClipObj && (
          <div className="nprops">
            <b className="npt">Клип · {(P.tracks.find(t => t.id === selClipObj.trackId) || {}).name || 'аудио'}</b>
            <Slider label="Позиция" value={selClipObj.t} min={0} max={total} step={0.05} w={120} onChange={v => patch({ clips: P.clips.map(x => x.id === selClipObj.id ? { ...x, t: v } : x) })} />
            <Slider label="Ряд" value={selClipObj.row ?? 4} min={0} max={AUDIO_LANES - 1} step={1} w={90} onChange={v => patch({ clips: P.clips.map(x => x.id === selClipObj.id ? { ...x, row: v } : x) })} />
            <Slider label="Обрезка" value={selClipObj.offset || 0} min={0} max={Math.max(0.1, (selClipObj.buf?.duration || 3) - 0.1)} step={0.01} unit="с" w={120} onChange={v => patch({ clips: P.clips.map(x => x.id === selClipObj.id ? { ...x, offset: v } : x) })} />
            <Slider label="Скорость" value={selClipObj.rate || 1} min={0.25} max={2} step={0.01} unit="×" w={110} onChange={v => patch({ clips: P.clips.map(x => x.id === selClipObj.id ? { ...x, rate: v } : x) })} />
            <Btn icon="copy" kind="gh" size="sm" title="Дублировать в ту же дорожку (Ctrl+D)" onClick={() => dupClip(selClipObj)}>Дублировать</Btn>
            <Btn icon="trash" kind="gh" size="sm" onClick={() => { patch({ clips: P.clips.filter(x => x.id !== selClipObj.id) }); setSelClip(null) }}>Удалить</Btn>
          </div>
        )}
        <p className="hint" style={{ padding: '10px 13px' }}>
          Редактируется только активный слой. Смена высоты (степпер, перетаскивание по вертикали) сразу проигрывает ноту новым тоном для мелодических инструментов. Ударные меняют пэд, а не тональность.
        </p>
      </section>
    )}

    {tab === 'mix' && (
      <div className="mixg">
        <Panel title="Микшер">
          <div className="strips">
            {P.tracks.map(t => (
              <div key={t.id} className={cx('strip', tr.id === t.id && 'on')} style={{ '--kc': t.kind === 'audio' ? 'var(--c4)' : `var(${inst(t.inst).hue})` }} onClick={() => setActiveTr(t.id)}>
                <span className="stripn">{t.name}</span>
                <Knob label="Пан" value={t.pan} min={-1} max={1} size={38} color={t.kind === 'audio' ? 'var(--c4)' : `var(${inst(t.inst).hue})`} onChange={v => setTrack(t.id, { pan: v })} />
                <Fader value={t.gain} onChange={v => setTrack(t.id, { gain: v })} height={108} color={t.kind === 'audio' ? 'var(--c4)' : `var(${inst(t.inst).hue})`} />
                <div className="stripb">
                  <button className={cx('mini', t.mute && 'on')} onClick={e => { e.stopPropagation(); setTrack(t.id, { mute: !t.mute }) }}>M</button>
                  <button className={cx('mini', t.solo && 'on')} onClick={e => { e.stopPropagation(); setTrack(t.id, { solo: !t.solo }) }}>S</button>
                </div>
              </div>
            ))}
          </div>
        </Panel>
        {!isAudio ? (
          <Panel title={'Инструмент · ' + inst(tr.inst).name}>
            <div className="instrack">
              <FilterViz cutoff={tr.params.cutoff || 3000} res={tr.params.res || 1} />
              <div className="knobs">
                {Object.entries(tr.params).filter(([, v]) => typeof v === 'number').map(([k, v]) => {
                  const Rg = { cutoff: [120, 16000], res: [0.5, 18], atk: [0.001, 0.8], dec: [0.03, 2.5], det: [0, 40], drive: [0, 1], tune: [0.5, 1.6], decay: [0.3, 2.5], snap: [0, 1], oct: [-3, 3], unison: [1, 8], oscMix: [0, 1], fm: [0, 1] }
                  const rr = Rg[k] || [0, 1]
                  return <Knob key={k} label={k} value={v} min={rr[0]} max={rr[1]} size={52} onChange={nv => setTrack(tr.id, { params: { ...tr.params, [k]: nv } })} />
                })}
              </div>
              {inst(tr.inst).kind === 'synth' && (
                <Field label="Форма волны">
                  <Sel value={tr.params.wave} onChange={v => setTrack(tr.id, { params: { ...tr.params, wave: v } })} opts={[['sine', 'Синус'], ['triangle', 'Треугольник'], ['sawtooth', 'Пила'], ['square', 'Квадрат']]} />
                </Field>
              )}
              <Spectrum />
              <Btn icon="bolt" kind="gh" size="sm" onClick={() => fxModal(tr.fx || [], l => setTrack(tr.id, { fx: l }), 'Цепочка эффектов')}>Цепочка эффектов · {tr.fx?.length || 0}</Btn>
            </div>
          </Panel>
        ) : (
          <Panel title={'Аудио-дорожка · ' + (tr.cat || 'Общая')}>
            <div className="instrack">
              <p className="hint">Клипы этой категории живут на рядах A1–A12 и редактируются только когда дорожка активна: чужие категории тронуть нельзя.</p>
              {tr.cat === VOCAL_CAT || tr.name === 'Вокал'
                ? <Btn icon="mic" kind="pri" size="sm" onClick={doRec}>{rec ? 'Стоп-запись' : 'Записать вокал'}</Btn>
                : <Btn icon="disc" kind="gh" size="sm" onClick={() => setTab('lib')}>Открыть библиотеку сэмплов</Btn>}
              <Btn icon="plus" kind="gh" size="sm" onClick={addAudioTrack}>Ещё аудио-дорожка</Btn>
              <Spectrum />
            </div>
          </Panel>
        )}
      </div>
    )}

    {tab === 'auto' && (
      <Panel title="Клипы автоматизации" right={<span className="tag">{c.full ? 'расширенная среда' : 'базовый просмотр'}</span>}>
        <div className="dawbar" style={{ marginBottom: 12 }}>
          <Sel value={tr.id} onChange={v => { setActiveTr(v); setAutoSel(null) }} opts={P.tracks.map(t => [t.id, t.name])} />
          <Sel value={autoTarget} onChange={v => { setAutoTarget(v); setAutoSel(null) }} opts={targets.map(x => [x.k, x.l])} />
          <Btn icon="plus" kind="gh" size="sm" onClick={() => { ensureClip(); toast('Клип создан — тяните вершины') }}>Создать клип</Btn>
          {clip && <Btn icon="trash" kind="gh" size="sm" onClick={() => { patch({ automation: P.automation.filter(a => a.id !== clip.id) }); setAutoSel(null) }}>Удалить клип</Btn>}
        </div>
        <canvas ref={autoCv} className="autocv" onPointerDown={autoDown} onPointerMove={autoMove} onPointerUp={() => { autoDrag.current = null }} onDoubleClick={autoDbl} onContextMenu={autoContext} />
        <p className="hint" style={{ marginTop: 10 }}>Клик — вершина · Delete / правый клик — удалить · двойной клик — новая. Тумблер «Кривая» рисует её поверх пиано-ролла.</p>
      </Panel>
    )}

    {tab === 'tracks' && (
      <Panel title="Дорожки проекта">
        <div className="tlist">
          {P.tracks.map(t => {
            const clipCount = (P.clips || []).filter(x => x.trackId === t.id).length
            return <div key={t.id} className={cx('trow', tr.id === t.id && 'on')} style={{ '--kc': t.kind === 'audio' ? 'var(--c4)' : `var(${inst(t.inst).hue})` }}>
              <input className="inp tname" value={t.name} onChange={e => setTrack(t.id, { name: e.target.value })} />
              {t.kind === 'audio'
                ? <span className="tag">{t.cat || 'Общая'}</span>
                : <Sel value={t.inst} onChange={v => setTrack(t.id, { inst: v, params: { ...inst(v).def } })} opts={INST.map(i => [i.id, i.packName + ' · ' + i.name])} />}
              <span className="mono sub">{t.kind === 'audio' ? clipCount + ' клипов' : P.notes.filter(n => n.trackId === t.id).length + ' нот'}</span>
              <div className="grow" />
              <Btn kind="gh" size="sm" onClick={() => { setActiveTr(t.id); setTab('roll') }}>В ролл</Btn>
              <Btn icon="bolt" kind="gh" size="sm" onClick={() => fxModal(t.fx || [], l => setTrack(t.id, { fx: l }), 'FX · ' + t.name)}>FX · {t.fx?.length || 0}</Btn>
              <Btn icon="copy" kind="gh" size="sm" title="Дублировать" onClick={() => {
                const nt = { ...t, id: uid('k'), name: t.name + ' копия', params: { ...t.params }, fx: JSON.parse(JSON.stringify(t.fx || [])) }
                const copied = P.notes.filter(n => n.trackId === t.id).map(n => ({ ...n, id: uid('n'), trackId: nt.id }))
                const clips = (P.clips || []).filter(x => x.trackId === t.id).map(x => ({ ...x, id: uid('cl'), trackId: nt.id }))
                patch({ tracks: [...P.tracks, nt], notes: [...P.notes, ...copied], clips: [...(P.clips || []), ...clips] })
                toast('Дорожка дублирована')
              }} />
              <Btn icon="reset" kind="gh" size="sm" title="Очистить" onClick={() => { patch({ notes: P.notes.filter(n => n.trackId !== t.id), clips: (P.clips || []).filter(x => x.trackId !== t.id) }); toast('Дорожка очищена') }} />
              <Btn icon="trash" kind="gh" size="sm" title="Удалить" onClick={() => {
                patch({ tracks: P.tracks.filter(x => x.id !== t.id), notes: P.notes.filter(n => n.trackId !== t.id), clips: (P.clips || []).filter(x => x.trackId !== t.id), automation: P.automation.filter(a => a.trackId !== t.id) })
                toast('Дорожка удалена')
              }} />
            </div>
          })}
        </div>
        <div style={{ marginTop: 14 }}>
          <span className="ctl-l">Добавить</span>
          <div className="chips">
            {INST.map(i => <button key={i.id} className="chip" style={{ '--e1': `var(${i.hue})` }} onClick={() => addInstrument(i)}><I n="plus" s={13} />{i.name}</button>)}
            <button className="chip" style={{ '--e1': 'var(--c4)' }} onClick={addAudioTrack}><I n="mic" s={13} />Аудио-дорожка</button>
          </div>
        </div>
      </Panel>
    )}

    {tab === 'lib' && (
      <>
        <Panel title="Паки инструментов" right={<span className="sub">загружено паков: {kitsLoaded}/{drumKits.length || 1} · файлы из src/samples</span>}>
          <div className="packgrid">
            {PACKS.map(pk => (
              <div className="pack" key={pk.id} style={{ '--kc': `var(${pk.hue})` }}>
                <h4>{pk.name}</h4>
                <div className="packlist">
                  {pk.items.map(([id, nm, kind]) => (
                    <div className="packrow" key={id}>
                      <span className="grow"><b>{nm}</b><span className="sub">{kind === 'drum' ? (kitReady(id) ? 'wav-пак' : 'синтез-фолбэк') : 'синтезатор'}</span></span>
                      <Btn icon="play" kind="gh" size="sm" title="Прослушать" onClick={() => {
                        if (kind === 'drum') for (let i = 0; i < 4; i++) setTimeout(() => A.note(36 + i * 2, { inst: id, params: inst(id).def }), i * 140)
                        else [60, 64, 67].forEach((m, i) => setTimeout(() => A.note(m, { inst: id, params: inst(id).def }), i * 160))
                      }} />
                      <Btn icon="plus" kind="gh" size="sm" title="Добавить дорожку" onClick={() => addInstrument(inst(id))} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title={'Готовые сэмплы из src/samples · ' + sampRows.length}
          right={<div className="chips"><Search ph="Поиск файла" value={sampQ} onInput={setSampQ} />
            <Sel value={sampCat} onChange={setSampCat} opts={[['', 'Все категории'], ...sampCats.map(cc => [cc, cc])]} /></div>}>
          <div className="samplist">
            {sampRows.map(file => {
              const cat = categoryOf(file)
              const host = P.tracks.find(t => t.kind === 'audio' && (t.cat || 'Общая') === cat)
              return <div className="samprow" key={file}>
                <Btn icon="play" kind="gh" size="sm" title="Прослушать" onClick={() => { previewFile(file).then(d => { if (!d) toast('Файл не декодируется: ' + file, { tone: 'bad' }) }) }} />
                <span className="grow"><b>{file.replace(/\.wav$/i, '')}</b><span className="sub mono">{host ? 'дорожка: ' + host.name : 'создастся дорожка категории'}</span></span>
                <span className="tag">{cat}</span>
                <Btn icon="plus" kind="pri" size="sm" title="Поставить на дорожку категории в позиции каретки" onClick={() => addSampleToProject(file)}>В проект</Btn>
              </div>
            })}
            {!sampRows.length && <Empty text="Ничего не найдено. Проверьте папку src/samples и перезапустите dev-сервер." />}
          </div>
          <p className="hint" style={{ marginTop: 10 }}>
            Каждая категория сэмплов имеет свою аудио-дорожку: повторная вставка, дублирование (Ctrl+D) и копирование дорожки остаются внутри своей категории.
          </p>
        </Panel>
      </>
    )}
  </div>
}

/* ══════════ ПЕРЕКЛЮЧАТЕЛЬ РЕЖИМОВ ══════════ */
export default function Studio() {
  const u = me()
  const [mode, setMode] = useState(() => (u?.workspace === 'full' ? 'pro' : 'light'))
  const switchTo = m => {
    setMode(m)
    if (u) set(s => ({ ...s, users: s.users.map(x => x.id === u.id ? { ...x, workspace: m === 'pro' ? 'full' : 'simple' } : x) }))
    toast(m === 'pro' ? 'Открыта профессиональная студия' : 'Открыта лёгкая студия-сетка')
  }
  if (mode === 'light') return <LightStudio onSwitch={() => switchTo('pro')} />
  return <ProStudio onSwitch={() => switchTo('light')} />
}

function FxChain({ initial, apply }) {
  const [arr, setArr] = useState(() => JSON.parse(JSON.stringify(initial || [])))
  const upd = (i, pt) => setArr(arr.map((f, j) => j === i ? { ...f, ...pt } : f))
  const swap = (i, j) => { const a = [...arr]; const t = a[i]; a[i] = a[j]; a[j] = t; setArr(a) }
  return <div>
    <div className="fxlist">
      {arr.map((f, i) => {
        const D = FXD[f.type]
        return <div className={cx('fxrow', !f.on && 'off')} key={f.id} style={{ '--kc': `var(${D.h})` }}>
          <span className="nm">{i + 1}. {D.n}</span>
          <Toggle label="" on={f.on} onChange={v => upd(i, { on: v })} />
          <Btn icon="arrowUp" kind="gh" size="sm" title="Выше" disabled={i === 0} onClick={() => swap(i, i - 1)} />
          <Btn icon="arrowDn" kind="gh" size="sm" title="Ниже" disabled={i === arr.length - 1} onClick={() => swap(i, i + 1)} />
          <Btn icon="trash" kind="gh" size="sm" title="Удалить" onClick={() => setArr(arr.filter((_, j) => j !== i))} />
          <div className="fxparams">
            {Object.entries(D.p).map(([k, spec]) => (
              <Slider key={k} label={k} value={f.params[k]} min={spec[0]} max={spec[1]} step={(spec[1] - spec[0]) / 200} unit={spec[3]} w={104} onChange={v => upd(i, { params: { ...f.params, [k]: v } })} />
            ))}
          </div>
        </div>
      })}
      {!arr.length && <Empty text="Эффектов нет. Добавьте из списка ниже." />}
    </div>
    <div style={{ marginTop: 12 }}><span className="ctl-l">Добавить эффект</span>
      <div className="chips">{FXT.map(t => <button key={t} className="chip" style={{ '--e1': `var(${FXD[t].h})` }} onClick={() => setArr([...arr, newFX(t)])}><I n="plus" s={13} />{FXD[t].n}</button>)}</div></div>
    <div className="chips" style={{ marginTop: 14 }}><Btn kind="pri" icon="check" onClick={() => { apply(arr); toast('Цепочка эффектов применена') }}>Применить</Btn></div>
  </div>
}

function PublishForm({ P, sug, close }) {
  const u = me()
  const [name, setName] = useState(P.name)
  const [genre, setGenre] = useState(P.genre)
  const [recent, setRecent] = useState(false)
  const [busy, setBusy] = useState(false)
  const energy = energyOf(P)
  const run = async downloadOnly => {
    if (!name.trim()) { toast('Название трека обязательно', { tone: 'warn' }); return }
    if (!P.notes.length && !(P.clips || []).length) { toast('В проекте нет материала', { tone: 'warn' }); return }
    setBusy(true)
    try {
      const r = await A.renderProject(P)
      if (downloadOnly) { A.download(A.wav(r.buf), name.replace(/\s+/g, '-') + '.wav'); toast('WAV выгружен'); setBusy(false); return }
      const snapshot = { ...P, clips: (P.clips || []).map(c2 => ({ ...c2, buf: null })) }
      const track = {
        id: uid('t'), ownerId: u.id, projectId: P.id, name: name.trim(), genre: genre || sug[0],
        bpm: P.bpm, bars: P.bars, seed: seedOf(P.id + name), scale: P.scale, root: P.root, energy,
        snap: JSON.parse(JSON.stringify(snapshot)), peaks: r.peaks, duration: r.duration, bouncedAt: Date.now(),
        likes: [], createdAt: Date.now(), plays: { [mk()]: 0 }, recent, region: null
      }
      set(s => ({ ...s, tracks: [track, ...s.tracks] }))
      close()
      toast('«' + track.name + '» отрендерен и опубликован' + (recent ? ' и в «Недавние биты»' : ''))
    } catch (err) { setBusy(false); toast('Рендер: ' + err.message, { tone: 'bad' }) }
  }
  return <div className="form">
    <Field label="Название трека"><Inp value={name} maxLength={40} onChange={e => setName(e.target.value)} /></Field>
    <div><span className="ctl-l">Подобрано по темпу {P.bpm}, агрессивности {Math.round(energy * 100)}% и инструментам</span>
      <div className="chips">{sug.map(g => <button key={g} className={cx('chip', genre === g && 'on')} onClick={() => setGenre(g)}>{g}</button>)}</div></div>
    <Field label={'Жанр · ' + GENRES.length + ' вариантов'}>
      <><input className="inp" list="glist" value={genre} onChange={e => setGenre(e.target.value)} placeholder="Начните вводить…" />
        <datalist id="glist">{GENRES.map(g => <option key={g} value={g} />)}</datalist></>
    </Field>
    <div className="pubnote">
      <p className="hint">Трек попадает в «Мои биты/треки» профиля. В ленту — не автоматически.</p>
      <Toggle label="Также показать в «Недавние биты»" on={recent} onChange={setRecent} />
    </div>
    {busy && <div className="rendering"><span className="tag">офлайн-рендер…</span><div className="meter" style={{ flex: 1 }}><i style={{ width: '70%' }} /></div></div>}
    <div className="chips">
      <Btn kind="pri" icon="up" disabled={busy} onClick={() => run(false)}>{busy ? 'Рендерим…' : 'Отрендерить и опубликовать'}</Btn>
      <Btn kind="gh" icon="down" disabled={busy} onClick={() => run(true)}>Скачать WAV</Btn>
    </div>
  </div>
}

function FilterViz({ cutoff, res }) {
  const ref = useRef(null)
  useEffect(() => onTick(() => {
    const el = ref.current; if (!el) return
    const dpr = Math.min(2, window.devicePixelRatio || 1), r = el.getBoundingClientRect()
    if (el.width !== Math.round(r.width * dpr)) { el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr) }
    const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const W = r.width, H = r.height, cs = getComputedStyle(el)
    g.clearRect(0, 0, W, H); g.fillStyle = cs.getPropertyValue('--bg2').trim(); g.fillRect(0, 0, W, H)
    g.strokeStyle = cs.getPropertyValue('--ln').trim(); g.globalAlpha = 0.5
    for (let i = 1; i < 6; i++) { const x = W * i / 6; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
    g.globalAlpha = 1; g.beginPath(); g.strokeStyle = cs.getPropertyValue('--c2').trim(); g.lineWidth = 2
    for (let x = 0; x <= W; x++) {
      const fq = 20 * Math.pow(1000, x / W), rr = fq / cutoff
      const mag = 1 / Math.sqrt(Math.pow(1 - rr * rr, 2) + Math.pow(rr / Math.max(0.5, res), 2))
      const y = H - 10 - Math.min(H - 16, (20 * Math.log10(Math.min(3, mag)) + 26) * (H / 46))
      if (x) g.lineTo(x, y); else g.moveTo(x, y)
    }
    g.stroke()
    const fx = Math.log2(cutoff / 20) / Math.log2(1000) * W
    g.strokeStyle = cs.getPropertyValue('--c1').trim(); g.setLineDash([4, 4])
    g.beginPath(); g.moveTo(fx, 0); g.lineTo(fx, H); g.stroke(); g.setLineDash([])
    g.fillStyle = cs.getPropertyValue('--tx3').trim(); g.font = '600 9px JetBrains Mono, monospace'
    g.fillText('20Гц', 4, H - 4); g.fillText('20кГц', W - 36, H - 4); g.fillText(Math.round(cutoff) + 'Гц', cl(fx + 4, 4, W - 52), 12)
  }), [cutoff, res])
  return <canvas ref={ref} className="viz" />
}

function Spectrum() {
  const ref = useRef(null)
  useEffect(() => {
    const buf = new Uint8Array(1024)
    return onTick(() => {
      const el = ref.current; if (!el) return
      const dpr = Math.min(2, window.devicePixelRatio || 1), r = el.getBoundingClientRect()
      if (el.width !== Math.round(r.width * dpr)) { el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr) }
      const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
      const W = r.width, H = r.height, cs = getComputedStyle(el)
      g.clearRect(0, 0, W, H)
      const an = A.analyser(); if (an) an.getByteFrequencyData(buf)
      const n = 48, bw = W / n
      for (let i = 0; i < n; i++) {
        const v = an && A.playing() ? buf[i * 4] / 255 : 0
        const hh = Math.max(2, v * H)
        g.fillStyle = cs.getPropertyValue('--c' + (i % 8 + 1)).trim(); g.globalAlpha = 0.3 + v * 0.7
        g.fillRect(i * bw + 1, H - hh, bw - 2, hh)
      }
      g.globalAlpha = 1
    })
  }, [])
  return <canvas ref={ref} className="viz" />
}