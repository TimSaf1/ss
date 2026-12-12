import React, { useState } from 'react'
import { useStore, patch, store } from '../lib/store'
import { ACHIEVEMENTS, MODES } from '../lib/seed'
import { Panel, Btn, Icon, Avatar, Slider, Toggle, cx, fmt } from '../lib/ui'
import * as A from '../lib/audio'
import * as SB from '../lib/supabase'

const HOSTS = [
  ['Vercel', 'Статика и SSR, авто-деплой из GitHub', 'vercel --prod', 'vercel.json уже в репозитории'],
  ['Netlify', 'Статика, формы, edge-редиректы', 'netlify deploy --prod --dir=dist', 'netlify.toml + _redirects'],
  ['Cloudflare Pages', 'Статика на CDN, быстрый TLS', 'npx wrangler pages deploy dist', 'Build command: npm run build'],
  ['GitHub Pages', 'Бесплатно для статики', 'npm run build → ветка gh-pages', 'VITE_BASE=/имя-репо/, VITE_ROUTER=hash'],
  ['Supabase', 'Postgres, Auth, Storage, Realtime', 'SQL из блока ниже', 'Хранит посты, профили, треки'],
  ['Railway / Render', 'Node-бэкенд, если нужен свой API', 'npm run build && npm start', 'Порт из process.env.PORT']
]

