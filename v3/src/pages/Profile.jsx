import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  useDB, set, get, me, caps, U, UN, uid, ageOf, hashPass, sendMail, checkCode,
  seeProfile, blocked, foll, fr, canDM, ensureDM, fmt, cx
} from '../lib/core'
import A from '../lib/audio'
import { Btn, Panel, Tabs, Field, Inp, Sel, Empty, Av, ULink, TChip, Toggle, toast, modal } from '../lib/ui'
import { PostCard, ReportModal } from './Social'
import { openMailbox } from './Auth'

export default function Profile() {
  const { username } = useParams()
  const S = useDB()
  const u = me()
  const c = caps()
  const nav = useNavigate()
  const target = username ? UN(username) : u

  const [tab, setTab] = useState('posts')
  const [name, setName] = useState(target?.name || '')
  const [bio, setBio] = useState(target?.bio || '')
  const [birth, setBirth] = useState(target?.birth || '')
  const [pw, setPw] = useState({ o: '', n: '' })

  useEffect(() => {
    setName(target?.name || '')
    setBio(target?.bio || '')
    setBirth(target?.birth || '')
    setPw({ o: '', n: '' })
  }, [target?.id])

  if (!target) {
    return <div className="pin"><Empty text="Профиль не найден" action={<Btn kind="pri" onClick={() => nav('/feed')}>В ленту</Btn>} /></div>
  }

  const own = target.id === u.id

  if (!own && !seeProfile(u, target)) {
    return (
      <div className="pin">
        <header className="eh"><div><span className="ek">профиль</span><h1 className="et">{target.name}</h1></div></header>
        <Empty text={blocked(u.id, target.id)
          ? 'Вы заблокировали этого пользователя или он заблокировал вас.'
          : 'Профиль закрыт настройками приватности. Подпишитесь или добавьте в друзья.'} />
      </div>
    )
  }

  const posts = S.posts.filter(p => p.authorId === target.id)
  const tracks = S.tracks.filter(t => t.ownerId === target.id)
  const projects = S.projects.filter(p => p.ownerId === target.id)
  const frs = S.friends.filter(f => f.state === 'accepted' && (f.a === target.id || f.b === target.id))
  const myFrs = frs.map(f => U(f.a === target.id ? f.b : f.a)).filter(Boolean)
  const f = fr(u.id, target.id)
  const myBlock = S.blocks.some(b => b.from === u.id && b.to === target.id)

  const updMe = patch => set(s => ({ ...s, users: s.users.map(x => x.id === u.id ? { ...x, ...patch } : x) }))
  const applyBirth = b => {
    const a = ageOf(b)
    updMe({ birth: b, birthChanged: Date.now(), privacy: a < 14 ? { ...u.privacy, dm: 'none', stories: 'friends' } : u.privacy })
  }

  const saveProfile = () => {
    if (name.trim().length < 2) { toast('Никнейм от 2 символов', { tone: 'warn' }); return }
    updMe({ name: name.trim(), bio })
    toast('Профиль сохранён')
  }

  const changeBirth = () => {
    const a = ageOf(birth)
    if (a < 5 || a > 110) { toast('Возраст от 5 до 110 лет', { tone: 'warn' }); return }
    const cd = 30 * 864e5
    if (u.birthChanged && Date.now() - u.birthChanged < cd) {
      toast('Дату можно менять раз в 30 дней. Осталось ' + Math.ceil((cd - (Date.now() - u.birthChanged)) / 864e5) + ' дн.', { tone: 'warn' })
      return
    }
    if ((ageOf(u.birth) < 14) !== (a < 14) && !u.local) {
      sendMail(u.email, 'age', { birth })
      modal('Подтвердите изменение возраста', close => (
        <BirthConfirm birth={birth} apply={() => { applyBirth(birth); close(); toast('Возраст обновлён') }} />
      ))
      toast('Код отправлен на почту', { tone: 'warn' })
      return
    }
    applyBirth(birth)
    toast('Дата рождения обновлена')
  }

  const trackCard = t => (
    <div className="panel tcard" key={t.id}>
      <TChip id={t.id} />
      <div className="tmeta">
        <span className="tag">{t.genre}</span>
        <span className="mono sub">{fmt(Object.values(t.plays).reduce((a, b) => a + b, 0))} прослушиваний · {t.bpm} BPM</span>
        <Btn icon="heart" kind="gh" size="sm" on={t.likes.includes(u.id)} onClick={() => set(s => ({
          ...s, tracks: s.tracks.map(x => x.id === t.id
            ? { ...x, likes: x.likes.includes(u.id) ? x.likes.filter(v => v !== u.id) : [...x.likes, u.id] }
            : x)
        }))}>{t.likes.length}</Btn>
        {own && (
          <Toggle label={t.recent ? 'В недавних' : 'Только профиль'} on={t.recent} onChange={v => {
            set(s => ({ ...s, tracks: s.tracks.map(x => x.id === t.id ? { ...x, recent: v } : x) }))
            toast(v ? 'Трек добавлен в «Недавние биты»' : 'Трек только в профиле')
          }} />
        )}
        <Btn icon="down" kind="gh" size="sm" title="Скачать WAV" onClick={async () => {
          if (!t.snap) { toast('Для этого трека нет проекта для рендера', { tone: 'warn' }); return }
          try {
            const b = await A.trackBuf(t)
            A.download(A.wav(b), t.name.replace(/\s+/g, '-') + '.wav')
            toast('WAV выгружен')
          } catch (e) { toast('Экспорт: ' + e.message, { tone: 'bad' }) }
        }} />
      </div>
    </div>
  )

  return (
    <div className="pin">
      <header className="eh">
        <div><span className="ek">{own ? 'мой профиль' : 'профиль'}</span><h1 className="et">{target.name}</h1></div>
        <div className="etools">
          {own ? (
            <>
              <Btn icon="mail" kind="gh" size="sm" onClick={() => openMailbox(u.email)}>Почтовый ящик</Btn>
              <Btn icon="logout" kind="gh" size="sm" onClick={() => { A.stop(); set(s => ({ ...s, session: null })); nav('/auth') }}>Выйти</Btn>
            </>
          ) : (
            <>
              <Btn icon="bell" kind={foll(u.id, target.id) ? 'on' : 'gh'} size="sm" onClick={() => set(s => ({
                ...s, follows: foll(u.id, target.id)
                  ? s.follows.filter(x => !(x.from === u.id && x.to === target.id))
                  : [...s.follows, { from: u.id, to: target.id }]
              }))}>{foll(u.id, target.id) ? 'Подписан' : 'Подписаться'}</Btn>
              {!f && (
                <Btn icon="users" kind="pri" size="sm" onClick={() => {
                  set(s => ({ ...s, friends: [...s.friends, { id: uid('f'), a: u.id, b: target.id, state: 'pending', by: u.id }] }))
                  toast('Заявка отправлена')
                }}>В друзья</Btn>
              )}
              {f?.state === 'pending' && <span className="tag">{f.by === u.id ? 'заявка отправлена' : 'входящая заявка'}</span>}
              {f?.state === 'pending' && f.b === u.id && (
                <Btn icon="check" kind="pri" size="sm" onClick={() => set(s => ({
                  ...s, friends: s.friends.map(x => x.id === f.id ? { ...x, state: 'accepted' } : x)
                }))}>Принять</Btn>
              )}
              {f?.state === 'accepted' && (
                <Btn icon="close" kind="gh" size="sm" onClick={() => set(s => ({ ...s, friends: s.friends.filter(x => x.id !== f.id) }))}>Из друзей</Btn>
              )}
              <Btn icon="chat" kind="gh" size="sm" onClick={() => {
                if (!canDM(u, target)) { toast('Пользователь ограничил ЛС', { tone: 'warn' }); return }
                ensureDM(target.id); nav('/chats')
              }}>Написать</Btn>
              <Btn icon="flag" kind="gh" size="sm" title="Пожаловаться" onClick={() => modal('Жалоба', close => <ReportModal type="user" id={target.id} close={close} />)} />
              <Btn icon="ban" kind="gh" size="sm" onClick={() => {
                if (myBlock) set(s => ({ ...s, blocks: s.blocks.filter(b => !(b.from === u.id && b.to === target.id)) }))
                else set(s => ({
                  ...s,
                  blocks: [...s.blocks, { from: u.id, to: target.id }],
                  follows: s.follows.filter(x => !(x.from === u.id && x.to === target.id) && !(x.from === target.id && x.to === u.id)),
                  friends: s.friends.filter(x => !((x.a === u.id && x.b === target.id) || (x.a === target.id && x.b === u.id)))
                }))
                toast(myBlock ? 'Разблокирован' : 'Пользователь заблокирован', { tone: myBlock ? 'ok' : 'warn' })
              }}>{myBlock ? 'Разблокировать' : 'Блок'}</Btn>
            </>
          )}
        </div>
      </header>

      <Panel>
        <div className="pcard">
          <Av user={target} size={74} />
          <div className="grow">
            {own ? (
              <>
                <div className="two">
                  <Field label="Никнейм (любой язык)"><Inp value={name} maxLength={24} onChange={e => setName(e.target.value)} /></Field>
                  <Field label="Логин (неизменяем)"><Inp value={target.username} disabled title="Логин задаётся один раз при регистрации" /></Field>
                </div>
                <Field label="О себе"><Inp value={bio} maxLength={120} onChange={e => setBio(e.target.value)} /></Field>
                <div className="pcardb">
                  <Btn kind="pri" size="sm" icon="save" onClick={saveProfile}>Сохранить</Btn>
                  <span className="sub mono">@{u.username} · {u.email} · {c.age} лет</span>
                </div>
                <div className="hues">
                  {['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8'].map(hh => (
                    <button key={hh} className={cx('hue', u.hue === hh && 'on')} style={{ background: `var(${hh})` }}
                      title="Цвет аватара" onClick={() => { A.click(); updMe({ hue: hh }) }} />
                  ))}
                </div>
                <div className="settings" style={{ marginTop: 12 }}>
                  <Toggle label="Звук нажатия на кнопки" on={S.ui.clicks !== false}
                    onChange={v => set(s => ({ ...s, ui: { ...s.ui, clicks: v } }))} />
                </div>
              </>
            ) : (
              <>
                <b style={{ font: '800 19px var(--fd)' }}>{target.name}</b>
                <span className="sub mono">@{target.username} · {ageOf(target.birth)} лет · с {new Date(target.createdAt).toLocaleDateString('ru-RU')}</span>
                <p className="hint">{target.bio || 'Автор пока не заполнил описание.'}</p>
              </>
            )}
          </div>
          <div className="pstats">
            {[[tracks.length, 'треков'], [posts.length, 'записей'], [frs.length, 'друзей'], [S.follows.filter(x => x.to === target.id).length, 'подписчиков']]
              .map(([v, l]) => <div key={l}><b className="mono">{v}</b><span>{l}</span></div>)}
          </div>
        </div>
      </Panel>

      <Tabs
        items={own
          ? [['posts', 'Мои посты'], ['tracks', 'Мои биты/треки'], ['projects', 'Проекты'], ['friends', 'Друзья'], ['settings', 'Настройки']]
          : [['posts', 'Записи'], ['tracks', 'Биты и треки']]}
        value={tab} onChange={setTab}
      />

      {tab === 'posts' && (
        <div className="fmain">
          {posts.map(p => <PostCard key={p.id} p={p} />)}
          {!posts.length && <Empty text="Записей нет." action={own ? <Btn kind="pri" onClick={() => nav('/feed')}>В ленту</Btn> : null} />}
        </div>
      )}

      {tab === 'tracks' && (
        <div className="tgrid">
          {tracks.map(trackCard)}
          {!tracks.length && <Empty text="Опубликованных треков нет." action={own ? <Btn kind="pri" onClick={() => nav('/studio')}>В студию</Btn> : null} />}
        </div>
      )}

      {tab === 'projects' && (
        <div className="tgrid">
          {projects.map(p => (
            <div className="panel tcard" key={p.id}>
              <b>{p.name}</b>
              <span className="sub mono">{p.bpm} BPM · {p.bars} тактов · {p.notes.length} нот · {p.genre}</span>
              <div className="tmeta">
                <Btn kind="pri" size="sm" icon="edit" onClick={() => nav('/studio?p=' + p.id)}>Открыть</Btn>
                <Btn icon="trash" kind="gh" size="sm" onClick={() => {
                  const prev = get().projects
                  set(s => ({ ...s, projects: s.projects.filter(x => x.id !== p.id) }))
                  toast('Проект удалён', { tone: 'bad', undo: () => set(s => ({ ...s, projects: prev })) })
                }} />
              </div>
            </div>
          ))}
          {!projects.length && <Empty text="Проектов нет." />}
        </div>
      )}

      {tab === 'friends' && (
        <div className="two-col">
          <Panel title="Друзья">
            {myFrs.length ? myFrs.map(x => (
              <div className="req" key={x.id}>
                <ULink id={x.id} size={32} />
                <Btn icon="chat" kind="gh" size="sm" onClick={() => { ensureDM(x.id); nav('/chats') }} />
                {own && <Btn icon="close" kind="gh" size="sm" onClick={() => set(s => ({
                  ...s, friends: s.friends.filter(y => !((y.a === u.id && y.b === x.id) || (y.a === x.id && y.b === u.id)))
                }))} />}
              </div>
            )) : <p className="hint">Друзей нет.</p>}
          </Panel>
          <Panel title="Заявки">
            {S.friends.filter(x => x.state === 'pending' && (x.a === u.id || x.b === u.id)).map(x => (
              <div className="req" key={x.id}>
                <ULink id={x.a === u.id ? x.b : x.a} size={32} />
                <span className="sub">{x.by === u.id ? 'исходящая' : 'входящая'}</span>
                {x.b === u.id && <Btn icon="check" kind="pri" size="sm" onClick={() => set(s => ({
                  ...s, friends: s.friends.map(y => y.id === x.id ? { ...y, state: 'accepted' } : y)
                }))} />}
                <Btn icon="close" kind="gh" size="sm" onClick={() => set(s => ({ ...s, friends: s.friends.filter(y => y.id !== x.id) }))} />
              </div>
            ))}
            {!S.friends.some(x => x.state === 'pending' && (x.a === u.id || x.b === u.id)) && <p className="hint">Заявок нет.</p>}
          </Panel>
          <Panel title="Подписки">
            {S.follows.filter(x => x.from === u.id).map(x => (
              <div className="req" key={x.to}>
                <ULink id={x.to} size={30} />
                <Btn icon="close" kind="gh" size="sm" onClick={() => set(s => ({
                  ...s, follows: s.follows.filter(y => !(y.from === u.id && y.to === x.to))
                }))} />
              </div>
            ))}
            {!S.follows.some(x => x.from === u.id) && <p className="hint">Подписок нет.</p>}
          </Panel>
          <Panel title="Блокировки">
            {S.blocks.filter(b => b.from === u.id).map(b => (
              <div className="req" key={b.to}>
                <ULink id={b.to} size={30} />
                <Btn kind="gh" size="sm" onClick={() => set(s => ({
                  ...s, blocks: s.blocks.filter(x => !(x.from === u.id && x.to === b.to))
                }))}>Снять</Btn>
              </div>
            ))}
            {!S.blocks.some(b => b.from === u.id) && <p className="hint">Список пуст.</p>}
          </Panel>
        </div>
      )}

      {tab === 'settings' && (
        <div className="two-col">
          <Panel title="Приватность">
            <div className="form">
              <Field label="Кто видит профиль">
                <Sel value={u.privacy.profile} onChange={v => updMe({ privacy: { ...u.privacy, profile: v } })}
                  opts={[['all', 'Все'], ['followers', 'Подписчики и друзья'], ['friends', 'Только друзья']]} />
              </Field>
              <Field label="Кто может писать в ЛС">
                <Sel value={u.privacy.dm} onChange={v => updMe({ privacy: { ...u.privacy, dm: v } })}
                  opts={c.adult ? [['all', 'Все'], ['friends', 'Только друзья'], ['none', 'Никто']] : [['none', 'Никто']]} />
              </Field>
              <Field label="Кто видит мои сторис">
                <Sel value={u.privacy.stories} onChange={v => updMe({ privacy: { ...u.privacy, stories: v } })}
                  opts={[['all', 'Все'], ['followers', 'Подписчики и друзья'], ['friends', 'Только друзья']]} />
              </Field>
              <Toggle label="Кто-либо может добавлять меня в группы" on={u.privacy.groups} onChange={v => {
                updMe({ privacy: { ...u.privacy, groups: v } })
                toast(v ? 'Разрешено добавлять вас в группы' : 'Запрещено добавлять вас в группы')
              }} />
              <Field label="Интересы (через запятую)">
                <Inp value={u.interests.join(', ')} onChange={e => updMe({ interests: e.target.value.split(',').map(t => t.trim()).filter(Boolean) })} />
              </Field>
              {!c.adult && <p className="hint">До 14 лет личные сообщения и лента закрыты.</p>}
            </div>
          </Panel>
          <Panel title="Рабочая среда студии">
            <div className="form">
              <Field label="Глубина инструментов">
                <Sel value={u.workspace} onChange={v => { updMe({ workspace: v }); toast('Среда переключена') }}
                  opts={c.adult ? [['simple', 'Простая — базовый секвенсор'], ['full', 'Расширенная — автоматизация, FX, запись']] : [['simple', 'Простая']]} />
              </Field>
              <p className="hint">Расширенная среда включает клипы автоматизации, цепочки эффектов на каждый звук и запись с микрофона.</p>
            </div>
          </Panel>
          <Panel title="Почта и пароль">
            <div className="form">
              <Field label="Привязанная почта"><Inp value={u.email} readOnly /></Field>
              {u.local ? (
                <p className="hint">Локальный тестовый профиль входит без пароля. Создайте аккаунт по почте, чтобы включить пароль и подтверждение.</p>
              ) : (
                <>
                  <div className="two">
                    <Field label="Текущий пароль"><Inp type="password" value={pw.o} onChange={e => setPw({ ...pw, o: e.target.value })} /></Field>
                    <Field label="Новый пароль"><Inp type="password" value={pw.n} onChange={e => setPw({ ...pw, n: e.target.value })} /></Field>
                  </div>
                  <Btn kind="pri" size="sm" icon="lock" onClick={async () => {
                    if (u.pass !== await hashPass(pw.o, u.salt)) { toast('Текущий пароль неверен', { tone: 'bad' }); return }
                    if (pw.n.length < 6) { toast('Новый пароль от 6 символов', { tone: 'warn' }); return }
                    const salt = uid('s')
                    const pass = await hashPass(pw.n, salt)
                    updMe({ salt, pass })
                    setPw({ o: '', n: '' })
                    toast('Пароль изменён')
                  }}>Сменить пароль</Btn>
                </>
              )}
            </div>
          </Panel>
          <Panel title="Дата рождения">
            <div className="form">
              <Field label="Дата"><Inp type="date" value={birth} max={new Date().toISOString().slice(0, 10)} onChange={e => setBirth(e.target.value)} /></Field>
              <p className="hint">Текущий возраст: <b>{c.age}</b>. Менять дату можно раз в 30 дней. Переход через границу 14 лет требует кода из письма.</p>
              <Btn kind="pri" size="sm" icon="check" onClick={changeBirth}>Обновить дату</Btn>
              {u.birthChanged > 0 && <span className="sub mono">Последнее изменение: {new Date(u.birthChanged).toLocaleDateString('ru-RU')}</span>}
            </div>
          </Panel>
          <Panel title="Мои жалобы" className="wide">
            {S.reports.filter(r => r.by === u.id).map(r => (
              <div className="req" key={r.id}>
                <span className="tag">{r.targetType}</span>
                <span className="grow">{r.reason}</span>
                <span className="sub mono">{r.status} · {new Date(r.at).toLocaleDateString('ru-RU')}</span>
              </div>
            ))}
            {!S.reports.some(r => r.by === u.id) && <p className="hint">Жалоб нет.</p>}
          </Panel>
        </div>
      )}
    </div>
  )
}

function BirthConfirm({ birth, apply }) {
  const u = me()
  const [code, setCode] = useState('')
  return (
    <div className="form">
      <p className="hint">Код отправлен на {u.email}. Открыть письмо можно в почтовом ящике профиля.</p>
      <Field label="Код">
        <input className="inp code mono" maxLength={6} inputMode="numeric" value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
      </Field>
      <div className="chips">
        <Btn kind="pri" icon="check" onClick={() => {
          const err = checkCode(u.email, 'age', code)
          if (err) { toast(err, { tone: 'bad' }); return }
          apply()
        }}>Подтвердить</Btn>
        <Btn kind="gh" icon="mail" onClick={() => openMailbox(u.email)}>Открыть ящик</Btn>
      </div>
    </div>
  )
}