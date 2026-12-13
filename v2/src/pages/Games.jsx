import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDB, set, me, TR, dn, pattern, rng, cl, cx } from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { makeRunner, runnerJump, runnerHold, advanceRunner, RUN } from '../lib/run'
import { I, Btn, Panel, Tabs, Sel, Search, Empty, ULink, toast } from '../lib/ui'

const LANES = [{ k: 'd', c: '--c1', hz: 330 }, { k: 'f', c: '--c2', hz: 392 }, { k: 'j', c: '--c3', hz: 494 }, { k: 'k', c: '--c4', hz: 587 }]
export const DIFF = { easy: { n: 'Легко', d: 0.34, tr: 2.2 }, norm: { n: 'Норма', d: 0.58, tr: 1.75 }, hard: { n: 'Хард', d: 0.82, tr: 1.3 } }

export default function Games() {
  const [tab, setTab] = useState('shop')
  return (
    <div className="pin">
      <header className="eh"><div><span className="ek">игровой зал</span><h1 className="et">Играй под музыку сети</h1></div></header>
      <Tabs items={[['shop', 'Витрина'], ['rhythm', 'Ритм-реактор'], ['run', 'Резонанс-бег']]} value={tab} onChange={k => { A.stop(); setTab(k) }} />
      {tab === 'shop' && <Showcase go={setTab} />}
      {tab === 'rhythm' && <Rhythm />}
      {tab === 'run' && <Run />}
    </div>
  )
}

function Showcase({ go }) {
  const S = useDB()
  return (
    <>
      <div className="showcase">
        <article className="panel gcard" style={{ '--kc': 'var(--c3)' }}>
          <div className="gart r">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ '--d': (i * 0.08) + 's', height: (20 + (i * 37 % 60)) + '%' }} />)}</div>
          <h3>Ритм-реактор</h3>
          <p>Четыре полосы, любой бит сообщества. Ноты строятся из реального паттерна трека, перед стартом — отсчёт 3-2-1-GO.</p>
          <div className="gm"><span className="tag">ритм</span><span className="tag">3 сложности</span><span className="tag">рекорды</span></div>
          <Btn kind="pri" icon="play" onClick={() => go('rhythm')}>Выбрать бит и играть</Btn>
        </article>
        <article className="panel gcard" style={{ '--kc': 'var(--c5)' }}>
          <div className="gart d"><i className="gr" /><i className="cu" /><i className="sp" style={{ left: 150 }} /><i className="sp" style={{ left: 230 }} /></div>
          <h3>Резонанс-бег</h3>
          <p>Платформер в духе Geometry Dash: препятствия стоят на долях трека. Уровни собирают сами пользователи, есть редактор с плейтестом.</p>
          <div className="gm"><span className="tag">платформер</span><span className="tag">{S.levels.length} уровней</span><span className="tag">редактор</span></div>
          <Btn kind="pri" icon="play" onClick={() => go('run')}>Играть и создать уровень</Btn>
        </article>
      </div>
      <Panel title="Как это работает">
        <div className="rules">
          <p className="hint">Ритм-реактор: D F J K или тап по полосе. ±60 мс — «ТОЧНО» (300), ±130 мс — «ХОРОШО» (200), ±220 мс — «ПОЧТИ» (100). Промах снимает заряд.</p>
          <p className="hint">Резонанс-бег: удерживайте Space или палец — куб прыгает автоматически при касании опоры. Блоки и платформы безопасны сверху, шипы и пилы смертельны, пружина подбрасывает, портал ускоряет.</p>
        </div>
      </Panel>
    </>
  )
}

/* ───────────────────────── ритм-реактор ───────────────────────── */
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

