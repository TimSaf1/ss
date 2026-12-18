import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useDB, me, caps, guest, set, NAV, U, ago, cx } from './lib/core'
import { notifications, notifCount } from './lib/ext'
import A from './lib/audio'
import { I, Btn, Av, Overlays, toast } from './lib/ui'
import { Console, PlayerBar, Stage, BrandBlock } from './components/Shell'
import Auth from './pages/Auth'
import Feed from './pages/Social'
import Studio from './pages/Studio'
import DJ from './pages/DJ'
import Games from './pages/Games'
import Editor from './pages/Editor'
import Charts from './pages/Charts'
import Live from './pages/Live'
import Chats from './pages/Chats'
import Profile from './pages/Profile'
import Library from './pages/Library'

const ENV = { auth: 'catalog', feed: 'feed', studio: 'studio', dj: 'dj', games: 'games', editor: 'games', charts: 'charts', live: 'live', chats: 'chats', profile: 'profile', u: 'profile', library: 'library' }
const ADULT_ONLY = ['feed', 'live', 'chats']
const GUEST_OK = ['library']

function NotifBell() {
  const S = useDB(), u = me(), nav = useNavigate()
  const [open, setOpen] = useState(false), [tab, setTab] = useState('news')
  const ref = useRef(null)
  const n = useMemo(() => notifications(S, u), [S, u])
  const count = notifCount(n)
  useEffect(() => {
    if (!open) return
    const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    window.addEventListener('pointerdown', h); return () => window.removeEventListener('pointerdown', h)
  }, [open])
  const cur = ({ news: n.news, msg: n.msgs, react: n.react, friend: n.friends })[tab] || []
  return <div className="bellwrap" ref={ref}>
    <button className={cx('bellbtn', open && 'on')} title="Уведомления" aria-label={'Уведомления: ' + count} onClick={() => { A.click(); setOpen(!open) }}>
      <I n="bell" s={18} />{count > 0 && <span className="bellbadge mono">{count > 9 ? '9+' : count}</span>}
    </button>
    {open && <div className="bellpop panel">
      <div className="tabs" style={{ padding: '10px 12px 8px' }}>
        {[['news', 'Новости'], ['msg', 'Сообщения'], ['react', 'Реакции'], ['friend', 'Заявки']].map(([k, l]) => (
          <button key={k} className={cx('tab', tab === k && 'on')} onClick={() => { A.click(); setTab(k) }}>{l}</button>))}
      </div>
      <div className="belllist">
        {cur.map(x => <button key={x.id} className="bellrow" onClick={() => { setOpen(false); nav(x.to) }}>
          {x.userId && <Av user={x.userId} size={30} />}
          <span className="grow"><b>{x.userId ? (U(x.userId)?.name || '') : ''}</b><span className="sub">{x.text}</span></span>
          <span className="sub mono">{x.at ? ago(x.at) : ''}</span></button>)}
        {!cur.length && <p className="hint" style={{ padding: 14 }}>Пока пусто.</p>}
      </div>
    </div>}
  </div>
}

