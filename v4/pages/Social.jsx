import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDB, set, get, me, uid, ago, TR, U, dn, blocked, foll, fr, friends, seeStory, canDM, ensureDM, sendMsg, cx } from '../lib/core'
import A from '../lib/audio'
import { I, Btn, Panel, Tabs, Field, Inp, Sel, Search, Empty, Av, ULink, TChip, toast, modal, gate } from '../lib/ui'

export function PollView({ poll, onVote }) {
  const u = me(), total = poll.options.reduce((a, o) => a + o.votes.length, 0) || 1
  return <div className="poll">{poll.q && <b style={{ fontSize:13.5 }}>{poll.q}</b>}
    {poll.options.map(o => { const mine = u && o.votes.includes(u.id)
      return <button key={o.id} className={cx('polla', mine && 'on')} onClick={() => { if (gate()) return; onVote(o.id) }}>
        <i style={{ width:(o.votes.length / total * 100) + '%' }} /><span>{o.t}</span><b className="mono">{Math.round(o.votes.length / total * 100)}%</b></button> })}
  </div>
}
export function PollEditor({ state, setState }) {
  const opts = state.options
  const upd = (i, v) => setState({ ...state, options:opts.map((o, j) => j === i ? { t:v } : o) })
  return <div className="form">
    <Field label="Вопрос"><Inp value={state.q} maxLength={90} placeholder="Вопрос опроса" onChange={e => setState({ ...state, q:e.target.value })} /></Field>
    <div>
      <div className="chips"><span className="ctl-l">Варианты ответа</span><span className="mono sub">{opts.length} / 10</span><div className="grow" />
        <Btn icon="plus" kind="gh" size="sm" disabled={opts.length >= 10} onClick={() => setState({ ...state, options:[...opts, { t:'' }] })}>Добавить вариант</Btn></div>
      <div style={{ display:'flex', flexDirection:'column', gap:7, marginTop:8 }}>
        {opts.map((o, i) => <div className="optrow" key={i}>
          <span className="mono sub" style={{ width:20 }}>{i + 1}</span>
          <Inp value={o.t} maxLength={60} placeholder={'Вариант ' + (i + 1)} onChange={e => upd(i, e.target.value)} />
          <Btn icon="trash" kind="gh" size="sm" title="Удалить вариант" disabled={opts.length <= 2} onClick={() => setState({ ...state, options:opts.filter((_, j) => j !== i) })} />
        </div>)}
      </div>
    </div>
  </div>
}
export function ShareModal({ post, close }) {
  const u = me(), S = useDB()
  const [tab, setTab] = useState('repost'), [target, setTarget] = useState(null)
  const frs = S.friends.filter(f => f.state === 'accepted' && (f.a === u.id || f.b === u.id)).map(f => U(f.a === u.id ? f.b : f.a)).filter(Boolean)
  const groups = S.chats.filter(c => c.kind !== 'dm' && c.members.some(m => m.userId === u.id))
  return <div>
    <Tabs items={[['repost','Репост'],['dm','Другу в ЛС'],['group','В групповой чат']]} value={tab} onChange={k => { setTab(k); setTarget(null) }} />
    <div className="form" style={{ paddingTop:12 }}>
      {tab === 'repost' && <>
        <p className="hint">Запись появится в вашем профиле со ссылкой на оригинал автора.</p>
        <Btn kind="pri" icon="share" onClick={() => {
          set(s => ({ ...s, posts:[{ id:uid('p'), authorId:u.id, text:post.text, at:Date.now(), trackId:post.trackId, repostOf:post.authorId, likes:[], comments:[], poll:null }, ...s.posts] }))
          toast('Репост опубликован'); close() }}>Репостнуть к себе</Btn>
      </>}
      {tab === 'dm' && (frs.length ? <div className="picklist">{frs.map(x => <button key={x.id} className={cx('pick', target === x.id && 'on')} onClick={() => setTarget(x.id)}>
        <Av user={x} size={32} /><span><b>{x.name}</b><span className="sub mono">@{x.username}</span></span>{!canDM(u, x) && <span className="tag">ЛС закрыты</span>}</button>)}</div>
        : <Empty text="Друзей пока нет — отправьте заявку из профиля пользователя." />)}
      {tab === 'group' && (groups.length ? <div className="picklist">{groups.map(g => <button key={g.id} className={cx('pick', target === g.id && 'on')} onClick={() => setTarget(g.id)}>
        <span className="gav"><I n="users" s={18} /></span><span><b>{g.title}</b><span className="sub">{g.members.length} участников</span></span></button>)}</div>
        : <Empty text="Групповых чатов нет — создайте их в разделе «Чаты»." />)}
      {tab !== 'repost' && target && <Btn kind="pri" icon="up" onClick={() => {
        try { const cid = tab === 'dm' ? ensureDM(target).id : target
          sendMsg(cid, 'Поделился записью', { type:'post', id:post.id, text:post.text.slice(0, 90), trackId:post.trackId })
          toast('Отправлено'); close() } catch (e) { toast(e.message, { tone:'bad' }) } }}>Отправить</Btn>}
    </div>
  </div>
}
export function ReportModal({ type, id, close }) {
  const [reason, setReason] = useState('')
  return <div className="form">
    <Field label="Что не так"><Inp value={reason} maxLength={160} placeholder="Опишите причину" onChange={e => setReason(e.target.value)} /></Field>
    <div className="chips">{['Спам','Оскорбления','Чужой трек','Неприемлемый контент'].map(r => <button key={r} className="chip" onClick={() => setReason(r)}>{r}</button>)}</div>
    <Btn kind="pri" icon="flag" onClick={() => { if (!reason.trim()) { toast('Опишите причину', { tone:'warn' }); return }
      set(s => ({ ...s, reports:[...s.reports, { id:uid('rp'), by:me().id, targetType:type, targetId:id, reason:reason.trim(), at:Date.now(), status:'на рассмотрении' }] }))
      toast('Жалоба отправлена'); close() }}>Отправить жалобу</Btn>
  </div>
}
export function PostCard({ p }) {
  const S = useDB(), u = me(), post = S.posts.find(x => x.id === p.id) || p
  const [open, setOpen] = useState(false), [cmt, setCmt] = useState('')
  const liked = u && post.likes.includes(u.id)
  const addC = () => { if (!cmt.trim()) return; set(s => ({ ...s, posts:s.posts.map(x => x.id === post.id ? { ...x, comments:[...x.comments, { id:uid('c'), authorId:u.id, at:Date.now(), text:cmt.trim() }] } : x) })); setCmt(''); A.blip(980, .05, 'sine', .06) }
  return <article className="panel post">
    <header className="posth">
      <ULink id={post.authorId} size={40} sub={ago(post.at)} /><div className="grow" />
      {post.repostOf && <span className="tag">репост</span>}
      <Btn icon="share" kind="gh" size="sm" title="Поделиться" onClick={() => { if (gate()) return; modal('Поделиться записью', close => <ShareModal post={post} close={close} />) }} />
      {u && post.authorId === u.id && <Btn icon="trash" kind="gh" size="sm" title="Удалить" onClick={() => {
        const prev = get().posts
        set(s => ({ ...s, posts:s.posts.filter(x => x.id !== post.id) }))
        toast('Запись удалена', { tone:'bad', undo:() => set(s => ({ ...s, posts:prev })) }) }} />}
      <Btn icon="flag" kind="gh" size="sm" title="Пожаловаться" onClick={() => { if (gate()) return; modal('Жалоба', close => <ReportModal type="post" id={post.id} close={close} />) }} />
    </header>
    {post.repostOf && <div className="repostsrc"><span className="sub">Оригинал:</span><ULink id={post.repostOf} size={20} /></div>}
    <p className="postt">{post.text}</p>
    {post.trackId && <TChip id={post.trackId} />}
    {post.poll && <PollView poll={post.poll} onVote={oid => set(s => ({ ...s, posts:s.posts.map(x => x.id === post.id ? { ...x, poll:{ ...x.poll, options:x.poll.options.map(o => ({ ...o, votes:o.id === oid ? [...new Set([...o.votes, u.id])] : o.votes.filter(v => v !== u.id) })) } } : x) }))} />}
    <footer className="postf">
      <button className={cx('act', liked && 'on')} onClick={() => { if (gate()) return
        set(s => ({ ...s, posts:s.posts.map(x => x.id === post.id ? { ...x, likes:x.likes.includes(u.id) ? x.likes.filter(v => v !== u.id) : [...x.likes, u.id] } : x) }))
        A.blip(liked ? 420 : 880, .06, 'sine', .07) }}><I n="heart" s={17} />{post.likes.length}</button>
      <button className={cx('act', open && 'on')} onClick={() => { if (gate()) return; setOpen(!open) }}><I n="chat" s={17} />{post.comments.length}</button>
      <button className="act" onClick={() => { if (gate()) return; modal('Поделиться записью', close => <ShareModal post={post} close={close} />) }}><I n="share" s={17} />Поделиться</button>
    </footer>
    {open && <div className="cmts">
      {post.comments.map(c => <div className="cmt" key={c.id}><ULink id={c.authorId} size={26} /><p>{c.text}</p>
        {u && (c.authorId === u.id || post.authorId === u.id) && <button className="mini" title="Удалить" onClick={() => set(s => ({ ...s, posts:s.posts.map(x => x.id === post.id ? { ...x, comments:x.comments.filter(y => y.id !== c.id) } : x) }))}>×</button>}</div>)}
      <div className="cform"><Inp placeholder="Ответить…" value={cmt} onChange={e => setCmt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addC() }} />
        <Btn icon="up" kind="pri" size="sm" onClick={addC} /></div>
    </div>}
  </article>
}

