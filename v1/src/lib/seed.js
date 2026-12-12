export const TRACKS = [
  { id: 'kick',  name: 'Бочка',  c: '--c1' },
  { id: 'snare', name: 'Малый',  c: '--c4' },
  { id: 'hat',   name: 'Хэт',    c: '--c2' },
  { id: 'clap',  name: 'Хлопок', c: '--c3' },
  { id: 'tom',   name: 'Том',    c: '--c5' },
  { id: 'rim',   name: 'Рим',    c: '--c6' },
  { id: 'bass',  name: 'Бас',    c: '--c7' },
  { id: 'lead',  name: 'Лид',    c: '--c8' }
]
export const KIDS_TRACKS = ['kick', 'clap', 'hat', 'lead']
export const SCALES = {
  minor:  { name: 'Минор',      steps: [0, 2, 3, 5, 7, 8, 10] },
  major:  { name: 'Мажор',      steps: [0, 2, 4, 5, 7, 9, 11] },
  penta:  { name: 'Пентатоника',steps: [0, 3, 5, 7, 10] },
  dorian: { name: 'Дорийский',  steps: [0, 2, 3, 5, 7, 9, 10] }
}
export const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']

export const NAV = [
  { id: 'feed',    label: 'Лента',   env: 'feed',    min: 'standard', hint: 'Посты, сторис, люди' },
  { id: 'studio',  label: 'Студия',  env: 'studio',  min: 'kids',     hint: 'Секвенсор и луппер' },
  { id: 'dj',      label: 'Микшер',  env: 'dj',      min: 'kids',     hint: 'Две деки и кроссфейдер' },
  { id: 'games',   label: 'Игры',    env: 'games',   min: 'kids',     hint: 'Ритм и слух' },
  { id: 'charts',  label: 'Чарты',   env: 'charts',  min: 'kids',     hint: 'Топ недели' },
  { id: 'air',     label: 'Эфир',    env: 'air',     min: 'standard', hint: 'Живые комнаты' },
  { id: 'profile', label: 'Профиль', env: 'profile', min: 'kids',     hint: 'Ты и настройки' }
]
export const MODES = [
  { id: 'kids',     name: 'Kids',     age: '5–13', desc: 'Без общения. Игры, крупные пэды, луппер на 4 петли.' },
  { id: 'standard', name: 'Standard', age: '14+',  desc: 'Всё сообщество: лента, сторис, эфир, чарты. Лёгкий редактор.' },
  { id: 'pro',      name: 'Pro',      age: '14+',  desc: 'Полная студия: 32 шага, микшер, пиано-ролл, отправка в реверб.' }
]

export function rng(seed) {
  let x = (seed * 9301 + 49297) % 233280
  return () => ((x = (x * 9301 + 49297) % 233280) / 233280)
}

export function makePattern(seed = 7) {
  const r = rng(seed)
  const g = {}
  TRACKS.forEach(t => { g[t.id] = new Array(32).fill(false) })
  for (let s = 0; s < 32; s++) {
    g.kick[s]  = s % 8 === 0 || (s % 16 === 10 && r() < 0.55)
    g.snare[s] = s % 8 === 4
    g.hat[s]   = s % 2 === 0 ? r() < 0.85 : r() < 0.22
    g.clap[s]  = s % 16 === 12 || (s % 16 === 6 && r() < 0.3)
    g.tom[s]   = r() < 0.07
    g.rim[s]   = r() < 0.09
    g.bass[s]  = s % 4 === 0 || (s % 8 === 3 && r() < 0.4)
    g.lead[s]  = r() < 0.34
  }
  return g
}
export function makeLead(seed = 3) {
  const r = rng(seed)
  return Array.from({ length: 32 }, () => Math.floor(r() * 7))
}
export function makeDeck(seed) {
  const r = rng(seed)
  return {
    kick: Array.from({ length: 16 }, (_, i) => i % 4 === 0 || (i === 14 && r() < 0.5)),
    hat:  Array.from({ length: 16 }, (_, i) => i % 2 === 1 || r() < 0.2),
    bass: Array.from({ length: 16 }, (_, i) => i % 4 === 2 || r() < 0.18),
    lead: Array.from({ length: 16 }, () => r() < 0.3),
    pitch: Array.from({ length: 16 }, () => Math.floor(r() * 5))
  }
}

const PEOPLE = [
  ['Кассета 91', 'kasseta91', '--c1'], ['Нота Бене', 'notabene', '--c2'],
  ['DJ Пятница', 'djfri', '--c4'], ['Мираж', 'mirage', '--c5'],
  ['Луп Лупыч', 'loopych', '--c3'], ['Соня Синтез', 'sonya', '--c6'],
  ['Битмейкер Тим', 'timbeats', '--c7'], ['Хор Севера', 'nordchoir', '--c8']
]

