import React, { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useDB, me, caps, guest, set, NAV } from './lib/core'
import A from './lib/audio'
import { I, Btn, Av, Overlays, toast } from './lib/ui'
import { Console, PlayerBar, Stage } from './components/Shell'
import Auth from './pages/Auth'
import Catalog from './pages/Catalog'
import Feed from './pages/Social'
import Studio from './pages/Studio'
import DJ from './pages/DJ'
import Games from './pages/Games'
import Editor from './pages/Editor'
import Charts from './pages/Charts'
import Live from './pages/Live'
import Chats from './pages/Chats'
import Profile from './pages/Profile'

const ENV = { catalog:'catalog', auth:'catalog', feed:'feed', studio:'studio', dj:'dj', games:'games', editor:'games', charts:'charts', live:'live', chats:'chats', profile:'profile', u:'profile' }

export default function App() {
  const S = useDB(), u = me(), c = caps(), loc = useLocation(), nav = useNavigate()
  const seg = loc.pathname.replace(/^\//, '').split('/')[0] || (guest() ? 'catalog' : 'feed')
  const env = ENV[seg] || 'catalog'

  useEffect(() => { document.documentElement.dataset.theme = S.ui.theme; document.documentElement.dataset.glow = S.ui.glow ? 'on' : 'off' }, [S.ui.theme, S.ui.glow])
  useEffect(() => {
    const boot = () => { A.ensure(); A.applyUI() }
    window.addEventListener('pointerdown', boot, { once:true })
    window.addEventListener('keydown', boot, { once:true })
    return () => { window.removeEventListener('pointerdown', boot); window.removeEventListener('keydown', boot) }
  }, [])
  useEffect(() => {
    const k = e => {
      const tag = (e.target.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if (e.key >= '1' && e.key <= '8' && !guest()) { const n = NAV[+e.key - 1]
        if (n) { if (n.adult && !c.adult) { toast(n.l + ' открывается с 14 лет', { tone:'warn' }); return } nav('/' + n.id) } }
      if (e.code === 'Space' && !['games','editor'].includes(seg) && !guest()) { e.preventDefault(); A.playing() ? A.pause() : A.resume() }
      if (e.key.toLowerCase() === 'm') { set(s => ({ ...s, ui:{ ...s.ui, sound:!s.ui.sound } })); A.ensure(); A.applyUI() }
      if (e.key.toLowerCase() === 't') set(s => ({ ...s, ui:{ ...s.ui, theme:s.ui.theme === 'dark' ? 'light' : 'dark' } }))
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [seg, c.adult, nav])

  if (seg === 'auth') return <><Auth /><Overlays /></>
  if (guest() && !['catalog'].includes(seg)) return <Navigate to="/catalog" replace />
  const adultOnly = ['feed','live','chats']
  if (!guest() && adultOnly.includes(seg) && !c.adult) return <Navigate to="/studio" replace />

  const page = <Routes>
    <Route path="/catalog" element={<Catalog />} />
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
    <Route path="*" element={<Navigate to={guest() ? '/catalog' : (c.adult ? '/feed' : '/studio')} replace />} />
  </Routes>

  return <div className="app" data-env={env}>
    <header className={guest() ? 'top guest' : 'top'}>
      <div className="l">
        <button className="brand" onClick={() => nav(guest() ? '/catalog' : (c.adult ? '/feed' : '/studio'))}>
          <svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">
            <rect width="40" height="40" rx="11" fill="var(--ch2)" stroke="var(--ln)" />
            <path d="M5 20q4.5-13 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c1)" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M5 26q4.5-9 9 0t9 0 9 0 4 0" fill="none" stroke="var(--c2)" strokeWidth="1.8" strokeLinecap="round" opacity=".85" />
          </svg><span><b>SOUNDSCAPE</b><span>музыкальная сеть</span></span>
        </button>
      </div>
      {!guest() && <div className="fanwrap"><Console routeId={seg} /></div>}
      <div className="r">
        <Btn icon={S.ui.sound ? 'sound' : 'mute'} kind={S.ui.sound ? 'on' : 'gh'} title={S.ui.sound ? 'Звук включён (M)' : 'Звук выключен (M)'}
          onClick={() => { set(s => ({ ...s, ui:{ ...s.ui, sound:!s.ui.sound } })); A.ensure(); A.applyUI() }} />
        <Btn icon={S.ui.theme === 'dark' ? 'sun' : 'moon'} kind="gh" title="Тема (T)" onClick={() => set(s => ({ ...s, ui:{ ...s.ui, theme:s.ui.theme === 'dark' ? 'light' : 'dark' } }))} />
        {u ? <button className="me" title="Профиль" onClick={() => nav('/profile')}><Av user={u} size={32} /><span>{u.name.split(' ')[0]}</span></button>
          : <Btn kind="pri" size="sm" icon="bolt" onClick={() => nav('/auth')}>Войти</Btn>}
      </div>
    </header>
    <Stage routeKey={loc.pathname}>{page}</Stage>
    <PlayerBar />
    <Overlays />
  </div>
}