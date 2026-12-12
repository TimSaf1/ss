import React, { useEffect, useRef, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { cx, clamp, userById, me } from './core'
import { onTick } from './ticker'
import { click, hover, analyser } from './audio'

const PATHS = {
  feed: 'M4 6h11a2 2 0 0 1 2 2v10H6a2 2 0 0 1-2-2V6Zm13 3h3v7a2 2 0 0 1-2 2M7.5 9.5h6M7.5 13h4',
  studio: 'M5 4v16M12 4v16M19 4v16M3 9h4M10 14h4M17 7h4',
  dj: 'M7 12a3.5 3.5 0 1 0 0-.01M17 12a3.5 3.5 0 1 0 0-.01M4 19h16M10 19l4-4',
  games: 'M7 9h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.2 2H8.2A3 3 0 0 1 3 14v-1a4 4 0 0 1 4-4ZM8 12v3M6.5 13.5h3M16 12.5h.01',
  charts: 'M4 20V10M9.5 20V4M15 20v-7M20.5 20v-11',
  live: 'M12 13a2 2 0 1 0 0-.01M12 15v6M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13',
  chats: 'M4 5h16v10H9l-5 4V5Zm4 4h8M8 12h5',
  profile: 'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM4.5 20a7.5 7.5 0 0 1 15 0',
  play: 'M8 5.5 19 12 8 18.5v-13Z', pause: 'M9 6v12M15 6v12', stop: 'M7 7h10v10H7z',
  lock: 'M7 11h10v8H7zM9.5 11V8.5a2.5 2.5 0 0 1 5 0V11',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2M12 20v2M4 12H2M22 12h-2M5 5 3.6 3.6M20.4 20.4 19 19M19 5l1.4-1.4M3.6 20.4 5 19',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z',
  sound: 'M4 9.5h3.5L12 5.5v13L7.5 14.5H4v-5ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  mute: 'M4 9.5h3.5L12 5.5v13L7.5 14.5H4v-5ZM16 9.5l5 5M21 9.5l-5 5',
  dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M12 12h.01', reset: 'M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4',
  down: 'M12 4v11M8 11.5l4 4 4-4M5 20h14', up: 'M12 20V9M8 12.5l4-4 4 4M5 4h14',
  plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6 6 18', check: 'M5 12.5 10 17.5 19 7',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16.5 16.5 21 21',
  trash: 'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13', heart: 'M12 20s-7.5-4.6-7.5-9.4A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z',
  chat: 'M5 5h14v10H10l-5 4V5Z', share: 'M12 4v11M8 8l4-4 4 4M5 14v6h14v-6',
  copy: 'M8 8h11v11H8zM5 16V5h11', magnet: 'M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4H6Z',
  mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3ZM6 11a6 6 0 0 0 12 0M12 18v3',
  edit: 'M5 19h14M6 15.5 15.5 6l2.5 2.5L8.5 18H6v-2.5Z', flag: 'M6 21V4h12l-2.5 4L18 12H6',
  ban: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM6.5 6.5l11 11',
  mail: 'M3 6h18v12H3zM3 6l9 7 9-7', users: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20a7 7 0 0 1 14 0M17 6.5a3 3 0 0 1 0 6M18 20h4a5 5 0 0 0-4-4.9',
  bell: 'M6 16V10a6 6 0 1 1 12 0v6l2 3H4l2-3ZM10 22h4', eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Zm10 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  region: 'M4 5v14M20 5v14M7 12h10M9 9l-2 3 2 3M15 9l2 3-2 3',
  save: 'M5 5h11l3 3v11H5zM8 5v5h7V5M8 19v-5h8v5', bolt: 'M13 3 5 14h6l-1 7 8-11h-6l1-7Z',
  grid: 'M4 4h16v16H4zM4 10h16M4 16h16M10 4v16M16 4v16', wave: 'M2 12q3-8 6 0t6 0 6 0',
  disc: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-6a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  scissors: 'M7 7l10 10M17 7 7 17M6.5 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  arrowUp: 'M12 19V6M7 11l5-5 5 5', arrowDown: 'M12 5v13M7 13l5 5 5-5', minus: 'M6 12h12'
}
export function Icon({ n, s = 20, w = 1.7 }) {
  return <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[n] || PATHS.wave} /></svg>
}
export function Btn({ children, kind = '', size = '', on, icon, onClick, title, disabled, className, ...r }) {
  return <button type="button" title={title} aria-label={title} disabled={disabled}
    className={cx('btn', kind, size, on && 'on', icon && !children && 'ico', className)}
    onClick={e => { click(); onClick?.(e) }} {...r}>{icon && <Icon n={icon} s={size === 'sm' ? 15 : 18} />}{children}</button>
}
export function Panel({ title, right, children, pad = true, className }) {
  return <section className={cx('panel', className)}>
    {title && <header className="panel-h"><span>{title}</span><div className="grow" />{right}</header>}
    <div className={pad ? 'panel-b' : ''}>{children}</div>
  </section>
}
export function Slider({ label, value, min, max, step = 1, unit = '', onChange, w = 96 }) {
  return <label className="ctl" style={{ width: w }}>
    <span className="ctl-l">{label}<b className="mono">{step < 1 ? Number(value).toFixed(2) : Math.round(value)}{unit}</b></span>
    <input type="range" min={min} max={max} step={step} value={value} style={{ '--p': ((value - min) / (max - min) * 100) + '%' }}
      onChange={e => onChange(parseFloat(e.target.value))} />
  </label>
}
export function Stepper({ label, value, min, max, onChange, unit = '', w = 116 }) {
  return <div className="ctl" style={{ width: w }}>
    <span className="ctl-l">{label}<b className="mono">{value}{unit}</b></span>
    <div className="step">
      <button className="step-b" onClick={() => { click(); onChange(clamp(value - 1, min, max)) }} aria-label="меньше">−</button>
      <input className="step-i mono" value={value} inputMode="numeric" onChange={e => { const v = parseInt(e.target.value.replace(/\D/g, ''), 10); if (!isNaN(v)) onChange(clamp(v, min, max)) }} />
      <button className="step-b" onClick={() => { click(); onChange(clamp(value + 1, min, max)) }} aria-label="больше">+</button>
    </div>
  </div>
}
export function Toggle({ label, on, onChange }) {
  return <button className={cx('tgl', on && 'on')} role="switch" aria-checked={on} onClick={() => { click(); onChange(!on) }}>
    <i className="tgl-k" /><span>{label}</span></button>
}
export function Knob({ label, value, min, max, onChange, size = 44, color = 'var(--env1)', unit = '' }) {
  const drag = useRef(null)
  const pct = (value - min) / (max - min), r = size / 2 - 5, C = 2 * Math.PI * r
  const move = useCallback(e => {
    if (!drag.current) return
    const d = ((drag.current.y - e.clientY) + (e.clientX - drag.current.x)) / 170
    onChange(clamp(drag.current.v + d * (max - min), min, max))
  }, [min, max, onChange])
  useEffect(() => {
    const up = () => { drag.current = null; document.body.classList.remove('knobbing') }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  }, [move])
  return <div className="knob" style={{ width: size + 12 }}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="slider" tabIndex={0} aria-label={label}
      aria-valuenow={Math.round(value * 100) / 100} aria-valuemin={min} aria-valuemax={max}
      onPointerDown={e => { e.currentTarget.setPointerCapture?.(e.pointerId); drag.current = { y: e.clientY, x: e.clientX, v: value }; document.body.classList.add('knobbing') }}
      onKeyDown={e => { const st = (max - min) / 20; if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); onChange(clamp(value + st, min, max)) } if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); onChange(clamp(value - st, min, max)) } }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth="4" strokeDasharray={`${C * .75} ${C}`} transform={`rotate(135 ${size / 2} ${size / 2})`} strokeLinecap="round" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="4" strokeDasharray={`${C * .75 * pct} ${C}`} transform={`rotate(135 ${size / 2} ${size / 2})`} strokeLinecap="round" />
      <circle cx={size / 2} cy={size / 2} r={r - 6} fill="var(--surface2)" stroke="var(--line)" />
      <line x1={size / 2} y1={size / 2} x2={size / 2} y2={size / 2 - r + 8} stroke={color} strokeWidth="2.4" strokeLinecap="round" transform={`rotate(${-135 + pct * 270} ${size / 2} ${size / 2})`} />
    </svg>
    <span className="knob-l">{label}</span>
    <span className="knob-v mono">{value > 0 && min < 0 ? '+' : ''}{Math.round(value * 10) / 10}{unit}</span>
  </div>
}
export function Fader({ value, min = 0, max = 1, onChange, height = 118, label, color = 'var(--env1)' }) {
  const ref = useRef(null), pct = (value - min) / (max - min)
  const set = e => { const r = ref.current.getBoundingClientRect(); onChange(clamp(1 - (e.clientY - r.top) / r.height, 0, 1) * (max - min) + min) }
  return <div className="fader" style={{ height }}>
    <div className="fader-t" ref={ref} role="slider" tabIndex={0} aria-label={label} aria-valuenow={Math.round(value * 100)}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); set(e) }}
      onPointerMove={e => { if (e.buttons === 1) set(e) }}
      onKeyDown={e => { const st = (max - min) / 20; if (e.key === 'ArrowUp') { e.preventDefault(); onChange(clamp(value + st, min, max)) } if (e.key === 'ArrowDown') { e.preventDefault(); onChange(clamp(value - st, min, max)) } }}>
      <i className="fader-fill" style={{ height: pct * 100 + '%', background: color }} />
      <i className="fader-cap" style={{ bottom: `calc(${pct * 100}% - 9px)` }} />
    </div>{label && <span className="fader-l">{label}</span>}
  </div>
}
export function Avatar({ user, size = 40 }) {
  const u = typeof user === 'string' ? userById(user) : user
  const name = u?.name || '?'
  const ini = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
  return <div className="avatar" style={{ width: size, height: size, fontSize: size * .33, background: `linear-gradient(140deg, var(${u?.hue || '--c1'}), color-mix(in srgb, var(${u?.hue || '--c1'}) 40%, var(--c2)))` }}>{ini}</div>
}
export function UserLink({ id, size = 34, sub, bold = true, showAvatar = true }) {
  const nav = useNavigate(), u = userById(id)
  if (!u) return <span className="ulink dead">Удалённый автор</span>
  return <button className="ulink" onClick={e => { e.stopPropagation(); click(); nav('/u/' + u.username) }}>
    {showAvatar && <Avatar user={u} size={size} />}
    <span className="ulink-t">{bold ? <b>{u.name}</b> : <span>{u.name}</span>}<span className="sub mono">@{u.username}{sub ? ' · ' + sub : ''}</span></span>
  </button>
}
export function Modal({ open, onClose, title, children, wide }) {
  useEffect(() => { if (!open) return; const k = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [open, onClose])
  if (!open) return null
  return <div className="scrim" onPointerDown={e => e.target === e.currentTarget && onClose()}>
    <div className={cx('modal', wide && 'wide')} role="dialog" aria-modal="true" aria-label={title}>
      <header className="modal-h"><h3>{title}</h3><div className="grow" /><Btn icon="close" size="sm" kind="gh" onClick={onClose} title="Закрыть" /></header>
      <div className="modal-b">{children}</div>
    </div></div>
}
export function Drawer({ open, onClose, title, children }) {
  useEffect(() => { if (!open) return; const k = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [open, onClose])
  return <div className={cx('drawer-wrap', open && 'open')} aria-hidden={!open}>
    <div className="drawer-scrim" onClick={onClose} />
    <aside className="drawer" role="dialog" aria-label={title}>
      <header className="modal-h"><h3>{title}</h3><div className="grow" /><Btn icon="close" size="sm" kind="gh" onClick={onClose} title="Закрыть" /></header>
      <div className="drawer-b">{open && children}</div>
    </aside></div>
}
let tid = 0
export function useToasts() {
  const [list, set] = useState([])
  const push = useCallback((text, opts = {}) => {
    const id = ++tid
    set(l => [...l, { id, text, ...opts }])
    setTimeout(() => set(l => l.filter(t => t.id !== id)), opts.undo ? 6500 : 3600)
  }, [])
  const node = <div className="toasts" role="status" aria-live="polite">{list.map(t =>
    <div key={t.id} className={cx('toast', t.tone)}>
      <Icon n={t.tone === 'danger' ? 'trash' : t.tone === 'warn' ? 'bolt' : 'check'} s={16} /><span>{t.text}</span>
      {t.undo && <button className="toast-u" onClick={() => { t.undo(); set(l => l.filter(x => x.id !== t.id)) }}>Вернуть</button>}
    </div>)}</div>
  return [node, push]
}
export function Scope({ w = 92, h = 32 }) {
  const ref = useRef(null)
  useEffect(() => {
    const cv = ref.current, dpr = Math.min(2, devicePixelRatio || 1)
    cv.width = w * dpr; cv.height = h * dpr
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const buf = new Uint8Array(1024); let ph = 0
    return onTick((t, dt) => {
      ph += dt * 2; g.clearRect(0, 0, w, h)
      const a = analyser(); if (a) a.getByteTimeDomainData(buf)
      g.strokeStyle = getComputedStyle(cv).getPropertyValue('--env1').trim(); g.lineWidth = 1.6; g.beginPath()
      for (let i = 0; i < w; i++) {
        const v = a ? (buf[Math.floor(i / w * 1024)] - 128) / 128 : Math.sin(i * .14 + ph) * .1
        const y = h / 2 + v * h * .42
        i ? g.lineTo(i, y) : g.moveTo(i, y)
      }
      g.stroke()
    })
  }, [w, h])
  return <canvas ref={ref} className="scope" style={{ width: w, height: h }} />
}
export function Delta({ v }) {
  if (!v) return <span className="delta flat"><Icon n="minus" s={12} />0</span>
  return <span className={cx('delta', v > 0 ? 'up' : 'down')}><Icon n={v > 0 ? 'arrowUp' : 'arrowDown'} s={12} />{Math.abs(v)}</span>
}
export function Empty({ text, action }) { return <div className="empty"><p>{text}</p>{action}</div> }
export function Field({ label, children }) { return <label className="field"><span>{label}</span>{children}</label> }
export function Tabs({ items, value, onChange }) {
  return <div className="tabs" role="tablist">{items.map(([k, l]) =>
    <button key={k} role="tab" aria-selected={value === k} className={cx('tab', value === k && 'on')} onClick={() => { click(); onChange(k) }}>{l}</button>)}</div>
}