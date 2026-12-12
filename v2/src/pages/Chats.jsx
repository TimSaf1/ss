import React, { useMemo, useRef, useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  useDB, set, me, U, dn, uid, ago, cx, LIMIT, CRU, PERMS,
  member, role, can, blocked, canDM, ensureDM, sendMsg, baseRoles
} from '../lib/core'
import A from '../lib/audio'
import { I, Btn, Panel, Tabs, Field, Inp, Sel, Search, Empty, Av, ULink, TChip, Toggle, toast, modal } from '../lib/ui'

const FILTERS = [['all', 'Все'], ['dm', 'Личные'], ['small', 'Малые'], ['large', 'Большие'], ['community', 'Сообщества']]
const dayKey = t => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })

export default function Chats() {
  const S = useDB()
  const u = me()
  const nav = useNavigate()
  const mine = S.chats.filter(c => member(c, u.id) && !c.members.some(m => m.userId !== u.id && blocked(u.id, m.userId)))
  const [active, setActive] = useState(mine[0]?.id || null)
  const [view, setView] = useState('chat')
  const [tab, setTab] = useState('chat')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [text, setText] = useState('')
  const [attach, setAttach] = useState('')
  const [cq, setCq] = useState('')
  const scroller = useRef(null)

  const titleOf = c => c.kind === 'dm' ? dn(c.members.find(m => m.userId !== u.id)?.userId) : c.title
  const c = S.chats.find(x => x.id === active)
  const myTracks = S.tracks.filter(t => t.ownerId === u.id)

  const canWrite = c ? (c.kind === 'dm' || can(c, u.id, 'write')) : false
  const canSettings = c ? (c.kind !== 'dm' && can(c, u.id, 'settings')) : false
  const canPin = c ? (c.kind !== 'dm' && can(c, u.id, 'pin')) : false
  const isOwner = c ? c.ownerId === u.id : false

  const tabs = useMemo(() => {
    if (!c) return []
    const list = [['chat', 'Чат'], ['members', 'Участники · ' + c.members.length]]
    if (canSettings) list.push(['settings', 'Настройки'])
    if (c.kind !== 'dm') list.push(['perms', 'Разрешения'])
    return list
  }, [c?.id, c?.members.length, c?.kind, canSettings])

  useEffect(() => { if (tabs.length && !tabs.some(([k]) => k === tab)) setTab('chat') }, [tabs, tab])
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight }, [c?.msgs.length, tab, active])

  const list = mine
    .filter(x => filter === 'all' || x.kind === filter)
    .filter(x => titleOf(x).toLowerCase().includes(q.toLowerCase()))

  const recs = S.chats
    .filter(x => x.kind === 'community' && !member(x, u.id) && !x.banned.includes(u.id))
    .map(x => ({ c: x, s: x.tags.filter(t => u.interests.includes(t)).length * 3 + x.members.length * 0.1 + x.msgs.length * 0.05 }))
    .sort((a, b) => b.s - a.s).map(x => x.c)
  const found = S.chats.filter(x => x.kind === 'community' &&
    (!cq || (x.title + x.topic + x.tags.join(' ')).toLowerCase().includes(cq.toLowerCase())))

  const open = id => { A.click(); setActive(id); setView('chat'); setTab('chat') }
  const send = () => {
    if (!c || !canWrite) return
    if (!text.trim() && !attach) return
    try {
      sendMsg(c.id, text, attach ? { type: 'track', id: attach } : null)
      setText(''); setAttach('')
    } catch (e) { toast(e.message, { tone: 'bad' }) }
  }
  const leave = () => {
    if (!c) return
    if (c.kind === 'dm') {
      set(s => ({ ...s, chats: s.chats.filter(x => x.id !== c.id) }))
      setActive(null); toast('Диалог удалён'); return
    }
    if (isOwner) {
      const nx = c.members.find(m => m.userId !== u.id)
      if (!nx) {
        set(s => ({ ...s, chats: s.chats.filter(x => x.id !== c.id) }))
        setActive(null); toast('Группа расформирована'); return
      }
      set(s => ({
        ...s, chats: s.chats.map(x => x.id === c.id
          ? { ...x, ownerId: nx.userId, members: x.members.filter(m => m.userId !== u.id).map(m => m.userId === nx.userId ? { ...m, roleId: 'r_admin' } : m) }
          : x)
      }))
      setActive(null); toast('Вы вышли, владение передано'); return
    }
    set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, members: x.members.filter(m => m.userId !== u.id) } : x) }))
    setActive(null); toast('Вы вышли из группы')
  }
  const createGroup = () => {
    if (!u.privacy.groups) {
      modal('Создание групп недоступно', close => (
        <div className="form">
          <p className="hint">В настройках приватности запрещено участие в группах. Включите «Кто-либо может добавлять меня в группы», чтобы создавать группы и быть добавленным в них.</p>
          <Btn kind="pri" icon="profile" onClick={() => { close(); nav('/profile') }}>Открыть настройки</Btn>
        </div>
      ))
      return
    }
    modal('Новая группа', close => <GroupForm close={close} onDone={open} />, true)
  }
  const join = x => {
    if (!member(x, u.id)) {
      if (x.banned.includes(u.id)) { toast('Вы заблокированы в этом сообществе', { tone: 'bad' }); return }
      set(s => ({ ...s, chats: s.chats.map(y => y.id === x.id ? { ...y, members: [...y.members, { userId: u.id, roleId: y.roles[y.roles.length - 1].id, joinedAt: Date.now() }] } : y) }))
      toast('Вы вступили в «' + x.title + '»')
    }
    open(x.id)
  }

  const commCard = x => (
    <div className="panel tcard" key={x.id}>
      <div className="commhead">
        <span className="gav"><I n="users" s={18} /></span>
        <div className="grow"><b>{x.title}</b><span className="sub">{x.members.length} участников · без лимита</span></div>
      </div>
      <p className="hint">{x.topic || 'Без описания.'}</p>
      <div className="chips">{x.tags.map(t => <span className="tag" key={t}>{t}</span>)}</div>
      <Btn kind="pri" size="sm" icon={member(x, u.id) ? 'chat' : 'plus'} onClick={() => join(x)}>
        {member(x, u.id) ? 'Открыть' : 'Вступить'}
      </Btn>
    </div>
  )

  const pinned = c?.pinned ? c.msgs.find(m => m.id === c.pinned) : null

  return (
    <div className="pin">
      <header className="eh">
        <div><span className="ek">сообщения</span><h1 className="et">Директ, группы и сообщества</h1></div>
        <div className="etools">
          <Btn kind={view === 'discover' ? 'on' : 'gh'} size="sm" icon="search" onClick={() => setView(view === 'discover' ? 'chat' : 'discover')}>
            {view === 'discover' ? 'К диалогам' : 'Найти сообщества'}
          </Btn>
          <Btn kind="pri" size="sm" icon="plus" onClick={createGroup}>Создать группу</Btn>
        </div>
      </header>

      <div className="chatslayout">
        <aside className="panel chatrail">
          <div className="crsearch"><Search ph="Поиск диалога" value={q} onInput={setQ} /></div>
          <div className="chips crfilters">
            {FILTERS.map(([k, l]) => (
              <button key={k} className={cx('chip', filter === k && 'on')} onClick={() => { A.click(); setFilter(k) }}>{l}</button>
            ))}
          </div>
          <div className="chatlist">
            {list.map(x => {
              const last = x.msgs[x.msgs.length - 1]
              const lim = LIMIT[x.kind]
              return (
                <button key={x.id} className={cx('chatrow', active === x.id && view === 'chat' && 'on')} onClick={() => open(x.id)}>
                  {x.kind === 'dm'
                    ? <Av user={U(x.members.find(m => m.userId !== u.id)?.userId)} size={38} />
                    : <span className="gav"><I n={x.kind === 'community' ? 'users' : 'chat'} s={18} /></span>}
                  <span className="chatrowt">
                    <b>{titleOf(x)}</b>
                    <span className="sub">{last ? last.text.slice(0, 34) : 'Пусто'}</span>
                  </span>
                  <span className="chatrowmeta">
                    {x.pinned && <I n="pin" s={12} />}
                    {x.kind !== 'dm' && <span className="mono">{x.members.length}{lim === Infinity ? '' : '/' + lim}</span>}
                  </span>
                </button>
              )
            })}
            {!list.length && <Empty text="Диалогов нет. Откройте профиль пользователя и нажмите «Написать»." />}
          </div>
        </aside>

        <section className="panel chatmain">
          {view === 'discover' ? (
            <div className="cmbody">
              <div className="cmdisc">
                <h3>Сообщества</h3>
                <Search ph="Название, тема или тег" value={cq} onInput={setCq} />
              </div>
              <Panel title="Рекомендации" right={<span className="sub">по интересам: {u.interests.join(', ') || 'не заданы'}</span>}>
                {recs.length ? <div className="tgrid">{recs.slice(0, 4).map(commCard)}</div> : <Empty text="Новых сообществ по вашим интересам нет." />}
              </Panel>
              <Panel title={'Результаты поиска · ' + found.length}>
                {found.length ? <div className="tgrid">{found.map(commCard)}</div> : <Empty text="Ничего не найдено." />}
              </Panel>
            </div>
          ) : !c ? (
            <div className="cmbody"><Empty text="Выберите диалог слева или найдите сообщество." action={<Btn kind="pri" icon="search" onClick={() => setView('discover')}>Найти сообщества</Btn>} /></div>
          ) : (
            <>
              <header className="cmhead">
                {c.kind === 'dm'
                  ? <Av user={U(c.members.find(m => m.userId !== u.id)?.userId)} size={40} />
                  : <span className="gav"><I n={c.kind === 'community' ? 'users' : 'chat'} s={18} /></span>}
                <div className="cmtitle">
                  <b>{titleOf(c)}</b>
                  <span className="sub">
                    {CRU[c.kind]} · {c.members.length}{LIMIT[c.kind] === Infinity ? ' участников · без лимита' : ' / ' + LIMIT[c.kind]}
                    {c.kind !== 'dm' && ' · ваша роль: ' + (role(c, u.id)?.name || '—')}
                  </span>
                </div>
                <div className="grow" />
                <Btn icon="logout" kind="gh" size="sm" title="Выйти из чата" onClick={leave}>Выйти</Btn>
              </header>

              <div className="cmtabs"><Tabs items={tabs} value={tab} onChange={setTab} /></div>

              <div className="cmbody">
                {tab === 'chat' && (
                  <>
                    {pinned && (
                      <div className="pinbar">
                        <I n="pin" s={16} />
                        <p><b>{dn(pinned.authorId)}: </b>{pinned.text}</p>
                        {canPin && <Btn icon="close" kind="gh" size="sm" title="Открепить" onClick={() => set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, pinned: null } : x) }))} />}
                      </div>
                    )}
                    <div className="msgs" ref={scroller}>
                      {c.msgs.map((m, i) => {
                        const mineMsg = m.authorId === u.id
                        const prev = c.msgs[i - 1]
                        const newDay = !prev || dayKey(prev.at) !== dayKey(m.at)
                        const canDelete = mineMsg || can(c, u.id, 'deleteAny')
                        return (
                          <React.Fragment key={m.id}>
                            {newDay && <div className="daysep"><span>{dayKey(m.at)}</span></div>}
                            <div className={cx('msg', mineMsg && 'mine')}>
                              {!mineMsg && <ULink id={m.authorId} size={28} />}
                              <div className="bub">
                                {c.kind !== 'dm' && !mineMsg && <b className="bn">{dn(m.authorId)} · {role(c, m.authorId)?.name || 'участник'}</b>}
                                {m.text && <p>{m.text}</p>}
                                {m.attach?.type === 'track' && <TChip id={m.attach.id} compact />}
                                {m.attach?.type === 'post' && (
                                  <div className="attpost">{m.attach.text}…{m.attach.trackId && <TChip id={m.attach.trackId} compact />}</div>
                                )}
                                {m.attach?.type === 'story' && <span className="tag">ответ на сторис</span>}
                                <span className="sub mono">{ago(m.at)}</span>
                                {(canPin || canDelete) && (
                                  <div className="bubacts">
                                    {canPin && <Btn icon="pin" kind="gh" size="sm" title={c.pinned === m.id ? 'Открепить' : 'Закрепить'}
                                      onClick={() => set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, pinned: x.pinned === m.id ? null : m.id } : x) }))} />}
                                    {canDelete && <Btn icon="trash" kind="gh" size="sm" title="Удалить"
                                      onClick={() => set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, msgs: x.msgs.filter(y => y.id !== m.id), pinned: x.pinned === m.id ? null : x.pinned } : x) }))} />}
                                  </div>
                                )}
                              </div>
                            </div>
                          </React.Fragment>
                        )
                      })}
                      {!c.msgs.length && <Empty text="Начните разговор — отправьте текст или свой луп." />}
                    </div>

                    {canWrite ? (
                      <div className="composer">
                        <Sel value={attach} onChange={setAttach} opts={[['', 'Прикрепить луп…'], ...myTracks.map(t => [t.id, t.name])]} />
                        <Inp placeholder="Сообщение…" value={text} onChange={e => setText(e.target.value)}
                          onKeyDown={e => { if (e.key === 'Enter') send() }} />
                        <Btn icon="up" kind="pri" size="sm" title="Отправить" onClick={send} />
                      </div>
                    ) : (
                      <div className="nowrite"><I n="lock" s={16} />Ваша роль «{role(c, u.id)?.name}» не может писать сообщения в этом чате.</div>
                    )}
                  </>
                )}

                {tab === 'members' && (
                  <div className="memlist">
                    {c.members.map(m => {
                      const rl = role(c, m.userId)
                      const owner = c.ownerId === m.userId
                      return (
                        <div className="memrow" key={m.userId}>
                          <ULink id={m.userId} size={32} />
                          <span className="tag" style={{ '--e1': `var(${rl?.hue || '--c1'})` }}>{rl?.name}</span>
                          {owner && <span className="tag">создатель</span>}
                          <div className="grow" />
                          {!owner && isOwner && c.kind !== 'dm' && (
                            <Sel value={m.roleId} onChange={v => set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, members: x.members.map(y => y.userId === m.userId ? { ...y, roleId: v } : y) } : x) }))}
                              opts={c.roles.map(r => [r.id, r.name])} />
                          )}
                          {!owner && can(c, u.id, 'kick') && (
                            <Btn icon="close" kind="gh" size="sm" title="Исключить" onClick={() => {
                              set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, members: x.members.filter(y => y.userId !== m.userId) } : x) }))
                              toast('Участник исключён')
                            }} />
                          )}
                          {!owner && can(c, u.id, 'ban') && (
                            <Btn icon="ban" kind="gh" size="sm" title="Забанить" onClick={() => {
                              set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, members: x.members.filter(y => y.userId !== m.userId), banned: [...new Set([...x.banned, m.userId])] } : x) }))
                              toast('Участник заблокирован')
                            }} />
                          )}
                        </div>
                      )
                    })}
                    {c.banned.length > 0 && (
                      <div className="banblock">
                        <span className="ctl-l">Заблокированные</span>
                        {c.banned.map(b => (
                          <div className="memrow" key={b}>
                            <ULink id={b} size={28} /><div className="grow" />
                            {can(c, u.id, 'ban') && (
                              <Btn kind="gh" size="sm" onClick={() => set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, banned: x.banned.filter(y => y !== b) } : x) }))}>Снять бан</Btn>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {tab === 'settings' && canSettings && (
                  <div className="form">
                    <Field label="Название">
                      <Inp value={c.title} onChange={e => set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, title: e.target.value } : x) }))} />
                    </Field>
                    <Field label="Описание">
                      <Inp value={c.topic} onChange={e => set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, topic: e.target.value } : x) }))} />
                    </Field>
                    <Field label="Тип чата">
                      <Sel value={c.kind} onChange={v => {
                        if (c.members.length > LIMIT[v]) { toast('В чате ' + c.members.length + ' участников — лимит нового типа ' + LIMIT[v], { tone: 'warn' }); return }
                        set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, kind: v } : x) }))
                        toast('Тип изменён')
                      }} opts={[['small', 'Малая группа · до 15'], ['large', 'Большая группа · до 100'], ['community', 'Сообщество · без лимита']]} />
                    </Field>
                    <Field label="Теги (через запятую)">
                      <Inp value={c.tags.join(', ')} onChange={e => set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) } : x) }))} />
                    </Field>
                    {isOwner && (
                      <div className="chips">
                        <Btn icon="plus" kind="gh" size="sm" onClick={() => modal('Новая роль', close => <RoleForm c={c} close={close} />)}>Новая роль</Btn>
                      </div>
                    )}
                    <p className="hint">Создатель обладает всеми правами. Остальные права задаются ролями во вкладке «Разрешения».</p>
                  </div>
                )}

                {tab === 'perms' && c.kind !== 'dm' && (
                  <div>
                    <div className="permgrid">
                      <div className="hd" style={{ textAlign: 'left' }}>Роль</div>
                      {PERMS.map(([, l]) => <div className="hd" key={l}>{l}</div>)}
                      {c.roles.map(r => (
                        <React.Fragment key={r.id}>
                          <div className="rolecell">
                            <span className="tag" style={{ '--e1': `var(${r.hue})` }}>{r.name}</span>
                            {isOwner && c.roles.length > 1 && (
                              <Btn icon="trash" kind="gh" size="sm" title="Удалить роль" onClick={() => {
                                const fb = c.roles.find(x => x.id !== r.id).id
                                set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, roles: x.roles.filter(y => y.id !== r.id), members: x.members.map(m => m.roleId === r.id ? { ...m, roleId: fb } : m) } : x) }))
                              }} />
                            )}
                          </div>
                          {PERMS.map(([k]) => (
                            <div className="permcell" key={k}>
                              {isOwner
                                ? <Toggle label="" on={!!r.perms[k]} onChange={v => set(s => ({ ...s, chats: s.chats.map(x => x.id === c.id ? { ...x, roles: x.roles.map(y => y.id === r.id ? { ...y, perms: { ...y.perms, [k]: v } } : y) } : x) }))} />
                                : <span className={cx('permro', r.perms[k] && 'yes')}><I n={r.perms[k] ? 'check' : 'minus'} s={14} /></span>}
                            </div>
                          ))}
                        </React.Fragment>
                      ))}
                    </div>
                    <p className="hint" style={{ marginTop: 12 }}>
                      {isOwner
                        ? 'Флаги применяются мгновенно: «Закреплять» включает кнопку закрепления, «Удалять чужие» — удаление любых сообщений, «Настройки» — доступ к вкладке настроек.'
                        : 'Матрица прав доступна только для просмотра. Изменять её может создатель чата.'}
                    </p>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function RoleForm({ c, close }) {
  const [name, setName] = useState('')
  return (
    <div className="form">
      <Field label="Название роли"><Inp value={name} placeholder="VIP" onChange={e => setName(e.target.value)} /></Field>
      <Btn kind="pri" icon="check" onClick={() => {
        if (!name.trim()) return
        set(s => ({
          ...s, chats: s.chats.map(x => x.id === c.id
            ? { ...x, roles: [...x.roles, { id: uid('r'), name: name.trim(), hue: ['--c3', '--c5', '--c6', '--c7', '--c8'][x.roles.length % 5], perms: { write: true, deleteAny: false, kick: false, ban: false, pin: false, settings: false } }] }
            : x)
        }))
        close(); toast('Роль создана')
      }}>Создать</Btn>
    </div>
  )
}

