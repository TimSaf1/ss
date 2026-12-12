import React, { useMemo } from 'react'
import { NAV } from '../lib/seed'
import { useStore, patch } from '../lib/store'
import { Icon, cx } from '../lib/ui'
import { uiClick, uiHover } from '../lib/audio'

const CX = 380, CY = 774, R2 = 760, R1 = 694, SPAN = 28, GAP = 1.3
const RAD = Math.PI / 180
const pt = (r, a) => [CX + r * Math.sin(a * RAD), CY - r * Math.cos(a * RAD)]
const f = n => n.toFixed(2)

function sector(a0, a1, rOut, rIn, bow = 0.55) {
  const [x0, y0] = pt(rOut, a0), [x1, y1] = pt(rOut, a1)
  const [x2, y2] = pt(rIn, a1), [x3, y3] = pt(rIn, a0)
  const rm = (rOut + rIn) / 2
  const [c1x, c1y] = pt(rm, a1 + bow), [c2x, c2y] = pt(rm, a0 - bow)
  return `M${f(x0)} ${f(y0)}A${rOut} ${rOut} 0 0 1 ${f(x1)} ${f(y1)}Q${f(c1x)} ${f(c1y)} ${f(x2)} ${f(y2)}A${rIn} ${rIn} 0 0 0 ${f(x3)} ${f(y3)}Q${f(c2x)} ${f(c2y)} ${f(x0)} ${f(y0)}Z`
}

const ICON_D = {
  feed: 'M-8 -6h9a2 2 0 0 1 2 2v9h-11a2 2 0 0 1-2-2v-9Zm11 3h4v7',
  studio: 'M-7 -7v14M0 -7v14M7 -7v14M-10 -2h6M-3 3h6M4 -5h6',
  dj: 'M-6 0a3 3 0 1 0 0-.01M6 0a3 3 0 1 0 0-.01M-10 7h20M-2 7l4-4',
  games: 'M-6 -4h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5 2h-10a3 3 0 0 1-5-2v-1a4 4 0 0 1 4-4ZM-4 -1v4M-6 1h4M5 0h.01',
  charts: 'M-8 7V-1M-2.5 7V-7M3 7V1M8.5 7V-4',
  air: 'M0 1a2 2 0 1 0 0-.01M0 3v6M-4 -3a5 5 0 0 0 0 7M4 -3a5 5 0 0 1 0 7M-8 -6a9 9 0 0 0 0 13M8 -6a9 9 0 0 1 0 13',
  profile: 'M0 -1a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 0 -1ZM-7 7a7 7 0 0 1 14 0'
}

