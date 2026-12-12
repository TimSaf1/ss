import React, { useEffect, useRef, useState } from 'react'
import { useStore, patch } from '../lib/store'
import { ROOMS } from '../lib/seed'
import { Panel, Btn, Icon, Avatar, cx } from '../lib/ui'
import { onTick } from '../lib/ticker'
import * as A from '../lib/audio'

export default function Air({ toast, playing, setPlaying }) {
  const air = useStore(s => s.air)
  const user = useStore(s => s.user)
  const [msg, setMsg] = useState('')
  const [drift, setDrift] = useState({})
  const cv = useRef(null)
  const room = ROOMS.find(r => r.id === air.joined)

  useEffect(() => {
    const id = setInterval(() => setDrift(Object.fromEntries(ROOMS.map(r => [r.id, Math.round((Math.random() - 0.45) * 9)]))), 4200)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const el = cv.current; if (!el) return
    const fit = () => {
      const r = el.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1)
      el.width = r.width * dpr; el.height = r.height * dpr
      el.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    fit()
    const ro = new ResizeObserver(fit); ro.observe(el)
    const buf = new Uint8Array(512)
    let ph = 0
    const stop = onTick((t, dt) => {
      ph += dt
      const g = el.getContext('2d'), r = el.getBoundingClientRect(), W = r.width, H = r.height
      const css = getComputedStyle(el)
      g.clearRect(0, 0, W, H)
      const an = A.getAnalyser()
      if (an) an.getByteFrequencyData(buf)
      const n = 56, bw = W / n
      for (let i = 0; i < n; i++) {
        const v = an && A.isPlaying() ? buf[i * 3] / 255 : (Math.sin(i * 0.32 + ph * 2) * 0.5 + 0.5) * 0.22
        const h = Math.max(2, v * H * 0.92)
        const c = css.getPropertyValue(`--c${(i % 8) + 1}`).trim()
        g.fillStyle = c; g.globalAlpha = 0.35 + v * 0.65
        g.fillRect(i * bw + 1.5, H - h, bw - 3, h)
      }
      g.globalAlpha = 1
    })
    return () => { stop(); ro.disconnect() }
  }, [])

  const join = r => {
    A.uiClick()
    if (air.joined === r.id) { patch('air', a => ({ ...a, joined: null })); toast('Ты вышел из комнаты'); return }
    patch('air', a => ({ ...a, joined: r.id }))
    if (r.bpm) { patch('master', m => ({ ...m, bpm: r.bpm })); A.applyMaster() }
    setPlaying(A.play('studio'))
    toast(`Ты в комнате «${r.name}»`)
  }
  const send = () => {
    const t = msg.trim(); if (!t) return
    patch('air', a => ({ ...a, messages: [...a.messages, { id: 'm' + Date.now(), name: user.name, color: user.color, text: t }] }))
    setMsg(''); A.blip(1040, 0.05, 'sine', 0.06)
  }

  return (
    <div className="page-in air">
      <header className="env-head">
        <div><span className="env-k">эфир · живые комнаты</span><h1 className="env-t">Слушаем вместе</h1></div>
        <div className="env-tools">
          <Btn kind={playing ? 'pri' : ''} icon={playing ? 'stop' : 'play'} onClick={() => setPlaying(A.toggle('studio'))}>{playing ? 'Стоп' : 'Включить звук'}</Btn>
        </div>
      </header>

      <Panel title={room ? `В эфире · ${room.name}` : 'Выбери комнату'} className="airpanel">
        <canvas ref={cv} className="spectrum" />
        <div className="now">
          {room ? <>
            <span className="live"><i />В ЭФИРЕ</span>
            <b>{room.track}</b><span className="sub">{room.host} · {room.genre}{room.bpm ? ` · ${room.bpm} BPM` : ''}</span>
            <span className="grow" />
            <span className="mono">{room.listeners + (drift[room.id] || 0)} слушают</span>
            <Btn size="sm" kind="gh" onClick={() => join(room)}>Выйти</Btn>
          </> : <><span className="sub">Комната не выбрана — визуализатор показывает фон сети.</span><span className="grow" /><span className="mono">{ROOMS.reduce((a, r) => a + r.listeners, 0)} в эфире</span></>}
        </div>
      </Panel>

      <div className="air-grid">
        <div className="rooms">
          {ROOMS.map(r => (
            <article key={r.id} className={cx('room panel', air.joined === r.id && 'on')} style={{ '--kc': `var(${r.color})` }}>
              <Avatar name={r.host} color={r.color} size={42} />
              <div className="room-i"><b>{r.name}</b><span className="sub">{r.host} · {r.genre}</span></div>
              <div className="room-n mono"><Icon n="profile" s={14} />{r.listeners + (drift[r.id] || 0)}</div>
              <Btn size="sm" kind={air.joined === r.id ? 'on' : 'pri'} icon={air.joined === r.id ? 'check' : 'play'} onClick={() => join(r)}>
                {air.joined === r.id ? 'Внутри' : 'Зайти'}
              </Btn>
            </article>
          ))}
        </div>

        <Panel title="Чат комнаты" className="chatpanel">
          <div className="chat">
            {air.messages.map(m => (
              <div key={m.id} className="cmt"><Avatar name={m.name} color={m.color} size={28} /><div><b>{m.name}</b><p>{m.text}</p></div></div>
            ))}
          </div>
          <div className="cmt-form">
            <input className="inp" placeholder={room ? 'Написать в комнату…' : 'Сначала зайди в комнату'} disabled={!room}
              value={msg} onChange={e => setMsg(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send() }} />
            <Btn kind="pri" size="sm" icon="up" onClick={send} disabled={!room} />
          </div>
        </Panel>
      </div>
    </div>
  )
}