// Tests for src/games/updown.ts + coins.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-updown.mjs
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import * as C from '../src/games/coins.ts'
import * as T from '../src/games/updown.ts'
C.setCoins(JSON.parse(readFileSync(new URL('../src/games/coins.json', import.meta.url))))
{ // the pieces: joined, right length, half up / half down, spread over the coins, never too close to call
  let up = 0; const names = new Set(), N = 6000
  for (let i = 0; i < N; i++) {
    const p = C.pickPiece(); assert(p); names.add(p.coin); assert.equal(p.past.length, C.PAST); assert.equal(p.next.length, C.NEXT)
    const all = [...p.past, ...p.next]; all.forEach((c, k) => { assert(c[1] >= Math.max(c[0], c[3]) && c[2] <= Math.min(c[0], c[3]) && c[2] > 0); if (k) assert.equal(c[0], all[k - 1][3]) })
    const a = T.priceOf(p), b = p.next.at(-1)[3]; assert(Math.abs(b - a) / a >= 0.002); assert.equal(T.wayOf(p), b > a ? 'up' : 'down'); up += b > a ? 1 : 0
  }
  assert.equal(names.size, 6); assert(Math.abs(up / N - 0.5) < 0.03); console.log(`pieces ok · ${((up / N) * 100).toFixed(1)} % go up`)
}
{ // a round
  const s = T.emptyState(), ppl = ['a', 'b', 'c'].map((x) => ({ pid: x, name: x })); T.setSeats(s, ppl, 0)
  assert.equal(T.tick(s, 10, () => null), false) // the prices are still loading
  assert.equal(T.act(s, 'a', { a: 'bet', amount: 5, dir: 'up' }, 'a', 10), false); assert(T.tick(s, 1000)); const way = T.wayOf(s.piece), no = way === 'up' ? 'down' : 'up'
  for (const bad of [{ amount: 501, dir: 'up' }, { amount: 1.5, dir: 'up' }, { amount: -1, dir: 'up' }, { amount: 5, dir: 'x' }, { amount: 'x', dir: 'up' }, { amount: 5, dir: 'up', line: -1 }, { amount: 5, dir: 'up', line: 'x' }]) assert.equal(T.act(s, 'a', { a: 'bet', line: 0, ...bad }, 'a', 1100), false)
  const bet = (p, amount, dir, line = 0) => T.act(s, p, { a: 'bet', amount, dir, line }, 'a', 1100)
  assert(bet('a', 10, no)); assert(bet('a', 20, way)); assert(bet('b', 7, no)); assert(bet('c', 3, way)); assert(bet('c', 0, way)); assert(T.act(s, 'b', { a: 'cap', max: 6 }, 'a', 1200))
  const v = T.viewFor(s, 'b', 2000), wire = JSON.parse(JSON.stringify(v)); assert(T.isView(wire)); assert.equal(v.piece.next.length, 0); assert.equal(v.piece.at, 0) // the coming candles stay secret
  assert.equal(T.tick(s, 1000 + T.BET_MS - 1), false); let t = 1000 + T.BET_MS; assert(T.tick(s, t)); assert.equal(bet('c', 3, way), false); assert(T.isView(JSON.parse(JSON.stringify(T.viewFor(s, 'a', t)))))
  T.setSeats(s, ppl.slice(1), t); assert.equal(s.players.length, 3); t += T.RUN_MS + T.GRACE_MS; assert(T.tick(s, t)); assert.deepEqual(s.history.at(-1).puts, { a: 20, b: 6 }); assert.deepEqual(s.history.at(-1).won, { a: 40 }); assert.deepEqual(s.came, [way])
  assert(T.isView(JSON.parse(JSON.stringify(T.viewFor(s, 'a', t))))); assert(T.tick(s, t + T.END_MS)); assert.equal(s.phase, 'bet'); assert(s.piece); assert.equal(s.no, 2); assert.deepEqual(s.players.map((p) => [p.pid, p.bet]), [['b', null], ['c', null]]); console.log('table ok')
}
{ // a line: behind it = its x, right direction but not that far = lost, far away = at most 100x
  const far = C.LEVELS.map((_, i) => 0.002 + i * 0.002), c = (a, b) => [a, Math.max(a, b), Math.min(a, b), b], past = Array.from({ length: C.PAST }, () => c(100, 100))
  const play = (end, dir, line) => { const s = T.emptyState(); T.setSeats(s, [{ pid: 'a', name: 'a' }], 0); T.tick(s, 1, () => ({ far: { up: far, down: far }, coin: 'X', at: 1, past, next: [c(100, end), ...Array.from({ length: C.NEXT - 1 }, () => c(end, end))] })); assert(T.act(s, 'a', { a: 'bet', amount: 10, dir, line }, 'a', 2)); const b = s.players[0].bet; assert(T.isView(JSON.parse(JSON.stringify(T.viewFor(s, 'a', 3))))); T.tick(s, 1e5); T.tick(s, 2e5); return [b.x, s.history[0].won.a ?? 0] }
  assert.deepEqual(play(98, 'down', 0), [2, 20]); assert.deepEqual(play(98, 'up', 0), [2, 0]); assert.deepEqual(play(98, 'down', 0.02), [10, 100]); assert.deepEqual(play(98.01, 'down', 0.02), [10, 0]); assert.deepEqual(play(102, 'up', 0.0201)[1], 0); assert.deepEqual(play(150, 'up', 5), [100, 1000]); assert.deepEqual(play(98, 'down', 0.001), [2, 20])
  let was = 0; for (let l = 0; l < 0.05; l += 0.0005) { const x = C.payFor(far, l); assert(x >= was && x <= 100); was = x }
}
{ // is every line fair? what comes back in the long run, for near and far lines, per coin
  const N = 24000, sum = {}, add = (k, v) => { const q = (sum[k] ??= [0, 0]); q[0] += v; q[1]++ }
  for (let i = 0; i < N; i++) { const p = C.pickPiece(); for (const dir of ['up', 'down']) for (const k of [0, 3, 6, 9, 12, 14, 17]) { const line = p.far[dir][k] * (k ? 0.97 : 0), b = { amount: 1, dir, line, x: C.payFor(p.far[dir], line) }, v = T.isRight(b, p) ? b.x : 0; add(C.LEVELS[k] + 'x', v); if (k && k < 12) { add(p.coin, v); add(dir, v) } } }
  console.log('comes back:', Object.entries(sum).map(([k, [a, n]]) => `${k} ${((a / n) * 100).toFixed(0)}%`).join(' · '))
  for (const [k, [a, n]] of Object.entries(sum)) assert(Math.abs(a / n - 1) < (parseFloat(k) >= 40 ? 0.35 : 0.12), k)
}
