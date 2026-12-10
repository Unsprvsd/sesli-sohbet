// Tests for src/ascii/scenes/nestpath.ts
// Run: node --experimental-strip-types tools/test-nestpath.mjs
import assert from 'node:assert'
import { findPath, nearestSurface, isSurface, reachable } from '../src/ascii/scenes/nestpath.ts'

const CW = 6, LH = 12

// Build a grid from ASCII art: '#' soil, '.' open air, '~' open + water.
function grid(art) {
  const lines = art.trim().split('\n').map((s) => s.trim())
  const rows = lines.length, cols = lines[0].length
  const open = new Uint8Array(cols * rows), water = new Uint8Array(cols * rows)
  lines.forEach((l, y) => {
    assert.strictEqual(l.length, cols, 'ragged art')
    for (let x = 0; x < cols; x++) {
      if (l[x] !== '#') open[y * cols + x] = 1
      if (l[x] === '~') water[y * cols + x] = 1
    }
  })
  return { cols, rows, cw: CW, lh: LH, open, water }
}
const px = (x, y) => [(x + 0.5) * CW, (y + 0.5) * LH]
const cellOf = (g, p) => Math.floor(p[1] / g.lh) * g.cols + Math.floor(p[0] / g.cw)
const cellsOf = (g, path) => path.map((p) => cellOf(g, p))
let passed = 0
const test = (name, fn) => { fn(); passed++; console.log('ok  ' + name) }

test('isSurface basics', () => {
  const g = grid(`
    #######
    #.....#
    #.....#
    #.....#
    #.....#
    #.....#
    #######`)
  assert.ok(isSurface(g, 1 * 7 + 1))
  assert.ok(!isSurface(g, 3 * 7 + 3)) // middle of the room
  assert.ok(!isSurface(g, 0)) // soil
  assert.ok(!isSurface(g, -1))
})

test('walking along the floor of a room', () => {
  const g = grid(`
    ##########
    #........#
    #........#
    #........#
    ##########`)
  const path = findPath(g, px(1, 3), px(8, 3))
  assert.ok(path)
  const cells = cellsOf(g, path)
  assert.strictEqual(cells.length, 8)
  for (const c of cells) assert.ok(isSurface(g, c))
  for (const p of path) assert.strictEqual(Math.floor(p[1] / LH), 3) // stays on the floor row
  assert.deepStrictEqual(path[0], px(1, 3))
  assert.deepStrictEqual(path[path.length - 1], px(8, 3))
})

test('U-shaped corridor', () => {
  const g = grid(`
    #########
    #.#####.#
    #.#####.#
    #.#####.#
    #.......#
    #########`)
  const path = findPath(g, px(1, 1), px(7, 1))
  assert.ok(path)
  const cells = cellsOf(g, path)
  for (const c of cells) assert.ok(g.open[c] === 1 && isSurface(g, c))
  assert.ok(cells.some((c) => ((c / g.cols) | 0) === 4), 'goes through the bottom run')
  assert.ok(path.length >= 9 && path.length <= 12, 'length ' + path.length)
  // neighbouring points are about one cell apart (no jumps through soil)
  for (let k = 1; k < cells.length; k++) {
    const dx = Math.abs((cells[k] % g.cols) - (cells[k - 1] % g.cols))
    const dy = Math.abs(((cells[k] / g.cols) | 0) - ((cells[k - 1] / g.cols) | 0))
    assert.ok(dx <= 1 && dy <= 1)
  }
})

test('a closed pocket is unreachable', () => {
  const g = grid(`
    ##########
    #...#....#
    #...#....#
    ##########`)
  assert.strictEqual(findPath(g, px(1, 1), px(8, 2)), null)
  assert.ok(findPath(g, px(1, 1), px(3, 2)))
})

test('water blocks the way; going around works', () => {
  const blocked = grid(`
    #########
    #...~...#
    #########`)
  assert.strictEqual(findPath(blocked, px(1, 1), px(7, 1)), null)
  assert.ok(!isSurface(blocked, 1 * 9 + 4))

  const around = grid(`
    #########
    #..~....#
    #.#####.#
    #.......#
    #########`)
  const path = findPath(around, px(1, 1), px(7, 1))
  assert.ok(path)
  const cells = cellsOf(around, path)
  assert.ok(cells.some((c) => ((c / around.cols) | 0) === 3), 'detours along the bottom')
  assert.ok(!cells.includes(1 * 9 + 3), 'never steps into the water')
})

