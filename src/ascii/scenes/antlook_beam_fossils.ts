// ANT FARM v2 look: (1) a soft warm light beam from the top edge onto the ground, (2) fossils (ammonite spirals) and rock lumps
// buried in the black soil. Letters only. Everything here runs ONLY when ANTNEST.v2 is on (antnest.ts decides).
// The still parts are painted into the still picture (rebuilt with the panel); only the drifting sparkles are drawn each frame.

/** the settings this file reads (they live in ANTNEST, antnest.ts) */
export type BeamFossilSettings = {
  beamOn: boolean; beamAngle: number; beamWidth: number; beamStrength: number; beamColor: string; beamX: number; beamDrift: number
  fossils: number; fossilSize: number; fossilBright: number; lumps: number
}
type Blob = { cx: number; cy: number; a: number; b: number }
/** the part of the nest this file needs (nest coordinates) */
export type BeamFossilNest = {
  W: number; H: number; top: number
  rooms: Blob[]; stones: Blob[]; pools: Blob[]
  tunnels: { pts: { x: number; y: number; r: number }[] }[]
  crystals: { shards: { x0: number; y0: number; x1: number; y1: number }[] }[]
}
export type BeamFossilInput = {
  x0: number; cw: number; lh: number; cols: number; rows: number; sr: number // panel offset, letter cell size, grid, ground row
  vx: number; vy: number; z: number // camera (nest -> panel: (n - v) * z)
  seed: number
  cellCh: string[] // letters already placed (the beam never covers a letter, e.g. the ground line)
  blocked: (i: number) => boolean // a soil cell that must stay free (dug, stone, close to a room wall)
}
export type BeamFossilFx = {
  /** draw the still letters of the cell rectangle into the still picture (clears each fossil cell first) */
  paint: (c0: number, r0: number, c1: number, r1: number) => void
  /** per frame: the drifting sparkles of the beam */
  sparkles: (ctx: CanvasRenderingContext2D, t: number) => void
}

const fxOf = new WeakMap<object, BeamFossilFx>()
export const setBeamFossilFx = (anim: object, fx: BeamFossilFx | null) => { if (fx) fxOf.set(anim, fx); else fxOf.delete(anim) }
export const drawBeamSparkles = (ctx: CanvasRenderingContext2D, anim: object, t: number) => fxOf.get(anim)?.sparkles(ctx, t)

const hash = (a: number, b: number) => {
  let h = Math.imul(Math.floor(a) | 0, 374761393) ^ Math.imul(Math.floor(b) | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const rng = (seed: number) => {
  let a = (Math.floor(seed) * 2654435761) >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296)
  }
}
const hex = (c: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim())
  const v = m ? parseInt(m[1], 16) : 0xffd36b
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const rgb = (r: number, g: number, b: number) => `rgb(${r & 255},${g & 255},${b & 255})`

type Fossil = { kind: 'ammonite' | 'lump'; x: number; y: number; R: number; b: number; rot: number; turns: number; id: number } // nest coords
const layouts = new Map<string, Fossil[]>()

/** where the fossils and lumps lie (nest coordinates, same for the same nest seed): in solid soil, away from rooms, corridors, stones, pools, crystals */
function layoutOf(S: BeamFossilSettings, nest: BeamFossilNest, seed: number): Fossil[] {
  const key = [seed, nest.W, nest.H, nest.top, S.fossils, S.fossilSize, S.lumps, nest.rooms.length, nest.tunnels.length].join('|')
  const hit = layouts.get(key)
  if (hit) return hit
  const R = rng(seed * 6151 + 977)
  const out: Fossil[] = []
  const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
    const dx = bx - ax, dy = by - ay
    const l2 = dx * dx + dy * dy || 1
    const u = clamp01(((px - ax) * dx + (py - ay) * dy) / l2)
    return Math.hypot(px - (ax + u * dx), py - (ay + u * dy))
  }
  const free = (x: number, y: number, rad: number) => {
    const pad = rad + 10
    for (const r of nest.rooms) if (Math.hypot(x - r.cx, y - r.cy) < Math.max(r.a, r.b) * 1.15 + pad) return false
    for (const r of [...nest.stones, ...nest.pools]) if (Math.hypot(x - r.cx, y - r.cy) < Math.max(r.a, r.b) * 1.4 + pad) return false
    for (const t of nest.tunnels) for (let i = 0; i + 1 < t.pts.length; i++) {
      const a = t.pts[i], b = t.pts[i + 1]
      if (segDist(x, y, a.x, a.y, b.x, b.y) < Math.max(a.r, b.r) + pad) return false
    }
    for (const c of nest.crystals) for (const s of c.shards) if (segDist(x, y, s.x0, s.y0, s.x1, s.y1) < pad + 6) return false
    for (const o of out) if (Math.hypot(x - o.x, y - o.y) < o.R + rad + 6) return false
    return true
  }
  const place = (kind: Fossil['kind'], n: number) => {
    for (let k = 0; k < n; k++) {
      for (let tries = 0; tries < 60; tries++) {
        const big = kind === 'ammonite' ? S.fossilSize * (16 + R() * 12) : S.fossilSize * (7 + R() * 9)
        const x = nest.W * (0.04 + R() * 0.92)
        const y = nest.top + (nest.H - nest.top) * (0.1 + R() * 0.85)
        if (y + big > nest.H - 4 || x - big < 2 || x + big > nest.W - 2) continue
        if (!free(x, y, big * (kind === 'lump' ? 1.5 : 1))) continue
        out.push({ kind, x, y, R: big, b: kind === 'lump' ? 0.55 + R() * 0.3 : 1, rot: R() * Math.PI * 2, turns: 2.1 + R() * 0.8, id: out.length })
        break
      }
    }
  }
  place('ammonite', Math.max(0, Math.round(S.fossils)))
  place('lump', Math.max(0, Math.round(S.lumps)))
  if (layouts.size > 12) layouts.clear()
  layouts.set(key, out)
  return out
}

