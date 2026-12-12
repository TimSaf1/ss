import React, { useEffect, useRef, useState, useCallback } from 'react'
import { useDB, me, cx, clamp, trackById, trackPattern, dname, rng, uid } from '../lib/core'
import * as API from '../lib/api'
import * as A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { Panel, Btn, Icon, Tabs, Modal, Field, Empty, Slider, UserLink } from '../lib/ui'

const LANES = [{ k: 'd', c: '--c1', hz: 330 }, { k: 'f', c: '--c2', hz: 392 }, { k: 'j', c: '--c3', hz: 494 }, { k: 'k', c: '--c4', hz: 587 }]
const DIFF = { easy: { n: 'Легко', d: .3, travel: 2.2 }, norm: { n: 'Норма', d: .55, travel: 1.75 }, hard: { n: 'Хард', d: .8, travel: 1.3 } }

export default function Games({ toast }) {
  const [tab, setTab] = useState('shop')
  const levels = useDB(s => s.levels)
  const [play, setPlay] = useState(null)
  const [rhythmTrack, setRhythmTrack] = useState(null)
  const [editor, setEditor] = useState(false)
  return <div className="page-in" data-env="games">
    <header className="env-head">
      <div><span className="env-k">игровой зал</span><h1 className="env-t">Играй под музыку сети</h1></div>
      <div className="env-tools"><Btn size="sm" kind="pri" icon="plus" onClick={() => setEditor(true)}>Создать уровень</Btn></div>
    </header>
    <Tabs items={[['shop', 'Витрина'], ['rhythm', 'Ритм-реактор'], ['dash', 'Платформер']]} value={tab} onChange={setTab} />
    {tab === 'shop' && <Showcase onRhythm={t => { setRhythmTrack(t); setTab('rhythm') }} onDash={l => { setPlay(l); setTab('dash') }} onEdit={() => setEditor(true)} />}
    {tab === 'rhythm' && <Rhythm initial={rhythmTrack} toast={toast} />}
    {tab === 'dash' && <Dash initial={play} toast={toast} />}
    <LevelEditor open={editor} onClose={() => setEditor(false)} toast={toast} />
  </div>
}

function Showcase({ onRhythm, onDash, onEdit }) {
  const tracks = useDB(s => s.tracks), levels = useDB(s => s.levels)
  const u = me()
  return <>
    <div className="showcase">
      <article className="gamecard panel" style={{ '--kc': 'var(--c3)' }}>
        <div className="gc-art rhythm-art">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ '--d': i * .08 + 's', height: 20 + (i * 37 % 60) + '%' }} />)}</div>
        <h3>Ритм-реактор</h3>
        <p>Четыре полосы, любой бит сообщества. Ноты генерируются из реального паттерна трека и попадают точно в долю.</p>
        <div className="gc-meta"><span className="tag">ритм</span><span className="tag">сложность 1–3</span><span className="tag">рекорды</span></div>
        <Btn kind="pri" icon="play" onClick={() => onRhythm(tracks[0])}>Выбрать бит и играть</Btn>
      </article>
      <article className="gamecard panel" style={{ '--kc': 'var(--c5)' }}>
        <div className="gc-art dash-art"><i className="cube" /><i className="spike s1" /><i className="spike s2" /><i className="ground" /></div>
        <h3>Резонанс-бег</h3>
        <p>Платформер в духе Geometry Dash: препятствия стоят на долях трека. Уровни собирают сами пользователи под свою музыку.</p>
        <div className="gc-meta"><span className="tag">платформер</span><span className="tag">{levels.length} уровней</span><span className="tag">редактор</span></div>
        <Btn kind="pri" icon="play" onClick={() => onDash(levels[0])}>Играть уровень</Btn>
      </article>
    </div>
    <Panel title="Уровни сообщества" right={<Btn size="sm" kind="gh" icon="plus" onClick={onEdit}>Свой уровень</Btn>}>
      <div className="levellist">
        {levels.map(l => {
          const tr = trackById(l.trackId)
          return <div key={l.id} className="levelrow panel">
            <div className="lvl-art">{l.obstacles.slice(0, 12).map((o, i) => <i key={i} className={o.type} style={{ left: (i / 12 * 100) + '%', bottom: o.lane * 12 + 'px' }} />)}</div>
            <div className="lvl-i"><b>{l.name}</b><UserLink id={l.ownerId} size={22} bold={false} showAvatar={false} />
              <span className="sub mono">{tr?.name} · {tr?.bpm} BPM · {l.obstacles.length} препятствий</span></div>
            <span className="tag">{DIFF[l.difficulty]?.n || 'Норма'}</span>
            <span className="mono sub">рекорд {l.best[u.id] || 0}</span>
            <Btn size="sm" kind="pri" icon="play" onClick={() => onDash(l)}>Играть</Btn>
          </div>
        })}
        {!levels.length && <Empty text="Уровней пока нет — создайте первый." />}
      </div>
    </Panel>
  </>
}

