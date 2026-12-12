import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDB, set, me, U, dn, uid, ago, cx, LIMIT, CRU, PERMS, member, role, can, blocked, canDM, ensureDM, sendMsg, baseRoles } from '../lib/core'
import A from '../lib/audio'
import { I, Btn, Panel, Tabs, Field, Inp, Sel, Search, Empty, Av, ULink, TChip, Toggle, toast, modal } from '../lib/ui'

export default function Chats() {
  const S = useDB(), u = me(), nav = useNavigate()
  const mine = S.chats.filter(c => member(c, u.id) && !c.members.some(m => m.userId !== u.id && blocked(u.id, m.userId)))
  const [active, setActive] = useState(mine[0]?.id || null), [tab, setTab] = useState('chat')
  const [q, setQ] = useState(''), [text, setText] = useState(''), [cq, setCq] = useState('')
  const titleOf = c => c.kind === 'dm' ? dn(c.members.find(m => m.userId !== u.id).userId) : c.title
  const list = mine.filter(c => titleOf(c).toLowerCase().includes(q.toLowerCase()))
  const c = S.chats.find(x => x.id === active)
  const recs = S.chats.filter(x => x.kind === 'community' && !member(x, u.id) && !x.banned.includes(u.id))
    .map(x => ({ c:x, s:x.tags.filter(t => u.interests.includes(t)).length * 3 + x.members.length * .1 + x.msgs.length * .05 })).sort((a, b) => b.s - a.s).map(x => x.c)
  const found = S.chats.filter(x => x.kind === 'community' && (!cq || (x.title + x.topic + x.tags.join(' ')).toLowerCase().includes(cq.toLowerCase())))
  const send = () => { try { sendMsg(c.id, text); setText('') } catch (e) { toast(e.message, { tone:'bad' }) } }
  const leave = () => {
    if (c.kind === 'dm') { set(s => ({ ...s, chats:s.chats.filter(x => x.id !== c.id) })); setActive(null); toast('Диалог удалён'); return }
    if (c.ownerId === u.id) {
      const nx = c.members.find(m => m.userId !== u.id)
      if (!nx) { set(s => ({ ...s, chats:s.chats.filter(x => x.id !== c.id) })); setActive(null); toast('Группа расформирована'); return }
      set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, ownerId:nx.userId, members:x.members.filter(m => m.userId !== u.id).map(m => m.userId === nx.userId ? { ...m, roleId:'r_admin' } : m) } : x) }))
      setActive(null); toast('Вы вышли, владение передано'); return
    }
    set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, members:x.members.filter(m => m.userId !== u.id) } : x) }))
    setActive(null); toast('Вы вышли из группы')
  }
  const commCard = x => <div className="panel tcard" key={x.id}>
    <div className="commhead"><span className="gav"><I n="users" s={18} /></span><div className="grow"><b>{x.title}</b><span className="sub">{x.members.length} участников · без лимита</span></div></div>
    <p className="hint">{x.topic || 'Без описания.'}</p>
    <div className="chips">{x.tags.map(t => <span className="tag" key={t}>{t}</span>)}</div>
    <Btn kind="pri" size="sm" icon={member(x, u.id) ? 'chat' : 'plus'} onClick={() => {
      if (!member(x, u.id)) {
        if (x.banned.includes(u.id)) { toast('Вы заблокированы в этом сообществе', { tone:'bad' }); return }
        set(s => ({ ...s, chats:s.chats.map(y => y.id === x.id ? { ...y, members:[...y.members, { userId:u.id, roleId:y.roles[y.roles.length - 1].id, joinedAt:Date.now() }] } : y) }))
        toast('Вы вступили в «' + x.title + '»')
      }
      setActive(x.id); setTab('chat') }}>{member(x, u.id) ? 'Открыть' : 'Вступить'}</Btn>
  </div>

  return <div className="pin">
    <header className="eh">
      <div><span className="ek">сообщения</span><h1 className="et">Директ, группы и сообщества</h1></div>
      <div className="etools"><Search ph="Поиск чата" value={q} onInput={setQ} />
        <Btn kind="pri" size="sm" icon="plus" onClick={() => {
          if (!u.privacy.groups) { modal('Создание групп недоступно', close => <div className="form">
            <p className="hint">В настройках приватности запрещено участие в группах. Включите «Кто-либо может добавлять меня в группы», чтобы создавать группы и быть добавленным в них.</p>
            <Btn kind="pri" icon="profile" onClick={() => { close(); nav('/profile') }}>Открыть настройки</Btn></div>); return }
          modal('Новая группа', close => <GroupForm close={close} onDone={id => { setActive(id); setTab('chat') }} />, true)
        }}>Создать группу</Btn></div>
    </header>
    <div className="chatgrid">
      <Panel title={'Диалоги · ' + list.length} pad={false}>
        <div className="chatlist">
          {list.map(x => { const last = x.msgs[x.msgs.length - 1]
            return <button key={x.id} className={cx('chatrow', active === x.id && 'on')} onClick={() => { A.click(); setActive(x.id); setTab('chat') }}>
              {x.kind === 'dm' ? <Av user={U(x.members.find(m => m.userId !== u.id).userId)} size={38} /> : <span className="gav"><I n={x.kind === 'community' ? 'users' : 'chat'} s={18} /></span>}
              <span className="chatrowt"><b>{titleOf(x)}</b><span className="sub">{(last ? last.text.slice(0, 38) : 'Пусто') + (x.kind !== 'dm' ? ' · ' + x.members.length + (LIMIT[x.kind] === Infinity ? '' : '/' + LIMIT[x.kind]) : '')}</span></span>
              {x.pinned && <I n="pin" s={13} />}</button> })}
          {!list.length && <Empty text="Диалогов нет. Откройте профиль пользователя и нажмите «Написать»." />}
        </div>
      </Panel>
      {!c ? <Panel title="Выберите диалог"><Empty text="Слева — ваши диалоги. Ниже — рекомендации и поиск сообществ." /></Panel> :
      <Panel title={titleOf(c)} right={<div className="chips">
        {c.kind !== 'dm' && <Btn icon="edit" kind="gh" size="sm" onClick={() => setTab('settings')}>Настройки</Btn>}
        <Btn icon="logout" kind="gh" size="sm" onClick={leave}>Выйти</Btn></div>}>
        <Tabs items={[['chat','Чат'],['members','Участники · ' + c.members.length], ...(c.kind !== 'dm' ? [['settings','Настройки'],['perms','Разрешения']] : [])]} value={tab} onChange={setTab} />
        <div style={{ paddingTop:12 }}>
          {tab === 'chat' && <>
            {c.pinned && (() => { const pin = c.msgs.find(m => m.id === c.pinned); return pin ? <div className="pinbar"><I n="pin" s={16} /><p><b>{dn(pin.authorId)}: </b>{pin.text}</p>
              {can(c, u.id, 'pin') && <Btn icon="close" kind="gh" size="sm" title="Открепить" onClick={() => set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, pinned:null } : x) }))} />}</div> : null })()}
            <div className="msgs">
              {c.msgs.map(m => { const mineMsg = m.authorId === u.id
                return <div key={m.id} className={cx('msg', mineMsg && 'mine')}>
                  {!mineMsg && <ULink id={m.authorId} size={28} />}
                  <div className="bub">
                    {c.kind !== 'dm' && !mineMsg && <b className="bn">{dn(m.authorId)} · {role(c, m.authorId)?.name}</b>}
                    <p>{m.text}</p>
                    {m.attach?.type === 'track' && <TChip id={m.attach.id} compact />}
                    {m.attach?.type === 'post' && <div className="attpost">{m.attach.text}…{m.attach.trackId && <TChip id={m.attach.trackId} compact />}</div>}
                    {m.attach?.type === 'story' && <span className="tag">ответ на сторис</span>}
                    <span className="sub mono">{ago(m.at)}</span>
                    <div className="bubacts">
                      {c.kind !== 'dm' && can(c, u.id, 'pin') && <Btn icon="pin" kind="gh" size="sm" title={c.pinned === m.id ? 'Открепить' : 'Закрепить'} onClick={() => set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, pinned:x.pinned === m.id ? null : m.id } : x) }))} />}
                      {(mineMsg || can(c, u.id, 'deleteAny')) && <Btn icon="trash" kind="gh" size="sm" title="Удалить" onClick={() => set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, msgs:x.msgs.filter(y => y.id !== m.id), pinned:x.pinned === m.id ? null : x.pinned } : x) }))} />}
                    </div>
                  </div></div> })}
              {!c.msgs.length && <Empty text="Начните разговор — отправьте текст или свой луп." />}
            </div>
            <div className="cform"><Inp placeholder="Сообщение…" value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send() }} />
              <Btn icon="up" kind="pri" size="sm" onClick={send} /></div>
          </>}
          {tab === 'members' && <div>
            {c.members.map(m => { const rl = role(c, m.userId), owner = c.ownerId === m.userId
              return <div className="memrow" key={m.userId}><ULink id={m.userId} size={32} />
                <span className="tag" style={{ '--e1':`var(${rl?.hue || '--c1'})` }}>{rl?.name}</span>
                {owner && <span className="tag">создатель</span>}<div className="grow" />
                {!owner && c.ownerId === u.id && <Sel value={m.roleId} onChange={v => set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, members:x.members.map(y => y.userId === m.userId ? { ...y, roleId:v } : y) } : x) }))} opts={c.roles.map(r => [r.id, r.name])} />}
                {!owner && can(c, u.id, 'kick') && <Btn icon="close" kind="gh" size="sm" title="Исключить" onClick={() => { set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, members:x.members.filter(y => y.userId !== m.userId) } : x) })); toast('Участник исключён') }} />}
                {!owner && can(c, u.id, 'ban') && <Btn icon="ban" kind="gh" size="sm" title="Забанить" onClick={() => { set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, members:x.members.filter(y => y.userId !== m.userId), banned:[...new Set([...x.banned, m.userId])] } : x) })); toast('Участник заблокирован') }} />}
              </div> })}
            {c.banned.length > 0 && <div style={{ marginTop:12 }}><span className="ctl-l">Заблокированные</span>
              {c.banned.map(b => <div className="memrow" key={b}><ULink id={b} size={28} /><div className="grow" />
                {can(c, u.id, 'ban') && <Btn kind="gh" size="sm" onClick={() => set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, banned:x.banned.filter(y => y !== b) } : x) }))}>Снять бан</Btn>}</div>)}</div>}
          </div>}
          {tab === 'settings' && <div className="form">
            <Field label="Название"><Inp value={c.title} disabled={!can(c, u.id, 'settings')} onChange={e => set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, title:e.target.value } : x) }))} /></Field>
            <Field label="Описание"><Inp value={c.topic} disabled={!can(c, u.id, 'settings')} onChange={e => set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, topic:e.target.value } : x) }))} /></Field>
            <Field label="Тип чата"><Sel value={c.kind} disabled={!can(c, u.id, 'settings')} opts={[['small','Малая группа · до 15'],['large','Большая группа · до 100'],['community','Сообщество · без лимита']]}
              onChange={v => { if (c.members.length > LIMIT[v]) { toast('В чате ' + c.members.length + ' участников — лимит нового типа ' + LIMIT[v], { tone:'warn' }); return }
                set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, kind:v } : x) })); toast('Тип изменён') }} /></Field>
            <Field label="Теги (через запятую)"><Inp value={c.tags.join(', ')} disabled={!can(c, u.id, 'settings')} onChange={e => set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, tags:e.target.value.split(',').map(t => t.trim()).filter(Boolean) } : x) }))} /></Field>
            <p className="hint">Создатель обладает всеми правами: кик, бан, назначение модераторов, изменение настроек. Остальные права задаются ролями во вкладке «Разрешения».</p>
            {c.ownerId === u.id && <div className="chips"><Btn icon="plus" kind="gh" size="sm" onClick={() => modal('Новая роль', close => <RoleForm c={c} close={close} />)}>Новая роль</Btn></div>}
          </div>}
          {tab === 'perms' && <div>
            <div className="permgrid">
              <div className="hd" style={{ textAlign:'left' }}>Роль</div>{PERMS.map(([, l]) => <div className="hd" key={l}>{l}</div>)}
              {c.roles.map(r => <React.Fragment key={r.id}>
                <div className="rolecell"><span className="tag" style={{ '--e1':`var(${r.hue})` }}>{r.name}</span>
                  {c.ownerId === u.id && c.roles.length > 1 && <Btn icon="trash" kind="gh" size="sm" title="Удалить роль" onClick={() => {
                    const fb = c.roles.find(x => x.id !== r.id).id
                    set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, roles:x.roles.filter(y => y.id !== r.id), members:x.members.map(m => m.roleId === r.id ? { ...m, roleId:fb } : m) } : x) })) }} />}</div>
                {PERMS.map(([k]) => <div className="permcell" key={k}><Toggle label="" on={!!r.perms[k]} onChange={v => {
                  if (c.ownerId !== u.id) { toast('Только создатель меняет права ролей', { tone:'warn' }); return }
                  set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, roles:x.roles.map(y => y.id === r.id ? { ...y, perms:{ ...y.perms, [k]:v } } : y) } : x) })) }} /></div>)}
              </React.Fragment>)}
            </div>
            <p className="hint" style={{ marginTop:12 }}>Флаги применяются мгновенно: «Закреплять» включает кнопку закрепления у сообщений, «Удалять чужие» — удаление любых сообщений, «Настройки» — доступ к этой вкладке.</p>
          </div>}
        </div>
      </Panel>}
    </div>
    <Panel title="Рекомендации сообществ" right={<span className="sub">по интересам: {u.interests.join(', ') || 'не заданы'}</span>}>
      {recs.length ? <div className="tgrid">{recs.slice(0, 4).map(commCard)}</div> : <Empty text="Новых сообществ по вашим интересам нет." />}</Panel>
    <Panel title="Поиск сообществ" right={<Search ph="Название, тема или тег" value={cq} onInput={setCq} />}>
      {found.length ? <div className="tgrid">{found.map(commCard)}</div> : <Empty text="Ничего не найдено." />}</Panel>
  </div>
}
function RoleForm({ c, close }) {
  const [name, setName] = useState('')
  return <div className="form"><Field label="Название роли"><Inp value={name} placeholder="VIP" onChange={e => setName(e.target.value)} /></Field>
    <Btn kind="pri" icon="check" onClick={() => { if (!name.trim()) return
      set(s => ({ ...s, chats:s.chats.map(x => x.id === c.id ? { ...x, roles:[...x.roles, { id:uid('r'), name:name.trim(), hue:['--c3','--c5','--c6','--c7','--c8'][x.roles.length % 5], perms:{ write:true, deleteAny:false, kick:false, ban:false, pin:false, settings:false } }] } : x) }))
      close(); toast('Роль создана') }}>Создать</Btn></div>
}
function GroupForm({ close, onDone }) {
  const S = useDB(), u = me()
  const [kind, setKind] = useState('small'), [title, setTitle] = useState(''), [members, setMembers] = useState([]), [tags, setTags] = useState('')
  const others = S.users.filter(x => x.id !== u.id && !blocked(u.id, x.id))
  const toggle = x => {
    if (members.includes(x.id)) { setMembers(members.filter(m => m !== x.id)); return }
    if (!x.privacy.groups) { toast(x.name + ' запретил добавлять себя в группы', { tone:'warn' }); return }
    if (members.length + 1 >= LIMIT[kind]) { toast('Лимит ' + LIMIT[kind] + ' участников', { tone:'warn' }); return }
    setMembers([...members, x.id])
  }
  return <div className="form">
    <div className="two">
      <Field label="Название"><Inp value={title} placeholder="Сведение по ночам" onChange={e => setTitle(e.target.value)} /></Field>
      <Field label="Тип"><Sel value={kind} onChange={setKind} opts={[['small','Малая · до 15'],['large','Большая · до 100'],['community','Сообщество · без лимита']]} /></Field>
    </div>
    <Field label="Теги"><Inp value={tags} placeholder="сведение, лоу-фай" onChange={e => setTags(e.target.value)} /></Field>
    <div><span className="ctl-l">Участники · {members.length} / {LIMIT[kind] === Infinity ? '∞' : LIMIT[kind] - 1}</span>
      <div className="picklist">{others.map(x => <button key={x.id} className={cx('pick', members.includes(x.id) && 'on')} onClick={() => toggle(x)}>
        <Av user={x} size={30} /><span><b>{x.name}</b><span className="sub mono">@{x.username}</span></span>
        {!x.privacy.groups && <span className="tag">запретил группы</span>}{members.includes(x.id) && <I n="check" s={16} />}</button>)}</div></div>
    <Btn kind="pri" icon="users" onClick={() => {
      if (!title.trim()) { toast('Название обязательно', { tone:'warn' }); return }
      const c = { id:uid('ch'), kind, title:title.trim(), ownerId:u.id, topic:'', tags:tags.split(',').map(t => t.trim()).filter(Boolean), banned:[], pinned:null,
        roles:baseRoles(), createdAt:Date.now(), members:[{ userId:u.id, roleId:'r_admin', joinedAt:Date.now() }, ...members.map(m => ({ userId:m, roleId:'r_mem', joinedAt:Date.now() }))], msgs:[] }
      set(s => ({ ...s, chats:[...s.chats, c] })); onDone(c.id); close(); toast('Группа создана') }}>Создать</Btn>
  </div>
}