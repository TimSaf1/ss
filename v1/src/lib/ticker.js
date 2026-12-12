const subs = new Set()
let raf = 0, last = 0
function loop(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t
  for (const f of Array.from(subs)) { try { f(t, dt) } catch (e) { console.error(e) } }
  raf = subs.size ? requestAnimationFrame(loop) : 0
}
export function onTick(f) {
  subs.add(f)
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop) }
  return () => subs.delete(f)
}