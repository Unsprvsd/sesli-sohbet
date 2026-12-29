// node --import ./tools/ts-paths.mjs tools/test-tree.mjs : the rules of the tree
import assert from 'node:assert/strict'
import { CUT, GROW_S, SLOTS, canTake, firstReady, freeX, isRipe, keepsFirst, mergeReady, newTree, nextReady, seedCost, youngest } from '../src/tree/tree.ts'
const inGap = (d, why) => assert.ok(d >= 60 && d <= 121, `${why}: ${d}`)
assert.equal(GROW_S, 600)
assert.equal(SLOTS, 5)
assert.deepEqual([0, 1, 2].map(seedCost), [2, 5, 15])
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
// too many trees: everyone drops the same one
const four = [{ id: 'd', age: 900 }, { id: 'a', age: 50 }, { id: 'c', age: 55 }, { id: 'b', age: 300 }]
assert.equal(youngest(four).id, 'c')
assert.equal(youngest([...four].reverse()).id, 'c')
// there is always room for a third tree, never on top of another
for (let a = 0.12; a <= 0.88; a += 0.01)
  for (let b = 0.12; b <= 0.88; b += 0.01) {
    const x1 = freeX(a, []), x2 = freeX(b, [x1])
    for (const c of [0, 0.3, 0.5, 0.7, 1]) {
      const x3 = freeX(c, [x1, x2])
      for (const [p, q] of [[x1, x2], [x1, x3], [x2, x3]]) assert.ok(Math.abs(p - q) > 0.169, `${x1} ${x2} ${x3}`)
      assert.ok(x3 >= 0.119 && x3 <= 0.881)
    }
  }
console.log('tree ok')
