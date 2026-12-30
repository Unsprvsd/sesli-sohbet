// Tests for src/games/aviatorTable.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-aviator-table.mjs
import assert from 'node:assert'
import * as T from '../src/games/aviatorTable.ts'
import { multAt, timeOf } from '../src/games/aviator.ts'
const ppl = (n) => Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'P' + i }))
const table = (n) => { const s = T.emptyState(); T.setSeats(s, ppl(n), 1000); return s }
const act = (s, i, action, t = 1000) => T.act(s, 'p' + i, action, 'p0', t)
const ok = (s, i, t) => assert(T.isView(JSON.parse(JSON.stringify(T.viewFor(s, 'p' + i, t)))))
{ // junk bets, 4 s for the bets, the end stays secret, late but honest takes, paying
  const s = table(3)
  for (const [amount, auto] of [[-1, 0], [501, 0], [1.5, 0], ['x', 0], [NaN, 0], [5, 1], [5, 101], [5, -2], [5, 'x']]) assert.equal(act(s, 0, { a: 'bet', amount, auto }), false)
  assert(act(s, 0, { a: 'bet', amount: 10, auto: 0 })); assert(act(s, 1, { a: 'bet', amount: 20, auto: 1.5 })); assert(act(s, 2, { a: 'bet', amount: 7, auto: 0 }))
  assert.equal(act(s, 0, { a: 'take', x: 1.5 }), false); assert.equal(T.tick(s, 1000 + 3999), false); ok(s, 0, 2000)
  assert(T.tick(s, 5000, () => 2.5)); assert.equal(s.phase, 'fly'); ok(s, 0, 5000)
  const at = (x) => 5001 + Math.ceil(timeOf(x) * 1000)
  T.tick(s, at(2)); assert.equal(s.players[1].out, 1.5)
  assert(!JSON.stringify(T.viewFor(s, 'p0', at(2))).includes('2.5')) // nobody can read the end
  assert.equal(act(s, 0, { a: 'take', x: 2.2 }, at(2)), false) // from the future
  assert.equal(act(s, 0, { a: 'take', x: 1 }, at(1.02)), false)
  T.tick(s, at(2.5) + 200); assert.equal(T.viewFor(s, 'p0', at(2.5) + 200).end, 2.5); ok(s, 0, at(2.5) + 200)
  assert.equal(act(s, 0, { a: 'take', x: 2.51 }, at(2.5) + 700), false) // the plane was gone
  assert(act(s, 0, { a: 'take', x: 2.45 }, at(2.5) + 700)) // pressed in time, arrived late
  assert.equal(act(s, 0, { a: 'take', x: 2.46 }, at(2.5) + 700), false); assert.equal(s.phase, 'fly')
  assert(act(s, 2, { a: 'bet', amount: 9, auto: 3 }, at(2.5))) // for the next flight
  const e = at(2.5) + T.GRACE_MS; assert(T.tick(s, e)); assert.equal(s.phase, 'end'); assert.deepEqual(s.came, [2.5]); ok(s, 2, e)
  assert.deepEqual(s.history.at(-1).puts, { p0: 10, p1: 20, p2: 7 }); assert.deepEqual(s.history.at(-1).won, { p0: 24, p1: 30 })
  assert(act(s, 2, { a: 'cap', max: 4 }, e)); assert(T.tick(s, e + T.END_MS)); assert.equal(s.phase, 'bet'); assert.deepEqual(s.players.map((p) => p.bet), [null, null, { amount: 4, auto: 3 }])
  // nobody bets: it flies all the same, without points
  act(s, 2, { a: 'bet', amount: 0, auto: 0 }); assert(T.tick(s, 1e6, () => 1)); assert(T.tick(s, 1e6 + T.GRACE_MS)); assert.equal(s.history.length, 1); assert.deepEqual(s.came, [1, 2.5])
}
{ // the top pays everybody; somebody leaves: auto still works, then the seat is free; an auto above the end loses
  const s = table(3); act(s, 0, { a: 'bet', amount: 5, auto: 0 }); act(s, 1, { a: 'bet', amount: 5, auto: 3 }); T.tick(s, 5000, () => 100); T.setSeats(s, ppl(1), 6000); assert.equal(s.players.length, 2)
  T.tick(s, 1e6); assert.deepEqual(s.history.at(-1).won, { p0: 500, p1: 15 }); T.tick(s, 2e6); assert.equal(s.players.length, 1)
  act(s, 0, { a: 'bet', amount: 5, auto: 3 }); T.tick(s, 3e6, () => 2.99); T.tick(s, 4e6); assert.deepEqual(s.history.at(-1).won, {})
}
{ // for fun: only the opener, from the next bets on; never more than I have
  const s = table(2); assert.equal(act(s, 1, { a: 'fun', value: true }), false); act(s, 1, { a: 'bet', amount: 5, auto: 0 }); assert(act(s, 0, { a: 'fun', value: true })); assert.equal(s.fun, false)
  T.tick(s, 5000, () => 1); T.tick(s, 9000); T.tick(s, 19000); assert.equal(s.fun, true); assert.equal(act(s, 0, { a: 'bet', amount: 201, auto: 0 }), false); assert(act(s, 0, { a: 'bet', amount: 200, auto: 2 }))
  T.tick(s, 29000, () => 2); assert.equal(s.players[0].chips, 0); T.tick(s, 60000); assert.equal(s.players[0].chips, 400); assert.equal(s.history.length, 1); act(s, 1, { a: 'bet', amount: 500, auto: 0 }); T.tick(s, 70000); assert.equal(s.players[1].bet, null)
}
{ // many flights with an auto: about 97 % comes back
  let put = 0, back = 0, t = 1e4, seed = 7; const s = table(1), rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const { pickEnd } = await import('../src/games/aviator.ts')
  for (let k = 0; k < 40000; k++) { act(s, 0, { a: 'bet', amount: 100, auto: 2 }); t += T.BET_MS; assert(T.tick(s, t, () => pickEnd(rnd()))); t += 1e5; assert(T.tick(s, t)); const h = s.history.at(-1); put += h.puts.p0; back += h.won.p0 ?? 0; t += 1e4; assert(T.tick(s, t)) }
  assert(Math.abs(back / put - 0.97) < 0.02); assert.equal(multAt(0), 1); console.log(`aviator table ok · ${((back / put) * 100).toFixed(1)} % came back`)
}
