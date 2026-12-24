// Tests for src/games/barbut.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-barbut.mjs
import assert from 'node:assert'
import * as B from '../src/games/barbut.ts'
const count = { win: 0, lose: 0, pass: 0 }
for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) count[B.outcomeOf([a, b])]++
assert.deepEqual(count, { win: 5, lose: 5, pass: 26 })
const hand = { a: 'throw', power: 0.5, x: 0, z: 0, dx: 1, dz: -1 }
const table = (buys) => {
  const s = B.emptyState(), ps = buys.map((_, i) => ({ pid: 'p' + i, name: 'P' + i }))
  B.setSeats(s, ps, 0); buys.forEach((buyIn, i) => buyIn && assert(B.act(s, 'p' + i, { a: 'sit', value: true, buyIn }, 'p0', 0)))
  return [s, ps]
}
const P = (s, pid) => s.players.find((p) => p.pid === pid), all = (s) => s.players.reduce((n, p) => n + p.stack, 0) + (B.running(s.phase) ? s.pot : 0)
const others = (s) => s.players.filter((p) => p.pid !== s.turn && B.canPlay(p)).map((p) => p.pid)
{ // buy-in limits; one alone waits; bet limits; the bet goes to the middle only after the answers
  const [s] = table([50]); assert.equal(s.phase, 'wait')
  const [t, ps] = table([50, 20, 0]); assert.equal(t.phase, 'bet')
  assert.equal(B.act(t, 'p2', { a: 'sit', value: true, buyIn: 4 }, 'p0', 0), false); assert.equal(B.act(t, 'p2', { a: 'sit', value: true, buyIn: 501 }, 'p0', 0), false)
  const me = t.turn, you = others(t)[0]
  for (const amount of [0, -5, NaN, 'x', 21]) assert.equal(B.act(t, me, { a: 'bet', amount }, 'p0', 0), false)
  assert.equal(B.act(t, you, { a: 'bet', amount: 5 }, 'p0', 0), false)
  assert(B.act(t, me, { a: 'bet', amount: 20 }, 'p0', 0)); assert.equal(t.phase, 'call'); assert.equal(all(t), 70)
  assert(B.act(t, 'p2', { a: 'sit', value: true, buyIn: 30 }, 'p0', 0)); assert.equal(t.phase, 'call') // sits in late: next hand
  assert(B.act(t, you, { a: 'call', value: true }, 'p0', 0)); assert.equal(t.phase, 'throw'); assert.equal(t.pot, 40); assert.equal(P(t, 'p2').put, 0); assert.equal(all(t), 100)
  assert.equal(B.act(t, me, { a: 'sit', value: false }, 'p0', 0), false) // no standing up with chips in the pot
  assert.equal(B.act(t, you, hand, 'p0', 0), false)
  assert(B.act(t, me, { a: 'throw', power: NaN, x: 'a', z: 1e9 }, 'p0', 1, () => [6, 5])); assert(B.isView(JSON.parse(JSON.stringify(B.viewFor(t, 'p2', 5)))))
  B.tick(t, 1 + t.showMs); assert.equal(t.phase, 'end'); assert.equal(t.winner, me); assert.equal(all(t), 100)
  assert.deepEqual(t.history.at(-1).puts, { [me]: 20, [you]: 20 }); assert.deepEqual(t.history.at(-1).won, { [me]: 40 })
  B.tick(t, 1e6); assert.equal(t.phase, 'bet'); assert.notEqual(t.starter, me)
}
{ // nobody calls: no chips move, the dice go on; no answer = pass; no bet = sits out
  const [s] = table([50, 50]); const a = s.turn; B.act(s, a, { a: 'bet', amount: 5 }, 'p0', 0); B.tick(s, B.CALL_MS); assert.equal(s.phase, 'bet'); assert.notEqual(s.turn, a); assert.equal(all(s), 100); assert.equal(s.history.length, 0)
  B.tick(s, B.CALL_MS + B.BET_MS); assert.equal(s.phase, 'wait'); assert.equal(s.players.filter((p) => p.sitting).length, 1); assert.equal(all(s), 100)
}
{ // leaving in the middle: the bet stays; the thrower leaves while winning dice roll
  const [s, ps] = table([50, 50]); const a = s.turn, b = others(s)[0]; B.act(s, a, { a: 'bet', amount: 10 }, 'p0', 0); B.act(s, b, { a: 'call', value: true }, 'p0', 0)
  B.act(s, a, hand, 'p0', 1, () => [6, 6]); B.setSeats(s, ps.filter((p) => p.pid !== a), 2)
  assert.equal(s.phase, 'end'); assert.equal(s.winner, b); assert.equal(P(s, b).stack, 60); B.setSeats(s, ps.filter((p) => p.pid !== a), 3); B.tick(s, 1e5); assert.equal(s.phase, 'wait'); assert.equal(s.players.length, 1)
}
{ // for fun alone: the bot comes; a second person: it goes; other chips = sit in again
  const [s, ps] = table([0]); assert(B.act(s, 'p0', { a: 'fun', value: true }, 'p0', 0)); B.act(s, 'p0', { a: 'sit', value: true }, 'p0', 0)
  assert.equal(s.phase, 'bet'); assert(s.players[1].bot); let now = 0
  for (let k = 0; k < 4000 && s.throwNo < 30; k++) { now += 400; const me = P(s, 'p0'); if (!me.sitting) B.act(s, 'p0', { a: 'sit', value: true }, 'p0', now); if (s.phase === 'bet' && s.turn === 'p0') B.act(s, 'p0', { a: 'bet', amount: 5 }, 'p0', now); if (s.phase === 'call') B.act(s, 'p0', { a: 'call', value: true }, 'p0', now); if (s.phase === 'throw') B.act(s, 'p0', hand, 'p0', now); B.tick(s, now) }
  assert(s.throwNo >= 30); assert.equal(s.history.length, 0)
}
// long random tables: people come, go, stand up, run out; chips are never made or lost
let hands = 0, throws = 0
for (let g = 0; g < 250; g++) {
  const n = 2 + (g % 5), [s, ps] = table(Array.from({ length: n }, () => 5 + Math.floor(Math.random() * 60))); let now = 0, bank = all(s), here = [...ps]
  for (let k = 0; k < 500; k++) {
    now += 700
    if (Math.random() < 0.01 && here.length > 1) here.splice(Math.floor(Math.random() * here.length), 1)
    if (Math.random() < 0.01) here = [...ps]
    const before = all(s); B.setSeats(s, here, now); bank += all(s) - before // chips of somebody who left
    for (const p of [...s.players]) {
      const b0 = all(s), r = Math.random()
      if (!p.sitting && r < 0.1) B.act(s, p.pid, { a: 'sit', value: true, buyIn: 5 + Math.floor(Math.random() * 60) }, 'p0', now)
      else if (r < 0.004) B.act(s, p.pid, { a: 'sit', value: false }, 'p0', now)
      else if (r < 0.01) B.act(s, p.pid, { a: 'cap', max: Math.floor(Math.random() * 30) }, 'p0', now)
      bank += all(s) - b0
      if (s.phase === 'bet' && s.turn === p.pid) B.act(s, p.pid, { a: 'bet', amount: 1 + Math.floor(Math.random() * B.maxBet(s.players, p.pid)) }, 'p0', now)
      else if (s.phase === 'call' && !p.said) B.act(s, p.pid, { a: 'call', value: Math.random() < 0.8 }, 'p0', now)
      else if (s.phase === 'throw' && s.turn === p.pid) { B.act(s, p.pid, hand, 'p0', now); throws++ }
    }
    const e = s.phase; B.tick(s, now); if (e !== 'end' && s.phase === 'end') hands++
    assert.equal(all(s), bank, 'chips changed in ' + s.phase); assert(s.players.every((p) => p.stack >= 0 && Number.isInteger(p.stack)))
    if (B.running(s.phase)) { assert(s.players.filter((p) => p.put && !p.out).length >= 2 || s.phase === 'roll'); assert(P(s, s.turn)?.put > 0) }
    if (s.phase === 'bet' || s.phase === 'call') assert(P(s, s.starter), 'starter gone in ' + s.phase)
    if (s.phase === 'wait') assert(s.players.filter(B.canPlay).length < 2, 'should have started')
  }
}
console.log('barbut ok ·', hands, 'hands ·', (throws / hands).toFixed(1), 'throws per hand')