export default function Feed() {
  const S = useDB(), u = me()
  const [q, setQ] = useState(''), [sort, setSort] = useState('new')
  const [text, setText] = useState(''), [attach, setAttach] = useState(''), [usePoll, setUsePoll] = useState(false)
  const [poll, setPoll] = useState({ q:'', options:[{ t:'' }, { t:'' }] })
  const myTracks = S.tracks.filter(t => t.ownerId === u.id)
  const list = useMemo(() => {
    let l = S.posts.filter(p => !blocked(u.id, p.authorId))
    if (q) l = l.filter(p => (p.text + dn(p.authorId)).toLowerCase().includes(q.toLowerCase()))
    if (sort === 'new') l = [...l].sort((a, b) => b.at - a.at)
    if (sort === 'hot') l = [...l].sort((a, b) => (b.comments.length * 25 + b.likes.length) - (a.comments.length * 25 + a.likes.length))
    if (sort === 'likes') l = [...l].sort((a, b) => b.likes.length - a.likes.length)
    if (sort === 'friends') l = l.filter(p => friends(u.id, p.authorId) || p.authorId === u.id)
    return l
  }, [S.posts, q, sort, u.id])
  const visible = S.stories.filter(s => s.expires > Date.now() && seeStory(u, s))
  const groups = useMemo(() => { const m = new Map(); visible.forEach(s => { if (!m.has(s.authorId)) m.set(s.authorId, []); m.get(s.authorId).push(s) }); return [...m.entries()] }, [S.stories, u])
  const recent = S.tracks.filter(t => t.recent).slice(0, 6)
  const inc = S.friends.filter(f => f.state === 'pending' && f.b === u.id)

  const publish = () => {
    const pl = usePoll ? { q:poll.q, options:poll.options.filter(o => o.t.trim()) } : null
    if (!text.trim() && !pl) { toast('Пустой пост не публикуется', { tone:'warn' }); return }
    if (pl && (!pl.q.trim() || pl.options.length < 2)) { toast('Опрос: вопрос и минимум 2 заполненных варианта', { tone:'warn' }); return }
    set(s => ({ ...s, posts:[{ id:uid('p'), authorId:u.id, text:text.trim(), at:Date.now(), trackId:attach || null, repostOf:null, likes:[], comments:[],
      poll:pl ? { q:pl.q, options:pl.options.map(o => ({ id:uid('o'), t:o.t.trim(), votes:[] })) } : null }, ...s.posts] }))
    setText(''); setAttach(''); setUsePoll(false); setPoll({ q:'', options:[{ t:'' }, { t:'' }] }); toast('Опубликовано')
  }
  const newStory = () => modal('Новая сторис', close => <StoryForm close={close} myTracks={myTracks} />)
  const openStory = id => modal(dn(S.stories.find(s => s.id === id)?.authorId), close => <StoryView id={id} close={close} />, false)

  return <div className="pin">
    <header className="eh">
      <div><span className="ek">лента</span><h1 className="et">Что звучит сегодня</h1></div>
      <div className="etools"><Search ph="Поиск по записям и авторам" value={q} onInput={setQ} />
        <Sel value={sort} onChange={setSort} opts={[['new','Свежее'],['hot','Обсуждаемое'],['likes','По любви'],['friends','Только друзья']]} /></div>
    </header>
    <div className="stories">
      <button className="story" onClick={() => { A.click(); newStory() }}><span className="ring add"><I n="plus" s={20} /></span><b>Создать</b></button>
      {groups.map(([uid2, items]) => { const a = U(uid2)
        return <button className="story" key={uid2} onClick={() => { A.click(); openStory(items[0].id) }}>
          <span className="ring" style={{ '--kc':`var(${a.hue})` }}><Av user={a} size={46} /></span><b>{a.name.split(' ')[0]}</b>
          {items.length > 1 && <span className="storyn mono">{items.length}</span>}</button> })}
      {!groups.length && <span className="hint" style={{ maxWidth:330 }}>Сторис видны подписчикам и друзьям — подпишитесь на авторов, чтобы они появились.</span>}
    </div>
    <div className="fgrid">
      <div className="fmain">
        <Panel title="Новая запись">
          <div className="comp"><Av user={u} size={40} />
            <div className="grow">
              <textarea className="inp" maxLength={600} placeholder="Расскажите, что собрали сегодня…" value={text} onChange={e => setText(e.target.value)} />
              {attach && <div className="attachrow"><TChip id={attach} compact /><Btn icon="close" kind="gh" size="sm" title="Убрать" onClick={() => setAttach('')} /></div>}
              {usePoll && <div style={{ marginTop:10 }}><PollEditor state={poll} setState={setPoll} /></div>}
              <div className="compb">
                <Sel value={attach} onChange={setAttach} opts={[['','Прикрепить луп…'], ...myTracks.map(t => [t.id, t.name + ' · ' + t.bpm + ' BPM'])]} />
                {!myTracks.length && <span className="hint">Лупы берутся из ваших опубликованных треков.</span>}
                <Btn icon="charts" kind={usePoll ? 'on' : 'gh'} size="sm" onClick={() => setUsePoll(!usePoll)}>{usePoll ? 'Убрать опрос' : 'Добавить опрос'}</Btn>
                <div className="grow" /><span className="mono sub">{text.length}/600</span>
                <Btn kind="pri" size="sm" icon="up" onClick={publish}>Выложить</Btn>
              </div>
            </div></div>
        </Panel>
        {!list.length && <Empty text="По этому фильтру пусто. Смените сортировку или напишите первую запись." />}
        {list.map(p => <PostCard key={p.id} p={p} />)}
      </div>
      <aside className="fside">
        <Panel title="Недавние биты">{recent.length ? <div className="recent">{recent.map(t => <div key={t.id}><TChip id={t.id} compact /><ULink id={t.ownerId} size={20} /></div>)}</div> : <Empty text="Пока никто не выложил бит в эту секцию." />}</Panel>
        <Panel title="Заявки в друзья">{inc.length ? inc.map(f => <div className="req" key={f.id}><ULink id={f.a} size={32} />
          <Btn icon="check" kind="pri" size="sm" title="Принять" onClick={() => { set(s => ({ ...s, friends:s.friends.map(x => x.id === f.id ? { ...x, state:'accepted' } : x) })); toast('Заявка принята') }} />
          <Btn icon="close" kind="gh" size="sm" title="Отклонить" onClick={() => set(s => ({ ...s, friends:s.friends.filter(x => x.id !== f.id) }))} /></div>) : <p className="hint">Новых заявок нет.</p>}</Panel>
      </aside>
    </div>
  </div>
}

