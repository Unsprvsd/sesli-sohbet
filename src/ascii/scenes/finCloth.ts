// CLOTH FINS (betta): the big fins move like separate pieces of cloth in the water.
//
// The fish picture comes from a sheet (angle x swim frame, small: 160 x 128). Before it is
// drawn big, its fin part is bent here, live, every frame (never the same loop twice):
//  - the fins are split into pieces around the body (dorsal, tail top .. bottom, belly fins);
//    joined at the body, apart towards the tips, every piece with its own speed and timing
//  - a wave runs from the body to the tips, with light and dark folds
//  - the water holds the cloth back: it trails behind when the fish swims or turns, and
//    opens slowly again when it glides
// The body itself never bends. Off for all fish with `cloth` 0.

export type ClothSettings = {
  cloth: number // how far the fins swing (0 = off, 1 = normal)
  clothPieces: number // how many pieces
  clothSpeed: number // wave speed
  clothSplit: number // how much the pieces come apart at the tips
  clothFold: number // light / dark folds
  clothDrag: number // how much the fins trail behind the fish
}

/** the solid body in the side picture (fish length = 1, x -0.5 tail .. +0.5 nose, y up) */
const BODY = { x0: -0.08, x1: 0.42, y: 0.095, r: 0.1 }
const TIP = 0.34 // how far out the fin tips are
const GW = 81, GH = 65 // points where the bend is worked out (in between = mixed)

const hash = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453
  return v - Math.floor(v)
}
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

type Point = {
  o: number; d: number; ox: number; oy: number; tx: number; ty: number; i: number; side: number; nb: number; q: number
  apart: number; split: number; amp: number; pull: number; fold: number; bend: number; wide: number
}
type Meta = { w: number; h: number; fishWidth: number }

export class FinCloth {
  private t = Math.random() * 100
  // two springs (quick / slow cloth): how far the fins hang behind, in fish lengths
  private quick = { x: 0, y: 0, vx: 0, vy: 0 }
  private slow = { x: 0, y: 0, vx: 0, vy: 0 }
  private dx = new Float32Array(GW * GH)
  private dy = new Float32Array(GW * GH)
  private fold = new Float32Array(GW * GH)
  private cut = new Float32Array(GW * GH)
  private fieldKey = ''
  private geoKey = ''
  private geo: Point[] = []
  private pieces = new Map<number, { a: number; b: number }>()
  private src = document.createElement('canvas')
  private sctx = this.src.getContext('2d', { willReadFrequently: true })!
  private dst = document.createElement('canvas')
  private dctx = this.dst.getContext('2d')!
  private out: ImageData | null = null

  constructor(private seed: number) {}

