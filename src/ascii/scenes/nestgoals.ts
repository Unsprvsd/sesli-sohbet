// nestgoals.ts - "what should the ants dig next?", decided LIVE from the current tiles.
// There is no blueprint: a goal is a few ellipses ("stamps") placed on soil that is still
// untouched. Ants dig the soil cells inside the stamps, starting where the goal touches open space.
// Pure TypeScript: no imports, no drawing. Cell units everywhere (one cell = one letter).

/** an ellipse in CELL units (x, y = centre, rx, ry = half width / half height). The goal = all cells inside any stamp */
export type Stamp = { x: number; y: number; rx: number; ry: number }
/** stamps are in dig order: a tunnel first, then the room. `by` = who asked (e.g. 'colony') */
export type DigGoal = { id: number; kind: 'room' | 'tunnel' | 'custom'; stamps: Stamp[]; by?: string }
/** the part of the tile world the goals need (arrays: 1 = yes, index = y * cols + x) */
export type GoalGrid = { cols: number; rows: number; open: Uint8Array; stone: Uint8Array; water: Uint8Array; skyRows: number }
export type GoalOpts = {
  down: number // 0 = sideways .. 1 = more downwards
  roomSize: number // room half width, in cells
  roomFlat: number // room width / height
  corridor: number // tunnel half width, in cells
  corridorLen: number // gap between rooms, in cells
  allowWater?: boolean
}

// ---------- helpers ----------

/** soil = not open, not stone, and not in the sky rows */
function isSoilAt(g: GoalGrid, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= g.cols || y >= g.rows || y < g.skyRows) return false
  const i = y * g.cols + x
  return !g.open[i] && !g.stone[i]
}

/** cells (indices) whose centre lies inside one ellipse */
function cellsOfStamp(s: Stamp, g: GoalGrid, out: number[]): void {
  const x0 = Math.max(0, Math.ceil(s.x - s.rx)), x1 = Math.min(g.cols - 1, Math.floor(s.x + s.rx))
  const y0 = Math.max(0, Math.ceil(s.y - s.ry)), y1 = Math.min(g.rows - 1, Math.floor(s.y + s.ry))
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const a = (x - s.x) / s.rx, b = (y - s.y) / s.ry
      if (a * a + b * b <= 1) out.push(y * g.cols + x)
    }
  }
}

// Cache: for every goal we remember its cells, sorted by the number of the first stamp that covers them.
// A WeakMap lets the cache disappear when the goal is thrown away.
type Cache = { stamps: Stamp[]; n: number; cols: number; rows: number; cells: Int32Array; stampOf: Int32Array }
const cache = new WeakMap<DigGoal, Cache>()

function cacheOf(goal: DigGoal, g: GoalGrid): Cache {
  const c = cache.get(goal)
  if (c && c.stamps === goal.stamps && c.n === goal.stamps.length && c.cols === g.cols && c.rows === g.rows) return c
  const seen = new Uint8Array(g.cols * g.rows)
  const cells: number[] = []
  const stampOf: number[] = []
  const tmp: number[] = []
  for (let k = 0; k < goal.stamps.length; k++) {
    tmp.length = 0
    cellsOfStamp(goal.stamps[k], g, tmp)
    for (const i of tmp) {
      if (seen[i]) continue
      seen[i] = 1
      cells.push(i)
      stampOf.push(k)
    }
  }
  // cells were added stamp by stamp, so they are already sorted by stamp index
  const fresh: Cache = { stamps: goal.stamps, n: goal.stamps.length, cols: g.cols, rows: g.rows, cells: Int32Array.from(cells), stampOf: Int32Array.from(stampOf) }
  cache.set(goal, fresh)
  return fresh
}

/** unique cell indices of the goal (soil or not) */
export function stampCells(goal: DigGoal, g: GoalGrid): number[] {
  return Array.from(cacheOf(goal, g).cells)
}

function soilAtIndex(g: GoalGrid, i: number): boolean {
  return !g.open[i] && !g.stone[i] && Math.floor(i / g.cols) >= g.skyRows
}

export function goalRemaining(goal: DigGoal, g: GoalGrid): number {
  const c = cacheOf(goal, g)
  let n = 0
  for (let k = 0; k < c.cells.length; k++) if (soilAtIndex(g, c.cells[k])) n++
  return n
}

