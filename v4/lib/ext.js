/* Модуль не импортирует состояние: всё передаётся аргументами, циклов и_missing-экспортов нет */

export const SYNTH_MODELS = [
  { id: 'vortex', name: 'Rezonans Vortex', analog: 'Serum-подобный', base: 'lsaw', sustain: false, extra: { unison: 3, oscMix: 0.4, fm: 0 } },
  { id: 'polysix', name: 'Rezonans Polysix', analog: 'Sylenth-подобный', base: 'pwarm', sustain: true, extra: { unison: 2, oscMix: 0.5, fm: 0.1 } },
  { id: 'monolith', name: 'Rezonans Monolith', analog: 'Moog-подобный', base: 'bsyn', sustain: false, extra: { unison: 1, oscMix: 0.3, fm: 0.2 } },
  { id: 'glasswing', name: 'Rezonans Glasswing', analog: 'PCM-подобный', base: 'pglass', sustain: true, extra: { unison: 4, oscMix: 0.6, fm: 0.3 } },
  { id: 'concert', name: 'Rezonans Concert', analog: 'Рояль-подобный', base: 'kgrand', sustain: true, extra: { unison: 1, oscMix: 0.2, fm: 0.05 } }
]
export const model = id => SYNTH_MODELS.find(m => m.id === id) || null

export const RUN_THEMES = {
  classic: { name: 'Классика', tempo: 1, bg0: '--bg2', bg1: '--ch2', ground: '--c5', grid: '--ln', player: '--c3', spike: '--c1', block: '--c4', glow: 16 },
  slowmo: { name: 'Слоу-мо', tempo: 0.55, bg0: '--sf', bg1: '--ch1', ground: '--c2', grid: '--c2', player: '--c7', spike: '--c5', block: '--c2', glow: 26 },
  speed: { name: 'Спидран', tempo: 1.6, bg0: '--bg', bg1: '--ch2', ground: '--c1', grid: '--c1', player: '--c2', spike: '--c4', block: '--c1', glow: 10 }
}
export const runMode = id => RUN_THEMES[id] || RUN_THEMES.classic

export function notifications(st, u) {
  const week = Date.now() - 7 * 864e5
  const followed = new Set(st.follows.filter(f => f.from === u.id).map(f => f.to))
  const news = st.posts
    .filter(p => followed.has(p.authorId) && p.at > week)
    .slice(0, 8)
    .map(p => ({ id: 'n' + p.id, kind: 'news', at: p.at, userId: p.authorId, text: p.text.slice(0, 90), to: '/feed' }))
  const msgs = st.chats
    .filter(c => c.members.some(m => m.userId === u.id))
    .map(c => ({ c, last: c.msgs[c.msgs.length - 1] }))
    .filter(x => x.last && x.last.authorId !== u.id)
    .map(x => ({ id: 'm' + x.c.id, kind: 'msg', at: x.last.at, userId: x.last.authorId, text: x.last.text.slice(0, 70), to: '/chats' }))
  const react = []
  st.posts.filter(p => p.authorId === u.id).forEach(p =>
    p.likes.forEach(l => react.push({ id: 'r' + p.id + l, kind: 'react', at: p.at, userId: l, text: 'понравилась запись «' + p.text.slice(0, 40) + '…', to: '/feed' })))
  st.stories.filter(s => s.authorId === u.id).forEach(s =>
    s.reactions.forEach(r => react.push({ id: 'sr' + s.id + r.userId, kind: 'react', at: s.at, userId: r.userId, text: 'реакция ' + r.emoji + ' на сторис', to: '/feed' })))
  const friends = st.friends
    .filter(f => f.state === 'pending' && f.b === u.id)
    .map(f => ({ id: 'f' + f.id, kind: 'friend', at: Date.now(), userId: f.a, fid: f.id, text: 'заявка в друзья', to: '/profile' }))
  return { news, msgs, react: react.slice(0, 12), friends }
}
export const notifCount = n => n.news.length + n.msgs.length + n.react.length + n.friends.length