export function seedPosts() {
  const bodies = [
    ['Собрал бит из записи дождя на балконе. Бочку пропустил через ленту — получилось тепло. Забирайте паттерн, он в студии под слотом B.', 'Дождь 112', 112, 'minor', 41, 12],
    ['Три часа сводил бас с бочкой. Секрет оказался скучный: сайдчейн и минус 3 дБ на 120 Гц. Магии нет, есть терпение.', 'Низ 128', 128, 'dorian', 88, 24],
    ['Выкладываю черновик. Не знаю, оставлять ли этот лид — он звучит как сломанная карусель, и мне это нравится.', 'Карусель', 96, 'penta', 63, 31],
    ['Сегодня в эфире разбираю ваши треки в прямом эфире. Приносите то, что не получается — так полезнее.', null, 0, '', 134, 47],
    ['Пятилетний брат сел за Kids-режим и за десять минут собрал петлю, которую я бы не собрал. Мы все переоцениваем сложность.', 'Брат 100', 100, 'major', 210, 58],
    ['Свёл трек целиком в браузере, без единого плагина. Экспорт в WAV работает, файл забирайте в профиле.', 'Без плагинов', 124, 'minor', 97, 19],
    ['Плейлист для ночной дороги: 8 треков, все в миноре, все медленные. Порядок важен — не перемешивайте.', null, 0, '', 156, 40],
    ['Хор Севера ищет баса на запись. Читать ноты не обязательно, слышать — обязательно.', null, 0, '', 72, 15]
  ]
  return bodies.map((b, i) => {
    const p = PEOPLE[i % PEOPLE.length]
    return {
      id: 'p' + (i + 1), name: p[0], handle: p[1], color: p[2],
      text: b[0], time: Date.now() - (i + 1) * 3600e3 * (1 + i * 0.4),
      track: b[1] ? { name: b[1], bpm: b[2], scale: b[3], seed: 11 + i * 3 } : null,
      likes: b[4], liked: false, reposts: Math.floor(b[4] / 7), reposted: false,
      tags: [['битмейкинг', 'сведение'], ['сведение', 'бас'], ['черновик'], ['эфир'], ['kids'], ['браузер', 'wav'], ['плейлист'], ['коллаб']][i],
      comments: [
        { id: 'c' + i + 'a', name: PEOPLE[(i + 3) % 8][0], color: PEOPLE[(i + 3) % 8][2], text: ['Бочка сидит идеально.', 'Забрал в свой сет, спасибо.', 'Лид оставляй, он живой.', 'Буду слушать.', 'Вот это поворот.', 'Экспорт проверил — чисто.', 'Порядок и правда решает.', 'Написал в личку.'][i] }
      ]
    }
  })
}

export const STORIES = PEOPLE.slice(0, 6).map((p, i) => ({
  id: 's' + i, name: p[0], color: p[2], seen: false,
  slides: [
    { title: ['Репетиция', 'Сведение', 'Новый синт', 'Ночной сет', 'Kids-петля', 'Экспорт'][i], text: ['Зал пустой, звук огромный.', 'Минус 3 дБ и всё встало на место.', 'Приехал сегодня. Щупаю ручки.', 'Начинаем в 23:00.', 'Собрана за 10 минут.', 'WAV прямо из браузера.'][i], hue: p[2] },
    { title: 'Продолжение', text: ['Через час покажу результат.', 'Спасибо всем, кто прислал стемы.', 'Первый паттерн уже в студии.', 'Кроссфейдер сегодня главный.', 'Слот D — самый странный.', 'Ссылка в профиле.'][i], hue: '--c2' }
  ]
}))

export const GENRES = [
  { id: 'lofi',   name: 'Lo-fi',    c: '--c1', plays: 41200 },
  { id: 'house',  name: 'House',    c: '--c2', plays: 36800 },
  { id: 'dnb',    name: 'Drum&Bass',c: '--c3', plays: 29400 },
  { id: 'ambient',name: 'Ambient',  c: '--c4', plays: 24100 },
  { id: 'trap',   name: 'Trap',     c: '--c5', plays: 21700 },
  { id: 'synth',  name: 'Synthwave',c: '--c6', plays: 18300 },
  { id: 'folk',   name: 'Folktronica', c: '--c7', plays: 12600 }
]

