// Test for src/ascii/scenes/nesttiles.ts
// run: node --experimental-strip-types tools/test-nesttiles.mjs
import assert from 'node:assert'
import { NestTiles, tileDistances, fieldFromTiles } from '../src/ascii/scenes/nesttiles.ts'

const cols = 10, rows = 8, cw = 6, lh = 10
const open = new Uint8Array(cols * rows)
const stone = new Uint8Array(cols * rows)
const water = new Uint8Array(cols * rows)
const at = (x, y) => y * cols + x
open[at(2, 4)] = 1
open[at(3, 4)] = 1
water[at(3, 4)] = 1
stone[at(5, 5)] = 1
const t = new NestTiles(cols, rows, cw, lh, { open, stone, water, skyRows: 2 })

// constructor copies
open[at(0, 7)] = 1
assert.strictEqual(t.open[at(0, 7)], 0)
stone[at(1, 7)] = 1
assert.strictEqual(t.stone[at(1, 7)], 0)
assert.strictEqual(t.water[at(3, 4)], 1)
// no water given -> empty array
assert.strictEqual(new NestTiles(2, 2, 1, 1, { open: new Uint8Array(4), stone: new Uint8Array(4), skyRows: 0 }).waterCount(), 0)

// idx / cellAt / centre
assert.strictEqual(t.idx(3, 4), 43)
assert.strictEqual(t.idx(-1, 0), -1)
assert.strictEqual(t.idx(10, 0), -1)
assert.strictEqual(t.idx(0, 8), -1)
assert.strictEqual(t.cellAt(3 * cw + 1, 4 * lh + 1), 43)
assert.strictEqual(t.cellAt(-1, 5), -1)
assert.strictEqual(t.cellAt(cols * cw, 5), -1)
for (let i = 0; i < cols * rows; i++) {
  const [px, py] = t.centre(i)
  assert.strictEqual(t.cellAt(px, py), i)
}
assert.deepStrictEqual(t.centre(at(3, 4)), [3.5 * cw, 4.5 * lh])

// isSoil
assert.strictEqual(t.isSoil(at(0, 4)), true)
assert.strictEqual(t.isSoil(at(5, 5)), false) // stone
assert.strictEqual(t.isSoil(at(4, 0)), false) // sky
assert.strictEqual(t.isSoil(at(4, 1)), false) // sky
assert.strictEqual(t.isSoil(at(4, 2)), true) // first soil row
assert.strictEqual(t.isSoil(at(2, 4)), false) // open
assert.strictEqual(t.isSoil(-1), false)
assert.strictEqual(t.isSoil(999), false)

// counts before digging
const soil0 = t.soilCount(), open0 = t.openCount()
assert.strictEqual(open0, 2)
assert.strictEqual(t.waterCount(), 1)
assert.strictEqual(soil0, cols * (rows - 2) - 2 - 1) // soil rows minus open minus stone

// dig
assert.strictEqual(t.dig(at(4, 4)), true)
assert.strictEqual(t.dig(at(4, 4)), false)
assert.strictEqual(t.dig(at(5, 5)), false)
assert.strictEqual(t.dig(at(4, 0)), false)
assert.strictEqual(t.open[at(4, 4)], 1)
assert.strictEqual(t.soilCount(), soil0 - 1)
assert.strictEqual(t.openCount(), open0 + 1)

// water
t.setWater(at(6, 6), true) // not open: ignored
assert.strictEqual(t.water[at(6, 6)], 0)
t.setWater(at(4, 4), true)
assert.strictEqual(t.waterCount(), 2)
t.setWater(at(4, 4), true) // no change
t.dig(at(4, 3))
t.setWater(at(4, 3), true)
t.setWater(at(4, 3), false)

// dirty: unique, cleared
let dirty = t.takeDirty()
assert.deepStrictEqual([...dirty].sort((a, b) => a - b), [at(4, 3), at(4, 4)])
assert.deepStrictEqual(t.takeDirty(), [])
t.dig(at(1, 4))
t.setWater(at(1, 4), true)
t.setWater(at(1, 4), false)
assert.deepStrictEqual(t.takeDirty(), [at(1, 4)])

