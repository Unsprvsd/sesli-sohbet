// Test for src/ascii/scenes/nestgoals.ts. Run: node --experimental-strip-types tools/test-nestgoals.mjs
import assert from 'node:assert'
import { planRoomGoal, goalFrontier, goalRemaining, goalDone, growthWanted, stampCells } from '../src/ascii/scenes/nestgoals.ts'

const cols = 200, rows = 80, skyRows = 5
function makeGrid() {
  const open = new Uint8Array(cols * rows), stone = new Uint8Array(cols * rows), water = new Uint8Array(cols * rows)
  const rect = (a, x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) a[y * cols + x] = 1 }
  rect(open, 80, 12, 100, 18) // start room
  rect(open, 90, 5, 91, 11) // entrance shaft up into the sky
  rect(stone, 130, 20, 150, 40) // stone block
  rect(stone, 30, 30, 45, 36)
  rect(open, 60, 45, 72, 52) // closed water pocket ...
  rect(water, 60, 49, 72, 52) // ... half full
  return { cols, rows, open, stone, water, skyRows }
}
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const opts = { down: 0.4, roomSize: 7, roomFlat: 2.2, corridor: 1.2, corridorLen: 12 }

function touches(g, i, arr) {
  const x = i % cols, y = (i - x) / cols
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const xx = x + dx, yy = y + dy
    if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue
    if (arr[yy * cols + xx]) return true
  }
  return false
}
/** dig a goal completely, always via goalFrontier; returns the number of dug cells */
function digAll(goal, g, qx = 90, qy = 15) {
  let dug = 0
  let last = goalRemaining(goal, g)
  for (let guard = 0; guard < 100000 && !goalDone(goal, g); guard++) {
    const i = goalFrontier(goal, g, qx, qy)
    assert.ok(i >= 0, 'frontier must exist while goal is not done')
    assert.ok(!g.open[i] && !g.stone[i])
    g.open[i] = 1
    dug++
    const r = goalRemaining(goal, g)
    assert.ok(r < last, 'remaining must decrease')
    last = r
  }
  return dug
}
function flood(g, start) {
  const seen = new Uint8Array(cols * rows)
  const st = [start]
  seen[start] = 1
  while (st.length) {
    const i = st.pop(), x = i % cols, y = (i - x) / cols
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy
      if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue
      const j = yy * cols + xx
      if (g.open[j] && !seen[j]) { seen[j] = 1; st.push(j) }
    }
  }
  return seen
}

// 1. plan: all cells soil, none touch stone / water
let planned = 0
for (let seed = 1; seed <= 30; seed++) {
  const g = makeGrid()
  const goal = planRoomGoal(g, rng(seed), opts, seed)
  if (!goal) continue
  planned++
  assert.equal(goal.id, seed)
  const cells = stampCells(goal, g)
  assert.equal(new Set(cells).size, cells.length)
  for (const i of cells) {
    const y = Math.floor(i / cols)
    assert.ok(y >= skyRows, 'not in sky')
    assert.ok(!g.stone[i] && !g.water[i], 'no stone / water inside')
    assert.ok(!touches(g, i, g.stone), 'does not touch stone')
    assert.ok(!touches(g, i, g.water), 'does not touch water')
    const x = i % cols
    assert.ok(x >= 2 && x <= cols - 3 && y <= rows - 3, 'edge margin')
  }
  assert.ok(goalRemaining(goal, g) > 20)
}
assert.ok(planned >= 25, 'most seeds should find a place, got ' + planned)
console.log('planned goals:', planned, '/ 30')

// 2. dig it out: tunnel + room, connected to the start room
for (const seed of [3, 4, 5, 6]) {
  const g = makeGrid()
  const goal = planRoomGoal(g, rng(seed), opts, 1)
  assert.ok(goal)
  assert.ok(!goalDone(goal, g))
  const before = g.open.reduce((a, b) => a + b, 0)
  const dug = digAll(goal, g)
  assert.ok(dug > 30)
  assert.equal(g.open.reduce((a, b) => a + b, 0), before + dug)
  assert.ok(goalDone(goal, g) && goalFrontier(goal, g, 90, 15) === -1)
  const seen = flood(g, 15 * cols + 90)
  const roomStamp = goal.stamps[goal.stamps.length - 1]
  assert.ok(seen[Math.round(roomStamp.y) * cols + Math.round(roomStamp.x)], 'new room is connected to the start room')
  // every cell of the goal is reachable
  for (const i of stampCells(goal, g)) assert.ok(seen[i], 'goal cell connected')
  console.log(`seed ${seed}: dug ${dug} cells, stamps ${goal.stamps.length}`)
}

