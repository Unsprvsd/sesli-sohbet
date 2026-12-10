// Water for the ant nest: a "falling sand" automaton (like Noita).
// An automaton = a grid of cells; each tick every awake cell follows a few simple rules.
//
// Grid: cell index i = y * cols + x. open[i] = 1 means empty space (air or water).
// water[i] = 1 means water fills that open cell. Anything not open (soil, stone, outside the grid) is a wall.
// The caller owns `open` and `water`: we keep REFERENCES and only edit `water` ourselves.
// When the caller digs soil or adds water it must call wake() / wakeAround() so we look at that place again.
//
// HOW WE AVOID JITTER (water shaking left and right for ever):
//  - A cell that is at rest leaves the `active` set, so it costs nothing and cannot move.
//  - Sideways moves are only made towards a cell that has a DROP (the cell below it is free), so every
//    move goes somewhere the water can fall further down. Moving along a flat surface for no reason
//    (a random walk) never happens, so a flat surface simply has no legal move and goes to sleep.
//  - A cell that received water this tick does not move again in the same tick.

export class WaterSim {
  cols: number
  rows: number
  open: Uint8Array
  water: Uint8Array
  /** how far (cells) water may slide sideways in one tick */
  flow: number = 4
  /** awake cells: only these are looked at in step() */
  active: Set<number> = new Set()

  private seedState: number
  private stamp: Int32Array // tick number in which a cell last received water
  private orig: Int8Array // value at first touch in this tick, -1 = untouched
  private tick: number = 0

  constructor(cols: number, rows: number, open: Uint8Array, water: Uint8Array, seed?: number) {
    this.cols = cols
    this.rows = rows
    this.open = open
    this.water = water
    this.seedState = (seed === undefined ? 123456789 : seed) >>> 0
    this.stamp = new Int32Array(cols * rows).fill(-1)
    this.orig = new Int8Array(cols * rows).fill(-1)
    // at the start every water cell is awake
    for (let i = 0; i < water.length; i++) if (water[i] && open[i]) this.active.add(i)
  }

  // small seeded random generator (mulberry32): same seed = same numbers
  private rnd(): number {
    this.seedState = (this.seedState + 0x6d2b79f5) >>> 0
    let t = this.seedState
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** wake one cell (call it when water was added there or a wall next to water was dug) */
  wake(i: number): void {
    if (i >= 0 && i < this.open.length) this.active.add(i)
  }

  /** wake a cell and its 8 neighbours */
  wakeAround(i: number): void {
    const { cols, rows } = this
    if (i < 0 || i >= cols * rows) return
    const x = i % cols
    const y = (i - x) / cols
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx
        const ny = y + dy
        if (nx >= 0 && nx < cols && ny >= 0 && ny < rows) this.active.add(ny * cols + nx)
      }
    }
  }

  // wake the water in the same row on both sides of a cell (through open cells, until a wall).
  // Needed because water may slide through a row of water towards a hole: when the hole frees up,
  // the cells far away in that row must look again.
  private wakeRow(i: number): void {
    const { cols, open, water } = this
    const x = i % cols
    const base = i - x
    for (let d = -1; d <= 1; d += 2) {
      for (let nx = x + d, c = 0; nx >= 0 && nx < cols && c < 64; nx += d, c++) {
        const j = base + nx
        if (!open[j]) break
        if (water[j]) this.active.add(j)
      }
    }
  }

  /** true when nothing is awake (all water is at rest) */
  settled(): boolean {
    return this.active.size === 0
  }

  // a free cell = open and no water in it (water may move in)
  private free(x: number, y: number): boolean {
    if (x < 0 || x >= this.cols || y < 0 || y >= this.rows) return false
    const i = y * this.cols + x
    return this.open[i] === 1 && this.water[i] === 0
  }

  /** ONE tick. Returns the (unique) cells whose water value changed. */
  step(): number[] {
    const { cols, rows, water, open } = this
    const tick = ++this.tick
    if (this.active.size === 0) return []

    // sort the awake cells: bottom row first. Inside a row the direction is random per tick (no left/right bias).
    const flip = this.rnd() < 0.5
    const keys = new Int32Array(this.active.size)
    let n = 0
    for (const i of this.active) {
      const x = i % cols
      const y = (i - x) / cols
      keys[n++] = (rows - 1 - y) * cols + (flip ? cols - 1 - x : x)
    }
    keys.sort()
    this.active.clear()

    const touched: number[] = []
    const touch = (i: number) => {
      if (this.orig[i] < 0) {
        this.orig[i] = water[i]
        touched.push(i)
      }
    }
    // move water from one cell to another, and wake the neighbours of both
    const move = (from: number, to: number) => {
      touch(from)
      touch(to)
      water[from] = 0
      water[to] = 1
      this.stamp[to] = tick
      this.wakeAround(from)
      this.wakeAround(to)
      this.wakeRow(from)
    }

    for (let k = 0; k < n; k++) {
      const key = keys[k]
      const ry = Math.floor(key / cols)
      const rx = key - ry * cols
      const y = rows - 1 - ry
      const x = flip ? cols - 1 - rx : rx
      const i = y * cols + x
      if (!water[i] || !open[i]) continue // nothing to move (no longer water)
      if (this.stamp[i] === tick) {
        this.active.add(i) // it just arrived: look at it again next tick
        continue
      }
      // 1. straight down
      if (this.free(x, y + 1)) {
        move(i, i + cols)
        continue
      }
      // 2. diagonally down, random side first
      const left = this.rnd() < 0.5
      const d1 = left ? -1 : 1
      if (this.free(x + d1, y + 1) && this.free(x + d1, y)) {
        move(i, i + cols + d1)
        continue
      }
      if (this.free(x - d1, y + 1) && this.free(x - d1, y)) {
        move(i, i + cols - d1)
        continue
      }
      // 3. slide sideways to the nearest free cell that has a drop below it. We may pass THROUGH water cells
      //    in the same row (that is how pressure pushes a whole row of water out of a hole: the far end of the
      //    row ends up in the drop). Only FREE cells count against `flow`, so the reach stays short in open air.
      let target = -1
      for (let side = 0; side < 2 && target < 0; side++) {
        const d = side === 0 ? d1 : -d1
        let used = 0
        for (let nx = x + d; nx >= 0 && nx < cols; nx += d) {
          const j = y * cols + nx
          if (!open[j]) break // wall
          if (water[j]) continue // pass through water
          if (++used > this.flow) break
          if (this.free(nx, y + 1)) {
            target = j
            break
          }
        }
      }
      if (target >= 0) {
        move(i, target)
        continue
      }
      // 4. nothing to do: at rest (it is not added back to `active`)
    }

    // report cells whose final value differs from the start of the tick
    const changed: number[] = []
    for (const i of touched) {
      if (this.orig[i] !== water[i]) changed.push(i)
      this.orig[i] = -1
    }
    return changed
  }
}
