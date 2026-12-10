// Tile world of the ant nest: a grid of letter cells that can be dug out one by one.
// Pure data + maths. No drawing, no imports (so it also runs in plain node).
//
// Words used here:
//  - cell: one letter spot of the grid. Index i = y * cols + x.
//  - open: empty space (air or water). Soil = not open, not stone, and below the sky rows.
//  - chamfer: a fast two-pass way to measure distances over a grid (forward pass, then backward pass).

export type TileInit = { open: Uint8Array; stone: Uint8Array; water?: Uint8Array; skyRows: number }

export class NestTiles {
  cols: number
  rows: number
  cw: number // cell width in world px
  lh: number // cell height in world px
  skyRows: number // rows above this number are sky (never dug)
  open: Uint8Array
  stone: Uint8Array
  water: Uint8Array
  private dirty: number[] = []
  private dirtyMark: Uint8Array

  // copies the arrays, so the caller's data is never changed by us
  constructor(cols: number, rows: number, cw: number, lh: number, init: TileInit) {
    this.cols = cols
    this.rows = rows
    this.cw = cw
    this.lh = lh
    this.skyRows = init.skyRows
    this.open = Uint8Array.from(init.open)
    this.stone = Uint8Array.from(init.stone)
    this.water = init.water ? Uint8Array.from(init.water) : new Uint8Array(cols * rows)
    this.dirtyMark = new Uint8Array(cols * rows)
  }

  /** cell index of (x, y), -1 if outside */
  idx(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return -1
    return y * this.cols + x
  }

  /** world px -> cell index, -1 if outside */
  cellAt(px: number, py: number): number {
    return this.idx(Math.floor(px / this.cw), Math.floor(py / this.lh))
  }

  /** cell index -> world px of the cell centre */
  centre(i: number): [number, number] {
    const x = i % this.cols, y = (i - x) / this.cols
    return [(x + 0.5) * this.cw, (y + 0.5) * this.lh]
  }

  /** soil = not open, not stone, not in the sky rows */
  isSoil(i: number): boolean {
    if (i < 0 || i >= this.open.length) return false
    if (this.open[i] || this.stone[i]) return false
    return Math.floor(i / this.cols) >= this.skyRows
  }

  private mark(i: number) {
    if (!this.dirtyMark[i]) {
      this.dirtyMark[i] = 1
      this.dirty.push(i)
    }
  }

  /** remove the soil of a cell (it becomes dry open space). false if it was not soil */
  dig(i: number): boolean {
    if (!this.isSoil(i)) return false
    this.open[i] = 1
    this.water[i] = 0
    this.mark(i)
    return true
  }

  /** put water into / take it out of an open cell */
  setWater(i: number, on: boolean): void {
    if (i < 0 || i >= this.open.length || !this.open[i]) return
    const v = on ? 1 : 0
    if (this.water[i] === v) return
    this.water[i] = v
    this.mark(i)
  }

  /** cells changed since the last call (each once), then forget them */
  takeDirty(): number[] {
    const out = this.dirty
    for (const i of out) this.dirtyMark[i] = 0
    this.dirty = []
    return out
  }

  soilCount(): number {
    let n = 0
    for (let i = 0; i < this.open.length; i++) if (this.isSoil(i)) n++
    return n
  }
  openCount(): number {
    let n = 0
    for (let i = 0; i < this.open.length; i++) if (this.open[i]) n++
    return n
  }
  waterCount(): number {
    let n = 0
    for (let i = 0; i < this.water.length; i++) if (this.water[i]) n++
    return n
  }

  /** the 4-neighbours (left, right, up, down) that are inside the grid */
  neighbours4(i: number): number[] {
    const x = i % this.cols, y = (i - x) / this.cols
    const out: number[] = []
    if (x > 0) out.push(i - 1)
    if (x < this.cols - 1) out.push(i + 1)
    if (y > 0) out.push(i - this.cols)
    if (y < this.rows - 1) out.push(i + this.cols)
    return out
  }
}

type OpenGrid = { open: Uint8Array; cols: number; rows: number; cw: number; lh: number }

