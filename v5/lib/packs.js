import { PACKS, INST } from './core'

/* дополнительные паки, собранные из готовых .wav в src/samples */
const EXTRA = [
  { id: 'street', name: 'Drill & Phonk', hue: '--c1', items: [
    ['ddrill', 'Drill Kit', 'drum', { tune: 1, decay: 1.1, snap: 0.9, drive: 0.3, cutoff: 12000, res: 1.2 }],
    ['dphonk', 'Phonk Kit', 'drum', { tune: 0.95, decay: 1.3, snap: 0.8, drive: 0.45, cutoff: 10000, res: 1.4 }] ] },
  { id: 'club', name: 'Club & Techno', hue: '--c6', items: [
    ['dhouse', 'House Kit', 'drum', { tune: 1.05, decay: 0.9, snap: 0.85, drive: 0.2, cutoff: 13000, res: 1 }],
    ['dtechno', 'Techno Kit', 'drum', { tune: 1, decay: 0.8, snap: 1, drive: 0.35, cutoff: 12000, res: 1.6 }] ] },
  { id: 'tex', name: 'Textures & FX', hue: '--c8', items: [
    ['dtex', 'FX Kit', 'drum', { tune: 1, decay: 1.4, snap: 0.4, drive: 0.15, cutoff: 9000, res: 1 }] ] }
]
for (const pk of EXTRA) {
  if (PACKS.find(p => p.id === pk.id)) continue
  PACKS.push(pk)
  for (const [id, name, kind, def] of pk.items) {
    if (!INST.find(i => i.id === id)) INST.push({ id, name, kind, def, pack: pk.id, packName: pk.name, hue: pk.hue })
  }
}
export const EXTRA_KITS = EXTRA.flatMap(p => p.items.map(i => i[0]))
export default EXTRA