import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router-dom'
import { cl, cx, U, TR, guest, me } from './core'
import { onTick } from './ticker'
import A from './audio'

const IP = { feed:'M4 6h11a2 2 0 0 1 2 2v10H6a2 2 0 0 1-2-2V6Zm13 3h3v7a2 2 0 0 1-2 2M7.5 9.5h6M7.5 13h4', studio:'M5 4v16M12 4v16M19 4v16M3 9h4M10 14h4M17 7h4', dj:'M7 12a3.5 3.5 0 1 0 0-.01M17 12a3.5 3.5 0 1 0 0-.01M4 19h16M10 19l4-4', games:'M7 9h10a4 4 0 0 1 4 4v1a3 3 0 0 1-5.2 2H8.2A3 3 0 0 1 3 14v-1a4 4 0 0 1 4-4ZM8 12v3M6.5 13.5h3M16 12.5h.01', charts:'M4 20V10M9.5 20V4M15 20v-7M20.5 20v-11', live:'M12 13a2 2 0 1 0 0-.01M12 15v6M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13', chats:'M4 5h16v10H9l-5 4V5Zm4 4h8M8 12h5', profile:'M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM4.5 20a7.5 7.5 0 0 1 15 0', catalog:'M4 5h16v14H4zM8 9v6l5-3-5-3Z', play:'M8 5.5 19 12 8 18.5v-13Z', pause:'M9 6v12M15 6v12', stop:'M7 7h10v10H7z', lock:'M7 11h10v8H7zM9.5 11V8.5a2.5 2.5 0 0 1 5 0V11', sun:'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2M12 20v2M4 12H2M22 12h-2M5 5 3.6 3.6M20.4 20.4 19 19M19 5l1.4-1.4M3.6 20.4 5 19', moon:'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z', sound:'M4 9.5h3.5L12 5.5v13L7.5 14.5H4v-5ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11', mute:'M4 9.5h3.5L12 5.5v13L7.5 14.5H4v-5ZM16 9.5l5 5M21 9.5l-5 5', dice:'M5 5h14v14H5zM9 9h.01M15 15h.01M12 12h.01', reset:'M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4', down:'M12 4v11M8 11.5l4 4 4-4M5 20h14', up:'M12 20V9M8 12.5l4-4 4 4M5 4h14', plus:'M12 5v14M5 12h14', close:'M6 6l12 12M18 6 6 18', check:'M5 12.5 10 17.5 19 7', search:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16.5 16.5 21 21', trash:'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13', heart:'M12 20s-7.5-4.6-7.5-9.4A4.1 4.1 0 0 1 12 8a4.1 4.1 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z', chat:'M5 5h14v10H10l-5 4V5Z', share:'M12 4v11M8 8l4-4 4 4M5 14v6h14v-6', copy:'M8 8h11v11H8zM5 16V5h11', magnet:'M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4H6Z', mic:'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3ZM6 11a6 6 0 0 0 12 0M12 18v3', edit:'M5 19h14M6 15.5 15.5 6l2.5 2.5L8.5 18H6v-2.5Z', flag:'M6 21V4h12l-2.5 4L18 12H6', ban:'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM6.5 6.5l11 11', mail:'M3 6h18v12H3zM3 6l9 7 9-7', users:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20a7 7 0 0 1 14 0M17 6.5a3 3 0 0 1 0 6M18 20h4a5 5 0 0 0-4-4.9', bell:'M6 16V10a6 6 0 1 1 12 0v6l2 3H4l2-3ZM10 22h4', eye:'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Zm10 2.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z', region:'M4 5v14M20 5v14M7 12h10M9 9l-2 3 2 3M15 9l2 3-2 3', save:'M5 5h11l3 3v11H5zM8 5v5h7V5M8 19v-5h8v5', bolt:'M13 3 5 14h6l-1 7 8-11h-6l1-7Z', grid:'M4 4h16v16H4zM4 10h16M4 16h16M10 4v16M16 4v16', wave:'M2 12q3-8 6 0t6 0 6 0', disc:'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm0-6a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', pin:'M12 17v5M8 3h8l-1 6 3 3v2H6v-2l3-3-1-6Z', logout:'M9 4H5v16h4M16 8l4 4-4 4M20 12H9', arrowUp:'M12 19V6M7 11l5-5 5 5', arrowDn:'M12 5v13M7 13l5 5 5-5', minus:'M6 12h12', scissors:'M7 7l10 10M17 7 7 17M6.5 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z' }
export const I = ({ n, s = 20, w = 1.7 }) => <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={IP[n] || IP.wave} /></svg>

