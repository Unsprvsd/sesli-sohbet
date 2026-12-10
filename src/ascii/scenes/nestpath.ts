// nestpath.ts - routes for ants over the nest tile grid. Pure maths: no imports, no drawing.
//
// The grid is `cols x rows` cells, each `cw x lh` world px. Cell index i = y * cols + x.
// open[i] = 1 means empty space (air or water). water[i] = 1 means water fills that open cell.
//
// Ants cling to walls, so they only walk on SURFACE cells: open, no water, and at least one of
// the 8 neighbours is not open (soil, stone, or outside the grid).
// Moves: the 8 neighbours that are surface cells, plus HOPS (a jump over open air up to `hop`
// cells long, cost 2x), so an ant can cross a corridor or a room mouth.
// Search = A* ("A star"): a shortest-way search that always expands the most promising cell first,
// guided by the straight-line distance to the goal. A "heap" is the sorted waiting list it uses.

export type PathGrid = { cols: number; rows: number; cw: number; lh: number; open: Uint8Array; water: Uint8Array }

const DEFAULT_HOP = 3
const DEFAULT_SNAP = 4

/** Is cell (x, y) a surface cell? Caller guarantees x, y are inside the grid. */
function surfXY(g: PathGrid, x: number, y: number): boolean {
  const cols = g.cols, rows = g.rows, open = g.open
  const i = y * cols + x
  if (open[i] === 0 || g.water[i] !== 0) return false
  if (x === 0 || y === 0 || x === cols - 1 || y === rows - 1) return true // next to the outside
  return (
    open[i - 1] === 0 || open[i + 1] === 0 ||
    open[i - cols] === 0 || open[i + cols] === 0 ||
    open[i - cols - 1] === 0 || open[i - cols + 1] === 0 ||
    open[i + cols - 1] === 0 || open[i + cols + 1] === 0
  )
}

export function isSurface(g: PathGrid, i: number): boolean {
  if (i < 0 || i >= g.cols * g.rows) return false
  return surfXY(g, i % g.cols, (i / g.cols) | 0)
}

/** Nearest surface cell to a world point, looking up to `snap` cells around. -1 if none. */
export function nearestSurface(g: PathGrid, p: [number, number], snap: number = DEFAULT_SNAP): number {
  let cx = Math.floor(p[0] / g.cw), cy = Math.floor(p[1] / g.lh)
  // a point outside the grid is pulled onto the nearest edge cell
  if (cx < 0) cx = 0
  else if (cx >= g.cols) cx = g.cols - 1
  if (cy < 0) cy = 0
  else if (cy >= g.rows) cy = g.rows - 1
  let best = -1, bestD = Infinity
  for (let y = Math.max(0, cy - snap); y <= Math.min(g.rows - 1, cy + snap); y++) {
    for (let x = Math.max(0, cx - snap); x <= Math.min(g.cols - 1, cx + snap); x++) {
      if (!surfXY(g, x, y)) continue
      const dx = (x + 0.5) * g.cw - p[0], dy = (y + 0.5) * g.lh - p[1]
      const d = dx * dx + dy * dy
      if (d < bestD) { bestD = d; best = y * g.cols + x }
    }
  }
  return best
}

// ---- hop shapes: which offsets can be jumped, and which cells lie between ----------------------

type Hops = {
  n: number
  ox: Int8Array; oy: Int8Array
  start: Int32Array; len: Int32Array   // slice of lineX / lineY for each hop
  lineX: Int8Array; lineY: Int8Array   // cells strictly between start and target (relative)
}
const hopCache: { [hop: number]: Hops } = {}

function hopsFor(hop: number): Hops {
  const c = hopCache[hop]
  if (c) return c
  const ox: number[] = [], oy: number[] = [], start: number[] = [], len: number[] = []
  const lx: number[] = [], ly: number[] = []
  for (let dy = -hop; dy <= hop; dy++) {
    for (let dx = -hop; dx <= hop; dx++) {
      const m = Math.max(Math.abs(dx), Math.abs(dy))
      if (m < 2) continue // 1 cell away = a normal step, not a hop
      ox.push(dx); oy.push(dy); start.push(lx.length)
      // walk the straight line in `m` steps and record the cells between
      let count = 0
      for (let s = 1; s < m; s++) {
        const px = Math.round((dx * s) / m), py = Math.round((dy * s) / m)
        lx.push(px); ly.push(py); count++
      }
      len.push(count)
    }
  }
  const h: Hops = {
    n: ox.length, ox: Int8Array.from(ox), oy: Int8Array.from(oy),
    start: Int32Array.from(start), len: Int32Array.from(len),
    lineX: Int8Array.from(lx), lineY: Int8Array.from(ly),
  }
  hopCache[hop] = h
  return h
}

// ---- shared neighbour generator ---------------------------------------------------------------

// scratch lists reused by every call (no allocation per node)
let nbIdx = new Int32Array(8)
let nbCost = new Float32Array(8)
let hopCost = new Float32Array(0)
let hopCostKey = ''

