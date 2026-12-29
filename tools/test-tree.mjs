// node --import ./tools/ts-paths.mjs tools/test-tree.mjs : the rules of the tree
import assert from 'node:assert/strict'
import { CUT, GROW_S, SLOTS, canTake, firstReady, isRipe, keepsFirst, mergeReady, newTree, nextReady } from '../src/tree/tree.ts'
const inGap = (d, why) => assert.ok(d >= 60 && d <= 121, `${why}: ${d}`)
assert.equal(GROW_S, 600)
assert.equal(SLOTS, 5)
const HOURS = 2
let picked = 0
const TREES = 200
for (let seed = 1; seed <= TREES; seed++) {
  // the first fruits: one after the other, 1-2 minutes apart, all there when it is grown
  const first = firstReady(seed)
  assert.deepEqual(first, firstReady(seed), 'same seed = same times')
  first.forEach((at, k) => k && inGap(at - first[k - 1], 'first fruits'))
  assert.equal(first[SLOTS - 1], GROW_S, 'the 5th fruit comes when it is grown')
  // someone who picks everything at once: one fruit every 1-2 minutes
  const t = newTree('t', seed, 0.5, 0)
  let last = 0, young = 0
  for (let age = 0; age < HOURS * 3600; age++)
    for (let k = 0; k < SLOTS; k++)
      if (isRipe(t, k, age)) {
        const f = t.ready[k]
        assert.ok(canTake(t, k, f, age))
        t.ready[k] = nextReady(t, k, age)
        assert.ok(!canTake(t, k, f, age), 'one fruit is paid once')
        if (last) inGap(age - last, 'always picking')
        if (age <= GROW_S) young++
        last = age
        picked++
      }
  assert.equal(young, SLOTS, '5 fruits in the first 10 minutes, however fast they are picked')
}
console.log('fruits per hour, always picking:', Math.round(picked / TREES / HOURS))
// left alone: 5 and no more; all picked at once: they come back one by one
const lazy = newTree('t', 1, 0.5, 0)
assert.equal(lazy.ready.filter((_, k) => isRipe(lazy, k, 1e6)).length, SLOTS)
for (let k = 0; k < SLOTS; k++) lazy.ready[k] = nextReady(lazy, k, 5000)
lazy.ready.forEach((at, k) => inGap(at - (lazy.ready[k - 1] ?? 5000), 'come back'))
// cutting only when grown
assert.ok(!canTake(lazy, CUT, 0, GROW_S - 60))
assert.ok(canTake(lazy, CUT, 0, GROW_S))
// merging: both picks stay; two trees: both sides choose the same one
assert.deepEqual(mergeReady([1, 9], [5, 2]), [5, 9])
for (const [a, b] of [[{ id: 'a', age: 5 }, { id: 'b', age: 500 }], [{ id: 'a', age: 5 }, { id: 'b', age: 7 }]])
  assert.notEqual(keepsFirst(a, b), keepsFirst(b, a))
console.log('tree ok')
