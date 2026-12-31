// Tests for src/games/tombala.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-tombala.mjs [part 0-3]
// (without a part: everything; four parts can run at the same time)
import assert from 'node:assert'
import * as T from '../src/games/tombala.ts'
const part = process.argv[2] === undefined ? -1 : Number(process.argv[2])
const ppl = (n) => Array.from({ length: n }, (_, i) => ({ pid: 'p' + i, name: 'P' + i }))
const act = (s, i, action, t = 0) => T.act(s, 'p' + i, action, 'p0', t)
const check = (s, i, t) => act(s, i, { a: 'check', at: s.drawn.length }, t)
const game = (n, { price = 5, fun = false, want = () => 1, auto = () => false } = {}) => {
  const s = T.emptyState(); T.setSeats(s, ppl(n), 0); act(s, 0, { a: 'price', price, fun })
  for (let i = 0; i < n; i++) { act(s, i, { a: 'want', cards: want(i) }); act(s, i, { a: 'auto', value: auto(i) }) }
  for (let i = 0; i < n; i++) assert(act(s, i, { a: 'in', value: true }))
  return s
}
const okView = (s, i, t) => { const v = JSON.parse(JSON.stringify(T.viewFor(s, 'p' + i, t))); assert(T.isView(v)); assert(!('bag' in v) && !('seats' in v)); return v }
// cards
for (let k = 0; k < (part < 0 ? 20000 : 5000); k++) {
  const c = T.makeCard(); assert.equal(c.length, 27)
  for (let r = 0; r < 3; r++) assert.equal(T.rowOf(c, r).length, 5)
  for (let x = 0; x < 9; x++) { const col = [0, 1, 2].map((r) => c[r * 9 + x]).filter(Boolean); assert(col.length >= 1); assert(col.every((n, i) => T.columnOf(x).includes(n) && (!i || n > col[i - 1]))) }
}
{ // lobby: alone only for fun; the opener sets the price; a new price or card count = say yes again
  const s = T.emptyState(); T.setSeats(s, ppl(1), 0); act(s, 0, { a: 'in', value: true }); assert.equal(s.phase, 'lobby')
  T.setSeats(s, ppl(2), 0); assert.equal(act(s, 1, { a: 'price', price: 9, fun: false }), false); act(s, 0, { a: 'price', price: 9, fun: false }); assert(!s.seats[0].inn)
  act(s, 0, { a: 'in', value: true }); act(s, 0, { a: 'want', cards: 99 }); assert.equal(s.seats[0].want, 3); assert(!s.seats[0].inn); okView(s, 0, 0)
  assert.equal(game(1, { fun: true }).phase, 'play')
}
{ // the clock and "check": early only when everybody by hand pressed; a late press does not count for the next number
  const s = game(3, { auto: (i) => i === 2 }); assert.equal(s.phase, 'play'); assert.equal(act(s, 0, { a: 'auto', value: true }), false); assert.equal(act(s, 2, { a: 'auto', value: false }), false); assert.equal(s.pot, 50)
  assert.equal(T.tick(s, T.START_MS - 1), false); assert(T.tick(s, T.START_MS)); let t = T.START_MS; assert.equal(s.drawn.length, 1)
  check(s, 0, t); assert.equal(T.tick(s, t + 3000), false); check(s, 1, t); assert.equal(T.tick(s, t + T.MIN_MS - 1), false); assert(T.tick(s, t + T.MIN_MS)); t += T.MIN_MS
  assert.equal(act(s, 0, { a: 'check', at: 1 }, t), false); assert.equal(T.tick(s, t + T.DRAW_MS - 1), false); assert(T.tick(s, t + T.DRAW_MS))
  // junk + marking what is not out / not mine
  for (const a of [{ a: 'mark', card: 7, n: 1 }, { a: 'mark', card: 0, n: s.bag[0] }, { a: 'mark', card: 'x', n: null }, { a: 'nope' }, { a: 'call' }]) assert.equal(act(s, 0, a, t), false)
}
{ // by hand: nothing happens until marked + called; both call the same prize = shared; a closed prize is gone
  const s = game(2, { price: 10 }); s.seats[1].cards = structuredClone(s.seats[0].cards)
  const row = T.rowOf(s.seats[0].cards[0], 0); s.bag = [...row, ...s.bag.filter((n) => !row.includes(n))]; let t = 0
  for (let k = 0; k < 5; k++) T.tick(s, (t += 6000))
  assert.equal(act(s, 0, { a: 'call' }, t), false); for (const i of [0, 1]) for (const n of row) assert(act(s, i, { a: 'mark', card: 0, n }, t)); assert.equal(act(s, 0, { a: 'mark', card: 0, n: row[0] }, t), false)
  assert(act(s, 0, { a: 'call' }, t + 4900)); assert.equal(T.tick(s, t + 5000), false, 'the others get time to call'); assert(act(s, 1, { a: 'call' }, t + 5500)); assert.deepEqual(s.prizes[0].by, ['p0', 'p1'])
  T.tick(s, (t += 20000)); assert(s.prizes[0].closed); assert.equal(act(s, 0, { a: 'call' }, t), false); okView(s, 1, t)
  // one leaves (the computer plays on), nobody else ever marks: the empty bag ends it, the pot is paid in full
  T.setSeats(s, ppl(1), t); assert(s.seats[1].away); while (s.phase === 'play') assert(T.tick(s, (t += 20000)))
  assert.equal(Object.values(s.payouts).reduce((a, b) => a + b), 100); assert.deepEqual(s.history.at(-1).puts, { p0: 10, p1: 10 }); assert(act(s, 0, { a: 'again' }, t)); assert.equal(s.seats.length, 1); assert.equal(s.phase, 'lobby')
}
{ // auto: marked by itself, the player may call first; if not, the computer calls before the next number and the others get time
  const s = game(2, { auto: (i) => i === 0 }), row = T.rowOf(s.seats[0].cards[0], 0); s.bag = [...row, ...s.bag.filter((n) => !row.includes(n))]; let t = 0
  s.seats[1].cards = [T.makeCard()]; for (let k = 0; k < 5; k++) assert(T.tick(s, (t += 6000)))
  const two = structuredClone(s); assert.deepEqual(s.prizes[0].by, []); assert(act(s, 0, { a: 'call' }, t + 100)); assert.deepEqual(s.prizes[0].by, ['p0'])
  assert(T.tick(two, t + 5000)); assert.deepEqual(two.prizes[0].by, ['p0']); assert.equal(two.drawn.length, 5); assert.equal(T.tick(two, t + 5000 + T.CALL_MS - 1), false); assert(T.tick(two, t + 5000 + T.CALL_MS)); assert(two.prizes[0].closed); assert.equal(two.drawn.length, 6)
}
// many whole games: the prizes are always paid exactly
let games = 0, drawn = 0
for (let g = 0; g < 3000; g++) {
  if (part >= 0 && g % 4 !== part) continue
  const n = 2 + (g % 5), price = 1 + (g % 13), s = game(n, { price, want: (i) => 1 + ((g + i) % 3), auto: () => g % 3 > 0 || Math.random() < 0.5 }); let t = 0
  while (s.phase === 'play') {
    t += 300; T.tick(s, t)
    for (let i = 0; i < n; i++) { const p = s.seats[i]; if (p.auto || s.phase !== 'play') continue; p.cards.forEach((c, k) => c.forEach((x) => x && Math.random() < 0.9 && act(s, i, { a: 'mark', card: k, n: x }, t))); act(s, i, { a: 'call' }, t); check(s, i, t) }
    if (Math.random() < 0.02) okView(s, g % n, t); assert(t < 1e7)
  }
  const h = s.history.at(-1), sum = (o) => Object.values(o).reduce((a, b) => a + b, 0); assert.equal(sum(h.puts), price * s.seats.reduce((a, p) => a + p.cards.length, 0)); assert.equal(s.pot, price * 10); assert.equal(sum(h.won), s.pot); assert(s.prizes.every((z) => z.by.length)); assert.equal(new Set(s.drawn).size, s.drawn.length); okView(s, 0, t); games++; drawn += s.drawn.length
}
console.log(`tombala ok · ${games} games · ${(drawn / games).toFixed(0)} numbers per game`)
