import React, { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useDB, me, caps, guest, set, NAV } from './lib/core'
import A from './lib/audio'
import { Btn, Av, Overlays, toast } from './lib/ui'
import { Console, PlayerBar, Stage } from './components/Shell'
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

const ENV = {
  auth: 'catalog', feed: 'feed', studio: 'studio', dj: 'dj', games: 'games', editor: 'games',
  charts: 'charts', live: 'live', chats: 'chats', profile: 'profile', u: 'profile'
}
const ADULT_ONLY = ['feed', 'live', 'chats']

function Brand({ onClick }) {
  return (
    <button className="brand" onClick={onClick}>
      <svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">
        <rect width="40" height="40" rx="11" fill="var(--ch2)" stroke="var(--ln)" />
        <path d="M5 20q4.5-13 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c1)" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M5 26q4.5-9 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c2)" strokeWidth="1.8" strokeLinecap="round" opacity=".85" />
      </svg>
      <span><b>SOUNDSCAPE</b><span>музыкальная сеть</span></span>
    </button>
  )
}

export default function App() {
  const S = useDB(), u = me(), c = caps(), loc = useLocation(), nav = useNavigate()
  const isGuest = guest()
  const home = c.adult ? '/feed' : '/studio'
  const seg = loc.pathname.replace(/^\//, '').split('/')[0]
  const env = ENV[seg] || 'catalog'

  useEffect(() => {
    document.documentElement.dataset.theme = S.ui.theme
    document.documentElement.dataset.glow = S.ui.glow ? 'on' : 'off'
  }, [S.ui.theme, S.ui.glow])

  useEffect(() => {
    const boot = () => { A.ensure(); A.applyUI() }
    window.addEventListener('pointerdown', boot, { once: true })
    window.addEventListener('keydown', boot, { once: true })
    return () => { window.removeEventListener('pointerdown', boot); window.removeEventListener('keydown', boot) }
  }, [])

  useEffect(() => {
    if (isGuest) { if (loc.pathname !== '/auth') nav('/auth', { replace: true }); return }
    if (loc.pathname === '/auth' || loc.pathname === '/' || loc.pathname === '') { nav(home, { replace: true }); return }
    if (ADULT_ONLY.includes(seg) && !c.adult) nav('/studio', { replace: true })
  }, [isGuest, loc.pathname, home, seg, c.adult, nav])

  useEffect(() => {
    const k = e => {
      const tag = (e.target.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if (e.key.toLowerCase() === 'm') {
        set(s => ({ ...s, ui: { ...s.ui, sound: !s.ui.sound } })); A.ensure(); A.applyUI(); return
      }
      if (e.key.toLowerCase() === 't') {
        set(s => ({ ...s, ui: { ...s.ui, theme: s.ui.theme === 'dark' ? 'light' : 'dark' } })); return
      }
      if (isGuest) return
      if (e.key >= '1' && e.key <= '8') {
        const n = NAV[+e.key - 1]; if (!n) return
        if (n.adult && !c.adult) { toast(n.l + ' открывается с 14 лет', { tone: 'warn' }); return }
        nav('/' + n.id)
      }
      if (e.code === 'Space' && seg !== 'games' && seg !== 'editor') {
        e.preventDefault()
        if (A.playing()) A.pause(); else A.resume()
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [seg, c.adult, isGuest, nav])

  const soundBtn = (
    <Btn icon={S.ui.sound ? 'sound' : 'mute'} kind={S.ui.sound ? 'on' : 'gh'}
      title={S.ui.sound ? 'Звук включён (M)' : 'Звук выключен (M)'}
      onClick={() => { set(s => ({ ...s, ui: { ...s.ui, sound: !s.ui.sound } })); A.ensure(); A.applyUI() }} />
  )
  const themeBtn = (
    <Btn icon={S.ui.theme === 'dark' ? 'sun' : 'moon'} kind="gh" title="Тема (T)"
      onClick={() => set(s => ({ ...s, ui: { ...s.ui, theme: s.ui.theme === 'dark' ? 'light' : 'dark' } }))} />
  )

  if (isGuest) {
    return (
      <div className="guestshell" data-env="catalog">
        <header className="top guest">
          <div className="l"><Brand onClick={() => nav('/auth')} /></div>
          <div className="r">{soundBtn}{themeBtn}</div>
        </header>
        <Auth />
        <Overlays />
      </div>
    )
  }

  const page = (
    <Routes>
      <Route path="/feed" element={<Feed />} />
      <Route path="/studio" element={<Studio />} />
      <Route path="/dj" element={<DJ />} />
      <Route path="/games" element={<Games />} />
      <Route path="/editor" element={<Editor />} />
      <Route path="/charts" element={<Charts />} />
      <Route path="/live" element={<Live />} />
      <Route path="/chats" element={<Chats />} />
      <Route path="/profile" element={<Profile />} />
      <Route path="/u/:username" element={<Profile />} />
      <Route path="*" element={<Navigate to={home} replace />} />
    </Routes>
  )

  return (
    <div className="app" data-env={env}>
      <header className="top">
        <div className="l"><Brand onClick={() => nav(home)} /></div>
        <div className="fanwrap"><Console routeId={seg} /></div>
        <div className="r">
          {soundBtn}{themeBtn}
          <button className="me" title="Профиль" onClick={() => nav('/profile')}>
            <Av user={u} size={32} /><span>{u.name.split(' ')[0]}</span>
          </button>
        </div>
      </header>
      <Stage routeKey={loc.pathname}>{page}</Stage>
      <PlayerBar />
      <Overlays />
    </div>
  )
}
