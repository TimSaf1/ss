import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDB, set, me, TR, dn, pattern, rng, cl, cx, uid } from '../lib/core'
import A from '../lib/audio'
import { onTick } from '../lib/ticker'
import { I, Btn, Panel, Tabs, Sel, Search, Empty, ULink, toast } from '../lib/ui'

const LANES = [{ k:'d', c:'--c1', hz:330 }, { k:'f', c:'--c2', hz:392 }, { k:'j', c:'--c3', hz:494 }, { k:'k', c:'--c4', hz:587 }]
export const DIFF = { easy:{ n:'Легко', d:.3, tr:2.2 }, norm:{ n:'Норма', d:.55, tr:1.75 }, hard:{ n:'Хард', d:.8, tr:1.3 } }

export default function Games() {
  const [tab, setTab] = useState('shop')
  return <div className="pin">
    <header className="eh"><div><span className="ek">игровой зал</span><h1 className="et">Играй под музыку сети</h1></div></header>
    <Tabs items={[['shop','Витрина'],['rhythm','Ритм-реактор'],['run','Резонанс-бег']]} value={tab} onChange={k => { A.stop(); setTab(k) }} />
    {tab === 'shop' && <Showcase go={setTab} />}
    {tab === 'rhythm' && <Rhythm />}
    {tab === 'run' && <Run />}
  </div>
}
function Showcase({ go }) {
  const S = useDB()
  return <>
    <div className="showcase">
      <article className="panel gcard" style={{ '--kc':'var(--c3)' }}>
        <div className="gart r">{Array.from({ length:16 }, (_, i) => <i key={i} style={{ '--d':(i * .08) + 's', height:(20 + (i * 37 % 60)) + '%' }} />)}</div>
        <h3>Ритм-реактор</h3>
        <p>Четыре полосы, любой бит сообщества. Ноты строятся из реального паттерна трека, перед стартом — отсчёт 3-2-1-GO.</p>
        <div className="gm"><span className="tag">ритм</span><span className="tag">3 сложности</span><span className="tag">рекорды</span></div>
        <Btn kind="pri" icon="play" onClick={() => go('rhythm')}>Выбрать бит и играть</Btn>
      </article>
      <article className="panel gcard" style={{ '--kc':'var(--c5)' }}>
        <div className="gart d"><i className="gr" /><i className="cu" /><i className="sp" style={{ left:150 }} /><i className="sp" style={{ left:230 }} /></div>
        <h3>Резонанс-бег</h3>
        <p>Платформер в духе Geometry Dash: препятствия стоят на долях трека. Уровни собирают сами пользователи, есть редактор с плейтестом.</p>
        <div className="gm"><span className="tag">платформер</span><span className="tag">{S.levels.length} уровней</span><span className="tag">редактор</span></div>
        <Btn kind="pri" icon="play" onClick={() => go('run')}>Играть и создать уровень</Btn>
      </article>
    </div>
    <Panel title="Как это работает"><div className="rules">
      <p className="hint">Ритм-реактор: клавиши D F J K или тап по полосе. Окно ±60 мс — «ТОЧНО» (300 очков), ±130 мс — «ХОРОШО» (200), ±220 мс — «ПОЧТИ» (100). Промах снимает заряд.</p>
      <p className="hint">Резонанс-бег: блоки и платформы — безопасная опора, на них можно приземляться сверху. Смертельны только шипы и пилы. Пружина подбрасывает, портал ускоряет.</p>
    </div></Panel>
  </>
}
function Rhythm() {
  const S = useDB(), u = me()
  const [trId, setTrId] = useState(S.tracks[0]?.id), [diff, setDiff] = useState('norm')
  const [state, setState] = useState('idle'), [count, setCount] = useState(3)
  const [hud, setHud] = useState({ score:0, combo:0, max:0, acc:100, hp:100 })
  const [best, setBest] = useState({})
  const cv = useRef(null), G = useRef(null), tr = TR(trId)
  const hit = lane => {
    const g = G.current; if (!g || g.state !== 'play') return
    let bn = null, bd = 1
    for (const n of g.notes) { if (n.lane !== lane || n.hit || n.miss) continue; const d = Math.abs(n.t - g.beat); if (d < .22 && d < bd) { bn = n; bd = d } }
    if (!bn) { g.combo = 0; g.hp = Math.max(0, g.hp - 3); g.judge = 'МИМО'; g.jt = .35; A.blip(150, .07, 'sawtooth', .05); return }
    bn.hit = true; g.hits++; g.judged++
    const pts = bd < .06 ? 300 : bd < .13 ? 200 : 100
    g.judge = bd < .06 ? 'ТОЧНО' : bd < .13 ? 'ХОРОШО' : 'ПОЧТИ'; g.jt = .4
    g.combo++; g.max = Math.max(g.max, g.combo); g.score += pts + g.combo * 4; g.hp = Math.min(100, g.hp + 1.5)
    A.blip(LANES[lane].hz, .08, 'triangle', .1)
    const r = cv.current.getBoundingClientRect()
    for (let i = 0; i < 14; i++) g.fx.push({ x:(lane + .5) * r.width / 4, y:r.height - 82, vx:(Math.random() - .5) * 250, vy:-Math.random() * 290, life:0, max:.5 + Math.random() * .4, c:LANES[lane].c })
  }
  const begin = () => {
    setCount(3); setState('count')
    let n = 3
    const iv = setInterval(() => { n--; A.blip(n > 0 ? 520 : 880, .12, 'triangle', .1)
      if (n <= 0) { clearInterval(iv)
        const p = pattern(tr), r = rng(tr.seed + 9), notes = [], d = DIFF[diff].d
        for (let i = 0; i < tr.bars * 16; i++) { const t = i / 4
          if (p.kick[i] && r() < d) notes.push({ lane:0, t }); if (p.snare[i] && r() < d) notes.push({ lane:1, t })
          if (p.hat[i] && r() < d * .7) notes.push({ lane:2, t }); if (p.lead[i] && r() < d) notes.push({ lane:3, t }) }
        notes.sort((a, b) => a.t - b.t)
        G.current = { notes:notes.map(x => ({ ...x, hit:false, miss:false })), beat:0, score:0, combo:0, max:0, hp:100, hits:0, judged:0, fx:[], judge:'', jt:0, state:'play', travel:DIFF[diff].tr }
        setState('play'); A.playTrack(tr, { loop:true })
      } else setCount(n) }, 800)
  }
  useEffect(() => {
    const k = e => { const i = LANES.findIndex(l => l.k === e.key.toLowerCase())
      if (i >= 0) { e.preventDefault(); hit(i) }
      if (e.key === 'Escape' && G.current?.state === 'play') { G.current.state = 'idle'; setState('idle'); A.stop() } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [])
  useEffect(() => {
    return onTick((t, dt) => {
      const el = cv.current; if (!el) return
      const dp = Math.min(2, devicePixelRatio || 1), r = el.getBoundingClientRect()
      if (el.width !== r.width * dp) { el.width = r.width * dp; el.height = r.height * dp }
      const g = el.getContext('2d'); g.setTransform(dp, 0, 0, dp, 0, 0)
      const W = r.width, H = r.height, cs = getComputedStyle(el)
      g.clearRect(0, 0, W, H)
      const hitY = H - 82, lw = W / 4
      for (let i = 0; i < 4; i++) { const c = cs.getPropertyValue(LANES[i].c).trim()
        g.fillStyle = c; g.globalAlpha = .05; g.fillRect(i * lw, 0, lw, H)
        g.globalAlpha = .22; g.strokeStyle = c; g.lineWidth = 1; g.beginPath(); g.moveTo(i * lw, 0); g.lineTo(i * lw, H); g.stroke()
        g.globalAlpha = .9; g.fillStyle = c; g.fillRect(i * lw + 6, hitY, lw - 12, 3)
        g.globalAlpha = .55; g.font = '600 13px JetBrains Mono, monospace'; g.fillText(LANES[i].k.toUpperCase(), i * lw + lw / 2 - 4, H - 24) }
      g.globalAlpha = 1
      const G2 = G.current; if (!G2 || G2.state !== 'play' || !tr) return
      G2.beat = A.pos() / (60 / tr.bpm); G2.jt = Math.max(0, G2.jt - dt)
      const pps = (hitY + 60) / (G2.travel * (60 / tr.bpm))
      for (const n of G2.notes) {
        if (n.hit) continue
        if (!n.miss && G2.beat > n.t + .22) { n.miss = true; G2.combo = 0; G2.hp -= 7; G2.judged++; G2.judge = 'ПРОПУСК'; G2.jt = .3 }
        const y = hitY - (n.t - G2.beat) * pps
        if (y < -50 || y > H + 30) continue
        const c = cs.getPropertyValue(LANES[n.lane].c).trim()
        g.fillStyle = n.miss ? cs.getPropertyValue('--tx3').trim() : c; g.globalAlpha = n.miss ? .3 : 1
        g.shadowBlur = n.miss ? 0 : 12; g.shadowColor = c
        g.beginPath(); g.roundRect(n.lane * lw + 10, y - 9, lw - 20, 18, 6); g.fill(); g.shadowBlur = 0
      }
      g.globalAlpha = 1
      for (let i = G2.fx.length - 1; i >= 0; i--) { const p = G2.fx[i]; p.life += dt
        if (p.life > p.max) { G2.fx.splice(i, 1); continue }
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt
        g.globalAlpha = 1 - p.life / p.max; g.fillStyle = cs.getPropertyValue(p.c).trim(); g.fillRect(p.x, p.y, 3, 3) }
      g.globalAlpha = 1
      if (G2.jt > 0) { g.font = '800 25px Unbounded, sans-serif'; g.textAlign = 'center'
        g.fillStyle = cs.getPropertyValue(G2.judge === 'ТОЧНО' ? '--c3' : (G2.judge === 'ПРОПУСК' || G2.judge === 'МИМО') ? '--bad' : '--c2').trim()
        g.globalAlpha = Math.min(1, G2.jt * 3); g.fillText(G2.judge, W / 2, H * .32); g.textAlign = 'left'; g.globalAlpha = 1 }
      const acc = G2.judged ? Math.round(G2.hits / G2.judged * 100) : 100
      setHud({ score:G2.score, combo:G2.combo, max:G2.max, acc, hp:Math.max(0, Math.round(G2.hp)) })
      const last = G2.notes[G2.notes.length - 1]
      if (G2.hp <= 0 || (last && G2.beat > last.t + 2)) {
        const win = G2.hp > 0; G2.state = 'done'; setState(win ? 'win' : 'lose'); A.stop()
        setBest(b => ({ ...b, [diff + trId]:Math.max(b[diff + trId] || 0, G2.score) }))
      }
    })
  }, [trId, diff])
  useEffect(() => () => A.stop(), [])
  const grade = hud.acc >= 95 ? 'S' : hud.acc >= 85 ? 'A' : hud.acc >= 70 ? 'B' : 'C'
  const reset = () => { A.stop(); G.current = null; setState('idle') }
  return <div className="ggrid">
    <Panel title="Ритм-реактор" right={<span className="tag">D F J K или тап</span>}>
      <div className="rtop">
        <Sel value={trId} onChange={v => { setTrId(v); reset() }} opts={S.tracks.map(t => [t.id, t.name + ' · ' + dn(t.ownerId) + ' · ' + t.bpm + ' BPM'])} />
        {Object.entries(DIFF).map(([k, v]) => <button key={k} className={cx('chip', diff === k && 'on')} onClick={() => { A.click(); setDiff(k); reset() }}>{v.n}</button>)}
        <div className="grow" /><span className="mono sub">Рекорд: {best[diff + trId] || 0}</span>
      </div>
      <div className="rhud"><div><span>Очки</span><b className="mono">{hud.score}</b></div><div><span>Комбо</span><b className="mono">×{hud.combo}</b></div>
        <div><span>Точность</span><b className="mono">{hud.acc}%</b></div>
        <div className="rhp"><span>Заряд</span><div className="meter"><i style={{ width:hud.hp + '%' }} /></div></div></div>
      <div className="rstage"><canvas ref={cv} className="rcv" onPointerDown={e => { const r = e.currentTarget.getBoundingClientRect(); hit(Math.floor((e.clientX - r.left) / (r.width / 4))) }} />
        {state !== 'play' && <div className="rover">
          {state === 'count' && <div className="count">{count > 0 ? count : 'GO'}</div>}
          {state === 'idle' && <><h3>Попадай в ноты на линии</h3><p>Ноты построены из паттерна выбранного трека: бочка, малый, хэт и лид — каждая на своей полосе.</p><Btn kind="pri" icon="play" onClick={begin}>Начать заезд</Btn></>}
          {state === 'win' && <><span className="grade">{grade}</span><h3>Заезд пройден</h3><p>{hud.score} очков · комбо ×{hud.max} · точность {hud.acc}%</p><Btn kind="pri" icon="reset" onClick={begin}>Ещё раз</Btn></>}
          {state === 'lose' && <><span className="grade bad">C</span><h3>Заряд кончился</h3><p>{hud.score} очков · точность {hud.acc}%</p><Btn kind="pri" icon="reset" onClick={begin}>Заново</Btn></>}
        </div>}
      </div>
      <div className="rkeys">{LANES.map((l, i) => <button key={l.k} className="rkey" style={{ '--kc':`var(${l.c})` }} onPointerDown={() => hit(i)}>{l.k.toUpperCase()}</button>)}</div>
    </Panel>
    <Panel title="Правила"><div className="rules">
      <p><b>ТОЧНО</b> — ±60 мс, 300 очков и рост комбо.</p><p><b>ХОРОШО</b> — ±130 мс, 200 очков.</p><p><b>ПОЧТИ</b> — ±220 мс, 100 очков.</p>
      <p>Промах снимает 7 заряда, пустое нажатие — 3. Перед стартом идёт отсчёт 3-2-1-GO.</p>
      <p className="hint">Смена трека или сложности останавливает звук — наложений треков нет.</p>
    </div></Panel>
  </div>
}
function Run() {
  const S = useDB(), u = me(), nav = useNavigate()
  const [lvId, setLvId] = useState(S.levels[0]?.id), [state, setState] = useState('idle')
  const [hud, setHud] = useState({ score:0, prog:0, att:0 })
  const [qName, setQName] = useState(''), [qAuthor, setQAuthor] = useState(''), [filt, setFilt] = useState('all'), [sort, setSort] = useState('pop')
  const cv = useRef(null), G = useRef(null)
  const lv = S.levels.find(l => l.id === lvId)
  const tr = lv ? TR(lv.trackId) : null
  const finishX = lv ? Math.max(...lv.objects.map(o => o.x + o.w)) + 340 : 2000
  const jump = () => { const g = G.current; if (!g || g.state !== 'play') return; if (g.y <= .02) { g.vy = 10.2; A.blip(520, .07, 'square', .09) } }
  const begin = () => { if (!lv) return
    G.current = { state:'play', y:0, vy:0, x:0, score:0, att:(G.current?.att || 0) + 1, speed:1 }
    setState('play'); set(s => ({ ...s, levels:s.levels.map(l => l.id === lv.id ? { ...l, plays:l.plays + 1 } : l) }))
    if (tr) A.playTrack(tr, { loop:true }) }
  useEffect(() => {
    const k = e => { if (e.code === 'Space' || e.key === 'ArrowUp') { e.preventDefault(); G.current?.state === 'play' ? jump() : begin() } }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [lvId])
  useEffect(() => {
    return onTick((t, dt) => {
      const el = cv.current; if (!el) return
      const dp = Math.min(2, devicePixelRatio || 1), r = el.getBoundingClientRect()
      if (el.width !== r.width * dp) { el.width = r.width * dp; el.height = r.height * dp }
      const g = el.getContext('2d'); g.setTransform(dp, 0, 0, dp, 0, 0)
      const W = r.width, H = r.height, cs = getComputedStyle(el), ground = H - 54
      const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, cs.getPropertyValue('--bg2').trim()); grd.addColorStop(1, cs.getPropertyValue('--ch2').trim())
      g.fillStyle = grd; g.fillRect(0, 0, W, H)
      const G2 = G.current, cam = G2 ? G2.x : 0
      g.strokeStyle = cs.getPropertyValue('--ln').trim(); g.globalAlpha = .3
      for (let b = Math.floor(cam / 190); b < cam / 190 + W / 190 + 2; b++) { const x = b * 190 - cam; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, ground); g.stroke() }
      g.globalAlpha = 1
      g.fillStyle = cs.getPropertyValue('--c5').trim(); g.globalAlpha = .18; g.fillRect(0, ground, W, H - ground); g.globalAlpha = 1
      g.strokeStyle = cs.getPropertyValue('--c5').trim(); g.lineWidth = 2; g.beginPath(); g.moveTo(0, ground); g.lineTo(W, ground); g.stroke()
      if (!lv) return
      const px = 130
      const fsx = finishX - cam + px
      if (fsx > -20 && fsx < W + 40) { g.strokeStyle = cs.getPropertyValue('--c3').trim(); g.lineWidth = 3; g.setLineDash([8, 6])
        g.beginPath(); g.moveTo(fsx, 0); g.lineTo(fsx, ground); g.stroke(); g.setLineDash([])
        g.fillStyle = cs.getPropertyValue('--c3').trim(); g.font = '700 11px JetBrains Mono'; g.fillText('ФИНИШ', fsx + 6, 20) }
      for (const o of lv.objects) {
        const x = o.x - cam + px; if (x < -90 || x > W + 90) continue
        const oy = ground - o.y
        const col = cs.getPropertyValue(o.type === 'spike' || o.type === 'saw' ? '--c1' : o.type === 'platform' ? '--c3' : o.type === 'spring' ? '--c2' : o.type === 'portal' ? '--c5' : '--c4').trim()
        g.fillStyle = col; g.shadowBlur = 10; g.shadowColor = col
        if (o.type === 'saw') { g.save(); g.translate(x + o.w / 2, oy - o.h / 2); g.rotate(t / 300); g.beginPath()
          for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; g.lineTo(Math.cos(a) * (i % 2 ? o.w * .24 : o.w * .5), Math.sin(a) * (i % 2 ? o.w * .24 : o.w * .5)) }
          g.closePath(); g.fill(); g.restore() }
        else if (o.type === 'spike') { g.beginPath(); g.moveTo(x, oy); g.lineTo(x + o.w / 2, oy - o.h); g.lineTo(x + o.w, oy); g.closePath(); g.fill() }
        else { g.beginPath(); g.roundRect(x, oy - o.h, o.w, o.h, 5); g.fill() }
        g.shadowBlur = 0
      }
      if (!G2 || G2.state !== 'play') return
      G2.speed = cl(G2.speed + (1 - G2.speed) * dt * 1.4, .6, 2.2)
      G2.x += (tr ? 190 * (tr.bpm / 60) : 380) * dt * G2.speed
      G2.vy -= 34 * dt
      const prev = G2.y
      G2.y = Math.max(0, G2.y + G2.vy * dt); if (G2.y === 0) G2.vy = 0
      const pw = 32, phh = 32
      for (const o of lv.objects) {
        const oL = o.x, oR = o.x + o.w, oB = o.y, oT = o.y + o.h
        if (!(G2.x + pw > oL + 3 && G2.x < oR - 3)) continue
        if (o.type === 'spike' || o.type === 'saw') {
          if (G2.y + phh > oB + 4 && G2.y < oT - 4) {
            G2.state = 'dead'; setState('lose'); A.stop(); A.blip(120, .3, 'sawtooth', .1)
            set(s => ({ ...s, levels:s.levels.map(l => l.id === lv.id ? { ...l, best:{ ...l.best, [u.id]:Math.max(G2.score, l.best[u.id] || 0) } } : l) }))
            return
          }
          continue
        }
        if (o.type === 'spring') { if (G2.y <= oT + 6 && G2.y >= oB - 2 && G2.vy <= 0) { G2.y = oT; G2.vy = 15.5; A.blip(760, .1, 'triangle', .1); G2.score += 50 } continue }
        if (o.type === 'portal') { if (G2.y + phh > oB && G2.y < oT) { G2.speed = 1.9; A.blip(980, .12, 'sine', .09); G2.score += 80 } continue }
        if (G2.y <= oT && prev >= oT - .6 && G2.vy <= 0) { G2.y = oT; G2.vy = 0; G2.score += 2; continue }
        if (G2.y + phh > oB && G2.y < oT) { if (G2.y + phh < oT + 14) { G2.y = oT; G2.vy = Math.max(G2.vy, 2) } else { G2.x = oL - pw - 1; G2.vy = Math.max(G2.vy, 7) } }
      }
      const py = ground - G2.y
      g.save(); g.translate(px, py - phh); if (G2.y > 0) g.rotate(t / 300)
      g.fillStyle = cs.getPropertyValue('--c3').trim(); g.shadowBlur = 16; g.shadowColor = g.fillStyle
      g.beginPath(); g.roundRect(0, 0, pw, phh, 6); g.fill(); g.shadowBlur = 0
      g.fillStyle = cs.getPropertyValue('--bg').trim(); g.fillRect(7, 9, 5, 5); g.fillRect(19, 9, 5, 5); g.restore()
      setHud({ score:G2.score, prog:cl(G2.x / finishX * 100, 0, 100), att:G2.att })
      if (G2.x >= finishX) { G2.state = 'done'; setState('win'); A.stop(); G2.score += 500
        set(s => ({ ...s, levels:s.levels.map(l => l.id === lv.id ? { ...l, best:{ ...l.best, [u.id]:Math.max(G2.score, l.best[u.id] || 0) } } : l) })) }
    })
  }, [lvId, finishX])
  useEffect(() => () => A.stop(), [])
  let list = S.levels.filter(x => (!qName || x.name.toLowerCase().includes(qName.toLowerCase())) &&
    (!qAuthor || dn(x.ownerId).toLowerCase().includes(qAuthor.toLowerCase()) || x.ownerId.includes(qAuthor.toLowerCase())) && (filt === 'all' || x.difficulty === filt))
  if (sort === 'pop') list = [...list].sort((a, b) => b.plays - a.plays)
  if (sort === 'new') list = [...list].sort((a, b) => b.createdAt - a.createdAt)
  if (sort === 'likes') list = [...list].sort((a, b) => b.likes.length - a.likes.length)
  const pick = id => { A.stop(); G.current = null; setState('idle'); setLvId(id) }
  return <div className="ggrid">
    <Panel title="Резонанс-бег" right={<span className="tag">Space / тап — прыжок</span>}>
      <div className="rtop"><Sel value={lvId || ''} onChange={pick} opts={S.levels.map(l => [l.id, l.name + ' · ' + dn(l.ownerId)])} />
        {tr && <span className="tag">{tr.name} · {tr.bpm} BPM</span>}<div className="grow" />
        <Btn kind="pri" size="sm" icon="plus" onClick={() => nav('/editor')}>Создать уровень</Btn></div>
      <div className="rhud"><div><span>Очки</span><b className="mono">{hud.score}</b></div>
        <div className="rhp"><span>Прогресс</span><div className="meter"><i style={{ width:hud.prog + '%' }} /></div></div>
        <div><span>Попытка</span><b className="mono">{hud.att}</b></div>
        <div><span>Рекорд</span><b className="mono">{lv?.best[u.id] || 0}</b></div></div>
      <div className="rstage run"><canvas ref={cv} className="rcv" onPointerDown={() => G.current?.state === 'play' ? jump() : begin()} />
        {state !== 'play' && <div className="rover">
          {state === 'idle' && <><h3>{lv?.name || 'Выберите уровень'}</h3><p>Блоки и платформы — опора, на них можно приземляться сверху. Смертельны только шипы и пилы. Пружина подбрасывает, портал ускоряет.</p><Btn kind="pri" icon="play" disabled={!lv} onClick={begin}>Старт</Btn></>}
          {state === 'win' && <><span className="grade">S</span><h3>Уровень пройден</h3><p>{hud.score} очков с бонусом за финиш</p><Btn kind="pri" icon="reset" onClick={begin}>Ещё раз</Btn></>}
          {state === 'lose' && <><span className="grade bad">×</span><h3>Столкновение</h3><p>{hud.score} очков · прогресс {Math.round(hud.prog)}%</p><Btn kind="pri" icon="reset" onClick={begin}>Заново</Btn></>}
        </div>}
      </div>
    </Panel>
    <Panel title="Уровни сообщества">
      <div className="lvfilters">
        <Search ph="Название уровня" value={qName} onInput={setQName} />
        <Search ph="Автор" value={qAuthor} onInput={setQAuthor} />
        <Sel value={filt} onChange={setFilt} opts={[['all','Все сложности'],['easy','Легко'],['norm','Норма'],['hard','Хард']]} />
        <Sel value={sort} onChange={setSort} opts={[['pop','По популярности'],['new','По дате'],['likes','По любви']]} />
      </div>
      <div className="lvlist">{list.map(x => { const t = TR(x.trackId)
        return <div className="panel lvrow" key={x.id}>
          <div className="lvart">{x.objects.slice(0, 14).map((o, i) => <i key={o.id} className={o.type === 'saw' ? 'saw' : ''} style={{ left:(i / 14 * 100) + '%', bottom:cl(o.y / 4, 0, 30) + 'px' }} />)}</div>
          <div className="lvi"><b>{x.name}</b><ULink id={x.ownerId} size={20} /><span className="sub mono">{t ? t.name + ' · ' + t.bpm + ' BPM · ' : ''}{x.objects.length} объектов</span></div>
          <span className="tag">{DIFF[x.difficulty]?.n}</span><span className="mono sub">{x.plays} запусков</span>
          <Btn icon="heart" kind="gh" size="sm" on={x.likes.includes(u.id)} onClick={() => set(s => ({ ...s, levels:s.levels.map(y => y.id === x.id ? { ...y, likes:y.likes.includes(u.id) ? y.likes.filter(v => v !== u.id) : [...y.likes, u.id] } : y) }))}>{x.likes.length}</Btn>
          <Btn kind="pri" size="sm" icon="play" onClick={() => pick(x.id)}>Играть</Btn>
          {x.ownerId === u.id && <Btn icon="edit" kind="gh" size="sm" title="Редактировать" onClick={() => nav('/editor?id=' + x.id)} />}
        </div> })}
        {!list.length && <Empty text="Уровней по фильтру нет." />}
      </div>
    </Panel>
  </div>
}