/* ---------- overlays ---------- */
let ov = { toasts:[], modals:[] }
const ovSubs = new Set()
const ovSet = fn => { ov = fn(ov); ovSubs.forEach(f => f()) }
const useOv = () => useSyncExternalStore(f => { ovSubs.add(f); return () => ovSubs.delete(f) }, () => ov, () => ov)
export function toast(text, opts = {}) {
  const id = Math.random().toString(36).slice(2)
  ovSet(s => ({ ...s, toasts:[...s.toasts, { id, text, ...opts }] }))
  setTimeout(() => ovSet(s => ({ ...s, toasts:s.toasts.filter(t => t.id !== id) })), opts.undo ? 6500 : 3600)
}
export function modal(title, content, wide) {
  const id = Math.random().toString(36).slice(2)
  ovSet(s => ({ ...s, modals:[...s.modals, { id, title, content, wide }] }))
  return () => ovSet(s => ({ ...s, modals:s.modals.filter(m => m.id !== id) }))
}
export function Overlays() {
  const { toasts, modals } = useOv()
  const nav = useNavigate()
  useEffect(() => {
    if (!modals.length) return
    const k = e => { if (e.key === 'Escape') ovSet(s => ({ ...s, modals:s.modals.slice(0, -1) })) }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [modals.length])
  return <>
    {modals.map(m => <div className="scrim" key={m.id} onPointerDown={e => { if (e.target === e.currentTarget) ovSet(s => ({ ...s, modals:s.modals.filter(x => x.id !== m.id) })) }}>
      <div className={cx('modal', m.wide && 'w')} role="dialog" aria-modal="true" aria-label={m.title}>
        <header className="mh"><h3>{m.title}</h3><div className="grow" /><Btn icon="close" kind="gh" size="sm" title="Закрыть" onClick={() => ovSet(s => ({ ...s, modals:s.modals.filter(x => x.id !== m.id) }))} /></header>
        <div className="mb">{typeof m.content === 'function' ? m.content(() => ovSet(s => ({ ...s, modals:s.modals.filter(x => x.id !== m.id) }))) : m.content}</div>
      </div></div>)}
    <div className="toasts" role="status" aria-live="polite">{toasts.map(t => <div key={t.id} className={cx('toast', t.tone)}>
      <I n={t.tone === 'bad' ? 'trash' : t.tone === 'warn' ? 'bolt' : 'check'} s={16} /><span>{t.text}</span>
      {t.undo && <button onClick={() => { t.undo(); ovSet(s => ({ ...s, toasts:s.toasts.filter(x => x.id !== t.id) })) }}>Вернуть</button>}
    </div>)}</div>
  </>
}
export function gate() {
  if (!guest()) return false
  modal('Войдите в аккаунт', close => <div className="form">
    <p className="hint">Гостю доступно только прослушивание треков. Лайки, комментарии, репосты, подписки, оценки, скачивание и создание контента требуют аккаунта.</p>
    <div className="chips"><Btn kind="pri" icon="bolt" onClick={() => { close(); window.location.hash = '#/auth' }}>Войти или создать аккаунт</Btn><Btn kind="gh" onClick={close}>Продолжить слушать</Btn></div>
  </div>)
  return true
}

/* ---------- controls ---------- */
export function Btn({ children, kind, size, on, icon, onClick, title, disabled, className }) {
  return <button type="button" title={title || (typeof children === 'string' ? children : undefined)} aria-label={title || (typeof children === 'string' ? children : undefined)}
    disabled={disabled} className={cx('btn', kind, size, on && 'on', icon && !children && 'ico', className)}
    onClick={e => { A.click(); onClick?.(e) }}>{icon && <I n={icon} s={size === 'sm' ? 15 : 18} />}{children}</button>
}
export const Panel = ({ title, right, children, pad = true, className }) => <section className={cx('panel', className)}>
  {title && <header className="ph"><span>{title}</span><div className="grow" />{right}</header>}
  <div className={pad ? 'pb' : ''}>{children}</div></section>
export function Slider({ label, value, min, max, step = 1, unit = '', onChange, w = 96 }) {
  return <label className="ctl" style={{ width:w }}>
    <span className="ctl-l">{label}<b className="mono">{step < 1 ? (+value).toFixed(2) : Math.round(value)}{unit}</b></span>
    <input type="range" min={min} max={max} step={step} value={value} style={{ '--p':((value - min) / (max - min) * 100) + '%' }} onChange={e => onChange(parseFloat(e.target.value))} />
  </label>
}
export function Stepper({ label, value, min, max, onChange, unit = '', w = 118 }) {
  const [txt, setTxt] = useState(String(value))
  useEffect(() => setTxt(String(value)), [value])
  const commit = raw => { const n = parseInt(String(raw).replace(/[^\d]/g, ''), 10); if (isNaN(n)) { setTxt(String(value)); return } const v = cl(n, min, max); setTxt(String(v)); onChange(v) }
  return <div className="ctl" style={{ width:w }}>
    <span className="ctl-l">{label}<b className="mono">{unit}</b></span>
    <div className="step">
      <button onClick={() => { A.click(); onChange(cl(value - 1, min, max)) }} aria-label="меньше">−</button>
      <input className="mono" value={txt} inputMode="numeric" aria-label={label}
        onChange={e => { setTxt(e.target.value); const n = parseInt(e.target.value.replace(/[^\d]/g, ''), 10); if (!isNaN(n) && n >= min && n <= max) onChange(n) }}
        onBlur={() => commit(txt)} onKeyDown={e => { if (e.key === 'Enter') commit(txt) }} />
      <button onClick={() => { A.click(); onChange(cl(value + 1, min, max)) }} aria-label="больше">+</button>
    </div></div>
}
export const Toggle = ({ label, on, onChange }) => <button className={cx('tgl', on && 'on')} role="switch" aria-checked={!!on} onClick={() => { A.click(); onChange(!on) }}><i /><span>{label}</span></button>
export function Knob({ label, value, min, max, onChange, size = 44, color = 'var(--e1)', unit = '' }) {
  const drag = useRef(null), r = size / 2 - 5, C = 2 * Math.PI * r, p = (value - min) / (max - min)
  const move = e => { if (!drag.current) return; onChange(cl(drag.current.v + ((drag.current.y - e.clientY) + (e.clientX - drag.current.x)) / 170 * (max - min), min, max)) }
  useEffect(() => {
    const up = () => { drag.current = null; document.body.classList.remove('knobbing') }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  })
  return <div className="knob" style={{ width:size + 12 }}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="slider" tabIndex={0} aria-label={label} aria-valuenow={Math.round(value * 100) / 100} aria-valuemin={min} aria-valuemax={max}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y:e.clientY, x:e.clientX, v:value }; document.body.classList.add('knobbing') }}
      onKeyDown={e => { const st = (max - min) / 20; if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); onChange(cl(value + st, min, max)) } if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); onChange(cl(value - st, min, max)) } }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--ln)" strokeWidth="4" strokeDasharray={`${C * .75} ${C}`} transform={`rotate(135 ${size / 2} ${size / 2})`} strokeLinecap="round" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="4" strokeDasharray={`${C * .75 * p} ${C}`} transform={`rotate(135 ${size / 2} ${size / 2})`} strokeLinecap="round" />
      <circle cx={size / 2} cy={size / 2} r={r - 6} fill="var(--sf2)" stroke="var(--ln)" />
      <line x1={size / 2} y1={size / 2} x2={size / 2} y2={size / 2 - r + 8} stroke={color} strokeWidth="2.4" strokeLinecap="round" transform={`rotate(${-135 + p * 270} ${size / 2} ${size / 2})`} />
    </svg><span>{label}</span><b className="mono">{value > 0 && min < 0 ? '+' : ''}{Math.round(value * 10) / 10}{unit}</b></div>
}
export function Fader({ value, min = 0, max = 1, onChange, height = 118, label, color = 'var(--e1)' }) {
  const ref = useRef(null), p = (value - min) / (max - min)
  const set = e => { const r = ref.current.getBoundingClientRect(); onChange(cl(1 - (e.clientY - r.top) / r.height, 0, 1) * (max - min) + min) }
  return <div className="fader" style={{ height }}>
    <div className="tr" ref={ref} role="slider" tabIndex={0} aria-label={label || 'fader'} aria-valuenow={Math.round(value * 100)}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); set(e) }} onPointerMove={e => { if (e.buttons === 1) set(e) }}
      onKeyDown={e => { const st = (max - min) / 20; if (e.key === 'ArrowUp') { e.preventDefault(); onChange(cl(value + st, min, max)) } if (e.key === 'ArrowDown') { e.preventDefault(); onChange(cl(value - st, min, max)) } }}>
      <i className="fl" style={{ height:p * 100 + '%', background:color }} /><i className="cp" style={{ bottom:`calc(${p * 100}% - 9px)` }} />
    </div>{label && <span>{label}</span>}</div>
}
export function Av({ user, size = 40 }) {
  const u = typeof user === 'string' ? U(user) : user, nm = u?.name || '?'
  return <div className="av" style={{ width:size, height:size, fontSize:size * .33, background:`linear-gradient(140deg,var(${u?.hue || '--c1'}),color-mix(in srgb,var(${u?.hue || '--c1'}) 40%,var(--c2)))` }}>
    {nm.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}</div>
}
export function ULink({ id, size = 32, sub }) {
  const nav = useNavigate(), u = U(id)
  if (!u) return <span className="sub">Неизвестный автор</span>
  return <button className="ulink" onClick={e => { e.stopPropagation(); A.click(); nav('/u/' + u.username) }}>
    <Av user={u} size={size} /><span><b>{u.name}</b><span className="sub mono">@{u.username}{sub ? ' · ' + sub : ''}</span></span></button>
}
export const Tabs = ({ items, value, onChange }) => <div className="tabs" role="tablist">{items.map(([k, l]) =>
  <button key={k} role="tab" aria-selected={value === k} className={cx('tab', value === k && 'on')} onClick={() => { A.click(); onChange(k) }}>{l}</button>)}</div>
