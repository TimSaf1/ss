import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDB, me, dn, U, mk, pmk, ml, fmt, cl, refreshCharts, cx } from '../lib/core'
import A from '../lib/audio'
import { I, Btn, Panel, Tabs, Sel, Search, Empty, Av, Delta } from '../lib/ui'

const HUES = ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8']

function NameLink({ id }) {
  const nav = useNavigate()
  const u = U(id)
  if (!u) return <span className="dim">Неизвестный автор</span>
  return <button className="namelink" onClick={() => { A.click(); nav('/u/' + u.username) }}>{u.name}</button>
}

export default function Charts() {
  const S = useDB()
  const [tab, setTab] = useState('tracks')
  const [q, setQ] = useState('')
  const [genre, setGenre] = useState('')
  const [sort, setSort] = useState({ k: 'cur', dir: -1 })

  useEffect(() => {
    refreshCharts()
    const iv = setInterval(refreshCharts, 60000)
    return () => clearInterval(iv)
  }, [])

  const cm = mk()
  const pm = pmk()

  const rows = useMemo(() => S.tracks
    .map(t => ({
      ...t,
      cur: t.plays[cm] || 0,
      prev: t.plays[pm] || 0,
      pos: S.charts.rank[t.id] || 99,
      delta: (S.charts.prevRank[t.id] || 99) - (S.charts.rank[t.id] || 99)
    }))
    .filter(t => (!q || (t.name + dn(t.ownerId)).toLowerCase().includes(q.toLowerCase())) && (!genre || t.genre === genre))
    .sort((a, b) => (a[sort.k] > b[sort.k] ? 1 : -1) * sort.dir), [S.tracks, S.charts, q, genre, sort, cm, pm])

  const auth = useMemo(() => {
    const agg = {}
    S.tracks.forEach(t => {
      agg[t.ownerId] = agg[t.ownerId] || { id: t.ownerId, cur: 0, prev: 0, n: 0 }
      agg[t.ownerId].cur += t.plays[cm] || 0
      agg[t.ownerId].prev += t.plays[pm] || 0
      agg[t.ownerId].n++
    })
    const list = Object.values(agg).sort((a, b) => b.cur - a.cur)
    const prev = [...list].sort((a, b) => b.prev - a.prev)
    return list.map((a, i) => ({ ...a, delta: prev.findIndex(x => x.id === a.id) + 1 - (i + 1) }))
  }, [S.tracks, cm, pm])

  const gs = useMemo(() => {
    const m = {}
    S.tracks.forEach(t => {
      m[t.genre] = m[t.genre] || { cur: 0, prev: 0 }
      m[t.genre].cur += t.plays[cm] || 0
      m[t.genre].prev += t.plays[pm] || 0
    })
    return Object.entries(m).sort((a, b) => b[1].cur - a[1].cur).slice(0, 8)
  }, [S.tracks, cm, pm])

  const max = Math.max(1, ...gs.map(([, v]) => v.cur))
  const th = (k, l) => (
    <th>
      <button className={cx('th', sort.k === k && 'on')} onClick={() => { A.click(); setSort(s => ({ k, dir: s.k === k ? -s.dir : -1 })) }}>
        {l}<i className={cx('arrow', sort.k === k && sort.dir === 1 && 'up')} />
      </button>
    </th>
  )
  const playBtn = t => (
    <Btn icon={A.curTrack() === t.id && A.playing() ? 'pause' : 'play'} kind="gh" size="sm" title="Прослушать"
      onClick={() => (A.curTrack() === t.id && A.playing()) ? A.pause() : A.playTrack(t)} />
  )

  return (
    <div className="pin">
      <header className="eh">
        <div><span className="ek">чарты · {ml(cm)}</span><h1 className="et">Итоги месяца</h1></div>
        <div className="etools">
          <Search ph="Трек или автор" value={q} onInput={setQ} />
          <Sel value={genre} onChange={setGenre} opts={[['', 'Все жанры'], ...[...new Set(S.tracks.map(t => t.genre))].map(g => [g, g])]} />
          <Btn icon="reset" kind="gh" size="sm" onClick={() => refreshCharts()}>Пересчитать</Btn>
        </div>
      </header>
      <p className="hint">Сравнение с {ml(pm)}. Пересчёт происходит автоматически при смене месяца и каждую минуту.</p>
      <Tabs items={[['tracks', 'Топ треков'], ['authors', 'Топ авторов'], ['genres', 'Жанры']]} value={tab} onChange={setTab} />

      {tab === 'tracks' && (
        <>
          <div className="podium">
            {rows.slice(0, 3).map((t, i) => (
              <article key={t.id} className={cx('panel pod', i === 0 && 'p0')} style={{ '--kc': `var(${HUES[i]})` }}>
                <span className="podn mono">{i + 1}</span>
                <Av user={t.ownerId} size={42} />
                <div className="podi"><b>{t.name}</b><NameLink id={t.ownerId} /></div>
                <Delta v={t.delta} />
                <span className="mono dim">{fmt(t.cur)}</span>
                {playBtn(t)}
              </article>
            ))}
          </div>
          <Panel title={'Таблица · ' + rows.length} pad={false}>
            <div className="tw">
              <table className="table charttable">
                <colgroup>
                  <col style={{ width: 46 }} /><col style={{ width: 62 }} /><col />
                  <col style={{ width: 116 }} /><col style={{ width: 116 }} /><col style={{ width: 74 }} />
                  <col style={{ width: 90 }} /><col style={{ width: 56 }} />
                </colgroup>
                <thead>
                  <tr>
                    <th>#</th><th>Δ</th>{th('name', 'Трек')}{th('cur', ml(cm))}{th('prev', ml(pm))}{th('bpm', 'BPM')}
                    <th>Тренд</th><th aria-label="Прослушать" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t, i) => (
                    <tr key={t.id}>
                      <td className="mono num">{i + 1}</td>
                      <td><Delta v={t.delta} /></td>
                      <td>
                        <div className="tcell">
                          <Av user={t.ownerId} size={28} />
                          <div className="tcelltext"><b>{t.name}</b><NameLink id={t.ownerId} /></div>
                        </div>
                      </td>
                      <td className="mono">{fmt(t.cur)}</td>
                      <td className="mono dim">{fmt(t.prev)}</td>
                      <td className="mono">{t.bpm}</td>
                      <td>
                        <svg viewBox="0 0 66 24" className="spark" aria-hidden="true">
                          <polyline
                            points={[t.prev * 0.8, t.prev, (t.prev + t.cur) / 2, t.cur * 0.95, t.cur]
                              .map((v, j) => `${j * 16},${24 - cl(v / Math.max(t.prev, t.cur, 1) * 20, 0, 22)}`).join(' ')}
                            fill="none" stroke={`var(${HUES[i % 8]})`} strokeWidth="1.8" />
                        </svg>
                      </td>
                      <td>{playBtn(t)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!rows.length && <Empty text="По фильтру ничего нет." />}
            </div>
          </Panel>
        </>
      )}

      {tab === 'authors' && (
        <Panel title="Топ авторов месяца" pad={false}>
          <div className="tw">
            <table className="table charttable">
              <colgroup>
                <col style={{ width: 46 }} /><col style={{ width: 62 }} /><col />
                <col style={{ width: 84 }} /><col style={{ width: 116 }} /><col style={{ width: 116 }} /><col style={{ width: 90 }} />
              </colgroup>
              <thead>
                <tr><th>#</th><th>Δ</th><th>Автор</th><th>Треков</th><th>{ml(cm)}</th><th>{ml(pm)}</th><th>Рост</th></tr>
              </thead>
              <tbody>
                {auth.map((a, i) => (
                  <tr key={a.id}>
                    <td className="mono num">{i + 1}</td>
                    <td><Delta v={a.delta} /></td>
                    <td><div className="tcell"><Av user={a.id} size={30} /><div className="tcelltext"><NameLink id={a.id} /></div></div></td>
                    <td className="mono">{a.n}</td>
                    <td className="mono">{fmt(a.cur)}</td>
                    <td className="mono dim">{fmt(a.prev)}</td>
                    <td className="mono" style={{ color: a.cur >= a.prev ? 'var(--ok)' : 'var(--bad)' }}>
                      {(a.prev ? Math.round((a.cur - a.prev) / a.prev * 100) : 100)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === 'genres' && (
        <Panel title="Жанры: месяц к месяцу">
          <svg viewBox="0 0 640 250" className="bars" role="img" aria-label="Прослушивания по жанрам">
            {gs.map(([g, v], i) => {
              const x = 20 + i * 78
              const hh = v.cur / max * 150
              const hp = v.prev / max * 150
              return (
                <g key={g} className="bar" onClick={() => { setGenre(g); setTab('tracks') }}>
                  <rect x={x} y={180 - hp} width="24" height={hp} rx="4" fill="var(--ln2)" />
                  <rect x={x + 26} y={180 - hh} width="24" height={hh} rx="4" fill={`var(${HUES[i % 8]})`} />
                  <text x={x + 25} y={172 - Math.max(hh, hp)} textAnchor="middle" className="barv">{fmt(v.cur)}</text>
                  <text x={x + 25} y={198} textAnchor="middle" className="barl">{g.length > 12 ? g.slice(0, 11) + '…' : g}</text>
                  <text x={x + 25} y={214} textAnchor="middle" className="bard">
                    {v.prev ? (v.cur >= v.prev ? '▲' : '▼') + Math.abs(Math.round((v.cur - v.prev) / v.prev * 100)) + '%' : 'новое'}
                  </text>
                </g>
              )
            })}
            <line x1="12" y1="180" x2="628" y2="180" stroke="var(--ln)" />
            <rect x="470" y="14" width="12" height="12" rx="3" fill="var(--ln2)" />
            <text x="488" y="24" className="barl">{ml(pm)}</text>
            <rect x="556" y="14" width="12" height="12" rx="3" fill="var(--c1)" />
            <text x="574" y="24" className="barl">{ml(cm)}</text>
          </svg>
          <p className="hint">Клик по паре столбцов открывает таблицу треков этого жанра.</p>
        </Panel>
      )}
    </div>
  )
}
