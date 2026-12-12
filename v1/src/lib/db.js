import { uid, rng, monthKey, prevMonthKey, INSTRUMENTS } from './core'

const P = [
  ['kasseta91', 'Кассета 91', '--c1'], ['notabene', 'Нота Бене', '--c2'], ['djfri', 'DJ Пятница', '--c4'],
  ['mirage', 'Мираж', '--c5'], ['loopych', 'Луп Лупыч', '--c3'], ['sonya', 'Соня Синтез', '--c6'],
  ['timbeats', 'Битмейкер Тим', '--c7'], ['nordchoir', 'Хор Севера', '--c8']
]
const TITLES = ['Плёнка 04', 'Северный бас', 'Трамвай в 6 утра', 'Пыль на виниле', 'Мокрый асфальт', 'Радиокухня', 'Тихий район', 'Стекло и медь', 'Полярный день', 'Автобус 27', 'Комната 12', 'Кассета nights', 'Ночная смена', 'Ленточный шум']
const G = ['Lo-fi Hip-Hop', 'Drum & Bass', 'Trip-Hop', 'Boom Bap', 'Deep House', 'Lo-fi Hip-Hop', 'Ambient', 'Synthwave', 'Downtempo', 'UK Garage', 'Techno', 'Trap', 'Tech House', 'Phonk']
const BPM = [88, 174, 92, 96, 122, 84, 70, 112, 86, 134, 130, 145, 126, 150]