function StoryForm({ close, myTracks }) {
  const u = me()
  const [kind, setKind] = useState('text'), [text, setText] = useState(''), [tid, setTid] = useState(myTracks[0]?.id || '')
  const [aud, setAud] = useState(u.privacy.stories), [poll, setPoll] = useState({ q:'', options:[{ t:'' }, { t:'' }] })
  const publish = () => {
    const pl = kind === 'poll' ? { q:poll.q, options:poll.options.filter(o => o.t.trim()) } : null
    if (pl && (!pl.q.trim() || pl.options.length < 2)) { toast('Заполните вопрос и минимум 2 варианта', { tone:'warn' }); return }
    if (kind === 'track' && !tid) { toast('Выберите трек', { tone:'warn' }); return }
    set(s => ({ ...s, stories:[{ id:uid('st'), authorId:u.id, at:Date.now(), expires:Date.now() + 864e5, kind,
      text:text || (kind === 'track' ? 'Новый трек уже в профиле' : ''), trackId:kind === 'track' ? tid : null,
      poll:pl ? { q:pl.q, options:pl.options.map(o => ({ id:uid('o'), t:o.t.trim(), votes:[] })) } : null, audience:aud, reactions:[], views:[] }, ...s.stories] }))
    close(); toast('Сторис опубликована на 24 часа')
  }
  return <div>
    <Tabs items={[['text','Текст'],['track','О треке'],['poll','Опрос']]} value={kind} onChange={setKind} />
    <div className="form" style={{ paddingTop:12 }}>
      {kind === 'track' && <Field label="Ваш трек"><Sel value={tid} onChange={setTid} opts={myTracks.length ? myTracks.map(t => [t.id, t.name]) : [['','Нет опубликованных треков']]} /></Field>}
      {kind === 'poll' ? <PollEditor state={poll} setState={setPoll} /> : <Field label="Подпись"><Inp value={text} maxLength={160} onChange={e => setText(e.target.value)} /></Field>}
      <Field label="Кто видит"><Sel value={aud} onChange={setAud} opts={[['all','Все'],['followers','Подписчики и друзья'],['friends','Только друзья']]} /></Field>
      <Btn kind="pri" icon="up" onClick={publish}>Опубликовать сторис</Btn>
    </div>
  </div>
}
function StoryView({ id, close }) {
  const S = useDB(), u = me(), [cur, setCur] = useState(id), [reply, setReply] = useState('')
  const s = S.stories.find(x => x.id === cur)
  if (!s) return <Empty text="Сторис больше недоступна." />
  const a = U(s.authorId)
  if (!s.views.includes(u.id)) setTimeout(() => set(x => ({ ...x, stories:x.stories.map(y => y.id === s.id && !y.views.includes(u.id) ? { ...y, views:[...y.views, u.id] } : y) })), 0)
  const all = S.stories.filter(x => x.expires > Date.now() && seeStory(u, x))
  return <div className="storyview" style={{ '--kc':`var(${a.hue})` }}>
    <div className="svbody">
      <span className="tag">{(s.kind === 'poll' ? 'опрос' : s.kind === 'track' ? 'новый трек' : 'сторис') + ' · ' + ago(s.at)}</span>
      <h2>{s.kind === 'poll' ? s.poll.q : s.text}</h2>
      {s.trackId && <TChip id={s.trackId} />}
      {s.kind === 'poll' && <PollView poll={s.poll} onVote={oid => set(x => ({ ...x, stories:x.stories.map(y => y.id === s.id ? { ...y, poll:{ ...y.poll, options:y.poll.options.map(o => ({ ...o, votes:o.id === oid ? [...new Set([...o.votes, u.id])] : o.votes.filter(v => v !== u.id) })) } } : y) }))} />}
    </div>
    <div className="svr">
      {['🔥','❤️','🎧','👏','🤯'].map(e => <button key={e} className={cx('react', s.reactions.some(r => r.userId === u.id && r.emoji === e) && 'on')}
        onClick={() => { set(x => ({ ...x, stories:x.stories.map(y => y.id === s.id ? { ...y, reactions:[...y.reactions.filter(r => r.userId !== u.id), { userId:u.id, emoji:e }] } : y) })); A.blip(900, .05, 'sine', .07) }}>{e}</button>)}
      <div className="grow" /><span className="sub mono"><I n="eye" s={13} /> {s.views.length}</span>
      {s.authorId === u.id && <Btn icon="trash" kind="gh" size="sm" title="Удалить" onClick={() => { set(x => ({ ...x, stories:x.stories.filter(y => y.id !== s.id) })); close() }} />}
    </div>
    <div className="cform"><Inp placeholder="Ответить в директ…" value={reply} onChange={e => setReply(e.target.value)} />
      <Btn icon="up" kind="pri" size="sm" onClick={() => { try { const c = ensureDM(s.authorId); sendMsg(c.id, reply || 'Реакция на сторис', { type:'story', id:s.id }); setReply(''); toast('Ответ ушёл в директ'); close() } catch (e) { toast(e.message, { tone:'bad' }) } }} /></div>
    <div className="svdots">{all.map(x => <button key={x.id} className={cx('svdot', x.id === s.id && 'on')} title={dn(x.authorId)} onClick={() => setCur(x.id)} />)}</div>
  </div>
}