test('hop across a 2-cell wide gap', () => {
  const g = grid(`
    ###########
    #.........#
    #.........#
    #.........#
    #.........#
    ###########`)
  // (5,1) is on the ceiling, (5,4) on the floor; rows 2 and 3 in between are open air
  assert.ok(!isSurface(g, 2 * 11 + 5) && !isSurface(g, 3 * 11 + 5))
  const hopped = findPath(g, px(5, 1), px(5, 4))
  assert.ok(hopped)
  assert.strictEqual(hopped.length, 2)
  assert.deepStrictEqual(hopped, [px(5, 1), px(5, 4)])
  const walked = findPath(g, px(5, 1), px(5, 4), { hop: 1 })
  assert.ok(walked && walked.length > 4, 'without hops the ant walks around')
  // water in the gap stops the hop
  const w = grid(`
    ###########
    #.........#
    #....~....#
    #.........#
    #.........#
    ###########`)
  const wp = findPath(w, px(5, 1), px(5, 4))
  assert.ok(wp && wp.length > 2)
})

test('snapping from the middle of a big room', () => {
  const g = grid(`
    ###########
    #.........#
    #.........#
    #.........#
    #.........#
    #.........#
    ###########`)
  const mid = px(5, 3)
  assert.ok(nearestSurface(g, mid) >= 0)
  const c = nearestSurface(g, mid, 4)
  assert.ok(isSurface(g, c))
  assert.strictEqual(nearestSurface(g, mid, 1), -1) // too far for snap 1
  const path = findPath(g, mid, px(9, 5))
  assert.ok(path && path.length >= 1)
  // a point in soil snaps to a nearby surface cell
  const g2 = grid(`
    #######
    #.....#
    #######`)
  assert.ok(nearestSurface(g2, px(3, 0)) >= 0)
  assert.strictEqual(nearestSurface(grid(`
    ###############
    ###############
    ###############
    ###############
    ###############
    ###############
    ###############
    ###############
    ###############
    ###############
    ###############
    ###############
    ##############.`), px(1, 1)), -1)
})

test('reachable() returns only connected surface cells', () => {
  const g = grid(`
    ##########
    #...#....#
    #...#....#
    #...#....#
    ##########`)
  const r = reachable(g, px(1, 1))
  assert.ok(r.size > 0)
  for (const c of r) {
    assert.ok(isSurface(g, c))
    assert.ok((c % g.cols) < 4, 'stays in the left chamber')
  }
  assert.ok(r.has(1 * 10 + 1))
  // every surface cell of the left chamber is found
  let expected = 0
  for (let i = 0; i < g.cols * g.rows; i++) if (isSurface(g, i) && (i % g.cols) < 4) expected++
  assert.strictEqual(r.size, expected)
  assert.ok(reachable(g, px(1, 1), { maxCells: 3 }).size <= 3)
  // water splits a corridor
  const w = grid(`
    #########
    #..~....#
    #########`)
  assert.strictEqual(reachable(w, px(1, 1)).size, 2)
})

test('maxNodes stops the search', () => {
  const g = grid(`
    ##############
    #............#
    ##############`)
  assert.strictEqual(findPath(g, px(1, 1), px(12, 1), { maxNodes: 3 }), null)
  assert.ok(findPath(g, px(1, 1), px(12, 1)))
})

test('performance: 640 x 190 grid, big room + winding corridor', () => {
  const cols = 640, rows = 190
  const open = new Uint8Array(cols * rows), water = new Uint8Array(cols * rows)
  const carve = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) open[y * cols + x] = 1 }
  carve(5, 5, 200, 100) // big room
  // snake: horizontal runs 2 cells tall joined by vertical links, going right and left
  let x = 100, y = 105
  carve(x, 101, x + 1, y) // link down from the room
  const runs = [[x, 600], [600, 20], [20, 600], [600, 20]]
  const ys = [106, 126, 146, 166]
  let corridorLen = 0
  for (let r = 0; r < runs.length; r++) {
    const [a, b] = runs[r]
    carve(Math.min(a, b), ys[r], Math.max(a, b), ys[r] + 1)
    corridorLen += Math.abs(b - a)
    if (r + 1 < runs.length) carve(b - 1, ys[r], b, ys[r + 1] + 1)
  }
  const g = { cols, rows, cw: CW, lh: LH, open, water }
  const from = px(6, 6), to = px(20, 167)
  findPath(g, from, to) // warm-up (buffers, JIT)
  const t0 = performance.now()
  let path
  for (let k = 0; k < 5; k++) path = findPath(g, from, to)
  const ms = (performance.now() - t0) / 5
  console.log(`    findPath over ${cols}x${rows}: ${ms.toFixed(1)} ms, ${path && path.length} points (corridor ~${corridorLen} cells)`)
  assert.ok(path && path.length > 1500)
  assert.ok(ms < 100, 'too slow: ' + ms)
  const t1 = performance.now()
  const rc = reachable(g, from)
  console.log(`    reachable: ${(performance.now() - t1).toFixed(1)} ms, ${rc.size} cells`)
  // short path in the same grid
  const t2 = performance.now()
  findPath(g, px(6, 6), px(150, 99))
  console.log(`    short path: ${(performance.now() - t2).toFixed(1)} ms`)
})

console.log(`\nAll ${passed} tests passed.`)
