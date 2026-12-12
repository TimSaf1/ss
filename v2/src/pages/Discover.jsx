import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useDB, me, cx, fmt, monthKey, prevMonthKey, monthLabel, dname, trackById, GENRES, clamp } from '../lib/core'
import * as API from '../lib/api'
import * as A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { Panel, Btn, Icon, Avatar, UserLink, Modal, Field, Tabs, Empty, Delta, Slider } from '../lib/ui'
import { TrackChip } from './Social'

export function Charts({ toast }) {
  const tracks = useDB(s => s.tracks), charts = useDB(s => s.charts)
  const [tab, setTab] = useState('tracks')
  const [q, setQ] = useState(''), [genre, setGenre] = useState('')
  const [sort, setSort] = useState({ k: 'cur', dir: -1 })
  useEffect(() => { API.refreshCharts() }, [])
  useEffect(() => { const id = setInterval(() => API.refreshCharts(), 60000); return () => clearInterval(id) }, [])
  const cm = monthKey(), pm = prevMonthKey()
  const rows = useMemo(() => {
    let l = tracks.map(t => ({ ...t, cur: t.plays[cm] || 0, prev: t.plays[pm] || 0, pos: charts.rank[t.id] || 99, delta: (charts.prevRank[t.id] || 99) - (charts.rank[t.id] || 99) }))
    if (q) l = l.filter(t => (t.name + dname(t.ownerId)).toLowerCase().includes(q.toLowerCase()))
    if (genre) l = l.filter(t => t.genre === genre)
    return l.sort((a, b) => (a[sort.k] > b[sort.k] ? 1 : -1) * sort.dir)
  }, [tracks, charts, q, genre, sort, cm, pm])
  const authors = useMemo(() => API.authorRanking(), [tracks, cm])
  const genreAgg = useMemo(() => {
    const map = {}
    tracks.forEach(t => { map[t.genre] = map[t.genre] || { cur: 0, prev: 0 }; map[t.genre].cur += t.plays[cm] || 0; map[t.genre].prev += t.plays[pm] || 0 })
    return Object.entries(map).sort((a, b) => b[1].cur - a[1].cur).slice(0, 8)
  }, [tracks, cm, pm])
  const max = Math.max(1, ...genreAgg.map(([, v]) => v.cur))
  const hues = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8']
  const th = (k, l) => <th><button className={cx('th', sort.k === k && 'on')} onClick={() => { A.click(); setSort(s => ({ k, dir: s.k === k ? -s.dir : -1 })) }}>{l}<i className={cx('arrow', sort.k === k && sort.dir === 1 && 'up')} /></button></th>

  return <div className="page-in" data-env="charts">
    <header className="env-head">
      <div><span className="env-k">чарты · {monthLabel(cm)}</span><h1 className="env-t">Итоги месяца</h1></div>
      <div className="env-tools">
        <label className="search"><Icon n="search" s={16} /><input className="inp" placeholder="Трек или автор" value={q} onChange={e => setQ(e.target.value)} /></label>
        <select className="inp sel" value={genre} onChange={e => setGenre(e.target.value)}>
          <option value="">Все жанры</option>{[...new Set(tracks.map(t => t.genre))].map(g => <option key={g} value={g}>{g}</option>)}
        </select>
        <Btn size="sm" kind="gh" icon="reset" onClick={() => { API.refreshCharts(); toast('Чарт пересчитан') }}>Пересчитать</Btn>
      </div>
    </header>
    <p className="hint">Сравнение с {monthLabel(pm)}. Пересчёт происходит автоматически при смене месяца и каждую минуту.</p>
    <Tabs items={[['tracks', 'Топ треков'], ['authors', 'Топ авторов'], ['genres', 'Жанры']]} value={tab} onChange={setTab} />

    {tab === 'tracks' && <>
      <div className="podium">{rows.slice(0, 3).map((t, i) => <article key={t.id} className={cx('pod panel', 'p' + i)} style={{ '--kc': `var(${hues[i]})` }}>
        <span className="pod-n mono">{i + 1}</span><Avatar user={t.ownerId} size={42} />
        <div className="pod-i"><b>{t.name}</b><UserLink id={t.ownerId} size={20} bold={false} showAvatar={false} /></div>
        <Delta v={t.delta} /><span className="mono pod-p">{fmt(t.cur)}</span>
        <Btn size="sm" kind="gh" icon={A.isPlaying('track', t.id) ? 'pause' : 'play'} onClick={() => A.toggleTrack(t, dname(t.ownerId))} />
      </article>)}</div>
      <Panel title={`Таблица · ${rows.length}`} pad={false}>
        <div className="tablewrap"><table className="table">
          <thead><tr><th>#</th><th>Δ</th>{th('name', 'Трек')}{th('cur', monthLabel(cm))}{th('prev', monthLabel(pm))}{th('bpm', 'BPM')}<th>Тренд</th><th /></tr></thead>
          <tbody>{rows.map((t, i) => <tr key={t.id}>
            <td className="mono num">{i + 1}</td><td><Delta v={t.delta} /></td>
            <td><div className="tcell"><Avatar user={t.ownerId} size={28} /><div><b>{t.name}</b><UserLink id={t.ownerId} size={0} bold={false} showAvatar={false} /></div></div></td>
            <td className="mono">{fmt(t.cur)}</td><td className="mono sub">{fmt(t.prev)}</td><td className="mono">{t.bpm}</td>
            <td><Spark a={t.prev} b={t.cur} hue={hues[i % 8]} /></td>
            <td><Btn size="sm" kind="gh" icon={A.isPlaying('track', t.id) ? 'pause' : 'play'} onClick={() => A.toggleTrack(t, dname(t.ownerId))} /></td>
          </tr>)}</tbody>
        </table>{!rows.length && <Empty text="По фильтру ничего нет." />}</div>
      </Panel>
    </>}
    {tab === 'authors' && <Panel title="Топ авторов месяца" pad={false}>
      <div className="tablewrap"><table className="table">
        <thead><tr><th>#</th><th>Δ</th><th>Автор</th><th>Треков</th><th>{monthLabel(cm)}</th><th>{monthLabel(pm)}</th><th>Рост</th></tr></thead>
        <tbody>{authors.map((a, i) => <tr key={a.id}>
          <td className="mono num">{i + 1}</td><td><Delta v={a.delta} /></td>
          <td><UserLink id={a.id} size={30} /></td><td className="mono">{a.tracks}</td>
          <td className="mono">{fmt(a.cur)}</td><td className="mono sub">{fmt(a.prev)}</td>
          <td className={cx('mono', a.cur >= a.prev ? 'delta up' : 'delta down')}>{a.prev ? Math.round((a.cur - a.prev) / a.prev * 100) : 100}%</td>
        </tr>)}</tbody>
      </table></div>
    </Panel>}
    {tab === 'genres' && <Panel title="Жанры: месяц к месяцу">
      <svg viewBox="0 0 640 250" className="bars" role="img" aria-label="Прослушивания по жанрам">
        {genreAgg.map(([g, v], i) => {
          const x = 20 + i * 78, h = v.cur / max * 150, hp = v.prev / max * 150
          return <g key={g} className="bar" onClick={() => { setGenre(g); setTab('tracks') }}>
            <rect x={x} y={180 - hp} width="24" height={hp} rx="4" fill="var(--line2)" />
            <rect x={x + 26} y={180 - h} width="24" height={h} rx="4" fill={`var(${hues[i % 8]})`} />
            <text x={x + 25} y={172 - Math.max(h, hp)} textAnchor="middle" className="bar-v">{fmt(v.cur)}</text>
            <text x={x + 25} y={198} textAnchor="middle" className="bar-l">{g.length > 12 ? g.slice(0, 11) + '…' : g}</text>
            <text x={x + 25} y={214} textAnchor="middle" className="bar-d">{v.prev ? (v.cur >= v.prev ? '▲' : '▼') + Math.abs(Math.round((v.cur - v.prev) / v.prev * 100)) + '%' : 'новое'}</text>
          </g>
        })}
        <line x1="12" y1="180" x2="628" y2="180" stroke="var(--line)" />
        <g><rect x="470" y="14" width="12" height="12" rx="3" fill="var(--line2)" /><text x="488" y="24" className="bar-l">{monthLabel(pm)}</text>
          <rect x="556" y="14" width="12" height="12" rx="3" fill="var(--c1)" /><text x="574" y="24" className="bar-l">{monthLabel(cm)}</text></g>
      </svg>
      <p className="hint">Клик по паре столбцов открывает таблицу треков этого жанра.</p>
    </Panel>}
  </div>
}
function Spark({ a, b, hue }) {
  const pts = [a * .8, a, (a + b) / 2, b * .95, b].map((v, i) => `${i * 16},${24 - clamp(v / Math.max(a, b, 1) * 20, 0, 22)}`).join(' ')
  return <svg viewBox="0 0 66 24" className="spark"><polyline points={pts} fill="none" stroke={`var(${hue})`} strokeWidth="1.8" /></svg>
}

