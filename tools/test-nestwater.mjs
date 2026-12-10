// Tests for src/ascii/scenes/nestwater.ts
// Run: node --experimental-strip-types tools/test-nestwater.mjs
import assert from 'node:assert'
import { WaterSim } from '../src/ascii/scenes/nestwater.ts'

const sum = (a) => a.reduce((s, v) => s + v, 0)

// a box: open inside x0..x1, y0..y1 (inclusive), everything else wall
function makeGrid(cols, rows) {
  return { cols, rows, open: new Uint8Array(cols * rows), water: new Uint8Array(cols * rows) }
}
function openBox(g, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g.open[y * g.cols + x] = 1
}
function runUntilSettled(sim, max = 5000) {
  let t = 0
  while (!sim.settled() && t < max) {
    sim.step()
    t++
  }
  return t
}
// height of the water in column x (count of water cells)
function heights(g, x0, x1) {
  const h = []
  for (let x = x0; x <= x1; x++) {
    let c = 0
    for (let y = 0; y < g.rows; y++) c += g.water[y * g.cols + x]
    h.push(c)
  }
  return h
}

// 1. column of water in a closed box ends flat and settled, count conserved every tick
{
  const g = makeGrid(14, 20)
  openBox(g, 1, 1, 12, 18) // 12 wide
  for (let y = 3; y <= 14; y++) g.water[y * g.cols + 6] = 1 // column, 12 cells
  for (let y = 3; y <= 14; y++) g.water[y * g.cols + 7] = 1 // 24 cells = exactly 2 rows of 12
  const total = sum(g.water)
  const sim = new WaterSim(g.cols, g.rows, g.open, g.water, 1)
  let t = 0
  while (!sim.settled() && t < 5000) {
    sim.step()
    assert.strictEqual(sum(g.water), total)
    t++
  }
  assert.ok(sim.settled(), 'column should settle')
  const h = heights(g, 1, 12)
  // sideways reach is `flow` = 4 cells, so a very gentle slope (steps of 1) can stay: allow 2 here
  assert.ok(Math.max(...h) - Math.min(...h) <= 2, 'surface flat within 2: ' + h)
  // the water sits on the floor (no floating cells)
  for (let x = 1; x <= 12; x++) assert.strictEqual(g.water[18 * g.cols + x], 1, 'floor row full')
  console.log('ok 1 column settles flat in', t, 'ticks, heights', h.join(','))
}

// 2. odd amount: heights differ by at most 1
{
  const g = makeGrid(14, 20)
  openBox(g, 1, 1, 12, 18)
  for (let y = 2; y <= 12; y++) g.water[y * g.cols + 3] = 1
  for (let y = 5; y <= 12; y++) g.water[y * g.cols + 4] = 1
  const total = sum(g.water)
  const sim = new WaterSim(g.cols, g.rows, g.open, g.water, 5)
  sim.flow = 12 // reach over the whole box: now the surface is flat within 1
  runUntilSettled(sim)
  assert.ok(sim.settled())
  assert.strictEqual(sum(g.water), total)
  const h = heights(g, 1, 12)
  assert.ok(Math.max(...h) - Math.min(...h) <= 1, 'flat within 1: ' + h)
  console.log('ok 2 uneven amount, heights', h.join(','))
}

// 3. count never changes over thousands of ticks; also changed list is right
{
  const g = makeGrid(30, 30)
  openBox(g, 2, 2, 27, 27)
  for (let y = 2; y < 12; y++) for (let x = 5; x < 20; x++) g.water[y * g.cols + x] = 1
  const total = sum(g.water)
  const sim = new WaterSim(g.cols, g.rows, g.open, g.water, 9)
  for (let t = 0; t < 3000; t++) {
    const before = Uint8Array.from(g.water)
    const changed = sim.step()
    assert.strictEqual(sum(g.water), total)
    assert.strictEqual(new Set(changed).size, changed.length, 'unique')
    const real = []
    for (let i = 0; i < g.water.length; i++) if (before[i] !== g.water[i]) real.push(i)
    assert.deepStrictEqual([...changed].sort((a, b) => a - b), real)
  }
  assert.ok(sim.settled())
  console.log('ok 3 count conserved, changed list exact')
}