export function seedChart() {
  const names = ['Кассета nights', 'Плёнка 04', 'Северный бас', 'Трамвай в 6 утра', 'Пыль на виниле', 'Мокрый асфальт', 'Радиокухня', 'Тихий район', 'Стекло и медь', 'Полярный день', 'Автобус 27', 'Комната 12']
  return names.map((n, i) => ({
    id: 't' + i, name: n, artist: PEOPLE[i % 8][0], color: PEOPLE[i % 8][2],
    genre: GENRES[i % 7].id, plays: 48000 - i * 3100 + (i % 3) * 900,
    likes: 4200 - i * 260, delta: [4, -2, 7, 0, 12, -5, 3, -1, 9, 2, -3, 6][i],
    bpm: [112, 124, 174, 88, 96, 128, 104, 90, 140, 118, 100, 122][i],
    scale: ['minor', 'dorian', 'minor', 'penta', 'major', 'minor', 'penta', 'dorian', 'minor', 'major', 'minor', 'dorian'][i],
    seed: 21 + i * 5, week: Array.from({ length: 8 }, (_, k) => 30 + ((i * 7 + k * 13) % 60))
  }))
}

export const ROOMS = [
  { id: 'r1', name: 'Ночная смена', host: 'DJ Пятница', color: '--c1', genre: 'House', listeners: 248, track: 'Плёнка 04', bpm: 124 },
  { id: 'r2', name: 'Тихая комната', host: 'Мираж', color: '--c5', genre: 'Ambient', listeners: 91, track: 'Полярный день', bpm: 78 },
  { id: 'r3', name: 'Разбор треков', host: 'Нота Бене', color: '--c2', genre: 'Разговор', listeners: 173, track: 'Слушаем присланное', bpm: 0 },
  { id: 'r4', name: 'Быстрый этаж', host: 'Луп Лупыч', color: '--c3', genre: 'Drum&Bass', listeners: 132, track: 'Северный бас', bpm: 174 },
  { id: 'r5', name: 'Кухня и радио', host: 'Соня Синтез', color: '--c6', genre: 'Lo-fi', listeners: 205, track: 'Радиокухня', bpm: 96 }
]

export const ACHIEVEMENTS = [
  { id: 'a1', name: 'Первая петля', desc: 'Собран паттерн в студии', got: true },
  { id: 'a2', name: 'Ночной сет', desc: '2 часа в микшере', got: true },
  { id: 'a3', name: 'Слухач', desc: '10 уровней в «Эхо»', got: false },
  { id: 'a4', name: 'Ритм-мастер', desc: 'Точность 95% в реакторе', got: false },
  { id: 'a5', name: 'Голос эфира', desc: 'Своя комната на 100 слушателей', got: false },
  { id: 'a6', name: 'Экспортёр', desc: 'Выгружен WAV', got: false }
]

export function seed() {
  return {
    v: 1,
    user: null,
    mode: 'standard',
    theme: 'dark',
    sound: true,
    glow: true,
    route: 'studio',
    master: { bpm: 112, vol: 0.78, swing: 12, verb: 26, cutoff: 13000, density: 1, speed: 1 },
    studio: {
      slot: 0, steps: 16, scale: 'minor', root: 0,
      slots: [makePattern(7), makePattern(19), makePattern(31), makePattern(53)],
      lead: makeLead(3),
      mix: Object.fromEntries(TRACKS.map(t => [t.id, { gain: 0.85, pan: 0, send: 0.18, mute: false, solo: false }]))
    },
    dj: {
      cross: 0.5,
      a: { playing: true, pitch: 0, hi: 0, mid: 0, lo: 2, filter: 18000, loop: 8, pattern: makeDeck(11) },
      b: { playing: false, pitch: 0, hi: 1, mid: -2, lo: 0, filter: 18000, loop: 8, pattern: makeDeck(29) }
    },
    feed: { posts: seedPosts(), stories: STORIES.map(s => ({ ...s })) },
    chart: seedChart(),
    air: { joined: null, messages: [
      { id: 'm1', name: 'Нота Бене', color: '--c2', text: 'Бочка чуть громче остальных, но качает.' },
      { id: 'm2', name: 'Луп Лупыч', color: '--c3', text: 'Кто автор второго трека? Забрал в сет.' },
      { id: 'm3', name: 'Соня Синтез', color: '--c6', text: 'Реверб на лиде — то, что надо.' }
    ] },
    games: { rhythm: { easy: 0, norm: 0, hard: 0 }, echo: 0 },
    supa: { url: import.meta.env.VITE_SUPABASE_URL || '', key: import.meta.env.VITE_SUPABASE_ANON_KEY || '', table: 'posts', log: [] }
  }
}