export function goalDone(goal: DigGoal, g: GoalGrid): boolean {
  const c = cacheOf(goal, g)
  for (let k = 0; k < c.cells.length; k++) if (soilAtIndex(g, c.cells[k])) return false
  return true
}

/** the colony wants room when the open (non-water) cells per ant are fewer than `cellsPerAnt`. Sky rows do not count. */
export function growthWanted(g: GoalGrid, ants: number, cellsPerAnt: number): boolean {
  let n = 0
  for (let y = g.skyRows; y < g.rows; y++) {
    const row = y * g.cols
    for (let x = 0; x < g.cols; x++) if (g.open[row + x] && !g.water[row + x]) n++
  }
  return n < ants * cellsPerAnt
}

/**
 * The next soil cell to dig: inside the stamps and 4-touching an open (non-water) cell.
 * The lowest stamp number wins (a window of 2 stamps, so a tunnel is dug in order), then the nearest to (qx, qy).
 * -1 if there is none, or none within `reach` cells of (qx, qy).
 */
export function goalFrontier(goal: DigGoal, g: GoalGrid, qx: number, qy: number, reach: number = Infinity): number {
  const c = cacheOf(goal, g)
  const cols = g.cols, rows = g.rows, open = g.open, water = g.water
  const touchesAir = (i: number): boolean => {
    const x = i % cols
    const y = (i - x) / cols
    if (y === g.skyRows) return true // the ground line touches the sky (the first shaft of a new farm starts here)
    if (x > 0 && open[i - 1] && !water[i - 1]) return true
    if (x < cols - 1 && open[i + 1] && !water[i + 1]) return true
    if (y > 0 && open[i - cols] && !water[i - cols]) return true
    if (y < rows - 1 && open[i + cols] && !water[i + cols]) return true
    return false
  }
  let minStamp = -1
  let best = -1
  let bestD = Infinity
  const r2 = reach * reach
  for (let k = 0; k < c.cells.length; k++) {
    const s = c.stampOf[k]
    if (minStamp >= 0 && s > minStamp + 1) break // sorted: nothing later can be in the window
    const i = c.cells[k]
    if (!soilAtIndex(g, i) || !touchesAir(i)) continue
    if (minStamp < 0) minStamp = s
    const x = i % cols
    const dx = x - qx, dy = (i - x) / cols - qy
    const d = dx * dx + dy * dy
    if (d <= r2 && d < bestD) {
      bestD = d
      best = i
    }
  }
  return best
}

// ---------- planning a new room ----------

/**
 * A new "tunnel + room" goal next to existing open space. Sideways mostly, down by opts.down.
 * Everything must lie on untouched soil, away from stone, water, the grid edge and other open space.
 * Returns null when nothing fits after ~60 tries. Same `rand` gives the same goal.
 */