// 4. side pool runs down a freshly opened channel and ends at the bottom
{
  const g = makeGrid(30, 30)
  openBox(g, 2, 2, 8, 10) // pool room, high up (7 wide, 9 high)
  openBox(g, 12, 20, 27, 27) // low room
  for (let y = 6; y <= 10; y++) for (let x = 2; x <= 8; x++) g.water[y * g.cols + x] = 1
  const total = sum(g.water)
  const sim = new WaterSim(g.cols, g.rows, g.open, g.water, 3)
  runUntilSettled(sim)
  assert.ok(sim.settled())
  const lowBefore = sum(g.water.slice(20 * g.cols)) // water in rows 20+
  assert.strictEqual(lowBefore, 0)
  // dig a channel: out of the pool at its bottom-right, then a shaft down, then into the low room
  const chan = []
  for (let x = 9; x <= 12; x++) chan.push(10 * g.cols + x) // 4 cells = within the sideways reach
  for (let y = 11; y <= 19; y++) chan.push(y * g.cols + 12)
  for (const i of chan) {
    g.open[i] = 1
    sim.wakeAround(i)
  }
  for (let t = 0; t < 3000 && !sim.settled(); t++) {
    sim.step()
    assert.strictEqual(sum(g.water), total)
  }
  assert.ok(sim.settled())
  const low = sum(g.water.slice(20 * g.cols))
  assert.strictEqual(low, total - sum(g.water.slice(0, 20 * g.cols)))
  assert.ok(low >= total - 12, 'most water left the pool: ' + low) // pool floor row keeps a thin leftover
  // the channel must be dry on the shaft part except what stays at rest on a floor; the shaft has no floor cells
  // that hold water above the low room
  for (let y = 11; y <= 19; y++) assert.strictEqual(g.water[y * g.cols + 12], 0, 'shaft empty at row ' + y)
  // pool surface and low pool both flat
  const hp = heights(g, 2, 8)
  assert.ok(Math.max(...hp) - Math.min(...hp) <= 2)
  console.log('ok 4 channel drained: water in low room =', low, 'of', total)
}

// 5. a closed full box stays settled
{
  const g = makeGrid(12, 12)
  openBox(g, 1, 1, 10, 10)
  g.water.set(g.open)
  const sim = new WaterSim(g.cols, g.rows, g.open, g.water)
  runUntilSettled(sim)
  assert.ok(sim.settled())
  assert.strictEqual(sum(g.water), 100)
  assert.deepStrictEqual(sim.step(), [])
  console.log('ok 5 full box stays settled')
}

// 6. two separate boxes do not mix
{
  const g = makeGrid(30, 14)
  openBox(g, 1, 1, 8, 12)
  openBox(g, 12, 1, 25, 12)
  for (let y = 2; y <= 6; y++) for (let x = 1; x <= 8; x++) g.water[y * g.cols + x] = 1
  const a = sum(g.water)
  const sim = new WaterSim(g.cols, g.rows, g.open, g.water, 4)
  runUntilSettled(sim)
  let right = 0
  for (let y = 0; y < g.rows; y++) for (let x = 9; x < g.cols; x++) right += g.water[y * g.cols + x]
  assert.strictEqual(right, 0)
  assert.strictEqual(sum(g.water), a)
  console.log('ok 6 boxes do not mix')
}

// 7. speed: 10,000 ticks on 60x40
{
  const g = makeGrid(60, 40)
  openBox(g, 1, 1, 58, 38)
  for (let y = 1; y < 15; y++) for (let x = 10; x < 50; x++) g.water[y * g.cols + x] = 1
  const total = sum(g.water)
  const sim = new WaterSim(g.cols, g.rows, g.open, g.water, 11)
  const t0 = performance.now()
  for (let t = 0; t < 10000; t++) {
    sim.step()
    if (t % 1000 === 500) {
      // stir: wake everything now and then so the work is not trivially zero
      for (let i = 0; i < g.water.length; i++) if (g.water[i]) sim.wake(i)
    }
  }
  const ms = performance.now() - t0
  assert.strictEqual(sum(g.water), total)
  assert.ok(ms < 1000, 'too slow: ' + ms)
  console.log('ok 7 10,000 ticks on 60x40 took', ms.toFixed(1), 'ms; settled =', sim.settled())
}

// 8. same seed = same result, different seed may differ
{
  const make = (seed) => {
    const g = makeGrid(30, 30)
    openBox(g, 2, 2, 27, 27)
    for (let y = 2; y < 14; y++) for (let x = 12; x < 16; x++) g.water[y * g.cols + x] = 1
    const sim = new WaterSim(g.cols, g.rows, g.open, g.water, seed)
    const log = []
    for (let t = 0; t < 200; t++) log.push(sim.step().join(','))
    return { water: Array.from(g.water), log }
  }
  const a = make(42)
  const b = make(42)
  assert.deepStrictEqual(a, b)
  const c = make(43)
  assert.notDeepStrictEqual(a.log, c.log)
  console.log('ok 8 deterministic per seed')
}

console.log('ALL OK')
