// SURFACE PLANTS of the ant nest: small pale-yellow plants covering the ground line.
// Same look as the aquarium plants (decor.ts): a thin stem of | / \ letters, pointed leaves made of
// dim '-' letters with a bright 'o' tip, a centre rib, soft glow on the tips, a slow sway that grows
// towards the top. Own small code (the aquarium plants are tied to the tank grid).
// Drawn every frame on the moving layer, from `t` only (no state), so it also works zoomed.

import { hash } from './antShared'

export const NESTPLANTS = {
  on: true,
  spacing: 3.4, // distance between plants (cells, one cell = one letter wide)
  random: 0.6, // 0 = an even row of plants, 1 = scattered everywhere: uneven gaps, clumps, bare patches, different heights
  gap: 11, // cells kept free on each side of the entrance
  height: [3.5, 7.5] as [number, number], // plant height (rows)
  leafLen: [1.4, 2.4] as [number, number], // leaf length (rows)
  leafEvery: 1.3, // rows between leaf nodes
  twoStems: 0.35, // part of the plants with a second, shorter stem
  sway: 0.9, // sideways sway at the top (cells)
  swaySpeed: 0.8,
  // light yellow, dark at the foot -> pale at the tips
  stemLow: '#9b8a3c',
  stemHigh: '#e9d98a',
  leaf: '#d9c870',
  leafTip: '#fff6c4',
  glow: 3, // px glow of the bright tips (0 = none)
  tipSize: 0.7, // size of the bright tip letters (x the plant letters)
  tipEvery: 3, // every n-th leaf tip twinkles
  letterScale: 0.85, // letter size (x the nest letter size)
  leafLetters: '-',
  tipLetters: 'o',
}
// (the studio saves these as "plants.<name>" inside "antnest" in final.json; applyFinal of the nest puts them back)

type Leaf = { s: number; side: 1 | -1; len: number; ang: number; ph: number }
type Stem = { dx: number; h: number; lean: number; leaves: Leaf[]; sd: number }
type Plant = { x: number; stems: Stem[]; hue: number }

const cache = new Map<string, Plant[]>()

/** the plants of one nest (same seed + size = the same plants) */
function plantsFor(seed: number, cols: number, cw: number, lh: number, entX: number): Plant[] {
  const P = NESTPLANTS
  const key = [seed, cols, cw, lh, entX, P.spacing, P.gap, P.height.join(), P.leafLen.join(), P.leafEvery, P.twoStems, P.random].join('|')
  const hit = cache.get(key)
  if (hit) return hit
  if (cache.size > 6) cache.clear()
  const out: Plant[] = []
  const step = Math.max(0.6, P.spacing) * cw
  const W = cols * cw
  const R = (a: number, b = 0) => hash(a + seed * 31, b + 7)
  for (let i = 0; (i + 0.5) * step < W - 2 * cw; i++) {
    const rnd = Math.max(0, Math.min(1, P.random))
    // place: a little jitter in an even row (0) .. anywhere around its slot (1)
    const x = (i + 0.5 + (R(i, 1) - 0.5) * (0.3 + 2.2 * rnd)) * step
    // bare patches: a smooth wave over the ground, plants thin out where it is low (more with more random)
    const wave = 0.5 + 0.5 * Math.sin(x / (cw * 23) + R(0, 5) * 6) * Math.sin(x / (cw * 9.7) + R(1, 5) * 6)
    if (R(i, 77) < rnd * 0.5 * (1 - wave)) continue
    if (x < cw || x > W - cw) continue
    if (Math.abs(x - entX) < P.gap * cw) continue
    const stems: Stem[] = []
    const nS = R(i, 2) < P.twoStems ? 2 : 1
    for (let k = 0; k < nS; k++) {
      const sd = i * 7 + k
      const h = lh * (P.height[0] + (P.height[1] - P.height[0]) * R(i, 3 + k)) * (k ? 0.65 : 1) * (1 + (R(i, 31 + k) - 0.5) * rnd * 0.9)
      const lean = (R(i, 9 + k) - 0.5) * (0.3 + 0.5 * rnd) + (k ? (k % 2 ? 0.4 : -0.4) : 0)
      const leaves: Leaf[] = []
      let side: 1 | -1 = R(i, 5) < 0.5 ? 1 : -1
      for (let y = lh * 1.1; y < h * 0.98; y += lh * Math.max(0.7, P.leafEvery)) {
        const s = y / h
        side = side > 0 ? -1 : 1
        leaves.push({
          s, side,
          len: lh * (P.leafLen[0] + (P.leafLen[1] - P.leafLen[0]) * R(sd, 20 + leaves.length)) * (1 - 0.4 * s),
          ang: 0.45 + 0.7 * s + (R(sd, 40 + leaves.length) - 0.5) * 0.3,
          ph: R(sd, 60 + leaves.length) * 6.28,
        })
      }
      // a leaf pair at the very top (looks like a bud)
      leaves.push({ s: 1, side: 1, len: lh * 1.5, ang: 1.05, ph: 1 })
      leaves.push({ s: 1, side: -1, len: lh * 1.5, ang: 1.05, ph: 2 })
      stems.push({ dx: k ? (k % 2 ? 1 : -1) * cw * 1.2 : 0, h, lean, leaves, sd })
    }
    out.push({ x, stems, hue: R(i, 99) })
  }
  cache.set(key, out)
  return out
}