/* ---------------- Live ---------------- */
export function Live({ toast }) {
  const u = me()
  const rooms = useDB(s => s.rooms), tracks = useDB(s => s.tracks)
  const [active, setActive] = useState(rooms[0]?.id || null)
  const [text, setText] = useState('')
  const [create, setCreate] = useState(false)
  const [nd, setNd] = useState({ name: '', playlist: [], logic: 'order' })
  const cv = useRef(null)
  const room = rooms.find(r => r.id === active)
  const current = room ? trackById(room.playlist[room.index]) : null

  useEffect(() => {
    const el = cv.current; if (!el) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    const fit = () => { const W = el.clientWidth, H = 140; el.width = W * dpr; el.height = H * dpr; el.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0) }
    fit(); const ro = new ResizeObserver(fit); ro.observe(el)
    const buf = new Uint8Array(1024); let ph = 0
    const stop = onTick((t, dt) => {
      ph += dt
      const g = el.getContext('2d'), W = el.clientWidth, H = 140, css = getComputedStyle(el)
      g.clearRect(0, 0, W, H)
      const an = A.analyser(); if (an) an.getByteFrequencyData(buf)
      const n = 56, bw = W / n
      for (let i = 0; i < n; i++) {
        const v = an && A.T.playing ? buf[i * 3] / 255 : (Math.sin(i * .32 + ph * 2) * .5 + .5) * .18
        const h = Math.max(2, v * H * .92)
        g.fillStyle = css.getPropertyValue(`--c${i % 8 + 1}`).trim(); g.globalAlpha = .3 + v * .7
        g.fillRect(i * bw + 1.5, H - h, bw - 3, h)
      }
      g.globalAlpha = 1
    })
    return () => { stop(); ro.disconnect() }
  }, [])

  const start = r => {
    API.joinRoom(r.id)
    const tr = trackById(r.playlist[r.index])
    if (tr) A.playTrack(tr, { author: 'Эфир · ' + r.name, onEnd: () => A.roomAdvance(r.id) })
    setActive(r.id); toast('Вы в комнате «' + r.name + '»')
  }
  const move = (i, dir) => {
    const pl = [...room.playlist], j = i + dir
    if (j < 0 || j >= pl.length) return
    ;[pl[i], pl[j]] = [pl[j], pl[i]]
    API.updateRoom(room.id, { playlist: pl })
  }
  return <div className="page-in" data-env="live">
    <header className="env-head">
      <div><span className="env-k">эфир</span><h1 className="env-t">Живые комнаты</h1></div>
      <div className="env-tools"><Btn kind="pri" size="sm" icon="plus" onClick={() => setCreate(true)}>Создать комнату</Btn></div>
    </header>
    <Panel title={room ? room.name : 'Выберите комнату'} right={room && <span className="sub mono">{room.listeners.length} слушают</span>}>
      <canvas ref={cv} className="spectrum tall" />
      <div className="now">
        {room ? <>
          {room.live && <span className="live"><i />В ЭФИРЕ</span>}
          {current ? <><b>{current.name}</b><UserLink id={current.ownerId} size={22} bold={false} showAvatar={false} /></> : <span className="sub">Плейлист пуст</span>}
          <div className="grow" />
          <Btn size="sm" kind="pri" icon="play" onClick={() => start(room)}>Слушать</Btn>
          <Btn size="sm" kind="gh" icon="bolt" onClick={() => { const tr = API.nextRoomTrack(room.id); if (tr) A.playTrack(tr, { author: 'Эфир', onEnd: () => A.roomAdvance(room.id) }) }}>Следующий</Btn>
          <Btn size="sm" kind="gh" icon="close" onClick={() => { API.leaveRoom(room.id); A.stop(); toast('Вы вышли из комнаты') }}>Выйти</Btn>
        </> : <span className="sub">Комната не выбрана — визуализатор показывает фон сети.</span>}
      </div>
    </Panel>
    <div className="air-grid">
      <div className="rooms">
        {rooms.map(r => <article key={r.id} className={cx('room panel', active === r.id && 'on')}>
          <Avatar user={r.ownerId} size={40} />
          <div className="room-i"><b>{r.name}</b><UserLink id={r.ownerId} size={20} bold={false} showAvatar={false} />
            <span className="sub mono">{r.playlist.length} треков · {({ order: 'по порядку', shuffle: 'случайно', one: 'повтор одного' })[r.logic]}</span></div>
          <span className="room-n mono"><Icon n="users" s={14} />{r.listeners.length}</span>
          <Btn size="sm" kind="gh" onClick={() => { A.click(); setActive(r.id) }}>Открыть</Btn>
          <Btn size="sm" kind="pri" icon="play" onClick={() => start(r)}>Слушать</Btn>
        </article>)}
      </div>
      <div className="live-side">
        {room && <Panel title="Плейлист комнаты" right={
          <select className="inp sel small" value={room.logic} onChange={e => API.updateRoom(room.id, { logic: e.target.value })}>
            <option value="order">По порядку</option><option value="shuffle">Случайно</option><option value="one">Повтор одного</option>
          </select>}>
          <div className="playlist">
            {room.playlist.map((tid, i) => {
              const t = trackById(tid); if (!t) return null
              return <div key={tid + i} className={cx('plrow', room.index === i && 'on')}>
                <span className="mono num">{i + 1}</span>
                <button className="plname" onClick={() => { API.updateRoom(room.id, { index: i }); A.playTrack(t, { author: 'Эфир', onEnd: () => A.roomAdvance(room.id) }) }}>{t.name}</button>
                <span className="mono sub">{t.bpm}</span>
                {room.ownerId === u.id && <>
                  <button className="mini" onClick={() => move(i, -1)} aria-label="Выше">↑</button>
                  <button className="mini" onClick={() => move(i, 1)} aria-label="Ниже">↓</button>
                  <button className="mini" onClick={() => API.updateRoom(room.id, { playlist: room.playlist.filter((_, j) => j !== i), index: 0 })} aria-label="Убрать">×</button>
                </>}
              </div>
            })}
          </div>
          {room.ownerId === u.id && <select className="inp" value="" onChange={e => e.target.value && API.updateRoom(room.id, { playlist: [...room.playlist, e.target.value] })}>
            <option value="">Добавить трек…</option>{tracks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>}
        </Panel>}
        <Panel title="Чат комнаты">
          <div className="chat scroll">
            {room?.msgs.map(m => <div key={m.id} className="cmt"><UserLink id={m.authorId} size={26} /><p>{m.text}</p></div>)}
            {!room?.msgs.length && <p className="hint">Сообщений пока нет.</p>}
          </div>
          <div className="cmt-form">
            <input className="inp" placeholder={room ? 'Написать в комнату…' : 'Выберите комнату'} disabled={!room} value={text} onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { API.roomMsg(room.id, text); setText('') } }} />
            <Btn kind="pri" size="sm" icon="up" disabled={!room} onClick={() => { API.roomMsg(room.id, text); setText('') }} />
          </div>
        </Panel>
      </div>
    </div>
    <Modal open={create} onClose={() => setCreate(false)} title="Новая комната" wide>
      <div className="form">
        <Field label="Название"><input className="inp" value={nd.name} onChange={e => setNd({ ...nd, name: e.target.value })} placeholder="Ночная смена" /></Field>
        <Field label="Логика переключения">
          <select className="inp" value={nd.logic} onChange={e => setNd({ ...nd, logic: e.target.value })}>
            <option value="order">По порядку, по кругу</option><option value="shuffle">Случайный трек</option><option value="one">Повтор одного</option>
          </select></Field>
        <Field label="Плейлист">
          <div className="picklist scroll">{tracks.map(t => <button key={t.id} className={cx('pick', nd.playlist.includes(t.id) && 'on')}
            onClick={() => setNd({ ...nd, playlist: nd.playlist.includes(t.id) ? nd.playlist.filter(x => x !== t.id) : [...nd.playlist, t.id] })}>
            <span className="gavatar"><Icon n="disc" s={16} /></span>
            <span><b>{t.name}</b><span className="sub mono">{dname(t.ownerId)} · {t.bpm} BPM</span></span>
            {nd.playlist.includes(t.id) && <span className="mono">{nd.playlist.indexOf(t.id) + 1}</span>}
          </button>)}</div></Field>
        <Btn kind="pri" icon="live" onClick={() => {
          try { const r = API.createRoom(nd.name, nd.playlist, nd.logic); setActive(r.id); setCreate(false); setNd({ name: '', playlist: [], logic: 'order' }); toast('Комната создана'); start(r) }
          catch (e) { toast(e.message, { tone: 'danger' }) }
        }}>Создать и начать эфир</Btn>
      </div>
    </Modal>
  </div>
}