// 3. no break into the water pocket unless allowed
{
  const g = makeGrid()
  let nearWater = 0
  for (let seed = 1; seed <= 200; seed++) {
    const goal = planRoomGoal(g, rng(seed), { ...opts, roomSize: 10, corridorLen: 25 }, 1)
    if (goal) for (const i of stampCells(goal, g)) assert.ok(!g.open[i] || Math.floor(i / cols) < 20 || (i % cols >= 60 && i % cols <= 72 && Math.floor(i / cols) < 49), 'only existing open cells (start room, dry pocket air)')
    if (goal) for (const i of stampCells(goal, g)) if (!g.open[i] && touches(g, i, g.water)) nearWater++
  }
  assert.equal(nearWater, 0)
  // with allowWater the planner may use the pocket: just must not crash and must stay deterministic
  const a = planRoomGoal(makeGrid(), rng(9), { ...opts, allowWater: true }, 1)
  const b = planRoomGoal(makeGrid(), rng(9), { ...opts, allowWater: true }, 1)
  assert.deepEqual(a, b)
}

// 4. different seeds differ; same seed is identical
{
  const g = makeGrid()
  const a = planRoomGoal(g, rng(1), opts, 1), b = planRoomGoal(g, rng(2), opts, 1), a2 = planRoomGoal(g, rng(1), opts, 1)
  assert.deepEqual(a, a2)
  assert.notDeepEqual(a.stamps, b.stamps)
}

// 5. growthWanted flips with the ant count
{
  const g = makeGrid()
  const freeCells = (() => { let n = 0; for (let i = 0; i < cols * rows; i++) if (g.open[i] && !g.water[i] && Math.floor(i / cols) >= skyRows) n++; return n })()
  const per = 40
  const fit = Math.floor(freeCells / per)
  assert.equal(growthWanted(g, fit - 1, per), false)
  assert.equal(growthWanted(g, fit + 5, per), true)
}

// 6. reach
{
  const g = makeGrid()
  const goal = planRoomGoal(g, rng(3), opts, 1)
  const i = goalFrontier(goal, g, 90, 15)
  assert.ok(i >= 0)
  const x = i % cols, y = (i - x) / cols
  assert.equal(goalFrontier(goal, g, x, y, 1.5), i)
  assert.equal(goalFrontier(goal, g, x + 100, y + 100, 5), -1)
  assert.equal(goalFrontier(goal, g, x + 30, y, 5), -1)
}

// 7. order: the tunnel (low stamp index) is dug before the room
{
  const g = makeGrid()
  const goal = planRoomGoal(g, rng(3), opts, 1)
  let maxStamp = 0
  const idxOf = (i) => { const x = i % cols, y = (i - x) / cols; for (let k = 0; k < goal.stamps.length; k++) { const s = goal.stamps[k]; const a = (x - s.x) / s.rx, b = (y - s.y) / s.ry; if (a * a + b * b <= 1) return k } return -1 }
  let prev = 0
  for (let n = 0; n < 5000 && !goalDone(goal, g); n++) {
    const i = goalFrontier(goal, g, 90, 15)
    const k = idxOf(i)
    assert.ok(k >= prev - 2, 'stamps are dug roughly in order')
    prev = Math.max(prev, k)
    g.open[i] = 1
    maxStamp = Math.max(maxStamp, k)
  }
  assert.equal(maxStamp, goal.stamps.length - 1)
}

// 8. timing
{
  const g = makeGrid()
  const goal = planRoomGoal(g, rng(3), { ...opts, roomSize: 15 }, 1)
  let t = performance.now()
  for (let n = 0; n < 200; n++) goalFrontier(goal, g, 90 + (n % 7), 15)
  const t1 = performance.now() - t
  const big = { cols: 640, rows: 190, open: new Uint8Array(640 * 190), stone: new Uint8Array(640 * 190), water: new Uint8Array(640 * 190), skyRows: 10 }
  for (let y = 30; y < 40; y++) for (let x = 300; x < 340; x++) big.open[y * 640 + x] = 1
  t = performance.now()
  const bg = planRoomGoal(big, rng(5), opts, 1)
  const t2 = performance.now() - t
  assert.ok(bg)
  t = performance.now()
  for (let n = 0; n < 200; n++) goalFrontier(bg, big, 320, 35)
  const t3 = performance.now() - t
  console.log(`200 goalFrontier calls: ${t1.toFixed(2)} ms (200x80), ${t3.toFixed(2)} ms (640x190); planRoomGoal on 640x190: ${t2.toFixed(1)} ms`)
  assert.ok(t1 < 200 && t3 < 200)
}
console.log('nestgoals: all tests passed')
