// Ant farm v2 look details (all only used when ANTNEST.v2 is on):
//  1. lanterns: small warm point lights on room / tunnel walls (one o / @ + a ring of : and .)
//  2. brick walls: two-letter rhythm along the wall instead of one letter
//  3. ant silhouettes: a soft dark zone behind each ant standing in lamp / lantern light
// Letters only. The caller (antnest.ts) passes its settings + a few numbers, so there is no import cycle.
import { hash } from './antShared'

export type DetailOpts = {
  lanternCount: number; lanternBright: number; lanternColor: string
  lanternBlue: string; lanternRed: string; lanternMix: number // blue + red lanterns; mix = part of the lanterns that are NOT warm (split half / half)
  bricks: boolean; brickColor: string; brickBright: number
  silStrength: number; silRadius: number
  seed: number
}

type Rgb = [number, number, number]
const hex = (h: string): Rgb => {
  const n = parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// ---- 2. brick walls -------------------------------------------------------------------
const PAIRS = ['[]', '#=', '|_']

/** wall letter + colour of one wall cell (x, y = cell column / row). lit = 0..1 light on this wall. */
export function brickWall(x: number, y: number, lit: number, o: DetailOpts): { ch: string; c: Rgb } {
  const pair = PAIRS[(((y >> 1) + (x >> 2)) % 3 + 3) % 3]
  const ch = pair[(x + y) & 1] // every second row is shifted half a brick
  const base = hex(o.brickColor)
  const k = o.brickBright * (0.45 + 0.55 * lit) * (0.9 + 0.1 * hash(x, y))
  return { ch, c: [base[0] * k, base[1] * k, base[2] * k] }
}

// ---- 1. lanterns ----------------------------------------------------------------------
export type LanternHost = {
  x0: number; cols: number; rows: number; cw: number; lh: number
  kind: Uint8Array // 1 = open cell
}
type Lantern = { x: number; y: number; ph: number; core: string; hue: 0 | 1 | 2 } // hue: 0 warm, 1 blue, 2 red
type LanternSet = { key: string; list: Lantern[] }
const sets = new WeakMap<Uint8Array, LanternSet>()
const halos = new Map<string, HTMLCanvasElement>()

/** open cells that touch a wall / soil cell = places where a lantern can hang */
function lanterns(a: LanternHost, o: DetailOpts): Lantern[] {
  const key = `${a.cols}x${a.rows}:${o.lanternCount}:${o.seed}:${o.lanternMix}`
  const have = sets.get(a.kind)
  if (have && have.key === key) return have.list
  const cand: number[] = []
  const { cols, rows, kind } = a
  for (let y = 2; y < rows - 2; y++) for (let x = 2; x < cols - 2; x++) {
    const i = y * cols + x
    if (kind[i] !== 1) continue
    if (kind[i - 1] !== 1 || kind[i + 1] !== 1 || kind[i - cols] !== 1 || kind[i + cols] !== 1) cand.push(i)
  }
  const list: Lantern[] = []
  const want = Math.min(Math.round(o.lanternCount), cand.length)
  const taken: number[] = []
  for (let n = 0; list.length < want && n < want * 12; n++) {
    const i = cand[Math.floor(hash(n * 3.7, o.seed + 11) * cand.length)]
    const cx = i % cols, cy = (i / cols) | 0
    if (taken.some((j) => Math.hypot((j % cols) - cx, (((j / cols) | 0) - cy) * 2) < 12)) continue // spread out
    taken.push(i)
    list.push({ x: cx * a.cw, y: cy * a.lh, ph: hash(n, o.seed + 5), core: hash(n, o.seed + 9) < 0.5 ? 'o' : '@', hue: hash(n, o.seed + 21) >= o.lanternMix ? 0 : hash(n, o.seed + 23) < 0.5 ? 1 : 2 })
  }
  sets.set(a.kind, { key, list })
  return list
}

/** cached ring picture: ':' close in, '.' further out, alpha falls off */
function halo(cw: number, lh: number, font: string, fontSize: number, rgb: string, dpr: number): HTMLCanvasElement {
  const key = `${cw}|${lh}|${font}|${fontSize}|${rgb}|${dpr}`
  let cv = halos.get(key)
  if (cv) return cv
  const R = 4
  cv = document.createElement('canvas')
  cv.width = Math.ceil((2 * R + 1) * cw * dpr)
  cv.height = Math.ceil((2 * R + 1) * lh * dpr)
  const c = cv.getContext('2d')!
  c.scale(dpr, dpr)
  c.font = `${fontSize}px ${font}`
  c.textBaseline = 'top'
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x, y * 1.8) // cells are taller than wide
    if (d < 0.5 || d > R) continue
    const f = 1 - d / (R + 0.5)
    c.fillStyle = `rgba(${rgb},${(f * f * 1.1).toFixed(2)})`
    c.fillText(d < R * 0.45 ? ':' : '.', (x + R) * cw, (y + R) * lh)
  }
  halos.set(key, cv)
  return cv
}

