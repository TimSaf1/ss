import React, { useState, useEffect } from 'react'
import { useStore, patch, resetAll, store } from '../lib/store'
import { Slider, Stepper, Toggle, Btn, Scope, cx } from '../lib/ui'
import * as A from '../lib/audio'
import { rng } from '../lib/seed'

export default function MasterBar({ toast, playing, setPlaying }) {
  const m = useStore(s => s.master)
  const theme = useStore(s => s.theme)
  const glow = useStore(s => s.glow)
  const [busy, setBusy] = useState(false)
  const set = (k, v) => { patch('master', { ...m, [k]: v }); A.applyMaster() }

  useEffect(() => { A.applyMaster() }, [m.vol, m.cutoff, m.verb])

  const randomize = () => {
    const r = rng(Date.now() % 9999)
    patch('master', { ...m, bpm: 88 + Math.floor(r() * 60), swing: Math.floor(r() * 40), verb: Math.floor(r() * 60), cutoff: 1200 + Math.floor(r() * 15000) })
    const s = store.get()
    const slots = s.studio.slots.map((p, i) => {
      const q = rng((Date.now() + i * 77) % 99991)
      const n = { ...p }
      for (const k of Object.keys(n)) n[k] = n[k].map((v, j) => (k === 'kick' ? j % 8 === 0 || q() < 0.08 : k === 'hat' ? q() < 0.55 : q() < (k === 'lead' ? 0.34 : 0.2)))
      return n
    })
    patch('studio', { ...s.studio, slots, lead: Array.from({ length: 32 }, () => Math.floor(r() * 7)) })
    A.applyAll(); toast('Паттерн и мастер-секция пересобраны')
  }

  const doReset = () => { resetAll(); A.applyAll(); A.stop(); setPlaying(false); toast('Всё сброшено к заводскому паттерну', { tone: 'warn' }) }

  const wav = async () => {
    setBusy(true)
    try { const b = await A.exportWav(); A.download(b, `rezonans-${m.bpm}bpm.wav`); toast('WAV выгружен — 2 такта, 44.1 кГц') }
    catch (e) { toast('Экспорт не удался: ' + e.message, { tone: 'danger' }) }
    finally { setBusy(false) }
  }
  const json = () => {
    const s = store.get()
    A.download(new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' }), 'rezonans-project.json')
    toast('Проект сохранён в JSON')
  }

  return (
    <footer className="master" aria-label="Мастер-секция">
      <div className="master-in">
        <div className="mgroup transport">
          <Btn kind={playing ? 'pri' : ''} icon={playing ? 'stop' : 'play'} title={playing ? 'Стоп' : 'Играть'}
            onClick={() => { const p = A.toggle(A.getSource()); setPlaying(p) }} />
          <Stepper label="Темп" value={m.bpm} min={60} max={190} unit=" BPM" onChange={v => set('bpm', v)} />
          <Scope analyser={A.getAnalyser} />
        </div>
        <div className="msep" />
        <div className="mgroup">
          <Slider label="Громкость" value={m.vol} min={0} max={1} step={0.01} onChange={v => set('vol', v)} />
          <Slider label="Свинг" value={m.swing} min={0} max={60} unit="%" onChange={v => set('swing', v)} />
          <Slider label="Реверб" value={m.verb} min={0} max={100} unit="%" onChange={v => set('verb', v)} />
          <Slider label="Фильтр" value={m.cutoff} min={300} max={18000} step={100} unit="Гц" w={104} onChange={v => set('cutoff', v)} />
        </div>
        <div className="msep" />
        <div className="mgroup">
          <Slider label="Частицы" value={m.density} min={0} max={2} step={0.1} onChange={v => set('density', v)} />
          <Slider label="Переход" value={m.speed} min={0.5} max={2} step={0.1} unit="×" onChange={v => set('speed', v)} />
          <Toggle label="Свечение" on={glow} onChange={v => patch('glow', v)} />
        </div>
        <div className="msep" />
        <div className="mgroup">
          <Btn size="sm" icon="reset" title="Сброс" onClick={doReset} />
          <Btn size="sm" icon="dice" title="Случайно" onClick={randomize} />
          <Btn size="sm" icon="down" title="Скачать WAV" onClick={wav} disabled={busy}>{busy ? '…' : 'WAV'}</Btn>
          <Btn size="sm" icon="save" title="Скачать проект" onClick={json} />
        </div>
      </div>
    </footer>
  )
}