export default function Profile({ toast, go }) {
  const user = useStore(s => s.user)
  const mode = useStore(s => s.mode)
  const theme = useStore(s => s.theme)
  const sound = useStore(s => s.sound)
  const glow = useStore(s => s.glow)
  const master = useStore(s => s.master)
  const supa = useStore(s => s.supa)
  const feed = useStore(s => s.feed)
  const games = useStore(s => s.games)
  const [busy, setBusy] = useState('')
  const [name, setName] = useState(user.name)

  const log = (text, tone = 'ok') => patch('supa', s => ({ ...s, log: [{ id: Date.now() + Math.random(), t: new Date().toLocaleTimeString('ru-RU'), text, tone }, ...s.log].slice(0, 8) }))
  const setS = (k, v) => patch('supa', s => ({ ...s, [k]: v }))
  const ready = SB.configured(supa.url, supa.key)

  const run = async (key, fn, okMsg) => {
    if (!ready) { toast('Заполни URL и anon key Supabase', { tone: 'warn' }); return }
    setBusy(key)
    try { const r = await fn(); log(okMsg(r), 'ok'); toast(okMsg(r)) }
    catch (e) { log(e.message, 'err'); toast('Ошибка: ' + e.message, { tone: 'danger' }) }
    finally { setBusy('') }
  }

  const logout = () => { A.stop(); patch('user', null); toast('Ты вышел. Вкладка сохранена для следующего входа.') }

  return (
    <div className="page-in profile">
      <header className="env-head">
        <div><span className="env-k">профиль · паспорт музыканта</span><h1 className="env-t">{user.name}</h1></div>
        <div className="env-tools">
          <Btn size="sm" kind="gh" icon="save" onClick={() => { A.download(new Blob([JSON.stringify(store.get(), null, 2)], { type: 'application/json' }), 'rezonans-backup.json'); toast('Резервная копия скачана') }}>Бэкап</Btn>
          <Btn size="sm" kind="gh danger" icon="close" onClick={logout}>Выйти</Btn>
        </div>
      </header>

      <div className="prof-grid">
        <Panel title="Карточка">
          <div className="pcard">
            <Avatar name={user.name} color={user.color} size={78} />
            <div className="grow">
              <input className="inp" value={name} maxLength={24} onChange={e => setName(e.target.value)} />
              <div className="pcard-b">
                <Btn size="sm" kind="pri" icon="check" onClick={() => { if (name.trim().length < 2) { toast('Имя короткое', { tone: 'warn' }); return } patch('user', { ...user, name: name.trim() }); toast('Имя обновлено') }}>Сохранить</Btn>
                <span className="tag">{mode.toUpperCase()}</span>
                <span className="sub mono">{user.age} лет · с {new Date(user.joined).toLocaleDateString('ru-RU')}</span>
              </div>
            </div>
          </div>
          <div className="hues">
            {['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8'].map(c => (
              <button key={c} className={cx('hue', user.color === c && 'on')} style={{ background: `var(${c})` }}
                onClick={() => { A.uiClick(); patch('user', { ...user, color: c }) }} aria-label={c} />
            ))}
          </div>
          <div className="stats">
            {[['Записей', feed.posts.filter(p => p.name === user.name).length], ['Рекорд ритма', Math.max(...Object.values(games.rhythm))], ['Уровень слуха', games.echo], ['Темп', master.bpm]].map(([k, v]) => (
              <div key={k} className="stat"><b className="mono">{v}</b><span>{k}</span></div>
            ))}
          </div>
        </Panel>

        <Panel title="Достижения">
          <div className="ach">
            {ACHIEVEMENTS.map(a => (
              <div key={a.id} className={cx('achi', a.got && 'got')}>
                <Icon n={a.got ? 'check' : 'lock'} s={16} />
                <div><b>{a.name}</b><span>{a.desc}</span></div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Настройки сети">
          <div className="settings">
            <div className="set-r"><span>Тема</span>
              <div className="chips">
                <button className={cx('chip', theme === 'light' && 'on')} onClick={() => patch('theme', 'light')}><Icon n="sun" s={14} />Дневная</button>
                <button className={cx('chip', theme === 'dark' && 'on')} onClick={() => patch('theme', 'dark')}><Icon n="moon" s={14} />Ночная</button>
              </div>
            </div>
            <div className="set-r"><span>Режим</span>
              <div className="chips">
                {MODES.map(m => {
                  const blocked = m.id !== 'kids' && user.age < 14
                  return <button key={m.id} className={cx('chip', mode === m.id && 'on', blocked && 'blocked')}
                    onClick={() => { if (blocked) { toast('С 14 лет', { tone: 'warn' }); return } patch('mode', m.id); A.applyAll(); toast('Режим ' + m.name) }}>{m.name}</button>
                })}
              </div>
            </div>
            <div className="set-r"><span>Звук</span><Toggle label={sound ? 'Включён' : 'Выключен'} on={sound} onChange={v => { patch('sound', v); setTimeout(A.applyMaster, 0) }} /></div>
            <div className="set-r"><span>Свечение</span><Toggle label={glow ? 'Есть' : 'Нет'} on={glow} onChange={v => patch('glow', v)} /></div>
            <div className="set-r wide"><Slider label="Частицы в переходах" value={master.density} min={0} max={2} step={0.1} w={200} onChange={v => patch('master', { ...master, density: v })} /></div>
            <div className="set-r wide"><Slider label="Скорость перехода" value={master.speed} min={0.5} max={2} step={0.1} unit="×" w={200} onChange={v => patch('master', { ...master, speed: v })} /></div>
          </div>
        </Panel>

        <Panel title="Supabase · передача данных" className="supapanel" right={<span className={cx('tag', ready && 'ok')}>{ready ? 'ключи заданы' : 'нет ключей'}</span>}>
          <div className="supa-form">
            <label className="field"><span>Project URL</span><input className="inp" placeholder="https://xxxx.supabase.co" value={supa.url} onChange={e => setS('url', e.target.value.trim())} /></label>
            <label className="field"><span>anon public key</span><input className="inp" type="password" placeholder="eyJhbGciOi…" value={supa.key} onChange={e => setS('key', e.target.value.trim())} /></label>
            <label className="field"><span>Таблица</span><input className="inp" value={supa.table} onChange={e => setS('table', e.target.value.trim())} /></label>
          </div>
          <div className="supa-b">
            <Btn size="sm" kind="gh" icon="link" disabled={busy === 'ping'} onClick={() => run('ping', () => SB.ping(supa.url, supa.key), () => 'Соединение установлено')}>Проверить</Btn>
            <Btn size="sm" kind="pri" icon="up" disabled={busy === 'push'} onClick={() => run('push', () => SB.pushPosts(supa.url, supa.key, supa.table, feed.posts), n => `Отправлено записей: ${n}`)}>Отправить посты</Btn>
            <Btn size="sm" kind="gh" icon="down" disabled={busy === 'pull'} onClick={() => run('pull', async () => {
              const rows = await SB.pullPosts(supa.url, supa.key, supa.table)
              patch('feed', f => ({ ...f, posts: [...rows, ...f.posts.filter(p => !rows.some(r => r.id === p.id))] }))
              return rows.length
            }, n => `Загружено записей: ${n}`)}>Загрузить посты</Btn>
            <Btn size="sm" kind="gh" icon="copy" onClick={() => { navigator.clipboard?.writeText(SB.SQL); toast('SQL скопирован') }}>SQL</Btn>
          </div>
          <pre className="sql">{SB.SQL}</pre>
          {supa.log.length > 0 && <div className="log">{supa.log.map(l => <div key={l.id} className={cx('log-r', l.tone)}><span className="mono">{l.t}</span>{l.text}</div>)}</div>}
          <p className="hint">Ключи можно задать здесь или в <code>.env</code> как <code>VITE_SUPABASE_URL</code> и <code>VITE_SUPABASE_ANON_KEY</code>. Anon-ключ публичный — доступ ограничивают политики RLS.</p>
        </Panel>

        <Panel title="Где собирать и хостить" className="hostpanel" pad={false}>
          <div className="tablewrap">
            <table className="table hosts">
              <thead><tr><th>Площадка</th><th>Зачем</th><th>Команда</th><th>Нюанс</th></tr></thead>
              <tbody>{HOSTS.map(h => <tr key={h[0]}><td><b>{h[0]}</b></td><td>{h[1]}</td><td className="mono">{h[2]}</td><td className="sub">{h[3]}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="panel-b">
            <pre className="sql">npm install
npm run dev      # http://localhost:5173
npm run build    # продакшен-сборка в dist/
npm run preview  # проверка сборки на http://localhost:4173</pre>
            <p className="hint">Роутер по умолчанию hash — ссылки вида <code>/#/studio</code> переживают F5 на любом хостинге без настройки. Для чистых путей поставь <code>VITE_ROUTER=browser</code>: SPA-fallback уже прописан в <code>vercel.json</code>, <code>netlify.toml</code> и <code>public/_redirects</code>.</p>
          </div>
        </Panel>
      </div>
    </div>
  )
}