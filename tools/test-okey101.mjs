// Tests for src/games/okey101.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-okey101.mjs [part] [parts]
// (start parts 0..7 of 8 at the same time)
import assert from 'node:assert'
import * as G from '../src/games/okey101.ts'
const [part, parts] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 1)], R = (n) => Math.floor(Math.random() * n)
let uid = 0
const T = (s) => s.split(' ').map((x) => (x === '*' ? { u: uid++, c: 4, n: 0 } : { u: uid++, c: 'rbyk'.indexOf(x[0]), n: Number(x.slice(1)) }))
const sign = T('r4')[0] // the okey is red 5
const read = (s) => { const m = G.readMeld(T(s), sign); return m && [m.type, m.n, m.value].join() }
assert.equal(read('b7 b8 b9'), 'run,7,24'); assert.equal(read('b9 b7 b8'), 'run,7,24'); assert.equal(read('y12 y13 y1'), null); assert.equal(read('y1 y2 y3'), 'run,1,6')
assert.equal(read('b7 y7 k7'), 'set,7,21'); assert.equal(read('b7 b7 k7'), null); assert.equal(read('b7 y7 k7 r7'), 'set,7,28'); assert.equal(read('b7 y7'), null)
assert.equal(read('b7 r5 b9'), 'run,7,24'); assert.equal(read('r5 b7 b8'), 'run,6,21'); assert.equal(read('b7 b8 r5'), 'run,7,24'); assert.equal(read('b9 b7 r5'), 'run,7,24'); assert.equal(read('b12 b13 r5'), 'run,11,36'); assert.equal(read('r5 b12 b13'), 'run,11,36')
assert.equal(read('r3 r4 *'), 'run,3,12'); assert.equal(read('b3 b4 *'), null); assert.equal(read('* b5 k5'), 'set,5,15'); assert.equal(read('b13 y13 r5'), 'set,13,39')
const meld = (s) => ({ id: 1, by: 0, ...G.readMeld(T(s), sign) }), add = (m, t, low) => { const x = G.addTo(meld(m), T(t)[0], sign, low); return x && x.n + ':' + x.tiles.length }
assert.equal(add('b7 b8 b9', 'b10'), '7:4'); assert.equal(add('b7 b8 b9', 'b6'), '6:4'); assert.equal(add('b7 b8 b9', 'b11'), null); assert.equal(add('b7 b8 b9', 'y10'), null); assert.equal(add('b11 b12 b13', 'b1'), null); assert.equal(add('b1 b2 b3', 'b13'), null)
assert.equal(add('b7 b8 b9', 'r5'), '7:4'); assert.equal(add('b7 b8 b9', 'r5', true), '6:4'); assert.equal(add('b11 b12 b13', 'r5'), '10:4'); assert.equal(add('b7 y7 k7', 'r7'), '7:4'); assert.equal(add('b7 y7 k7', 'b7'), null); assert.equal(add('b7 y7 r5', 'k7'), '7:4'); assert.equal(add('b7 y7 k7 r7', 'r5'), null)
const table = (n = 1, opt = {}) => { const s = G.emptyState(), ps = Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'P' + i })); G.setSeats(s, ps, 0); Object.assign(s, opt); for (const p of ps) G.act(s, p.pid, { a: 'in', value: true }, 'p0', 0); return [s, ps] }
/** me with these tiles, on turn, with the red 5 as okey */
const set = (tiles, phase = 'drop') => { const [s] = table(4); s.sign = sign; s.melds = []; s.turn = s.seats.findIndex((p) => p.pid === 'p0'); s.phase = phase; const p = s.seats[s.turn]; p.hand = T(tiles); return [s, p] }
const lay = (s, p, ...idx) => G.act(s, 'p0', { a: 'lay', groups: idx.map((g) => g.map((i) => p.hand[i].u)) }, 'p0', 1)
{ // opening: 101 or more, 5 pairs, never mixed
  const [s, p] = set('b11 b12 b13 y11 y12 y13 k10 k11 k12 b2 y2 k2 r9 r1'); assert.equal(lay(s, p, [0, 1, 2], [3, 4, 5]), false); assert.equal(p.hand.length, 14); assert.equal(lay(s, p, [0, 1, 2], [3, 4, 5], [12, 13]), false)
  assert(lay(s, p, [0, 1, 2], [3, 4, 5], [6, 7, 8])); assert.equal(p.opened, 'sets'); assert.equal(s.melds.length, 3); assert(lay(s, p, [0, 1, 2])); assert.equal(p.hand.length, 2)
  const [t, q] = set('b1 b1 y2 y2 k3 k3 r8 r8 b9 b9 y7 y7 k1 k2 k4'); assert.equal(lay(t, q, [0, 1], [2, 3], [4, 5], [6, 7]), false); assert(lay(t, q, [0, 1], [2, 3], [4, 5], [6, 7], [8, 9])); assert.equal(q.opened, 'pairs'); assert(lay(t, q, [0, 1])); assert.equal(lay(t, q, [0, 1, 2]), false)
  // adding: only when open; not the last tile
  const [u, w] = set('b10 k9'); u.melds = [meld('b7 b8 b9')]; assert.equal(G.act(u, 'p0', { a: 'add', u: w.hand[0].u, meld: 1 }, 'p0', 1), false); w.opened = 'pairs'; assert.equal(G.act(u, 'p0', { a: 'add', u: w.hand[1].u, meld: 1 }, 'p0', 1), false); assert(G.act(u, 'p0', { a: 'add', u: w.hand[0].u, meld: 1 }, 'p0', 1)); assert.equal(G.act(u, 'p0', { a: 'add', u: w.hand[0].u, meld: 1 }, 'p0', 1), false)
  for (const groups of [null, [], [[]], [['x']], [[-1, 2, 3]], 'abc', [[w.hand[0].u, w.hand[0].u, w.hand[0].u]]]) assert.equal(G.act(u, 'p0', { a: 'lay', groups }, 'p0', 1), false)
}
{ // the tile from the left has to be used, or goes back
  const [s, p] = set('b12 b13 y11 y12 y13 k10 k11 k12 r9 r1', 'draw'), left = s.seats[(s.turn + 3) % 4]; left.thrown = T('b11'); const b11 = left.thrown[0].u
  assert(G.act(s, 'p0', { a: 'draw', from: 'left' }, 'p0', 1)); assert.equal(s.due, b11); assert.equal(G.act(s, 'p0', { a: 'drop', u: p.hand[0].u }, 'p0', 1), false)
  assert(G.act(s, 'p0', { a: 'back' }, 'p0', 1)); assert.equal(left.thrown.length, 1); assert.equal(s.phase, 'draw'); assert(G.act(s, 'p0', { a: 'draw', from: 'left' }, 'p0', 1)); assert(lay(s, p, [10, 0, 1], [2, 3, 4], [5, 6, 7])); assert.equal(s.due, -1); assert.equal(G.act(s, 'p0', { a: 'back' }, 'p0', 1), false); assert(G.act(s, 'p0', { a: 'drop', u: p.hand[0].u }, 'p0', 1))
}
{ // penalties: a tile that fits, an okey; not with the last tile
  const drop = (hand, i, melds) => { const [s, p] = set(hand); s.melds = melds.map(meld); p.opened = 'sets'; assert(G.act(s, 'p0', { a: 'drop', u: p.hand[i].u }, 'p0', 1)); return [p.fine, s.phase, s] }
  assert.equal(drop('b10 k9', 0, ['b7 b8 b9'])[0], 101); assert.equal(drop('b10 k9', 1, ['b7 b8 b9'])[0], 0); assert.equal(drop('r5 k9', 0, [])[0], 101); const [f, ph] = drop('b10', 0, ['b7 b8 b9']); assert.equal(f, 0); assert.equal(ph, 'score')
}
{ // points of a hand, as on pagat.com
  const seats = [{ hand: [], opened: 'sets', fine: 0 }, { hand: T('b9 r5'), opened: 'sets', fine: 101 }, { hand: T('b9 *'), opened: 'pairs', fine: 0 }, { hand: T('b9'), opened: '', fine: 0 }], P = (o) => G.pointsOf({ seats, sign }, { seat: 0, why: 'won', pairs: false, okey: false, direct: false, ...o })
  assert.deepEqual(P({}), [-101, 211, 28, 202]); assert.deepEqual(P({ okey: true }), [-202, 321, 56, 404]); assert.deepEqual(P({ pairs: true }), [-202, 321, 56, 404]); assert.deepEqual(P({ pairs: true, okey: true }), [-404, 541, 112, 404])
  assert.deepEqual(P({ seat: -1, why: 'empty' }), [0, 211, 28, 202]); assert.deepEqual(P({ seat: -1, why: 'pairs' }), [0, 101, 0, 0])
  // everything at once, below 101 points
  const [s, p] = set('b1 b2 b3 y1 y2 y3 k1 k2 k3 r1 r2 r3 r4 b4 y4 k4 b6 y6 k6 b8 b9 b10 r13'); s.seats.forEach((q) => (q.opened = '')); p.hand = p.hand.filter((_, i) => i < 9 || i > 18); s.before = false
  assert(lay(s, p, [0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11])); assert(G.act(s, 'p0', { a: 'drop', u: p.hand[0].u }, 'p0', 1)); assert(s.result.direct); assert.equal(p.score, -202); assert(s.seats.every((q) => q === p || q.score === 404))
}
{ // secrets
  const [s] = table(2), v = G.viewFor(s, 'p1', 5); assert(G.isView(JSON.parse(JSON.stringify(v)))); assert(!JSON.stringify({ ...v, hand: 0, sign: 0 }).includes('"u"')); assert(!('pile' in v))
}
// whole games: no tile lost, every meld is a real one, the sums are right
let hands = 0, won = 0, empty = 0, opens = 0, pairs = 0, fines = 0, games = 0, steps = 0, spent = 0, worst = 0, direct = 0, taken = 0
for (let g = 0; g < 160; g++) {
  if (g % parts !== part) continue
  const n = 1 + (g % 3), [s, ps] = table(n, { hands: G.HANDS[g % 4], stake: 1 + (g % 9) }); let t = 0, was = ''
  G.setSeats(s, g % 8 ? [] : ps.slice(0, 1), 0)
  while (s.phase !== 'end') {
    t += 400; if (t > 9e7) assert.fail('never ends in ' + s.phase)
    if (n > 1 && Math.random() < 0.004) G.setSeats(s, ps.slice(R(n)), t)
    const t0 = performance.now(), did = G.tick(s, t), ms = performance.now() - t0; if (!did) continue
    steps++; spent += ms; worst = Math.max(worst, ms); if (s.due >= 0) taken++
    if (s.phase === 'score' && was !== 'score') { hands++; if (s.result.seat >= 0) won++; else empty++; direct += s.result.direct; for (const p of s.seats) { if (p.opened) opens++; if (p.opened === 'pairs') pairs++; fines += p.fine / 101 } s.seats.forEach((p, i) => assert.equal(p.score, s.sheet.reduce((a, r) => a + r[i], 0))) }
    was = s.phase
    if (!G.running(s.phase)) continue
    const all = [s.sign, ...s.pile, ...s.melds.flatMap((m) => m.tiles), ...s.seats.flatMap((p) => [...p.hand, ...p.thrown])]; assert.equal(all.length, 106); assert.equal(new Set(all.map((x) => x.u)).size, 106)
    for (const m of s.melds) if (m.type === 'pair') assert(G.isPair(m.tiles, s.sign)); else { const x = G.readMeld(m.tiles, s.sign); assert(x && (m.type === 'set' ? x.type === 'set' || m.tiles.length < 5 : x.n === m.n || x.type === 'set'), JSON.stringify(m)) }
    if (steps % 40 === 0) assert(G.isView(JSON.parse(JSON.stringify(G.viewFor(s, 'p0', t)))), 'view')
  }
  games++; assert.equal(s.sheet.length, s.hands); if (Object.keys(s.payouts).length) assert.equal(Object.values(s.payouts).reduce((a, b) => a + b, 0), s.stake * n)
}
console.log(`101 ok · ${games} games, ${hands} hands · won ${Math.round((won / hands) * 100)} %, pile empty ${empty} · open ${(opens / hands).toFixed(1)} of 4 (pairs ${pairs}) · at once ${direct} · from the left ${taken} · penalties ${(fines / hands).toFixed(2)} per hand · bot ${(spent / steps).toFixed(0)} ms, longest ${worst.toFixed(0)} ms`)
