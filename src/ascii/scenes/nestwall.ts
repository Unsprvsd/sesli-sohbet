// NEST WALL - the fine invisible line around everything that is dug. The ants walk ON this line and nowhere else.
// Pure maths: no drawing, no imports.
//
// The edge between open cells and soil is traced once around (marching squares) into closed LOOPS, then smoothed and
// kept on the open side of every soil cell. One loop runs along the ground, down the shaft and around the nest; every
// block of soil that corridors go around (an "island") has a loop of its own.
// A loop always runs so that the open space is on the same side: "up" = (ty, -tx). So an ant can never end up on the
// wrong side of the floor.
//
// Loops never touch, so the only way from one to another is to let go of a ceiling and DROP onto the floor below
// (never across a corridor from wall to wall). A drop is also the short cut when the way around is very long. Every island can be reached and left like that: you drop onto its top
// and drop off its underside.

export type WallGrid = {
  cols: number; rows: number; cw: number; lh: number
  open: Uint8Array // 1 = open (the sky above the ground counts as open)
  water: Uint8Array // open cells filled with water: the line goes on there, but the ants must not
  minY: number // the ants stay below this (px)
}
export type Loop = {
  n: number; step: number; len: number
  x: Float32Array; y: Float32Array // points, `step` px apart
  tx: Float32Array; ty: Float32Array // direction at each point
  shut: Int32Array // how many closed points (water, sky) there are before point i (n + 1 values)
}
/** a place on the wall: which loop, how far along it */
export type Spot = { loop: Loop; s: number }
/** one part of a way: walk along the loop by `by` px (- = backwards), then drop to `drop` (if there is one) */
export type Leg = { from: Spot; by: number; drop: Spot | null }
type Link = { a: Spot; b: Spot; cost: number }

const STEP = 1 // px between points
const DROP = 350 // a drop counts like this many px of walking (+ 6 per px of height): ants drop only to save a long way
const mod = (v: number, n: number) => ((v % n) + n) % n

export class NestWall {
  loops: Loop[] = []
  private links: Link[] | null = null
  constructor(private g: WallGrid) { this.trace() }

  private solid(x: number, y: number) {
    const g = this.g, c = Math.floor(x / g.cw), r = Math.floor(y / g.lh)
    return c < 0 || r < 0 || c >= g.cols || r >= g.rows || !g.open[r * g.cols + c]
  }