export default function App() {
  const S = useDB(), u = me(), c = caps(), loc = useLocation(), nav = useNavigate()
  const isGuest = guest()
  const home = c.adult ? '/feed' : '/studio'
  const seg = loc.pathname.replace(/^\//, '').split('/')[0]
  const env = ENV[seg] || 'catalog'

  useEffect(() => { document.documentElement.dataset.theme = S.ui.theme; document.documentElement.dataset.glow = S.ui.glow ? 'on' : 'off' }, [S.ui.theme, S.ui.glow])
  useEffect(() => {
    const boot = () => { A.ensure(); A.applyUI() }
    window.addEventListener('pointerdown', boot, { once: true }); window.addEventListener('keydown', boot, { once: true })
    return () => { window.removeEventListener('pointerdown', boot); window.removeEventListener('keydown', boot) }
  }, [])
  useEffect(() => {
    if (isGuest) {
      if (loc.pathname !== '/auth' && !GUEST_OK.includes(seg)) nav('/auth', { replace: true })
      return
    }
    if (loc.pathname === '/auth' || loc.pathname === '/' || loc.pathname === '') { nav(home, { replace: true }); return }
    if (ADULT_ONLY.includes(seg) && !c.adult) nav('/studio', { replace: true })
  }, [isGuest, loc.pathname, home, seg, c.adult, nav])
  useEffect(() => {
    const k = e => {
      const tag = (e.target.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if (e.key.toLowerCase() === 'm') { set(s => ({ ...s, ui: { ...s.ui, sound: !s.ui.sound } })); A.ensure(); A.applyUI(); return }
      if (e.key.toLowerCase() === 't') { set(s => ({ ...s, ui: { ...s.ui, theme: s.ui.theme === 'dark' ? 'light' : 'dark' } })); return }
      if (isGuest) return
      if (e.key >= '1' && e.key <= '8') {
        const n = NAV[+e.key - 1]
        if (!n) return
        if (n.adult && !c.adult) { toast(n.l + ' открывается с 14 лет', { tone: 'warn' }); return }
        nav('/' + n.id)
      }
      if (e.code === 'Space' && seg !== 'games' && seg !== 'editor') { e.preventDefault(); if (A.playing()) A.pause(); else A.resume() }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [seg, c.adult, isGuest, nav])

  const soundBtn = <Btn icon={S.ui.sound ? 'sound' : 'mute'} kind={S.ui.sound ? 'on' : 'gh'} title={S.ui.sound ? 'Звук включён (M)' : 'Звук выключен (M)'}
    onClick={() => { set(s => ({ ...s, ui: { ...s.ui, sound: !s.ui.sound } })); A.ensure(); A.applyUI() }} />
  const themeBtn = <Btn icon={S.ui.theme === 'dark' ? 'sun' : 'moon'} kind="gh" title="Тема (T)"
    onClick={() => set(s => ({ ...s, ui: { ...s.ui, theme: s.ui.theme === 'dark' ? 'light' : 'dark' } }))} />
  const libBtn = <Btn icon="disc" kind={seg === 'library' ? 'on' : 'gh'} title="Библиотека треков" onClick={() => nav('/library')} />

  if (isGuest && seg === 'library') {
    return <div className="app" data-env="library">
      <header className="top guest">
        <div className="l"><BrandBlock onClick={() => nav('/library')} /></div>
        <div className="r">{libBtn}{soundBtn}{themeBtn}<Btn kind="pri" size="sm" icon="bolt" onClick={() => nav('/auth')}>Войти</Btn></div>
      </header>
      <Stage routeKey={loc.pathname}><Library /></Stage>
      <PlayerBar />
      <Overlays />
    </div>
  }
  if (isGuest) {
    return <div className="guestshell" data-env="catalog">
      <header className="top guest">
        <div className="l"><BrandBlock onClick={() => nav('/auth')} /></div>
        <div className="r">{libBtn}{soundBtn}{themeBtn}</div>
      </header>
      <Auth />
      <Overlays />
    </div>
  }

  const page = <Routes>
    <Route path="/feed" element={<Feed />} />
    <Route path="/studio" element={<Studio />} />
    <Route path="/dj" element={<DJ />} />
    <Route path="/games" element={<Games />} />
    <Route path="/editor" element={<Editor />} />
    <Route path="/charts" element={<Charts />} />
    <Route path="/live" element={<Live />} />
    <Route path="/chats" element={<Chats />} />
    <Route path="/library" element={<Library />} />
    <Route path="/profile" element={<Profile />} />
    <Route path="/u/:username" element={<Profile />} />
    <Route path="*" element={<Navigate to={home} replace />} />
  </Routes>

  return <div className="app" data-env={env}>
    <header className="top">
      <div className="l"><BrandBlock onClick={() => nav(home)} /></div>
      <div className="fanwrap"><Console routeId={seg} /></div>
      <div className="r">{libBtn}{soundBtn}{themeBtn}<NotifBell />
        <button className="me" title="Профиль" onClick={() => nav('/profile')}><Av user={u} size={32} /><span>{u.name.split(' ')[0]}</span></button>
      </div>
    </header>
    <Stage routeKey={loc.pathname}>{page}</Stage>
    <PlayerBar />
    <Overlays />
  </div>
}