// ANT FARM v2 look: (1) a soft warm light beam from the top edge onto the ground, (2) fossils (ammonite spirals) and rock lumps
// buried in the black soil. Letters only. Everything here runs ONLY when ANTNEST.v2 is on (antnest.ts decides).
// The still parts are painted into the still picture (rebuilt with the panel); only the drifting sparkles are drawn each frame.

/** the settings this file reads (they live in ANTNEST, antnest.ts) */
export type BeamFossilSettings = {
  beamOn: boolean; beamAngle: number; beamWidth: number; beamStrength: number; beamColor: string; beamX: number; beamDrift: number
  beamCount: number; beamReach: number; beamSway: number; surfaceLight: number; skyLight: number; skyColor: string
  topBeams: number; topBeamWidth: number; topBeamStrength: number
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

  const beamCol = hex(S.beamColor)
  const tanA = Math.tan((S.beamAngle * Math.PI) / 180)
  // ---- the light from above: a few soft cones from the top edge onto the ground (still letters in the sky rows) ----
  const nT = S.beamOn ? Math.max(0, Math.min(14, Math.round(S.topBeams))) : 0
  const tops = Array.from({ length: nT }, (_, j) => ({
    x: ((((j + 0.2 + hash(j, I.seed + 7) * 0.6) / nT) + S.beamX) % 1) * nest.W,
    tan: Math.tan((S.beamAngle * (0.7 + hash(j, 41) * 0.6) * Math.PI) / 180),
    w: 0.8 + hash(j, 42) * 0.5,
  }))
  const halfAtT = (s: number, w: number) => 0.5 * S.topBeamWidth * nest.W * w * (0.35 + 0.65 * s)
  /** brightness 0..1 of the strongest cone at a nest point above the ground (denser near the source, soft sides) */
  const densT = (nx: number, ny: number) => {
    const s = clamp01(ny / Math.max(1, nest.top))
    let best = 0
    for (const B of tops) {
      const d = Math.abs(nx - (B.x + B.tan * ny)) / halfAtT(s, B.w)
      if (d < 1) best = Math.max(best, Math.pow(1 - d, 1.5) * (1 - 0.55 * s) * S.topBeamStrength)
    }
    return best
  }
  if (nT > 0) {
    for (let r = 0; r < Math.min(sr, rows); r++) for (let c = 0; c < cols; c++) {
      if (I.cellCh[r * cols + c]) continue
      const nx = ((c + 0.5) * cw) / z + vx, ny = ((r + 0.5) * lh) / z + vy
      if (ny < 0 || ny >= nest.top) continue
      const d = densT(nx, ny)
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

  // ---- MOVING LIGHT (every frame), made like the aquarium surface + beams ----
  // 1. surface light over the WHOLE width, just above the ground line: 3 layers of broken dash letters (_ - ~ =),
  //    each its own brightness, sliding slowly (neighbour layers the other way), white glints on the wave tops.
  // 2. only a FEW beams: thin columns of | : . going DOWN from the surface into the soil, swaying a little,
  //    fading with depth, with a few sparkles drifting down inside.
  // Letters sit on the panel's own letter cells (same size as everything else), drawn at exact positions.
  const SURF = '_-~='
  const nB = S.beamOn ? Math.max(0, Math.min(8, Math.round(S.beamCount))) : 0
  const beamList = Array.from({ length: nB }, (_, j) => ({
    c: ((((j + 0.15 + hash(j, I.seed + 3) * 0.7) / nB) + S.beamX) % 1) * cols,
    ph: hash(j, 31) * 6.283, sp: 0.6 + hash(j, 32) * 0.8, w: 0.7 + hash(j, 33) * 0.6,
  }))
  const tint = (k: number, wh: number, a: number) =>
    `rgba(${Math.round((beamCol[0] + (255 - beamCol[0]) * wh) * k)},${Math.round((beamCol[1] + (255 - beamCol[1]) * wh) * k)},${Math.round((beamCol[2] + (255 - beamCol[2]) * wh) * k)},${clamp01(a).toFixed(2)})`
  const sparkles = (ctx: CanvasRenderingContext2D, t: number) => {
    if (!S.beamOn) return
    ctx.save()
    // everything above the soil a bit brighter: a soft warm light over the sky area (behind the plants), a little
    // stronger near the ground line and slowly breathing
    if (S.skyLight > 0 && sr > 0) {
      const gh = sr * lh
      const a = Math.min(0.85, S.skyLight * 0.3) * (0.95 + 0.05 * Math.sin(t * 0.5))
      const sc = hex(S.skyColor)
      const g = ctx.createLinearGradient(0, 0, 0, gh)
      g.addColorStop(0, `rgba(${sc[0]},${sc[1]},${sc[2]},${(a * 0.6).toFixed(3)})`)
      g.addColorStop(1, `rgba(${sc[0]},${sc[1]},${sc[2]},${a.toFixed(3)})`)
      ctx.globalCompositeOperation = 'lighter'
      ctx.fillStyle = g
      ctx.fillRect(x0, 0, cols * cw, gh)
      ctx.globalCompositeOperation = 'source-over'
    }
    ctx.textBaseline = 'top'
    ctx.shadowColor = S.beamColor
    ctx.shadowBlur = 3
    // sparkles drifting down inside each cone from above
    for (const B of tops) for (let m = 0; m < 4; m++) {
      const key = Math.floor(B.x) + m * 13
      const ph = hash(m * 7, key), sp = 0.6 + hash(m, key + 1) * 0.8
      const s = (ph + t * 0.045 * S.beamDrift * sp) % 1
      const ny = s * nest.top
      const lat = (hash(m, key + 5) - 0.5) * 1.7 + 0.08 * Math.sin(t * 0.6 * S.beamDrift + ph * 9)
      const nx = B.x + B.tan * ny + lat * halfAtT(s, B.w)
      const fade = Math.min(1, s * 6, (1 - s) * 5) * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (2 + m) + ph * 20))) * clamp01(S.topBeamStrength * 1.2)
      if (fade < 0.05) continue
      const [px, py] = toP(nx, ny)
      if (py < 0 || py > sr * lh - lh) continue
      ctx.fillStyle = tint(1, 0.5, fade)
      ctx.fillText(m % 2 ? '*' : '+', x0 + px, py)
    }
    const sl = S.surfaceLight
    if (sl > 0) {
      for (let j = 0; j < 3; j++) {
        const r = sr - 1 - j
        if (r < 0) break
        const y = r * lh
        const ph = t * S.beamDrift * (0.7 + 0.35 * j) * (j % 2 ? -1 : 1)
        const base = (1 - j * 0.28) * sl
        for (let k = Math.floor(-ph) - 1, kEnd = Math.ceil(cols - ph) + 1; k <= kEnd; k++) {
          const x = (k + ph) * cw
          if (x < -cw || x > cols * cw) continue
          if (hash(Math.floor(k / (3 + j)), j + I.seed) < 0.3) continue // gaps between the dash runs
          const h = 0.5 * Math.sin(k * 0.33 + j * 1.7) + 0.35 * Math.sin(k * 0.11 + j) + 0.15 * Math.sin(k * 0.9)
          const b = clamp01(0.5 + h * 0.6)
          const glint = h > 0.55 && hash(k * 7 + j, Math.floor(t * 4)) > 0.45
          const a = base * (0.25 + 0.75 * b) * (0.85 + 0.15 * Math.sin(t * 1.3 + k * 0.2))
          ctx.fillStyle = glint ? `rgba(255,255,255,${clamp01(a * 1.4).toFixed(2)})` : tint(0.6 + 0.4 * b, b * 0.45, a)
          ctx.fillText(glint ? '+' : SURF[Math.min(3, Math.floor(b * 4))], x0 + x, y)
        }
      }
    }
    // the beams start at the TOP of the canvas and go DOWN towards the plants (they stop at the ground line)
    const top0 = 0
    const reach = Math.max(2, Math.min(Math.round(S.beamReach), sr - 1 - top0))
    for (const B of beamList) {
      const sway = Math.sin(t * 0.35 * S.beamDrift * B.sp + B.ph) * S.beamSway
      const hw0 = Math.max(1.2, S.beamWidth * cols * B.w)
      const flick = 0.85 + 0.15 * Math.sin(t * 1.7 * B.sp + B.ph * 3)
      const cenAt = (q: number) => B.c + tanA * q * (lh / cw) + sway * (1 + (q / reach) * 2)
      for (let q = 0; q <= reach; q++) {
        const r = top0 + q
        if (r >= sr) break
        const s = q / reach
        const cen = cenAt(q), hw = hw0 * (1 - 0.35 * s)
        for (let c = Math.floor(cen - hw); c <= Math.ceil(cen + hw); c++) {
          if (c < 0 || c >= cols) continue
          const d = Math.abs(c + 0.5 - cen) / hw
          if (d >= 1) continue
          const dens = Math.pow(1 - d, 1.4) * (1 - 0.85 * s) * S.beamStrength * flick
          if (hash(c * 3 + 1, r * 5 + Math.floor(t * 2.5 + B.ph)) > dens * 1.4) continue
          ctx.fillStyle = tint(0.5 + 0.5 * clamp01(dens * 1.4), (1 - s) * 0.35, dens * 1.3)
          ctx.fillText(dens > 0.5 ? '|' : dens > 0.25 ? ':' : '.', x0 + c * cw, r * lh)
        }
      }
      // a few sparkles drifting down inside the beam
      for (let m = 0; m < 3; m++) {
        const s = (B.ph * 0.1 + m / 3 + t * 0.08 * S.beamDrift * B.sp) % 1
        const q = s * reach
        const c = cenAt(q) + (hash(m, Math.floor(B.ph * 9)) - 0.5) * hw0 * 0.8
        const fade = Math.min(1, s * 5, (1 - s) * 4) * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * (2 + m) + B.ph * 20))) * clamp01(S.beamStrength * 1.2)
        if (fade < 0.05 || top0 + q >= sr) continue
        ctx.fillStyle = tint(1, 0.55, fade)
        ctx.fillText(m % 2 ? '*' : '+', x0 + c * cw, (top0 + q) * lh)
      }
    }
    ctx.restore()
  }
  return { paint, sparkles }
}
