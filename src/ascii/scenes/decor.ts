// AQUARIUM DECOR — stones and plants in the tank, each one a separate OBJECT
// (kind + place + size), so we can add / remove them one by one later.
//   stone  — round lumpy stone: bright rim, light from the top left, light pattern on top
//   plant  — green stem plant: a few stems with leaves, some branch, all sway slowly
//   red    — the same, red (smaller leaves)
//   moss   — green carpet clump on the floor (big round letters, like the pebbles)
// Drawn by the tank view (tankview.ts) into its letter grids, BEHIND the fish.
// Settings: DECOR below (final values: src/ascii/final.json, key "decor").
// The objects: DECOR_ITEMS below (later maybe from the tank data / the shop).

import { applyFinal } from '../tune'

export const DECOR = {
  showStones: true,
  showPlants: true,
  showRed: true,
  showMoss: true,
  backDim: 0.45, // objects far back are darker (0 = no change)
  // ---- stones ----
  stoneColor: '#7b7f7a',
  stoneEdge: '#dfe4dc', // colour of the bright rim
  stoneLetters: ' .,:;-=+*%#@', // dark -> bright
  stoneBright: 0.55,
  stoneRim: 0.8, // rim brightness
  stoneLight: 1, // how strong the light from the top left is
  stoneLumps: 0.12, // how bumpy the outline is
  stoneGrain: 0.3, // rough surface
  stoneCaustic: 0.4, // moving light pattern on the top
  // ---- plants (green + red) ----
  plantColor: '#4f8c3d',
  plantTip: '#a6da62', // young leaves at the top
  redColor: '#b0574b',
  redTip: '#e38b72',
  plantBright: 0.85,
  stems: 5, // stems per plant
  plantSpread: 1, // how wide one plant is
  leafEvery: 2, // a leaf pair every N rows
  leafLength: 3, // letters per leaf (green)
  redLeaf: 2, // letters per leaf (red)
  leafRise: 0.3, // leaves bend up toward the tip
  leafLetters: '-~', // leaf body
  leafTips: 'oe', // leaf tip
  branches: 0.6, // chance of a side branch per stem
  sway: 0.6, // how much the plants move with the water
  swaySpeed: 0.5,
  // ---- moss (floor carpet) ----
  mossColor: '#5e9c3c',
  mossTip: '#a3d866',
  mossLetters: 'o8oO&%o',
  mossBright: 0.8,
  mossHeight: 0.22, // height compared to the width
  mossGaps: 0.15,
}
applyFinal(DECOR, 'decor')

export type DecorKind = 'stone' | 'plant' | 'red' | 'moss'
/** One object. u = across the tank (0 left .. 1 right), t = depth (0 front glass ..
 *  1 back wall), size = width (stone / moss) or height (plants) as part of the tank. */
export type DecorItem = { kind: DecorKind; u: number; t: number; size: number; seed: number }

// layout like the concept art: tall plants at the sides, red ones inside them,
// stones low on the left and right, moss at the front, open water in the middle for the fish
export const DECOR_ITEMS: DecorItem[] = [
  // back row
  { kind: 'plant', u: 0.36, t: 0.92, size: 0.3, seed: 21 },
  { kind: 'plant', u: 0.63, t: 0.88, size: 0.34, seed: 22 },
  { kind: 'red', u: 0.24, t: 0.78, size: 0.42, seed: 31 },
  { kind: 'red', u: 0.76, t: 0.72, size: 0.36, seed: 32 },
  // sides (tall)
  { kind: 'plant', u: 0.15, t: 0.62, size: 0.58, seed: 11 },
  { kind: 'plant', u: 0.85, t: 0.6, size: 0.62, seed: 12 },
  { kind: 'plant', u: 0.05, t: 0.35, size: 0.78, seed: 13 },
  { kind: 'plant', u: 0.94, t: 0.38, size: 0.76, seed: 14 },
  // stones
  { kind: 'stone', u: 0.22, t: 0.42, size: 0.13, seed: 41 },
  { kind: 'stone', u: 0.74, t: 0.32, size: 0.15, seed: 42 },
  { kind: 'stone', u: 0.31, t: 0.16, size: 0.08, seed: 43 },
  { kind: 'stone', u: 0.6, t: 0.1, size: 0.07, seed: 44 },
  { kind: 'stone', u: 0.86, t: 0.14, size: 0.06, seed: 45 },
  // small plant in the middle front
  { kind: 'plant', u: 0.48, t: 0.2, size: 0.22, seed: 15 },
  // moss at the front
  { kind: 'moss', u: 0.1, t: 0.05, size: 0.16, seed: 51 },
  { kind: 'moss', u: 0.4, t: 0.06, size: 0.12, seed: 52 },
  { kind: 'moss', u: 0.67, t: 0.04, size: 0.14, seed: 53 },
  { kind: 'moss', u: 0.92, t: 0.07, size: 0.1, seed: 54 },
]

