// Tests for src/games/okey.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-okey.mjs [part] [parts]
// (the games with bots take long: start parts 0..7 of 8 at the same time)
import assert from 'node:assert'
import * as O from '../src/games/okey.ts'
const [part, parts] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 1)]
const R = (n) => Math.floor(Math.random() * n)
let uid = 0
const T = (s) => s.split(' ').map((x) => (x === '*' ? { u: uid++, c: 4, n: 0 } : { u: uid++, c: 'rbyk'.indexOf(x[0]), n: Number(x.slice(1)) }))
const sign = T('r4')[0] // the okey is red 5
const yes = (s) => assert(O.isFinished(T(s), sign), 'should finish: ' + s), no = (s) => assert(!O.isFinished(T(s), sign), 'should not finish: ' + s)
yes('r1 r2 r3 b7 b8 b9 y4 b4 k4 r9 r10 r11 r12 r13')
yes('r11 r12 r13 r1 b7 b8 b9 y4 b4 k4 k1 k2 k3 k4') // 12-13-1
no('r12 r13 r1 r2 b7 b8 b9 y4 b4 k4 k1 k2 k3 k4') // not 13-1-2
yes('r1 r5 r3 b7 b8 b9 y4 b4 k4 r9 r5 r11 r12 r13') // two okeys as red 2 + red 10
yes('r3 r4 * b7 b8 b9 y4 b4 k4 r9 r10 r11 r12 r13') // the false joker is a red 5
no('r1 r2 * b7 b8 b9 y4 b4 k4 r9 r10 r11 r12 r13') // ... and nothing else
no('y4 y4 b4 b7 b8 b9 r1 r2 r3 r9 r10 r11 r12 r13') // the same colour twice
yes('b2 b2 b7 b7 y1 y1 k9 k9 k3 k3 r8 r8 r5 y13') // pairs with an okey
no('b2 b2 b7 b7 y1 y1 k9 k9 k3 k3 r8 r8 b5 y13')
yes('b7 y7 r7 k7 b8 y8 r8 k8 b9 y9 r9 k9 r5 r5')
// groups against a slow, separate check with small hands
const okGroup = (ts) => {
  const real = ts.filter((t) => !O.isOkey(t, sign)).map((t) => (t.c === 4 ? { c: 0, n: 5 } : t)), len = ts.length
  if (len < 3) return false
  if (len <= 4 && real.every((t) => t.n === real[0]?.n) && new Set(real.map((t) => t.c)).size === real.length) return true
  if (!real.every((t) => t.c === real[0].c)) return false
  for (let s = 1; s + len - 1 <= 14; s++) { const set = new Set(Array.from({ length: len }, (_, i) => ((s + i - 1) % 13) + 1)); if (real.every((t) => set.has(t.n)) && new Set(real.map((t) => t.n)).size === real.length) return true }
  return false
}
const slow = (ts) => {
  if (!ts.length) return true
  const [a, ...r] = ts
  for (let m = 0; m < 1 << r.length; m++) { const g = [a], left = []; r.forEach((t, i) => (m & (1 << i) ? g : left).push(t)); if (okGroup(g) && slow(left)) return true }
  return false
}
let good = 0
for (let i = 0; i < 6000; i++) {
  // few colours + numbers, so that many hands work out
  const lo = 1 + R(10), ts = Array.from({ length: 6 + R(2) }, () => { const x = R(20); return x < 2 ? { u: uid++, c: 0, n: 5 } : x === 2 ? { u: uid++, c: 4, n: 0 } : { u: uid++, c: R(R(2) ? 2 : 4), n: ((lo + R(4) - 1) % 13) + 1 } })
  if (ts.filter((t) => O.isOkey(t, sign)).length > 2) continue
  const a = O.isGroups(ts, sign), b = slow(ts); if (b) good++
  assert.equal(a, b, JSON.stringify(ts))
}
assert(good > 200)
const table = (n, opt = {}) => { const s = O.emptyState(), ps = Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'P' + i })); O.setSeats(s, ps, 0); Object.assign(s, opt); for (const p of ps) O.act(s, p.pid, { a: 'in', value: true }, 'p0', 0); return [s, ps] }
{ // dealing, turns, what is not allowed, secrets
  const [s] = table(4); assert.equal(s.phase, 'drop'); assert.deepEqual(s.seats.map((p) => p.hand.length).sort(), [14, 14, 14, 15]); assert.equal(s.pile.length, 106 - 1 - 57)
  const i = s.turn, me = 'p' + s.seats[i].pid.slice(1), next = s.seats[(i + 1) % 4], t = s.seats[i].hand[0]
  assert.equal(O.act(s, me, { a: 'draw', from: 'pile' }, 'p0', 1), false); assert.equal(O.act(s, next.pid, { a: 'drop', u: next.hand[0].u }, 'p0', 1), false)
  for (const u of [-1, 'x', undefined, next.hand[0].u]) assert.equal(O.act(s, me, { a: 'drop', u }, 'p0', 1), false)
  const v = O.viewFor(s, next.pid, 5); assert(O.isView(JSON.parse(JSON.stringify(v)))); const text = JSON.stringify({ ...v, hand: 0, sign: 0 }); assert(!text.includes('"u"')); assert(!('pile' in v)); assert.equal(v.fresh, -1)
  assert(O.act(s, me, { a: 'drop', u: t.u }, 'p0', 1)); assert.equal(s.phase, 'draw'); assert.equal(s.seats[s.turn], next); assert.equal(O.act(s, me, { a: 'show' }, 'p0', 1), false)
  assert(O.act(s, next.pid, { a: 'draw', from: 'left' }, 'p0', 2)); assert(next.hand.some((x) => x.u === t.u)); assert.equal(s.seats[i].thrown.length, 0); assert.equal(O.act(s, next.pid, { a: 'draw', from: 'pile' }, 'p0', 2), false)
  assert.equal(O.act(s, next.pid, { a: 'finish', u: next.hand[0].u }, 'p0', 2), O.isFinished(next.hand.slice(1), s.sign))
}
{ // scores: normal 2, with the okey 4, pairs 4, both 8; the indicator 1; 0 = over, the pot is paid
  for (const [tiles, last, cost] of [['r1 r2 r3 b7 b8 b9 y4 b4 k4 r9 r10 r11 r12 r13', 'k1', 2], ['r1 r2 r3 b7 b8 b9 y4 b4 k4 r9 r10 r11 r12 r13', 'r5', 4], ['b2 b2 b7 b7 y1 y1 k9 k9 k3 k3 r8 r8 y13 y13', 'k1', 4], ['b2 b2 b7 b7 y1 y1 k9 k9 k3 k3 r8 r8 y13 y13', 'r5', 8]]) {
    const [s] = table(4); s.sign = sign; const p = s.seats[s.turn], l = T(last)[0]; p.hand = [...T(tiles), l]
    assert(O.act(s, p.pid, { a: 'finish', u: l.u }, 'p0', 1)); assert.equal(s.result.cost, cost); assert.deepEqual(s.seats.map((q) => q.points), s.seats.map((q) => (q === p ? 20 : 20 - cost))); assert.equal(s.result.groups.flat().length, 14)
  }
  const [s] = table(2, { from: 10, stake: 7 }); s.sign = sign; s.turn = s.seats.findIndex((p) => p.pid === 'p1'); const p = s.seats[s.turn]; p.hand[0] = T('r4')[0]
  assert(O.viewFor(s, 'p1', 0).canShow); assert(O.act(s, 'p1', { a: 'show' }, 'p0', 1)); assert.equal(O.act(s, 'p1', { a: 'show' }, 'p0', 1), false); assert.deepEqual(s.seats.map((q) => q.points).sort(), [10, 9, 9, 9])
  for (const q of s.seats) if (q !== p) q.points = 2
  p.hand = T('r1 r2 r3 b7 b8 b9 y4 b4 k4 r9 r10 r11 r12 r13 k1'); O.act(s, 'p1', { a: 'finish', u: p.hand[14].u }, 'p0', 2); O.tick(s, 1e6); assert.equal(s.phase, 'end'); assert.deepEqual(s.history.at(-1).won, { p1: 14 }); assert.deepEqual(s.history.at(-1).puts, { p0: 7, p1: 7 })
}
// whole games with bots (+ people who do nothing / leave): no tile is ever lost, the pot is paid
let hands = 0, turns = 0, wins = 0, pairs = 0, okeys = 0, games = 0, slowest = 0, spent = 0, left = 0
for (let g = 0; g < 48; g++) {
  if (g % parts !== part) continue
  const n = 1 + (g % 3), [s, ps] = table(n, { from: g % 2 ? 10 : 20 }); let t = 0, was = ''
  O.setSeats(s, g % 4 ? [] : ps.slice(0, 1), 0)
  while (s.phase !== 'end') {
    t += 300; if (t > 9e7) assert.fail('never ends') // (people who do nothing need 70 s per turn)
    if (n > 1 && Math.random() < 0.01) O.setSeats(s, ps.slice(R(n)), t)
    const key = s.phase + s.turn, t0 = performance.now(), drew = O.tick(s, t), ms = performance.now() - t0
    if (drew && ms > 1) { slowest = Math.max(slowest, ms); spent += ms; turns++ }
    if (drew && s.phase === 'drop' && s.took?.from === 'left') left++
    if (s.phase === 'score' && was !== 'score') { hands++; const r = s.result; if (r.seat >= 0) { wins++; pairs += r.pairs; okeys += r.okey; assert.equal(r.groups.flat().length, 14); assert(r.pairs || r.groups.every((x) => x.length >= 3), JSON.stringify(r.groups)) } }
    was = s.phase
    if (O.running(s.phase) && (s.phase !== 'score' || s.result.seat < 0)) { const all = [s.sign, ...s.pile, ...s.seats.flatMap((p) => [...p.hand, ...p.thrown])]; assert.equal(new Set(all.map((x) => x.u)).size, 106, key); assert.equal(all.length, 106) }
  }
  games++; if (Object.keys(s.payouts).length) assert.equal(Object.values(s.payouts).reduce((a, b) => a + b, 0), s.stake * n)
}
console.log(`okey ok · ${games} games · ${(hands / games).toFixed(1)} hands per game · finished ${Math.round((wins / hands) * 100)} % (pairs ${pairs}, okey ${okeys}) · took the thrown tile ${left}x · bot thinks ${(spent / turns).toFixed(0)} ms, longest ${slowest.toFixed(0)} ms`)
