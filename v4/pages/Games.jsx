import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDB, set, get, me, TR, dn, uid, pattern, rng, cl, cx, ago } from '../lib/core'
import { RUN_THEMES, SIZES, makeRunner, runnerHold, advanceRunner, runMode as rmOf } from '../lib/run'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Panel, Tabs, Sel, Search, Empty, ULink, Slider, toast, modal } from '../lib/ui'

const LANES = [{ k: 'd', c: '--c1', hz: 330 }, { k: 'f', c: '--c2', hz: 392 }, { k: 'j', c: '--c3', hz: 494 }, { k: 'k', c: '--c4', hz: 587 }]
export const DIFF = { easy: { n: 'Легко', d: 0.34, tr: 2.2 }, norm: { n: 'Норма', d: 0.58, tr: 1.75 }, hard: { n: 'Хард', d: 0.82, tr: 1.3 } }
const COUNT_SEC = 2.4
const GRACE_SEC = 1.2

export default function Games() {
  const [tab, setTab] = useState('shop')
  return <div className="pin">
    <header className="eh"><div><span className="ek">игровой зал</span><h1 className="et">Играй под музыку сети</h1></div></header>
    <Tabs items={[['shop', 'Витрина'], ['rhythm', 'Ритм-реактор'], ['run', 'Резонанс-бег']]} value={tab} onChange={k => { A.stop(); setTab(k) }} />
    {tab === 'shop' && <Showcase go={setTab} />}
    {tab === 'rhythm' && <Rhythm />}
    {tab === 'run' && <Run />}
  </div>
}

function Showcase({ go }) {
  const S = useDB()
  return <>
    <div className="showcase">
      <article className="panel gcard" style={{ '--kc': 'var(--c3)' }}>
        <div className="gart r">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ '--d': (i * 0.08) + 's', height: (20 + (i * 37 % 60)) + '%' }} />)}</div>
        <h3>Ритм-реактор</h3>
        <p>Четыре полосы, любой бит сообщества. Отсчёт 3-2-1, пауза тишины, затем музыка и ноты стартуют вместе. Финиш — чуть дальше последней ноты, рекорды по каждой карте.</p>
        <div className="gm"><span className="tag">ритм</span><span className="tag">3 сложности</span><span className="tag">рекорды</span></div>
        <Btn kind="pri" icon="play" onClick={() => go('rhythm')}>Выбрать бит и играть</Btn>
      </article>
      <article className="panel gcard" style={{ '--kc': 'var(--c5)' }}>
        <div className="gart d"><i className="gr" /><i className="cu" /><i className="sp" style={{ left: 150 }} /><i className="sp" style={{ left: 230 }} /></div>
        <h3>Резонанс-бег</h3>
        <p>Платформер в духе Geometry Dash: препятствия на долях трека, редактор с плейтестом, режимы оформления, два размера куба и уровни сообщества.</p>
        <div className="gm"><span className="tag">{S.levels.length} уровней</span><span className="tag">3 режима</span><span className="tag">2 размера куба</span></div>
        <Btn kind="pri" icon="play" onClick={() => go('run')}>Играть и создать уровень</Btn>
      </article>
    </div>
    <Panel title="Что можно добавить дальше">
      <div className="rules">
        <p className="hint"><b>Спектр-раннер:</b> уровень генерируется из реального спектра трека — препятствия растут из частотных полос.</p>
        <p className="hint"><b>Бит-баттл:</b> два игрока по очереди собирают 8-шаговую петлю, сеть голосует за грув.</p>
        <p className="hint"><b>Угадай BPM / жанр:</b> викторина по коротким превью треков сообщества с общей таблицей лидеров.</p>
        <p className="hint"><b>Караоке-скор:</b> микрофон сравнивает высоту голоса с мелодией и рисует точность в реальном времени.</p>
      </div>
    </Panel>
  </>
}

