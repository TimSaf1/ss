import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as API from '../lib/api'
import { allMail, readMail } from '../lib/mail'
import { useDB, cx, ageFrom, monthKey } from '../lib/core'
import { Btn, Icon, Modal, Field, Tabs, Avatar } from '../lib/ui'
import { onTick } from '../lib/ticker'
import * as A from '../lib/audio'

export default function Auth({ toast }) {
  const nav = useNavigate()
  const mail = useDB(s => s.mail)
  const [mode, setMode] = useState('login')
  const [f, setF] = useState({ email: '', username: '', name: '', birth: '', password: '', pass2: '', code: '', local: '' })
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState(null)
  const [inbox, setInbox] = useState(false)
  const [err, setErr] = useState('')
  const cv = React.useRef(null)
  const pointer = React.useRef({ x: .5, active: false })
  const set = (k, v) => { setF(s => ({ ...s, [k]: v })); setErr('') }

  React.useEffect(() => {
    const el = cv.current
    const fit = () => { const d = Math.min(2, devicePixelRatio || 1); el.width = innerWidth * d; el.height = innerHeight * d; el.style.width = innerWidth + 'px'; el.style.height = innerHeight + 'px'; el.getContext('2d').setTransform(d, 0, 0, d, 0, 0) }
    fit(); addEventListener('resize', fit)
    const g = el.getContext('2d'); let ph = 0
    const dots = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), v: .02 + Math.random() * .05, r: 1 + Math.random() * 2.2, c: (Math.random() * 8) | 0 }))
    const stop = onTick((t, dt) => {
      ph += dt
      const W = innerWidth, H = innerHeight, css = getComputedStyle(el)
      g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'
      for (let s = 0; s < 6; s++) {
        g.beginPath(); g.strokeStyle = css.getPropertyValue(`--c${s % 8 + 1}`).trim()
        g.lineWidth = 1.4 + (s % 3) * .6; g.globalAlpha = .12 + s * .03
        const base = H * (.24 + s * .11)
        for (let x = 0; x <= W; x += 7) {
          const d = Math.abs(x / W - pointer.current.x)
          const boost = pointer.current.active ? Math.exp(-d * d * 22) * 74 : 0
          const y = base + Math.sin(x * .006 + ph * (.5 + s * .16) + s) * (22 + boost) + Math.sin(x * .017 - ph * .9) * 8
          x ? g.lineTo(x, y) : g.moveTo(x, y)
        }
        g.stroke()
      }
      dots.forEach(d => { d.x -= d.v * dt; if (d.x < -.02) { d.x = 1.02; d.y = Math.random() }
        g.globalAlpha = .45; g.fillStyle = css.getPropertyValue(`--c${d.c + 1}`).trim(); g.beginPath(); g.arc(d.x * W, d.y * H, d.r, 0, 6.283); g.fill() })
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1
    })
    return () => { stop(); removeEventListener('resize', fit) }
  }, [])

  const run = async fn => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(e.message); toast(e.message, { tone: 'danger' }) } finally { setBusy(false) }
  }
  const enter = u => { A.ensure(); A.applyUI(); toast(`Добро пожаловать, ${u.name}`); nav(ageFrom(u.birth) < 14 ? '/studio' : '/feed') }

  const submit = () => run(async () => {
    if (mode === 'login') {
      const r = await API.login(f.email, f.password)
      if (r.needVerify) { setPending({ kind: 'verify', email: r.email }); toast('Почта не подтверждена — код отправлен'); return }
      enter(r)
    } else if (mode === 'register') {
      if (f.password !== f.pass2) throw new Error('Пароли не совпадают')
      const r = await API.register(f)
      setPending({ kind: 'verify', email: r.email })
      toast('Код подтверждения отправлен на почту')
    } else if (mode === 'forgot') {
      await API.requestReset(f.email)
      setPending({ kind: 'reset', email: f.email.trim().toLowerCase() })
      toast('Код сброса отправлен')
    }
  })
  const confirm = () => run(async () => {
    if (pending.kind === 'verify') enter(await API.verifyEmail(pending.email, f.code))
    else enter(await API.resetPassword(pending.email, f.code, f.password))
  })
  const localEnter = () => run(async () => enter(await API.localLogin(f.local)))

  const age = f.birth ? ageFrom(f.birth) : null

  return <div className="auth" onPointerMove={e => { pointer.current = { x: e.clientX / innerWidth, active: true } }} onPointerLeave={() => { pointer.current.active = false }}>
    <canvas ref={cv} className="auth-cv" aria-hidden="true" />
    <div className="auth-wrap">
      <section className="auth-hero">
        <div className="brand big">
          <svg viewBox="0 0 40 40" width="42" height="42" aria-hidden="true">
            <rect width="40" height="40" rx="12" fill="var(--chassis2)" stroke="var(--line)" />
            <path d="M5 20q4.5-13 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c1)" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M5 26q4.5-9 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c2)" strokeWidth="1.8" strokeLinecap="round" opacity=".85" />
          </svg>
          <div><b>REZONANS</b><span>музыкальная сеть и студия</span></div>
        </div>
        <h1>Собери трек.<br /><em>Покажи его сети.</em></h1>
        <p>Секвенсор со свободным пиано-роллом, диджей-пульт с двумя деками и фоновой песней,
          ритм-игра под любой бит сообщества, платформер с уровнями под музыку, живые эфиры и месячные чарты.</p>
        <ul className="auth-facts">
          <li><Icon n="studio" s={17} />Неограниченные шаги, магнит и свободное рисование нот</li>
          <li><Icon n="dj" s={17} />Джог-диски со скретчем и регионом для каждой деки</li>
          <li><Icon n="games" s={17} />Ритм-реактор и редактор уровней под свой трек</li>
          <li><Icon n="lock" s={17} />До 14 лет сеть закрыта: только студия, игры и чарты</li>
        </ul>
      </section>

      <section className="auth-card panel">
        {!pending ? <>
          <Tabs items={[['login', 'Вход'], ['register', 'Регистрация'], ['forgot', 'Сброс']]} value={mode} onChange={setMode} />
          <div className="auth-form">
            {mode !== 'forgot' && <>
              <Field label="Электронная почта"><input className="inp" type="email" autoComplete="email" value={f.email} onChange={e => set('email', e.target.value)} placeholder="you@mail.ru" /></Field>
              <Field label="Пароль"><input className="inp" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={f.password} onChange={e => set('password', e.target.value)} placeholder="от 6 символов" /></Field>
            </>}
            {mode === 'forgot' && <Field label="Почта аккаунта"><input className="inp" type="email" value={f.email} onChange={e => set('email', e.target.value)} placeholder="you@mail.ru" /></Field>}
            {mode === 'register' && <>
              <Field label="Повторите пароль"><input className="inp" type="password" value={f.pass2} onChange={e => set('pass2', e.target.value)} /></Field>
              <div className="two">
                <Field label="Логин (a–z, 0–9)"><input className="inp" value={f.username} onChange={e => set('username', e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))} placeholder="sonya synth → sonyasynth" maxLength={20} /></Field>
                <Field label="Никнейм (любой язык)"><input className="inp" value={f.name} onChange={e => set('name', e.target.value)} placeholder="Соня Синтез" maxLength={24} /></Field>
              </div>
              <Field label="Дата рождения"><input className="inp" type="date" value={f.birth} max={new Date().toISOString().slice(0, 10)} onChange={e => set('birth', e.target.value)} /></Field>
              {age !== null && <div className={cx('agebox', age < 14 && 'kids')}>
                <Icon n={age < 14 ? 'lock' : 'check'} s={16} />
                <span>{age < 5 ? 'Регистрация доступна с 5 лет.' : age < 14 ? `Возраст ${age}. Включится детский доступ: студия, микшер, игры и чарты. Лента, эфир и чаты закрыты.` : `Возраст ${age}. Открыты все разделы сети.`}</span>
              </div>}
            </>}
            {err && <div className="formerr"><Icon n="bolt" s={15} />{err}</div>}
            <Btn kind="pri" icon="bolt" disabled={busy} onClick={submit}>
              {busy ? 'Проверяем…' : mode === 'login' ? 'Войти' : mode === 'register' ? 'Создать аккаунт' : 'Отправить код'}
            </Btn>
            <div className="auth-alt">
              <span className="or">локальный тестовый доступ</span>
              <div className="localrow">
                <input className="inp" value={f.local} onChange={e => set('local', e.target.value.toLowerCase().replace(/[^a-z0-9]/g, ''))} placeholder="логин без пароля" maxLength={20} />
                <Btn kind="gh" icon="play" disabled={busy} onClick={localEnter}>Войти</Btn>
              </div>
            </div>
          </div>
        </> : <>
          <h3 className="code-h">{pending.kind === 'verify' ? 'Подтвердите почту' : 'Новый пароль'}</h3>
          <p className="hint">Письмо отправлено на <b>{pending.email}</b>. Код действует 10 минут. Открыть письмо можно в локальном ящике.</p>
          <Field label="Код из письма"><input className="inp code mono" value={f.code} maxLength={6} inputMode="numeric" onChange={e => set('code', e.target.value.replace(/\D/g, ''))} placeholder="000000" /></Field>
          {pending.kind === 'reset' && <Field label="Новый пароль"><input className="inp" type="password" value={f.password} onChange={e => set('password', e.target.value)} /></Field>}
          {err && <div className="formerr"><Icon n="bolt" s={15} />{err}</div>}
          <div className="two-btn">
            <Btn kind="pri" icon="check" disabled={busy} onClick={confirm}>Подтвердить</Btn>
            <Btn kind="gh" icon="mail" onClick={() => { pending.kind === 'verify' ? API.register : null; setInbox(true) }}>Открыть ящик</Btn>
          </div>
          <Btn kind="gh" size="sm" onClick={() => { setPending(null); set('code', '') }}>Назад</Btn>
        </>}
        <button className="mailbox-btn" onClick={() => { A.click(); setInbox(true) }}>
          <Icon n="mail" s={16} />Локальный ящик{mail.filter(m => !m.read).length > 0 && <span className="badge">{mail.filter(m => !m.read).length}</span>}
        </button>
      </section>
    </div>

    <Modal open={inbox} onClose={() => setInbox(false)} title="Локальный почтовый ящик" wide>
      {mail.length === 0 ? <p className="hint">Писем пока нет. Зарегистрируйтесь или запросите сброс пароля — письмо появится здесь.</p> :
        <div className="maillist">{mail.map(m =>
          <article key={m.id} className={cx('letter', !m.read && 'unread')} onClick={() => readMail(m.id)}>
            <header><b>{m.subject}</b><span className="mono sub">{new Date(m.at).toLocaleString('ru-RU')}</span></header>
            <p className="sub">Кому: {m.to}</p>
            <p>{m.body}</p>
            <div className="codebig mono">{m.code}</div>
            <Btn size="sm" kind="gh" icon="copy" onClick={() => { navigator.clipboard?.writeText(m.code); set('code', m.code); setInbox(false); toast('Код подставлен') }}>Подставить код</Btn>
          </article>)}</div>}
    </Modal>
  </div>
}