export function seedDB() {
  const now = Date.now()
  const cm = monthKey(), pm = prevMonthKey()
  const users = P.map((p, i) => ({
    id: 'u' + i, username: p[0], name: p[1], hue: p[2],
    email: `${p[0]}@rezonans.local`, pass: null, salt: null, verified: true, local: true,
    birth: new Date(1994 + (i % 9), i % 12, 8 + i).toISOString().slice(0, 10),
    created: now - (i + 4) * 864e5, workspace: i % 3 === 0 ? 'full' : 'simple',
    bio: ['Собираю биты из плёнки и дождя.', 'Сведение — это терпение.', 'Пятница значит пятницу.', 'Тихая музыка для громких мыслей.', 'Лупы, лупы и ещё раз лупы.', 'Синтезаторы вместо слов.', 'Бас прежде всего.', 'Поём севером.'][i],
    privacy: { profile: 'all', dm: i % 4 === 0 ? 'friends' : 'all', stories: i % 3 === 0 ? 'followers' : 'all' },
    birthChanged: 0
  }))
  const tracks = TITLES.map((n, i) => {
    const r = rng(100 + i * 13)
    const cur = Math.round(9000 + r() * 42000), prev = Math.round(7000 + r() * 40000)
    return {
      id: 't' + i, ownerId: users[i % 8].id, name: n, genre: G[i], bpm: BPM[i], bars: 4,
      seed: 21 + i * 7, scale: ['minor', 'dorian', 'penta', 'major'][i % 4], root: [0, 5, 7, 3][i % 4],
      energy: 0.25 + (i % 6) * 0.13, likes: [], createdAt: now - (30 - i) * 864e5,
      plays: { [pm]: prev, [cm]: cur }, region: null
    }
  })
  const posts = [
    ['Собрал бит из записи дождя на балконе. Бочку пропустил через ленту — стало тепло. Луп прикрепила, забирайте в свою студию.', 0, 0],
    ['Три часа сводил бас с бочкой. Секрет скучный: сайдчейн и минус 3 дБ на 120 Гц. Магии нет, есть терпение.', 1, 1],
    ['Выкладываю черновик. Не знаю, оставлять ли этот лид — звучит как сломанная карусель, и мне это нравится.', 3, 2],
    ['Сегодня в эфире разбираю ваши треки. Приносите то, что не получается — так полезнее.', 2, null],
    ['Пятилетний брат сел за простую студию и за десять минут собрал петлю, которую я бы не собрал.', 4, 4],
    ['Свёл трек целиком в браузере и выгрузил WAV. Ни одного плагина.', 5, 5],
    ['Плейлист для ночной дороги: восемь треков, все медленные. Порядок важен.', 6, null],
    ['Ищем баса на запись. Читать ноты не обязательно, слышать — обязательно.', 7, 8]
  ].map((b, i) => ({
    id: 'p' + i, authorId: users[b[1]].id, text: b[0], at: now - (i + 1) * 42e5,
    trackId: b[2] === null ? null : tracks[b[2]].id, repostOf: null,
    likes: users.slice(0, (i * 3 + 2) % 8).map(u => u.id),
    comments: [{ id: 'c' + i, authorId: users[(i + 3) % 8].id, at: now - (i + 1) * 36e5, text: ['Бочка сидит идеально.', 'Забрал в сет, спасибо.', 'Лид оставляй, он живой.', 'Буду слушать.', 'Вот это поворот.', 'Экспорт проверил — чисто.', 'Порядок решает.', 'Написал в личку.'][i] }]
  }))
  const stories = users.slice(0, 5).map((u, i) => ({
    id: 's' + i, authorId: u.id, at: now - i * 36e5, expires: now + 864e5,
    kind: i === 1 ? 'track' : i === 3 ? 'poll' : 'text',
    text: ['Зал пустой, звук огромный.', 'Новый трек уже в профиле.', 'Первый паттерн готов.', 'Какой бас оставить?', 'Экспорт прямо из браузера.'][i],
    trackId: i === 1 ? tracks[1].id : null,
    poll: i === 3 ? { q: 'Какой бас оставить?', a: [{ t: 'Сабовый', votes: [users[2].id] }, { t: 'Плёночный', votes: [users[4].id, users[5].id] }] } : null,
    audience: u.privacy.stories, reactions: [], views: []
  }))
  const follows = [], friends = []
  users.forEach((u, i) => { users.forEach((v, j) => { if (i !== j && (i + j) % 3 === 0) follows.push({ from: u.id, to: v.id }) }) })
  friends.push({ id: 'f0', a: users[0].id, b: users[1].id, state: 'accepted', by: users[0].id })
  friends.push({ id: 'f1', a: users[0].id, b: users[4].id, state: 'accepted', by: users[4].id })
  friends.push({ id: 'f2', a: users[2].id, b: users[0].id, state: 'pending', by: users[2].id })

  const chats = [{
    id: 'g0', kind: 'group', title: 'Сведение по ночам', members: users.slice(0, 5).map(u => u.id),
    msgs: [
      { id: 'm0', authorId: users[1].id, at: now - 72e5, text: 'Кто слушал новый бас? Он слишком узкий?', attach: null },
      { id: 'm1', authorId: users[4].id, at: now - 66e5, text: 'Узкий, но качает. Добавь верх на 3 кГц.', attach: { type: 'track', id: tracks[1].id } }
    ]
  }]
  const projects = [{
    id: 'pr0', ownerId: users[0].id, name: 'Дождь на балконе', bpm: 88, bars: 4, genre: 'Lo-fi Hip-Hop',
    root: 0, scale: 'minor', snap: true, region: { start: 0, end: 8 }, loop: false, clips: [],
    tracks: [
      { id: 'k1', name: 'Бочка и хэт', inst: 'kit', gain: 0.9, pan: 0, send: 0.12, mute: false, solo: false, params: { ...INSTRUMENTS[6].def } },
      { id: 'k2', name: 'Плёночный бас', inst: 'bass', gain: 0.8, pan: -0.15, send: 0.1, mute: false, solo: false, params: { ...INSTRUMENTS[2].def } },
      { id: 'k3', name: 'Пэд', inst: 'pad', gain: 0.55, pan: 0.2, send: 0.4, mute: false, solo: false, params: { ...INSTRUMENTS[3].def } }
    ],
    notes: [], automation: [], updatedAt: now - 36e5
  }]
  const r0 = rng(7)
  projects[0].notes = Array.from({ length: 42 }, (_, i) => {
    const tk = projects[0].tracks[i % 3]
    const isDrum = tk.inst === 'kit'
    return {
      id: 'n' + i, trackId: tk.id,
      t: Math.floor(i / 3) * 0.5 + (i % 3) * 0.125,
      len: isDrum ? 0.25 : 0.5 + r0() * 0.75,
      pitch: isDrum ? 36 + (i % 4) * 2 : 48 + [0, 3, 7, 10, 12][Math.floor(r0() * 5)],
      vel: 0.55 + r0() * 0.45, fx: { drive: 0.2, tone: 0.5 }
    }
  })
  projects[0].automation = [{ id: 'a0', trackId: 'k3', param: 'cutoff', points: [{ t: 0, v: 0.25 }, { t: 8, v: 0.85 }, { t: 16, v: 0.35 }] }]

  const levels = [{
    id: 'lv0', ownerId: users[4].id, name: 'Прыжки по плёнке', trackId: tracks[13].id, difficulty: 'norm',
    obstacles: Array.from({ length: 26 }, (_, i) => ({ beat: 4 + i * 2, lane: i % 3, type: i % 5 === 4 ? 'saw' : 'block' })),
    best: {}, at: now - 5 * 864e5
  }]
  const rooms = [{
    id: 'rm0', ownerId: users[2].id, name: 'Ночная смена', live: true,
    playlist: [tracks[10].id, tracks[12].id, tracks[6].id], logic: 'order', index: 0,
    listeners: [users[0].id, users[4].id, users[5].id],
    msgs: [
      { id: 'rm_m0', authorId: users[1].id, at: now - 30e5, text: 'Бочка чуть громче остальных, но качает.' },
      { id: 'rm_m1', authorId: users[4].id, at: now - 24e5, text: 'Кто автор второго? Забрал в сет.' }
    ]
  }, {
    id: 'rm1', ownerId: users[3].id, name: 'Тихая комната', live: false,
    playlist: [tracks[8].id, tracks[6].id], logic: 'shuffle', index: 0, listeners: [users[6].id], msgs: []
  }]

  return {
    v: 3, users, session: null, mail: [], codes: [], posts, stories, tracks, projects, chats,
    follows, friends, blocks: [], reports: [], levels, rooms,
    charts: { month: cm, rank: {}, prevRank: {} },
    player: { src: null, playing: false, pos: 0, len: 0, title: '', author: '', authorId: null },
    ui: { theme: 'dark', sound: true, glow: true, density: 1, speed: 1, mailOpen: false }
  }
}