  private trace() {
    const { cols, rows, cw, lh, open } = this.g
    // a softened picture of the open cells, with a border of soil around it
    const C = cols + 2, R = rows + 2
    const v = new Float32Array(C * R), tmp = new Float32Array(C * R)
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) v[(y + 1) * C + x + 1] = open[y * cols + x]
    for (let i = 1; i < C * R - 1; i++) tmp[i] = (v[i - 1] + 2 * v[i] + v[i + 1]) / 4
    for (let i = C; i < C * R - C; i++) v[i] = (tmp[i - C] + 2 * tmp[i] + tmp[i + C]) / 4
    for (let x = 0; x < C; x++) v[x] = v[(R - 1) * C + x] = 0
    for (let y = 0; y < R; y++) v[y * C] = v[y * C + C - 1] = 0
    // marching squares. An edge id = 2 * node (to the right) or 2 * node + 1 (down); next[edge] = the edge the line goes to
    const ISO = 0.5
    const next = new Int32Array(C * R * 2).fill(-1)
    for (let y = 0; y < R - 1; y++) for (let x = 0; x < C - 1; x++) {
      const i = y * C + x
      const k = (v[i] > ISO ? 1 : 0) + (v[i + 1] > ISO ? 2 : 0) + (v[i + C + 1] > ISO ? 4 : 0) + (v[i + C] > ISO ? 8 : 0)
      if (k === 0 || k === 15) continue
      const T = i * 2, L = i * 2 + 1, Ri = (i + 1) * 2 + 1, B = (i + C) * 2
      switch (k) { // the open corner(s) always on the left hand
        case 1: next[L] = T; break
        case 2: next[T] = Ri; break
        case 4: next[Ri] = B; break
        case 8: next[B] = L; break
        case 3: next[L] = Ri; break
        case 6: next[T] = B; break
        case 12: next[Ri] = L; break
        case 9: next[B] = T; break
        case 14: next[T] = L; break
        case 13: next[Ri] = T; break
        case 11: next[B] = Ri; break
        case 7: next[L] = B; break
        case 5: next[L] = T; next[Ri] = B; break
        case 10: next[T] = Ri; next[B] = L; break
      }
    }
    const at = (e: number): [number, number] => {
      const i = e >> 1, x = i % C, y = (i / C) | 0, j = e & 1 ? i + C : i + 1
      const f = (ISO - v[i]) / (v[j] - v[i])
      return [(x - 0.5 + (e & 1 ? 0 : f)) * cw, (y - 0.5 + (e & 1 ? f : 0)) * lh]
    }
    for (let e0 = 0; e0 < next.length; e0++) {
      if (next[e0] < 0) continue
      const px: number[] = [], py: number[] = []
      for (let e = e0; next[e] >= 0;) { const [x, y] = at(e); px.push(x); py.push(y); const n = next[e]; next[e] = -1; e = n }
      const l = this.finish(px, py)
      if (l) this.loops.push(l)
    }
  }

  /** raw outline -> even points, smooth, never inside a soil cell */
  private finish(px: number[], py: number[]): Loop | null {
    const even = (X: ArrayLike<number>, Y: ArrayLike<number>): [Float32Array, Float32Array, number] => {
      const m = X.length
      let len = 0
      for (let i = 0; i < m; i++) { const j = (i + 1) % m; len += Math.hypot(X[j] - X[i], Y[j] - Y[i]) }
      const n = Math.max(8, Math.round(len / STEP)), st = len / n
      const ox = new Float32Array(n), oy = new Float32Array(n)
      let i = 0, done = 0, d = Math.hypot(X[1 % m] - X[0], Y[1 % m] - Y[0])
      for (let k = 0; k < n; k++) {
        while (done + d < k * st && i < m - 1) { done += d; i++; const j = (i + 1) % m; d = Math.hypot(X[j] - X[i], Y[j] - Y[i]) }
        const j = (i + 1) % m, f = d > 1e-9 ? Math.min(1, (k * st - done) / d) : 0
        ox[k] = X[i] + (X[j] - X[i]) * f
        oy[k] = Y[i] + (Y[j] - Y[i]) * f
      }
      return [ox, oy, len]
    }
    let [x, y, len] = even(px, py)
    if (len < 14 * STEP) return null // a speck
    let n = x.length
    const push = () => {
      for (let i = 0; i < n; i++) {
        if (!this.solid(x[i], y[i])) continue
        const a = (i + n - 3) % n, b = (i + 3) % n
        let tx = x[b] - x[a], ty = y[b] - y[a]
        const l = Math.hypot(tx, ty) || 1
        tx /= l; ty /= l
        for (let k = 0; k < 8 && this.solid(x[i], y[i]); k++) { x[i] += ty * 0.4; y[i] -= tx * 0.4 }
      }
    }
    for (let round = 0; round < 8; round++) {
      const ax = new Float32Array(n), ay = new Float32Array(n), r = 3
      for (let i = 0; i < n; i++) {
        let sx = 0, sy = 0
        for (let k = -r; k <= r; k++) { const j = mod(i + k, n); sx += x[j]; sy += y[j] }
        ax[i] = sx / (2 * r + 1); ay[i] = sy / (2 * r + 1)
      }
      x = ax; y = ay
      push()
    }
    ;[x, y, len] = even(x, y)
    n = x.length
    push()
    const tx = new Float32Array(n), ty = new Float32Array(n), shut = new Int32Array(n + 1)
    const g = this.g
    for (let i = 0; i < n; i++) {
      const a = mod(i - 2, n), b = (i + 2) % n
      const dx = x[b] - x[a], dy = y[b] - y[a], l = Math.hypot(dx, dy) || 1
      tx[i] = dx / l; ty[i] = dy / l
      // closed for the ants: water (the cell itself or the one a little into the open), above minY, the border of the grid
      const ux = x[i] + ty[i] * g.lh * 0.5, uy = y[i] - tx[i] * g.lh * 0.5
      const wet = (qx: number, qy: number) => { const c = Math.floor(qx / g.cw), r = Math.floor(qy / g.lh); return c >= 0 && r >= 0 && c < g.cols && r < g.rows && g.water[r * g.cols + c] === 1 }
      const no = y[i] < g.minY || x[i] < g.cw * 2 || x[i] > (g.cols - 2) * g.cw || wet(x[i], y[i]) || wet(ux, uy)
      shut[i + 1] = shut[i] + (no ? 1 : 0)
    }
    return { n, step: len / n, len, x, y, tx, ty, shut }
  }

  /** closed points between s and s + by */
  static shutBetween(l: Loop, s: number, by: number): number {
    const a = by >= 0 ? s : s + by, d = Math.min(l.len, Math.abs(by))
    const i0 = Math.floor(mod(a, l.len) / l.step) % l.n, i1 = i0 + Math.ceil(d / l.step)
    return i1 <= l.n ? l.shut[i1] - l.shut[i0] : l.shut[l.n] - l.shut[i0] + l.shut[Math.min(l.n, i1 - l.n)]
  }
  static isShut(l: Loop, s: number) { const i = Math.floor(mod(s, l.len) / l.step) % l.n; return l.shut[i + 1] > l.shut[i] }

  static at(l: Loop, s: number) {
    const f = mod(s, l.len) / l.step, i = Math.floor(f) % l.n, j = (i + 1) % l.n, k = f - Math.floor(f)
    let tx = l.tx[i] + (l.tx[j] - l.tx[i]) * k, ty = l.ty[i] + (l.ty[j] - l.ty[i]) * k
    const d = Math.hypot(tx, ty) || 1
    tx /= d; ty /= d
    return { x: l.x[i] + (l.x[j] - l.x[i]) * k, y: l.y[i] + (l.y[j] - l.y[i]) * k, tx, ty, ux: ty, uy: -tx }
  }

  /** the nearest open place on the wall; `up` = the side the ant stands on now: places facing the other way only if nothing else is near */
  near(x: number, y: number, up?: [number, number]): Spot | null {
    let best: Spot | null = null, bd = Infinity
    for (const l of this.loops) for (let i = 0; i < l.n; i += 2) {
      const dx = l.x[i] - x, dy = l.y[i] - y
      let d = dx * dx + dy * dy
      if (d >= bd || l.shut[i + 1] > l.shut[i]) continue
      if (up && l.ty[i] * up[0] - l.tx[i] * up[1] < 0.2) d = (Math.sqrt(d) + 30) ** 2
      if (d < bd) { bd = d; best = { loop: l, s: i * l.step } }
    }
    if (best) {
      const p = NestWall.at(best.loop, best.s) // exactly beside (x, y), not only on a point
      best.s += Math.max(-2, Math.min(2, (x - p.x) * p.tx + (y - p.y) * p.ty))
    }
    return best
  }

  /** the shorter way along one loop that does not run through a closed part; null = none */
  private along(l: Loop, s0: number, s1: number): number | null {
    const f = mod(s1 - s0, l.len), b = f - l.len
    const ok = (by: number) => NestWall.shutBetween(l, s0, by) === 0
    const [p, q] = f <= -b ? [f, b] : [b, f]
    return ok(p) ? p : ok(q) ? q : null
  }

  /** every place where an ant can let go of a ceiling and lands on a floor: of another loop, or far along its own (made when first needed) */
  private drops(): Link[] {
    if (this.links) return this.links
    const out: Link[] = [], { lh } = this.g
    for (const l of this.loops) {
      const last = new Map<Loop, Link>()
      for (let i = 0; i < l.n; i += 3) {
        if (l.tx[i] > -0.85 || l.shut[i + 1] > l.shut[i]) continue // a ceiling runs backwards (tx = -1)
        const x = l.x[i]
        let y = l.y[i] + lh
        if (this.solid(x, y)) continue
        while (!this.solid(x, y)) y += 1
        const b = this.near(x, y - 1, [0, -1])
        if (!b) continue
        if (b.loop === l) { const d = mod(b.s - i * l.step, l.len); if (Math.min(d, l.len - d) < 160) continue }
        const p = NestWall.at(b.loop, b.s)
        if (Math.hypot(p.x - x, p.y - y) > lh * 1.5 || p.uy > -0.6) continue // a real floor right below
        const h = y - l.y[i]
        const link = { a: { loop: l, s: i * l.step }, b, cost: h * 6 + DROP }
        // neighbours that lead to the same place: keep the lowest drop
        const o = last.get(b.loop)
        if (o && link.a.s - o.a.s < (b.loop === l ? 40 : 14)) { if (link.cost < o.cost) Object.assign(o, link); continue }
        last.set(b.loop, link)
        out.push(link)
      }
    }
    return (this.links = out)
  }

  /** the way from one place to another: walk along the wall; drop only where there is no other way or it is much shorter */
  way(from: Spot, to: Spot): Leg[] | null {
    const by0 = from.loop === to.loop ? this.along(from.loop, from.s, to.s) : null
    const straight: Leg[] | null = by0 === null ? null : [{ from, by: by0, drop: null }]
    if (by0 !== null && Math.abs(by0) < 160) return straight
    const L = this.drops(), n = L.length
    const cost = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n)
    for (let i = 0; i < n; i++) if (L[i].a.loop === from.loop) { const d = this.along(from.loop, from.s, L[i].a.s); if (d !== null) cost[i] = Math.abs(d) + L[i].cost }
    let end = -1, total = by0 === null ? Infinity : Math.abs(by0)
    for (;;) {
      let i = -1
      for (let k = 0; k < n; k++) if (!done[k] && cost[k] < total && (i < 0 || cost[k] < cost[i])) i = k
      if (i < 0 || cost[i] === Infinity) break
      done[i] = 1
      const b = L[i].b
      if (b.loop === to.loop) { const d = this.along(b.loop, b.s, to.s); if (d !== null && cost[i] + Math.abs(d) < total) { total = cost[i] + Math.abs(d); end = i } }
      for (let k = 0; k < n; k++) {
        if (done[k] || L[k].a.loop !== b.loop) continue
        const d = this.along(b.loop, b.s, L[k].a.s)
        if (d !== null && cost[i] + Math.abs(d) + L[k].cost < cost[k]) { cost[k] = cost[i] + Math.abs(d) + L[k].cost; prev[k] = i }
      }
    }
    if (end < 0) return straight
    const order: number[] = []
    for (let i = end; i >= 0; i = prev[i]) order.unshift(i)
    const legs: Leg[] = []
    let at = from
    for (const i of order) { legs.push({ from: at, by: this.along(at.loop, at.s, L[i].a.s)!, drop: L[i].b }); at = L[i].b }
    legs.push({ from: at, by: this.along(at.loop, at.s, to.s)!, drop: null })
    return legs
  }
}

