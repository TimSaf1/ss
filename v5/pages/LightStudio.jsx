import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useDB, set, get, me, uid, cl, cx, inst, INST, PACKS, DRUMS, FXD, FXT, newFX, suggest, mk, seedOf } from '../lib/core'
import { preloadKits, kitReady } from '../lib/samples'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Panel, Field, Inp, Sel, Slider, Stepper, Toggle, Empty, toast, modal } from '../lib/ui'

const energyOf = p => cl((p.notes.reduce((a, n) => a + n.vel, 0) / Math.max(1, p.notes.length)) * (p.bpm / 150), 0, 1)

export default function LightStudio({ onSwitch }) {
  const S = useDB(), u = me()
  const [bpm, setBpm] = useState(110), [bars, setBars] = useState(2), [quant, setQuant] = useState(true)
  const [keySel, setKeySel] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [recArm, setRecArm] = useState(false)
  const [phase, setPhase] = useState(0)
  const [layers, setLayers] = useState(() => [{ id: uid('ly'), name: 'Слой 1', hits: [], vol: 0.9, mute: false, solo: false, shift: 0, fx: [] }])
  const [activeId, setActiveId] = useState(null)
  const [openPack, setOpenPack] = useState(PACKS[0]?.id)
  const startRef = useRef(0), phaseRef = useRef(0), strip = useRef(null)

  const spb = 60 / bpm
  const loopSec = bars * 4 * spb
  const active = layers.find(l => l.id === activeId) || layers[0]
  const rootMidi = 60 + keySel
  const drumKits = useMemo(() => INST.filter(i => i.kind === 'drum').map(i => i.id), [])
  useEffect(() => { preloadKits(drumKits) }, [])
  useEffect(() => { if (!layers.find(l => l.id === activeId)) setActiveId(layers[0]?.id || null) }, [layers.length])

  const voice = (itemId, pad) => {
    const I = inst(itemId)
    if (I.kind === 'drum') A.note(36 + (pad || 0), { inst: itemId, params: I.def })
    else A.note(rootMidi, { inst: itemId, params: I.def })
  }
  const tap = (itemId, pad) => {
    voice(itemId, pad)
    if (playing && recArm && active) {
      const ph = phaseRef.current
      const q = quant ? spb / 4 : 0.001
      const t = Math.round(ph / q) * q % loopSec
      setLayers(ls => ls.map(l => l.id === active.id ? { ...l, hits: [...l.hits, { t, itemId, pad: pad || 0 }] } : l))
    }
  }

  useEffect(() => {
    if (!playing) return
    startRef.current = performance.now(); phaseRef.current = 0
    const iv = setInterval(() => {
      const ph = ((performance.now() - startRef.current) / 1000) % loopSec
      const prev = phaseRef.current
      phaseRef.current = ph; setPhase(ph)
      const soloAny = layers.some(l => l.solo && !l.mute)
      for (const L of layers) {
        if (L.mute || (soloAny && !L.solo)) continue
        const sh = (L.shift || 0) * spb
        for (const h of L.hits) {
          const ht = (((h.t + sh) % loopSec) + loopSec) % loopSec
          const crossed = prev < ph ? (ht > prev && ht <= ph) : (ht > prev || ht <= ph)
          if (crossed) voice(h.itemId, h.pad)
        }
      }
    }, 30)
    return () => clearInterval(iv)
  }, [playing, layers, bpm, bars])

  useEffect(() => onTick(() => {
    const el = strip.current; if (!el) return
    const dpr = Math.min(2, window.devicePixelRatio || 1), r = el.getBoundingClientRect()
    if (el.width !== Math.round(r.width * dpr)) { el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr) }
    const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const W = r.width, H = r.height, cs = getComputedStyle(el)
    g.clearRect(0, 0, W, H); g.fillStyle = cs.getPropertyValue('--bg2').trim(); g.fillRect(0, 0, W, H)
    const rh = H / Math.max(1, layers.length)
    layers.forEach((L, i) => {
      const y = i * rh
      g.strokeStyle = cs.getPropertyValue('--ln').trim(); g.globalAlpha = 0.5
      g.beginPath(); g.moveTo(0, y + rh - 0.5); g.lineTo(W, y + rh - 0.5); g.stroke(); g.globalAlpha = 1
      const sh = (L.shift || 0) * spb
      g.fillStyle = L.mute ? cs.getPropertyValue('--tx3').trim() : cs.getPropertyValue('--c3').trim()
      for (const h of L.hits) {
        const ht = (((h.t + sh) % loopSec) + loopSec) % loopSec
        const x = ht / loopSec * W
        g.globalAlpha = 0.85; g.fillRect(x - 1, y + 3, 2, rh - 6)
      }
      g.globalAlpha = 1
    })
    const px = phase / loopSec * W
    g.strokeStyle = cs.getPropertyValue('--c1').trim(); g.lineWidth = 2
    g.beginPath(); g.moveTo(px, 0); g.lineTo(px, H); g.stroke()
  }), [layers, phase, loopSec, spb])

  const updLayer = (id, pt) => setLayers(ls => ls.map(l => l.id === id ? { ...l, ...pt } : l))
  const addLayer = () => { const l = { id: uid('ly'), name: 'Слой ' + (layers.length + 1), hits: [], vol: 0.9, mute: false, solo: false, shift: 0, fx: [] }; setLayers([...layers, l]); setActiveId(l.id); toast('Слой добавлен и вооружён для записи') }
  const dupLayer = id => { const src = layers.find(l => l.id === id); if (!src) return; const cp = { ...src, id: uid('ly'), name: src.name + ' копия', hits: [...src.hits], fx: JSON.parse(JSON.stringify(src.fx || [])) }; setLayers([...layers, cp]); toast('Слой дублирован') }
  const fxModal = L => modal('Эффекты слоя · ' + L.name, close => <LayerFx layer={L} apply={fx => { updLayer(L.id, { fx }); close(); toast('Эффекты слоя применены') }} />, true)

  const buildProject = name => {
    const tracks = [], notes = []
    layers.forEach(L => {
      const byInst = {}
      L.hits.forEach(h => { (byInst[h.itemId] = byInst[h.itemId] || []).push(h) })
      Object.entries(byInst).forEach(([iid, hs]) => {
        const I = inst(iid), tid = uid('k')
        tracks.push({ id: tid, name: L.name + ' · ' + I.name, kind: 'inst', inst: iid, gain: L.vol, pan: 0, mute: L.mute, solo: L.solo, params: { ...I.def }, fx: JSON.parse(JSON.stringify(L.fx || [])) })
        hs.forEach(h => notes.push({ id: uid('n'), trackId: tid, t: h.t / spb, len: I.kind === 'drum' ? 0.25 : 0.5, pitch: I.kind === 'drum' ? 36 + (h.pad || 0) : rootMidi, vel: 0.85, fx: [], drive: 0.15, tone: 0.5 }))
      })
    })
    return { id: uid('pr'), ownerId: u.id, name, bpm, bars, genre: 'Lo-fi Hip-Hop', root: 0, scale: 'minor', snap: quant, region: null, loop: true, updatedAt: Date.now(), tracks, notes, clips: [], automation: [] }
  }
  const publish = () => {
    const total = layers.reduce((a, l) => a + l.hits.length, 0)
    if (!total) { toast('Сначала наиграйте хотя бы один слой', { tone: 'warn' }); return }
    const proj = buildProject('Луп ' + new Date().toLocaleTimeString('ru-RU').slice(0, 5))
    const sug = suggest(bpm, 0.5, [...new Set(layers.flatMap(l => l.hits.map(h => h.itemId)))])
    modal('Публикация лупа', close => <LightPublish proj={proj} sug={sug} close={close} />, true)
  }

  return <div className="pin">
    <header className="eh">
      <div><span className="ek">лёгкая студия · лупер</span><h1 className="et">Наигрывай слои по кругу</h1></div>
      <div className="etools">
        <Btn icon="studio" kind="gh" size="sm" onClick={onSwitch}>Профессиональная студия</Btn>
        <Btn kind={playing ? 'pri' : ''} icon={playing ? 'stop' : 'play'} onClick={() => { setPlaying(!playing); setPhase(0) }}>{playing ? 'Стоп' : 'Играть loop'}</Btn>
        <Btn icon="mic" kind={recArm ? 'pri' : 'gh'} size="sm" onClick={() => setRecArm(!recArm)} title={recArm ? 'Запись слога включена' : 'Вооружить запись'}>{recArm ? 'REC' : 'REC off'}</Btn>
        <Btn icon="plus" kind="gh" size="sm" onClick={addLayer}>Слой</Btn>
        <Btn icon="up" kind="pri" size="sm" onClick={publish}>Опубликовать</Btn>
      </div>
    </header>
    <div className="dawbar">
      <Stepper label="Темп" value={bpm} min={60} max={200} unit="BPM" onChange={setBpm} />
      <Sel value={String(bars)} onChange={v => setBars(parseInt(v, 10))} opts={[['1', '1 такт'], ['2', '2 такта'], ['4', '4 такта']]} />
      <Toggle label="Квант 1/16" on={quant} onChange={setQuant} />
      <Sel value={String(keySel)} onChange={v => setKeySel(parseInt(v, 10))} opts={Array.from({ length: 12 }, (_, i) => [String(i), 'Тоника: ' + ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][i]])} />
      <div className="grow" /><span className="mono sub">{(phase / spb).toFixed(2)} / {bars * 4} долей</span>
    </div>
    <div className="lopg">
      <Panel title="Слои лупера" right={<span className="sub">сдвиг, эффекты, дублирование — у каждого слоя свои</span>}>
        <canvas ref={strip} className="stripcv" style={{ height: Math.max(60, layers.length * 26) }} />
        <div className="loplayers">
          {layers.map(L => (
            <div key={L.id} className={cx('loplayer', active?.id === L.id && 'on')}>
              <button className="layname2" onClick={() => setActiveId(L.id)}>{L.name}</button>
              <span className="mono sub">{L.hits.length}</span>
              <Slider label="Сдвиг" value={L.shift} min={-4} max={4} step={0.25} unit=" д." w={110} onChange={v => updLayer(L.id, { shift: v })} />
              <Slider label="Громк." value={L.vol} min={0} max={1} step={0.01} w={90} onChange={v => updLayer(L.id, { vol: v })} />
              <button className={cx('mini', L.mute && 'on')} onClick={() => updLayer(L.id, { mute: !L.mute })}>M</button>
              <button className={cx('mini', L.solo && 'on')} onClick={() => updLayer(L.id, { solo: !L.solo })}>S</button>
              <Btn icon="bolt" kind="gh" size="sm" onClick={() => fxModal(L)}>FX · {L.fx?.length || 0}</Btn>
              <Btn icon="copy" kind="gh" size="sm" onClick={() => dupLayer(L.id)} />
              <Btn icon="reset" kind="gh" size="sm" onClick={() => updLayer(L.id, { hits: [] })} />
              <Btn icon="trash" kind="gh" size="sm" onClick={() => setLayers(ls => ls.filter(x => x.id !== L.id))} />
            </div>
          ))}
        </div>
        <p className="hint">Нажмите REC и играйте на пэдах справа — попадания пишутся в активный слой и зацикливаются. Сдвиг двигает весь слой по доле, FX применяются к слою при публикации.</p>
      </Panel>
      <Panel title="Пэды звуков (по пакам отдельно)">
        <div className="padpacks">
          {PACKS.map(pk => (
            <div className="padpack" key={pk.id}>
              <button className="padpackh" style={{ '--kc': `var(${pk.hue})` }} onClick={() => setOpenPack(openPack === pk.id ? null : pk.id)}>
                <b>{pk.name}</b><span className="sub">{openPack === pk.id ? 'скрыть' : 'показать'} · {pk.items.length}</span>
              </button>
              {openPack === pk.id && (
                <div className="padgrid">
                  {pk.items.map(([id, nm, kind]) => (kind === 'drum'
                    ? DRUMS.map((d, i) => (
                      <button key={id + i} className={cx('padbtn', kitReady(id) && 'wav')} style={{ '--kc': `var(${pk.hue})` }} onPointerDown={() => tap(id, i)}>
                        <span>{d}</span><i>{nm.split(' ')[0]}</i>
                      </button>))
                    : <button key={id} className="padbtn wide" style={{ '--kc': `var(${pk.hue})` }} onPointerDown={() => tap(id, null)}>
                      <span>{nm}</span><i>тон {['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♊', 'B'][keySel] || 'C'}</i>
                    </button>)).flat ? pk.items.map(([id, nm, kind]) => (kind === 'drum' ? DRUMS.map((d, i) => (
                      <button key={id + i} className={cx('padbtn', kitReady(id) && 'wav')} style={{ '--kc': `var(${pk.hue})` }} onPointerDown={() => tap(id, i)}>
                        <span>{d}</span><i>{nm.split(' ')[0]}</i>
                      </button>)) : <button key={id} className="padbtn wide" style={{ '--kc': `var(${pk.hue})` }} onPointerDown={() => tap(id, null)}>
                      <span>{nm}</span><i>синт</i>
                    </button>)).flat() : null}
                </div>
              )}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  </div>
}

function LayerFx({ layer, apply }) {
  const [arr, setArr] = useState(() => JSON.parse(JSON.stringify(layer.fx || [])))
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
              <Slider key={k} label={k} value={f.params[k]} min={spec[0]} max={spec[1]} step={(spec[1] - spec[0]) / 100} unit={spec[3]} w={110}
                onChange={v => setArr(a => a.map((x, j) => j === i ? { ...x, params: { ...x.params, [k]: v } } : x))} />
            ))}
          </div>
        </div>
      })}
      {!arr.length && <Empty text="Эффектов нет — добавьте ниже." />}
    </div>
    <div className="chips" style={{ marginTop: 12 }}>
      {FXT.map(t => <button key={t} className="chip" style={{ '--e1': `var(${FXD[t].h})` }} onClick={() => setArr(a => [...a, newFX(t)])}><I n="plus" s={13} />{FXD[t].n}</button>)}
    </div>
    <div className="chips" style={{ marginTop: 14 }}><Btn kind="pri" icon="check" onClick={() => apply(arr)}>Применить к слою</Btn></div>
  </div>
}

