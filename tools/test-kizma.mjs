// Tests for src/games/kizma.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-kizma.mjs [part] [parts]
// 400 games with real dice physics take minutes: start parts 0..7 of 8 at the same time (all parts = all games).
import assert from 'node:assert'
import * as K from '../src/games/kizma.ts'
const [part, parts] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 1)]
const hand = { a: 'throw', power: 0.5, x: 0, z: 0, dx: 1, dz: -1 }
const ppl = (n) => Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'P' + i }))
const table = (n, fill = true, stake = 5) => {
  const s = K.emptyState(), ps = ppl(n); K.setSeats(s, ps, 0)
  if (!fill) assert(K.act(s, 'p0', { a: 'fill', value: false }, 'p0', 0))
  if (stake !== 5) assert(K.act(s, 'p0', { a: 'stake', stake, fun: false }, 'p0', 0))
  for (const p of ps) K.act(s, p.pid, { a: 'in', value: true }, 'p0', 0)
  return [s, ps]
}
/** the player on turn throws v; the clock runs until something else is asked */
let now = 0
const throwV = (s, v) => { assert.equal(s.phase, 'throw'); assert(K.act(s, s.seats[s.turn].pid, hand, 'p0', now, () => [v])); now += 9999; K.tick(s, now) }
const land = (s) => { assert.equal(s.phase, 'move'); now += 9999; K.tick(s, now) }

{ // seats: alone without bots does not start; two people sit across from each other
  assert.equal(table(1, false)[0].phase, 'lobby')
  const [a] = table(2, false); assert.deepEqual(a.seats.map((p) => p.color), [0, 2])
  const [b] = table(2); assert.deepEqual(b.seats.map((p) => p.pid), ['p0', 'bot-1', 'p1', 'bot-2']); assert.equal(b.pot, 10)
  assert.equal(table(4)[0].seats.filter((p) => p.bot).length, 0)
  const s = K.emptyState(); K.setSeats(s, ppl(5), 0); assert.equal(s.seats.length, 4)
  assert.equal(K.act(s, 'p1', { a: 'stake', stake: 9, fun: false }, 'p0', 0), false)
}
{ // three tries, a 6 brings one out and throws again, then one throw per turn
  const [s] = table(2, false); const me = s.turn
  throwV(s, 3); throwV(s, 2); assert.equal(s.turn, me); throwV(s, 1); assert.notEqual(s.turn, me)
  const you = s.turn; throwV(s, 6); assert.equal(s.move.to, 0); land(s); assert.equal(s.turn, you)
  throwV(s, 4); land(s); assert.equal(s.seats[you].pawns.filter((x) => x === 4).length, 1); assert.equal(s.turn, me)
  assert.equal(K.act(s, s.seats[you].pid, hand, 'p0', now), false)
}
{ // hitting: colour 2 stands on its square 5 = ring 25 = colour 0's square 25
  const [s] = table(2, false); s.turn = 0; s.seats[0].pawns = [22, -1, -1, -1]; s.seats[1].pawns = [5, -1, -1, -1]
  throwV(s, 3); assert.deepEqual(s.move.hit, { seat: 1, pawn: 0 }); assert.equal(s.seats[1].pawns[0], -1)
}
{ // the goal: exact, no jumping, not onto my own; a choice is asked; pick checks
  const p = { color: 0, pawns: [38, 41, -1, 0] }
  assert.equal(K.target(p, 0, 2), 40); assert.equal(K.target(p, 0, 3), null); assert.equal(K.target(p, 0, 4), null)
  assert.equal(K.target(p, 1, 2), 43); assert.equal(K.target(p, 1, 3), null); assert.equal(K.target(p, 2, 6), null); assert.equal(K.target(p, 2, 5), null)
  assert.equal(K.target({ pawns: [39, 40, -1, -1] }, 0, 2), null, 'jumped over 40')
  const [s] = table(2, false); s.turn = 0; s.seats[0].pawns = [10, 3, -1, -1]; throwV(s, 2); assert.equal(s.phase, 'pick')
  for (const pawn of [2, 7, -1, 'x', undefined]) assert.equal(K.act(s, 'p0', { a: 'pick', pawn }, 'p0', now), false)
  assert.equal(K.act(s, 'p1', { a: 'pick', pawn: 0 }, 'p0', now), false); assert(K.act(s, 'p0', { a: 'pick', pawn: 1 }, 'p0', now)); assert.equal(s.seats[0].pawns[1], 5)
}
{ // last pawn home = the pot; a bot first = the person who is furthest
  const [s] = table(2, false, 20); s.turn = 1; s.seats[1].pawns = [39, 41, 42, 43]; throwV(s, 1); land(s)
  assert.equal(s.phase, 'end'); assert.deepEqual(s.history.at(-1).won, { p1: 40 }); assert.deepEqual(s.history.at(-1).puts, { p0: 20, p1: 20 })
  assert(K.act(s, 'p0', { a: 'again' }, 'p0', now)); assert.equal(s.phase, 'lobby'); assert.equal(s.seats.length, 2)
  const [b] = table(2); b.turn = 1; b.seats[1].pawns = [39, 41, 42, 43]; b.seats[2].pawns = [9, -1, -1, -1]
  K.tick(b, (now += 9999), () => [1]); K.tick(b, (now += 9999)); K.tick(b, (now += 9999)); assert.equal(b.phase, 'end'); assert.deepEqual(b.payouts, { p1: 10 })
}
// long random games: always end, never two pawns on one square, the pot is paid out exactly
let throws = 0, games = 0, ms = 0, longest = 0
const wins = { bot: 0, person: 0 }
for (let g = 0; g < 400; g++) {
  // (blocks of 12, so every part has all kinds of tables)
  if (Math.floor(g / 12) % parts !== part) continue
  const n = 1 + (g % 4), fill = n === 1 || g % 3 > 0, [s, ps] = table(n, fill, 1 + (g % 50)); assert(K.running(s.phase))
  let t = 0, here = ps
  while (s.phase !== 'end') {
    assert(t < 4 * 3600e3, 'never ends in ' + s.phase); t += 300
    if (Math.random() < 0.002 && n > 1) here = ps.slice(0, 1 + Math.floor(Math.random() * n))
    if (Math.random() < 0.01) here = ps
    K.setSeats(s, here, t)
    const p = s.seats[s.turn]
    if (!p.bot && !p.away) {
      if (s.phase === 'throw') K.act(s, p.pid, hand, 'p0', t)
      else if (s.phase === 'pick') { const can = K.legal(p, s.last.values[0]); assert(can.length > 1); K.act(s, p.pid, { a: 'pick', pawn: can[Math.floor(Math.random() * can.length)] }, 'p0', t) }
    }
    K.tick(s, t)
    const used = s.seats.flatMap((q) => q.pawns.filter((x) => x >= 0).map((x) => (x < K.RING ? 'r' + K.ringOf(q.color, x) : q.color + 'g' + x)))
    assert.equal(new Set(used).size, used.length, 'two pawns on one square')
    if (g % 20 === 0) assert(K.isView(JSON.parse(JSON.stringify(K.viewFor(s, 'p0', t)))))
  }
  games++; throws += s.throwNo; ms += t; longest = Math.max(longest, t); wins[s.seats[s.winner].bot ? 'bot' : 'person']++
  assert.equal(Object.values(s.payouts).reduce((a, b) => a + b, 0), s.stake * n)
}
console.log(`kizma ok · ${games} games · ${Math.round(throws / games)} throws · ${(ms / games / 60000).toFixed(1)} min on average, longest ${(longest / 60000).toFixed(1)} · first: ${JSON.stringify(wins)}`)