/** one chamfer: cells with `src` true keep their start value, the others start at 1e6 / 0 (set by the caller in `d`).
 *  Only cells where `live[i]` is 1 are updated (the others keep their value). */
function chamfer(d: Float32Array, live: Uint8Array | null, cols: number, rows: number, sx: number, sy: number) {
  const dg = Math.hypot(sx, sy)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x
    if (live && !live[i]) continue
    let v = d[i]
    if (x > 0) v = Math.min(v, d[i - 1] + sx)
    if (y > 0) {
      v = Math.min(v, d[i - cols] + sy)
      if (x > 0) v = Math.min(v, d[i - cols - 1] + dg)
      if (x < cols - 1) v = Math.min(v, d[i - cols + 1] + dg)
    }
    d[i] = v
  }
  for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) {
    const i = y * cols + x
    if (live && !live[i]) continue
    let v = d[i]
    if (x < cols - 1) v = Math.min(v, d[i + 1] + sx)
    if (y < rows - 1) {
      v = Math.min(v, d[i + cols] + sy)
      if (x < cols - 1) v = Math.min(v, d[i + cols + 1] + dg)
      if (x > 0) v = Math.min(v, d[i + cols - 1] + dg)
    }
    d[i] = v
  }
}

/** dist = px from each cell to the nearest OPEN cell (0 inside open).
 *  dIn = px from each open cell to the nearest non-open cell (0 on non-open; 1e6 if nothing is non-open). */
export function tileDistances(t: OpenGrid): { dist: Float32Array; dIn: Float32Array } {
  const { open, cols, rows, cw, lh } = t
  const n = cols * rows
  const dist = new Float32Array(n)
  for (let i = 0; i < n; i++) dist[i] = open[i] ? 0 : 1e6
  chamfer(dist, null, cols, rows, cw, lh)
  const dIn = new Float32Array(n)
  for (let i = 0; i < n; i++) dIn[i] = open[i] ? 1e6 : 0
  chamfer(dIn, open, cols, rows, cw, lh)
  return { dist, dIn }
}

/** The ants' distance field: a coarse grid with spacing `gr` px; d = px from that point to the nearest soil
 *  (0 in soil, 1e6 if nothing is soil). The open mask is smoothed first (bilinear sampling of the cell mask,
 *  threshold 0.43) so the wall lines are not stair-stepped. Same shape as openField() in antnest.ts. */
export function fieldFromTiles(t: OpenGrid, gr: number): { gr: number; cols: number; rows: number; d: Float32Array } {
  const W = t.cols * t.cw, H = t.rows * t.lh
  const cols = Math.ceil(W / gr) + 1, rows = Math.ceil(H / gr) + 1
  const d = new Float32Array(cols * rows)
  const { open } = t
  for (let y = 0; y < rows; y++) {
    // position in cell units, cell centres sit at whole numbers; clamp so the edge cells repeat outwards
    const v = Math.max(0, Math.min(t.rows - 1, (y * gr) / t.lh - 0.5))
    const y0 = Math.min(t.rows - 2 < 0 ? 0 : t.rows - 2, Math.floor(v)), y1 = Math.min(t.rows - 1, y0 + 1)
    const ty = v - y0
    for (let x = 0; x < cols; x++) {
      const u = Math.max(0, Math.min(t.cols - 1, (x * gr) / t.cw - 0.5))
      const x0 = Math.min(t.cols - 2 < 0 ? 0 : t.cols - 2, Math.floor(u)), x1 = Math.min(t.cols - 1, x0 + 1)
      const tx = u - x0
      const a = open[y0 * t.cols + x0] * (1 - tx) + open[y0 * t.cols + x1] * tx
      const b = open[y1 * t.cols + x0] * (1 - tx) + open[y1 * t.cols + x1] * tx
      d[y * cols + x] = a * (1 - ty) + b * ty > 0.43 ? 1e6 : 0
    }
  }
  chamfer(d, null, cols, rows, gr, gr)
  return { gr, cols, rows, d }
}