function buildChart(tr, diff) {
  const p = pattern(tr), r = rng(tr.seed + 9), out = [], d = DIFF[diff].d
  for (let i = 0; i < tr.bars * 16; i++) {
    const t = i / 4
    if (p.kick[i] && r() < d) out.push({ lane: 0, t })
    if (p.snare[i] && r() < d) out.push({ lane: 1, t })
    if (p.hat[i] && r() < d * 0.7) out.push({ lane: 2, t })
    if (p.lead[i] && r() < d) out.push({ lane: 3, t })
  }
  if (!out.length) for (let i = 2; i < tr.bars * 16; i += 4) out.push({ lane: (i / 4) % 4, t: i / 4 })
  return out.sort((a, b) => a.t - b.t).map(n => ({ ...n, hit: false, miss: false }))
}

function pushRecord(trackId, mode, score, acc) {
  const u = me(); if (!u) return
  set(s => ({ ...s, records: [...(s.records || []), { id: uid('rec'), trackId, mode, userId: u.id, score, acc, at: Date.now() }].slice(-400) }))
}
function RecordsTable({ trackId }) {
  const S = useDB()
  const [mode, setMode] = useState('norm')
  const rows = (S.records || []).filter(r => r.trackId === trackId && r.mode === mode).sort((a, b) => b.score - a.score).slice(0, 10)
  return <div>
    <Tabs items={Object.entries(DIFF).map(([k, v]) => [k, v.n])} value={mode} onChange={setMode} />
    <div className="tw" style={{ maxHeight: 320, marginTop: 12 }}>
      <table className="table">
        <thead><tr><th>#</th><th>Игрок</th><th>Очки</th><th>Точность</th><th>Когда</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.id}>
          <td className="mono">{i + 1}</td><td><ULink id={r.userId} size={26} /></td>
          <td className="mono"><b>{r.score}</b></td><td className="mono">{r.acc}%</td><td className="sub mono">{ago(r.at)}</td>
        </tr>)}</tbody>
      </table>
      {!rows.length && <Empty text="Рекордов пока нет — станьте первым." />}
    </div>
  </div>
}

