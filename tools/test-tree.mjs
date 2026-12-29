// node --import ./tools/ts-paths.mjs tools/test-tree.mjs : the rules of the tree
import assert from 'node:assert/strict'
import { CUT, GROW_S, FIRST_FRUIT_S, SLOTS, canTake, isRipe, keepsFirst, mergeReady, newTree, nextReady, opensAt, rateAt } from '../src/tree/tree.ts'
const t = newTree('t', 1, 0.5, 0)
assert.equal(t.ready[0], FIRST_FRUIT_S)
assert.ok(opensAt(SLOTS - 1) <= GROW_S, 'all places are open on the grown tree')
assert.deepEqual([rateAt(0), rateAt(GROW_S / 2), rateAt(GROW_S), rateAt(1e6)], [1, 2, 3, 3])
// someone who picks everything at once, every second: never more than the rate per minute
const per = {}
for (let age = 0; age < GROW_S * 2; age++)
  for (let k = 0; k < SLOTS; k++)
    if (isRipe(t, k, age)) {
      const f = t.ready[k]
      assert.ok(canTake(t, k, f, age))
      t.ready[k] = nextReady(t, k, age)
      assert.ok(t.ready[k] >= age + 45, 'grows back slowly')
      assert.ok(!canTake(t, k, f, age), 'one fruit is paid once')
      const m = Math.floor(age / 60)
      per[m] = (per[m] ?? 0) + 1
    }
const sum = (a, b) => Object.entries(per).reduce((s, [m, n]) => s + (m >= a && m < b ? n : 0), 0)
console.log('points per 20 min, always picking:', [0, 20, 40, 60, 80, 100].map((m) => sum(m, m + 20)).join(' '))
for (const [m, n] of Object.entries(per)) assert.ok(n <= rateAt((+m + 1) * 60) + 1, `minute ${m}: ${n}`)
assert.ok(sum(60, 120) <= 3 * 60)
// left alone: all places full, no more
const lazy = newTree('t', 1, 0.5, 0)
assert.equal(lazy.ready.filter((_, k) => isRipe(lazy, k, 1e6)).length, SLOTS)
// cutting only when grown
assert.ok(!canTake(lazy, CUT, 0, GROW_S - 60))
assert.ok(canTake(lazy, CUT, 0, GROW_S))
// merging: both picks stay; two trees: both sides choose the same one
assert.deepEqual(mergeReady([1, 9], [5, 2]), [5, 9])
for (const [a, b] of [[{ id: 'a', age: 5 }, { id: 'b', age: 500 }], [{ id: 'a', age: 5 }, { id: 'b', age: 7 }]])
  assert.notEqual(keepsFirst(a, b), keepsFirst(b, a))
console.log('tree ok')
