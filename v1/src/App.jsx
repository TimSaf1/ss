import React, { useEffect, useState, useCallback, Suspense, lazy } from 'react'
import { useNavigate, useLocation, Routes, Route, Navigate } from 'react-router-dom'
import { useDB, me, caps, cx, get } from './lib/core'
import * as API from './lib/api'
import * as A from './lib/audio'
import { Console, PlayerBar, Stage, NAV } from './components/Chrome'
import { Icon, Btn, Avatar, useToasts, Modal } from './lib/ui'
import Auth from './pages/Auth'
import { Feed, Chats, Profile, UserPage } from './pages/Social'
import Studio from './pages/Studio'
import DJ from './pages/DJ'
import Games from './pages/Games'
import { Charts, Live } from './pages/Discover'

const PAGES = { feed: Feed, studio: Studio, dj: DJ, games: Games, charts: Charts, live: Live, chats: Chats, profile: Profile }

export default function App() {
  const u = useDB(s => s.users.find(x => x.id === s.session) || null)
  const ui = useDB(s => s.ui)
  const route = useDB(s => s.route || 'studio')
  const nav = useNavigate(), loc = useLocation()
  const [toasts, toast] = useToasts()
  const c = caps(u)
  const [mailOpen, setMailOpen] = useState(false)

  useEffect(() => {
    document.documentElement.dataset.theme = ui.theme
    document.documentElement.dataset.glow = ui.glow ? 'on' : 'off'
  }, [ui.theme, ui.glow])

  useEffect(() => {
    const boot = () => { A.ensure(); A.applyUI() }
    window.addEventListener('pointerdown', boot, { once: true })
    window.addEventListener('keydown', boot, { once: true })
    return () => { window.removeEventListener('pointerdown', boot); window.removeEventListener('keydown', boot) }
  }, [])

  useEffect(() => { if (u) API.refreshCharts() }, [u?.id])

  const current = loc.pathname.replace(/^\//, '').split('/')[0] || (c.adult ? 'feed' : 'studio')
  const isUser = loc.pathname.startsWith('/u/')

  const go = useCallback(id => {
    const n = NAV.find(x => x.id === id)
    if (n?.adult && !c.adult) { toast(`${n.label} открывается с 14 лет`, { tone: 'warn' }); return }
    nav('/' + id)
  }, [c.adult, nav, toast])

  const denied = useCallback(n => toast(`${n.label}: общение и лента доступны с 14 лет`, { tone: 'warn' }), [toast])

  useEffect(() => {
    if (!u) return
    const n = NAV.find(x => x.id === current)
    if (n?.adult && !c.adult) { nav('/studio', { replace: true }); toast('Раздел закрыт до 14 лет — открыта студия', { tone: 'warn' }) }
  }, [current, c.adult, u])

  useEffect(() => {
    const k = e => {
      if (!u) return
      const tag = (e.target.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return
      if (e.key >= '1' && e.key <= '8') { const n = NAV[+e.key - 1]; if (n) go(n.id) }
      if (e.code === 'Space' && !['games'].includes(current)) { e.preventDefault(); A.T.playing ? A.pause() : A.resume() }
      if (e.key.toLowerCase() === 'm') { API.setUI({ sound: !get().ui.sound }); setTimeout(A.applyUI, 0) }
      if (e.key.toLowerCase() === 't') API.setUI({ theme: get().ui.theme === 'dark' ? 'light' : 'dark' })
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [u, go, current])

  const render = useCallback(id => {
    const C = PAGES[id] || Studio
    return <C toast={toast} />
  }, [toast])

  if (!u) return <>
    <Routes>
      <Route path="*" element={<Auth toast={toast} />} />
    </Routes>{toasts}
  </>

  if (isUser) return <div className="app" data-env="profile">
    <Header u={u} ui={ui} route={current} go={go} denied={denied} />
    <div className="stage-wrap"><main className="stage"><div className="page"><UserPage toast={toast} /></div></main></div>
    <PlayerBar toast={toast} />{toasts}
  </div>

  return <div className="app" data-env={current}>
    <Header u={u} ui={ui} route={current} go={go} denied={denied} />
    <Stage route={current} render={render} />
    <PlayerBar toast={toast} />
    {toasts}
  </div>
}

function Header({ u, ui, route, go, denied }) {
  const nav = useNavigate()
  const unread = useDB(s => s.chats.filter(c => c.members.includes(u.id)).reduce((a, c) => a + c.msgs.filter(m => m.authorId !== u.id && m.at > (c.seen || 0)).length, 0))
  return <header className="console">
    <div className="console-l">
      <button className="brand" onClick={() => go(caps(u).adult ? 'feed' : 'studio')}>
        <svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">
          <rect width="40" height="40" rx="11" fill="var(--chassis2)" stroke="var(--line)" />
          <path d="M5 20q4.5-13 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c1)" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M5 26q4.5-9 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c2)" strokeWidth="1.8" strokeLinecap="round" opacity=".85" />
        </svg>
        <span><b className="brand-n">REZONANS</b><span className="brand-s">музыкальная сеть</span></span>
      </button>
    </div>
    <div className="console-c"><Console route={route} go={go} denied={denied} /></div>
    <div className="console-r">
      <Btn icon={ui.sound ? 'sound' : 'mute'} kind={ui.sound ? 'on' : 'gh'} title={ui.sound ? 'Звук включён (M)' : 'Звук выключен (M)'}
        onClick={() => { API.setUI({ sound: !ui.sound }); setTimeout(A.applyUI, 0) }} />
      <Btn icon={ui.theme === 'dark' ? 'sun' : 'moon'} kind="gh" title="Тема (T)" onClick={() => API.setUI({ theme: ui.theme === 'dark' ? 'light' : 'dark' })} />
      <button className="me" onClick={() => go('profile')} title="Профиль"><Avatar user={u} size={32} /><span className="me-n">{u.name.split(' ')[0]}</span></button>
    </div>
  </header>
}