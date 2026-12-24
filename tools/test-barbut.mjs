// Tests for src/games/barbut.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-barbut.mjs
import assert from 'node:assert'
import * as B from '../src/games/barbut.ts'
const out = { win: 0, lose: 0, pass: 0 }
for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) out[B.outcomeOf([a, b])]++
assert.deepEqual(out, { win: 5, lose: 5, pass: 26 })
const start = (n, fun = false) => {
  const s = B.emptyState(); s.fun = fun
  const ps = Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'P' + i }))
  B.setSeats(s, ps, 0); for (const p of ps) B.act(s, p.pid, { a: 'in', value: true }, 'p0', 0)
  return [s, ps]
}
const hand = { a: 'throw', power: 0.5, x: 0, z: 0, dx: 1, dz: -1 }
{ // alone: only for fun, with a bot
  assert.equal(start(1)[0].phase, 'lobby')
  const [s] = start(1, true); assert.equal(s.phase, 'throw'); assert.equal(s.pot, 0); assert(s.players[1].bot)
}
{ // only the player with the turn may throw; leaving = out; broken numbers from the net do no harm
  const [s, ps] = start(3); assert.equal(s.pot, 15); const t = s.turn
  assert.equal(B.act(s, 'p' + ((t + 1) % 3), hand, 'p0', 1), false)
  assert(B.act(s, 'p' + t, { a: 'throw', power: NaN, x: 'a', z: 1e9, dx: null, dz: undefined }, 'p0', 1, () => [3, 4]))
  assert(B.isView(JSON.parse(JSON.stringify(B.viewFor(s, 'p1', 5)))))
  assert(B.tick(s, 1 + s.showMs)); assert.equal(s.turn, (t + 1) % 3)
  B.setSeats(s, ps.filter((p) => p.pid !== 'p' + s.turn), 9); assert.equal(s.turn, (t + 2) % 3)
  B.act(s, 'p' + s.turn, hand, 'p0', 10, () => [2, 1]); B.tick(s, 10 + s.showMs)
  assert.equal(s.phase, 'end'); assert.deepEqual(s.payouts, { ['p' + t]: 15 })
}
{ // the thrower leaves while their winning dice still roll: no win for them
  const [s, ps] = start(2); const t = s.turn
  B.act(s, 'p' + t, hand, 'p0', 1, () => [6, 6]); B.setSeats(s, ps.filter((p) => p.pid !== 'p' + t), 2)
  assert.equal(s.phase, 'end'); assert.deepEqual(s.payouts, { ['p' + (1 - t)]: 10 })
}
// whole games: always one winner, the pot goes out once, every seat has the same chance
const wins = [0, 0, 0], N = 1500; let throws = 0
for (let g = 0; g < N; g++) {
  const n = g % 3 === 0 ? 2 : 3
  const [s] = start(n); let now = 0
  for (let k = 0; s.phase !== 'end'; k++) { assert(k < 3000); if (s.phase === 'throw') { B.act(s, s.players[s.turn].pid, hand, 'p0', now); throws++ } else now += s.showMs; B.tick(s, now) }
  assert.equal(Object.values(s.payouts).reduce((a, b) => a + b, 0), 5 * n)
  if (n === 3) wins[+s.winner[1]]++
  B.act(s, 'p0', { a: 'again' }, 'p0', now); assert.equal(s.phase, 'lobby')
}
const e = (N * 2) / 9; assert(wins.every((w) => Math.abs(w - e) < 5 * Math.sqrt(e)), 'unfair ' + wins)
console.log('barbut ok · throws per game', (throws / N).toFixed(1), '· wins of 3 players', wins.join(' '))
