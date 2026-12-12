import React, { useMemo, useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useDB, me, caps, userById, userByName, trackById, cx, fmt, ago, ageFrom, canSeeProfile, canSeeStory, canDM, areFriends, follows, friendship, isBlocked, dname, monthKey } from '../lib/core'
import * as API from '../lib/api'
import * as A from '../lib/audio'
import { allMail, readMail } from '../lib/mail'
import { Panel, Btn, Icon, Avatar, UserLink, Modal, Drawer, Field, Tabs, Empty, Slider, Toggle, Delta } from '../lib/ui'

/* ---------- shared ---------- */
export function TrackChip({ id, compact }) {
  const tr = trackById(id); if (!tr) return null
  const on = A.isPlaying('track', tr.id)
  return <button className={cx('trackchip', on && 'on')} onClick={e => { e.stopPropagation(); A.click(); A.toggleTrack(tr, dname(tr.ownerId)) }}>
    <span className="tc-play"><Icon n={on ? 'pause' : 'play'} s={15} /></span>
    <span className="tc-i"><b>{tr.name}</b><span className="sub mono">{tr.bpm} BPM · {tr.genre}</span></span>
    {!compact && <span className="tc-wave">{Array.from({ length: 26 }, (_, i) => <i key={i} style={{ height: 5 + ((i * 7 + tr.seed) % 20) }} />)}</span>}
  </button>
}
function PostCard({ p, toast, onShare, onOpen, compact }) {
  const u = me(), liked = p.likes.includes(u.id)
  const [cmt, setCmt] = useState('')
  const [openC, setOpenC] = useState(false)
  return <article className={cx('post panel', compact && 'compact')}>
    <header className="post-h">
      <UserLink id={p.authorId} sub={ago(p.at)} />
      <div className="grow" />
      {p.repostOf && <span className="repost-of"><Icon n="share" s={13} />репост</span>}
      <Btn size="sm" kind="gh" icon="share" title="Поделиться" onClick={() => onShare(p)} />
      {p.authorId === u.id && <Btn size="sm" kind="gh" icon="trash" title="Удалить" onClick={() => { const undo = API.deletePost(p.id); toast('Запись удалена', { tone: 'danger', undo }) }} />}
      <Btn size="sm" kind="gh" icon="flag" title="Пожаловаться" onClick={() => onOpen({ type: 'report', target: 'post', id: p.id })} />
    </header>
    {p.repostOf && <div className="repost-src">Оригинал: <UserLink id={p.repostOf} size={22} bold={false} /></div>}
    <p className="post-t">{p.text}</p>
    {p.trackId && <TrackChip id={p.trackId} />}
    <footer className="post-f">
      <button className={cx('act', liked && 'on')} onClick={() => { API.toggleLike(p.id); A.blip(liked ? 420 : 880, .06, 'sine', .07) }}><Icon n="heart" s={17} />{p.likes.length}</button>
      <button className={cx('act', openC && 'on')} onClick={() => setOpenC(!openC)}><Icon n="chat" s={17} />{p.comments.length}</button>
      <button className="act" onClick={() => onShare(p)}><Icon n="share" s={17} />Поделиться</button>
    </footer>
    {openC && <div className="cmts">
      {p.comments.map(c => <div key={c.id} className="cmt">
        <UserLink id={c.authorId} size={28} />
        <p>{c.text}</p>
        {(c.authorId === u.id || p.authorId === u.id) && <button className="cmt-del" onClick={() => API.deleteComment(p.id, c.id)} aria-label="Удалить комментарий"><Icon n="close" s={13} /></button>}
      </div>)}
      <div className="cmt-form">
        <input className="inp" placeholder="Ответить…" value={cmt} onChange={e => setCmt(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { API.addComment(p.id, cmt); setCmt(''); A.blip(980, .05, 'sine', .06) } }} />
        <Btn kind="pri" size="sm" icon="up" onClick={() => { API.addComment(p.id, cmt); setCmt('') }} />
      </div>
    </div>}
  </article>
}
function ShareModal({ post, onClose, toast }) {
  const u = me(), chats = useDB(s => s.chats).filter(c => c.members.includes(u.id))
  const [tab, setTab] = useState('repost')
  const friends = useDB(s => s.friends).filter(f => f.state === 'accepted' && (f.a === u.id || f.b === u.id))
    .map(f => userById(f.a === u.id ? f.b : f.a)).filter(Boolean)
  const [target, setTarget] = useState(null)
  return <Modal open={!!post} onClose={onClose} title="Поделиться записью">
    <Tabs items={[['repost', 'Репост'], ['dm', 'Другу в ЛС'], ['group', 'В групповой чат']]} value={tab} onChange={setTab} />
    <div className="share-b">
      {tab === 'repost' && <>
        <p className="hint">Запись появится в вашем профиле со ссылкой на оригинал автора.</p>
        <Btn kind="pri" icon="share" onClick={() => { API.repost(post.id); toast('Репост опубликован'); onClose() }}>Репостнуть к себе</Btn>
      </>}
      {tab === 'dm' && (friends.length ? <div className="picklist">{friends.map(fr =>
        <button key={fr.id} className={cx('pick', target === fr.id && 'on')} onClick={() => setTarget(fr.id)}>
          <Avatar user={fr} size={34} /><span><b>{fr.name}</b><span className="sub mono">@{fr.username}</span></span>
          {!canDM(u, fr) && <span className="tagwarn">ЛС закрыты</span>}
        </button>)}</div> : <Empty text="Пока нет друзей. Отправьте заявку в друзья из профиля пользователя." />)}
      {tab === 'group' && (() => {
        const groups = chats.filter(c => c.kind === 'group')
        return groups.length ? <div className="picklist">{groups.map(g =>
          <button key={g.id} className={cx('pick', target === g.id && 'on')} onClick={() => setTarget(g.id)}>
            <span className="gavatar"><Icon n="users" s={18} /></span><span><b>{g.title}</b><span className="sub">{g.members.length} участников</span></span>
          </button>)}</div> : <Empty text="Групповых чатов нет. Создайте их в разделе «Чаты»." />
      })()}
      {tab !== 'repost' && target && <Btn kind="pri" icon="up" onClick={() => {
        try {
          const chatId = tab === 'dm' ? API.ensureDM(target).id : target
          API.shareToChat(chatId, post.id); toast('Отправлено'); onClose()
        } catch (e) { toast(e.message, { tone: 'danger' }) }
      }}>Отправить</Btn>}
    </div>
  </Modal>
}
function ReportModal({ ctx, onClose, toast }) {
  const [reason, setReason] = useState('')
  return <Modal open={!!ctx} onClose={onClose} title="Жалоба">
    <Field label="Что не так"><textarea className="inp" value={reason} onChange={e => setReason(e.target.value)} placeholder="Опишите причину: спам, оскорбления, чужой контент…" /></Field>
    <div className="chips">{['Спам', 'Оскорбления', 'Чужой трек', 'Неприемлемый контент'].map(r =>
      <button key={r} className="chip" onClick={() => setReason(r)}>{r}</button>)}</div>
    <Btn kind="pri" icon="flag" onClick={() => { try { API.report(ctx.target, ctx.id, reason); toast('Жалоба отправлена на рассмотрение'); onClose() } catch (e) { toast(e.message, { tone: 'danger' }) } }}>Отправить жалобу</Btn>
  </Modal>
}

