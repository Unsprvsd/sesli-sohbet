// node --import ./tools/ts-paths.mjs tools/test-goose.mjs : the rules of the golden goose
import assert from 'node:assert/strict'
import { EGGS, STEP_S, canTake, eggAt, newGoose, nextEgg, mergeNext, poseAt, sitting, waitS } from '../src/goose/goose.ts'
import { CUT } from '../src/tree/tree.ts'
let eggs = 0
for (let seed = 1; seed <= 100; seed++) {
  const g = newGoose('g', seed * 7919, 0)
  assert.equal(g.ready.length, EGGS)
  // it walks calmly and never jumps
  for (let a = 0, p = poseAt(g.seed, 0); a < 3600; a += 0.25) {
    const q = poseAt(g.seed, a + 0.25)
    assert.ok(Math.abs(q.x - p.x) <= 0.0125, `jump at ${a}: ${p.x} -> ${q.x}`)
    if (a > STEP_S) assert.ok(q.x > 0.05 && q.x < 0.95, 'stays in the middle')
    p = q
  }
  // eggs: under the sitting goose, 2-4 minutes apart, paid once
  let last = 0
  for (let a = 0; a < 7200; a++)
    for (let k = 0; k < EGGS; k++)
      if (a >= g.ready[k]) {
        const f = g.ready[k]
        assert.ok(Math.abs(eggAt(g.seed, f, k) - poseAt(g.seed, f).x) <= 0.0161, 'the egg is where the goose sits')
        assert.ok(!poseAt(g.seed, f - 1).walking && sitting({ ...g, ready: [f] }, f - 1) === 1, 'it sits while laying')
        assert.ok(f - last >= 5 * STEP_S && f - last <= 10 * STEP_S + STEP_S, `gap ${f - last}`)
        assert.ok(canTake(g, k, f, a) && !canTake(g, k, f + 1, a))
        g.ready[k] = nextEgg(g, k, a)
        assert.ok(!canTake(g, k, f, a), 'paid once')
        last = f
        eggs++
      }
  assert.ok(canTake(g, CUT, 0, 1))
}
console.log('eggs per hour, always picking:', (eggs / 200).toFixed(1))
// the wait: always 1-8 hours, spread out, the same for everyone
const waits = Array.from({ length: 5000 }, (_, i) => waitS('g' + (i * 7919).toString(36)) / 3600)
assert.ok(waits.every((h) => h >= 1 && h <= 8))
for (let h = 1; h < 8; h++) assert.ok(waits.filter((w) => w >= h && w < h + 1).length > 500, `hour ${h} is possible`)
assert.equal(waitS('gabc'), waitS('gabc'))
console.log('hours until the next goose: average', (waits.reduce((a, b) => a + b) / waits.length).toFixed(1))
// a newcomer believes the others, an old countdown never wins
assert.deepEqual(mergeNext({ n: 0, at: 900 }, { n: 3, at: 5000 }), { n: 3, at: 5000 })
assert.deepEqual(mergeNext({ n: 3, at: 5000 }, { n: 2, at: 10 }), { n: 3, at: 5000 })
assert.deepEqual(mergeNext({ n: 3, at: 5000 }, { n: 3, at: 4000 }), { n: 3, at: 4000 })
console.log('goose ok')