type Cell = { c: number; r: number; ch: string; col: string; clear: boolean }
const FOSSIL_Z = 2.5 // the zoom the fossils are always drawn at (about the normal view)

export function makeBeamFossils(sctx: CanvasRenderingContext2D, S: BeamFossilSettings, nest: BeamFossilNest, I: BeamFossilInput): BeamFossilFx {
  const { x0, cw, lh, cols, rows, sr, vx, vy, z } = I
  const toP = (nx: number, ny: number): [number, number] => [(nx - vx) * z, (ny - vy) * z]
  const cells: Cell[] = []

  // ---- fossils + rock lumps (still, in the soil) ----
  const mark = new Map<number, Cell>()
  const setCell = (px: number, py: number, ch: string, g: number, tint: number) => {
    const c = Math.floor(px / cw), r = Math.floor(py / lh)
    if (c < 0 || r < sr + 1 || c >= cols || r >= rows) return
    const i = r * cols + c
    if (I.blocked(i)) return
    const v = Math.max(0, Math.min(150, g))
    mark.set(i, { c, r, ch, col: rgb(v & 252, (v * (1 - tint * 0.05)) & 252, (v * (1 - tint * 0.12)) & 252), clear: true })
  }
  const bright = S.fossilBright
  for (const f of layoutOf(S, nest, I.seed)) {
    const [cx, cy] = toP(f.x, f.y)
    const Rp = f.R * FOSSIL_Z // fixed size: a fossil looks the same far away and close (only its place follows the zoom)
    if (cx + Rp < 0 || cx - Rp > cols * cw || cy + Rp < 0 || cy - Rp > rows * lh) continue
    if (f.kind === 'ammonite') {
      const TH = f.turns * Math.PI * 2
      const step = Math.max(0.01, (0.5 * Math.min(cw, lh)) / Rp)
      for (let th = 0; th <= TH; th += step * Math.max(0.15, 1 - th / TH * 0.8)) {
        const t = th / TH
        const rr = Rp * (0.07 + 0.93 * Math.pow(t, 0.85))
        const w = Rp * 0.17 * (0.35 + 0.65 * t) // whorl band width grows outward
        const ang = th + f.rot
        const ca = Math.cos(ang), sa = Math.sin(ang)
        const rib = Math.floor(th * 3.4) % 2 === 0
        const lit = clamp01(-(0.7 * ca + 0.7 * sa)) // outer edge facing the light (top left)
        for (let o = -w / 2; o <= w / 2 + 0.01; o += Math.max(0.6 * lh, w / 2)) {
          const ro = rr + o
          const px = cx + ro * ca, py = cy + ro * sa
          const side = o > w * 0.2 ? 2 : o < -w * 0.2 ? 0 : 1
          let ch: string
          if (t < 0.09) ch = '@'
          else if (side === 2) ch = ca > 0.4 ? ')' : ca < -0.4 ? '(' : 'o'
          else if (side === 1) ch = rib ? '0' : 'o'
          else ch = ca > 0 ? 'c' : 'o'
          const g = (14 + 74 * bright) * (0.72 + 0.3 * t) * (side === 2 ? 1 + lit * 0.5 : side === 0 ? 0.7 : rib ? 1.1 : 0.9)
          setCell(px, py, ch, g, 1)
        }
      }
    } else {
      // rock lump: a squashed blob, lit only on the top
      const a = Rp * 1.25, b = Rp * 0.85
      for (let y = Math.floor((cy - b) / lh); y <= Math.ceil((cy + b) / lh); y++) for (let x = Math.floor((cx - a) / cw); x <= Math.ceil((cx + a) / cw); x++) {
        const px = (x + 0.5) * cw, py = (y + 0.5) * lh
        const nx = (px - cx) / a, ny = (py - cy) / b
        const q = nx * nx + ny * ny + (hash(x + f.id * 17, y) - 0.5) * 0.35
        if (q > 1) continue
        const lum = clamp01(-ny * 0.95 - nx * 0.2 + 0.08)
        const edgeTop = ny < -0.45
        const ch = edgeTop ? '#' : ny < 0.2 ? '%' : '&'
        if (!edgeTop && hash(x, y + f.id) < 0.3) continue // the dark underside is patchy
        setCell(px, py, ch, 8 + (30 + 100 * bright) * Math.pow(lum, 1.3) * f.b, 0)
      }
    }
  }
  for (const c of mark.values()) cells.push(c)

  // ---- the light beam (still letters in the sky rows) ----
  const beamCol = hex(S.beamColor)
  const sx = S.beamX * nest.W
  const tanA = Math.tan((S.beamAngle * Math.PI) / 180)
  const halfAt = (s: number) => 0.5 * S.beamWidth * nest.W * (0.35 + 0.65 * s)
  /** beam brightness 0..1 at a nest point above the ground (denser near the source, soft sides) */
  const dens = (nx: number, ny: number) => {
    const s = clamp01(ny / Math.max(1, nest.top))
    const d = Math.abs(nx - (sx + tanA * ny)) / halfAt(s)
    if (d >= 1) return 0
    return Math.pow(1 - d, 1.5) * (1 - 0.55 * s) * S.beamStrength
  }
  if (S.beamOn) {
    for (let r = 0; r < Math.min(sr, rows); r++) for (let c = 0; c < cols; c++) {
      if (I.cellCh[r * cols + c]) continue
      const nx = ((c + 0.5) * cw) / z + vx, ny = ((r + 0.5) * lh) / z + vy
      if (ny < 0 || ny >= nest.top) continue
      const d = dens(nx, ny)
      if (d <= 0.03 || hash(c * 3 + 1, r * 5 + 2) > d * 1.15) continue
      const s = clamp01(ny / nest.top)
      const ch = d > 0.55 ? ':' : d > 0.28 ? ',' : '.'
      const k = 0.35 + 0.65 * clamp01(d * 1.4), wh = (1 - s) * 0.3
      cells.push({ c, r, ch, col: rgb((beamCol[0] + (255 - beamCol[0]) * wh) * k, (beamCol[1] + (255 - beamCol[1]) * wh) * k, (beamCol[2] + (255 - beamCol[2]) * wh) * k), clear: false })
    }
  }
  cells.sort((p, q) => (p.col < q.col ? -1 : p.col > q.col ? 1 : 0))

  const paint = (c0: number, r0: number, c1: number, r1: number) => {
    sctx.save()
    sctx.textBaseline = 'top'
    let last = ''
    for (const k of cells) {
      if (k.c < c0 || k.c > c1 || k.r < r0 || k.r > r1) continue
      if (k.clear) {
        if (I.blocked(k.r * cols + k.c)) continue
        sctx.clearRect(x0 + k.c * cw, k.r * lh, cw, lh)
      } else if (I.cellCh[k.r * cols + k.c]) continue
      if (k.col !== last) { sctx.fillStyle = k.col; last = k.col }
      if (!k.clear) { sctx.shadowColor = S.beamColor; sctx.shadowBlur = 4 } else sctx.shadowBlur = 0
      sctx.fillText(k.ch, x0 + k.c * cw, k.r * lh)
    }
    sctx.restore()
  }

  // ---- sparkles drifting down inside the beam (per frame, a few letters) ----
  const NSP = S.beamOn ? Math.round(10 + 18 * clamp01(S.beamStrength)) : 0
  const sp = Array.from({ length: NSP }, (_, k) => ({ lat: (hash(k, 11) - 0.5) * 1.7, ph: hash(k, 12), sp: 0.6 + hash(k, 13) * 0.8, ch: hash(k, 14) < 0.5 ? '*' : '+', tw: 2 + hash(k, 15) * 3 }))
  const sparkles = (ctx: CanvasRenderingContext2D, t: number) => {
    if (!NSP) return
    ctx.save()
    ctx.textBaseline = 'top'
    ctx.shadowColor = S.beamColor
    ctx.shadowBlur = 5
    for (const p of sp) {
      const s = (p.ph + t * 0.045 * S.beamDrift * p.sp) % 1
      const ny = s * nest.top
      const lat = p.lat + 0.08 * Math.sin(t * 0.6 * S.beamDrift + p.ph * 9)
      const nx = sx + tanA * ny + lat * halfAt(s)
      const fade = Math.min(1, s * 6, (1 - s) * 5) * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * p.tw + p.ph * 20))) * clamp01(S.beamStrength * 1.2)
      if (fade < 0.05) continue
      const [px, py] = toP(nx, ny)
      if (py < 0 || py > sr * lh - lh) continue
      ctx.fillStyle = `rgba(${Math.round(beamCol[0] + (255 - beamCol[0]) * 0.5)},${Math.round(beamCol[1] + (255 - beamCol[1]) * 0.5)},${Math.round(beamCol[2] + (255 - beamCol[2]) * 0.5)},${fade.toFixed(2)})`
      ctx.fillText(p.ch, x0 + px, py)
    }
    ctx.restore()
  }
  return { paint, sparkles }
}
