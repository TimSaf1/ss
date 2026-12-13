import React, { useEffect, useRef, useState } from 'react'
import { useDB, set, get, me, TR, uid, dn, cx } from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Panel, Field, Inp, Sel, Av, ULink, toast, modal } from '../lib/ui'

export default function Live() {
  const S = useDB()
  const u = me()
  const [active, setActive] = useState(S.rooms[0]?.id || null)
  const [text, setText] = useState('')
  const cv = useRef(null)
  const room = S.rooms.find(r => r.id === active)
  const cur = room ? TR(room.playlist[room.index]) : null

  useEffect(() => {
    const buf = new Uint8Array(1024)
    let ph = 0
    return onTick((t, dt) => {
      const el = cv.current
      if (!el) return
      ph += dt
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
      const n = 56, bw = W / n
      for (let i = 0; i < n; i++) {
        const v = an && A.playing() ? buf[i * 3] / 255 : (Math.sin(i * 0.32 + ph * 2) * 0.5 + 0.5) * 0.18
        const hh = Math.max(2, v * H * 0.92)
        g.fillStyle = cs.getPropertyValue('--c' + (i % 8 + 1)).trim()
        g.globalAlpha = 0.3 + v * 0.7
        g.fillRect(i * bw + 1.5, H - hh, bw - 3, hh)
      }
      g.globalAlpha = 1
    })
  }, [])

  const advance = id => {
    const r = get().rooms.find(x => x.id === id)
    if (!r || !r.playlist.length) return
    let i
    if (r.logic === 'shuffle') i = Math.floor(Math.random() * r.playlist.length)
    else if (r.logic === 'one') i = r.index
    else i = (r.index + 1) % r.playlist.length
    set(s => ({ ...s, rooms: s.rooms.map(x => x.id === id ? { ...x, index: i } : x) }))
    const t = TR(r.playlist[i])
    if (t) A.playTrack(t, { onEnd: () => advance(id) })
  }
  const play = r => {
    set(s => ({ ...s, rooms: s.rooms.map(x => x.id === r.id ? { ...x, listeners: x.listeners.includes(u.id) ? x.listeners : [...x.listeners, u.id] } : x) }))
    const t = TR(r.playlist[r.index])
    if (t) A.playTrack(t, { onEnd: () => advance(r.id) })
    setActive(r.id)
    toast('Вы в комнате «' + r.name + '»')
  }
  const send = () => {
    if (!text.trim() || !room) return
    set(s => ({ ...s, rooms: s.rooms.map(x => x.id === room.id ? { ...x, msgs: [...x.msgs, { id: uid('rmm'), authorId: u.id, at: Date.now(), text: text.trim() }] } : x) }))
    setText('')
  }
  const move = (i, d) => {
    const pl = [...room.playlist]
    const j = i + d
    if (j < 0 || j >= pl.length) return
    const tmp = pl[i]; pl[i] = pl[j]; pl[j] = tmp
    set(s => ({ ...s, rooms: s.rooms.map(x => x.id === room.id ? { ...x, playlist: pl } : x) }))
  }

  return (
    <div className="pin">
      <header className="eh">
        <div><span className="ek">эфир</span><h1 className="et">Живые комнаты</h1></div>
        <div className="etools">
          <Btn kind="pri" size="sm" icon="plus" onClick={() => modal('Новая комната', close => <RoomForm close={close} onDone={play} />, true)}>
            Создать комнату
          </Btn>
        </div>
      </header>
      <Panel title={room ? room.name : 'Выберите комнату'} right={room && <span className="mono sub">{room.listeners.length} слушают</span>}>
        <canvas ref={cv} className="viz tall" />
        <div className="now">
          {room?.live && <span className="liveb"><i />В ЭФИРЕ</span>}
          {cur ? <><b>{cur.name}</b><ULink id={cur.ownerId} size={20} /></> : <span className="sub">Плейлист пуст</span>}
          <div className="grow" />
          {room && (
            <>
              <Btn kind="pri" size="sm" icon="play" onClick={() => play(room)}>Слушать</Btn>
              <Btn icon="bolt" kind="gh" size="sm" onClick={() => advance(room.id)}>Следующий</Btn>
              <Btn icon="close" kind="gh" size="sm" onClick={() => {
                set(s => ({ ...s, rooms: s.rooms.map(x => x.id === room.id ? { ...x, listeners: x.listeners.filter(v => v !== u.id) } : x) }))
                A.stop()
                toast('Вы вышли из комнаты')
              }}>Выйти</Btn>
            </>
          )}
        </div>
      </Panel>
      <div className="airgrid">
        <div className="rooms">
          {S.rooms.map(r => (
            <article key={r.id} className={cx('panel room', active === r.id && 'on')}>
              <Av user={r.ownerId} size={40} />
              <div className="roomi">
                <b>{r.name}</b><ULink id={r.ownerId} size={20} />
                <span className="sub mono">
                  {r.playlist.length} треков · {({ order: 'по порядку', shuffle: 'случайно', one: 'повтор одного' })[r.logic]}
                </span>
              </div>
              <span className="mono sub"><I n="users" s={14} /> {r.listeners.length}</span>
              <Btn kind="gh" size="sm" onClick={() => setActive(r.id)}>Открыть</Btn>
              <Btn kind="pri" size="sm" icon="play" onClick={() => play(r)}>Слушать</Btn>
            </article>
          ))}
        </div>
        <div className="liveside">
          {room && (
            <Panel title="Плейлист комнаты" right={
              <Sel value={room.logic} className="small"
                onChange={v => set(s => ({ ...s, rooms: s.rooms.map(x => x.id === room.id ? { ...x, logic: v } : x) }))}
                opts={[['order', 'По порядку'], ['shuffle', 'Случайно'], ['one', 'Повтор одного']]} />
            }>
              <div className="playlist">
                {room.playlist.map((tid, i) => {
                  const t = TR(tid)
                  if (!t) return null
                  return (
                    <div key={tid + i} className={cx('plrow', room.index === i && 'on')}>
                      <span className="mono sub">{i + 1}</span>
                      <button className="plname" onClick={() => {
                        set(s => ({ ...s, rooms: s.rooms.map(x => x.id === room.id ? { ...x, index: i } : x) }))
                        A.playTrack(t, { onEnd: () => advance(room.id) })
                      }}>{t.name}</button>
                      <span className="mono sub">{t.bpm}</span>
                      {room.ownerId === u.id && (
                        <span className="plbtns">
                          <button className="mini" title="Выше" onClick={() => move(i, -1)}>↑</button>
                          <button className="mini" title="Ниже" onClick={() => move(i, 1)}>↓</button>
                          <button className="mini" title="Убрать" onClick={() => set(s => ({ ...s, rooms: s.rooms.map(x => x.id === room.id ? { ...x, playlist: x.playlist.filter((_, j) => j !== i), index: 0 } : x) }))}>×</button>
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
              {room.ownerId === u.id && (
                <Sel value="" onChange={v => v && set(s => ({ ...s, rooms: s.rooms.map(x => x.id === room.id ? { ...x, playlist: [...x.playlist, v] } : x) }))}
                  opts={[['', 'Добавить трек…'], ...S.tracks.map(t => [t.id, t.name])]} />
              )}
            </Panel>
          )}
          <Panel title="Чат комнаты">
            <div className="msgs small">
              {room?.msgs.map(m => <div className="cmt" key={m.id}><ULink id={m.authorId} size={26} /><p>{m.text}</p></div>)}
              {!room?.msgs.length && <p className="hint">Сообщений пока нет.</p>}
            </div>
            <div className="cform">
              <Inp placeholder={room ? 'Написать в комнату…' : 'Выберите комнату'} disabled={!room}
                value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send() }} />
              <Btn icon="up" kind="pri" size="sm" disabled={!room} onClick={send} />
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}

function RoomForm({ close, onDone }) {
  const S = useDB()
  const u = me()
  const [name, setName] = useState('')
  const [pl, setPl] = useState([])
  const [logic, setLogic] = useState('order')
  return (
    <div className="form">
      <Field label="Название"><Inp value={name} placeholder="Ночная смена" onChange={e => setName(e.target.value)} /></Field>
      <Field label="Логика переключения">
        <Sel value={logic} onChange={setLogic} opts={[['order', 'По порядку, по кругу'], ['shuffle', 'Случайный трек'], ['one', 'Повтор одного']]} />
      </Field>
      <div>
        <span className="ctl-l">Плейлист · {pl.length}</span>
        <div className="picklist">
          {S.tracks.map(t => (
            <button key={t.id} className={cx('pick', pl.includes(t.id) && 'on')}
              onClick={() => setPl(pl.includes(t.id) ? pl.filter(x => x !== t.id) : [...pl, t.id])}>
              <span className="gav"><I n="disc" s={16} /></span>
              <span><b>{t.name}</b><span className="sub mono">{dn(t.ownerId)} · {t.bpm} BPM</span></span>
              {pl.includes(t.id) && <span className="mono">{pl.indexOf(t.id) + 1}</span>}
            </button>
          ))}
        </div>
      </div>
      <Btn kind="pri" icon="live" onClick={() => {
        if (!name.trim()) { toast('Название обязательно', { tone: 'warn' }); return }
        if (!pl.length) { toast('Добавьте хотя бы один трек', { tone: 'warn' }); return }
        const r = { id: uid('rm'), ownerId: u.id, name: name.trim(), live: true, playlist: pl, logic, index: 0, listeners: [u.id], msgs: [] }
        set(s => ({ ...s, rooms: [r, ...s.rooms] }))
        close()
        onDone(r)
      }}>Создать и начать эфир</Btn>
    </div>
  )
}