/* ---------------- Rhythm ---------------- */
function buildChart(tr, diff) {
  const pat = trackPattern(tr), r = rng(tr.seed + 9), out = []
  const dens = DIFF[diff].d
  for (let i = 0; i < tr.bars * 16; i++) {
    const t = i / 4
    if (pat.kick[i] && r() < dens) out.push({ lane: 0, t })
    if (pat.snare[i] && r() < dens) out.push({ lane: 1, t })
    if (pat.hat[i] && r() < dens * .7) out.push({ lane: 2, t })
    if (pat.lead[i] && r() < dens) out.push({ lane: 3, t })
  }
  return out.sort((a, b) => a.t - b.t).map(n => ({ ...n, hit: false, miss: false }))
}
function Rhythm({ initial, toast }) {
  const tracks = useDB(s => s.tracks)
  const [tr, setTr] = useState(initial || tracks[0])
  const [diff, setDiff] = useState('norm')
  const [state, setState] = useState('idle')
  const [hud, setHud] = useState({ score: 0, combo: 0, max: 0, acc: 100, hp: 100 })
  const [best, setBest] = useState({})
  const cv = useRef(null), g = useRef(null)
  const hit = useCallback(lane => {
    const s = g.current; if (!s || s.state !== 'play') return
    let bestN = null, bd = 1
    for (const n of s.notes) { if (n.lane !== lane || n.hit || n.miss) continue; const d = Math.abs(n.t - s.beat); if (d < .22 && d < bd) { bestN = n; bd = d } }
    if (!bestN) { s.combo = 0; s.hp = Math.max(0, s.hp - 3); s.judge = 'МИМО'; s.jt = .35; A.blip(150, .07, 'sawtooth', .05); return }
    bestN.hit = true; s.hits++; s.judged++
    const pts = bd < .06 ? 300 : bd < .13 ? 200 : 100
    s.judge = bd < .06 ? 'ТОЧНО' : bd < .13 ? 'ХОРОШО' : 'ПОЧТИ'; s.jt = .4
    s.combo++; s.max = Math.max(s.max, s.combo); s.score += pts + s.combo * 4
    s.hp = Math.min(100, s.hp + 1.5)
    A.blip(LANES[lane].hz, .08, 'triangle', .1)
    const r = cv.current.getBoundingClientRect()
    for (let i = 0; i < 14; i++) s.fx.push({ x: (lane + .5) * r.width / 4, y: r.height - 82, vx: (Math.random() - .5) * 250, vy: -Math.random() * 290, life: 0, max: .5 + Math.random() * .4, c: LANES[lane].c })
  }, [])
  const start = useCallback(() => {
    if (!tr) return
    const notes = buildChart(tr, diff)
    g.current = { notes, beat: 0, score: 0, combo: 0, max: 0, hp: 100, hits: 0, judged: 0, fx: [], judge: '', jt: 0, state: 'play', travel: DIFF[diff].travel }
    setHud({ score: 0, combo: 0, max: 0, acc: 100, hp: 100 }); setState('play')
    A.playTrack(tr, { author: dname(tr.ownerId), loop: true, count: true })
  }, [tr, diff])
  useEffect(() => {
    const k = e => {
      const i = LANES.findIndex(l => l.k === e.key.toLowerCase())
      if (i >= 0) { e.preventDefault(); hit(i) }
      if (e.key === 'Escape' && g.current?.state === 'play') { g.current.state = 'idle'; setState('idle'); A.stop() }
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [hit])
  useEffect(() => {
    const el = cv.current, dpr = Math.min(2, devicePixelRatio || 1)
    const fit = () => { const r = el.getBoundingClientRect(); el.width = r.width * dpr; el.height = r.height * dpr; el.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0) }
    fit(); const ro = new ResizeObserver(fit); ro.observe(el)
    let lastBeat = 0
    const stop = onTick((t, dt) => {
      const ctx = el.getContext('2d'), r = el.getBoundingClientRect(), W = r.width, H = r.height
      const css = getComputedStyle(el)
      ctx.clearRect(0, 0, W, H)
      const hitY = H - 82, lw = W / 4
      for (let i = 0; i < 4; i++) {
        const c = css.getPropertyValue(LANES[i].c).trim()
        ctx.fillStyle = c; ctx.globalAlpha = .05; ctx.fillRect(i * lw, 0, lw, H)
        ctx.globalAlpha = .22; ctx.strokeStyle = c; ctx.lineWidth = 1
        ctx.beginPath(); ctx.moveTo(i * lw, 0); ctx.lineTo(i * lw, H); ctx.stroke()
        ctx.globalAlpha = .9; ctx.fillStyle = c; ctx.fillRect(i * lw + 6, hitY, lw - 12, 3)
        ctx.globalAlpha = .55; ctx.font = '600 13px JetBrains Mono, monospace'
        ctx.fillText(LANES[i].k.toUpperCase(), i * lw + lw / 2 - 4, H - 24)
      }
      ctx.globalAlpha = 1
      const s = g.current; if (!s || s.state !== 'play') return
      const b = A.position()
      s.beat = b < lastBeat - 1 ? b : b
      lastBeat = b
      s.jt = Math.max(0, s.jt - dt)
      const pps = (hitY + 60) / (s.travel * (60 / tr.bpm) * 4 / 4)
      for (const n of s.notes) {
        if (n.hit) continue
        if (!n.miss && s.beat > n.t + .22) { n.miss = true; s.combo = 0; s.hp -= 7; s.judged++; s.judge = 'ПРОПУСК'; s.jt = .3 }
        const y = hitY - (n.t - s.beat) * pps * (60 / tr.bpm)
        if (y < -50 || y > H + 30) continue
        const c = css.getPropertyValue(LANES[n.lane].c).trim()
        ctx.fillStyle = n.miss ? css.getPropertyValue('--text3').trim() : c
        ctx.globalAlpha = n.miss ? .3 : 1
        ctx.shadowBlur = !n.miss ? 12 : 0; ctx.shadowColor = c
        ctx.beginPath(); ctx.roundRect(n.lane * lw + 10, y - 9, lw - 20, 18, 6); ctx.fill(); ctx.shadowBlur = 0
      }
      ctx.globalAlpha = 1
      for (let i = s.fx.length - 1; i >= 0; i--) {
        const p = s.fx[i]; p.life += dt
        if (p.life > p.max) { s.fx.splice(i, 1); continue }
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt
        ctx.globalAlpha = 1 - p.life / p.max; ctx.fillStyle = css.getPropertyValue(p.c).trim()
        ctx.fillRect(p.x, p.y, 3, 3)
      }
      ctx.globalAlpha = 1
      if (s.jt > 0) {
        ctx.font = '800 25px Unbounded, sans-serif'; ctx.textAlign = 'center'
        ctx.fillStyle = css.getPropertyValue(s.judge === 'ТОЧНО' ? '--c3' : (s.judge === 'ПРОПУСК' || s.judge === 'МИМО') ? '--danger' : '--c2').trim()
        ctx.globalAlpha = Math.min(1, s.jt * 3); ctx.fillText(s.judge, W / 2, H * .32)
        ctx.textAlign = 'left'; ctx.globalAlpha = 1
      }
      setHud({ score: s.score, combo: s.combo, max: s.max, acc: s.judged ? Math.round(s.hits / s.judged * 100) : 100, hp: Math.max(0, Math.round(s.hp)) })
      const last = s.notes.at(-1)
      if (s.hp <= 0 || (last && s.beat > last.t + 2)) {
        s.state = 'done'; setState(s.hp > 0 ? 'win' : 'lose'); A.stop()
        setBest(x => ({ ...x, [diff + tr.id]: Math.max(x[diff + tr.id] || 0, s.score) }))
      }
    })
    return () => { stop(); ro.disconnect() }
  }, [tr, diff])
  useEffect(() => () => A.stop(), [])
  const grade = hud.acc >= 95 ? 'S' : hud.acc >= 85 ? 'A' : hud.acc >= 70 ? 'B' : 'C'
  return <div className="games-grid">
    <Panel title="Ритм-реактор" right={<span className="tag">D F J K или тап</span>}>
      <div className="rg-top">
        <select className="inp sel" value={tr?.id || ''} onChange={e => { setTr(trackById(e.target.value)); A.stop(); setState('idle'); g.current = null }}>
          {tracks.map(t => <option key={t.id} value={t.id}>{t.name} · {dname(t.ownerId)} · {t.bpm} BPM</option>)}
        </select>
        {Object.entries(DIFF).map(([k, v]) => <button key={k} className={cx('chip', diff === k && 'on')} onClick={() => { A.click(); setDiff(k); setState('idle'); g.current = null; A.stop() }}>{v.n}</button>)}
        <span className="grow" /><span className="mono rg-best">Рекорд: {best[diff + tr?.id] || 0}</span>
      </div>
      <div className="rg-hud">
        <div><span>Очки</span><b className="mono">{hud.score}</b></div>
        <div><span>Комбо</span><b className="mono">×{hud.combo}</b></div>
        <div><span>Точность</span><b className="mono">{hud.acc}%</b></div>
        <div className="rg-hp"><span>Заряд</span><div className="meter"><i style={{ width: hud.hp + '%' }} /></div></div>
      </div>
      <div className="rg-stage">
        <canvas ref={cv} className="rg-cv" onPointerDown={e => { const r = e.currentTarget.getBoundingClientRect(); hit(Math.floor((e.clientX - r.left) / (r.width / 4))) }} />
        {state !== 'play' && <div className="rg-over">
          {state === 'idle' && <><h3>Попадай в ноты на линии</h3><p>Ноты построены из паттерна выбранного трека: бочка, малый, хэт и лид — каждая на своей полосе.</p><Btn kind="pri" icon="play" onClick={start}>Начать заезд</Btn></>}
          {state === 'win' && <><span className="grade">{grade}</span><h3>Заезд пройден</h3><p>{hud.score} очков · комбо ×{hud.max} · точность {hud.acc}%</p><Btn kind="pri" icon="reset" onClick={start}>Ещё раз</Btn></>}
          {state === 'lose' && <><span className="grade bad">C</span><h3>Заряд кончился</h3><p>{hud.score} очков · точность {hud.acc}%</p><Btn kind="pri" icon="reset" onClick={start}>Заново</Btn></>}
        </div>}
      </div>
      <div className="rg-keys">{LANES.map((l, i) => <button key={l.k} className="rg-key" style={{ '--kc': `var(${l.c})` }} onPointerDown={() => hit(i)}>{l.k.toUpperCase()}</button>)}</div>
    </Panel>
    <Panel title="Как считается">
      <div className="rules">
        <p><b>ТОЧНО</b> — окно ±60 мс, 300 очков и рост комбо.</p>
        <p><b>ХОРОШО</b> — окно ±130 мс, 200 очков.</p>
        <p><b>ПОЧТИ</b> — окно ±220 мс, 100 очков.</p>
        <p>Промах снимает 7 заряда, пустое нажатие — 3. Заряд кончился — заезд остановлен.</p>
        <p className="hint">Смена трека или сложности сбрасывает заезд. Аудио останавливается автоматически — наложений треков нет.</p>
      </div>
    </Panel>
  </div>
}

/* ---------------- Platformer ---------------- */
function Dash({ initial, toast }) {
  const levels = useDB(s => s.levels)
  const [lv, setLv] = useState(initial || levels[0] || null)
  const [state, setState] = useState('idle')
  const [hud, setHud] = useState({ score: 0, progress: 0, attempts: 0 })
  const cv = useRef(null), g = useRef(null)
  const tr = lv ? trackById(lv.trackId) : null
  const jump = useCallback(() => {
    const s = g.current; if (!s || s.state !== 'play') return
    if (s.y <= 0.01) { s.vy = 9.4; A.blip(520, .07, 'square', .09) }
  }, [])
  const start = useCallback(() => {
    if (!lv || !tr) return
    g.current = { state: 'play', beat: 0, y: 0, vy: 0, score: 0, passed: 0, attempts: (g.current?.attempts || 0) + 1, fx: [], shake: 0 }
    setHud({ score: 0, progress: 0, attempts: g.current.attempts }); setState('play')
    A.playTrack(tr, { author: dname(tr.ownerId), loop: false, count: true })
  }, [lv, tr])
  useEffect(() => {
    const k = e => { if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); if (g.current?.state === 'play') jump(); else start() } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [jump, start])
  useEffect(() => {
    const el = cv.current; if (!el) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    const fit = () => { const r = el.getBoundingClientRect(); el.width = r.width * dpr; el.height = r.height * dpr; el.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0) }
    fit(); const ro = new ResizeObserver(fit); ro.observe(el)
    const stop = onTick((t, dt) => {
      const ctx = el.getContext('2d'), r = el.getBoundingClientRect(), W = r.width, H = r.height
      const css = getComputedStyle(el)
      const ground = H - 54, PX = 110
      ctx.clearRect(0, 0, W, H)
      const grd = ctx.createLinearGradient(0, 0, 0, H)
      grd.addColorStop(0, css.getPropertyValue('--bg2').trim()); grd.addColorStop(1, css.getPropertyValue('--chassis2').trim())
      ctx.fillStyle = grd; ctx.fillRect(0, 0, W, H)
      const s = g.current
      const beat = s?.state === 'play' ? A.position() : 0
      const camX = beat * PX
      ctx.strokeStyle = css.getPropertyValue('--line').trim(); ctx.globalAlpha = .35
      for (let b = Math.floor(beat); b < beat + W / PX + 2; b++) { const x = b * PX - camX; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ground); ctx.stroke() }
      ctx.globalAlpha = 1
      ctx.fillStyle = css.getPropertyValue('--c5').trim(); ctx.globalAlpha = .18
      ctx.fillRect(0, ground, W, H - ground); ctx.globalAlpha = 1
      ctx.strokeStyle = css.getPropertyValue('--c5').trim(); ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(0, ground); ctx.lineTo(W, ground); ctx.stroke()
      if (!lv) return
      const px = 120
      for (const o of lv.obstacles) {
        const x = o.beat * PX - camX + px
        if (x < -60 || x > W + 60) continue
        const oy = ground - o.lane * 30
        ctx.fillStyle = css.getPropertyValue(o.type === 'saw' ? '--c1' : '--c4').trim()
        ctx.shadowBlur = 12; ctx.shadowColor = ctx.fillStyle
        if (o.type === 'saw') {
          ctx.save(); ctx.translate(x, oy - 16); ctx.rotate(beat * 3)
          ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; ctx.lineTo(Math.cos(a) * (i % 2 ? 9 : 18), Math.sin(a) * (i % 2 ? 9 : 18)) }
          ctx.closePath(); ctx.fill(); ctx.restore()
        } else { ctx.beginPath(); ctx.roundRect(x - 15, oy - 30, 30, 30, 5); ctx.fill() }
        ctx.shadowBlur = 0
      }
      if (s?.state === 'play') {
        s.vy -= 30 * dt; s.y = Math.max(0, s.y + s.vy * dt); if (s.y === 0) s.vy = 0
        const py = ground - s.y * 30
        s.shake = Math.max(0, s.shake - dt * 4)
        ctx.save(); ctx.translate(px + (Math.random() - .5) * s.shake * 8, py - 18 + (Math.random() - .5) * s.shake * 8)
        ctx.rotate(s.y > 0 ? beat * 2 : 0)
        ctx.fillStyle = css.getPropertyValue('--c3').trim(); ctx.shadowBlur = 16; ctx.shadowColor = ctx.fillStyle
        ctx.beginPath(); ctx.roundRect(-16, -16, 32, 32, 6); ctx.fill(); ctx.shadowBlur = 0
        ctx.fillStyle = css.getPropertyValue('--bg').trim(); ctx.fillRect(-7, -6, 5, 5); ctx.fillRect(3, -6, 5, 5)
        ctx.restore()
        for (const o of lv.obstacles) {
          const ox = o.beat * PX - camX + px
          if (Math.abs(ox - px) > 22) continue
          const oy = ground - o.lane * 30
          const hitBox = o.type === 'saw' ? 20 : 26
          if (Math.abs((py - 18) - (oy - hitBox / 2)) < hitBox) {
            s.state = 'dead'; setState('lose'); A.stop(); s.shake = 1
            A.blip(120, .3, 'sawtooth', .1)
            API.levelBest(lv.id, s.score)
            break
          }
          if (!o.passed && ox < px - 24) { o.passed = true; s.score += 100; s.passed++ }
        }
        const endBeat = lv.obstacles.at(-1)?.beat + 4
        setHud({ score: s.score, progress: clamp(beat / endBeat * 100, 0, 100), attempts: s.attempts })
        if (beat >= endBeat) { s.state = 'done'; setState('win'); A.stop(); API.levelBest(lv.id, s.score + 500) }
        for (let i = s.fx.length - 1; i >= 0; i--) { const p = s.fx[i]; p.life += dt; if (p.life > p.max) s.fx.splice(i, 1) }
      }
    })
    return () => { stop(); ro.disconnect() }
  }, [lv])
  useEffect(() => () => A.stop(), [])
  return <div className="games-grid">
    <Panel title="Резонанс-бег" right={<span className="tag">Space / тап — прыжок</span>}>
      <div className="rg-top">
        <select className="inp sel" value={lv?.id || ''} onChange={e => { setLv(levels.find(l => l.id === e.target.value)); A.stop(); setState('idle'); g.current = null }}>
          {levels.map(l => <option key={l.id} value={l.id}>{l.name} · {dname(l.ownerId)}</option>)}
        </select>
        {tr && <span className="tag">{tr.name} · {tr.bpm} BPM</span>}
        <span className="grow" /><span className="mono sub">попытка {hud.attempts}</span>
      </div>
      <div className="rg-hud">
        <div><span>Очки</span><b className="mono">{hud.score}</b></div>
        <div className="rg-hp"><span>Прогресс</span><div className="meter"><i style={{ width: hud.progress + '%' }} /></div></div>
        <div><span>Рекорд</span><b className="mono">{lv?.best[me().id] || 0}</b></div>
      </div>
      <div className="rg-stage dash">
        <canvas ref={cv} className="rg-cv" onPointerDown={() => g.current?.state === 'play' ? jump() : start()} />
        {state !== 'play' && <div className="rg-over">
          {state === 'idle' && <><h3>{lv?.name || 'Выберите уровень'}</h3><p>Препятствия стоят на долях трека. Прыгай в ритм — так проще.</p><Btn kind="pri" icon="play" disabled={!lv} onClick={start}>Старт</Btn></>}
          {state === 'win' && <><span className="grade">S</span><h3>Уровень пройден</h3><p>{hud.score + 500} очков с бонусом за финиш</p><Btn kind="pri" icon="reset" onClick={start}>Ещё раз</Btn></>}
          {state === 'lose' && <><span className="grade bad">×</span><h3>Столкновение</h3><p>{hud.score} очков · прогресс {Math.round(hud.progress)}%</p><Btn kind="pri" icon="reset" onClick={start}>Заново</Btn></>}
        </div>}
      </div>
    </Panel>
    <Panel title="Уровни">
      <div className="levellist small">
        {levels.map(l => <button key={l.id} className={cx('levelrow mini', lv?.id === l.id && 'on')} onClick={() => { A.click(); setLv(l); setState('idle'); g.current = null; A.stop() }}>
          <b>{l.name}</b><span className="sub mono">{l.obstacles.length} препятствий · {DIFF[l.difficulty]?.n}</span>
        </button>)}
      </div>
    </Panel>
  </div>
}