function GroupForm({ close, onDone }) {
  const S = useDB()
  const u = me()
  const [kind, setKind] = useState('small')
  const [title, setTitle] = useState('')
  const [members, setMembers] = useState([])
  const [tags, setTags] = useState('')
  const others = S.users.filter(x => x.id !== u.id && !blocked(u.id, x.id))
  const toggle = x => {
    if (members.includes(x.id)) { setMembers(members.filter(m => m !== x.id)); return }
    if (!x.privacy.groups) { toast(x.name + ' запретил добавлять себя в группы', { tone: 'warn' }); return }
    if (members.length + 1 >= LIMIT[kind]) { toast('Лимит ' + LIMIT[kind] + ' участников', { tone: 'warn' }); return }
    setMembers([...members, x.id])
  }
  return (
    <div className="form">
      <div className="two">
        <Field label="Название"><Inp value={title} placeholder="Сведение по ночам" onChange={e => setTitle(e.target.value)} /></Field>
        <Field label="Тип"><Sel value={kind} onChange={setKind} opts={[['small', 'Малая · до 15'], ['large', 'Большая · до 100'], ['community', 'Сообщество · без лимита']]} /></Field>
      </div>
      <Field label="Теги"><Inp value={tags} placeholder="сведение, лоу-фай" onChange={e => setTags(e.target.value)} /></Field>
      <div>
        <span className="ctl-l">Участники · {members.length} / {LIMIT[kind] === Infinity ? '∞' : LIMIT[kind] - 1}</span>
        <div className="picklist">
          {others.map(x => (
            <button key={x.id} className={cx('pick', members.includes(x.id) && 'on')} onClick={() => toggle(x)}>
              <Av user={x} size={30} />
              <span><b>{x.name}</b><span className="sub mono">@{x.username}</span></span>
              {!x.privacy.groups && <span className="tag">запретил группы</span>}
              {members.includes(x.id) && <I n="check" s={16} />}
            </button>
          ))}
        </div>
      </div>
      <Btn kind="pri" icon="users" onClick={() => {
        if (!title.trim()) { toast('Название обязательно', { tone: 'warn' }); return }
        const chat = {
          id: uid('ch'), kind, title: title.trim(), ownerId: u.id, topic: '',
          tags: tags.split(',').map(t => t.trim()).filter(Boolean), banned: [], pinned: null,
          roles: baseRoles(), createdAt: Date.now(),
          members: [{ userId: u.id, roleId: 'r_admin', joinedAt: Date.now() }, ...members.map(m => ({ userId: m, roleId: 'r_mem', joinedAt: Date.now() }))],
          msgs: []
        }
        set(s => ({ ...s, chats: [...s.chats, chat] }))
        onDone(chat.id); close(); toast('Группа создана')
      }}>Создать</Btn>
    </div>
  )
}