function Rhythm() {
  const S = useDB()
  const [trId, setTrId] = useState(S.tracks[0]?.id || '')
  const [diff, setDiff] = useState('norm')
  const [state, setState] = useState('idle')
  const [count, setCount] = useState(3)
  const [hud, setHud] = useState({ score: 0, combo: 0, max: 0, acc: 100, hp: 100 })
  const [best, setBest] = useState({})
  const cv = useRef(null), G = useRef(null), timer = useRef(0)
  const tr = TR(trId)

  const hit = lane => {
    const g = G.current
    if (!g || g.state !== 'play') return
    let bn = null, bd = 1
    for (const n of g.notes) {
      if (n.lane !== lane || n.hit || n.miss) continue
      const d = Math.abs(n.t - g.beat)
      if (d < 0.22 && d < bd) { bn = n; bd = d }
    }
    if (!bn) {
      g.combo = 0; g.hp = Math.max(0, g.hp - 3); g.judge = 'МИМО'; g.jt = 0.35
      A.blip(150, 0.07, 'sawtooth', 0.05); return
    }
    bn.hit = true; g.hits++; g.judged++
    const pts = bd < 0.06 ? 300 : bd < 0.13 ? 200 : 100
    g.judge = bd < 0.06 ? 'ТОЧНО' : bd < 0.13 ? 'ХОРОШО' : 'ПОЧТИ'
    g.jt = 0.4; g.combo++; g.max = Math.max(g.max, g.combo)
    g.score += pts + g.combo * 4; g.hp = Math.min(100, g.hp + 1.5)
    A.blip(LANES[lane].hz, 0.08, 'triangle', 0.1)
    const r = cv.current.getBoundingClientRect()
    for (let i = 0; i < 14; i++) {
      g.fx.push({
        x: (lane + 0.5) * r.width / 4, y: r.height - 82,
        vx: (Math.random() - 0.5) * 250, vy: -Math.random() * 290,
        life: 0, max: 0.5 + Math.random() * 0.4, c: LANES[lane].c
      })
    }
  }

  const endRun = win => {
    const g = G.current
    if (!g || g.state !== 'play') return
    g.state = 'done'
    clearInterval(timer.current); timer.current = 0
    A.stop()
    const acc = g.judged ? Math.round(g.hits / g.judged * 100) : 100
    setHud({ score: g.score, combo: g.combo, max: g.max, acc, hp: Math.max(0, Math.round(g.hp)) })
    setState(win ? 'win' : 'lose')
    setBest(b => ({ ...b, [diff + trId]: Math.max(b[diff + trId] || 0, g.score) }))
  }

  const begin = () => {
    if (!tr) return
    clearInterval(timer.current)
    G.current = null
    setCount(3); setState('count')
    let n = 3
    timer.current = setInterval(() => {
      n--
      A.blip(n > 0 ? 520 : 880, 0.12, 'triangle', 0.1)
      if (n > 0) { setCount(n); return }
      clearInterval(timer.current); timer.current = 0
      setCount(0)
      G.current = {
        notes: buildChart(tr, diff), beat: 0, score: 0, combo: 0, max: 0,
        hp: 100, hits: 0, judged: 0, fx: [], judge: '', jt: 0, state: 'play', travel: DIFF[diff].tr
      }
      setState('play')
      A.playTrack(tr, { loop: false, onEnd: () => endRun(true) })
    }, 800)
  }

  const reset = () => {
    clearInterval(timer.current); timer.current = 0
    G.current = null; A.stop(); setState('idle')
    setHud({ score: 0, combo: 0, max: 0, acc: 100, hp: 100 })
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

  useEffect(() => () => { clearInterval(timer.current); A.stop() }, [])

  useEffect(() => {
    return onTick((t, dt) => {
      const el = cv.current; if (!el) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const r = el.getBoundingClientRect()
      if (el.width !== Math.round(r.width * dpr)) { el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr) }
      const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
      const W = r.width, H = r.height, cs = getComputedStyle(el)
      g.clearRect(0, 0, W, H)
      const hitY = H - 82, lw = W / 4
      for (let i = 0; i < 4; i++) {
        const c = cs.getPropertyValue(LANES[i].c).trim()
        g.fillStyle = c; g.globalAlpha = 0.05; g.fillRect(i * lw, 0, lw, H)
        g.globalAlpha = 0.22; g.strokeStyle = c; g.lineWidth = 1
        g.beginPath(); g.moveTo(i * lw, 0); g.lineTo(i * lw, H); g.stroke()
        g.globalAlpha = 0.9; g.fillStyle = c; g.fillRect(i * lw + 6, hitY, lw - 12, 3)
        g.globalAlpha = 0.55; g.font = '600 13px JetBrains Mono, monospace'
        g.fillText(LANES[i].k.toUpperCase(), i * lw + lw / 2 - 4, H - 24)
      }
      g.globalAlpha = 1
      const G2 = G.current
      if (!G2 || G2.state !== 'play' || !tr) return
      G2.beat = A.pos() / (60 / tr.bpm)
      G2.jt = Math.max(0, G2.jt - dt)
      const pps = (hitY + 60) / (G2.travel * (60 / tr.bpm))
      for (const n of G2.notes) {
        if (n.hit) continue
        if (!n.miss && G2.beat > n.t + 0.22) { n.miss = true; G2.combo = 0; G2.hp -= 7; G2.judged++; G2.judge = 'ПРОПУСК'; G2.jt = 0.3 }
        const y = hitY - (n.t - G2.beat) * pps
        if (y < -50 || y > H + 30) continue
        const c = cs.getPropertyValue(LANES[n.lane].c).trim()
        g.fillStyle = n.miss ? cs.getPropertyValue('--tx3').trim() : c
        g.globalAlpha = n.miss ? 0.3 : 1
        g.shadowBlur = n.miss ? 0 : 12; g.shadowColor = c
        g.beginPath(); g.roundRect(n.lane * lw + 10, y - 9, lw - 20, 18, 6); g.fill(); g.shadowBlur = 0
      }
      g.globalAlpha = 1
      for (let i = G2.fx.length - 1; i >= 0; i--) {
        const p = G2.fx[i]; p.life += dt
        if (p.life > p.max) { G2.fx.splice(i, 1); continue }
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt
        g.globalAlpha = 1 - p.life / p.max
        g.fillStyle = cs.getPropertyValue(p.c).trim(); g.fillRect(p.x, p.y, 3, 3)
      }
      g.globalAlpha = 1
      if (G2.jt > 0) {
        g.font = '800 25px Unbounded, sans-serif'; g.textAlign = 'center'
        g.fillStyle = cs.getPropertyValue(G2.judge === 'ТОЧНО' ? '--c3' : (G2.judge === 'ПРОПУСК' || G2.judge === 'МИМО') ? '--bad' : '--c2').trim()
        g.globalAlpha = Math.min(1, G2.jt * 3)
        g.fillText(G2.judge, W / 2, H * 0.32)
        g.textAlign = 'left'; g.globalAlpha = 1
      }
      setHud({
        score: G2.score, combo: G2.combo, max: G2.max,
        acc: G2.judged ? Math.round(G2.hits / G2.judged * 100) : 100,
        hp: Math.max(0, Math.round(G2.hp))
      })
      const last = G2.notes[G2.notes.length - 1]
      if (G2.hp <= 0) endRun(false)
      else if (last && G2.beat > last.t + 1.2) endRun(true)
    })
  }, [trId, diff])

  const grade = hud.acc >= 95 ? 'S' : hud.acc >= 85 ? 'A' : hud.acc >= 70 ? 'B' : 'C'

  return (
    <div className="ggrid">
      <Panel title="Ритм-реактор" right={<span className="tag">D F J K или тап</span>}>
        <div className="rtop">
          <Sel value={trId} onChange={v => { setTrId(v); reset() }} opts={S.tracks.map(t => [t.id, t.name + ' · ' + dn(t.ownerId) + ' · ' + t.bpm + ' BPM'])} />
          {Object.entries(DIFF).map(([k, v]) => (
            <button key={k} className={cx('chip', diff === k && 'on')} onClick={() => { A.click(); setDiff(k); reset() }}>{v.n}</button>
          ))}
          <div className="grow" /><span className="mono sub">Рекорд: {best[diff + trId] || 0}</span>
        </div>
        <div className="rhud">
          <div><span>Очки</span><b className="mono">{hud.score}</b></div>
          <div><span>Комбо</span><b className="mono">×{hud.combo}</b></div>
          <div><span>Точность</span><b className="mono">{hud.acc}%</b></div>
          <div className="rhp"><span>Заряд</span><div className="meter"><i style={{ width: hud.hp + '%' }} /></div></div>
        </div>
        <div className="rstage">
          <canvas ref={cv} className="rcv" onPointerDown={e => { const r = e.currentTarget.getBoundingClientRect(); hit(Math.floor((e.clientX - r.left) / (r.width / 4))) }} />
          {state !== 'play' && (
            <div className="rover">
              {state === 'count' && <div className="count">{count > 0 ? count : 'GO'}</div>}
              {state === 'idle' && <><h3>Попадай в ноты на линии</h3><p>Ноты построены из паттерна выбранного трека: бочка, малый, хэт и лид — каждая на своей полосе.</p><Btn kind="pri" icon="play" onClick={begin}>Начать заезд</Btn></>}
              {state === 'win' && <><span className="grade">{grade}</span><h3>Заезд пройден</h3><p>{hud.score} очков · комбо ×{hud.max} · точность {hud.acc}%</p><Btn kind="pri" icon="reset" onClick={begin}>Ещё раз</Btn></>}
              {state === 'lose' && <><span className="grade bad">C</span><h3>Заряд кончился</h3><p>{hud.score} очков · точность {hud.acc}%</p><Btn kind="pri" icon="reset" onClick={begin}>Заново</Btn></>}
            </div>
          )}
        </div>
        <div className="rkeys">{LANES.map((l, i) => <button key={l.k} className="rkey" style={{ '--kc': `var(${l.c})` }} onPointerDown={() => hit(i)}>{l.k.toUpperCase()}</button>)}</div>
      </Panel>
      <Panel title="Правила">
        <div className="rules">
          <p><b>ТОЧНО</b> — ±60 мс, 300 очков и рост комбо.</p>
          <p><b>ХОРОШО</b> — ±130 мс, 200 очков.</p>
          <p><b>ПОЧТИ</b> — ±220 мс, 100 очков.</p>
          <p>Промах снимает 7 заряда, пустое нажатие — 3. Перед стартом идёт отсчёт 3-2-1-GO.</p>
          <p className="hint">Заезд завершается вместе с треком: звук останавливается, результат фиксируется, рекорд сохраняется.</p>
        </div>
      </Panel>
    </div>
  )
}