export default function ConsoleNav({ route, go, locked }) {
  const mode = useStore(s => s.mode)
  const keys = useMemo(() => {
    const w = (SPAN * 2 - GAP * (NAV.length - 1)) / NAV.length
    return NAV.map((n, i) => {
      const a0 = -SPAN + i * (w + GAP), a1 = a0 + w, mid = (a0 + a1) / 2
      const [px, py] = pt((R1 + R2) / 2, mid)
      const [lx, ly] = pt(R2 - 12, mid)
      return { ...n, a0, a1, mid, px, py, lx, ly, dx: Math.sin(mid * RAD) * 4, dy: -Math.cos(mid * RAD) * 4 }
    })
  }, [])

  const click = n => {
    if (locked(n)) { uiClick(); window.dispatchEvent(new CustomEvent('rez-denied', { detail: n })); return }
    uiClick(); go(n.id)
  }

  return (
    <>
      <svg className="fan" viewBox="0 0 760 178" role="navigation" aria-label="Главный пульт">
        <defs>
          <linearGradient id="chassis" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--chassis1)" /><stop offset="1" stopColor="var(--chassis2)" />
          </linearGradient>
          {keys.map((k, i) => (
            <linearGradient key={k.id} id={`kg${i}`} x1="0" y1="0" x2="0.3" y2="1">
              <stop offset="0" stopColor={`color-mix(in srgb, var(--c${(i % 8) + 1}) 26%, var(--surface2))`} />
              <stop offset="1" stopColor="var(--surface)" />
            </linearGradient>
          ))}
          {keys.map((k, i) => (
            <linearGradient key={'a' + k.id} id={`ka${i}`} x1="0" y1="0" x2="0.3" y2="1">
              <stop offset="0" stopColor={`var(--c${(i % 8) + 1})`} />
              <stop offset="1" stopColor={`color-mix(in srgb, var(--c${(i % 8) + 1}) 45%, var(--c${((i + 3) % 8) + 1}))`} />
            </linearGradient>
          ))}
        </defs>

        <path d={sector(-SPAN - 2.4, SPAN + 2.4, R2 + 12, R1 - 12, 0)} fill="url(#chassis)" stroke="var(--line)" strokeWidth="1.2" />
        <path d={sector(-SPAN - 1.2, SPAN + 1.2, R2 + 5, R2 + 2, 0)} fill="var(--line)" opacity=".55" />
        {keys.slice(1).map(k => {
          const a = k.a0 - GAP / 2
          const [x1, y1] = pt(R2 + 9, a), [x2, y2] = pt(R1 - 9, a)
          return <line key={k.id} x1={f(x1)} y1={f(y1)} x2={f(x2)} y2={f(y2)} stroke="var(--line2)" strokeWidth="1" opacity=".7" />
        })}
        <text x="26" y="170" className="fan-silk">REZONANS · OS-7</text>
        <text x="734" y="170" className="fan-silk" textAnchor="end">{mode.toUpperCase()}</text>

        {keys.map((k, i) => {
          const active = route === k.id, lock = locked(k)
          return (
            <g key={k.id}
              className={cx('key', active && 'active', lock && 'locked')}
              style={{ '--kx': k.dx + 'px', '--ky': k.dy + 'px', '--kc': `var(--c${(i % 8) + 1})` }}
              tabIndex={0} role="link" aria-current={active ? 'page' : undefined}
              aria-label={`${k.label}${lock ? ' — недоступно в Kids' : ''}`}
              onClick={() => click(k)}
              onMouseEnter={uiHover}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); click(k) } }}>
              <path className="key-body" d={sector(k.a0, k.a1, R2, R1)} fill={active ? `url(#ka${i})` : `url(#kg${i})`} />
              <path className="key-face" d={sector(k.a0 + 0.3, k.a1 - 0.3, R2 - 7, R1 + 7, 0.35)} />
              <circle className="key-led" cx={f(k.lx)} cy={f(k.ly)} r="3.1" />
              <g transform={`rotate(${f(k.mid)} ${f(k.px)} ${f(k.py)})`}>
                <g transform={`translate(${f(k.px)} ${f(k.py - 12)})`} className="key-ico">
                  <path d={ICON_D[k.id]} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                </g>
                <text className="key-label" x={f(k.px)} y={f(k.py + 20)} textAnchor="middle">{k.label}</text>
                {lock && <g transform={`translate(${f(k.px + 17)} ${f(k.py - 20)})`} className="key-lock">
                  <path d="M-4 0h8v6h-8zM-2 0v-2a2 2 0 0 1 4 0v2" fill="none" stroke="currentColor" strokeWidth="1.3" />
                </g>}
              </g>
            </g>
          )
        })}
      </svg>

      <nav className="pads" aria-label="Главный пульт (компактный)">
        {NAV.map((n, i) => {
          const active = route === n.id, lock = locked(n)
          return (
            <button key={n.id} className={cx('pad', active && 'active', lock && 'locked')}
              style={{ '--kc': `var(--c${(i % 8) + 1})` }}
              onClick={() => click(n)} aria-current={active ? 'page' : undefined}>
              <i className="pad-led" />
              <Icon n={n.id} s={19} />
              <span>{n.label}</span>
              {lock && <Icon n="lock" s={12} className="pad-lock" />}
            </button>
          )
        })}
      </nav>
    </>
  )
}