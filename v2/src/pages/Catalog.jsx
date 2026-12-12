import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDB, dn, fmt } from '../lib/core'
import { I, Btn, Panel, Sel, Search, Empty, ULink, TChip, gate } from '../lib/ui'

export default function Catalog() {
  const S = useDB(), nav = useNavigate()
  const [q, setQ] = useState(''), [genre, setGenre] = useState('')
  const list = S.tracks.filter(t => (!q || (t.name + dn(t.ownerId) + t.genre).toLowerCase().includes(q.toLowerCase())) && (!genre || t.genre === genre))
  return <div className="pin">
    <div className="ghero">
      <span className="ek">гостевой режим</span>
      <h1>Слушай свободно.<br /><em>Создавай — с аккаунтом.</em></h1>
      <p className="hint">Гостю доступно только прослушивание. Лайки, комментарии, репосты, подписки, оценки, скачивание и создание контента требуют входа.</p>
      <div className="chips"><Btn kind="pri" icon="bolt" onClick={() => nav('/auth')}>Войти или создать аккаунт</Btn>
        <Btn kind="gh" icon="play" onClick={() => nav('/auth')}>Локальный вход по нику</Btn></div>
    </div>
    <header className="eh">
      <div><span className="ek">каталог</span><h1 className="et">Треки сообщества</h1></div>
      <div className="etools"><Search ph="Трек, автор или жанр" value={q} onInput={setQ} />
        <Sel value={genre} onChange={setGenre} opts={[['','Все жанры'], ...[...new Set(S.tracks.map(t => t.genre))].map(g => [g, g])]} /></div>
    </header>
    <div className="tgrid">{list.map(t => <div className="panel tcard" key={t.id}>
      <TChip id={t.id} />
      <div className="tmeta"><span className="tag">{t.genre}</span><ULink id={t.ownerId} size={22} />
        <span className="mono sub">{fmt(Object.values(t.plays).reduce((a, b) => a + b, 0))} прослушиваний</span></div>
      <div className="chips">
        <Btn icon="heart" kind="gh" size="sm" title="Оценить" onClick={() => gate()} />
        <Btn icon="share" kind="gh" size="sm" title="Поделиться" onClick={() => gate()} />
        <Btn icon="down" kind="gh" size="sm" title="Скачать" onClick={() => gate()} />
        <Btn kind="gh" size="sm" icon="profile" onClick={() => gate()}>Профиль автора</Btn>
      </div></div>)}
      {!list.length && <Empty text="Ничего не найдено." />}</div>
    <Panel title="Что внутри с аккаунтом"><div className="packgrid">
      {[['Студия','studio','Пиано-ролл со свободным рисованием, паки инструментов, цепочки эффектов, автоматизация и офлайн-рендер перед публикацией.'],
        ['Микшер','dj','Две деки, фоновая песня, выраженный скретч и регион сэмплирования на каждой деке.'],
        ['Игры','games','Ритм-реактор под любой бит и конструктор уровней с плейтестом и уровнями сообщества.'],
        ['Сообщества','users','Роли и права, закреплённые сообщения, поиск и рекомендации по вашим интересам.']].map(([t, i, d]) =>
        <div className="pack" key={t} style={{ '--kc':'var(--c2)' }}><h4><I n={i} s={16} /> {t}</h4><p className="hint">{d}</p></div>)}
    </div></Panel>
  </div>
}