function LightPublish({ proj, sug, close }) {
  const [name, setName] = useState(proj.name)
  const [genre, setGenre] = useState(sug[0] || proj.genre)
  const [recent, setRecent] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = async mode => {
    if (!name.trim()) { toast('Название обязательно', { tone: 'warn' }); return }
    if (mode !== 'project') setBusy(true)
    try {
      if (mode === 'project') {
        set(s => ({ ...s, projects: [{ ...proj, name: name.trim() }, ...s.projects] }))
        close(); toast('Сохранено как проект — откроется в профессиональной студии')
        return
      }
      const r = await A.renderProject({ ...proj, name: name.trim() })
      if (mode === 'wav') { A.download(A.wav(r.buf), name.replace(/\s+/g, '-') + '.wav'); toast('WAV выгружен'); setBusy(false); return }
      const track = {
        id: uid('t'), ownerId: proj.ownerId, projectId: proj.id, name: name.trim(), genre,
        bpm: proj.bpm, bars: proj.bars, seed: seedOf(proj.id + name), scale: proj.scale, root: proj.root, energy: energyOf(proj),
        snap: JSON.parse(JSON.stringify({ ...proj, name: name.trim(), clips: [] })), peaks: r.peaks, duration: r.duration, bouncedAt: Date.now(),
        likes: [], createdAt: Date.now(), plays: { [mk()]: 0 }, recent, region: null
      }
      set(s => ({ ...s, tracks: [track, ...s.tracks] }))
      close(); toast('Луп отрендерен и опубликован' + (recent ? ' и в «Недавние биты»' : ''))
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