export const Field = ({ label, children }) => <label className="field"><span>{label}</span>{children}</label>
export const Inp = props => <input className="inp" {...props} />
export const Sel = ({ value, opts, onChange, className }) => <select className={cx('inp', className)} value={value} onChange={e => onChange(e.target.value)}>
  {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
export const Search = ({ ph, value, onInput }) => <label className="search"><I n="search" s={16} /><input className="inp" placeholder={ph} value={value} onChange={e => onInput(e.target.value)} /></label>
export const Empty = ({ text, action }) => <div className="empty"><p>{text}</p>{action}</div>
export const Delta = ({ v }) => v ? <span className={cx('delta', v > 0 ? 'up' : 'dn')}><I n={v > 0 ? 'arrowUp' : 'arrowDn'} s={12} />{Math.abs(v)}</span> : <span className="delta fl"><I n="minus" s={12} />0</span>
export function TChip({ id, compact }) {
  const tr = TR(id); if (!tr) return null
  const on = A.curTrack() === tr.id && A.playing()
  return <button className={cx('tchip', on && 'on')} onClick={e => { e.stopPropagation(); A.click(); on ? A.pause() : A.playTrack(tr) }}>
    <span className="tcp"><I n={on ? 'pause' : 'play'} s={15} /></span>
    <span className="tci"><b>{tr.name}</b><span className="sub mono">{tr.bpm} BPM · {tr.genre}</span></span>
    {!compact && <span className="tcw">{Array.from({ length:24 }, (_, i) => <i key={i} style={{ height:(5 + ((i * 7 + tr.seed) % 20)) + 'px' }} />)}</span>}
  </button>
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
      const an = A.analyser(); if (an) an.getByteTimeDomainData(buf)
      g.strokeStyle = getComputedStyle(cv).getPropertyValue('--e1').trim() || '#ff2e88'; g.lineWidth = 1.6; g.beginPath()
      for (let i = 0; i < w; i++) { const v = an && A.playing() ? (buf[Math.floor(i / w * 1024)] - 128) / 128 : Math.sin(i * .14 + ph) * .08; const y = h / 2 + v * h * .42; i ? g.lineTo(i, y) : g.moveTo(i, y) }
      g.stroke()
    })
  }, [w, h])
  return <canvas ref={ref} className="scope" style={{ width:w, height:h }} />
}
export function useTick(fn, deps = []) { useEffect(() => onTick(fn), deps) }
export function useCanvas(draw, deps = []) {
  const ref = useRef(null)
  useEffect(() => {
    const cv = ref.current; if (!cv) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    const fit = () => { const r = cv.getBoundingClientRect(); cv.width = Math.max(1, r.width * dpr); cv.height = Math.max(1, r.height * dpr); const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); return { w:r.width, h:r.height, g, cs:getComputedStyle(cv) } }
    let dim = fit()
    const ro = new ResizeObserver(() => { dim = fit() }); ro.observe(cv)
    const stop = onTick((t, dt) => { const r = cv.getBoundingClientRect(); if (Math.abs(r.width - dim.w) > 1 || Math.abs(r.height - dim.h) > 1) dim = fit(); draw(dim.g, dim.w, dim.h, dim.cs, t, dt) })
    return () => { stop(); ro.disconnect() }
  }, deps)
  return ref
}