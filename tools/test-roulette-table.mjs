// Tests for src/games/rouletteTable.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-roulette-table.mjs
import assert from 'node:assert'
import * as T from '../src/games/rouletteTable.ts'
import { FIELDS } from '../src/games/roulette.ts'
const RED = FIELDS.find((f) => f.label === 'red').nums, ppl = (n) => Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'P' + i })), table = (n) => { const s = T.emptyState(); T.setSeats(s, ppl(n), 0); return s }
const act = (s, i, action, t = 0) => T.act(s, 'p' + i, action, 'p0', t)
{ // limits, junk, taking back, the clock starts with the first chip
  const s = table(2); assert.equal(T.tick(s, 1e9), false)
  for (const [nums, amount] of [[[1, 5], 5], [[17], 0], [[17], -5], [[17], 'x'], [[17], NaN], [[17], 501], ['17', 5], [null, 5], [[40], 5], [[17.5], 5]]) assert.equal(act(s, 0, { a: 'bet', nums, amount }), false)
  assert(act(s, 0, { a: 'bet', nums: [17], amount: 5 }, 1000)); assert(act(s, 0, { a: 'bet', nums: [17], amount: 5 }, 9000)); assert.equal(s.players[0].bets[0].amount, 10); assert.equal(s.since, 1000)
  assert.equal(T.tick(s, 1000 + T.BET_MS - 1), false); assert(act(s, 0, { a: 'unbet', nums: [17] })); assert.equal(T.tick(s, 1e9), false); assert.equal(act(s, 5, { a: 'bet', nums: [17], amount: 5 }), false); assert.equal(act(s, 1, { a: 'fun', value: true }), false)
  for (const nums of [[1], [2], [3]]) act(s, 0, { a: 'bet', nums, amount: 500 }); assert.equal(T.totalOf(s.players[0].bets), 1000); assert(act(s, 0, { a: 'cap', max: 600 })); assert.deepEqual(s.players[0].bets.map((b) => b.amount), [500, 100]); assert.equal(act(s, 0, { a: 'cap', max: 600 }), false)
}
{ // a round: everybody ready = the wheel starts; bets are closed; paid once; same again
  const s = table(2); act(s, 0, { a: 'bet', nums: [17], amount: 5 }); act(s, 0, { a: 'bet', nums: RED, amount: 10 }); act(s, 1, { a: 'bet', nums: [16, 17, 19, 20], amount: 4 }); act(s, 0, { a: 'ready', value: true }); assert.equal(T.tick(s, 10, () => 17), false); act(s, 1, { a: 'ready', value: true })
  assert(T.tick(s, 10, () => 17)); assert.equal(s.phase, 'spin'); assert.equal(act(s, 0, { a: 'bet', nums: [17], amount: 5 }), false); const v = T.viewFor(s, 'p1', 20); assert(T.isView(JSON.parse(JSON.stringify(v)))); assert.equal(v.me, 1)
  const ms = T.spinMs(s.spin); assert(ms > 5500 && ms < 10500); assert.equal(T.tick(s, 10 + ms), false); assert(T.tick(s, 10 + ms + 300)); assert.equal(s.phase, 'end'); assert.deepEqual(s.came, [17])
  assert.deepEqual(s.history.at(-1).puts, { p0: 15, p1: 4 }); assert.deepEqual(s.history.at(-1).won, { p0: 180, p1: 36 }); T.tick(s, 1e6); assert.equal(s.phase, 'bet'); assert.equal(s.players[0].bets.length, 0); assert(act(s, 0, { a: 'again' }, 1e6)); assert.equal(T.totalOf(s.players[0].bets), 15)
  // somebody leaves while the ball runs: still paid, then the seat is free
  T.tick(s, 1e6 + T.BET_MS, () => 0); T.setSeats(s, ppl(1).map((p) => ({ ...p, pid: 'p1' })), 1e6 + T.BET_MS + 1); assert.equal(s.players.length, 2); T.tick(s, 3e6); assert.deepEqual(s.history.at(-1).won, {}); T.tick(s, 4e6); assert.deepEqual(s.players.map((p) => p.pid), ['p1'])
}
{ // all in: more than the table's limits, on top of other bets; paid in full; same again; play chips: never more than I have
  const s = table(1); act(s, 0, { a: 'bet', nums: [17], amount: 300 }); assert.equal(act(s, 0, { a: 'bet', nums: [17], amount: 4000 }), false)
  for (const amount of [0, -1, 'x', NaN, T.MAX_ALL_IN]) assert.equal(act(s, 0, { a: 'allin', nums: [17], amount }), false); assert.equal(act(s, 0, { a: 'allin', nums: [1, 5], amount: 10 }), false)
  assert(act(s, 0, { a: 'allin', nums: [17], amount: 4000 })); assert.equal(s.players[0].bets[0].amount, 4300); assert.equal(act(s, 0, { a: 'bet', nums: [3], amount: 1 }), false); assert(act(s, 0, { a: 'cap', max: 4299 })); assert.equal(T.totalOf(s.players[0].bets), 4299)
  act(s, 0, { a: 'ready', value: true }); assert(T.tick(s, 10, () => 17)); assert(T.tick(s, 60000)); assert.equal(s.history.at(-1).puts.p0, 4299); assert.equal(s.history.at(-1).won.p0, 4299 * 36); assert(T.isView(JSON.parse(JSON.stringify(T.viewFor(s, 'p0', 60000))))); T.tick(s, 1e6); assert(act(s, 0, { a: 'again' }, 1e6)); assert.equal(T.totalOf(s.players[0].bets), 4299)
  act(s, 0, { a: 'fun', value: true }); assert.equal(act(s, 0, { a: 'allin', nums: RED, amount: T.FUN_CHIPS + 1 }), false); assert(act(s, 0, { a: 'allin', nums: RED, amount: T.FUN_CHIPS }))
}
// many rounds with play chips: chips are only won and lost by the payouts
let rounds = 0, put = 0, back = 0
for (let g = 0; g < 60; g++) {
  const s = table(1 + (g % 6)); act(s, 0, { a: 'fun', value: true }); let t = 0
  for (let k = 0; k < 12; k++) {
    t += 1000; for (let i = 0; i < s.players.length; i++) for (let b = 0; b < 4; b++) act(s, i, { a: 'bet', nums: Math.random() < 0.5 ? RED : [Math.floor(Math.random() * 37)], amount: 1 + Math.floor(Math.random() * 60) }, t)
    s.players.forEach((p, i) => p.bets.length || assert(act(s, i, { a: 'bet', nums: RED, amount: 1 }, t)))
    const was = s.players.map((p) => [p.chips, T.totalOf(p.bets)]); assert(was.every(([c, b]) => b <= c)); t += T.BET_MS + 1; assert(T.tick(s, t)); t += 20000; assert(T.tick(s, t)); s.players.forEach((p, i) => { assert.equal(p.chips, was[i][0] - was[i][1] + p.back); put += was[i][1]; back += p.back }); assert.equal(s.history.length, 0); assert(T.isView(JSON.parse(JSON.stringify(T.viewFor(s, 'p0', t))))); t += 9999; assert(T.tick(s, t)); assert(s.players.every((p) => p.chips > 0)); rounds++
  }
}
console.log(`roulette table ok · ${rounds} rounds · ${((back / put) * 100).toFixed(0)} % came back (97.3 in the long run)`)
