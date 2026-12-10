// Ant farm v2 look: floor glow line + colour zones for the lights. Only used when ANTNEST.v2 is on.
// Everything is letters (= - ~ _ : . ,), drawn ONCE into a cached picture per lamp; every frame only that
// picture is blitted again with a small alpha flicker.
import { hash } from './antShared'

/** the parts of the nest grid this file reads (same fields as Anim in antnest.ts) */
export interface LightGrid {
  cols: number; rows: number; cw: number; lh: number
  kind: Uint8Array // 0 soil, 1 open, 2 wall letter
  cellCh: string[]
}
export interface LampLike { cells: [number, number][]; ph: number }

export interface FloorOpts {
  strength: number // alpha of the bright floor row
  height: number // rows of fading light above the floor (0 = only the floor row)
  rgb: string // "r,g,b"
  fontSize: number
  font: string
  dpr: number
}

interface FloorImg { cv: HTMLCanvasElement; x: number; y: number; for: [number, number][]; key: string }
const floorCache = new WeakMap<object, FloorImg>()

const ROW0 = ['=', '-', '~', '_'] // the bright floor row
const UP = [':', '.', ','] // the fading rows above it

/** floor glow: a row of bright letters on the open cells that stand on a wall, fading upward */
export function drawFloorGlow(ctx: CanvasRenderingContext2D, g: LightGrid, lamp: LampLike, x0: number, t: number, o: FloorOpts): void {
  const cells = lamp.cells
  if (!cells.length || o.strength <= 0) return
  const key = `${o.strength}|${o.height}|${o.rgb}|${o.fontSize}|${o.font}|${o.dpr}`
  let f = floorCache.get(lamp)
  if (!f || f.for !== cells || f.key !== key) {
    const { cols, cw, lh, kind } = g
    const hh = Math.max(0, Math.round(o.height))
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9
    const floor: [number, number][] = []
    for (const [i, b] of cells) {
      if (b <= 0.05 || kind[i] !== 1 || i + cols >= kind.length || kind[i + cols] === 1 || kind[i + cols] === 0 && !g.cellCh[i + cols]) continue
      floor.push([i, b])
      const x = (i % cols) * cw, y = ((i / cols) | 0) * lh
      minX = Math.min(minX, x); maxX = Math.max(maxX, x + cw)
      minY = Math.min(minY, y - hh * lh); maxY = Math.max(maxY, y + lh)
    }
    const cv = document.createElement('canvas')
    if (!floor.length) { cv.width = cv.height = 1; f = { cv, x: 0, y: 0, for: cells, key } } else {
      cv.width = Math.max(1, Math.ceil((maxX - minX) * o.dpr))
      cv.height = Math.max(1, Math.ceil((maxY - minY) * o.dpr))
      const c2 = cv.getContext('2d')!
      c2.scale(o.dpr, o.dpr)
      c2.font = `${o.fontSize}px ${o.font}`
      c2.textBaseline = 'top'
      c2.shadowColor = `rgb(${o.rgb})`
      c2.shadowBlur = 4
      for (const [i, b0] of floor) {
        const b = b0 * b0 * (3 - 2 * b0)
        const col = i % cols, row = (i / cols) | 0
        const x = col * cw - minX
        // bright floor row: stronger = heavier letter
        const h0 = hash(col, row)
        const ch = b > 0.7 ? '=' : b > 0.4 ? (h0 < 0.5 ? '-' : '~') : ROW0[2 + (h0 < 0.5 ? 0 : 1)]
        c2.fillStyle = `rgba(${o.rgb},${Math.min(1, o.strength * (0.55 + 0.45 * b)).toFixed(2)})`
        c2.fillText(ch, x, row * lh - minY)
        // fading rows: only while the cells above are open air
        c2.shadowBlur = 2
        for (let h = 1; h <= hh; h++) {
          const j = i - h * cols
          if (j < 0 || kind[j] !== 1) break
          const fade = Math.pow(1 - h / (hh + 1), 1.4) * b
          if (hash(col + h * 31, row) > 0.5 + fade * 0.5) continue // thin out toward the top
          c2.fillStyle = `rgba(${o.rgb},${Math.min(1, o.strength * fade * 0.8).toFixed(2)})`
          c2.fillText(UP[Math.min(UP.length - 1, h - 1)], x, (row - h) * lh - minY)
        }
        c2.shadowBlur = 4
      }
      f = { cv, x: minX, y: minY, for: cells, key }
    }
    floorCache.set(lamp, f)
  }
  if (f.cv.width <= 1) return
  // soft flicker: two slow waves + a little fast one, per lamp
  const fl = 0.8 + 0.12 * Math.sin(t * 2.3 + lamp.ph * 6.283) + 0.08 * Math.sin(t * 7.1 + lamp.ph * 11)
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = Math.max(0, Math.min(1, fl))
  ctx.drawImage(f.cv, x0 + f.x, f.y, f.cv.width / o.dpr, f.cv.height / o.dpr)
  ctx.restore()
}

/** colour zones: the hue of a light by its source. Red crystal pocket = a few clusters (by hash of their phase). */
export function crystalRgb(ph: number, seed: number, redRare: number, ice: string, red: string): string {
  return redRare > 0 && hash(ph * 91.7, seed + 5) < redRare ? red : ice
}

/** green moss / plant lights: points on the wall letters just under the ground line, spread over the width
 *  (cached per grid). Returns pixel positions in the still picture. */
const mossCache = new WeakMap<object, { n: number; seed: number; pts: { x: number; y: number; ph: number }[] }>()
export function mossLights(g: LightGrid, n: number, seed: number): { x: number; y: number; ph: number }[] {
  const c = mossCache.get(g.kind)
  if (c && c.n === n && c.seed === seed) return c.pts
  const pts: { x: number; y: number; ph: number }[] = []
  const { cols, rows, cw, lh } = g
  for (let k = 0; k < n && cols > 4; k++) {
    const col = Math.floor(((k + 0.2 + hash(k, seed) * 0.6) / n) * cols)
    // the first wall letter from the top = the surface of the soil
    for (let r = 0; r < rows; r++) {
      const i = r * cols + col
      if (g.kind[i] === 2 || (g.kind[i] === 0 && g.cellCh[i])) { pts.push({ x: col * cw, y: r * lh, ph: hash(k, 17) }); break }
    }
  }
  mossCache.set(g.kind, { n, seed, pts })
  return pts
}