function Rhythm() {
  const S = useDB()
  const [trId, setTrId] = useState(S.tracks[0]?.id || '')
  const [diff, setDiff] = useState('norm')
  const [noteSpeed, setNoteSpeed] = useState(() => (get().ui.noteSpeed ?? 1.75))
  const [tq, setTq] = useState('')
  const [state, setState] = useState('idle')
  const [count, setCount] = useState(3)
  const [hud, setHud] = useState({ score: 0, combo: 0, max: 0, acc: 100, hp: 100 })
  const [best, setBest] = useState({})
  const cv = useRef(null), G = useRef(null), timers = useRef([])
  const tr = TR(trId)
  const filtered = S.tracks.filter(t => (t.name + ' ' + dn(t.ownerId)).toLowerCase().includes(tq.toLowerCase()))
  const trOpts = (filtered.length ? filtered : S.tracks).map(t => [t.id, t.name + ' · ' + dn(t.ownerId) + ' · ' + t.bpm + ' BPM'])

  const clearTimers = () => { timers.current.forEach(t => clearTimeout(t)); timers.current = [] }

  const hit = lane => {
    const g = G.current
    if (!g || g.state !== 'play' || !g.audioOn) return
    let bn = null, bd = 1
    for (const n of g.notes) {
      if (n.lane !== lane || n.hit || n.miss) continue
      const d = Math.abs(n.t - g.beat)
      if (d < 0.22 && d < bd) { bn = n; bd = d }
    }
    if (!bn) { g.combo = 0; g.hp = Math.max(0, g.hp - 3); g.judge = 'МИМО'; g.jt = 0.35; A.blip(150, 0.07, 'sawtooth', 0.05); return }
    bn.hit = true; g.hits++; g.judged++
    const pts = bd < 0.06 ? 300 : bd < 0.13 ? 200 : 100
    g.judge = bd < 0.06 ? 'ТОЧНО' : bd < 0.13 ? 'ХОРОШО' : 'ПОЧТИ'
    g.jt = 0.4; g.combo++; g.max = Math.max(g.max, g.combo)
    g.score += pts + g.combo * 4; g.hp = Math.min(100, g.hp + 1.5)
    A.blip(LANES[lane].hz, 0.08, 'triangle', 0.1)
    const r = cv.current.getBoundingClientRect()
    for (let i = 0; i < 14; i++) g.fx.push({ x: (lane + 0.5) * r.width / 4, y: r.height - 82, vx: (Math.random() - 0.5) * 250, vy: -Math.random() * 290, life: 0, max: 0.5 + Math.random() * 0.4, c: LANES[lane].c })
  }

  const endRun = win => {
    const g = G.current
    if (!g || g.state !== 'play') return
    g.state = 'done'
    clearTimers(); A.stop()
    const acc = g.judged ? Math.round(g.hits / g.judged * 100) : 100
    setHud({ score: g.score, combo: g.combo, max: g.max, acc, hp: Math.max(0, Math.round(g.hp)) })
    setState(win ? 'win' : 'lose')
    setBest(b => ({ ...b, [diff + trId]: Math.max(b[diff + trId] || 0, g.score) }))
    pushRecord(trId, diff, g.score, acc)
  }

  const reset = () => { clearTimers(); G.current = null; A.stop(); setState('idle'); setHud({ score: 0, combo: 0, max: 0, acc: 100, hp: 100 }) }

  const begin = () => {
    if (!tr) return
    clearTimers()
    const spb = 60 / tr.bpm
    const notes = buildChart(tr, diff)
    const t0 = notes.length ? notes[0].t : 0
    const travelBeats = noteSpeed / spb
    const K = t0 - travelBeats * 0.75
    G.current = { notes, K, beat: K, spb, travel: noteSpeed, state: 'count', audioOn: false, audioEnded: false, endAt: 0,
      score: 0, combo: 0, max: 0, hp: 100, hits: 0, judged: 0, fx: [], judge: '', jt: 0 }
    setCount(3); setState('count')
    ;[0.8, 1.6, 2.4].forEach((s, i) => timers.current.push(setTimeout(() => { setCount(3 - (i + 1)); A.blip(520, 0.1, 'triangle', 0.09) }, s * 1000)))
    timers.current.push(setTimeout(() => {
      const g = G.current
      if (!g || g.state !== 'count') return
      g.state = 'play'; setState('play')
      A.blip(880, 0.14, 'triangle', 0.11)
      timers.current.push(setTimeout(() => {
        const g2 = G.current
        if (!g2 || g2.state !== 'play') return
        g2.audioOn = true
        A.playTrack(tr, { loop: false, onEnd: () => { if (G.current) { G.current.audioEnded = true; if (!G.current.endAt) G.current.endAt = performance.now() } } })
      }, GRACE_SEC * 1000))
    }, COUNT_SEC * 1000))
  }

  useEffect(() => {
    const k = e => {
      const i = LANES.findIndex(l => l.k === e.key.toLowerCase())
      if (i >= 0) { e.preventDefault(); hit(i) }
      if (e.key === 'Escape') reset()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  useEffect(() => () => { clearTimers(); A.stop() }, [])

  useEffect(() => onTick((t, dt) => {
    const el = cv.current; if (!el) return
    const dpr = Math.min(2, window.devicePixelRatio || 1), r = el.getBoundingClientRect()
    if (el.width !== Math.round(r.width * dpr)) { el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr) }
    const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const W = r.width, H = r.height, cs = getComputedStyle(el)
    g.clearRect(0, 0, W, H)
    const hitY = H - 82, lw = W / 4
    for (let i = 0; i < 4; i++) {
      const c = cs.getPropertyValue(LANES[i].c).trim()
      g.fillStyle = c; g.globalAlpha = 0.05; g.fillRect(i * lw, 0, lw, H)
      g.globalAlpha = 0.22; g.strokeStyle = c; g.lineWidth = 1; g.beginPath(); g.moveTo(i * lw, 0); g.lineTo(i * lw, H); g.stroke()
      g.globalAlpha = 0.9; g.fillStyle = c; g.fillRect(i * lw + 6, hitY, lw - 12, 3)
      g.globalAlpha = 0.55; g.font = '600 13px JetBrains Mono, monospace'
      g.fillText(LANES[i].k.toUpperCase(), i * lw + lw / 2 - 4, H - 24)
    }
    g.globalAlpha = 1
    const G2 = G.current
    if (!G2 || !tr) return
    if (G2.state === 'play' && G2.audioOn && !G2.audioEnded) G2.beat = A.pos() / G2.spb + G2.K
    G2.jt = Math.max(0, G2.jt - dt)
    const pps = (hitY + 60) / G2.travel
    for (const n of G2.notes) {
      if (n.hit) continue
      if (!n.miss && G2.state === 'play' && G2.audioOn && !G2.audioEnded && G2.beat > n.t + 0.22) { n.miss = true; G2.combo = 0; G2.hp -= 7; G2.judged++; G2.judge = 'ПРОПУСК'; G2.jt = 0.3 }
      const y = hitY - (n.t - G2.beat) * pps
      if (y < -50 || y > H + 30) continue
      const c = cs.getPropertyValue(LANES[n.lane].c).trim()
      g.fillStyle = n.miss ? cs.getPropertyValue('--tx3').trim() : c
      g.globalAlpha = G2.state === 'count' ? 0.45 : (n.miss ? 0.3 : 1)
      g.shadowBlur = (n.miss || G2.state === 'count') ? 0 : 12
      g.shadowColor = c
      g.beginPath(); g.roundRect(n.lane * lw + 10, y - 9, lw - 20, 18, 6); g.fill(); g.shadowBlur = 0
    }
    g.globalAlpha = 1
    for (let i = G2.fx.length - 1; i >= 0; i--) {
      const p = G2.fx[i]; p.life += dt
      if (p.life > p.max) { G2.fx.splice(i, 1); continue }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt
      g.globalAlpha = 1 - p.life / p.max; g.fillStyle = cs.getPropertyValue(p.c).trim(); g.fillRect(p.x, p.y, 3, 3)
    }
    g.globalAlpha = 1
    if (G2.state === 'play' && G2.jt > 0) {
      g.font = '800 25px Unbounded, sans-serif'; g.textAlign = 'center'
      g.fillStyle = cs.getPropertyValue(G2.judge === 'ТОЧНО' ? '--c3' : (G2.judge === 'ПРОПУСК' || G2.judge === 'МИМО') ? '--bad' : '--c2').trim()
      g.globalAlpha = Math.min(1, G2.jt * 3); g.fillText(G2.judge, W / 2, H * 0.32); g.textAlign = 'left'; g.globalAlpha = 1
    }
    if (G2.state === 'play' && !G2.audioOn) {
      g.font = '700 14px Unbounded, sans-serif'; g.textAlign = 'center'
      g.fillStyle = cs.getPropertyValue('--tx3').trim()
      g.fillText('тишина… музыка и ноты стартуют вместе', W / 2, 30); g.textAlign = 'left'
    }
    setHud({ score: G2.score, combo: G2.combo, max: G2.max, acc: G2.judged ? Math.round(G2.hits / G2.judged * 100) : 100, hp: Math.max(0, Math.round(G2.hp)) })
    const last = G2.notes[G2.notes.length - 1]
    if (G2.state === 'play' && last) {
      if (G2.hp <= 0) endRun(false)
      else if (G2.endAt && performance.now() - G2.endAt > 800) endRun(true)
      else if (G2.audioOn && !G2.audioEnded && G2.beat > last.t + 2.5) endRun(true)
    }
  }), [trId, diff, noteSpeed])

  const grade = hud.acc >= 95 ? 'S' : hud.acc >= 85 ? 'A' : hud.acc >= 70 ? 'B' : 'C'
  const openRecords = () => modal('Рекорды карты: ' + (tr ? tr.name : ''), () => <RecordsTable trackId={trId} />, true)

  return <div className="ggrid">
    <Panel title="Ритм-реактор" right={<span className="tag">D F J K или тап</span>}>
      <div className="rtop">
        <Search ph="Трек или автор" value={tq} onInput={setTq} />
        <Sel value={trId} onChange={v => { setTrId(v); reset() }} opts={trOpts} />
        {Object.entries(DIFF).map(([k, v]) => <button key={k} className={cx('chip', diff === k && 'on')} onClick={() => { A.click(); setDiff(k); reset() }}>{v.n}</button>)}
        <Slider label="Скорость нот" value={noteSpeed} min={0.8} max={3} step={0.05} unit=" с" w={130}
          onChange={v => { setNoteSpeed(v); set(s => ({ ...s, ui: { ...s.ui, noteSpeed: v } })); reset() }} />
        <Btn icon="charts" kind="gh" size="sm" onClick={openRecords}>Рекорды</Btn>
        <div className="grow" /><span className="mono sub">Лучший: {best[diff + trId] || 0}</span>
      </div>
      <div className="rhud">
        <div><span>Очки</span><b className="mono">{hud.score}</b></div>
        <div><span>Комбо</span><b className="mono">×{hud.combo}</b></div>
        <div><span>Точность</span><b className="mono">{hud.acc}%</b></div>
        <div className="rhp"><span>Заряд</span><div className="meter"><i style={{ width: hud.hp + '%' }} /></div></div>
      </div>
      <div className="rstage">
        <canvas ref={cv} className="rcv" onPointerDown={e => { const r = e.currentTarget.getBoundingClientRect(); hit(Math.floor((e.clientX - r.left) / (r.width / 4))) }} />
        {state !== 'play' && <div className={cx('rover', state === 'count' && 'soft')}>
          {state === 'count' && <><div className="count">{count > 0 ? count : 'GO'}</div><p>Ноты уже на экране — приготовьтесь</p></>}
          {state === 'idle' && <><h3>Попадай в ноты на линии</h3><p>После отсчёта 3-2-1 идёт пауза тишины, затем музыка и первые ноты приходят одновременно. Заезд заканчивается чуть дальше последней ноты.</p><Btn kind="pri" icon="play" onClick={begin}>Начать заезд</Btn></>}
          {state === 'win' && <><span className="grade">{grade}</span><h3>Заезд пройден</h3><p>{hud.score} очков · комбо ×{hud.max} · точность {hud.acc}%</p>
            <div className="chips"><Btn kind="pri" icon="reset" onClick={begin}>Ещё раз</Btn><Btn kind="gh" icon="charts" onClick={openRecords}>Таблица рекордов</Btn></div></>}
          {state === 'lose' && <><span className="grade bad">C</span><h3>Заряд кончился</h3><p>{hud.score} очков · точность {hud.acc}%</p><Btn kind="pri" icon="reset" onClick={begin}>Заново</Btn></>}
        </div>}
      </div>
      <div className="rkeys">{LANES.map((l, i) => <button key={l.k} className="rkey" style={{ '--kc': `var(${l.c})` }} onPointerDown={() => hit(i)}>{l.k.toUpperCase()}</button>)}</div>
    </Panel>
    <Panel title="Правила и рекорды">
      <div className="rules">
        <p><b>ТОЧНО</b> — ±60 мс, 300 очков и рост комбо.</p>
        <p><b>ХОРОШО</b> — ±130 мс, 200 очков.</p>
        <p><b>ПОЧТИ</b> — ±220 мс, 100 очков.</p>
        <p>Промах снимает 7 заряда, пустое нажатие — 3. Промахи считаются только после старта музыки.</p>
        <p className="hint">Рекорды хранятся по каждой карте (трек + сложность) и видны всем участникам сети.</p>
      </div>
    </Panel>
  </div>
}

export function drawRun(g, W, H, cs, p, cam, t, shake, theme) {
  const th = theme || RUN_THEMES.classic
  const C = k => cs.getPropertyValue(k).trim()
  const ground = H - 54
  const grd = g.createLinearGradient(0, 0, 0, H)
  grd.addColorStop(0, C(th.bg0)); grd.addColorStop(1, C(th.bg1))
  g.fillStyle = grd; g.fillRect(0, 0, W, H)
  g.strokeStyle = C(th.grid); g.globalAlpha = 0.3
  for (let b = Math.floor(cam / 190); b < cam / 190 + W / 190 + 2; b++) { const x = b * 190 - cam; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ground); g.stroke() }
  g.globalAlpha = 1
  g.fillStyle = C(th.ground); g.globalAlpha = 0.18; g.fillRect(0, ground, W, H - ground); g.globalAlpha = 1
  g.strokeStyle = C(th.ground); g.lineWidth = 2; g.beginPath(); g.moveTo(0, ground); g.lineTo(W, ground); g.stroke()
  const fsx = p.finishX - cam
  if (fsx > -20 && fsx < W + 40) {
    g.strokeStyle = C(th.player); g.lineWidth = 3; g.setLineDash([8, 6])
    g.beginPath(); g.moveTo(fsx, 0); g.lineTo(fsx, ground); g.stroke(); g.setLineDash([])
    g.fillStyle = C(th.player); g.font = '700 11px JetBrains Mono, monospace'; g.fillText('ФИНИШ', fsx + 6, 20)
  }
  for (const o of p.objects) {
    const x = o.x - cam; if (x < -90 || x > W + 90) continue
    const oy = ground - o.y
    const col = C(o.type === 'spike' || o.type === 'saw' ? th.spike : o.type === 'platform' ? th.ground : o.type === 'spring' ? '--c2' : o.type === 'portal' ? '--c5' : th.block)
    g.fillStyle = col; g.shadowBlur = th.glow; g.shadowColor = col
    if (o.type === 'saw') {
      g.save(); g.translate(x + o.w / 2, oy - o.h / 2); g.rotate(t / 300); g.beginPath()
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; g.lineTo(Math.cos(a) * (i % 2 ? o.w * 0.24 : o.w * 0.5), Math.sin(a) * (i % 2 ? o.w * 0.24 : o.w * 0.5)) }
      g.closePath(); g.fill(); g.restore()
    } else if (o.type === 'spike') { g.beginPath(); g.moveTo(x, oy); g.lineTo(x + o.w / 2, oy - o.h); g.lineTo(x + o.w, oy); g.closePath(); g.fill() }
    else if (o.type === 'portal') { g.globalAlpha = 0.45; g.fillRect(x, oy - o.h, o.w, o.h); g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(x, oy - o.h, o.w, o.h) }
    else { g.beginPath(); g.roundRect(x, oy - o.h, o.w, o.h, 5); g.fill(); if (o.type === 'spring') { g.fillStyle = C('--tx'); g.fillRect(x + 4, oy - o.h - 3, o.w - 8, 3) } }
    g.shadowBlur = 0
  }
  for (const tr of p.trail) { const a = Math.max(0, 1 - tr.life * 3.2); if (a <= 0) continue; g.globalAlpha = a * 0.28; g.fillStyle = C(th.player); g.fillRect(tr.x - cam - 2, ground - tr.y - p.ph + 4, p.pw - 8, p.ph - 8) }
  g.globalAlpha = 1
  const sx = 130 + (Math.random() - 0.5) * shake * 9, sy = ground - p.y - p.ph + (Math.random() - 0.5) * shake * 9
  g.save(); g.translate(sx + p.pw / 2, sy + p.ph / 2); g.rotate(p.rot)
  g.fillStyle = C(p.dead ? '--bad' : th.player); g.shadowBlur = th.glow; g.shadowColor = g.fillStyle
  g.beginPath(); g.roundRect(-p.pw / 2, -p.ph / 2, p.pw, p.ph, 6); g.fill(); g.shadowBlur = 0
  g.fillStyle = C('--bg')
  g.fillRect(-p.pw * 0.27, -p.ph * 0.2, p.pw * 0.17, p.pw * 0.17)
  g.fillRect(p.pw * 0.13, -p.ph * 0.2, p.pw * 0.17, p.pw * 0.17)
  g.restore()
}

