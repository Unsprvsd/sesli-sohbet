// Tests for src/games/aviator.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-aviator.mjs
import assert from 'node:assert'
import { BACK, MAX_X, multAt, payOf, pickEnd, timeOf } from '../src/games/aviator.ts'
assert.equal(multAt(-1), 1); assert.equal(multAt(0), 1); assert.equal(multAt(1e6), MAX_X)
for (let x = 100; x <= 10000; x++) assert.equal(multAt(timeOf(x / 100)), x / 100) // there and back
assert.equal(pickEnd(0), 1); assert.equal(pickEnd(1), MAX_X); assert.equal(pickEnd(0.999999), MAX_X)
assert.equal(payOf(10, 1.15), 11); assert.equal(payOf(100, 1.15), 115); assert.equal(payOf(100, 2.3), 230); assert.equal(payOf(1, 1.99), 1)
// the chance to reach x is 0.97 / x (even steps instead of luck, so the test is the same every time)
const N = 2_000_000, ends = Array.from({ length: N }, (_, i) => pickEnd((i + 0.5) / N))
for (const x of [1.01, 1.5, 2, 5, 10, 50, 100]) { const back = (ends.filter((e) => e >= x).length / N) * x; assert(Math.abs(back - BACK) < 0.001, `${x}: ${back}`) }
console.log('aviator ok · 97 % comes back at every number from 1.01 to 100')