  /** vx, vy = speed in fish lengths per second in the fish's own picture (x towards the nose,
   *  y up); turn = how fast it turns (rad / s) */
  step(dt: number, vx: number, vy: number, turn: number, S: ClothSettings) {
    const d = Math.min(dt, 0.05)
    const busy = Math.min(1, Math.hypot(vx, vy) * 1.5 + Math.abs(turn) * 0.5)
    this.t += d * S.clothSpeed * (0.75 + 0.5 * busy)
    const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v))
    const gx = lim(-vx * 0.16 - Math.abs(turn) * 0.03, 0.12) * S.clothDrag
    const gy = lim(-vy * 0.3, 0.12) * S.clothDrag
    for (const [s, k, c] of [[this.quick, 16, 4.4], [this.slow, 5, 2.4]] as const) {
      s.vx += ((gx - s.x) * k - s.vx * c) * d
      s.vy += ((gy - s.y) * k - s.vy * c) * d
      s.x += s.vx * d
      s.y += s.vy * d
    }
  }

  /** what does not change from frame to frame: where every point is around the body and which
   *  pieces it belongs to (worked out again only when the view angle or a setting changes) */
  private makeGeo(cv: number, meta: Meta, S: ClothSettings) {
    const key = `${cv}|${meta.h / meta.w}|${S.cloth}|${S.clothPieces}|${S.clothSplit}`
    if (key === this.geoKey) return
    this.geoKey = key
    const tall = meta.h / meta.w
    const R = 0.15 // turns the angle around the tail root into a length
    const from = -0.4, to = 0.95 // the fins all around the body: dorsal front .. belly front
    const n = Math.max(1, Math.round(S.clothPieces))
    const geo: Point[] = []
    for (let gy = 0; gy < GH; gy++) {
      const y = ((0.5 - gy / (GH - 1)) * tall) / meta.fishWidth
      for (let gx = 0; gx < GW; gx++) {
        const x = (gx / (GW - 1) - 0.5) / meta.fishWidth / cv
        const ax = Math.max(BODY.x0, Math.min(BODY.x1, x))
        const rx = x - ax, ry = y - BODY.y
        const len = Math.hypot(rx, ry)
        const d = len - BODY.r
        if (d <= 0 || d > 0.5 || (x > BODY.x1 && ry > -0.05)) continue // the body itself / no fins here
        const ox = rx / len, oy = ry / len // outwards
        const behind = x < BODY.x0
        // place around the body: 0 = tail top, grows over the tail to the belly fins
        const s = behind ? Math.atan2(-rx, ry) * R : ry > 0 ? BODY.x0 - x : Math.PI * R + (x - BODY.x0)
        const tx = behind ? oy : ry > 0 ? -1 : 1, ty = behind ? -ox : 0 // direction along s
        const w = Math.pow(Math.min(1.3, d / 0.3), 1.35)
        const low = smooth((s - 0.2) / 0.3) // 1 = the lower fins: they swing more, come apart more
        // pieces (uneven widths), joined near the body, apart at the tips
        const p = ((s - from) / (to - from)) * n + 0.22 * Math.sin(s * 19 + (this.seed % 11))
        const i = Math.floor(p), fr = p - i
        const split = S.clothSplit * (0.8 + 0.5 * low)
        const apart = Math.min(1, split) * smooth((d - 0.03) / 0.17)
        const side = fr > 0.5 ? 1 : -1
        const edge = side > 0 ? 1 - fr : fr // distance to the next piece (0 .. 0.5)
        const nb = 0.5 * (1 - smooth(edge / (0.5 * (1 - 0.92 * apart)))) // how much the next piece pulls along
        const q = hash(i, 3) * (1 - nb) + hash(i + side, 3) * nb
        geo.push({
          o: gy * GW + gx, d, ox, oy, tx, ty, i, side, nb, q, apart, split,
          amp: 0.036 * S.cloth * w * (0.8 + 0.6 * low),
          pull: Math.min(1.2, d / 0.25) * S.cloth * (0.85 + 0.3 * low),
          fold: Math.min(1, d / 0.12), bend: (fr - 0.5) * 2.2,
          wide: (edge * (to - from) / n) * (1 + d / R),
        })
      }
    }
    this.geo = geo
    this.pieces.clear()
    for (const g of geo) for (const i of [g.i, g.i + g.side]) {
      if (!this.pieces.has(i)) this.pieces.set(i, { a: hash(i, this.seed % 97), b: hash(i, 7 + (this.seed % 89)) })
    }
    this.dx.fill(0)
    this.dy.fill(0)
    this.fold.fill(0)
    this.cut.fill(0)
  }

  /** the bend of every point; cv = cos(view angle): seen from the front the fins are narrow */
  private makeField(cv: number, meta: Meta, S: ClothSettings) {
    const squeeze = Math.max(0.3, Math.round(Math.abs(cv) * 40) / 40)
    this.makeGeo(squeeze, meta, S)
    const key = `${this.t}|${this.geoKey}|${S.clothFold}`
    if (key === this.fieldKey) return
    this.fieldKey = key
    const T = this.t * 2.1
    const kx = squeeze * meta.fishWidth, ky = (-meta.fishWidth * meta.w) / meta.h
    /** swing of a piece at distance d: a big slow wave + a smaller quick one */
    const swing = (m: { a: number; b: number }, d: number) => {
      const sp = 0.7 + 0.6 * m.a
      return (Math.sin(T * sp - 11 * d + m.b * 6.283) + 0.45 * Math.sin(T * sp * 1.7 - 19 * d + m.a * 6.283)) * (0.75 + 0.5 * m.b)
    }
    const { quick, slow } = this
    for (const g of this.geo) {
      const m1 = this.pieces.get(g.i)!
      const me = swing(m1, g.d), nb = swing(this.pieces.get(g.i + g.side)!, g.d)
      const v = (me * (1 - g.nb) + nb * g.nb) * g.amp
      // trailing: every piece hangs on the quick or on the slow spring (or between)
      const mx = (g.tx + g.ox * 0.25) * v + (quick.x * (1 - g.q) + slow.x * g.q) * g.pull
      const my = (g.ty + g.oy * 0.25) * v + (quick.y * (1 - g.q) + slow.y * g.q) * g.pull
      this.dx[g.o] = mx * kx // -> part of the picture width
      this.dy[g.o] = my * ky // -> part of the picture height (down)
      this.fold[g.o] = S.clothFold * g.fold * Math.cos(T * (0.7 + 0.6 * m1.a) - 11 * g.d + m1.b * 6.283 + g.bend)
      // two pieces swing away from each other -> an open slit between them, wider at the tips
      // (measured at the tips for the whole slit, so it always opens from the edge, never as a hole)
      const gap = (swing(this.pieces.get(g.i + g.side)!, TIP) - swing(m1, TIP)) * g.side * g.amp
      this.cut[g.o] = gap > 0 ? smooth((gap * 0.6 * g.split - g.wide) / 0.01 + 0.5) * g.apart : 0
    }
  }

  /** The bent picture: angle rows r0 / r1 of swim frame `col` mixed by wB. Same size as one
   *  picture of the sheet. shade: 'grey' = letters picture, 'light' = parts sheet (only its
   *  blue channel is light), '' = nothing. */
  tile(img: CanvasImageSource, meta: Meta, col: number, r0: number, r1: number, wB: number, cv: number, shade: '' | 'grey' | 'light', S: ClothSettings) {
    const { w, h } = meta
    this.makeField(cv, meta, S)
    const { src, sctx, dst, dctx } = this
    if (src.width !== w || src.height !== h) {
      src.width = dst.width = w
      src.height = dst.height = h
      this.out = null
    }
    sctx.globalCompositeOperation = 'source-over'
    sctx.clearRect(0, 0, w, h)
    sctx.globalCompositeOperation = 'lighter'
    sctx.globalAlpha = 1 - wB
    sctx.drawImage(img, col * w, r0 * h, w, h, 0, 0, w, h)
    if (r1 !== r0 && wB > 0.002) {
      sctx.globalAlpha = wB
      sctx.drawImage(img, col * w, r1 * h, w, h, 0, 0, w, h)
    }
    sctx.globalAlpha = 1
    const from = sctx.getImageData(0, 0, w, h).data
    const out = (this.out ??= dctx.createImageData(w, h))
    const to = out.data
    const fx = (GW - 1) / w, fy = (GH - 1) / h
    const { dx, dy, fold, cut } = this
    for (let y = 0, o = 0; y < h; y++) {
      const gy = (y + 0.5) * fy, j = Math.floor(gy), ty = gy - j
      for (let x = 0; x < w; x++, o += 4) {
        const gx = (x + 0.5) * fx, i = Math.floor(gx), tx = gx - i
        const a = j * GW + i, b = a + 1, c = a + GW, e = c + 1
        if (dx[a] === 0 && dx[b] === 0 && dx[c] === 0 && dx[e] === 0 && dy[a] === 0 && dy[e] === 0) {
          // nothing moves here (the body, open water)
          to[o] = from[o]
          to[o + 1] = from[o + 1]
          to[o + 2] = from[o + 2]
          to[o + 3] = from[o + 3]
          continue
        }
        const w0 = (1 - tx) * (1 - ty), w1 = tx * (1 - ty), w2 = (1 - tx) * ty, w3 = tx * ty
        const px = x - (dx[a] * w0 + dx[b] * w1 + dx[c] * w2 + dx[e] * w3) * w
        const py = y - (dy[a] * w0 + dy[b] * w1 + dy[c] * w2 + dy[e] * w3) * h
        const x0 = Math.floor(px), y0 = Math.floor(py)
        if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) {
          to[o + 3] = 0
          continue
        }
        const k0 = (y0 * w + x0) * 4, k1 = k0 + 4, k2 = k0 + w * 4, k3 = k2 + 4
        const ux = px - x0, uy = py - y0
        const a0 = (1 - ux) * (1 - uy) * from[k0 + 3], a1 = ux * (1 - uy) * from[k1 + 3]
        const a2 = (1 - ux) * uy * from[k2 + 3], a3 = ux * uy * from[k3 + 3]
        const al = a0 + a1 + a2 + a3
        if (al < 1) {
          to[o + 3] = 0
          continue
        }
        const f = shade ? 1 + fold[a] * w0 + fold[b] * w1 + fold[c] * w2 + fold[e] * w3 : 1
        const lit = shade === 'grey' ? 1 + (f - 1) * 0.5 : 1
        to[o] = ((from[k0] * a0 + from[k1] * a1 + from[k2] * a2 + from[k3] * a3) / al) * lit
        to[o + 1] = ((from[k0 + 1] * a0 + from[k1 + 1] * a1 + from[k2 + 1] * a2 + from[k3 + 1] * a3) / al) * lit
        to[o + 2] = ((from[k0 + 2] * a0 + from[k1 + 2] * a1 + from[k2 + 2] * a2 + from[k3 + 2] * a3) / al) * (shade === 'light' ? f : lit)
        to[o + 3] = al * (1 - (cut[a] * w0 + cut[b] * w1 + cut[c] * w2 + cut[e] * w3))
      }
    }
    dctx.putImageData(out, 0, 0)
    return dst
  }
}
