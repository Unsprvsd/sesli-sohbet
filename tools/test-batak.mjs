// Tests for src/games/batak.ts: plays thousands of games and checks the rules.
// Run: node --experimental-strip-types tools/test-batak.mjs
import assert from 'node:assert'
import * as B from '../src/games/batak.ts'

let uid = 100
const c = (t) => ({ suit: { s: 'spades', h: 'hearts', c: 'clubs', d: 'diamonds' }[t.at(-1)], rank: t.slice(0, -1), uid: uid++ })
const cs = (t) => (t ? t.split(' ').map(c) : [])
const legal = (hand, trick, trump, broken) => B.legalCards(cs(hand), cs(trick).map((card) => ({ card })), trump, broken).map((x) => x.rank + x.suit[0]).join(' ')
// follow + beat, trump, trumped trick, leading trump
assert.equal(legal('2h 9h Kh As', '10h', 'spades', false), 'Kh')
assert.equal(legal('2h 9h As', '10h', 'spades', false), '2h 9h')
assert.equal(legal('2h Kh As', '10h 2s', 'spades', true), '2h Kh')
assert.equal(legal('3s Ks 4d', '10h', 'spades', false), '3s Ks')
assert.equal(legal('3s Ks 4d', '10h 5s', 'spades', true), 'Ks')
assert.equal(legal('3s 4s 4d', '10h 5s', 'spades', true), '3s 4s')
assert.equal(legal('4d 5c', '10h', 'spades', false), '4d 5c')
assert.equal(legal('3s 4d', '', 'spades', false), '4d')
assert.equal(legal('3s 4s', '', 'spades', false), '3s 4s')
assert.equal(legal('3s 4d', '', 'spades', true), '3s 4d')

// everybody passes: the dealer has to take it for 5; a pass is final; bids must go up
{
  const s = B.emptyState(); let now = 0
  B.setSeats(s, ['a', 'b', 'c', 'd'].map((pid) => ({ pid, name: pid })), now)
  for (const p of 'abcd') assert(B.act(s, p, { a: 'in', value: true }, 'a', now))
  assert.equal(s.phase, 'bid'); assert.equal(s.pot, 20)
  assert.equal(B.act(s, s.seats[(s.turn + 1) % 4].pid, { a: 'bid', n: 5 }, 'a', now), false)
  const copy = structuredClone(s)
  for (let k = 0; k < 4; k++) assert(B.act(s, s.seats[s.turn].pid, { a: 'bid', n: 0 }, 'a', now))
  assert.deepEqual([s.phase, s.bidder, s.high], ['trump', s.dealer, 5])
  const pid = () => copy.seats[copy.turn].pid
  const bid = (n) => B.act(copy, pid(), { a: 'bid', n }, 'a', now)
  assert.equal(bid(4), false); assert.equal(bid(5.5), false); assert(bid(6)); assert.equal(bid(6), false); assert(bid(7)); assert(bid(0)); assert(bid(0))
  assert(bid(8)); assert(bid(0)); assert.deepEqual([copy.phase, copy.high], ['trump', 8])
}
// whole games: people = seats that answer at once with random legal moves, or bots only
const stat = { hands: 0, made: 0, bids: {}, zero: 0, humanWins: 0, games: 0 }
function game(people, away) {
  const s = B.emptyState(); let now = 0
  const pids = Array.from({ length: people }, (_, i) => 'p' + i)
  B.setSeats(s, pids.map((pid) => ({ pid, name: pid })), now)
  for (const p of pids) B.act(s, p, { a: 'in', value: true }, 'p0', now)
  assert.equal(s.seats.length, 4); assert.equal(s.pot, 5 * people)
  let steps = 0
  while (s.phase !== 'end') {
    assert(++steps < 5000, 'stuck in ' + s.phase)
    if (away && steps === 40) B.setSeats(s, pids.slice(1).map((pid) => ({ pid, name: pid })), now)
    now += 300
    const before = s.phase, t = s.seats[s.turn]
    if (!t.bot && !t.away) {
      const v = B.viewFor(s, t.pid, now)
      if (s.phase === 'bid') assert(B.act(s, t.pid, { a: 'bid', n: 0 }, 'p0', now))
      else if (s.phase === 'trump') assert(B.act(s, t.pid, { a: 'trump', suit: 'clubs' }, 'p0', now))
      else if (s.phase === 'play') { assert(v.legal.length); assert(B.act(s, t.pid, { a: 'play', uid: v.legal[Math.floor(Math.random() * v.legal.length)] }, 'p0', now)) }
    }
    B.tick(s, now)
    if (s.phase === 'score' && before !== 'score') {
      assert.equal(s.seats.reduce((n, p) => n + p.tricks, 0), 13)
      assert.equal(new Set(s.played.map((x) => x.uid)).size, 52)
      const row = s.sheet.at(-1), b = s.seats[s.bidder]
      assert.equal(row[s.bidder], b.tricks >= s.high ? b.tricks : -s.high)
      s.seats.forEach((p, i) => i !== s.bidder && assert.equal(row[i], p.tricks || -s.high))
      if (people === 1) { if (b.bot && s.bids !== 0) { stat.hands++; stat.made += b.tricks >= s.high; stat.bids[s.high] = (stat.bids[s.high] || 0) + 1 } }
    }
  }
  assert.equal(s.sheet.length, 5)
  s.seats.forEach((p, i) => assert.equal(p.total, s.sheet.reduce((n, r) => n + r[i], 0)))
  assert.equal(Object.values(s.payouts).reduce((a, b) => a + b, 0), s.pot)
  assert(!Object.keys(s.payouts).some((p) => p.startsWith('bot')))
  if (away) assert(!('p0' in s.payouts))
  if (people === 1) { stat.games++; stat.humanWins += s.seats.every((p) => p.bot || p.total >= Math.max(...s.seats.map((x) => x.total))) }
  const v = B.viewFor(s, 'nobody', now); assert.equal(v.me, -1); assert.equal(v.hand.length, 0)
  assert(B.act(s, 'p1' in s.payouts ? 'p1' : s.seats.find((p) => !p.bot && !p.away).pid, { a: 'again' }, 'p0', now))
  assert.equal(s.phase, 'lobby'); assert(s.seats.every((p) => !p.bot))
}
for (let i = 0; i < 400; i++) { game(1); game(2, i % 2); game(3, i % 2); game(4, i % 2) }
console.log('all rules ok · bot bidders made', Math.round((100 * stat.made) / stat.hands) + '%', 'of', stat.hands, 'bids', stat.bids, '· random, always-passing person wins', stat.humanWins, 'of', stat.games)