/* ---------- Feed ---------- */
export function Feed({ toast }) {
  const u = me(), c = caps(u)
  const posts = useDB(s => s.posts), stories = useDB(s => s.stories), tracks = useDB(s => s.tracks)
  const myTracks = tracks.filter(t => t.ownerId === u.id)
  const [text, setText] = useState(''), [attach, setAttach] = useState(null)
  const [q, setQ] = useState(''), [sort, setSort] = useState('new')
  const [share, setShare] = useState(null), [report, setReport] = useState(null)
  const [story, setStory] = useState(null), [reply, setReply] = useState('')
  const [newStory, setNewStory] = useState(false)
  const [sd, setSd] = useState({ kind: 'text', text: '', trackId: '', q: '', a1: '', a2: '', audience: u.privacy.stories })
  const nav = useNavigate()

  const visibleStories = stories.filter(s => s.expires > Date.now() && canSeeStory(u, s))
  const grouped = useMemo(() => {
    const map = new Map()
    visibleStories.forEach(s => { if (!map.has(s.authorId)) map.set(s.authorId, []); map.get(s.authorId).push(s) })
    return [...map.entries()]
  }, [stories, u])
  const list = useMemo(() => {
    let l = posts.filter(p => !isBlocked(u.id, p.authorId))
    if (q) l = l.filter(p => (p.text + dname(p.authorId)).toLowerCase().includes(q.toLowerCase()))
    if (sort === 'new') l = [...l].sort((a, b) => b.at - a.at)
    if (sort === 'hot') l = [...l].sort((a, b) => (b.comments.length * 25 + b.likes.length) - (a.comments.length * 25 + a.likes.length))
    if (sort === 'likes') l = [...l].sort((a, b) => b.likes.length - a.likes.length)
    if (sort === 'friends') l = l.filter(p => areFriends(u.id, p.authorId) || p.authorId === u.id)
    return l
  }, [posts, q, sort, u])

  const cur = story && visibleStories.find(s => s.id === story)
  useEffect(() => { if (cur) API.viewStory(cur.id) }, [cur?.id])

  const publish = () => {
    try { API.createPost(text, attach); setText(''); setAttach(null); toast('Опубликовано') }
    catch (e) { toast(e.message, { tone: 'warn' }) }
  }
  const createStory = () => {
    if (sd.kind === 'poll' && (!sd.q.trim() || !sd.a1.trim() || !sd.a2.trim())) { toast('Заполните вопрос и оба варианта', { tone: 'warn' }); return }
    if (sd.kind === 'track' && !sd.trackId) { toast('Выберите трек', { tone: 'warn' }); return }
    API.createStory({
      kind: sd.kind, text: sd.text || (sd.kind === 'track' ? 'Новый трек уже в профиле' : ''),
      trackId: sd.kind === 'track' ? sd.trackId : null,
      poll: sd.kind === 'poll' ? { q: sd.q, a: [{ t: sd.a1, votes: [] }, { t: sd.a2, votes: [] }] } : null,
      audience: sd.audience
    })
    setNewStory(false); setSd({ kind: 'text', text: '', trackId: '', q: '', a1: '', a2: '', audience: u.privacy.stories })
    toast('Сторис опубликована на 24 часа')
  }

  return <div className="page-in" data-env="feed">
    <header className="env-head">
      <div><span className="env-k">лента</span><h1 className="env-t">Что звучит сегодня</h1></div>
      <div className="env-tools">
        <label className="search"><Icon n="search" s={16} /><input className="inp" placeholder="Поиск по записям и авторам" value={q} onChange={e => setQ(e.target.value)} /></label>
        <select className="inp sel" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="new">Свежее</option><option value="hot">Обсуждаемое</option><option value="likes">По любви</option><option value="friends">Только друзья</option>
        </select>
      </div>
    </header>

    <div className="stories">
      <button className="story" onClick={() => { A.click(); setNewStory(true) }}>
        <span className="ring add"><Icon n="plus" s={20} /></span><b>Создать</b>
      </button>
      {grouped.map(([uid, items]) => {
        const author = userById(uid)
        return <button key={uid} className="story" onClick={() => { A.click(); setStory(items[0].id) }}>
          <span className="ring" style={{ '--kc': `var(${author.hue})` }}><Avatar user={author} size={46} /></span>
          <b>{author.name.split(' ')[0]}</b>
          {items.length > 1 && <span className="story-n mono">{items.length}</span>}
        </button>
      })}
      {!grouped.length && <span className="hint stories-empty">Сторис видны только подписчикам и друзьям — подпишитесь на авторов, чтобы они появились.</span>}
    </div>

    <div className="feed-grid">
      <div className="feed-main">
        <Panel title="Новая запись">
          <div className="composer">
            <Avatar user={u} size={40} />
            <div className="grow">
              <textarea className="inp" placeholder="Расскажите, что собрали сегодня…" value={text} onChange={e => setText(e.target.value)} maxLength={600} />
              {attach && <div className="attach-row"><TrackChip id={attach} compact /><Btn size="sm" kind="gh" icon="close" title="Убрать" onClick={() => setAttach(null)} /></div>}
              <div className="composer-b">
                <select className="inp sel" value={attach || ''} onChange={e => setAttach(e.target.value || null)}>
                  <option value="">Прикрепить луп…</option>
                  {myTracks.map(t => <option key={t.id} value={t.id}>{t.name} · {t.bpm} BPM</option>)}
                </select>
                {!myTracks.length && <span className="hint">Лупы берутся из ваших опубликованных треков — опубликуйте проект в студии.</span>}
                <div className="grow" /><span className="mono cnt">{text.length}/600</span>
                <Btn kind="pri" size="sm" icon="up" onClick={publish}>Выложить</Btn>
              </div>
            </div>
          </div>
        </Panel>
        {!list.length && <Empty text="По этому фильтру пусто. Смените сортировку или напишите первую запись." />}
        {list.map(p => <PostCard key={p.id} p={p} toast={toast} onShare={setShare} onOpen={setReport} />)}
      </div>
      <aside className="feed-side">
        <Panel title="Недавние биты">
          <div className="recent">{tracks.slice(0, 5).map(t => <div key={t.id} className="recent-r"><TrackChip id={t.id} compact /><UserLink id={t.ownerId} size={22} bold={false} showAvatar={false} /></div>)}</div>
        </Panel>
        <Panel title="Заявки в друзья">
          {(() => {
            const inc = useDB(s => s.friends).filter(f => f.state === 'pending' && f.b === u.id)
            return inc.length ? inc.map(f => <div key={f.id} className="req">
              <UserLink id={f.a} size={32} />
              <Btn size="sm" kind="pri" icon="check" title="Принять" onClick={() => { API.friendRespond(f.id, true); toast('Заявка принята') }} />
              <Btn size="sm" kind="gh" icon="close" title="Отклонить" onClick={() => API.friendRespond(f.id, false)} />
            </div>) : <p className="hint">Новых заявок нет.</p>
          })()}
        </Panel>
      </aside>
    </div>

    <ShareModal post={share} onClose={() => setShare(null)} toast={toast} />
    <ReportModal ctx={report} onClose={() => setReport(null)} toast={toast} />

    <Modal open={newStory} onClose={() => setNewStory(false)} title="Новая сторис">
      <Tabs items={[['text', 'Текст'], ['track', 'О треке'], ['poll', 'Опрос']]} value={sd.kind} onChange={k => setSd({ ...sd, kind: k })} />
      <div className="form">
        {sd.kind === 'track' && <Field label="Ваш трек">
          <select className="inp" value={sd.trackId} onChange={e => setSd({ ...sd, trackId: e.target.value })}>
            <option value="">Выберите…</option>{myTracks.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select></Field>}
        {sd.kind === 'poll' ? <>
          <Field label="Вопрос"><input className="inp" value={sd.q} onChange={e => setSd({ ...sd, q: e.target.value })} maxLength={80} /></Field>
          <div className="two"><Field label="Вариант 1"><input className="inp" value={sd.a1} onChange={e => setSd({ ...sd, a1: e.target.value })} /></Field>
            <Field label="Вариант 2"><input className="inp" value={sd.a2} onChange={e => setSd({ ...sd, a2: e.target.value })} /></Field></div>
        </> : <Field label="Подпись"><textarea className="inp" value={sd.text} onChange={e => setSd({ ...sd, text: e.target.value })} maxLength={160} /></Field>}
        <Field label="Кто видит">
          <select className="inp" value={sd.audience} onChange={e => setSd({ ...sd, audience: e.target.value })}>
            <option value="all">Все</option><option value="followers">Подписчики и друзья</option><option value="friends">Только друзья</option>
          </select></Field>
        <Btn kind="pri" icon="up" onClick={createStory}>Опубликовать сторис</Btn>
      </div>
    </Modal>

    <Modal open={!!cur} onClose={() => setStory(null)} title={cur ? dname(cur.authorId) : ''}>
      {cur && <div className="storyview" style={{ '--kc': `var(${userById(cur.authorId).hue})` }}>
        <div className="sv-body">
          <span className="tag">{cur.kind === 'poll' ? 'опрос' : cur.kind === 'track' ? 'новый трек' : 'сторис'} · {ago(cur.at)}</span>
          <h2>{cur.kind === 'poll' ? cur.poll.q : cur.text}</h2>
          {cur.trackId && <TrackChip id={cur.trackId} />}
          {cur.kind === 'poll' && <div className="poll">
            {cur.poll.a.map((a, i) => {
              const total = cur.poll.a.reduce((s, x) => s + x.votes.length, 0) || 1
              const mine = a.votes.includes(u.id)
              return <button key={i} className={cx('poll-a', mine && 'on')} onClick={() => { API.votePoll(cur.id, i); A.blip(660 + i * 120, .07, 'triangle', .08) }}>
                <i style={{ width: (a.votes.length / total * 100) + '%' }} /><span>{a.t}</span><b className="mono">{Math.round(a.votes.length / total * 100)}%</b>
              </button>
            })}
          </div>}
        </div>
        <div className="sv-react">
          {['🔥', '❤️', '🎧', '👏', '🤯'].map(e =>
            <button key={e} className={cx('react', cur.reactions.some(r => r.userId === u.id && r.emoji === e) && 'on')}
              onClick={() => { API.reactStory(cur.id, e); A.blip(900, .05, 'sine', .07) }}>{e}</button>)}
          <div className="grow" />
          <span className="sub mono"><Icon n="eye" s={13} /> {cur.views.length}</span>
          {cur.authorId === u.id && <Btn size="sm" kind="gh" icon="trash" title="Удалить" onClick={() => { API.deleteStory(cur.id); setStory(null) }} />}
        </div>
        <div className="cmt-form">
          <input className="inp" placeholder="Ответить в директ…" value={reply} onChange={e => setReply(e.target.value)} />
          <Btn kind="pri" size="sm" icon="up" onClick={() => {
            try { const ch = API.ensureDM(cur.authorId); API.sendMsg(ch.id, reply || 'Реакция на сторис', { type: 'story', id: cur.id }); setReply(''); toast('Ответ ушёл в директ'); setStory(null) }
            catch (e) { toast(e.message, { tone: 'danger' }) }
          }} />
        </div>
        <div className="sv-next">
          {visibleStories.map(s => <button key={s.id} className={cx('sv-dot', s.id === cur.id && 'on')} onClick={() => setStory(s.id)} aria-label={dname(s.authorId)} />)}
        </div>
      </div>}
    </Modal>
  </div>
}

/* ---------- Chats ---------- */
export function Chats({ toast }) {
  const u = me()
  const chats = useDB(s => s.chats).filter(c => c.members.includes(u.id) && !c.members.some(m => m !== u.id && isBlocked(u.id, m)))
  const users = useDB(s => s.users)
  const [active, setActive] = useState(chats[0]?.id || null)
  const [text, setText] = useState(''), [newGroup, setNewGroup] = useState(false)
  const [g, setG] = useState({ title: '', members: [] })
  const [q, setQ] = useState('')
  const cur = chats.find(c => c.id === active)
  const nav = useNavigate()
  const title = c => c.kind === 'group' ? c.title : dname(c.members.find(m => m !== u.id))
  const filtered = chats.filter(c => title(c).toLowerCase().includes(q.toLowerCase()))

  return <div className="page-in" data-env="chats">
    <header className="env-head">
      <div><span className="env-k">сообщения</span><h1 className="env-t">Директ и чаты</h1></div>
      <div className="env-tools">
        <label className="search"><Icon n="search" s={16} /><input className="inp" placeholder="Поиск чата" value={q} onChange={e => setQ(e.target.value)} /></label>
        <Btn kind="pri" size="sm" icon="plus" onClick={() => setNewGroup(true)}>Групповой чат</Btn>
      </div>
    </header>
    <div className="chats-grid">
      <Panel title={`Диалоги · ${filtered.length}`} pad={false}>
        <div className="chatlist">
          {filtered.map(c => <button key={c.id} className={cx('chatrow', active === c.id && 'on')} onClick={() => { A.click(); setActive(c.id) }}>
            {c.kind === 'group' ? <span className="gavatar"><Icon n="users" s={18} /></span> : <Avatar user={userById(c.members.find(m => m !== u.id))} size={38} />}
            <span className="chatrow-t"><b>{title(c)}</b><span className="sub">{c.msgs.at(-1)?.text?.slice(0, 42) || 'Пусто'}</span></span>
            <span className="mono sub">{c.msgs.length}</span>
          </button>)}
          {!filtered.length && <Empty text="Диалогов нет. Откройте профиль пользователя и нажмите «Написать»." />}
        </div>
      </Panel>
      <Panel title={cur ? title(cur) : 'Выберите диалог'} right={cur?.kind === 'group' && <span className="sub">{cur.members.length} участников</span>}>
        {cur ? <>
          <div className="msgs">
            {cur.msgs.map(m => <div key={m.id} className={cx('msg', m.authorId === u.id && 'mine')}>
              {m.authorId !== u.id && <UserLink id={m.authorId} size={28} showAvatar />}
              <div className="bubble">
                {cur.kind === 'group' && m.authorId !== u.id && <b className="bname">{dname(m.authorId)}</b>}
                <p>{m.text}</p>
                {m.attach?.type === 'track' && <TrackChip id={m.attach.id} compact />}
                {m.attach?.type === 'post' && <div className="attach-post"><Icon n="feed" s={14} />{m.attach.text}…{m.attach.trackId && <TrackChip id={m.attach.trackId} compact />}</div>}
                {m.attach?.type === 'story' && <span className="tag">ответ на сторис</span>}
                <span className="mono sub">{ago(m.at)}</span>
              </div>
            </div>)}
            {!cur.msgs.length && <Empty text="Начните разговор — отправьте текст или свой луп." />}
          </div>
          <div className="cmt-form">
            <input className="inp" placeholder="Сообщение…" value={text} onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { try { API.sendMsg(cur.id, text); setText('') } catch (err) { toast(err.message, { tone: 'danger' }) } } }} />
            <Btn kind="pri" size="sm" icon="up" onClick={() => { try { API.sendMsg(cur.id, text); setText('') } catch (err) { toast(err.message, { tone: 'danger' }) } }} />
          </div>
        </> : <Empty text="Слева — все ваши диалоги." />}
      </Panel>
    </div>
    <Modal open={newGroup} onClose={() => setNewGroup(false)} title="Новый групповой чат">
      <Field label="Название"><input className="inp" value={g.title} onChange={e => setG({ ...g, title: e.target.value })} placeholder="Сведение по ночам" /></Field>
      <Field label="Участники">
        <div className="picklist">{users.filter(x => x.id !== u.id && !isBlocked(u.id, x.id)).map(x =>
          <button key={x.id} className={cx('pick', g.members.includes(x.id) && 'on')}
            onClick={() => setG({ ...g, members: g.members.includes(x.id) ? g.members.filter(m => m !== x.id) : [...g.members, x.id] })}>
            <Avatar user={x} size={30} /><span><b>{x.name}</b><span className="sub mono">@{x.username}</span></span>
            {g.members.includes(x.id) && <Icon n="check" s={16} />}
          </button>)}</div>
      </Field>
      <Btn kind="pri" icon="users" onClick={() => {
        try { const c = API.createGroup(g.title, g.members); setActive(c.id); setNewGroup(false); setG({ title: '', members: [] }); toast('Чат создан') }
        catch (e) { toast(e.message, { tone: 'danger' }) }
      }}>Создать чат</Btn>
    </Modal>
  </div>
}