/** draw the lanterns of one panel: cached ring (pulsing) + bright core with a small soft glow */
export function drawLanterns(ctx: CanvasRenderingContext2D, a: LanternHost, o: DetailOpts, t: number, font: string, fontSize: number, dpr: number) {
  if (o.lanternCount <= 0 || o.lanternBright <= 0) return
  const list = lanterns(a, o)
  if (!list.length) return
  const hues = [o.lanternColor, o.lanternBlue, o.lanternRed]
  const rgbs = hues.map((h) => hex(h))
  const imgs = rgbs.map((c) => halo(a.cw, a.lh, font, fontSize, c.join(','), dpr))
  const R = 4
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (const L of list) {
    const img = imgs[L.hue]
    const pulse = 0.75 + 0.25 * Math.sin(t * 2.1 + L.ph * 6.283) + 0.05 * Math.sin(t * 7.3 + L.ph * 20)
    ctx.globalAlpha = Math.min(1, pulse * o.lanternBright)
    ctx.drawImage(img, a.x0 + L.x - R * a.cw, L.y - R * a.lh, img.width / dpr, img.height / dpr)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.font = `${fontSize}px ${font}`
  ctx.textBaseline = 'top'
  ctx.shadowBlur = 8
  for (const L of list) {
    const pulse = 0.8 + 0.2 * Math.sin(t * 2.1 + L.ph * 6.283)
    const c = rgbs[L.hue]
    const k = 0.45 + 0.2 * pulse // core = the lantern colour lightened toward white
    ctx.shadowColor = hues[L.hue]
    ctx.fillStyle = `rgba(${Math.round(c[0] + (255 - c[0]) * k)},${Math.round(c[1] + (255 - c[1]) * k)},${Math.round(c[2] + (255 - c[2]) * k)},${Math.min(1, pulse * o.lanternBright).toFixed(2)})`
    ctx.fillText(L.core, a.x0 + L.x, L.y)
  }
  ctx.restore()
}

/** is this screen point (px) inside a lantern ring of this panel? (for the silhouette) */
function nearLantern(a: LanternHost, o: DetailOpts, sx: number, sy: number): boolean {
  if (o.lanternCount <= 0) return false
  for (const L of lanterns(a, o)) if (Math.abs(sx - (a.x0 + L.x)) < 4 * a.cw && Math.abs(sy - L.y) < 4 * a.lh) return true
  return false
}

// ---- 3. silhouettes -------------------------------------------------------------------
export type LampBox = { img?: HTMLCanvasElement; imgX?: number; imgY?: number }

/** soft dark zone behind an ant standing in light: the lit letters there fade so the ant reads against them.
 *  (sx, sy) = the ant on screen, antL = its length in px. Call after the light is drawn and before the ants. */
export function drawSilhouette(
  ctx: CanvasRenderingContext2D, a: LanternHost, lamps: LampBox[], o: DetailOpts,
  sx: number, sy: number, antL: number, dpr: number,
) {
  if (o.silStrength <= 0) return
  let lit = nearLantern(a, o, sx, sy)
  if (!lit) {
    for (const l of lamps) {
      if (!l.img) continue
      const x = a.x0 + (l.imgX ?? 0), y = l.imgY ?? 0
      if (sx >= x && sx <= x + l.img.width / dpr && sy >= y && sy <= y + l.img.height / dpr) { lit = true; break }
    }
  }
  if (!lit) return
  const r = Math.max(10, antL) * o.silRadius
  const cy = sy - antL * 0.25
  const g = ctx.createRadialGradient(sx, cy, r * 0.25, sx, cy, r)
  const s = Math.min(1, o.silStrength)
  g.addColorStop(0, `rgba(0,0,0,${s.toFixed(2)})`)
  g.addColorStop(0.5, `rgba(0,0,0,${(s * 0.6).toFixed(2)})`)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(sx - r, cy - r, r * 2, r * 2)
}
