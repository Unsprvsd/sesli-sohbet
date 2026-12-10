// FOOD + EGG LOOK for the ant nest (moving layer only, screen pixels).
// Simple on purpose: food = one bright glowing 'o' per unit (like the aquarium food pellets),
// stacked as a neat grid; eggs = small white rounded rectangles made of letters.
// The nest only calls these functions with plain numbers.

import { hash } from './antShared'

/** what the look needs for one frame (the nest builds it from its settings) */
export type FoodLook = {
  font: string // font family
  px: number // letter size on the screen (already scaled by zoom and the knob)
  t: number // time in seconds
  glow: number // glow size (px) at letter size 5
  rate: number // tiny sparkle dots per second per pile (0 = none)
  amber: string // food colour
  bright?: number // brightness of the food letters and their glow (1 = as before, more = brighter)
  detail?: number // letters per food unit in a pile (more = a finer, fuller heap; default 4)
  egg: string // egg colour
}

const CHAR_W = 0.6 // letter width / letter size (monospace)
const ROW_H = 0.95 // row height / letter size
const PER_ROW = 6 // food units / eggs in one row
const MAX_ROWS = 8

/** call once at the start of every frame (kept so the nest code stays the same) */
export function frameStart() { /* nothing to reset any more */ }

// ---------------------------------------------------------------- small cached pictures
// The still block (letters + glow) is painted once into a canvas and copied each frame.
type Sprite = { c: HTMLCanvasElement; ox: number; oy: number; w: number; h: number }
const sprites = new Map<string, Sprite>()
const scaleOf = (ctx: CanvasRenderingContext2D) => { const t = ctx.getTransform(); return Math.hypot(t.a, t.b) || 1 }
function sprite(key: string, w: number, h: number, ox: number, oy: number, sc: number, paint: (g: CanvasRenderingContext2D) => void): Sprite {
  const hit = sprites.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.ceil(w * sc)); c.height = Math.max(1, Math.ceil(h * sc))
  const g = c.getContext('2d')!
  g.scale(sc, sc)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  paint(g)
  if (sprites.size > 120) sprites.clear()
  const sp = { c, ox, oy, w: c.width / sc, h: c.height / sc }
  sprites.set(key, sp)
  return sp
}
/** copy a sprite so its origin lands on (x, y), snapped to whole device pixels (no blur) */
function blit(ctx: CanvasRenderingContext2D, sp: Sprite, x: number, y: number, sc: number) {
  ctx.drawImage(sp.c, Math.round((x - sp.ox) * sc) / sc, Math.round((y - sp.oy) * sc) / sc, sp.w, sp.h)
}
const glowPx = (L: FoodLook) => Math.max(0, L.glow * L.px / 5)

