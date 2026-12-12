import React, { useMemo, useState } from 'react'
import { useStore } from '../lib/store'
import { GENRES } from '../lib/seed'
import { Panel, Btn, Icon, Avatar, cx, fmt } from '../lib/ui'
import * as A from '../lib/audio'
import { makePattern } from '../lib/seed'

export default function Charts({ toast }) {
  const chart = useStore(s => s.chart)
  const [q, setQ] = useState('')
  const [genre, setGenre] = useState('')
  const [sort, setSort] = useState({ k: 'plays', dir: -1 })

  const rows = useMemo(() => {
    let l = chart.filter(t => (!q || (t.name + t.artist).toLowerCase().includes(q.toLowerCase())) && (!genre || t.genre === genre))
    return [...l].sort((a, b) => (a[sort.k] > b[sort.k] ? 1 : -1) * sort.dir)
  }, [chart, q, genre, sort])

  const max = Math.max(...GENRES.map(g => g.plays))
  const th = (k, label) => (
    <th><button className={cx('th', sort.k === k && 'on')} onClick={() => { A.uiClick(); setSort(s => ({ k, dir: s.k === k ? -s.dir : -1 })) }}>
      {label}<i className={cx('arrow', sort.k === k && sort.dir === 1 && 'up')} /></button></th>
  )
  const preview = t => {
    const c = A.ensure(); if (!c) return
    const pat = makePattern(t.seed), t0 = c.currentTime + 0.05, spb = 60 / t.bpm / 4
    for (let i = 0; i < 16; i++) for (const k of ['kick', 'hat', 'bass', 'lead'])
      if (pat[k][i]) A.voice(c, c.destination, k, t0 + i * spb, k === 'bass' ? { hz: 110 } : k === 'lead' ? { hz: 440 } : {})
    toast(`«${t.name}» · ${t.artist} · ${t.bpm} BPM`)
  }

  return (
    <div className="page-in charts">
      <header className="env-head">
        <div><span className="env-k">чарты · неделя 50</span><h1 className="env-t">Что слушают прямо сейчас</h1></div>
        <div className="env-tools">
          <label className="search"><Icon n="search" s={16} /><input className="inp" placeholder="Трек или автор" value={q} onChange={e => setQ(e.target.value)} /></label>
        </div>
      </header>

      <div className="podium">
        {chart.slice(0, 3).map((t, i) => (
          <article key={t.id} className={cx('pod', 'p' + i)} style={{ '--kc': `var(${t.color})` }}>
            <span className="pod-n mono">{i + 1}</span>
            <Avatar name={t.artist} color={t.color} size={44} />
            <div className="pod-i"><b>{t.name}</b><span className="sub">{t.artist}</span></div>
            <span className="mono pod-p">{fmt(t.plays)}</span>
            <Btn size="sm" kind="gh" icon="play" title="Прослушать" onClick={() => preview(t)} />
          </article>
        ))}
      </div>

      <div className="charts-grid">
        <Panel title="Жанры за неделю" className="genrepanel">
          <svg viewBox="0 0 420 210" className="bars" role="img" aria-label="Прослушивания по жанрам">
            {GENRES.map((g, i) => {
              const h = (g.plays / max) * 140, x = 14 + i * 57
              return (
                <g key={g.id} className="bar" style={{ '--kc': `var(${g.c})` }} onClick={() => setGenre(genre === g.id ? '' : g.id)}>
                  <rect x={x} y={170 - h} width="38" height={h} rx="5" fill={`var(${g.c})`} opacity={genre && genre !== g.id ? 0.3 : 0.92} />
                  <rect x={x} y={170 - h} width="38" height={Math.min(10, h)} rx="5" fill="var(--hi)" />
                  <text x={x + 19} y={164 - h} textAnchor="middle" className="bar-v">{fmt(g.plays)}</text>
                  <text x={x + 19} y={188} textAnchor="middle" className="bar-l">{g.name}</text>
                </g>
              )
            })}
            <line x1="8" y1="170" x2="412" y2="170" stroke="var(--line)" />
          </svg>
          <p className="hint">Клик по столбцу фильтрует таблицу. Цвет и подпись дублируют друг друга.</p>
        </Panel>

        <Panel title={`Таблица · ${rows.length} записей`} right={genre && <button className="chip on" onClick={() => setGenre('')}>{GENRES.find(g => g.id === genre).name} ✕</button>} pad={false}>
          <div className="tablewrap">
            <table className="table">
              <thead><tr><th>#</th>{th('name', 'Трек')}{th('plays', 'Прослуш.')}{th('likes', 'Любовь')}{th('delta', 'Δ')}{th('bpm', 'BPM')}<th>Тренд</th><th /></tr></thead>
              <tbody>
                {rows.map((t, i) => (
                  <tr key={t.id}>
                    <td className="mono num">{i + 1}</td>
                    <td><div className="tcell"><Avatar name={t.artist} color={t.color} size={30} /><div><b>{t.name}</b><span className="sub">{t.artist}</span></div></div></td>
                    <td className="mono">{fmt(t.plays)}</td>
                    <td className="mono">{fmt(t.likes)}</td>
                    <td className={cx('mono', 'delta', t.delta > 0 && 'up', t.delta < 0 && 'down')}>{t.delta > 0 ? '+' : ''}{t.delta}</td>
                    <td className="mono">{t.bpm}</td>
                    <td><svg viewBox="0 0 70 22" className="spark"><polyline points={t.week.map((v, k) => `${k * 10},${22 - v / 5}`).join(' ')} fill="none" stroke={`var(${t.color})`} strokeWidth="1.6" /></svg></td>
                    <td><Btn size="sm" kind="gh" icon="play" title="Прослушать" onClick={() => preview(t)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 && <div className="empty">По этому фильтру ничего нет.</div>}
          </div>
        </Panel>
      </div>
    </div>
  )
}