/* ---------- User profile ---------- */
export function UserPage({ toast }) {
  const { username } = useParams()
  const u = me(), target = userByName(username)
  const posts = useDB(s => s.posts), tracks = useDB(s => s.tracks), friends = useDB(s => s.friends)
  const [tab, setTab] = useState('posts')
  const [report, setReport] = useState(null)
  const nav = useNavigate()
  if (!target) return <div className="page-in"><Empty text="Профиль не найден" action={<Btn kind="pri" onClick={() => nav('/feed')}>В ленту</Btn>} /></div>
  if (target.id === u.id) { nav('/profile', { replace: true }); return null }
  const allowed = canSeeProfile(u, target)
  const fr = friendship(u.id, target.id)
  const blocked = isBlocked(u.id, target.id)
  const myBlock = useDB(s => s.blocks).some(b => b.from === u.id && b.to === target.id)

  return <div className="page-in" data-env="profile">
    <header className="env-head">
      <div><span className="env-k">профиль</span><h1 className="env-t">{target.name}</h1></div>
      <div className="env-tools">
        <Btn size="sm" kind={follows(u.id, target.id) ? 'on' : 'gh'} icon="bell" onClick={() => { API.follow(target.id); toast(follows(u.id, target.id) ? 'Подписка снята' : 'Вы подписались') }}>{follows(u.id, target.id) ? 'Подписан' : 'Подписаться'}</Btn>
        {!fr && <Btn size="sm" kind="pri" icon="users" onClick={() => { try { API.friendRequest(target.id); toast('Заявка отправлена') } catch (e) { toast(e.message, { tone: 'warn' }) } }}>В друзья</Btn>}
        {fr?.state === 'pending' && <span className="tag">{fr.by === u.id ? 'заявка отправлена' : 'входящая заявка'}</span>}
        {fr?.state === 'pending' && fr.b === u.id && <Btn size="sm" kind="pri" icon="check" onClick={() => API.friendRespond(fr.id, true)}>Принять</Btn>}
        {fr?.state === 'accepted' && <Btn size="sm" kind="gh" icon="close" onClick={() => { API.friendRemove(target.id); toast('Удалён из друзей') }}>Из друзей</Btn>}
        <Btn size="sm" kind="gh" icon="chat" onClick={() => {
          if (!canDM(u, target)) { toast('Пользователь ограничил личные сообщения', { tone: 'warn' }); return }
          API.ensureDM(target.id); nav('/chats')
        }}>Написать</Btn>
        <Btn size="sm" kind="gh" icon="flag" title="Пожаловаться" onClick={() => setReport({ target: 'user', id: target.id })} />
        <Btn size="sm" kind="gh" icon="ban" title={myBlock ? 'Разблокировать' : 'Заблокировать'} onClick={() => { myBlock ? API.unblock(target.id) : API.block(target.id); toast(myBlock ? 'Разблокирован' : 'Пользователь заблокирован', { tone: myBlock ? 'ok' : 'warn' }) }}>{myBlock ? 'Разблокировать' : 'Блок'}</Btn>
      </div>
    </header>
    <Panel>
      <div className="pcard">
        <Avatar user={target} size={72} />
        <div className="grow">
          <b className="pname">{target.name}</b>
          <span className="sub mono">@{target.username} · {ageFrom(target.birth)} лет · с {new Date(target.created).toLocaleDateString('ru-RU')}</span>
          <p className="bio">{target.bio || 'Автор пока не заполнил описание.'}</p>
        </div>
        <div className="pstats">
          <div><b className="mono">{tracks.filter(t => t.ownerId === target.id).length}</b><span>треков</span></div>
          <div><b className="mono">{posts.filter(p => p.authorId === target.id).length}</b><span>записей</span></div>
          <div><b className="mono">{useDB(s => s.follows).filter(f => f.to === target.id).length}</b><span>подписчиков</span></div>
        </div>
      </div>
    </Panel>
    {!allowed || blocked ? <Empty text={blocked ? 'Вы заблокировали этого пользователя или он заблокировал вас.' : 'Профиль закрыт настройками приватности. Подпишитесь или добавьте в друзья.'} /> : <>
      <Tabs items={[['posts', 'Записи'], ['tracks', 'Биты и треки']]} value={tab} onChange={setTab} />
      {tab === 'posts' && <div className="feed-main">
        {posts.filter(p => p.authorId === target.id).map(p => <PostCard key={p.id} p={p} toast={toast} onShare={() => { }} onOpen={setReport} compact />)}
        {!posts.some(p => p.authorId === target.id) && <Empty text="Записей пока нет." />}
      </div>}
      {tab === 'tracks' && <div className="trackgrid">
        {tracks.filter(t => t.ownerId === target.id).map(t => <div key={t.id} className="trackcard panel">
          <TrackChip id={t.id} />
          <div className="tc-meta"><span className="tag">{t.genre}</span><span className="mono sub">{fmt(Object.values(t.plays).reduce((a, b) => a + b, 0))} прослушиваний</span>
            <Btn size="sm" kind="gh" icon="heart" on={t.likes.includes(u.id)} onClick={() => API.likeTrack(t.id)}>{t.likes.length}</Btn></div>
        </div>)}
        {!tracks.some(t => t.ownerId === target.id) && <Empty text="Треков пока нет." />}
      </div>}
    </>}
    <ReportModal ctx={report} onClose={() => setReport(null)} toast={toast} />
  </div>
}

