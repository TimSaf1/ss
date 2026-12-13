import React, { useMemo, useState, useEffect } from 'react'
import { useStore, patch, store } from '../lib/store'
import { Panel, Btn, Icon, Avatar, Modal, Drawer, cx, fmt, ago } from '../lib/ui'
import * as A from '../lib/audio'
import { makePattern } from '../lib/seed'

const SORTS = [['new', 'Свежее'], ['hot', 'Обсуждаемое'], ['likes', 'По любви']]

export default function Feed({ toast, go }) {
  const feed = useStore(s => s.feed)
  const mode = useStore(s => s.mode)
  const user = useStore(s => s.user)
  const [q, setQ] = useState('')
  const [sort, setSort] = useState('new')
  const [tag, setTag] = useState('')
  const [text, setText] = useState('')
  const [attach, setAttach] = useState(false)
  const [story, setStory] = useState(null)
  const [slide, setSlide] = useState(0)
  const [detail, setDetail] = useState(null)
  const [comment, setComment] = useState('')

  const tags = useMemo(() => [...new Set(feed.posts.flatMap(p => p.tags))], [feed.posts])
  const list = useMemo(() => {
    let l = feed.posts.filter(p =>
      (!q || (p.text + p.name + p.handle).toLowerCase().includes(q.toLowerCase())) &&
      (!tag || p.tags.includes(tag)))
    if (sort === 'new') l = [...l].sort((a, b) => b.time - a.time)
    if (sort === 'hot') l = [...l].sort((a, b) => (b.comments.length * 30 + b.likes) - (a.comments.length * 30 + a.likes))
    if (sort === 'likes') l = [...l].sort((a, b) => b.likes - a.likes)
    return l
  }, [feed.posts, q, sort, tag])

  const setPosts = fn => patch('feed', f => ({ ...f, posts: fn(f.posts) }))
  const upd = (id, fn) => setPosts(ps => ps.map(p => p.id === id ? fn(p) : p))

  useEffect(() => {
    if (!story) return
    setSlide(0)
    const id = setInterval(() => setSlide(s => {
      if (s + 1 >= story.slides.length) { setStory(null); return 0 }
      return s + 1
    }), 3800)
    return () => clearInterval(id)
  }, [story])

  const publish = () => {
    const t = text.trim()
    if (!t) { toast('Напиши что-нибудь — пустой пост не уйдёт', { tone: 'warn' }); return }
    const p = {
      id: 'p' + Date.now(), name: user.name, handle: user.name.toLowerCase().replace(/\s+/g, ''), color: user.color,
      text: t, time: Date.now(), likes: 0, liked: false, reposts: 0, reposted: false, tags: ['моё'], comments: [],
      track: attach ? { name: 'Мой луп', bpm: store.get().master.bpm, scale: store.get().studio.scale, seed: 99 } : null
    }
    setPosts(ps => [p, ...ps]); setText(''); setAttach(false)
    toast('Опубликовано в ленте')
  }

  const del = p => {
    setPosts(ps => ps.filter(x => x.id !== p.id))
    setDetail(null)
    toast('Пост удалён', { tone: 'danger', undo: () => setPosts(ps => [p, ...ps].sort((a, b) => b.time - a.time)) })
  }

  const preview = tr => {
    const c = A.ensure(); if (!c) return
    const pat = makePattern(tr.seed), t0 = c.currentTime + 0.05, spb = 60 / tr.bpm / 4
    for (let i = 0; i < 16; i++) {
      for (const k of ['kick', 'hat', 'bass', 'lead']) {
        if (!pat[k][i]) continue
        A.voice(c, c.destination, k, t0 + i * spb, k === 'bass' ? { hz: 110 } : k === 'lead' ? { hz: 440 } : {})
      }
    }
    toast(`Проигрываю «${tr.name}» · ${tr.bpm} BPM`)
  }

  const addComment = id => {
    const t = comment.trim(); if (!t) return
    upd(id, p => ({ ...p, comments: [...p.comments, { id: 'c' + Date.now(), name: user.name, color: user.color, text: t }] }))
    setComment(''); A.blip(980, 0.05, 'sine', 0.06)
  }

  return (
    <div className="page-in feed">
      <header className="env-head">
        <div><span className="env-k">лента · сообщество</span><h1 className="env-t">Что звучит сегодня</h1></div>
        <div className="env-tools">
          <label className="search"><Icon n="search" s={16} /><input className="inp" placeholder="Поиск по людям и текстам" value={q} onChange={e => setQ(e.target.value)} /></label>
          <select className="inp sel" value={sort} onChange={e => setSort(e.target.value)}>{SORTS.map(s => <option key={s[0]} value={s[0]}>{s[1]}</option>)}</select>
        </div>
      </header>

      <div className="stories">
        <button className="story add" onClick={() => toast('Сторис из твоего лупа появится после экспорта в студии')}>
          <span className="ring add"><Icon n="plus" s={20} /></span><b>Твоя</b>
        </button>
        {feed.stories.map(s => (
          <button key={s.id} className={cx('story', s.seen && 'seen')} onClick={() => {
            setStory(s); A.uiClick()
            patch('feed', f => ({ ...f, stories: f.stories.map(x => x.id === s.id ? { ...x, seen: true } : x) }))
          }}>
            <span className="ring" style={{ '--kc': `var(${s.color})` }}><Avatar name={s.name} color={s.color} size={46} /></span>
            <b>{s.name.split(' ')[0]}</b>
          </button>
        ))}
      </div>

      <div className="feed-grid">
        <div className="feed-main">
          <Panel title="Новая запись" right={<span className="tag">{mode.toUpperCase()}</span>}>
            <div className="composer">
              <Avatar name={user.name} color={user.color} size={40} />
              <div className="grow">
                <textarea className="inp" placeholder="Расскажи, что собрал сегодня…" value={text} onChange={e => setText(e.target.value)} />
                <div className="composer-b">
                  <Btn size="sm" kind={attach ? 'on' : 'gh'} icon="disc" onClick={() => setAttach(!attach)}>{attach ? 'Луп прикреплён' : 'Прикрепить луп'}</Btn>
                  <span className="grow" />
                  <span className="mono cnt">{text.length}/400</span>
                  <Btn kind="pri" size="sm" icon="up" onClick={publish}>Выложить</Btn>
                </div>
              </div>
            </div>
          </Panel>

          <div className="chips">
            <button className={cx('chip', !tag && 'on')} onClick={() => setTag('')}>Все темы</button>
            {tags.map(t => <button key={t} className={cx('chip', tag === t && 'on')} onClick={() => setTag(t)}>#{t}</button>)}
          </div>

          {list.length === 0 && <div className="empty">Ничего не нашлось. Сбрось фильтр или напиши первый пост по этой теме.</div>}

          {list.map(p => (
            <article key={p.id} className="post panel">
              <header className="post-h">
                <Avatar name={p.name} color={p.color} size={42} />
                <div><b>{p.name}</b><span className="mono sub">@{p.handle} · {ago(p.time)}</span></div>
                <span className="grow" />
                <Btn size="sm" kind="gh" icon="link" title="Открыть" onClick={() => setDetail(p)} />
                {(p.handle === user.name.toLowerCase().replace(/\s+/g, '') || p.name === user.name) &&
                  <Btn size="sm" kind="gh danger" icon="trash" title="Удалить" onClick={() => del(p)} />}
              </header>
              <p className="post-t">{p.text}</p>
              {p.track && (
                <button className="trackcard" onClick={() => preview(p.track)}>
                  <span className="tc-play"><Icon n="play" s={16} /></span>
                  <div><b>{p.track.name}</b><span className="mono sub">{p.track.bpm} BPM · {p.track.scale}</span></div>
                  <div className="tc-wave">{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ height: 6 + ((i * 7 + p.track.seed) % 22) }} />)}</div>
                </button>
              )}
              <div className="post-tags">{p.tags.map(t => <span key={t} className="tag">#{t}</span>)}</div>
              <footer className="post-f">
                <button className={cx('act', p.liked && 'on')} onClick={() => { upd(p.id, x => ({ ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) })); A.blip(p.liked ? 420 : 880, 0.06, 'sine', 0.07) }}>
                  <Icon n="heart" s={17} />{fmt(p.likes)}
                </button>
                <button className="act" onClick={() => setDetail(p)}><Icon n="chat" s={17} />{p.comments.length}</button>
                <button className={cx('act', p.reposted && 'on')} onClick={() => { upd(p.id, x => ({ ...x, reposted: !x.reposted, reposts: x.reposts + (x.reposted ? -1 : 1) })); toast(p.reposted ? 'Репост убран' : 'Забрал к себе') }}>
                  <Icon n="repost" s={17} />{p.reposts}
                </button>
              </footer>
            </article>
          ))}
        </div>

        <aside className="feed-side">
          <Panel title="Пульс сети">
            <div className="pulse">
              {[['Записей', feed.posts.length], ['Комментариев', feed.posts.reduce((a, p) => a + p.comments.length, 0)], ['Твоей любви', feed.posts.filter(p => p.liked).length]].map(([k, v]) => (
                <div key={k} className="pulse-r"><span>{k}</span><b className="mono">{v}</b></div>
              ))}
            </div>
          </Panel>
          <Panel title="Куда дальше">
            <div className="quick">
              <button className="quick-b" onClick={() => go('studio')}><Icon n="studio" s={18} /><span>Собрать луп</span></button>
              <button className="quick-b" onClick={() => go('charts')}><Icon n="charts" s={18} /><span>Смотреть чарт</span></button>
              <button className="quick-b" onClick={() => go('air')}><Icon n="air" s={18} /><span>Зайти в эфир</span></button>
            </div>
          </Panel>
        </aside>
      </div>

      <Modal open={!!story} onClose={() => setStory(null)} title={story?.name || ''}>
        {story && (
          <div className="storyview" style={{ '--kc': `var(${story.slides[slide].hue})` }}>
            <div className="sv-bars">{story.slides.map((_, i) => <i key={i} className={cx(i <= slide && 'on')} />)}</div>
            <div className="sv-body">
              <span className="tag">сторис {slide + 1}/{story.slides.length}</span>
              <h2>{story.slides[slide].title}</h2>
              <p>{story.slides[slide].text}</p>
            </div>
            <div className="sv-nav">
              <Btn size="sm" kind="gh" onClick={() => setSlide(s => Math.max(0, s - 1))}>Назад</Btn>
              <span className="grow" />
              <Btn size="sm" kind="pri" onClick={() => slide + 1 < story.slides.length ? setSlide(slide + 1) : setStory(null)}>Дальше</Btn>
            </div>
          </div>
        )}
      </Modal>

      <Drawer open={!!detail} onClose={() => setDetail(null)} title="Запись целиком">
        {detail && (() => {
          const p = feed.posts.find(x => x.id === detail.id) || detail
          return (
            <div className="detail">
              <div className="post-h"><Avatar name={p.name} color={p.color} size={44} /><div><b>{p.name}</b><span className="mono sub">@{p.handle} · {ago(p.time)}</span></div></div>
              <p className="post-t">{p.text}</p>
              {p.track && <Btn kind="pri" size="sm" icon="play" onClick={() => preview(p.track)}>Прослушать {p.track.name}</Btn>}
              <h4 className="dh">Комментарии · {p.comments.length}</h4>
              {p.comments.map(c => (
                <div key={c.id} className="cmt"><Avatar name={c.name} color={c.color} size={30} /><div><b>{c.name}</b><p>{c.text}</p></div></div>
              ))}
              <div className="cmt-form">
                <input className="inp" placeholder="Ответить…" value={comment} onChange={e => setComment(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') addComment(p.id) }} />
                <Btn kind="pri" size="sm" icon="up" onClick={() => addComment(p.id)} />
              </div>
            </div>
          )
        })()}
      </Drawer>
    </div>
  )
}