/** Fills nbIdx / nbCost with the cells reachable from cell i in one move. Returns how many. */
function neighbours(g: PathGrid, i: number, hops: Hops | null): number {
  const cols = g.cols, rows = g.rows, open = g.open, water = g.water
  const x = i % cols, y = (i / cols) | 0
  let n = 0
  const cw = g.cw, lh = g.lh
  for (let dy = -1; dy <= 1; dy++) {
    const ny = y + dy
    if (ny < 0 || ny >= rows) continue
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue
      const nx = x + dx
      if (nx < 0 || nx >= cols) continue
      if (!surfXY(g, nx, ny)) continue
      // a diagonal squeeze between two wall corners is not allowed
      if (dx !== 0 && dy !== 0 && open[y * cols + nx] === 0 && open[ny * cols + x] === 0) continue
      nbIdx[n] = ny * cols + nx
      nbCost[n] = dx === 0 ? lh : dy === 0 ? cw : Math.sqrt(cw * cw + lh * lh)
      n++
    }
  }
  if (hops) {
    for (let h = 0; h < hops.n; h++) {
      const tx = x + hops.ox[h], ty = y + hops.oy[h]
      if (tx < 0 || tx >= cols || ty < 0 || ty >= rows) continue
      if (!surfXY(g, tx, ty)) continue
      // every cell between must be open air without water
      let clear = true
      const s = hops.start[h], e = s + hops.len[h]
      for (let k = s; k < e; k++) {
        const bx: number = x + hops.lineX[k], by: number = y + hops.lineY[k]
        if (bx < 0 || bx >= cols || by < 0 || by >= rows) { clear = false; break }
        const bi = by * cols + bx
        if (open[bi] === 0 || water[bi] !== 0) { clear = false; break }
      }
      if (!clear) continue
      nbIdx[n] = ty * cols + tx
      nbCost[n] = hopCost[h]
      n++
    }
  }
  return n
}

/** Makes sure the scratch lists are big enough and the hop costs match this grid. */
function prepare(g: PathGrid, hop: number): Hops | null {
  if (hop < 2) {
    if (nbIdx.length < 8) { nbIdx = new Int32Array(8); nbCost = new Float32Array(8) }
    return null
  }
  const hops = hopsFor(hop)
  const need = 8 + hops.n
  if (nbIdx.length < need) { nbIdx = new Int32Array(need); nbCost = new Float32Array(need) }
  const key = hop + ':' + g.cw + ':' + g.lh
  if (key !== hopCostKey) {
    hopCost = new Float32Array(hops.n)
    for (let h = 0; h < hops.n; h++) hopCost[h] = 2 * Math.hypot(hops.ox[h] * g.cw, hops.oy[h] * g.lh)
    hopCostKey = key
  }
  return hops
}

// ---- A* buffers, kept between calls (keyed by grid size) --------------------------------------

type Buf = {
  size: number
  g: Float32Array      // best known cost from the start
  parent: Int32Array   // where we came from
  seen: Uint32Array    // = stamp when g[] is valid for this search (avoids clearing)
  done: Uint32Array    // = stamp when the cell is finished
  stamp: number
  hk: Float32Array     // heap keys (f = g + guess)
  hv: Int32Array       // heap values (cell index)
  hn: number
}
let buf: Buf | null = null

function getBuf(size: number): Buf {
  if (!buf || buf.size !== size) {
    buf = {
      size, g: new Float32Array(size), parent: new Int32Array(size),
      seen: new Uint32Array(size), done: new Uint32Array(size), stamp: 0,
      hk: new Float32Array(1024), hv: new Int32Array(1024), hn: 0,
    }
  }
  buf.stamp++
  if (buf.stamp > 4000000000) { buf.seen.fill(0); buf.done.fill(0); buf.stamp = 1 }
  buf.hn = 0
  return buf
}

function heapPush(b: Buf, key: number, val: number): void {
  if (b.hn === b.hk.length) {
    const nk = new Float32Array(b.hn * 2), nv = new Int32Array(b.hn * 2)
    nk.set(b.hk); nv.set(b.hv); b.hk = nk; b.hv = nv
  }
  const hk = b.hk, hv = b.hv
  let c = b.hn++
  while (c > 0) {
    const p = (c - 1) >> 1
    if (hk[p] <= key) break
    hk[c] = hk[p]; hv[c] = hv[p]; c = p
  }
  hk[c] = key; hv[c] = val
}

/** Removes the smallest key; returns its cell (key is left in popKey). */
let popKey = 0
function heapPop(b: Buf): number {
  const hk = b.hk, hv = b.hv
  const top = hv[0]
  popKey = hk[0]
  const n = --b.hn
  if (n > 0) {
    const key = hk[n], val = hv[n]
    let c = 0
    for (;;) {
      let l = 2 * c + 1
      if (l >= n) break
      if (l + 1 < n && hk[l + 1] < hk[l]) l++
      if (hk[l] >= key) break
      hk[c] = hk[l]; hv[c] = hv[l]; c = l
    }
    hk[c] = key; hv[c] = val
  }
  return top
}