export function planRoomGoal(g: GoalGrid, rand: () => number, opts: GoalOpts, nextId: number): DigGoal | null {
  const { cols, rows, open, stone, water, skyRows } = g
  const allowWater = !!opts.allowWater
  // all possible source cells: open, dry, with a 3x3 free neighbourhood ("clearance"), not in the sky
  const sources: number[] = []
  for (let y = Math.max(1, skyRows + 1); y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      const i = y * cols + x
      if (!open[i] || water[i]) continue
      let ok = true
      for (let dy = -1; dy <= 1 && ok; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const j = i + dy * cols + dx
          if (!open[j] || water[j] || stone[j]) { ok = false; break }
        }
      }
      if (ok) sources.push(i)
    }
  }
  if (!sources.length) return null

  /** check one stamp. `near` = close to the source: it may overlap the open space it starts from. */
  const stampOk = (s: Stamp, near: boolean): boolean => {
    const mOpen = 2
    const x0 = Math.floor(s.x - s.rx) - 2, x1 = Math.ceil(s.x + s.rx) + 2
    const y0 = Math.floor(s.y - s.ry) - 2, y1 = Math.ceil(s.y + s.ry) + 2
    // edge margin: the whole stamp 2 cells away from the grid edge, and below the sky
    if (x0 + 2 < 2 || x1 - 2 > cols - 3 || y1 - 2 > rows - 3 || y0 + 2 < skyRows + (near ? 0 : 1)) return false
    const bx0 = Math.floor(s.x - s.rx), bx1 = Math.ceil(s.x + s.rx)
    const by0 = Math.floor(s.y - s.ry), by1 = Math.ceil(s.y + s.ry)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * cols + x
        // how far this cell is outside the stamp's own box
        const ox = x < bx0 ? bx0 - x : x > bx1 ? x - bx1 : 0
        const oy = y < by0 ? by0 - y : y > by1 ? y - by1 : 0
        const out = Math.max(ox, oy)
        if (stone[i] && out <= 1) return false // stone: keep 1 cell away
        if (water[i] && !allowWater && out <= 1) return false // water: keep 1 cell away
        // open space is only allowed near the source (the tunnel starts from it)
        if (!near && open[i] && !(water[i] && allowWater) && out <= mOpen) return false
      }
    }
    // cells really inside must be soil (near stamps may also contain the open source space)
    const inside: number[] = []
    cellsOfStamp(s, g, inside)
    for (const i of inside) {
      const x = i % cols, y = (i - x) / cols
      if (isSoilAt(g, x, y)) continue
      if (near && open[i] && !water[i]) continue
      if (allowWater && water[i]) continue
      return false
    }
    return true
  }

  for (let attempt = 0; attempt < 60; attempt++) {
    const src = sources[Math.floor(rand() * sources.length)]
    const sx = src % cols, sy = (src - sx) / cols
    // direction: sideways mostly, downward by opts.down, rarely up
    const side = rand() < 0.5 ? 1 : -1
    const tilt = Math.max(-1.2, Math.min(1.2, (rand() - 0.25) * (0.4 + opts.down * 1.2)))
    const dx = side * Math.cos(tilt), dy = Math.sin(tilt)
    // march from the source until we leave the open space: that is where the tunnel starts
    let px = -1, py = -1
    for (let t = 1; t <= 60; t += 0.5) {
      const x = Math.round(sx + dx * t), y = Math.round(sy + dy * t)
      if (x < 0 || y < 0 || x >= cols || y >= rows) break
      const i = y * cols + x
      if (open[i]) {
        if (water[i]) break // a wet wall: try elsewhere
        continue
      }
      if (isSoilAt(g, x, y)) { px = x; py = y }
      break
    }
    if (px < 0) continue

    // the room
    const rx = Math.max(2, opts.roomSize * (0.8 + 0.4 * rand()))
    const ry = Math.max(1.5, rx / Math.max(0.5, opts.roomFlat * (0.8 + 0.4 * rand())))
    const extent = rx * Math.abs(dx) + ry * Math.abs(dy)
    const gap = Math.max(2, opts.corridorLen * (0.6 + 0.8 * rand()))
    const cx = px + dx * (gap + extent), cy = py + dy * (gap + extent)
    // the wobbly tunnel from (px, py) to the room's near edge, one stamp per cell
    const ex = cx - dx * extent * 0.7, ey = cy - dy * extent * 0.7
    const len = Math.hypot(ex - px, ey - py)
    const steps = Math.max(2, Math.round(len))
    const nx = -(ey - py) / (len || 1), ny = (ex - px) / (len || 1)
    const bend = (rand() - 0.5) * len * 0.25
    const ph = rand() * 6.283
    const rt = Math.max(1.05, opts.corridor)
    const stamps: Stamp[] = []
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const off = bend * 4 * t * (1 - t) + Math.sin(t * 7 + ph) * 0.7 * Math.sin(t * Math.PI)
      stamps.push({ x: px + (ex - px) * t + nx * off, y: py + (ey - py) * t + ny * off, rx: rt, ry: rt })
    }
    stamps.push({ x: cx, y: cy, rx, ry })

    let ok = true
    for (let k = 0; k < stamps.length && ok; k++) {
      const s = stamps[k]
      const near = k < stamps.length - 1 && Math.hypot(s.x - px, s.y - py) <= 5
      ok = stampOk(s, near)
    }
    if (ok) return { id: nextId, kind: 'room', stamps, by: 'colony' }
  }
  return null
}
