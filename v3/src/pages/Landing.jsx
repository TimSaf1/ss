import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { patch, store } from '../lib/store'
import { MODES, NAV } from '../lib/seed'
import { Btn, Icon, Modal, cx, Avatar } from '../lib/ui'
import { onTick } from '../lib/ticker'
import * as A from '../lib/audio'

const PADS = [
  { k: 'kick', n: 'Бочка', c: '--c1' }, { k: 'snare', n: 'Малый', c: '--c4' },
  { k: 'hat', n: 'Хэт', c: '--c2' }, { k: 'clap', n: 'Хлопок', c: '--c3' },
  { k: 'tom', n: 'Том', c: '--c5' }, { k: 'rim', n: 'Рим', c: '--c6' },
  { k: 'bass', n: 'Бас', c: '--c7', hz: 110 }, { k: 'lead', n: 'Лид', c: '--c8', hz: 440 }
]

export default function Landing({ toast }) {
  const nav = useNavigate()
  const cv = useRef(null), heroRef = useRef(null)
  const pointer = useRef({ x: 0.5, y: 0.5, active: false })
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [age, setAge] = useState(18)
  const [color, setColor] = useState('--c1')
  const [hit, setHit] = useState(-1)
  const saved = store.get().user

  useEffect(() => {
    const el = cv.current; if (!el) return
    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1)
      el.width = innerWidth * dpr; el.height = innerHeight * dpr
      el.style.width = innerWidth + 'px'; el.style.height = innerHeight + 'px'
      el.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    fit(); addEventListener('resize', fit)
    const g = el.getContext('2d')
    const dots = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), v: 0.02 + Math.random() * 0.05, r: 1 + Math.random() * 2.4, c: (Math.random() * 8) | 0 }))
    let ph = 0
    const stop = onTick((t, dt) => {
      ph += dt
      const W = innerWidth, H = innerHeight
      const css = getComputedStyle(el)
      g.clearRect(0, 0, W, H)
      g.globalCompositeOperation = 'lighter'
      for (let s = 0; s < 6; s++) {
        const col = css.getPropertyValue(`--c${(s % 8) + 1}`).trim()
        g.beginPath(); g.strokeStyle = col; g.lineWidth = 1.5 + (s % 3) * 0.6
        g.globalAlpha = 0.13 + s * 0.035
        const base = H * (0.28 + s * 0.1)
        for (let x = 0; x <= W; x += 7) {
          const d = Math.abs(x / W - pointer.current.x)
          const boost = pointer.current.active ? Math.exp(-d * d * 22) * 78 : 0
          const y = base + Math.sin(x * 0.006 + ph * (0.5 + s * 0.16) + s) * (24 + boost)
            + Math.sin(x * 0.017 - ph * 0.9) * 9
          x ? g.lineTo(x, y) : g.moveTo(x, y)
        }
        g.stroke()
      }
      dots.forEach(d => {
        d.x -= d.v * dt; if (d.x < -0.02) { d.x = 1.02; d.y = Math.random() }
        g.globalAlpha = 0.5
        g.fillStyle = css.getPropertyValue(`--c${d.c + 1}`).trim()
        g.beginPath(); g.arc(d.x * W, d.y * H, d.r, 0, 6.283); g.fill()
      })
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1
    })
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) e.target.classList.add('in') }), { threshold: 0.15 })
    document.querySelectorAll('.reveal').forEach(n => io.observe(n))
    return () => { stop(); removeEventListener('resize', fit); io.disconnect() }
  }, [])

  const playPad = (p, i) => {
    const c = A.ensure(); if (!c) return
    A.voice(c, A.getAnalyser() ? c.destination : c.destination, p.k, c.currentTime, { hz: p.hz })
    setHit(i); setTimeout(() => setHit(-1), 160)
  }

  const enter = (u) => {
    patch('user', u)
    const m = u.age < 14 ? 'kids' : 'standard'
    patch('mode', m)
    const r = u.age < 14 ? 'studio' : 'feed'
    patch('route', r); nav('/' + r)
    A.ensure(); A.applyAll()
    toast(`Добро пожаловать, ${u.name}. Режим ${m.toUpperCase()}.`)
  }

  const submit = () => {
    const n = name.trim()
    if (n.length < 2) { toast('Имя — минимум 2 символа', { tone: 'warn' }); return }
    if (age < 5 || age > 99) { toast('Возраст от 5 до 99', { tone: 'warn' }); return }
    enter({ name: n, age, color, joined: Date.now() })
  }

  return (
    <div className="landing" onPointerMove={e => { pointer.current = { x: e.clientX / innerWidth, y: e.clientY / innerHeight, active: true } }}
      onPointerLeave={() => { pointer.current.active = false }}>
      <canvas ref={cv} className="land-cv" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      <nav className="land-nav">
        <div className="brand">
          <svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">
            <rect width="40" height="40" rx="11" fill="var(--chassis2)" stroke="var(--line)" />
            <path d="M5 20q4.5-13 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c1)" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="14" cy="14" r="2" fill="var(--c3)" />
          </svg>
          <b className="brand-n">РЕЗОНАНС</b>
        </div>
        <div className="grow" />
        <Btn kind="gh" size="sm" onClick={() => { patch('theme', store.get().theme === 'dark' ? 'light' : 'dark') }}
          icon={store.get().theme === 'dark' ? 'sun' : 'moon'} title="Тема" />
        <Btn kind="gh" size="sm" onClick={() => setOpen(true)}>Войти</Btn>
        <Btn kind="pri" size="sm" onClick={() => setOpen(true)}>Создать аккаунт</Btn>
      </nav>

      <header className="hero" ref={heroRef}>
        <span className="hero-k">музыкальная сеть · 5–45 лет · три уровня</span>
        <h1 className="hero-t">Слышно<br /><em>с первого касания</em></h1>
        <p className="hero-p">
          Собери трек в браузере, сведи его в диджей-пульте, выложи в ленту и попади в чарт.
          Kids, Standard и Pro переключаются прямо внутри сети — одна вселенная, три глубины.
        </p>
        <div className="hero-cta">
          <Btn kind="pri" icon="bolt" onClick={() => setOpen(true)}>Начать за 20 секунд</Btn>
          <Btn kind="gh" icon="play" onClick={() => enter({ name: 'Гость Демо', age: 21, color: '--c2', joined: Date.now() })}>Смотреть демо</Btn>
        </div>
        <div className="hero-hint"><Icon n="wave" s={16} /> Веди курсором — волна отзывается</div>

        <div className="landmachine">
          <div className="lm-h"><i className="dot" />ПОПРОБУЙ ПРЯМО ЗДЕСЬ<span className="grow" />8 пэдов · живой звук</div>
          <div className="lm-pads">
            {PADS.map((p, i) => (
              <button key={p.k} className={cx('lpad', hit === i && 'hit')} style={{ '--kc': `var(${p.c})` }}
                onPointerDown={() => playPad(p, i)}>
                <i className="lpad-led" /><span>{p.n}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className="land-sec reveal">
        <h2>Три версии одной сети</h2>
        <p className="sec-p">Возраст выбирается при регистрации. До 14 лет общение закрыто — только творчество и игры.</p>
        <div className="modecards">
          {MODES.map((m, i) => (
            <article key={m.id} className="modecard" style={{ '--kc': `var(--c${[3, 2, 1][i]})` }}>
              <span className="mc-age">{m.age}</span>
              <h3>{m.name}</h3>
              <p>{m.desc}</p>
              <ul>{[['Игры и луппер', 'Крупные пэды', 'Без чатов'], ['Лента и сторис', 'Эфир и чарты', 'Секвенсор 16 шагов'], ['32 шага и микшер', 'Пиано-ролл', 'Экспорт в WAV']][i].map(x => <li key={x}><Icon n="check" s={14} />{x}</li>)}</ul>
            </article>
          ))}
        </div>
      </section>

      <section className="land-sec reveal">
        <h2>Каждая вкладка — свой прибор</h2>
        <p className="sec-p">Меню сверху — полукруглый пульт из кривых трапеций. Внутри категории интерфейс превращается в тот инструмент, о котором она.</p>
        <div className="featgrid">
          {NAV.map((n, i) => (
            <article key={n.id} className="feat" style={{ '--kc': `var(--c${(i % 8) + 1})` }}>
              <Icon n={n.id} s={24} />
              <h4>{n.label}</h4>
              <p>{n.hint}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="land-sec reveal end">
        <h2>Волна провожает тебя между вкладками</h2>
        <p className="sec-p">Переход — не мигание страницы, а пролет звуковой волны с частицами. Экран уезжает влево, новый выезжает справа. Быстрые клики не ломают анимацию.</p>
        <Btn kind="pri" icon="bolt" onClick={() => setOpen(true)}>Создать аккаунт</Btn>
      </section>

      <footer className="land-f">РЕЗОНАНС · сделано на Web Audio API · без единого внешнего сэмпла</footer>

      <Modal open={open} onClose={() => setOpen(false)} title="Вход в сеть">
        {saved && (
          <button className="resume" onClick={() => { setOpen(false); nav('/' + store.get().route) }}>
            <Avatar name={saved.name} color={saved.color} size={38} />
            <div><b>Продолжить как {saved.name}</b><span>Режим {store.get().mode.toUpperCase()} · вкладка сохранена</span></div>
            <Icon n="play" s={18} />
          </button>
        )}
        <div className="form">
          <label className="field"><span>Как тебя зовут</span>
            <input className="inp" value={name} maxLength={24} placeholder="Например: Соня Синтез" onChange={e => setName(e.target.value)} /></label>
          <label className="field"><span>Возраст — определяет доступ</span>
            <input className="inp" type="number" min="5" max="99" value={age} onChange={e => setAge(parseInt(e.target.value || '0', 10))} /></label>
          <div className="field"><span>Цвет профиля</span>
            <div className="hues">{['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8'].map(c => (
              <button key={c} className={cx('hue', color === c && 'on')} style={{ background: `var(${c})` }} onClick={() => { A.uiClick(); setColor(c) }} aria-label={c} />
            ))}</div>
          </div>
          <div className={cx('ageinfo', age < 14 && 'kids')}>
            <Icon n={age < 14 ? 'lock' : 'check'} s={16} />
            {age < 14 ? 'До 14 лет включается Kids: без ленты, эфира и чатов. Игры, пэды и луппер доступны.' : 'Открыты Standard и Pro: сообщество, эфир, полная студия.'}
          </div>
          <Btn kind="pri" icon="bolt" onClick={submit}>Войти в сеть</Btn>
        </div>
      </Modal>
    </div>
  )
}