// ---- public: findPath -------------------------------------------------------------------------

export function findPath(
  g: PathGrid, from: [number, number], to: [number, number],
  opts?: { hop?: number; snap?: number; maxNodes?: number },
): [number, number][] | null {
  const hop = opts && opts.hop !== undefined ? opts.hop : DEFAULT_HOP
  const snap = opts && opts.snap !== undefined ? opts.snap : DEFAULT_SNAP
  const size = g.cols * g.rows
  const maxNodes = opts && opts.maxNodes !== undefined ? opts.maxNodes : size
  const s = nearestSurface(g, from, snap)
  const t = nearestSurface(g, to, snap)
  if (s < 0 || t < 0) return null
  const centre = (i: number): [number, number] => [((i % g.cols) + 0.5) * g.cw, (((i / g.cols) | 0) + 0.5) * g.lh]
  if (s === t) return [centre(s)]

  const hops = prepare(g, hop)
  const b = getBuf(size)
  const st = b.stamp
  const tx = (t % g.cols) + 0.5, ty = ((t / g.cols) | 0) + 0.5
  const guess = (i: number): number => Math.hypot(((i % g.cols) + 0.5 - tx) * g.cw, (((i / g.cols) | 0) + 0.5 - ty) * g.lh)

  b.g[s] = 0; b.parent[s] = -1; b.seen[s] = st
  heapPush(b, guess(s), s)
  let expanded = 0
  let found = false
  while (b.hn > 0) {
    const cur = heapPop(b)
    if (b.done[cur] === st) continue // an old, worse entry
    b.done[cur] = st
    if (cur === t) { found = true; break }
    if (++expanded > maxNodes) break
    const gc = b.g[cur]
    const n = neighbours(g, cur, hops)
    for (let k = 0; k < n; k++) {
      const j = nbIdx[k]
      if (b.done[j] === st) continue
      const ng = gc + nbCost[k]
      if (b.seen[j] === st && b.g[j] <= ng) continue
      b.seen[j] = st; b.g[j] = ng; b.parent[j] = cur
      heapPush(b, ng + guess(j), j)
    }
  }
  if (!found) return null

  // walk back from the goal to the start
  const cells: number[] = []
  for (let c = t; c >= 0; c = b.parent[c]) cells.push(c)
  cells.reverse()
  return thin(g, cells).map(centre)
}

/** Drops cells that add nothing: exact duplicates and middle points of a tiny 3-cell zig-zag that
 *  a single neighbour step can replace. Normal steps stay ~1 cell apart; hop ends are kept. */
function thin(g: PathGrid, cells: number[]): number[] {
  if (cells.length < 3) return cells
  const cols = g.cols
  const out: number[] = [cells[0]]
  for (let k = 1; k < cells.length - 1; k++) {
    const a = out[out.length - 1], c = cells[k + 1]
    const dx = Math.abs((c % cols) - (a % cols)), dy = Math.abs(((c / cols) | 0) - ((a / cols) | 0))
    // a -> c is one plain neighbour step, so the middle cell is redundant
    if (dx <= 1 && dy <= 1 && dx + dy > 0 && isStep(g, a, c)) continue
    out.push(cells[k])
  }
  out.push(cells[cells.length - 1])
  return out
}

/** Is a -> c a legal plain neighbour step (so we may skip the cell in between)? */
function isStep(g: PathGrid, a: number, c: number): boolean {
  const cols = g.cols
  const ax = a % cols, ay = (a / cols) | 0, cx = c % cols, cy = (c / cols) | 0
  if (!surfXY(g, cx, cy)) return false
  if (ax !== cx && ay !== cy && g.open[ay * cols + cx] === 0 && g.open[cy * cols + ax] === 0) return false
  return true
}

// ---- public: reachable ------------------------------------------------------------------------

/** All surface cells reachable from `from` (flood fill with the same moves). */
export function reachable(g: PathGrid, from: [number, number], opts?: { hop?: number; maxCells?: number }): Set<number> {
  const hop = opts && opts.hop !== undefined ? opts.hop : DEFAULT_HOP
  const maxCells = opts && opts.maxCells !== undefined ? opts.maxCells : g.cols * g.rows
  const out = new Set<number>()
  const s = nearestSurface(g, from, DEFAULT_SNAP)
  if (s < 0) return out
  const hops = prepare(g, hop)
  const queue: number[] = [s]
  out.add(s)
  for (let q = 0; q < queue.length && out.size < maxCells; q++) {
    const n = neighbours(g, queue[q], hops)
    for (let k = 0; k < n; k++) {
      const j = nbIdx[k]
      if (out.has(j)) continue
      out.add(j)
      queue.push(j)
      if (out.size >= maxCells) break
    }
  }
  return out
}