// colour layers (the tank view adds its own offset)
export const D_STONE = 0, D_EDGE = 1, D_PLANT = 2, D_TIP = 3, D_RED = 4, D_RED_TIP = 5, D_MOSS = 6, D_MOSS_TIP = 7
export const decorColors = () => {
  const S = DECOR
  return [S.stoneColor, S.stoneEdge, S.plantColor, S.plantTip, S.redColor, S.redTip, S.mossColor, S.mossTip]
}

/** What the tank view gives us to draw into. */
export type DecorGrid = {
  cols: number; rows: number; cellW: number; lineH: number // main grid (small letters)
  fCols: number; fRows: number; fCellW: number; fLineH: number // pebble grid (big letters)
  L: number; R: number; TOP: number; FLOOR_Y: number; BOT: number
  proj: (X: number, Y: number, t: number) => { x: number; y: number; s: number }
  /** main cell is inside the tank (water or floor, not the surface) */
  inside: (i: number) => boolean
  /** main grid; solid = hides what is behind (also when it is dark) */
  put: (i: number, layer: number, b: number, code: number, solid?: boolean) => void
  /** pebble grid */
  putF: (i: number, layer: number, b: number, code: number) => void
  caustic: (u: number, t: number, time: number) => number
}

const hash = (a: number, b: number, k = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453
  return s - Math.floor(s)
}
function rng(seed: number) {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const letterAt = (set: string, b: number) => set.charCodeAt(Math.min(set.length - 1, Math.floor(clamp01(b) * set.length)))

const shown = (it: DecorItem) => {
  const S = DECOR
  if (it.kind === 'stone') return S.showStones
  if (it.kind === 'plant') return S.showPlants
  if (it.kind === 'red') return S.showRed
  return S.showMoss
}

/** Draw all objects, far ones first (near ones cover them). */
export function paintDecor(g: DecorGrid, items: DecorItem[], time: number) {
  const list = items.filter(shown).sort((p, q) => q.t - p.t)
  for (const it of list) {
    if (it.kind === 'stone') stone(g, it, time)
    else if (it.kind === 'moss') moss(g, it, time)
    else plant(g, it, time, it.kind === 'red')
  }
}

// ---------------------------------------------------------------- stone
function stone(g: DecorGrid, it: DecorItem, time: number) {
  const S = DECOR
  const tw = g.R - g.L
  const p = g.proj(g.L + it.u * tw, g.FLOOR_Y, it.t)
  const rnd = rng(it.seed * 7919 + 3)
  const rx = (it.size * tw * p.s) / 2
  const ry = rx * (0.55 + rnd() * 0.4)
  const skew = (rnd() - 0.5) * 0.5 // top leans a bit left / right
  const sd = rnd() * 100
  const df = 1 - S.backDim * it.t
  const rimW = 1.3 * Math.max(g.cellW / rx, g.lineH / ry)
  const ramp = S.stoneLetters || '#'
  const lx = -0.5, ly = 0.75, lz = 0.45
  const ll = Math.hypot(lx, ly, lz)
  const c0 = Math.max(0, Math.floor((p.x - rx * 1.4) / g.cellW)), c1 = Math.min(g.cols, Math.ceil((p.x + rx * 1.4) / g.cellW))
  const r0 = Math.max(0, Math.floor((p.y - ry * 1.3) / g.lineH)), r1 = Math.min(g.rows, Math.ceil((p.y + g.lineH) / g.lineH))
  for (let r = r0; r < r1; r++)
    for (let c = c0; c < c1; c++) {
      const i = r * g.cols + c
      if (!g.inside(i)) continue
      const ny = (p.y - (r + 0.5) * g.lineH) / ry
      if (ny < -0.08) continue // a bit sunk into the gravel
      const yy = Math.max(0, ny)
      const nx = ((c + 0.5) * g.cellW - p.x) / rx - skew * yy
      const ang = Math.atan2(yy, nx)
      const lump = 1 + S.stoneLumps * (Math.sin(ang * 3 + sd) * 0.6 + Math.sin(ang * 7 + sd * 2) * 0.4)
      const d = Math.pow(Math.pow(Math.abs(nx), 2.3) + Math.pow(yy, 2.3), 1 / 2.3) / lump
      if (d > 1) continue
      const nz = Math.sqrt(Math.max(0, 1 - d * d))
      const lam = Math.max(0, (nx * lx + yy * ly + nz * lz) / ll) * S.stoneLight
      if (d > 1 - rimW && ny > 0.03) {
        // bright rim (brighter where the light hits)
        const b = S.stoneRim * (0.35 + 0.65 * clamp01(lam)) * df
        g.put(i, D_EDGE, b, letterAt(ramp, 0.55 + 0.45 * b), true)
        continue
      }
      const grain = (hash(c, r, sd) - 0.5) * S.stoneGrain
      let b = S.stoneBright * (0.06 + 0.75 * lam * lam + grain) * (0.45 + 0.55 * nz)
      const up = clamp01(yy * 1.6 - 0.4) * nz
      if (up > 0) b += g.caustic(it.u + nx * it.size * 0.5, it.t, time) * S.stoneCaustic * up
      b = clamp01(b) * df
      g.put(i, D_STONE, b, letterAt(ramp, b), true)
    }
}

// ---------------------------------------------------------------- plants
function plant(g: DecorGrid, it: DecorItem, time: number, red: boolean) {
  const S = DECOR
  const tw = g.R - g.L
  const X = g.L + it.u * tw
  const p = g.proj(X, g.FLOOR_Y, it.t)
  const topY = g.proj(X, g.TOP, it.t).y + g.lineH * 3 // stop under the water surface
  const H0 = it.size * (g.FLOOR_Y - g.TOP) * p.s
  if (H0 < g.lineH * 2) return
  const spread = H0 * 0.22 * S.plantSpread
  const rnd = rng(it.seed * 104729 + 11)
  const nStems = Math.max(1, Math.round(S.stems * (red ? 1.2 : 1) * (0.7 + rnd() * 0.6)))
  const df = 1 - S.backDim * it.t
  const body = red ? D_RED : D_PLANT
  const tipL = red ? D_RED_TIP : D_TIP
  const leafLen = (red ? S.redLeaf : S.leafLength) * Math.min(1.2, p.s * 1.15)
  const leafSet = S.leafLetters || '-'
  const tipSet = S.leafTips || 'o'
  const every = Math.max(1, Math.round(S.leafEvery))
  const phase0 = time * S.swaySpeed + it.u * 5
  // sideways water push: grows with the height above the floor, same for the whole plant
  const swayX = (y: number) => {
    const hh = clamp01((p.y - y) / H0)
    return S.sway * g.lineH * 3 * Math.pow(hh, 1.5) * Math.sin(phase0 - hh * 1.5)
  }

  const stem = (x0: number, y0: number, h: number, lean: number, curve: number, sd: number) => {
    const steps = Math.max(2, Math.ceil(h / g.lineH))
    const base = swayX(y0)
    let prevX = x0
    let side = hash(sd, 1) < 0.5 ? -1 : 1
    for (let k = 0; k <= steps; k++) {
      const s = k / steps
      const y = y0 - s * h
      if (y < topY) break
      const x = x0 + (lean * s + curve * s * s) * h + swayX(y) - base
      const col = Math.floor(x / g.cellW), row = Math.floor(y / g.lineH)
      if (row < 0 || row >= g.rows) continue
      const dx = x - prevX
      prevX = x
      const sCode = Math.abs(dx) < g.cellW * 0.45 ? 124 /* | */ : dx > 0 ? 47 /* / */ : 92 /* \ */
      const atTop = s > 0.78
      const b = S.plantBright * df * (0.45 + 0.55 * s) * (0.85 + 0.15 * hash(k, sd, 2))
      if (col >= 0 && col < g.cols) {
        const i = row * g.cols + col
        if (g.inside(i)) g.put(i, atTop ? tipL : body, b, sCode)
      }
      // leaves at the nodes (alternate sides, sometimes a pair)
      if (k < 2 || k % every) continue
      side = -side
      const both = hash(k, sd, 3) < 0.35
      for (const sg of both ? [-1, 1] : [side]) {
        const n = Math.max(1, Math.round(leafLen * (0.6 + 0.5 * hash(k, sd, 4 + sg)) * (1 - 0.45 * s)))
        for (let j = 1; j <= n; j++) {
          const cc = col + sg * j
          const rr = row - Math.floor(j * S.leafRise)
          if (cc < 0 || cc >= g.cols || rr < 0) continue
          const i = rr * g.cols + cc
          if (!g.inside(i)) continue
          const code = j === n ? tipSet.charCodeAt(Math.floor(hash(j, k, sd) * tipSet.length)) : leafSet.charCodeAt((j + k) % leafSet.length)
          g.put(i, atTop || s > 0.6 ? tipL : body, b * (j === n ? 1 : 0.85), code)
        }
      }
    }
  }

  for (let k = 0; k < nStems; k++) {
    const x0 = p.x + (rnd() - 0.5) * 2 * spread
    const h = H0 * (0.45 + 0.55 * rnd())
    const lean = ((x0 - p.x) / Math.max(1, spread)) * 0.15 + (rnd() - 0.5) * 0.12
    const curve = (rnd() - 0.5) * 0.25
    const sd = it.seed * 10 + k
    const hasBranch = rnd() < S.branches
    const at = 0.25 + rnd() * 0.35, bSide = rnd() < 0.5 ? -1 : 1, bh = 0.5 + rnd() * 0.3
    stem(x0, p.y, h, lean, curve, sd)
    if (hasBranch) {
      // side branch from a point on the stem, bending back up
      const by = p.y - at * h
      const bx = x0 + (lean * at + curve * at * at) * h + swayX(by)
      stem(bx, by, h * (1 - at) * bh, lean + bSide * 0.4, -bSide * 0.3, sd + 500)
    }
  }
}

// ---------------------------------------------------------------- moss
function moss(g: DecorGrid, it: DecorItem, time: number) {
  const S = DECOR
  const tw = g.R - g.L
  const p = g.proj(g.L + it.u * tw, g.FLOOR_Y, it.t)
  const rx = (it.size * tw * p.s) / 2
  const hgt = Math.max(g.fLineH, rx * S.mossHeight)
  // near the front glass the clump also covers the top of the gravel bed
  const down = it.t < 0.12 ? (g.BOT - g.FLOOR_Y) * 0.6 : g.fLineH * 0.8
  const df = 1 - S.backDim * it.t
  const set = S.mossLetters || 'o'
  const c0 = Math.max(0, Math.floor((p.x - rx) / g.fCellW)), c1 = Math.min(g.fCols, Math.ceil((p.x + rx) / g.fCellW))
  const r0 = Math.max(0, Math.floor((p.y - hgt * 1.2) / g.fLineH)), r1 = Math.min(g.fRows, Math.ceil((p.y + down) / g.fLineH))
  for (let r = r0; r < r1; r++) {
    const y = (r + 0.5) * g.fLineH
    if (y < g.TOP || y > g.BOT) continue
    for (let c = c0; c < c1; c++) {
      const x = (c + 0.5) * g.fCellW
      if (x < g.L || x > g.R) continue
      const nx = (x - p.x) / rx
      const w = 1 - nx * nx
      if (w <= 0) continue
      const bump = w * (0.55 + 0.45 * hash(c, 0, it.seed)) // uneven top
      const up = (p.y - y) / hgt
      if (up > bump) continue
      if (up < 0 && -up * hgt > down * w) continue // rounded underside
      if (hash(c, r, it.seed + 3) < S.mossGaps) continue
      const topness = clamp01(up / Math.max(0.05, bump))
      const tw2 = 0.88 + 0.12 * Math.sin(time * 1.3 + hash(c, r, it.seed + 5) * 6)
      const b = S.mossBright * df * (0.45 + 0.55 * topness) * tw2
      g.putF(r * g.fCols + c, topness > 0.55 ? D_MOSS_TIP : D_MOSS, b, set.charCodeAt(Math.floor(hash(c, r, it.seed + 7) * set.length)))
    }
  }
}
