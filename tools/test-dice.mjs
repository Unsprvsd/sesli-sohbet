// Tests for src/dice/physics.ts: thousands of throws.
// Run: node --experimental-strip-types tools/test-dice.mjs
import assert from 'node:assert'
import * as D from '../src/dice/physics.ts'
const r = D.rng(42), times = [], tries = [], ms = []
let jump = 0, low = 0
for (let k = 0; k < 1500; k++) {
  const n = 1 + (k % 6)
  const t = { seed: Math.floor(r() * 2 ** 32), values: D.rollValues(n), power: r(), x: (r() - 0.5) * 14, z: (r() - 0.5) * 9, dx: r() - 0.5, dz: r() - 0.5 }
  const t0 = performance.now(), T = D.throwTrack(t); ms.push(performance.now() - t0)
  times.push(T.frames * T.dt); tries.push(T.tries)
  T.poses.forEach((list, i) => {
    const e = list.at(-1)
    assert.equal(D.topNumber(e.q), t.values[i], 'wrong number on top')
    assert(Math.max(...D.SIDES.map((s) => D.rotate(e.q, s.dir)[1])) > 0.99999, 'not flat')
    assert(Math.abs(e.p[1] - 0.5) < 1e-6, 'not on the table')
    assert(Math.abs(e.p[0]) < D.TRAY.w / 2 && Math.abs(e.p[2]) < D.TRAY.d / 2, 'outside')
    for (let j = 0; j < i; j++) { const o = T.poses[j].at(-1); assert(Math.hypot(o.p[0] - e.p[0], o.p[2] - e.p[2]) > 1.36, 'dice touch') }
    for (let f = 1; f < list.length; f++) { jump = Math.max(jump, Math.hypot(...[0, 1, 2].map((m) => list[f].p[m] - list[f - 1].p[m]))); low = Math.min(low, list[f].p[1] - 0.5) }
  })
  if (k % 100 === 0) assert.deepEqual(D.throwTrack(t).poses, T.poses, 'not repeatable')
}
const c = [0, 0, 0, 0, 0, 0]; for (const v of D.rollValues(600000)) c[v - 1]++
const chi = c.reduce((a, x) => a + (x - 1e5) ** 2 / 1e5, 0); assert(chi < 25, 'unfair ' + c)
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)]
console.log('ok · time s 5/50/95/max', [0.05, 0.5, 0.95, 0.9999].map((p) => q(times, p).toFixed(2)).join(' '), '· retried', tries.filter(Boolean).length, 'max', Math.max(...tries), '· ms 50/max', q(ms, 0.5).toFixed(1), Math.max(...ms).toFixed(0), '· biggest step', jump.toFixed(2), '· lowest', low.toFixed(3), '· fair', c.join(' '), 'chi', chi.toFixed(1))