function setup(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowBlur = 0 // the caller may have a glow set (crystals): start clean
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

/** a few tiny '.' drifting up (only when the sparkle knob is above 0) */
function dots(ctx: CanvasRenderingContext2D, L: FoodLook, cx: number, baseY: number, halfW: number, seed: number) {
  const n = Math.min(4, Math.ceil(L.rate))
  if (n <= 0) return
  ctx.font = `${L.px}px ${L.font}`
  ctx.fillStyle = L.amber
  for (let k = 0; k < n; k++) {
    const f = (L.t / (2 + hash(seed, k) * 1.5) + hash(seed, k + 9)) % 1
    ctx.globalAlpha = Math.sin(Math.PI * f) * 0.7
    ctx.fillText('.', cx + (hash(seed, k + 5) - 0.5) * 2 * halfW, baseY - f * L.px * 4)
  }
  ctx.globalAlpha = 1
}

// ---------------------------------------------------------------- food: a heap of letters
const rgb = (h: string): [number, number, number] => {
  const v = parseInt(h.replace('#', ''), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
const shade = (c: [number, number, number], k: number) => {
  // k < 1: darker; k > 1: towards white
  if (k <= 1) return `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`
  const t = Math.min(1, k - 1)
  return `rgb(${Math.round(c[0] + (255 - c[0]) * t)},${Math.round(c[1] + (255 - c[1]) * t)},${Math.round(c[2] + (255 - c[2]) * t)})`
}
const BODY = '@0O', MID = 'O0o', TOP = 'o*.'

/** the heap: `detail` letters per unit, laid out as a dome (wide at the bottom, narrower up). Every letter has its own
 *  shade: dark at the bottom, amber in the middle, pale and glowing on top; a few letters are brighter at random. */
function foodBlock(ctx: CanvasRenderingContext2D, L: FoodLook, cx: number, floorY: number, n: number, rows: number, seed: number) {
  const cw = L.px * CHAR_W, rh = L.px * ROW_H
  const per = Math.max(1, Math.round(L.detail ?? 4))
  const br = Math.max(0.2, L.bright ?? 1)
  const shown = Math.min(n, PER_ROW * rows)
  const total = shown * per
  const cols = Math.min(22, 8 + Math.ceil(total / 9)) // width of the bottom row (letters)
  // lay out rows from the bottom: each row a bit narrower than the one below
  const rowLen: number[] = []
  for (let left = total, r = 0; left > 0; r++) {
    const w = Math.max(2, Math.round(cols * (1 - 0.1 * r)))
    const k = Math.min(left, w)
    rowLen.push(k)
    left -= k
  }
  const used = rowLen.length
  const sc = scaleOf(ctx)
  const ox = (cols / 2 + 2) * cw, oy = used * rh + rh
  const g0 = glowPx(L)
  const base = rgb(L.amber)
  const sp = sprite(`food|${shown}|${per}|${br}|${L.px.toFixed(2)}|${L.amber}|${L.glow}|${L.font}|${sc.toFixed(2)}`, ox * 2, oy + rh, ox, oy, sc, (g) => {
    g.fillStyle = '#000' // solid backing, so wall letters do not shine through
    for (let r = 0; r < used; r++) g.fillRect(ox - (rowLen[r] / 2) * cw, oy - (r + 1) * rh, rowLen[r] * cw, rh)
    g.font = `${L.px}px ${L.font}`
    g.shadowColor = L.amber
    for (let r = 0; r < used; r++) {
      const f = used > 1 ? r / (used - 1) : 0.5 // 0 bottom .. 1 top
      for (let c = 0; c < rowLen[r]; c++) {
        const h = hash(r * 31 + c, shown + 3)
        const set = f < 0.3 ? BODY : f < 0.7 ? MID : TOP
        const bright = 0.55 + 0.6 * f + (h > 0.85 ? 0.35 : 0) - (h < 0.15 ? 0.2 : 0)
        g.fillStyle = shade(base, bright * br)
        g.shadowBlur = (f > 0.55 ? g0 : g0 * 0.5) * sc * br
        g.fillText(set[Math.floor(hash(c, r * 7 + shown) * set.length)], ox + (c - (rowLen[r] - 1) / 2) * cw, oy - (r + 0.5) * rh)
      }
    }
  })
  blit(ctx, sp, cx, floorY, sc)
  dots(ctx, L, cx, floorY - used * rh, (cols / 2) * cw, seed)
}

/** a pile of food on the ground (floorY = ground line) */
export function drawPile(ctx: CanvasRenderingContext2D, L: FoodLook, cx: number, floorY: number, n: number, seed: number) {
  if (n <= 0) return
  setup(ctx)
  foodBlock(ctx, L, cx, floorY, n, MAX_ROWS, seed)
  ctx.restore()
}

/** the food stack in the nest; `freePx` = free height above the floor */
export function drawStack(ctx: CanvasRenderingContext2D, L: FoodLook, cx: number, floorY: number, n: number, seed: number, freePx: number) {
  if (n <= 0) return
  setup(ctx)
  const rows = Math.max(2, Math.min(MAX_ROWS, Math.floor(freePx / (L.px * ROW_H)) - 2))
  foodBlock(ctx, L, cx, floorY, n, rows, seed)
  ctx.restore()
}

/** one unit of food in an ant's jaws: a small morsel of a few letters */
export function drawCarriedFood(ctx: CanvasRenderingContext2D, L: FoodLook, x: number, y: number) {
  setup(ctx)
  ctx.font = `${L.px}px ${L.font}`
  const cw = L.px * CHAR_W, rh = L.px * ROW_H
  const c = rgb(L.amber)
  const br = Math.max(0.2, L.bright ?? 1)
  ctx.shadowColor = L.amber
  ctx.shadowBlur = glowPx(L) * br
  const bits: [string, number, number, number][] = [['O', 0, 0, 1], ['o', -0.55, 0.3, 0.75], ['o', 0.55, 0.3, 0.75], ['*', 0, -0.55, 1.3], ['.', 0, 0.55, 0.6]]
  for (const [ch, dx, dy, k] of bits) {
    ctx.fillStyle = shade(c, k * br)
    ctx.fillText(ch, x + dx * cw, y + dy * rh)
  }
  ctx.restore()
}

// ---------------------------------------------------------------- eggs: white rounded rectangles
const EGG_ROWS = ['.--.', '|  |', "'--'"] // 4 cells wide, 3 rows high

/** one egg centred at (x, y) */
export function drawEgg(ctx: CanvasRenderingContext2D, L: FoodLook, x: number, y: number) {
  setup(ctx)
  const cw = L.px * CHAR_W, rh = L.px * ROW_H
  const sc = scaleOf(ctx)
  const ox = cw * 3, oy = rh * 2.2
  const sp = sprite(`egg|${L.px.toFixed(2)}|${L.egg}|${L.glow}|${L.font}|${sc.toFixed(2)}`, ox * 2, oy * 2, ox, oy, sc, (g) => {
    g.fillStyle = '#000'
    g.fillRect(ox - 2 * cw, oy - 1.5 * rh, 4 * cw, 3 * rh)
    g.font = `${L.px}px ${L.font}`
    g.fillStyle = L.egg
    g.shadowColor = L.egg
    g.shadowBlur = Math.min(2, glowPx(L)) * sc
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) if (EGG_ROWS[r][c] !== ' ') g.fillText(EGG_ROWS[r][c], ox + (c - 1.5) * cw, oy + (r - 1) * rh)
  })
  blit(ctx, sp, x, y, sc)
  ctx.restore()
}

/** an egg in an ant's jaws (the caller gives a small letter size) */
export function drawCarriedEgg(ctx: CanvasRenderingContext2D, L: FoodLook, x: number, y: number) {
  drawEgg(ctx, L, x, y)
}

/** the clutch in the nursery: ONE row of eggs standing on the floor, centred, as long as the free floor allows
 *  (floorPx = free dry floor width in screen px, left of / right of the spot: leftPx, rightPx) */
export function drawClutch(ctx: CanvasRenderingContext2D, L: FoodLook, cx: number, floorY: number, count: number, leftPx: number, rightPx: number) {
  if (count <= 0) return
  const cw = L.px * CHAR_W, rh = L.px * ROW_H
  // EVERY egg is drawn, in one row on the floor. The spacing shrinks (down to touching) when the floor is short; if the
  // row is still longer than the floor it is centred on the spot and simply runs past the free floor (never a second layer)
  const shown = Math.min(count, 60)
  const floorW = leftPx + rightPx
  const pitch = Math.min(4.5 * cw, Math.max(4 * cw, floorW / shown))
  let start = cx - ((shown - 1) / 2) * pitch
  if (shown * pitch <= floorW) {
    // it fits: shift the row so it stays on the free floor
    if (start - pitch / 2 < cx - leftPx) start = cx - leftPx + pitch / 2
    if (start + (shown - 1) * pitch + pitch / 2 > cx + rightPx) start = cx + rightPx - pitch / 2 - (shown - 1) * pitch
  }
  for (let k = 0; k < shown; k++) drawEgg(ctx, L, start + k * pitch, floorY - 1.5 * rh) // (each egg saves / restores the drawing state itself)
}

// ---------------------------------------------------------------- babies
const parse = (h: string): [number, number, number] => {
  const v = parseInt(h.replace('#', ''), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
/** a baby's colour: the ant colour moved towards a warm cream so the pale baby still reads on black */
export function babyTint(ant: string, warm: string, k = 0.62): string {
  const a = parse(ant), w = parse(warm)
  const t = [w[0], w[1] + (214 - w[1]) * 0.55, w[2] + (150 - w[2]) * 0.55]
  return `rgb(${Math.round(a[0] + (t[0] - a[0]) * k)},${Math.round(a[1] + (t[1] - a[1]) * k)},${Math.round(a[2] + (t[2] - a[2]) * k)})`
}