const hexRgb = (c: string): [number, number, number] => {
  const v = parseInt(c.replace('#', ''), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
const mixc = (a: [number, number, number], b: [number, number, number], t: number, k = 1) =>
  `rgb(${Math.round((a[0] + (b[0] - a[0]) * t) * k)},${Math.round((a[1] + (b[1] - a[1]) * t) * k)},${Math.round((a[2] + (b[2] - a[2]) * t) * k)})`

export type PlantView = {
  x0: number // screen x of the panel's left edge
  w: number // panel width (screen px)
  vx: number; vy: number; z: number // view: world -> screen = (world - v) * z
  groundY: number // world y of the ground line
  seed: number; cols: number; cw: number; lh: number; entX: number
  font: string; fontSize: number
}

/** draw all visible plants; call once per frame, before the ants */
export function drawNestPlants(ctx: CanvasRenderingContext2D, v: PlantView, t: number) {
  const P = NESTPLANTS
  if (!P.on) return
  const plants = plantsFor(v.seed, v.cols, v.cw, v.lh, v.entX)
  const z = v.z
  const fs = Math.max(3, Math.round(v.fontSize * P.letterScale * Math.max(1, z)))
  ctx.save()
  ctx.font = `${fs}px ${v.font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const lo = hexRgb(P.stemLow), hi = hexRgb(P.stemHigh), lf = hexRgb(P.leaf)
  const gy = (v.groundY - v.vy) * z
  const xMin = v.vx - 6 * v.cw, xMax = v.vx + v.w / z + 6 * v.cw
  const tipCol = P.leafTip
  const T = t * P.swaySpeed
  const amp = P.sway * v.cw
  const lset = P.leafLetters || '-', tset = P.tipLetters || 'o'
  const tips: [number, number, number][] = []
  for (const pl of plants) {
    if (pl.x < xMin || pl.x > xMax) continue
    const cur = 0.6 * Math.sin(T * 0.7 + pl.x * 0.011) + 0.4 * Math.sin(T * 0.43 + pl.x * 0.03)
    for (const st of pl.stems) {
      const sway = (s: number, ph = 0) => amp * s ** 1.6 * (0.8 * cur + 0.35 * Math.sin(T * 1.7 - s * 2.4 + ph + pl.hue * 6))
      const sx = (s: number) => pl.x + st.dx + st.lean * s * st.h * 0.5 + sway(s, st.sd)
      const steps = Math.max(2, Math.ceil(st.h / v.lh))
      let px = sx(0)
      for (let k = 0; k <= steps; k++) {
        const s = k / steps
        const x = sx(s), wy = v.groundY - s * st.h
        const dx = x - px
        px = x
        const ch = Math.abs(dx) < v.cw * 0.3 ? '|' : dx > 0 ? '/' : '\\'
        ctx.fillStyle = mixc(lo, hi, s, 0.9 + 0.1 * pl.hue)
        ctx.shadowBlur = 0
        ctx.fillText(ch, v.x0 + (x - v.vx) * z, (wy - v.vy) * z)
      }
      for (const L of st.leaves) {
        const bx = sx(L.s), by = v.groundY - L.s * st.h
        const flut = 0.1 * Math.sin(T * 1.9 + L.ph) + 0.12 * cur
        const ang = Math.max(0.1, L.ang - L.side * 0.1 * cur + flut)
        const ux = L.side * Math.cos(ang), uy = -Math.sin(ang)
        const n = Math.max(3, Math.round(L.len / (v.cw * 1.0)))
        // the rib letter follows the leaf's slope (like the aquarium leaves): - / \
        const rib = Math.abs(uy) < 0.35 ? '-' : ux * uy < 0 ? '/' : '\\'
        const px = -uy, py = ux // across the leaf
        const wid = L.len * 0.24
        for (let j = 1; j <= n; j++) {
          const f = j / n
          const wx = bx + ux * L.len * f, wy = by + uy * L.len * f
          const X = v.x0 + (wx - v.vx) * z, Y = (wy - v.vy) * z
          if (j === n) { tips.push([X, Y, L.ph]); continue }
          ctx.fillStyle = mixc(lf, hi, f * 0.6, 0.7 + 0.3 * f)
          ctx.fillText(j === 1 ? lset[0] : rib, X, Y)
          // the leaf is a pointed oval: an edge letter on its upper side in the middle
          const half = wid * Math.sin(Math.PI * f) ** 0.7
          if (j > 1 && j < n - 0 && half > v.cw * 0.45 && (j & 1)) {
            ctx.fillStyle = mixc(lf, hi, 0.5, 0.95)
            ctx.fillText('o', X + px * half * z, Y + py * half * z)
          }
        }
      }
    }
  }
  // bright tips last (glow), a few twinkle
  ctx.font = `${Math.max(3, Math.round(fs * P.tipSize))}px ${v.font}`
  ctx.fillStyle = tipCol
  ctx.shadowColor = tipCol
  ctx.shadowBlur = P.glow
  let i = 0
  for (const [X, Y, ph] of tips) {
    const tw = i++ % Math.max(1, Math.round(P.tipEvery)) === 0 ? 0.55 + 0.45 * Math.sin(t * 3 + ph * 5) : 1
    ctx.globalAlpha = tw
    ctx.fillText(tset[Math.floor(hash(i, 5) * tset.length)], X, Y)
  }
  ctx.restore()
}
