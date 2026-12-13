import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDB, set as commit, get, U, UN, okUN, okEM, ageOf, hashPass, sendMail, checkCode, readMail, uid, cx } from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Tabs, Field, Inp, Empty, toast, modal } from '../lib/ui'

export function Mailbox({ email }) {
  const S = useDB()
  const list = email ? S.mail.filter(m => m.to === email) : S.mail
  if (!list.length) return <Empty text="Писем пока нет. Зарегистрируйтесь или запросите сброс пароля." />
  return (
    <div className="letters">
      {list.map(m => (
        <article key={m.id} className={cx('letter', !m.read && 'un')} onClick={() => readMail(m.id)}>
          <header><b>{m.subject}</b><span className="sub mono">{new Date(m.at).toLocaleString('ru-RU')}</span></header>
          <p className="sub">Кому: {m.to}</p>
          <p>{m.body}</p>
          <div className="codebig mono">{m.code}</div>
        </article>
      ))}
    </div>
  )
}
export const openMailbox = email => modal('Почтовый ящик', <Mailbox email={email} />, true)

export default function Auth() {
  const nav = useNavigate(), S = useDB()
  const [mode, setMode] = useState('login')
  const [f, setF] = useState({ email: '', username: '', name: '', birth: '', password: '', pass2: '', code: '', local: '' })
  const [pend, setPend] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const cv = useRef(null), ptr = useRef({ x: 0.5, on: false })
  const setField = (k, v) => { setF(s => ({ ...s, [k]: v })); setErr('') }

  useEffect(() => {
    const el = cv.current; if (!el) return
    const fit = () => {
      const d = Math.min(2, window.devicePixelRatio || 1)
      el.width = Math.round(window.innerWidth * d); el.height = Math.round(window.innerHeight * d)
      el.style.width = window.innerWidth + 'px'; el.style.height = window.innerHeight + 'px'
      el.getContext('2d').setTransform(d, 0, 0, d, 0, 0)
    }
    fit(); window.addEventListener('resize', fit)
    const g = el.getContext('2d')
    let ph = 0
    const dots = Array.from({ length: 38 }, () => ({
      x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, r: 1 + Math.random() * 2.2, c: (Math.random() * 8) | 0
    }))
    const stop = onTick((t, dt) => {
      ph += dt
      const W = window.innerWidth, H = window.innerHeight, cs = getComputedStyle(el)
      g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'
      for (let s = 0; s < 6; s++) {
        g.beginPath(); g.strokeStyle = cs.getPropertyValue('--c' + (s % 8 + 1)).trim()
        g.lineWidth = 1.4 + (s % 3) * 0.6; g.globalAlpha = 0.12 + s * 0.03
        const base = H * (0.24 + s * 0.11)
        for (let x = 0; x <= W; x += 8) {
          const d = Math.abs(x / W - ptr.current.x)
          const boost = ptr.current.on ? Math.exp(-d * d * 22) * 72 : 0
          const y = base + Math.sin(x * 0.006 + ph * (0.5 + s * 0.16) + s) * (22 + boost) + Math.sin(x * 0.017 - ph * 0.9) * 8
          if (x) g.lineTo(x, y); else g.moveTo(x, y)
        }
        g.stroke()
      }
      dots.forEach(d => {
        d.x -= d.v * dt
        if (d.x < -0.02) { d.x = 1.02; d.y = Math.random() }
        g.globalAlpha = 0.45; g.fillStyle = cs.getPropertyValue('--c' + (d.c + 1)).trim()
        g.beginPath(); g.arc(d.x * W, d.y * H, d.r, 0, 6.283); g.fill()
      })
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1
    })
    return () => { stop(); window.removeEventListener('resize', fit) }
  }, [])

  const enter = u => {
    if (!u) { setErr('Не удалось открыть профиль. Попробуйте ещё раз.'); return }
    commit(s => ({ ...s, session: u.id }))
    A.ensure(); A.applyUI()
    toast('Добро пожаловать, ' + u.name)
    nav(ageOf(u.birth) < 14 ? '/studio' : '/feed', { replace: true })
  }
  const run = async fn => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  const submit = () => run(async () => {
    if (mode === 'login') {
      const em = f.email.trim().toLowerCase()
      const u = get().users.find(x => x.email === em)
      if (!u || u.local) throw new Error('Почта не найдена. Используйте локальный вход по логину.')
      if (u.pass !== await hashPass(f.password, u.salt)) throw new Error('Неверный пароль')
      sendMail(em, 'login'); setPend({ kind: 'login', email: em }); toast('Код входа отправлен на почту')
      return
    }
    if (mode === 'register') {
      const em = f.email.trim().toLowerCase(), un = f.username.trim().toLowerCase()
      if (!okEM(em)) throw new Error('Некорректный e-mail')
      if (!okUN(un)) throw new Error('Логин: только a–z и 0–9, от 3 до 20 символов')
      if (f.name.trim().length < 2) throw new Error('Никнейм от 2 символов, любой язык')
      if (!f.birth) throw new Error('Укажите дату рождения')
      const a = ageOf(f.birth)
      if (a < 5 || a > 110) throw new Error('Возраст должен быть от 5 до 110 лет')
      if (f.password.length < 6) throw new Error('Пароль от 6 символов')
      if (f.password !== f.pass2) throw new Error('Пароли не совпадают')
      if (get().users.some(x => x.email === em)) throw new Error('Эта почта уже занята')
      if (UN(un)) throw new Error('Логин уже занят')
      const salt = uid('s'), pass = await hashPass(f.password, salt)
      const u = {
        id: uid('u'), username: un, name: f.name.trim(), email: em, salt, pass,
        verified: false, local: false, birth: f.birth, birthChanged: 0, createdAt: Date.now(),
        hue: ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8'][Math.floor(Math.random() * 8)],
        workspace: 'simple', bio: '', interests: [],
        privacy: { profile: 'all', dm: a >= 14 ? 'all' : 'none', stories: 'followers', groups: true }
      }
      commit(s => ({ ...s, users: [...s.users, u] }))
      sendMail(em, 'verify'); setPend({ kind: 'verify', email: em }); toast('Код подтверждения отправлен')
      return
    }
    const em = f.email.trim().toLowerCase()
    if (!get().users.some(x => x.email === em && !x.local)) throw new Error('Аккаунт с такой почтой не найден')
    sendMail(em, 'reset'); setPend({ kind: 'reset', email: em }); toast('Код сброса отправлен')
  })

  const confirm = () => run(async () => {
    const problem = checkCode(pend.email, pend.kind, f.code)
    if (problem) throw new Error(problem)
    const u = get().users.find(x => x.email === pend.email)
    if (!u) throw new Error('Пользователь не найден')
    if (pend.kind === 'reset') {
      if (f.password.length < 6) throw new Error('Пароль от 6 символов')
      const salt = uid('s'), pass = await hashPass(f.password, salt)
      commit(s => ({ ...s, users: s.users.map(x => x.id === u.id ? { ...x, salt, pass, verified: true } : x) }))
    } else {
      commit(s => ({ ...s, users: s.users.map(x => x.id === u.id ? { ...x, verified: true } : x) }))
    }
    enter(U(u.id))
  })

  const localEnter = () => run(async () => {
    const un = f.local.trim().toLowerCase()
    if (!okUN(un)) throw new Error('Логин: только a–z и 0–9, от 3 до 20 символов')
    let u = UN(un)
    if (!u) {
      u = {
        id: uid('u'), username: un, name: un, email: un + '@local', salt: null, pass: null,
        verified: true, local: true,
        birth: new Date(new Date().getFullYear() - 20, 4, 12).toISOString().slice(0, 10),
        birthChanged: 0, createdAt: Date.now(), hue: '--c2', workspace: 'full',
        bio: 'Локальный тестовый профиль', interests: ['битмейкинг', 'сведение'],
        privacy: { profile: 'all', dm: 'all', stories: 'all', groups: true }
      }
      commit(s => ({ ...s, users: [...s.users, u] }))
    }
    enter(U(u.id))
  })

  const age = f.birth ? ageOf(f.birth) : null
  const unread = S.mail.filter(m => !m.read).length

  return (
    <div className="authpage"
      onPointerMove={e => { ptr.current = { x: e.clientX / window.innerWidth, on: true } }}
      onPointerLeave={() => { ptr.current.on = false }}>
      <canvas ref={cv} className="authcv" aria-hidden="true" />
      <div className="authw">
        <section className="authh">
          <div className="brand big">
            <svg viewBox="0 0 40 40" width="42" height="42" aria-hidden="true">
              <rect width="40" height="40" rx="12" fill="var(--ch2)" stroke="var(--ln)" />
              <path d="M5 20q4.5-13 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c1)" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M5 26q4.5-9 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c2)" strokeWidth="1.8" strokeLinecap="round" opacity=".85" />
            </svg>
            <div><b>SOUNDSCAPE</b><span>музыкальная сеть и студия</span></div>
          </div>
          <h1>Собери трек.<br /><em>Покажи его сети.</em></h1>
          <p>
            Пиано-ролл со свободным рисованием и магнитом, цепочки эффектов на каждый звук и дорожку,
            автоматизация по вершинам, офлайн-рендер перед публикацией, диджей-пульт со скретчем,
            ритм-реактор и конструктор уровней с плейтестом.
          </p>
          <ul className="facts">
            <li><I n="studio" s={17} />Неограниченные шаги, магнит и свободное рисование нот</li>
            <li><I n="dj" s={17} />Джог-диски со скретчем и регионом для каждой деки</li>
            <li><I n="games" s={17} />Ритм-реактор и редактор уровней с плейтестом</li>
            <li><I n="lock" s={17} />До 14 лет сеть закрыта: только студия, игры и чарты</li>
          </ul>
        </section>

        <section className="panel authc">
          {!pend ? (
            <>
              <Tabs items={[['login', 'Вход'], ['register', 'Регистрация'], ['forgot', 'Сброс']]} value={mode} onChange={setMode} />
              <div className="form" style={{ paddingTop: 12 }}>
                {mode !== 'forgot' ? (
                  <>
                    <Field label="Электронная почта">
                      <Inp type="email" value={f.email} placeholder="you@mail.ru" autoComplete="email" onChange={e => setField('email', e.target.value)} />
                    </Field>
                    <Field label="Пароль">
                      <Inp type="password" value={f.password} placeholder="от 6 символов" onChange={e => setField('password', e.target.value)} />
                    </Field>
                  </>
                ) : (
                  <Field label="Почта аккаунта">
                    <Inp type="email" value={f.email} placeholder="you@mail.ru" onChange={e => setField('email', e.target.value)} />
                  </Field>
                )}
                {mode === 'register' && (
                  <>
                    <Field label="Повторите пароль"><Inp type="password" value={f.pass2} onChange={e => setField('pass2', e.target.value)} /></Field>
                    <div className="two">
                      <Field label="Логин (a–z, 0–9)">
                        <Inp value={f.username} maxLength={20} placeholder="sonyasynth"
                          onChange={e => setField('username', e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))} />
                      </Field>
                      <Field label="Никнейм (любой язык)">
                        <Inp value={f.name} maxLength={24} placeholder="Соня Синтез" onChange={e => setField('name', e.target.value)} />
                      </Field>
                    </div>
                    <Field label="Дата рождения">
                      <Inp type="date" value={f.birth} max={new Date().toISOString().slice(0, 10)} onChange={e => setField('birth', e.target.value)} />
                    </Field>
                    {age !== null && (
                      <div className={cx('agebox', age < 14 && 'kids')}>
                        <I n={age < 14 ? 'lock' : 'check'} s={16} />
                        <span>
                          {age < 5 ? 'Регистрация доступна с 5 лет.'
                            : age < 14 ? `Возраст ${age}. Детский доступ: студия, микшер, игры и чарты. Лента, эфир и чаты закрыты.`
                              : `Возраст ${age}. Открыты все разделы сети.`}
                        </span>
                      </div>
                    )}
                  </>
                )}
                {err && <div className="err"><I n="bolt" s={15} />{err}</div>}
                <Btn kind="pri" icon="bolt" disabled={busy} onClick={submit}>
                  {busy ? 'Проверяем…' : mode === 'login' ? 'Войти' : mode === 'register' ? 'Создать аккаунт' : 'Отправить код'}
                </Btn>
                <div className="altbox">
                  <span className="ctl-l">локальный тестовый доступ</span>
                  <div className="altrow">
                    <Inp value={f.local} maxLength={20} placeholder="логин без пароля"
                      onChange={e => setField('local', e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))} />
                    <Btn kind="gh" icon="play" disabled={busy} onClick={localEnter}>Войти</Btn>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <h3 style={{ fontSize: 18 }}>{pend.kind === 'reset' ? 'Новый пароль' : 'Подтвердите почту'}</h3>
              <p className="hint">Письмо отправлено на <b>{pend.email}</b>. Код действует 10 минут.</p>
              <Field label="Код из письма">
                <input className="inp code mono" value={f.code} maxLength={6} inputMode="numeric" placeholder="000000"
                  onChange={e => setField('code', e.target.value.replace(/\D/g, ''))} />
              </Field>
              {pend.kind === 'reset' && (
                <Field label="Новый пароль"><Inp type="password" value={f.password} onChange={e => setField('password', e.target.value)} /></Field>
              )}
              {err && <div className="err"><I n="bolt" s={15} />{err}</div>}
              <div className="chips">
                <Btn kind="pri" icon="check" disabled={busy} onClick={confirm}>Подтвердить</Btn>
                <Btn kind="gh" icon="mail" onClick={() => openMailbox(pend.email)}>Открыть ящик</Btn>
                <Btn kind="gh" size="sm" onClick={() => { setPend(null); setField('code', '') }}>Назад</Btn>
              </div>
            </>
          )}
          <button className="mailbtn" onClick={() => { A.click(); openMailbox() }}>
            <I n="mail" s={16} />Локальный ящик{unread > 0 && <span className="badge">{unread}</span>}
          </button>
        </section>
      </div>
    </div>
  )
}