/** what an ant stands on: s = its own distance counter (ant.x) */
export interface Surf {
  at(s: number): { x: number; y: number; tx: number; ty: number; ux: number; uy: number }
  /** how far the ant can go from s towards s + by before a closed part (water, sky) */
  free(s: number, by: number): number
}
/** a place on a loop, made to fit the ant's own counter: the ant at x = `x0` stands on `spot` */
export class WallLine implements Surf {
  readonly loop: Loop
  private off: number
  constructor(spot: Spot, x0: number) { this.loop = spot.loop; this.off = spot.s - x0 }
  spot(s: number): Spot { return { loop: this.loop, s: mod(s + this.off, this.loop.len) } }
  at(s: number) { return NestWall.at(this.loop, s + this.off) }
  free(s: number, by: number) {
    const st = this.loop.step * Math.sign(by || 1)
    if (NestWall.shutBetween(this.loop, s + this.off, by) === 0 || NestWall.isShut(this.loop, s + this.off)) return by
    let d = 0
    while (Math.abs(d + st) < Math.abs(by) && !NestWall.isShut(this.loop, s + this.off + d + st)) d += st
    return d
  }
}
/** an ant in the air: a stiff straight line that falls and turns over, from a ceiling to the floor below */
export class FallLine implements Surf {
  private t = 0
  private a; private b; private turn: number
  readonly time: number
  constructor(from: Surf, private s0: number, readonly to: Spot, gravity: number) {
    this.a = from.at(s0)
    this.b = NestWall.at(to.loop, to.s)
    const d = Math.atan2(this.b.ty, this.b.tx) - Math.atan2(this.a.ty, this.a.tx)
    this.turn = Math.atan2(Math.sin(d), Math.cos(d))
    this.time = Math.max(0.15, Math.sqrt((2 * Math.max(1, this.b.y - this.a.y)) / gravity))
  }
  /** true = landed */
  step(dt: number) { this.t = Math.min(this.time, this.t + dt); return this.t >= this.time }
  at(s: number) {
    const k = this.t / this.time, w = Math.atan2(this.a.ty, this.a.tx) + this.turn * k * k * (3 - 2 * k)
    const tx = Math.cos(w), ty = Math.sin(w), d = s - this.s0
    return { x: this.a.x + (this.b.x - this.a.x) * k + tx * d, y: this.a.y + (this.b.y - this.a.y) * k * k + ty * d, tx, ty, ux: ty, uy: -tx }
  }
  free(_s: number, by: number) { return by }
}