function Run() {
  const S = useDB(), u = me(), nav = useNavigate()
  const [lvId, setLvId] = useState(S.levels[0]?.id || '')
  const [state, setState] = useState('idle')
  const [hud, setHud] = useState({ score: 0, prog: 0, att: 0 })
  const [qName, setQName] = useState(''), [qAuthor, setQAuthor] = useState('')
  const [filt, setFilt] = useState('all'), [sort, setSort] = useState('pop')
  const [sizeKey, setSizeKey] = useState(() => (get().ui.runSize || 'normal'))
  const [modeKey, setModeKey] = useState(() => (get().ui.runMode || 'classic'))
  const cv = useRef(null), P = useRef(null), shake = useRef(0), att = useRef(0), idle = useRef(null)
  const lv = S.levels.find(l => l.id === lvId)
  const tr = lv ? TR(lv.trackId) : null
  const theme = rmOf(modeKey)

  useEffect(() => { idle.current = makeRunner(lv ? lv.objects : [], tr ? tr.bpm : 120, { size: sizeKey, mode: modeKey, modeTempo: theme.tempo }) }, [lvId, sizeKey, modeKey])

  const begin = () => {
    if (!lv) return
    att.current += 1
    P.current = makeRunner(lv.objects, tr ? tr.bpm : 120, { size: sizeKey, mode: modeKey, modeTempo: theme.tempo })
    shake.current = 0
    setHud({ score: 0, prog: 0, att: att.current }); setState('play')
    set(s => ({ ...s, levels: s.levels.map(l => l.id === lv.id ? { ...l, plays: l.plays + 1 } : l) }))
    if (tr) A.playTrack(tr, { loop: true })
  }
  const stopRun = (won, p) => {
    A.stop(); setState(won ? 'win' : 'lose'); shake.current = won ? 0 : 1
    set(s => ({ ...s, levels: s.levels.map(l => l.id === lv.id ? { ...l, best: { ...l.best, [u.id]: Math.max(p.score, l.best[u.id] || 0) } } : l) }))
  }
  const pick = id => { A.stop(); P.current = null; setState('idle'); setLvId(id); setHud({ score: 0, prog: 0, att: 0 }); att.current = 0 }

  useEffect(() => {
    const down = e => {
      if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault()
        if (P.current && !P.current.dead && !P.current.won) runnerHold(P.current, true)
        else begin()
      }
      if (e.key === 'r' || e.key === 'R') { e.preventDefault(); begin() }
    }
    const up = e => { if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { if (P.current) runnerHold(P.current, false) } }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [lvId])
  useEffect(() => () => A.stop(), [])

  useEffect(() => onTick((t, dt) => {
    const el = cv.current; if (!el) return
    const dpr = Math.min(2, window.devicePixelRatio || 1), r = el.getBoundingClientRect()
    if (el.width !== Math.round(r.width * dpr)) { el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr) }
    const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
    const W = r.width, H = r.height, cs = getComputedStyle(el)
    const p = P.current
    if (!p) { if (idle.current) drawRun(g, W, H, cs, idle.current, 0, t, 0, theme); return }
    if (!p.dead && !p.won) {
      const ev = advanceRunner(p, dt)
      if (ev.jumped) A.blip(520, 0.06, 'square', 0.075)
      if (ev.spring) A.blip(780, 0.1, 'triangle', 0.09)
      if (ev.portal) A.blip(980, 0.12, 'sine', 0.08)
      if (ev.landed) A.blip(240, 0.035, 'sine', 0.04)
      if (ev.died) { A.blip(120, 0.3, 'sawtooth', 0.1); stopRun(false, p) }
      else if (ev.won) { A.blip(880, 0.2, 'triangle', 0.1); stopRun(true, p) }
      setHud({ score: p.score, prog: cl(p.x / p.finishX * 100, 0, 100), att: att.current })
    }
    shake.current = Math.max(0, shake.current - dt * 3.4)
    drawRun(g, W, H, cs, p, Math.max(0, p.x - 130), t, shake.current, theme)
  }), [lvId, sizeKey, modeKey])

  let list = S.levels.filter(x =>
    (!qName || x.name.toLowerCase().includes(qName.toLowerCase())) &&
    (!qAuthor || dn(x.ownerId).toLowerCase().includes(qAuthor.toLowerCase())) &&
    (filt === 'all' || x.difficulty === filt))
  if (sort === 'pop') list = [...list].sort((a, b) => b.plays - a.plays)
  if (sort === 'new') list = [...list].sort((a, b) => b.createdAt - a.createdAt)
  if (sort === 'likes') list = [...list].sort((a, b) => b.likes.length - a.likes.length)

  return <div className="ggrid">
    <Panel title={'Резонанс-бег · ' + theme.name} right={<span className="tag">удерживай Space / палец</span>}>
      <div className="rtop">
        <Sel value={lvId} onChange={pick} opts={S.levels.map(l => [l.id, l.name + ' · ' + dn(l.ownerId)])} />
        {tr && <span className="tag">{tr.name} · {tr.bpm} BPM</span>}
        <Sel value={sizeKey} onChange={v => { setSizeKey(v); set(s => ({ ...s, ui: { ...s.ui, runSize: v } })); pick(lvId) }} opts={Object.entries(SIZES).map(([k, v]) => [k, 'Куб: ' + v.label])} />
        <Sel value={modeKey} onChange={v => { setModeKey(v); set(s => ({ ...s, ui: { ...s.ui, runMode: v } })); pick(lvId) }} opts={Object.entries(RUN_THEMES).map(([k, v]) => [k, 'Режим: ' + v.name])} />
        <div className="grow" />
        <Btn kind="pri" size="sm" icon="plus" onClick={() => nav('/editor')}>Создать уровень</Btn>
      </div>
      <div className="rhud">
        <div><span>Очки</span><b className="mono">{hud.score}</b></div>
        <div className="rhp"><span>Прогресс</span><div className="meter"><i style={{ width: hud.prog + '%' }} /></div></div>
        <div><span>Попытка</span><b className="mono">{hud.att}</b></div>
        <div><span>Рекорд</span><b className="mono">{lv ? (lv.best[u.id] || 0) : 0}</b></div>
      </div>
      <div className="rstage run" style={{ '--kc': `var(${theme.player})` }}>
        <canvas ref={cv} className="rcv"
          onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); if (P.current && !P.current.dead && !P.current.won) runnerHold(P.current, true); else begin() }}
          onPointerUp={() => { if (P.current) runnerHold(P.current, false) }}
          onPointerCancel={() => { if (P.current) runnerHold(P.current, false) }} />
        {state !== 'play' && <div className="rover">
          {state === 'idle' && <><h3>{lv ? lv.name : 'Выберите уровень'}</h3><p>Удерживайте прыжок — куб отталкивается при каждом касании опоры. Блоки и платформы безопасны сверху, шипы и пилы смертельны. Режим <b>{theme.name}</b> меняет скорость и визуал.</p><Btn kind="pri" icon="play" disabled={!lv} onClick={begin}>Старт</Btn></>}
          {state === 'win' && <><span className="grade">S</span><h3>Уровень пройден</h3><p>{hud.score} очков с бонусом за финиш</p><Btn kind="pri" icon="reset" onClick={begin}>Ещё раз</Btn></>}
          {state === 'lose' && <><span className="grade bad">×</span><h3>Столкновение</h3><p>{hud.score} очков · прогресс {Math.round(hud.prog)}%</p><Btn kind="pri" icon="reset" onClick={begin}>Заново · R</Btn></>}
        </div>}
      </div>
    </Panel>
    <Panel title="Уровни сообщества">
      <div className="lvfilters">
        <Search ph="Название уровня" value={qName} onInput={setQName} />
        <Search ph="Автор" value={qAuthor} onInput={setQAuthor} />
        <Sel value={filt} onChange={setFilt} opts={[['all', 'Все сложности'], ['easy', 'Легко'], ['norm', 'Норма'], ['hard', 'Хард']]} />
        <Sel value={sort} onChange={setSort} opts={[['pop', 'По популярности'], ['new', 'По дате'], ['likes', 'По любви']]} />
      </div>
      <div className="lvlist">
        {list.map(x => { const t = TR(x.trackId)
          return <div className="panel lvrow" key={x.id}>
            <div className="lvart">{x.objects.slice(0, 14).map((o, i) => <i key={o.id} className={o.type === 'saw' ? 'saw' : ''} style={{ left: (i / 14 * 100) + '%', bottom: cl(o.y / 4, 0, 30) + 'px' }} />)}</div>
            <div className="lvi"><b>{x.name}</b><ULink id={x.ownerId} size={20} /><span className="sub mono">{t ? t.name + ' · ' + t.bpm + ' BPM · ' : ''}{x.objects.length} объектов</span></div>
            <span className="tag">{DIFF[x.difficulty] ? DIFF[x.difficulty].n : 'Норма'}</span>
            <span className="mono sub">{x.plays} запусков</span>
            <Btn icon="heart" kind="gh" size="sm" on={x.likes.includes(u.id)} onClick={() => set(s => ({ ...s, levels: s.levels.map(y => y.id === x.id ? { ...y, likes: y.likes.includes(u.id) ? y.likes.filter(v => v !== u.id) : [...y.likes, u.id] } : y) }))}>{x.likes.length}</Btn>
            <Btn kind="pri" size="sm" icon="play" onClick={() => pick(x.id)}>Играть</Btn>
            {x.ownerId === u.id && <Btn icon="edit" kind="gh" size="sm" title="Редактировать" onClick={() => nav('/editor?id=' + x.id)} />}
          </div> })}
        {!list.length && <Empty text="Уровней по фильтру нет." />}
      </div>
    </Panel>
  </div>
}