// neighbours4
assert.deepStrictEqual(t.neighbours4(0).sort((a, b) => a - b), [1, cols])
assert.strictEqual(t.neighbours4(at(5, 5)).length, 4)
assert.strictEqual(t.neighbours4(at(9, 7)).length, 2)

// tileDistances by hand: 5x3 grid, only the middle cell open, cw=2, lh=3
{
  const o = new Uint8Array(15)
  o[7] = 1
  const { dist, dIn } = tileDistances({ open: o, cols: 5, rows: 3, cw: 2, lh: 3 })
  assert.strictEqual(dist[7], 0)
  assert.strictEqual(dist[6], 2) // left
  assert.strictEqual(dist[8], 2)
  assert.strictEqual(dist[2], 3) // above
  assert.strictEqual(dist[12], 3)
  assert.ok(Math.abs(dist[1] - Math.hypot(2, 3)) < 1e-4) // diagonal
  assert.strictEqual(dist[5], 4) // two left
  assert.strictEqual(dIn[7], 2) // open cell next to non-open cells: nearest is left / right (2 px)
  assert.strictEqual(dIn[0], 0)
}
// dIn in a 5-wide open strip: middle is furthest from the walls
{
  const o = new Uint8Array(5 * 5)
  for (let y = 1; y <= 3; y++) for (let x = 0; x < 5; x++) o[y * 5 + x] = 1 // rows 1..3 open
  const { dist, dIn } = tileDistances({ open: o, cols: 5, rows: 5, cw: 1, lh: 1 })
  assert.strictEqual(dIn[2 * 5 + 2], 2) // middle row: 2 away from row 0 / row 4
  assert.strictEqual(dIn[1 * 5 + 2], 1)
  assert.strictEqual(dist[0 * 5 + 2], 1)
  assert.strictEqual(dist[2 * 5 + 2], 0)
  // all open: dIn stays 1e6 (nothing to measure to), dist 0
  const all = tileDistances({ open: new Uint8Array(9).fill(1), cols: 3, rows: 3, cw: 1, lh: 1 })
  assert.strictEqual(all.dIn[4], 1e6)
  assert.strictEqual(all.dist[4], 0)
}

// fieldFromTiles: horizontal corridor, rows 5..8 open (4 cells high) in a 30 x 14 grid, cw = 4, lh = 4 -> 16 px wide
{
  const C = 30, R = 14, CW = 4, LH = 4, gr = 2
  const o = new Uint8Array(C * R)
  for (let y = 5; y <= 8; y++) for (let x = 0; x < C; x++) o[y * C + x] = 1
  const F = fieldFromTiles({ open: o, cols: C, rows: R, cw: CW, lh: LH }, gr)
  assert.strictEqual(F.gr, gr)
  assert.strictEqual(F.cols, Math.ceil((C * CW) / gr) + 1)
  assert.strictEqual(F.rows, Math.ceil((R * LH) / gr) + 1)
  assert.strictEqual(F.d.length, F.cols * F.rows)
  const col = Math.round(60 / gr)
  const vAt = (py) => F.d[Math.round(py / gr) * F.cols + col]
  // corridor spans y = 20..36 px, middle y = 28
  const mid = vAt(28)
  assert.ok(mid > 6 && mid < 11, 'middle d about half the width, got ' + mid)
  for (let y = 0; y < F.rows; y++) assert.ok(F.d[y * F.cols + col] <= mid + 1e-4, 'middle is the largest')
  assert.strictEqual(vAt(4), 0) // soil
  assert.strictEqual(vAt(48), 0)
  assert.ok(vAt(22) < mid && vAt(34) < mid)
  assert.ok(vAt(22) <= 4.5) // near the wall
  // no soil at all: 1e6
  const F2 = fieldFromTiles({ open: new Uint8Array(16).fill(1), cols: 4, rows: 4, cw: 3, lh: 3 }, 2)
  assert.strictEqual(F2.d[0], 1e6)
  // 1x1 grid does not crash
  fieldFromTiles({ open: new Uint8Array(1).fill(1), cols: 1, rows: 1, cw: 3, lh: 3 }, 2)
}

console.log('nesttiles: all tests passed')