function LevelEditor({ open, onClose, toast }) {
  const tracks = useDB(s => s.tracks)
  const [d, setD] = useState({ name: '', trackId: tracks[0]?.id || '', difficulty: 'norm', obstacles: [] })
  const cv = useRef(null)
  const tr = trackById(d.trackId)
  const total = (tr?.bars || 4) * 4
  useEffect(() => {
    const el = cv.current; if (!el || !open) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    const fit = () => { const W = el.clientWidth, H = 150; el.width = W * dpr; el.height = H * dpr; el.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0) }
    fit(); const ro = new ResizeObserver(fit); ro.observe(el)
    const stop = onTick(() => {
      const g = el.getContext('2d'), W = el.clientWidth, H = 150, css = getComputedStyle(el)
      g.clearRect(0, 0, W, H); g.fillStyle = css.getPropertyValue('--bg2').trim(); g.fillRect(0, 0, W, H)
      g.strokeStyle = css.getPropertyValue('--line').trim(); g.globalAlpha = .5
      for (let b = 0; b <= total; b++) { const x = b / total * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke() }
      g.globalAlpha = 1
      if (tr) {
        const pat = trackPattern(tr)
        for (let i = 0; i < tr.bars * 16; i++) {
          if (!pat.kick[i] && !pat.snare[i]) continue
          const x = i / 4 / total * W
          g.fillStyle = css.getPropertyValue(pat.kick[i] ? '--c1' : '--c2').trim(); g.globalAlpha = .4
          g.fillRect(x, H - 14, 2, 12)
        }
        g.globalAlpha = 1
      }
      for (const o of d.obstacles) {
        const x = o.beat / total * W, y = H - 30 - o.lane * 26
        g.fillStyle = css.getPropertyValue(o.type === 'saw' ? '--c1' : '--c4').trim()
        if (o.type === 'saw') { g.beginPath(); g.arc(x, y, 9, 0, 6.283); g.fill() }
        else g.fillRect(x - 8, y - 8, 16, 16)
      }
    })
    return () => { stop(); ro.disconnect() }
  }, [d.obstacles, tr, open, total])
  const click = e => {
    const r = cv.current.getBoundingClientRect()
    const beat = Math.round((e.clientX - r.left) / r.width * total * 2) / 2
    const lane = clamp(Math.round((r.height - 30 - (e.clientY - r.top)) / 26), 0, 2)
    const ex = d.obstacles.findIndex(o => Math.abs(o.beat - beat) < .3 && o.lane === lane)
    if (ex >= 0) setD({ ...d, obstacles: d.obstacles.filter((_, i) => i !== ex) })
    else setD({ ...d, obstacles: [...d.obstacles, { beat, lane, type: e.shiftKey ? 'saw' : 'block' }].sort((a, b) => a.beat - b.beat) })
    A.blip(700, .04, 'square', .06)
  }
  return <Modal open={open} onClose={onClose} title="Редактор уровня" wide>
    <div className="form">
      <div className="two">
        <Field label="Название уровня"><input className="inp" value={d.name} onChange={e => setD({ ...d, name: e.target.value })} placeholder="Прыжки по плёнке" /></Field>
        <Field label="Трек"><select className="inp" value={d.trackId} onChange={e => setD({ ...d, trackId: e.target.value, obstacles: [] })}>
          {tracks.map(t => <option key={t.id} value={t.id}>{t.name} · {t.bpm} BPM</option>)}</select></Field>
      </div>
      <div className="chips">
        {Object.entries(DIFF).map(([k, v]) => <button key={k} className={cx('chip', d.difficulty === k && 'on')} onClick={() => setD({ ...d, difficulty: k })}>{v.n}</button>)}
        <div className="grow" />
        <Btn size="sm" kind="gh" icon="bolt" onClick={() => { setD({ ...d, obstacles: API.generateObstacles(d.trackId, d.difficulty) }); toast('Препятствия расставлены по долям трека') }}>Синхронизировать с битом</Btn>
        <Btn size="sm" kind="gh" icon="trash" onClick={() => setD({ ...d, obstacles: [] })}>Очистить</Btn>
      </div>
      <canvas ref={cv} className="levelcv" onPointerDown={click} />
      <p className="hint">Клик ставит блок, Shift+клик — пилу, повторный клик убирает. Нижние риски — доли бочки и малого: препятствия ложатся точно в ритм.</p>
      <Btn kind="pri" icon="save" onClick={() => {
        try { API.saveLevel({ ...d, name: d.name || 'Мой уровень' }); toast('Уровень опубликован — другие игроки увидят его в витрине'); onClose(); setD({ name: '', trackId: tracks[0]?.id || '', difficulty: 'norm', obstacles: [] }) }
        catch (e) { toast(e.message, { tone: 'danger' }) }
      }}>Опубликовать уровень</Btn>
    </div>
  </Modal>
}