/* ───────────────────────── резонанс-бег ───────────────────────── */
export function drawRun(g, W, H, cs, p, cam, t, shake) {
  const ground = H - 54
  const grd = g.createLinearGradient(0, 0, 0, H)
  grd.addColorStop(0, cs.getPropertyValue('--bg2').trim())
  grd.addColorStop(1, cs.getPropertyValue('--ch2').trim())
  g.fillStyle = grd; g.fillRect(0, 0, W, H)

  g.strokeStyle = cs.getPropertyValue('--ln').trim(); g.globalAlpha = 0.3
  for (let b = Math.floor(cam / 190); b < cam / 190 + W / 190 + 2; b++) {
    const x = b * 190 - cam
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ground); g.stroke()
  }
  g.globalAlpha = 1
  g.fillStyle = cs.getPropertyValue('--c5').trim(); g.globalAlpha = 0.18
  g.fillRect(0, ground, W, H - ground); g.globalAlpha = 1
  g.strokeStyle = cs.getPropertyValue('--c5').trim(); g.lineWidth = 2
  g.beginPath(); g.moveTo(0, ground); g.lineTo(W, ground); g.stroke()

  const px = 130
  const fsx = p.finishX - cam
  if (fsx > -20 && fsx < W + 40) {
    g.strokeStyle = cs.getPropertyValue('--c3').trim(); g.lineWidth = 3; g.setLineDash([8, 6])
    g.beginPath(); g.moveTo(fsx, 0); g.lineTo(fsx, ground); g.stroke(); g.setLineDash([])
    g.fillStyle = cs.getPropertyValue('--c3').trim(); g.font = '700 11px JetBrains Mono, monospace'
    g.fillText('ФИНИШ', fsx + 6, 20)
  }

  for (const o of p.objects) {
    const x = o.x - cam
    if (x < -90 || x > W + 90) continue
    const oy = ground - o.y
    const col = cs.getPropertyValue(
      o.type === 'spike' || o.type === 'saw' ? '--c1'
        : o.type === 'platform' ? '--c3'
          : o.type === 'spring' ? '--c2'
            : o.type === 'portal' ? '--c5' : '--c4').trim()
    g.fillStyle = col; g.shadowBlur = 10; g.shadowColor = col
    if (o.type === 'saw') {
      g.save(); g.translate(x + o.w / 2, oy - o.h / 2); g.rotate(t / 300)
      g.beginPath()
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * 6.283
        g.lineTo(Math.cos(a) * (i % 2 ? o.w * 0.24 : o.w * 0.5), Math.sin(a) * (i % 2 ? o.w * 0.24 : o.w * 0.5))
      }
      g.closePath(); g.fill(); g.restore()
    } else if (o.type === 'spike') {
      g.beginPath(); g.moveTo(x, oy); g.lineTo(x + o.w / 2, oy - o.h); g.lineTo(x + o.w, oy); g.closePath(); g.fill()
    } else if (o.type === 'portal') {
      g.globalAlpha = 0.45; g.fillRect(x, oy - o.h, o.w, o.h); g.globalAlpha = 1
      g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(x, oy - o.h, o.w, o.h)
    } else {
      g.beginPath(); g.roundRect(x, oy - o.h, o.w, o.h, 5); g.fill()
      if (o.type === 'spring') { g.fillStyle = cs.getPropertyValue('--tx').trim(); g.fillRect(x + 4, oy - o.h - 3, o.w - 8, 3) }
    }
    g.shadowBlur = 0
  }

  for (const tr of p.trail) {
    const a = Math.max(0, 1 - tr.life * 3.2)
    if (a <= 0) continue
    g.globalAlpha = a * 0.28
    g.fillStyle = cs.getPropertyValue('--c3').trim()
    g.fillRect(tr.x - cam - 2, ground - tr.y - RUN.PH + 4, RUN.PW - 8, RUN.PH - 8)
  }
  g.globalAlpha = 1

  const sx = px + (Math.random() - 0.5) * shake * 9
  const sy = ground - p.y - RUN.PH + (Math.random() - 0.5) * shake * 9
  g.save()
  g.translate(sx + RUN.PW / 2, sy + RUN.PH / 2)
  g.rotate(p.rot)
  g.fillStyle = cs.getPropertyValue(p.dead ? '--bad' : '--c3').trim()
  g.shadowBlur = 16; g.shadowColor = g.fillStyle
  g.beginPath(); g.roundRect(-RUN.PW / 2, -RUN.PH / 2, RUN.PW, RUN.PH, 6); g.fill()
  g.shadowBlur = 0
  g.fillStyle = cs.getPropertyValue('--bg').trim()
  g.fillRect(-8, -6, 5, 5); g.fillRect(4, -6, 5, 5)
  g.restore()
}

