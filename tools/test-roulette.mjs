// Tests for the roulette rules + ball. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-roulette.mjs
import assert from 'node:assert'
import * as G from '../src/games/roulette.ts'
import * as P from '../src/roulette/physics.ts'
// wheel + colours
assert.equal(new Set(G.WHEEL).size, 37); assert.equal(G.RED.size, 18)
for (let i = 1; i < 37; i++) assert.notEqual(G.shadeOf(G.WHEEL[i]), G.shadeOf(G.WHEEL[(i % 36) + 1 === 1 ? 0 : i + 1] ?? 0), 'two neighbours with one colour at ' + G.WHEEL[i])
// bets + payouts
const pays = (nums) => [G.nameOf(nums), G.paysOf(nums)].join()
assert.equal(pays([17]), 'straight,35'); assert.equal(pays([17, 18]), 'split,17'); assert.equal(pays([17, 20]), 'split,17'); assert.equal(pays([16, 17, 18]), 'street,11'); assert.equal(pays([17, 18, 20, 21]), 'corner,8')
assert.equal(pays([16, 17, 18, 19, 20, 21]), 'six line,5'); assert.equal(pays([0, 1, 2, 3]), 'corner,8'); assert.equal(pays([0, 2]), 'split,17'); for (const c of G.COLUMNS) { assert.equal(c.length, 12); assert.equal(pays(c), 'column,2') }
for (const f of G.FIELDS) assert.equal(G.paysOf(f.nums), f.half ? 1 : 2)
for (const no of [[3, 4], [1, 3], [17, 19], [15, 16, 17], [3, 4, 6, 7], [0, 5], [0, 1, 3], [2, 3, 4, 5, 6, 7], [5, 5], [37], [-1], [1.5], [1, 2, 3, 4, 5]]) assert.equal(G.nameOf(no), null, no.join())
// every bet loses exactly 1/37 in the long run
const kinds = [...Array.from({ length: 37 }, (_, n) => [n]), [17, 18], [0, 1, 2], [1, 2, 4, 5], ...G.FIELDS.map((f) => f.nums), ...G.COLUMNS]
for (const nums of kinds) { let back = 0; for (let n = 0; n < 37; n++) back += G.returnOf({ nums, amount: 10 }, n); assert.equal(back, 360) }
assert.equal(G.returnOf({ nums: G.FIELDS[3].nums, amount: 10 }, 0, true), 5); assert.equal(G.returnOf({ nums: G.FIELDS[0].nums, amount: 10 }, 0, true), 0)
// the secure random source is fair (chi-square, 36 degrees of freedom: above 78 = less than 1 in 10 000)
const count = Array(37).fill(0), N = 370000; for (let i = 0; i < N; i++) count[G.spinNumber()]++
const chi = count.reduce((s, c) => s + (c - N / 37) ** 2 / (N / 37), 0); assert(chi < 78, 'chi ' + chi)
// the ball: always ends in the chosen pocket, on time, without jumps, whatever the wheel showed before
const times = [], drops = [], hits = [], pockets = Array(37).fill(0); let maxJump = 0, maxExtra = 0
for (let s = 0; s < 3000; s++) {
  const tr = P.spinTrack(s * 7919 + 13), n = s % 37, start = Math.random() * 6.28, extra = P.extraTurn(tr, n, start), end = tr.frames * tr.dt + 0.5
  assert(Math.abs(extra) <= Math.PI + 1e-6); maxExtra = Math.max(maxExtra, Math.abs(extra) / (tr.drop * 0.95) * 1.5)
  const b = P.ballAt(tr, end), under = Math.round(((b.a - P.wheelAngle(tr, start, extra, end)) / P.PITCH)); assert.equal(G.WHEEL[((under % 37) + 37) % 37], n, 'wrong number, seed ' + s)
  assert(Math.abs(P.wrap(b.a - P.wheelAngle(tr, start, extra, end) - under * P.PITCH)) < 1e-3)
  for (let i = 1; i < tr.frames; i++) { assert(Number.isFinite(tr.a[i]) && tr.r[i] > 0.4 && tr.r[i] <= 0.94 && tr.z[i] >= 0 && tr.z[i] < 0.5, `ball away, seed ${s} frame ${i}: ${tr.r[i]} ${tr.z[i]}`); maxJump = Math.max(maxJump, Math.hypot(tr.r[i] - tr.r[i - 1], (tr.a[i] - tr.a[i - 1]) * tr.r[i])) }
  times.push(tr.rest); drops.push(tr.drop); hits.push(tr.hits.length); pockets[tr.pocket]++
}
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * p)].toFixed(1)
console.log(`roulette ok · chi ${chi.toFixed(0)} · ball rests after s 5/50/95/max ${q(times, 0.05)} ${q(times, 0.5)} ${q(times, 0.95)} ${q(times, 1)} · leaves the track ${q(drops, 0.5)} · knocks ${q(hits, 0.05)} / ${q(hits, 0.5)} / ${q(hits, 1)} · biggest step ${maxJump.toFixed(3)} · wheel at most ${maxExtra.toFixed(2)} rad/s faster / slower · pockets of the raw run ${Math.min(...pockets)}-${Math.max(...pockets)}`)