/* ---------- Own profile ---------- */
export function Profile({ toast }) {
  const u = me(), c = caps(u)
  const posts = useDB(s => s.posts), tracks = useDB(s => s.tracks), projects = useDB(s => s.projects)
  const friends = useDB(s => s.friends), followsList = useDB(s => s.follows), blocks = useDB(s => s.blocks), reports = useDB(s => s.reports)
  const mail = useDB(s => s.mail)
  const [tab, setTab] = useState('posts')
  const [name, setName] = useState(u.name), [username, setUsername] = useState(u.username), [bio, setBio] = useState(u.bio)
  const [birth, setBirth] = useState(u.birth)
  const [pw, setPw] = useState({ old: '', next: '' })
  const [ageCode, setAgeCode] = useState(null)
  const [inbox, setInbox] = useState(false)
  const [share, setShare] = useState(null), [report, setReport] = useState(null)
  const nav = useNavigate()

  const myPosts = posts.filter(p => p.authorId === u.id)
  const myTracks = tracks.filter(t => t.ownerId === u.id)
  const myProjects = projects.filter(p => p.ownerId === u.id)
  const myFriends = friends.filter(f => f.state === 'accepted' && (f.a === u.id || f.b === u.id)).map(f => userById(f.a === u.id ? f.b : f.a))
  const myMail = mail.filter(m => m.to === u.email)

  const save = () => { try { API.updateProfile({ name, username, bio }); toast('Профиль сохранён') } catch (e) { toast(e.message, { tone: 'danger' }) } }
  const changeBirth = () => {
    try {
      const r = API.requestBirthChange(birth)
      if (r.needCode) { setAgeCode(r.birth); toast('Переход через 14 лет требует кода из письма', { tone: 'warn' }) }
      else toast('Дата рождения обновлена')
    } catch (e) { toast(e.message, { tone: 'warn' }) }
  }

  return <div className="page-in" data-env="profile">
    <header className="env-head">
      <div><span className="env-k">мой профиль</span><h1 className="env-t">{u.name}</h1></div>
      <div className="env-tools">
        <Btn size="sm" kind="gh" icon="mail" onClick={() => setInbox(true)}>Почтовый ящик{myMail.filter(m => !m.read).length ? ` · ${myMail.filter(m => !m.read).length}` : ''}</Btn>
        <Btn size="sm" kind="gh" icon="close" onClick={() => { A.stop(); API.logout(); nav('/auth') }}>Выйти</Btn>
      </div>
    </header>

    <Panel>
      <div className="pcard">
        <Avatar user={u} size={76} />
        <div className="grow">
          <div className="two">
            <Field label="Никнейм"><input className="inp" value={name} onChange={e => setName(e.target.value)} maxLength={24} /></Field>
            <Field label="Логин (a–z, 0–9)"><input className="inp" value={username} onChange={e => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))} maxLength={20} /></Field>
          </div>
          <Field label="О себе"><input className="inp" value={bio} onChange={e => setBio(e.target.value)} maxLength={120} /></Field>
          <div className="pcard-b">
            <Btn size="sm" kind="pri" icon="save" onClick={save}>Сохранить</Btn>
            <span className="sub mono">{u.email} · {c.age} лет · {u.local ? 'локальный профиль' : u.verified ? 'почта подтверждена' : 'почта не подтверждена'}</span>
          </div>
          <div className="hues">{['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8'].map(h =>
            <button key={h} className={cx('hue', u.hue === h && 'on')} style={{ background: `var(${h})` }} onClick={() => { A.click(); API.updateProfile({ hue: h }) }} aria-label={h} />)}</div>
        </div>
        <div className="pstats">
          <div><b className="mono">{myTracks.length}</b><span>треков</span></div>
          <div><b className="mono">{myPosts.length}</b><span>записей</span></div>
          <div><b className="mono">{myFriends.length}</b><span>друзей</span></div>
          <div><b className="mono">{followsList.filter(f => f.to === u.id).length}</b><span>подписчиков</span></div>
        </div>
      </div>
    </Panel>

    <Tabs items={[['posts', 'Мои посты'], ['tracks', 'Мои биты/треки'], ['projects', 'Проекты'], ['friends', 'Друзья'], ['settings', 'Настройки']]} value={tab} onChange={setTab} />

    {tab === 'posts' && <div className="feed-main">{myPosts.map(p => <PostCard key={p.id} p={p} toast={toast} onShare={setShare} onOpen={setReport} />)}{!myPosts.length && <Empty text="Записей нет. Опубликуйте что-нибудь в ленте." action={<Btn kind="pri" onClick={() => nav('/feed')}>В ленту</Btn>} />}</div>}
    {tab === 'tracks' && <div className="trackgrid">{myTracks.map(t => <div key={t.id} className="trackcard panel">
      <TrackChip id={t.id} />
      <div className="tc-meta"><span className="tag">{t.genre}</span><span className="mono sub">{fmt(Object.values(t.plays).reduce((a, b) => a + b, 0))} прослушиваний · {t.bpm} BPM</span>
        <Btn size="sm" kind="gh" icon="heart" on={t.likes.includes(u.id)} onClick={() => API.likeTrack(t.id)}>{t.likes.length}</Btn></div>
    </div>)}{!myTracks.length && <Empty text="Опубликованных треков нет. Соберите проект в студии и опубликуйте его." action={<Btn kind="pri" onClick={() => nav('/studio')}>В студию</Btn>} />}</div>}
    {tab === 'projects' && <div className="trackgrid">{myProjects.map(p => <div key={p.id} className="trackcard panel">
      <b>{p.name}</b><span className="sub mono">{p.bpm} BPM · {p.bars} тактов · {p.notes.length} нот · {p.genre}</span>
      <div className="tc-meta"><Btn size="sm" kind="pri" icon="edit" onClick={() => nav('/studio?p=' + p.id)}>Открыть</Btn>
        <Btn size="sm" kind="gh" icon="trash" onClick={() => { const undo = API.deleteProject(p.id); toast('Проект удалён', { tone: 'danger', undo }) }} /></div>
    </div>)}{!myProjects.length && <Empty text="Проектов нет." />}</div>}
    {tab === 'friends' && <div className="two-col">
      <Panel title="Друзья">{myFriends.length ? myFriends.map(f => <div key={f.id} className="req"><UserLink id={f.id} size={34} /><Btn size="sm" kind="gh" icon="chat" onClick={() => { API.ensureDM(f.id); nav('/chats') }} /><Btn size="sm" kind="gh" icon="close" onClick={() => API.friendRemove(f.id)} /></div>) : <p className="hint">Друзей пока нет.</p>}</Panel>
      <Panel title="Заявки">
        {friends.filter(f => f.state === 'pending' && (f.a === u.id || f.b === u.id)).map(f =>
          <div key={f.id} className="req"><UserLink id={f.a === u.id ? f.b : f.a} size={34} />
            <span className="sub">{f.by === u.id ? 'исходящая' : 'входящая'}</span>
            {f.b === u.id && <Btn size="sm" kind="pri" icon="check" onClick={() => API.friendRespond(f.id, true)} />}
            <Btn size="sm" kind="gh" icon="close" onClick={() => API.friendRespond(f.id, false)} /></div>)}
        {!friends.some(f => f.state === 'pending' && (f.a === u.id || f.b === u.id)) && <p className="hint">Заявок нет.</p>}
      </Panel>
      <Panel title="Подписки">{followsList.filter(f => f.from === u.id).map(f => <div key={f.to} className="req"><UserLink id={f.to} size={32} /><Btn size="sm" kind="gh" icon="close" onClick={() => API.follow(f.to)} /></div>)}{!followsList.some(f => f.from === u.id) && <p className="hint">Подписок нет.</p>}</Panel>
      <Panel title="Блокировки">{blocks.filter(b => b.from === u.id).map(b => <div key={b.to} className="req"><UserLink id={b.to} size={32} /><Btn size="sm" kind="gh" onClick={() => API.unblock(b.to)}>Снять</Btn></div>)}{!blocks.some(b => b.from === u.id) && <p className="hint">Список пуст.</p>}</Panel>
    </div>}

    {tab === 'settings' && <div className="two-col">
      <Panel title="Приватность">
        <div className="settings">
          <Field label="Кто видит профиль">
            <select className="inp" value={u.privacy.profile} onChange={e => API.setPrivacy('profile', e.target.value)}>
              <option value="all">Все</option><option value="followers">Подписчики и друзья</option><option value="friends">Только друзья</option>
            </select></Field>
          <Field label="Кто может писать в ЛС">
            <select className="inp" value={u.privacy.dm} disabled={!c.adult} onChange={e => { try { API.setPrivacy('dm', e.target.value) } catch (err) { toast(err.message, { tone: 'warn' }) } }}>
              <option value="all">Все</option><option value="friends">Только друзья</option><option value="none">Никто</option>
            </select></Field>
          <Field label="Кто видит мои сторис">
            <select className="inp" value={u.privacy.stories} onChange={e => API.setPrivacy('stories', e.target.value)}>
              <option value="all">Все</option><option value="followers">Подписчики и друзья</option><option value="friends">Только друзья</option>
            </select></Field>
          {!c.adult && <p className="hint">До 14 лет личные сообщения и лента закрыты. Настройки вернутся автоматически после 14-летия.</p>}
        </div>
      </Panel>
      <Panel title="Рабочая среда студии">
        <div className="settings">
          <Field label="Глубина инструментов">
            <select className="inp" value={u.workspace} disabled={!c.adult} onChange={e => API.setWorkspace(e.target.value)}>
              <option value="simple">Простая — крупные пэды, базовый секвенсор</option>
              <option value="full">Расширенная — пиано-ролл, автоматизация, микшер, запись</option>
            </select></Field>
          <p className="hint">Расширенная среда включает клипы автоматизации, свободное рисование нот, запись с микрофона и визуализацию фильтров.</p>
        </div>
      </Panel>
      <Panel title="Почта и пароль">
        <div className="settings">
          <Field label="Привязанная почта"><input className="inp" value={u.email} readOnly /></Field>
          {!u.local ? <>
            <div className="two">
              <Field label="Текущий пароль"><input className="inp" type="password" value={pw.old} onChange={e => setPw({ ...pw, old: e.target.value })} /></Field>
              <Field label="Новый пароль"><input className="inp" type="password" value={pw.next} onChange={e => setPw({ ...pw, next: e.target.value })} /></Field>
            </div>
            <Btn size="sm" kind="pri" icon="lock" onClick={async () => { try { await API.changePassword(pw.old, pw.next); setPw({ old: '', next: '' }); toast('Пароль изменён') } catch (e) { toast(e.message, { tone: 'danger' }) } }}>Сменить пароль</Btn>
          </> : <p className="hint">Локальный тестовый профиль входит без пароля. Создайте аккаунт по почте, чтобы включить пароль и подтверждение.</p>}
        </div>
      </Panel>
      <Panel title="Дата рождения">
        <div className="settings">
          <Field label="Дата"><input className="inp" type="date" value={birth} max={new Date().toISOString().slice(0, 10)} onChange={e => setBirth(e.target.value)} /></Field>
          <p className="hint">Текущий возраст: <b>{c.age}</b>. Менять дату можно раз в 30 дней. Переход через границу 14 лет требует кода из письма.</p>
          <Btn size="sm" kind="pri" icon="check" onClick={changeBirth}>Обновить дату</Btn>
          {u.birthChanged ? <span className="sub mono">Последнее изменение: {new Date(u.birthChanged).toLocaleDateString('ru-RU')}</span> : null}
        </div>
      </Panel>
      <Panel title="Мои жалобы" className="wide">
        {reports.filter(r => r.by === u.id).map(r => <div key={r.id} className="req"><span className="tag">{r.targetType}</span><span className="grow">{r.reason}</span><span className="sub mono">{r.status} · {ago(r.at)}</span></div>)}
        {!reports.some(r => r.by === u.id) && <p className="hint">Жалоб нет.</p>}
      </Panel>
    </div>}

    <Modal open={!!ageCode} onClose={() => setAgeCode(null)} title="Подтвердите изменение возраста">
      <p className="hint">Код отправлен на {u.email}. Открыть письмо можно в почтовом ящике профиля.</p>
      <Field label="Код"><input className="inp code mono" maxLength={6} value={pw.code || ''} onChange={e => setPw({ ...pw, code: e.target.value.replace(/\D/g, '') })} /></Field>
      <Btn kind="pri" icon="check" onClick={() => { try { API.confirmBirthChange(pw.code, ageCode); setAgeCode(null); setPw({ ...pw, code: '' }); toast('Возраст обновлён') } catch (e) { toast(e.message, { tone: 'danger' }) } }}>Подтвердить</Btn>
    </Modal>
    <Modal open={inbox} onClose={() => setInbox(false)} title="Почтовый ящик" wide>
      {myMail.length ? <div className="maillist">{myMail.map(m => <article key={m.id} className={cx('letter', !m.read && 'unread')} onClick={() => readMail(m.id)}>
        <header><b>{m.subject}</b><span className="mono sub">{new Date(m.at).toLocaleString('ru-RU')}</span></header>
        <p>{m.body}</p><div className="codebig mono">{m.code}</div></article>)}</div> : <Empty text="Писем нет." />}
    </Modal>
    <ShareModal post={share} onClose={() => setShare(null)} toast={toast} />
    <ReportModal ctx={report} onClose={() => setReport(null)} toast={toast} />
  </div>
}