function Run() {
  const S = useDB(), u = me(), nav = useNavigate()
  const [lvId, setLvId] = useState(S.levels[0]?.id || '')
  const [state, setState] = useState('idle')
  const [hud, setHud] = useState({ score: 0, prog: 0, att: 0 })
  const [qName, setQName] = useState(''), [qAuthor, setQAuthor] = useState('')
  const [filt, setFilt] = useState('all'), [sort, setSort] = useState('pop')
  const cv = useRef(null), P = useRef(null), shake = useRef(0), att = useRef(0)
  const lv = S.levels.find(l => l.id === lvId)
  const tr = lv ? TR(lv.trackId) : null

  const begin = () => {
    if (!lv) return
    att.current += 1
    P.current = makeRunner(lv.objects, tr?.bpm || 120)
    shake.current = 0
    setHud({ score: 0, prog: 0, att: att.current })
    setState('play')
    set(s => ({ ...s, levels: s.levels.map(l => l.id === lv.id ? { ...l, plays: l.plays + 1 } : l) }))
    if (tr) A.playTrack(tr, { loop: true })
  }
  const stopRun = (won, p) => {
    A.stop()
    setState(won ? 'win' : 'lose')
    shake.current = won ? 0 : 1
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
    const up = e => {
      if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        if (P.current) runnerHold(P.current, false)
      }
    }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [lvId])

  useEffect(() => () => A.stop(), [])

  useEffect(() => {
    return onTick((t, dt) => {
      const el = cv.current; if (!el) return
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const r = el.getBoundingClientRect()
      if (el.width !== Math.round(r.width * dpr)) { el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr) }
      const g = el.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0)
      const W = r.width, H = r.height, cs = getComputedStyle(el)
      const p = P.current
      if (!p) {
        const idle = makeRunner(lv?.objects || [], tr?.bpm || 120)
        drawRun(g, W, H, cs, idle, 0, t, 0)
        return
      }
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
      drawRun(g, W, H, cs, p, Math.max(0, p.x - 130), t, shake.current)
    })
  }, [lvId])

  let list = S.levels.filter(x =>
    (!qName || x.name.toLowerCase().includes(qName.toLowerCase())) &&
    (!qAuthor || dn(x.ownerId).toLowerCase().includes(qAuthor.toLowerCase())) &&
    (filt === 'all' || x.difficulty === filt))
  if (sort === 'pop') list = [...list].sort((a, b) => b.plays - a.plays)
  if (sort === 'new') list = [...list].sort((a, b) => b.createdAt - a.createdAt)
  if (sort === 'likes') list = [...list].sort((a, b) => b.likes.length - a.likes.length)

  return (
    <div className="ggrid">
      <Panel title="Резонанс-бег" right={<span className="tag">удерживай Space / палец</span>}>
        <div className="rtop">
          <Sel value={lvId} onChange={pick} opts={S.levels.map(l => [l.id, l.name + ' · ' + dn(l.ownerId)])} />
          {tr && <span className="tag">{tr.name} · {tr.bpm} BPM</span>}
          <div className="grow" />
          <Btn kind="pri" size="sm" icon="plus" onClick={() => nav('/editor')}>Создать уровень</Btn>
        </div>
        <div className="rhud">
          <div><span>Очки</span><b className="mono">{hud.score}</b></div>
          <div className="rhp"><span>Прогресс</span><div className="meter"><i style={{ width: hud.prog + '%' }} /></div></div>
          <div><span>Попытка</span><b className="mono">{hud.att}</b></div>
          <div><span>Рекорд</span><b className="mono">{lv?.best[u.id] || 0}</b></div>
        </div>
        <div className="rstage run">
          <canvas ref={cv} className="rcv"
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); if (P.current && !P.current.dead && !P.current.won) runnerHold(P.current, true); else begin() }}
            onPointerUp={() => { if (P.current) runnerHold(P.current, false) }}
            onPointerCancel={() => { if (P.current) runnerHold(P.current, false) }} />
          {state !== 'play' && (
            <div className="rover">
              {state === 'idle' && <><h3>{lv?.name || 'Выберите уровень'}</h3><p>Удерживайте прыжок — куб отталкивается при каждом касании опоры. Блоки и платформы безопасны сверху, шипы и пилы смертельны.</p><Btn kind="pri" icon="play" disabled={!lv} onClick={begin}>Старт</Btn></>}
              {state === 'win' && <><span className="grade">S</span><h3>Уровень пройден</h3><p>{hud.score} очков с бонусом за финиш</p><Btn kind="pri" icon="reset" onClick={begin}>Ещё раз</Btn></>}
              {state === 'lose' && <><span className="grade bad">×</span><h3>Столкновение</h3><p>{hud.score} очков · прогресс {Math.round(hud.prog)}%</p><Btn kind="pri" icon="reset" onClick={begin}>Заново · R</Btn></>}
            </div>
          )}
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
          {list.map(x => {
            const t = TR(x.trackId)
            return (
              <div className="panel lvrow" key={x.id}>
                <div className="lvart">{x.objects.slice(0, 14).map((o, i) => <i key={o.id} className={o.type === 'saw' ? 'saw' : ''} style={{ left: (i / 14 * 100) + '%', bottom: cl(o.y / 4, 0, 30) + 'px' }} />)}</div>
                <div className="lvi"><b>{x.name}</b><ULink id={x.ownerId} size={20} /><span className="sub mono">{t ? t.name + ' · ' + t.bpm + ' BPM · ' : ''}{x.objects.length} объектов</span></div>
                <span className="tag">{DIFF[x.difficulty]?.n}</span>
                <span className="mono sub">{x.plays} запусков</span>
                <Btn icon="heart" kind="gh" size="sm" on={x.likes.includes(u.id)} onClick={() => set(s => ({ ...s, levels: s.levels.map(y => y.id === x.id ? { ...y, likes: y.likes.includes(u.id) ? y.likes.filter(v => v !== u.id) : [...y.likes, u.id] } : y) }))}>{x.likes.length}</Btn>
                <Btn kind="pri" size="sm" icon="play" onClick={() => pick(x.id)}>Играть</Btn>
                {x.ownerId === u.id && <Btn icon="edit" kind="gh" size="sm" title="Редактировать" onClick={() => nav('/editor?id=' + x.id)} />}
              </div>
            )
          })}
          {!list.length && <Empty text="Уровней по фильтру нет." />}
        </div>
      </Panel>
    </div>
  )
}
