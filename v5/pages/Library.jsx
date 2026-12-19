import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDB, set, get, me, guest, TR, dn, U, fmt, clock, cx, ago, ensureDM, sendMsg } from '../lib/core'
import A from '../lib/audio'
import { I, Btn, Panel, Sel, Search, Empty, ULink, Av, Toggle, toast, modal, gate } from '../lib/ui'

export default function Library() {
  const S = useDB()
  const u = me()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [genre, setGenre] = useState('')
  const [sort, setSort] = useState('plays')
  const [onlyRecent, setOnlyRecent] = useState(false)
  const [bpmMin, setBpmMin] = useState(60)
  const [bpmMax, setBpmMax] = useState(200)

  const list = useMemo(() => {
    let l = S.tracks.filter(t => t.bpm >= bpmMin && t.bpm <= bpmMax)
    if (onlyRecent) l = l.filter(t => t.recent)
    if (genre) l = l.filter(t => t.genre === genre)
    if (q) {
      const s = q.toLowerCase()
      l = l.filter(t => (t.name + ' ' + dn(t.ownerId) + ' ' + t.genre).toLowerCase().includes(s))
    }
    if (sort === 'plays') l = [...l].sort((a, b) => Object.values(b.plays).reduce((x, y) => x + y, 0) - Object.values(a.plays).reduce((x, y) => x + y, 0))
    if (sort === 'likes') l = [...l].sort((a, b) => b.likes.length - a.likes.length)
    if (sort === 'new') l = [...l].sort((a, b) => b.createdAt - a.createdAt)
    if (sort === 'dur') l = [...l].sort((a, b) => (b.duration || 0) - (a.duration || 0))
    if (sort === 'bpm') l = [...l].sort((a, b) => a.bpm - b.bpm)
    return l
  }, [S.tracks, q, genre, sort, onlyRecent, bpmMin, bpmMax])

  const playing = id => A.curTrack() === id && A.playing()
  const doPlay = t => { playing(t.id) ? A.pause() : A.playTrack(t) }
  const doLike = t => {
    if (gate()) return
    set(s => ({ ...s, tracks: s.tracks.map(x => x.id === t.id ? { ...x, likes: x.likes.includes(u.id) ? x.likes.filter(v => v !== u.id) : [...x.likes, u.id] } : x) }))
    A.blip(t.likes.includes(u.id) ? 420 : 880, 0.06, 'sine', 0.07)
  }
  const doDownload = async t => {
    if (gate()) return
    toast('Рендерим WAV…')
    try {
      const r = await A.renderAny(t)
      A.download(A.wav(r.buf), t.name.replace(/\s+/g, '-') + '.wav')
      toast('WAV выгружен: ' + t.name)
    } catch (e) { toast('Экспорт: ' + e.message, { tone: 'bad' }) }
  }
  const doShare = t => {
    if (gate()) return
    modal('Поделиться треком «' + t.name + '»', close => {
      const [tab, setTab] = useState('dm')
      const [target, setTarget] = useState(null)
      const frs = S.friends.filter(f => f.state === 'accepted' && (f.a === u.id || f.b === u.id)).map(f => U(f.a === u.id ? f.b : f.a)).filter(Boolean)
      const groups = S.chats.filter(c => c.kind !== 'dm' && c.members.some(m => m.userId === u.id))
      const send = () => {
        try {
          const cid = tab === 'dm' ? ensureDM(target).id : target
          sendMsg(cid, 'Послушай трек: ' + t.name, { type: 'track', id: t.id })
          toast('Отправлено'); close()
        } catch (e) { toast(e.message, { tone: 'bad' }) }
      }
      return <div>
        <div className="tabs">{[['dm', 'Другу в ЛС'], ['group', 'В групповой чат']].map(([k, l]) => (
          <button key={k} className={cx('tab', tab === k && 'on')} onClick={() => { setTab(k); setTarget(null) }}>{l}</button>))}</div>
        <div className="form" style={{ paddingTop: 12 }}>
          {tab === 'dm'
            ? (frs.length ? <div className="picklist">{frs.map(f => <button key={f.id} className={cx('pick', target === f.id && 'on')} onClick={() => setTarget(f.id)}><Av user={f} size={30} /><span><b>{f.name}</b></span></button>)}</div> : <Empty text="Друзей пока нет." />)
            : (groups.length ? <div className="picklist">{groups.map(g => <button key={g.id} className={cx('pick', target === g.id && 'on')} onClick={() => setTarget(g.id)}><span className="gav"><I n="users" s={16} /></span><span><b>{g.title}</b></span></button>)}</div> : <Empty text="Групповых чатов нет." />)}
          {target && <Btn kind="pri" icon="up" onClick={send}>Отправить</Btn>}
        </div>
      </div>
    })
  }
  const toRoom = t => {
    if (gate()) return
    const mine = S.rooms.filter(r => r.ownerId === u.id)
    if (!mine.length) { toast('Создайте комнату в «Эфире», чтобы добавлять треки в плейлист', { tone: 'warn' }); return }
    modal('Добавить в плейлист комнаты', close => (
      <div className="picklist">
        {mine.map(r => <button key={r.id} className="pick" onClick={() => {
          set(s => ({ ...s, rooms: s.rooms.map(x => x.id === r.id ? { ...x, playlist: [...x.playlist, t.id] } : x) }))
          toast('Добавлено в «' + r.name + '»'); close()
        }}><span className="gav"><I n="live" s={16} /></span><span><b>{r.name}</b><span className="sub">{r.playlist.length} треков</span></span></button>)}
      </div>
    ))
  }
  const report = t => {
    if (gate()) return
    modal('Жалоба на трек', close => {
      const [reason, setReason] = useState('')
      return <div className="form">
        <Inp value={reason} placeholder="Причина: плагиат, спам, оскорбительное название" onChange={e => setReason(e.target.value)} />
        <Btn kind="pri" icon="flag" onClick={() => {
          if (!reason.trim()) { toast('Опишите причину', { tone: 'warn' }); return }
          set(s => ({ ...s, reports: [...s.reports, { id: 'rp_' + Date.now(), by: u.id, targetType: 'track', targetId: t.id, reason: reason.trim(), at: Date.now(), status: 'на рассмотрении' }] }))
          toast('Жалоба отправлена'); close()
        }}>Отправить</Btn>
      </div>
    })
  }

  return <div className="pin">
    <header className="eh">
      <div><span className="ek">аудио-портал</span><h1 className="et">Библиотека треков</h1></div>
      <div className="etools">
        <Search ph="Название, автор, жанр" value={q} onInput={setQ} />
        <Sel value={genre} onChange={setGenre} opts={[['', 'Все жанры'], ...[...new Set(S.tracks.map(t => t.genre))].sort().map(g => [g, g])]} />
        <Sel value={sort} onChange={setSort} opts={[['plays', 'По прослушиваниям'], ['likes', 'По лайкам'], ['new', 'По дате'], ['bpm', 'По темпу'], ['dur', 'По длительности']]} />
      </div>
    </header>
    <Panel>
      <div className="chips">
        <Toggle label="Только «Недавние биты»" on={onlyRecent} onChange={setOnlyRecent} />
        <span className="ctl-l">BPM от</span>
        <input type="range" min={40} max={220} value={bpmMin} style={{ width: 110 }} onChange={e => setBpmMin(Math.min(+e.target.value, bpmMax))} />
        <span className="mono sub">{bpmMin}</span>
        <span className="ctl-l">до</span>
        <input type="range" min={40} max={220} value={bpmMax} style={{ width: 110 }} onChange={e => setBpmMax(Math.max(+e.target.value, bpmMin))} />
        <span className="mono sub">{bpmMax}</span>
        <div className="grow" />
        <span className="mono sub">{list.length} из {S.tracks.length}</span>
      </div>
    </Panel>
    <div className="liblist2">
      {list.map(t => {
        const plays = Object.values(t.plays).reduce((a, b) => a + b, 0)
        const on = playing(t.id)
        return <article className={cx('panel librow2', on && 'on')} key={t.id}>
          <Btn kind={on ? 'pri' : ''} icon={on ? 'pause' : 'play'} title={on ? 'Пауза' : 'Слушать'} onClick={() => doPlay(t)} />
          <div className="libmain">
            <b>{t.name}</b>
            <ULink id={t.ownerId} size={22} />
            <span className="sub mono">загружен {ago(t.createdAt)}{t.bouncedAt ? ' · офлайн-рендер' : ' · паттерн'}</span>
          </div>
          <div className="libstats">
            <span className="tag">{t.genre}</span>
            <span className="mono sub">{t.bpm} BPM</span>
            <span className="mono sub">{clock(t.duration || t.bars * 4 * 60 / t.bpm)}</span>
            <span className="mono sub"><I n="play" s={12} /> {fmt(plays)}</span>
            <button className={cx('act', t.likes.includes(u?.id) && 'on')} onClick={() => doLike(t)} title="Нравится"><I n="heart" s={16} />{t.likes.length}</button>
          </div>
          <div className="libacts">
            <Btn icon="down" kind="gh" size="sm" title="Скачать WAV" onClick={() => doDownload(t)} />
            <Btn icon="share" kind="gh" size="sm" title="Поделиться" onClick={() => doShare(t)} />
            <Btn icon="live" kind="gh" size="sm" title="В плейлист комнаты" onClick={() => toRoom(t)} />
            <Btn icon="dj" kind="gh" size="sm" title="Открыть в микшере" onClick={() => { if (gate()) return; nav('/dj') }} />
            <Btn icon="flag" kind="gh" size="sm" title="Пожаловаться" onClick={() => report(t)} />
          </div>
        </article>
      })}
      {!list.length && <Empty text="Ничего не найдено. Сбросьте фильтры или измените запрос." />}
    </div>
    <p className="hint">
      Скачивание работает для любого трека: проекты с эффектами рендерятся через OfflineAudioContext,
      паттерн-треки собираются в WAV тем же синтезатором, что звучит в плеере.
    </p>
  </div>
}