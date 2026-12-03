// TANK VIEW — the 3D box of the aquarium, drawn in letters BEHIND the fish:
//   - water surface at the top (seen from below): LAYERS of broken dash lines, each
//     with its own brightness, white glints on the wave tops, and dim layers under it
//   - light beams coming down from the surface, slowly swaying
//   - floor: one round letter per pebble in tight rows (own, bigger letter size):
//     a dim floor surface going back, one bright row at the front, rows below fading
//   - moving light patterns on the pebbles (caustics)
//   - thin glass edges of the box
//   - stones, plants, moss: separate objects, see decor.ts
// Settings: TANKVIEW below (final values: src/ascii/final.json, key "tankview").
// The box is a simple perspective: the front glass is the canvas, the back wall is
// a smaller copy of it around the eye point (horizon).

import { applyFinal } from '../tune'
import { NO_DECOR, type DepthMap } from './depthmap'
import { DECOR, DECOR_ITEMS, D_MOSS_LIT, decorColors, decorGlow, paintDecor, woodLimbs, type DecorGrid, type DecorItem, type FishNear } from './decor'

export const TANKVIEW = {
  fontSize: 5, // letter size (small = quiet background, the fish stand out)
  lineHeight: 1.15,
  fps: 30, // frames per second of the water / light / floor (lower = less work)
  plantFps: 60, // frames per second of the moving plants (drawn on top, smooth)
  // ---- box ----
  margin: 0.015, // empty space left / right of the glass (part of the width)
  topY: 0.04, // front glass top (part of the height)
  bottomY: 0.97, // front glass bottom
  backScale: 0.86, // back wall size compared to the front glass (smaller = deeper)
  horizon: 0.45, // eye height (0 = top, 1 = bottom): more surface above, more floor below
  // water colour inside the glass (instead of pitch black): top (near the surface) -> middle -> floor
  waterTop: '#12302a',
  waterMid: '#0b1d19',
  waterBottom: '#060e0c',
  waterMidAt: 0.45, // where the middle colour sits (0 top .. 1 bottom)
  waterAlpha: 1, // 0 = black water like before
  solidBack: '#040706', // behind stones / wood: dark, so the water colour does not show through them
  glassColor: '#5a6a66',
  glassAlpha: 0.45,
  // ---- water surface ----
  surfaceColor: '#9cc9b8',
  glintColor: '#eefdf6', // bright tops of the waves
  surfaceLetters: '_-~=', // from low to high wave
  surfaceBright: 1,
  surfaceBands: 6, // layers in the surface (each its own brightness)
  dashLength: 6, // length of one dash run (letters)
  surfaceGaps: 0.3, // part of the dash runs left empty
  glintAt: 0.6, // wave height where white glints start (-1..1, higher = fewer)
  drift: 0.6, // how fast the dash runs slide sideways
  underDepth: 0.07, // dim layers under the surface (part of the height)
  underBright: 0.75,
  waveSpeed: 0.6,
  waveSize: 1, // bigger = longer waves
  // ---- light beams ----
  beamColor: '#8fb8ac',
  beamLetters: '.:|', // from faint to bright
  beams: 6,
  beamBright: 0.8,
  beamWidth: 0.035, // part of the width
  beamSlant: 0.2, // sideways per step down (0 = straight down)
  beamSway: 0.4, // how much they move left / right
  beamSpeed: 0.25,
  beamReach: 0.85, // how far down they go (1 = to the floor)
  // ---- floor (pebbles) ----
  // one pebble = one round letter, in tight rows (like the concept art):
  // a dimmer floor surface, one bright row near the front, rows below it fading out
  floorColor: '#d9d4c4',
  pebbleFont: 8, // letter size of the pebbles (own grid, bigger than the rest)
  pebbleLetters: 'oO0oeo', // pebbles in the bright rows / near
  pebbleFar: '.,:o', // pebbles far back on the floor surface
  pebbleGaps: 0.12, // part of the places left empty
  floorBright: 1,
  floorTop: 0.4, // brightness of the floor surface (behind the bright row)
  bedHeight: 0.04, // gravel seen through the front glass (part of the height)
  bedPeak: 0.25, // where the brightest row is in it (0 = top, 1 = bottom)
  bedFade: 1.6, // how fast the rows below it fade (bigger = faster)
  caustics: 0.5, // moving light pattern on the pebbles / stones
  causticSize: 1,
  seed: 7, // another number = other surface / beam places
}
applyFinal(TANKVIEW, 'tankview')

/** Height (px) of the water surface at depth z (0 = front glass, 1 = back wall),
 *  for a tank view of height H. Bubbles pop there. */
export function tankSurfaceY(H: number, z: number) {
  const S = TANKVIEW
  const a = 1 / Math.max(0.2, Math.min(0.99, S.backScale)) - 1
  const vy = S.horizon * H
  const s = 1 / (1 + a * Math.max(0, Math.min(1, z)))
  return vy + (S.topY * H - vy) * s
}

/** The tank box at depth z (0 front .. 1 back), in px of a W x H canvas: where a fish at that
 *  depth may swim (under the surface, over the floor, between the side glasses). */
export function tankBoxAt(W: number, H: number, z: number) {
  const S = TANKVIEW
  const a = 1 / Math.max(0.2, Math.min(0.99, S.backScale)) - 1
  const vx = W / 2, vy = S.horizon * H
  const s = 1 / (1 + a * Math.max(0, Math.min(1, z)))
  const L = S.margin * W, R = W - L
  const floor = (S.bottomY - S.bedHeight) * H
  return { top: vy + (S.topY * H - vy) * s, floor: vy + (floor - vy) * s, left: vx + (L - vx) * s, right: vx + (R - vx) * s }
}
export type TankBox = ReturnType<typeof tankBoxAt>

/** A hard object (stone, wood piece) the fish cannot swim through: an ellipsoid in "world"
 *  units: X / Y = px on the front-glass plane, Z = depth px (the fish's zPos scale). */
export type Obstacle = { X: number; Y: number; Z: number; rx: number; ry: number; rz: number }
export type TankGeo = {
  /** fish canvas px at depth zn -> front-glass px (and back) */
  toWorld: (x: number, y: number, zn: number) => { X: number; Y: number }
  toScreen: (X: number, Y: number, zn: number) => { x: number; y: number }
  obstacles: Obstacle[]
  depthPx: number
}
let geoCache: { key: string; geo: TankGeo } | null = null
/** The tank's 3D geometry for the fish: conversions + the hard objects (stones, wood).
 *  depthPx = how deep the tank is in the fish's units (FISH2.tankDepth * H). */
export function tankGeo(W: number, H: number, depthPx: number, items: DecorItem[] = DECOR_ITEMS): TankGeo {
  const S = TANKVIEW, D = DECOR
  const key = [W, H, depthPx, S.backScale, S.horizon, S.margin, S.topY, S.bottomY, S.bedHeight, D.showStones, D.showWood, D.woodThick, items.length].join('|')
  if (geoCache && geoCache.key === key) return geoCache.geo
  const a = 1 / Math.max(0.2, Math.min(0.99, S.backScale)) - 1
  const vx = W / 2, vy = S.horizon * H
  const sAt = (z: number) => 1 / (1 + a * Math.max(0, Math.min(1, z)))
  const L = S.margin * W, R = W - L
  const FLOOR_Y = (S.bottomY - S.bedHeight) * H
  const proj = (X: number, Y: number, t: number) => {
    const s = sAt(t)
    return { x: vx + (X - vx) * s, y: vy + (Y - vy) * s, s }
  }
  const obstacles: Obstacle[] = []
  for (const it of items) {
    if (it.kind === 'stone' && D.showStones) {
      // same numbers as the drawing (decor.ts stone): width, height
      let st = (it.seed * 7919 + 3) >>> 0 || 1
      const rnd = () => {
        st = (st + 0x6d2b79f5) >>> 0
        let t = st
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
      }
      const rx = (it.size * (R - L)) / 2
      const ry = rx * (0.75 + rnd() * 0.35)
      obstacles.push({ X: L + it.u * (R - L), Y: FLOOR_Y, Z: it.t * depthPx, rx, ry, rz: rx * 0.45 })
    } else if (it.kind === 'wood' && D.showWood) {
      // the log = a chain of balls along its limbs
      const s = sAt(it.t)
      for (const limb of woodLimbs({ proj, L, R, FLOOR_Y, cellW: 6 }, it))
        for (let k = 0; k < limb.length; k += 2) {
          const q = limb[k]
          const r = q.r / s
          obstacles.push({ X: vx + (q.x - vx) / s, Y: vy + (q.y - vy) / s, Z: it.t * depthPx, rx: r, ry: r, rz: Math.max(r, depthPx * 0.04) })
        }
    }
  }
  const geo: TankGeo = {
    toWorld: (x, y, zn) => {
      const s = sAt(zn)
      return { X: vx + (x - vx) / s, Y: vy + (y - vy) / s }
    },
    toScreen: (X, Y, zn) => {
      const s = sAt(zn)
      return { x: vx + (X - vx) * s, y: vy + (Y - vy) * s }
    },
    obstacles,
    depthPx,
  }
  geoCache = { key, geo }
  return geo
}

// ---- small helpers ----
/** a colour darkened to brightness a (0..1), as a solid colour: the letter looks exactly as it
 *  did on black (alpha a), but the water colour behind it does not tint it */
const dimCache = new Map<string, string>()
const hexRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
/** `floor` = the water colour there: a dim letter is never darker than the water (it fades into
 *  it, like it faded into black before), a bright letter keeps its own colour (no tint) */
function dimColor(hex: string, a: number, floor?: [number, number, number]) {
  const key = hex + '|' + a + (floor ? '|' + floor.join(',') : '')
  let v = dimCache.get(key)
  if (!v) {
    const [R, G, B] = hexRgb(hex)
    let r = R * a, g = G * a, b = B * a
    if (floor) {
      r = Math.max(r, floor[0])
      g = Math.max(g, floor[1])
      b = Math.max(b, floor[2])
    }
    v = `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`
    if (dimCache.size > 20000) dimCache.clear()
    dimCache.set(key, v)
  }
  return v
}
/** the water colour in WATER_BANDS steps from the glass top to the bottom (see waterAt) */
const WATER_BANDS = 24
/** light (surface, beams, glints) adds to the water; things (floor, decor) are solid letters */
const isLight = (layer: number) => layer === L_SURF || layer === L_BEAM || layer === L_GLINT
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

// cell kinds
const OUT = 0, WATER = 1, SURFACE = 2, FLOOR = 3
// layers (colour) for drawing; decor layers come after L_DECOR
const L_SURF = 0, L_BEAM = 1, L_FLOOR = 2, L_GLINT = 3, L_DECOR = 4
const LEVELS = 10

type Beam = { u: number; t: number; slant: number; phase: number; speed: number; width: number }
type Band = { mul: number; shift: number; dir: number }

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas
type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** What the tank view needs from the place it runs in: the page (studio) or a Web Worker
 *  with OffscreenCanvas (the app: the work then runs on its own thread, see src/aquarium/tankWorker.ts). */
export type TankHost = {
  /** the plants canvas */
  canvas: AnyCanvas
  /** the background layer, shown right UNDER `canvas` */
  bg: AnyCanvas
  /** size of the canvas on the screen (css px) + device pixel ratio */
  size: () => { W: number; H: number; dpr: number }
  font: string
  /** changes when the web fonts finish loading (the letter grid is measured again) */
  fontsStatus: () => string
  /** a hidden helper canvas */
  mk: () => AnyCanvas
  /** call `cb` when the size changes; returns "stop listening" */
  onResize: (cb: () => void) => () => void
  /** keep the background layer under the canvas (page only) */
  placeBg?: (W: number, H: number) => void
  /** run when the view stops */
  cleanup?: () => void
  /** gets the decor depth map after every plants frame (fish swim behind the decor) */
  onDepth?: (m: DepthMap) => void
  /** where the fish are now (plants bend away from them) */
  fish?: () => FishNear[]
}

/** The water colour as its OWN layer at the very back: a plain box with a colour gradient,
 *  put as the first child of the tank's parent (under every canvas: tank, plants, fish).
 *  Follows the glass box (TANKVIEW topY / bottomY / margin) and the water knobs. Returns stop(). */
export function startWaterLayer(place: HTMLElement): () => void {
  const parent = place.parentElement
  if (!parent) return () => {}
  const div = document.createElement('div')
  div.setAttribute('aria-hidden', 'true')
  div.className = 'tank-water'
  Object.assign(div.style, { position: 'absolute', pointerEvents: 'none' })
  parent.insertBefore(div, parent.firstChild)
  let key = ''
  let raf = 0
  const tick = () => {
    raf = requestAnimationFrame(tick)
    const S = TANKVIEW
    const W = place.clientWidth, H = place.clientHeight
    const k = [W, H, place.offsetLeft, place.offsetTop, S.margin, S.topY, S.bottomY, S.waterTop, S.waterMid, S.waterBottom, S.waterMidAt, S.waterAlpha].join('|')
    if (k === key) return
    key = k
    if (div !== parent.firstChild) parent.insertBefore(div, parent.firstChild) // stay at the back
    const L = S.margin * W, TOP = S.topY * H, BOT = S.bottomY * H
    const mid = Math.round(Math.max(0.01, Math.min(0.99, S.waterMidAt)) * 100)
    Object.assign(div.style, {
      left: `${place.offsetLeft + L}px`,
      top: `${place.offsetTop + TOP}px`,
      width: `${Math.max(0, W - 2 * L)}px`,
      height: `${Math.max(0, BOT - TOP)}px`,
      opacity: String(Math.max(0, Math.min(1, S.waterAlpha))),
      background: `linear-gradient(to bottom, ${S.waterTop} 0%, ${S.waterMid} ${mid}%, ${S.waterBottom} 100%)`,
    })
  }
  tick()
  return () => {
    cancelAnimationFrame(raf)
    div.remove()
  }
}

/** Runs the tank view on a canvas in the page (sized by CSS). Returns stop().
 *  `items` = the decor objects to show (default: DECOR_ITEMS). */
export function startTankView(canvas: HTMLCanvasElement, items: () => DecorItem[] = () => DECOR_ITEMS, onDepth?: (m: DepthMap) => void, fish?: () => FishNear[]) {
  // Speed: the background canvas is its own layer in the page, right UNDER `canvas`
  // (the browser stacks the two for free) — no copying it into `canvas` every frame.
  const bgCv = document.createElement('canvas')
  bgCv.setAttribute('aria-hidden', 'true')
  const stopWater = startWaterLayer(canvas)
  return runTankView(
    {
      canvas,
      bg: bgCv,
      size: () => ({ W: canvas.clientWidth, H: canvas.clientHeight, dpr: window.devicePixelRatio || 1 }),
      font: getComputedStyle(canvas).fontFamily || 'monospace',
      fontsStatus: () => document.fonts?.status ?? '',
      mk: () => document.createElement('canvas'),
      onResize: (cb) => {
        const ro = new ResizeObserver(cb)
        ro.observe(canvas)
        return () => ro.disconnect()
      },
      placeBg: (W, H) => {
        const parent = canvas.parentElement
        if (!parent) return
        if (getComputedStyle(canvas).position === 'static') canvas.style.position = 'relative' // stays above the layer
        if (bgCv.parentElement !== parent || bgCv.nextSibling !== canvas) parent.insertBefore(bgCv, canvas)
        Object.assign(bgCv.style, {
          position: 'absolute',
          left: `${canvas.offsetLeft}px`,
          top: `${canvas.offsetTop}px`,
          width: `${W}px`,
          height: `${H}px`,
          pointerEvents: 'none',
        })
      },
      cleanup: () => {
        bgCv.remove()
        stopWater()
      },
      onDepth,
      fish,
    },
    items,
  )
}

/** The tank view itself, on any host (page or worker). Returns stop(). */
export function runTankView(host: TankHost, items: () => DecorItem[] = () => DECOR_ITEMS) {
  const canvas = host.canvas
  const ctx = canvas.getContext('2d') as Ctx2D
  const S = TANKVIEW
  const font = host.font
  let W = 0, H = 0, cols = 0, rows = 0, cellW = 6, lineH = 8
  let key = ''
  // per cell (static, rebuilt when the size or a shape setting changes)
  let kind = new Uint8Array(0)
  let U = new Float32Array(0) // across the tank 0..1
  let T = new Float32Array(0) // depth 0 (front) .. 1 (back)
  // per cell (each frame)
  let bucket = new Int16Array(0)
  let out = new Uint16Array(0)
  let solid = new Uint8Array(0) // covered by a stone (hides the pebbles behind)
  let solidT = new Float32Array(0) // depth of that stone (plants behind it stay hidden)
  // background (water, light, floor, stones, moss) on its own layer under the plants, redrawn
  // at S.fps; the plants are drawn more often, at exact spots (smooth movement)
  const bgCv = host.bg
  const bx = bgCv.getContext('2d') as Ctx2D
  const glowCv = host.mk() // plants, small = blurred when scaled up
  const gx = glowCv.getContext('2d') as Ctx2D
  const GLOW_SCALE = 0.25
  const litCv = host.mk() // glow of the lit moss line (part of the background)
  const lx2 = litCv.getContext('2d') as Ctx2D
  let occ = new Int32Array(0) // main cell -> slot of the plant letter in it (-1 = none)
  let pX = new Float32Array(0), pY = new Float32Array(0), pK = new Int16Array(0), pC = new Uint16Array(0)
  let pD = new Float32Array(0) // depth of the plant letter in each slot
  let depthD = new Uint8Array(0) // the depth map for the fish (see depthmap.ts)
  let nP = 0
  const used: number[] = []
  let beams: Beam[] = []
  let bands: Band[] = []
  // the pebble grid (own letter size)
  let fCols = 0, fRows = 0, fCellW = 8, fLineH = 9
  let fU = new Float32Array(0), fT = new Float32Array(0), fBase = new Float32Array(0), fUp = new Float32Array(0)
  let fCh = new Uint16Array(0), fOut = new Uint16Array(0), fBucket = new Int16Array(0)
  // box in px
  let L = 0, R = 0, TOP = 0, BOT = 0, FLOOR_Y = 0, vx = 0, vy = 0, a = 0
  let surfBack = 0, floorBack = 0

  const scaleAt = (t: number) => 1 / (1 + a * t)
  /** point on the front glass (X, Y) pushed back to depth t -> screen */
  const proj = (X: number, Y: number, t: number) => {
    const s = scaleAt(t)
    return { x: vx + (X - vx) * s, y: vy + (Y - vy) * s, s }
  }

  const shapeKey = () =>
    [S.fontSize, S.lineHeight, S.margin, S.topY, S.bottomY, S.backScale, S.horizon, S.pebbleLetters,
      S.pebbleFar, S.pebbleFont, S.pebbleGaps, S.floorTop, S.bedHeight, S.bedPeak, S.bedFade, S.seed, S.beams, S.beamWidth, S.beamSlant, S.surfaceBands,
      host.fontsStatus(), host.size().W, host.size().H].join('|')

  const build = () => {
    const sz = host.size()
    W = sz.W
    H = sz.H
    const dpr = sz.dpr
    canvas.width = W * dpr
    canvas.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.font = `${S.fontSize}px ${font}`
    ctx.textBaseline = 'top'
    cellW = ctx.measureText('M').width || 6
    lineH = Math.max(2, Math.round(S.fontSize * S.lineHeight))
    cols = Math.ceil(W / cellW)
    rows = Math.ceil(H / lineH)
    const n = cols * rows
    kind = new Uint8Array(n)
    U = new Float32Array(n)
    T = new Float32Array(n)
    solid = new Uint8Array(n)
    solidT = new Float32Array(n).fill(9)
    occ = new Int32Array(n).fill(-1)
    pX = new Float32Array(n)
    pY = new Float32Array(n)
    pK = new Int16Array(n)
    pC = new Uint16Array(n)
    pD = new Float32Array(n)
    depthD = new Uint8Array(n).fill(NO_DECOR)
    used.length = 0
    bgCv.width = W * dpr
    bgCv.height = H * dpr
    host.placeBg?.(W, H)
    bx.setTransform(dpr, 0, 0, dpr, 0, 0)
    bx.textBaseline = 'top'
    glowCv.width = Math.max(1, Math.ceil(W * GLOW_SCALE))
    glowCv.height = Math.max(1, Math.ceil(H * GLOW_SCALE))
    gx.setTransform(GLOW_SCALE, 0, 0, GLOW_SCALE, 0, 0)
    gx.textBaseline = 'top'
    litCv.width = glowCv.width
    litCv.height = glowCv.height
    lx2.setTransform(GLOW_SCALE, 0, 0, GLOW_SCALE, 0, 0)
    lx2.textBaseline = 'top'
    lastBg = -1e9 // draw the background again now
    bucket = new Int16Array(n)
    out = new Uint16Array(n)

    L = S.margin * W
    R = W - L
    TOP = S.topY * H
    BOT = S.bottomY * H
    // the gravel bed fills the bottom of the box; its top is the floor surface
    FLOOR_Y = BOT - S.bedHeight * H
    vx = W / 2
    vy = S.horizon * H
    a = 1 / Math.max(0.2, Math.min(0.99, S.backScale)) - 1
    const k = scaleAt(1)
    surfBack = vy + (TOP - vy) * k
    floorBack = vy + (FLOOR_Y - vy) * k

    // 1) water, surface, floor (empty floor = dark gaps between the pebbles)
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * lineH
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c
        const x = (c + 0.5) * cellW
        if (x < L || x > R || y < TOP || y > BOT) continue
        if (y > FLOOR_Y) {
          kind[i] = FLOOR // front face of the gravel bed
          continue
        }
        let plane = 0
        if (y < surfBack) plane = TOP
        else if (y > floorBack) plane = FLOOR_Y
        if (!plane) {
          kind[i] = WATER
          continue
        }
        const s = (y - vy) / (plane - vy)
        const X = vx + (x - vx) / s
        if (X < L || X > R) {
          kind[i] = WATER
          continue
        }
        U[i] = (X - L) / (R - L)
        T[i] = clamp01((1 / s - 1) / a)
        kind[i] = plane === TOP ? SURFACE : FLOOR
      }
    }

    // 2) pebbles: their own letter grid (bigger letters), one letter = one pebble
    ctx.font = `${S.pebbleFont}px ${font}`
    fCellW = ctx.measureText('M').width || 8
    fLineH = Math.max(2, Math.round(S.pebbleFont * S.lineHeight))
    ctx.font = `${S.fontSize}px ${font}`
    fCols = Math.ceil(W / fCellW)
    fRows = Math.ceil(H / fLineH)
    const fn = fCols * fRows
    fU = new Float32Array(fn)
    fT = new Float32Array(fn)
    fBase = new Float32Array(fn)
    fUp = new Float32Array(fn)
    fCh = new Uint16Array(fn)
    fOut = new Uint16Array(fn)
    fBucket = new Int16Array(fn)
    const nearSet = S.pebbleLetters || 'o'
    const farSet = S.pebbleFar || '.'
    const peak = clamp01(S.bedPeak)
    for (let r = 0; r < fRows; r++) {
      const y = (r + 0.5) * fLineH
      if (y < floorBack || y > BOT) continue
      for (let c = 0; c < fCols; c++) {
        const x = (c + 0.5) * fCellW
        if (x < L || x > R) continue
        const i = r * fCols + c
        const h1 = hash(c, r, 11), h2 = hash(c, r, 12), h3 = hash(c, r, 13)
        if (y > FLOOR_Y) {
          // front of the gravel bed: brightest row at "peak", fading below it
          if (h1 < S.pebbleGaps) continue
          const f = (y - FLOOR_Y) / Math.max(1, BOT - FLOOR_Y)
          const prof = f < peak
            ? 0.55 + 0.45 * (f / Math.max(0.01, peak))
            : Math.pow(Math.max(0, 1 - (f - peak) / Math.max(0.01, 1 - peak)), S.bedFade)
          fBase[i] = prof * (0.65 + 0.35 * h2)
          fUp[i] = f < peak + 0.15 ? 0.6 : 0
          fU[i] = (x - L) / (R - L)
          fCh[i] = nearSet.charCodeAt(Math.floor(h3 * nearSet.length))
        } else {
          // floor surface going back: dimmer, more gaps, smaller letters far away
          const s2 = (y - vy) / (FLOOR_Y - vy)
          const X = vx + (x - vx) / s2
          if (X < L || X > R) continue
          const t = clamp01((1 / s2 - 1) / a)
          if (h1 < S.pebbleGaps + t * 0.45) continue
          fU[i] = (X - L) / (R - L)
          fT[i] = t
          fBase[i] = S.floorTop * (1 - 0.6 * t) * (0.6 + 0.4 * h2)
          fUp[i] = 1
          const set = h2 > t ? nearSet : farSet
          fCh[i] = set.charCodeAt(Math.floor(h3 * set.length))
        }
      }
    }

    // 5) surface layers: each its own brightness, shift and slide direction
    const srand = rng(S.seed * 131 + 9)
    bands = []
    for (let j = 0; j < Math.max(1, Math.round(S.surfaceBands)); j++)
      bands.push({ mul: 0.35 + srand() * 0.65, shift: srand() * 10, dir: srand() < 0.5 ? -1 : 1 })

    // 6) light beams: start points on the surface
    const brand = rng(S.seed * 31 + 5)
    beams = []
    for (let j = 0; j < S.beams; j++) {
      const slot = (j + 0.2 + brand() * 0.6) / Math.max(1, S.beams)
      beams.push({
        u: 0.05 + slot * 0.9,
        t: 0.2 + brand() * 0.7,
        slant: S.beamSlant * (0.8 + brand() * 0.4),
        phase: brand() * 10,
        speed: 0.6 + brand() * 0.8,
        width: 0.6 + brand() * 0.9,
      })
    }
    key = shapeKey()
  }

  /** wave height on the surface (about -1..1) */
  const wave = (u: number, t: number, time: number) => {
    const z = 1 / Math.max(0.2, S.waveSize)
    const q = time * S.waveSpeed
    return (
      Math.sin(u * 25 * z + t * 4 + q * 1.3) +
      Math.sin(u * 13 * z - t * 7 + q * 0.9 + 1) +
      0.6 * Math.sin(u * 41 * z + t * 11 - q * 1.7)
    ) / 2.6
  }
  /** light pattern on the floor (0..1) */
  const caustic = (u: number, t: number, time: number) => {
    const z = 1 / Math.max(0.2, S.causticSize)
    const uu = u * 18 * z, tt = t * 9 * z, q = time * S.waveSpeed
    const v = Math.sin(uu + Math.sin(tt * 1.3 + q * 0.7) * 1.6 + q * 0.5) + Math.sin(tt * 1.7 - uu * 0.55 + q * 0.9)
    const c = Math.max(0, 1 - Math.abs(v) * 1.3)
    return c * c
  }

  const level = (b: number) => Math.min(LEVELS, Math.round(b * LEVELS))
  // water colour per band (as drawn: gradient x strength over black), outside the glass = black
  const waterRgb: [number, number, number][] = Array.from({ length: WATER_BANDS + 2 }, () => [0, 0, 0])
  const waterBand = (y: number) => {
    if (y < TOP || y > BOT || S.waterAlpha <= 0) return WATER_BANDS + 1 // black
    return Math.min(WATER_BANDS - 1, Math.floor(((y - TOP) / Math.max(1, BOT - TOP)) * WATER_BANDS))
  }
  const waterAt = (y: number) => waterRgb[waterBand(y)]
  let waterKey = ''
  const updateWater = () => {
    const key = [S.waterTop, S.waterMid, S.waterBottom, S.waterMidAt, S.waterAlpha].join('|')
    if (key === waterKey) return
    waterKey = key
    const top = hexRgb(S.waterTop), mid = hexRgb(S.waterMid), bot = hexRgb(S.waterBottom)
    const m = Math.max(0.01, Math.min(0.99, S.waterMidAt)), al = Math.min(1, Math.max(0, S.waterAlpha))
    for (let i = 0; i < WATER_BANDS; i++) {
      const f = (i + 0.5) / WATER_BANDS
      const [A, B, t] = f < m ? [top, mid, f / m] : [mid, bot, (f - m) / (1 - m)]
      waterRgb[i] = [0, 1, 2].map((c) => (A[c] + (B[c] - A[c]) * t) * al) as [number, number, number]
    }
    waterRgb[WATER_BANDS + 1] = [0, 0, 0]
  }
  const put = (i: number, layer: number, b: number, code: number) => {
    const lv = level(b)
    if (!lv || code === 32) return
    bucket[i] = layer * (LEVELS + 1) + lv
    out[i] = code
  }

  // what decor.ts draws into (reads the current sizes each call)
  const grid: DecorGrid = {
    get cols() { return cols }, get rows() { return rows }, get cellW() { return cellW }, get lineH() { return lineH },
    get fCols() { return fCols }, get fRows() { return fRows }, get fCellW() { return fCellW }, get fLineH() { return fLineH },
    get L() { return L }, get R() { return R }, get TOP() { return TOP }, get FLOOR_Y() { return FLOOR_Y }, get BOT() { return BOT },
    proj: (X, Y, t) => proj(X, Y, t),
    inside: (i) => kind[i] === WATER || kind[i] === FLOOR,
    depth: 0,
    get fish() { return host.fish?.() ?? [] },
    put: (i, layer, b, code, isSolid) => {
      if (isSolid) {
        solid[i] = 1
        solidT[i] = Math.min(solidT[i], grid.depth)
        bucket[i] = -1 // a dark stone cell still hides the water behind it
      }
      put(i, L_DECOR + layer, b, code)
    },
    putAt: (x, y, layer, b, code) => {
      const lv = level(b)
      if (!lv || code === 32) return
      const c = Math.floor(x / cellW), r = Math.floor(y / lineH)
      if (c < 0 || c >= cols || r < 0 || r >= rows) return
      const i = r * cols + c
      if ((kind[i] !== WATER && kind[i] !== FLOOR) || solidT[i] < grid.depth) return
      // one letter per cell (the later = nearer one wins), but drawn at its exact spot
      let k = occ[i]
      if (k < 0) {
        k = occ[i] = nP++
        used.push(i)
      }
      pX[k] = x
      pY[k] = y
      pK[k] = (L_DECOR + layer) * (LEVELS + 1) + lv
      pC[k] = code
      pD[k] = grid.depth
    },
    putF: (i, layer, b, code) => {
      const lv = level(b)
      if (!lv || code === 32) return
      fBucket[i] = (L_DECOR + layer) * (LEVELS + 1) + lv
      fOut[i] = code
    },
    caustic: (u, t, time) => caustic(u, t, time),
  }

  /** background: water surface, beams, pebbles, stones, moss, glass -> bgCv */
  const bgFrame = (time: number) => {
    const ctx = bx
    const surfLetters = S.surfaceLetters || '-'
    const beamLetters = S.beamLetters || '.'
    const dash = Math.max(1, S.dashLength)
    const underH = Math.max(1, S.underDepth * H)
    // beams now: screen line + width
    const bs = beams.map((b) => {
      const p = proj(L + b.u * (R - L), TOP, b.t)
      const w = S.beamWidth * (R - L) * p.s * b.width
      const sway = Math.sin(time * S.beamSpeed * b.speed + b.phase) * S.beamSway * w * 3
      const yEnd = vy + (FLOOR_Y - vy) * p.s
      const flick = 0.7 + 0.3 * wave(b.u, b.t, time)
      return { x: p.x + sway, y: p.y, w, slant: b.slant, len: Math.max(1, (yEnd - p.y) * S.beamReach), flick, ph: b.phase }
    })
    const beamAt = (x: number, y: number, c: number) => {
      let sum = 0
      for (const b of bs) {
        const d = (y - b.y) / b.len
        if (d <= 0) continue
        const w = b.w * (1 + 0.8 * Math.min(1, d))
        const dx = x - (b.x + b.slant * (y - b.y))
        if (Math.abs(dx) > w * 2.5) continue
        const g = Math.exp(-(dx / w) * (dx / w))
        const fade = Math.pow(Math.max(0, 1 - d), 1.4) * Math.min(1, d * 10)
        // fine up-down streaks inside the beam
        const streak = 0.6 + 0.4 * Math.sin(c * 2.3 + b.ph * 5 + time * 0.8)
        sum += g * fade * streak * b.flick
      }
      return sum
    }

    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * lineH
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c
        const k = kind[i]
        bucket[i] = -1
        if (k === OUT) continue
        if (k === SURFACE) {
          // which layer of the surface this cell is in
          const bi = Math.min(bands.length - 1, Math.floor(T[i] * bands.length))
          const band = bands[bi]
          // broken dash runs that slide sideways (each layer its own way)
          const run = Math.floor(c / dash + band.shift * 13 + time * S.drift * band.dir)
          if (hash(run, bi, 3) < S.surfaceGaps) continue
          const h = wave(U[i], T[i] + band.shift, time)
          const f = (h + 1) / 2
          if (h > S.glintAt && hash(c, r, Math.floor(time * 4)) > 0.25) {
            put(i, L_GLINT, 0.65 + 0.35 * f, surfLetters.charCodeAt(surfLetters.length - 1))
            continue
          }
          const b = S.surfaceBright * band.mul * (0.15 + 0.85 * f * f) * (1 - 0.35 * T[i])
          put(i, L_SURF, b, surfLetters.charCodeAt(Math.min(surfLetters.length - 1, Math.floor(f * surfLetters.length))))
        } else if (k === WATER) {
          if (y > FLOOR_Y + lineH) continue
          const bb = beamAt((c + 0.5) * cellW, y, c) * S.beamBright
          // dim layers just under the surface (one per text row, more broken lower down)
          const rr = (y - surfBack) / underH
          let ub = 0, uch = 32
          if (rr >= 0 && rr < 1) {
            const run = Math.floor(c / dash + hash(r, 1, 5) * 50 + time * S.drift * (r % 2 ? 1 : -1))
            if (hash(run, r, 6) > 0.25 + 0.5 * rr) {
              const h = wave(c / cols, 0.3 + rr * 0.5, time)
              const f = (h + 1) / 2
              ub = S.underBright * (0.3 + 0.7 * hash(r, 0, S.seed)) * Math.pow(1 - rr, 1.5) * (0.3 + 0.7 * f)
              uch = surfLetters.charCodeAt(Math.min(surfLetters.length - 1, Math.floor(f * surfLetters.length)))
            }
          }
          if (ub > bb) put(i, L_SURF, ub, uch)
          else put(i, L_BEAM, bb, beamLetters.charCodeAt(Math.min(beamLetters.length - 1, Math.floor(clamp01(bb * 1.6) * beamLetters.length))))
        } // FLOOR: drawn by the pebble grid
      }
    }

    // pebbles: brightness now (light pattern on the top ones)
    for (let i = 0; i < fBucket.length; i++) {
      fBucket[i] = -1
      if (!fCh[i]) continue
      fOut[i] = fCh[i]
      const cs = fUp[i] > 0 ? caustic(fU[i], fT[i], time) * S.caustics * fUp[i] * (0.4 + fBase[i]) : 0
      const lv = level(clamp01(fBase[i] * S.floorBright + cs))
      if (lv) fBucket[i] = L_FLOOR * (LEVELS + 1) + lv
    }

    // decor objects (stones, plants, moss), then hide the pebbles behind the stones
    solid.fill(0)
    solidT.fill(9)
    paintDecor(grid, items(), time, 'still')
    for (let r = 0; r < fRows; r++) {
      const mr = Math.floor(((r + 0.5) * fLineH) / lineH)
      if (mr >= rows) break
      for (let c = 0; c < fCols; c++) {
        const i = r * fCols + c
        if (fBucket[i] < 0 || Math.floor(fBucket[i] / (LEVELS + 1)) !== L_FLOOR) continue
        if (solid[mr * cols + Math.floor(((c + 0.5) * fCellW) / cellW)]) fBucket[i] = -1
      }
    }

    // draw: one text line per (row, colour, brightness); pebbles first, the rest over them
    ctx.clearRect(0, 0, W, H)
    // water colour per band (letters use it so they never get darker than the water)
    updateWater()
    // (the water colour itself is NOT drawn here: it is its own layer at the very back of the
    // page, see startWaterLayer; nothing of the tank is under it)
    if (S.waterAlpha > 0) {
      // stones / wood stay solid: their cells get a dark back (row by row, in runs)
      ctx.fillStyle = S.solidBack
      for (let r = 0; r < rows; r++) {
        let start = -1
        for (let c = 0; c <= cols; c++) {
          const on = c < cols && solid[r * cols + c] === 1
          if (on && start < 0) start = c
          else if (!on && start >= 0) {
            ctx.fillRect(start * cellW, r * lineH, (c - start) * cellW, lineH)
            start = -1
          }
        }
      }
    }
    const colors = [S.surfaceColor, S.beamColor, S.floorColor, S.glintColor, ...decorColors()]
    // Speed: each (row, colour, brightness) is drawn as short pieces that start at their first
    // letter (monospace: x = column * cell width); a gap of more than MAX_GAP spaces starts a
    // new piece. Before, every piece started at the left edge = long strings of spaces.
    const MAX_GAP = 6
    const drawGrid = (bk0: Int16Array, chars: Uint16Array, gc: number, gr: number, lh: number, size: number, cw: number) => {
      ctx.font = `${size}px ${font}`
      const seen = new Set<number>()
      const piece: number[] = []
      for (let r = 0; r < gr; r++) {
        seen.clear()
        const o = r * gc
        for (let c = 0; c < gc; c++) if (bk0[o + c] >= 0) seen.add(bk0[o + c])
        for (const bk of seen) {
          const ly = Math.floor(bk / (LEVELS + 1)), lv = (bk % (LEVELS + 1)) / LEVELS
          if (isLight(ly)) {
            ctx.fillStyle = colors[ly]
            ctx.globalAlpha = lv
          } else {
            ctx.fillStyle = dimColor(colors[ly], lv, waterAt((r + 0.5) * lh)) // solid: water stays behind
            ctx.globalAlpha = 1
          }
          let c = 0
          while (c < gc) {
            while (c < gc && bk0[o + c] !== bk) c++
            if (c >= gc) break
            const start = c
            let end = c, gap = 0
            for (; c < gc; c++) {
              if (bk0[o + c] === bk) {
                end = c
                gap = 0
              } else if (++gap > MAX_GAP) break
            }
            piece.length = 0
            for (let j = start; j <= end; j++) piece.push(bk0[o + j] === bk ? chars[o + j] : 32)
            ctx.fillText(String.fromCharCode(...piece), start * cw, r * lh)
          }
        }
      }
    }
    drawGrid(fBucket, fOut, fCols, fRows, fLineH, S.pebbleFont, fCellW)
    drawGrid(bucket, out, cols, rows, lineH, S.fontSize, cellW)

    // glow of the lit moss line on stones / wood (like the leaves): small copy, stretched up, added as light
    const litGlow = decorGlow()[D_MOSS_LIT]
    if (litGlow > 0) {
      const litLayer = L_DECOR + D_MOSS_LIT
      lx2.save()
      lx2.setTransform(1, 0, 0, 1, 0, 0)
      lx2.clearRect(0, 0, litCv.width, litCv.height)
      lx2.restore()
      lx2.font = `${S.fontSize}px ${font}`
      lx2.fillStyle = DECOR.mossLit
      let any = false
      for (let i = 0; i < bucket.length; i++) {
        const bk = bucket[i]
        if (bk < 0 || Math.floor(bk / (LEVELS + 1)) !== litLayer) continue
        any = true
        lx2.globalAlpha = (bk % (LEVELS + 1)) / LEVELS
        lx2.fillText(String.fromCharCode(out[i]), (i % cols) * cellW, Math.floor(i / cols) * lineH)
      }
      lx2.globalAlpha = 1
      if (any) {
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        ctx.globalAlpha = Math.min(1, litGlow / 6)
        ctx.drawImage(litCv, -2, -2, W + 4, H + 4)
        // strong glow: a second, wider pass
        if (litGlow > 6) {
          ctx.globalAlpha = Math.min(1, (litGlow - 6) / 6)
          ctx.drawImage(litCv, -6, -6, W + 12, H + 12)
        }
        ctx.restore()
      }
    }

    // thin glass edges
    ctx.globalAlpha = S.glassAlpha
    ctx.strokeStyle = S.glassColor
    ctx.lineWidth = 1
    const k = scaleAt(1)
    const bL = vx + (L - vx) * k, bR = vx + (R - vx) * k
    const bT = vy + (TOP - vy) * k, bB = vy + (BOT - vy) * k
    ctx.beginPath()
    ctx.rect(L + 0.5, TOP + 0.5, R - L - 1, BOT - TOP - 1) // front glass
    ctx.rect(bL + 0.5, bT + 0.5, bR - bL - 1, bB - bT - 1) // back wall
    ctx.moveTo(L, TOP); ctx.lineTo(bL, bT)
    ctx.moveTo(R, TOP); ctx.lineTo(bR, bT)
    ctx.moveTo(L, BOT); ctx.lineTo(bL, bB)
    ctx.moveTo(R, BOT); ctx.lineTo(bR, bB)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  /** plants: background picture + the plant letters at their exact spots + soft glow */
  const plantFrame = (time: number) => {
    for (const i of used) occ[i] = -1
    used.length = 0
    nP = 0
    paintDecor(grid, items(), time, 'plants')
    if (host.onDepth) {
      // nearest decor per cell: stones / wood (solid) + the plant letters
      for (let i = 0; i < depthD.length; i++) depthD[i] = solidT[i] < 2 ? Math.round(solidT[i] * 250) : NO_DECOR
      for (const i of used) {
        const v = Math.round(pD[occ[i]] * 250)
        if (v < depthD[i]) depthD[i] = v
      }
      host.onDepth({ d: depthD, cols, rows, cellW, lineH, W, H })
    }
    ctx.clearRect(0, 0, W, H) // the background is the layer under this canvas
    if (!nP) return
    // same style together: sort the letters by colour + brightness
    const order = Array.from({ length: nP }, (_, k) => k).sort((p, q) => pK[p] - pK[q])
    const colors = [S.surfaceColor, S.beamColor, S.floorColor, S.glintColor, ...decorColors()]
    const glowPx = decorGlow()
    const ox = cellW / 2, oy = lineH / 2
    const draw = (c2: Ctx2D, glowOnly: boolean) => {
      c2.font = `${S.fontSize}px ${font}`
      let last = -1
      let extra = 0
      let curCol = '#000', curA = 1, lastBand = -1
      for (const k of order) {
        const bk = pK[k]
        if (glowOnly && bk % (LEVELS + 1) < 6) continue // only the brighter letters glow (less work)
        if (bk !== last) {
          last = bk
          const layer = Math.floor(bk / (LEVELS + 1))
          const a2 = (bk % (LEVELS + 1)) / LEVELS
          curCol = colors[layer]
          curA = a2
          lastBand = -1
          // glow = light (alpha); the letter itself = solid (set per water band below)
          if (glowOnly) c2.fillStyle = colors[layer]
          extra = glowOnly ? Math.max(0, Math.min(2, (glowPx[layer - L_DECOR] || 0) / 6 - 1)) * a2 : 0
          c2.globalAlpha = glowOnly ? a2 * Math.min(1, (glowPx[layer - L_DECOR] || 0) / 6) : 1
        }
        if (!glowOnly) {
          // solid letter: darkened, but never darker than the water at its height
          const band = waterBand(pY[k])
          if (band !== lastBand) {
            lastBand = band
            c2.fillStyle = dimColor(curCol, curA, waterRgb[band])
          }
        }
        c2.fillText(String.fromCharCode(pC[k]), pX[k] - ox, pY[k] - oy)
        // stronger glow than full: the letter again on the glow layer (up to 3x)
        if (extra > 0) {
          const before = c2.globalAlpha
          for (let e = extra; e > 0; e -= 1) {
            c2.globalAlpha = Math.min(1, e)
            c2.fillText(String.fromCharCode(pC[k]), pX[k] - ox, pY[k] - oy)
          }
          c2.globalAlpha = before
        }
      }
      c2.globalAlpha = 1
    }
    // glow: the plants drawn small, then stretched back up = soft blur, added as light
    if (DECOR.plantGlow > 0) {
      gx.save()
      gx.setTransform(1, 0, 0, 1, 0, 0)
      gx.clearRect(0, 0, glowCv.width, glowCv.height)
      gx.restore()
      draw(gx, true)
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = Math.min(1, DECOR.plantGlow / 8)
      ctx.drawImage(glowCv, -2, -2, W + 4, H + 4)
      ctx.restore()
    }
    draw(ctx, false)
  }

  let raf = 0
  let lastDraw = -1e9
  let lastBg = -1e9
  const t0 = performance.now()
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    if (now - lastDraw < 1000 / Math.max(1, S.plantFps) - 1) return
    lastDraw = now
    const sz = host.size()
    if (sz.W <= 0 || sz.H <= 0) return
    if (shapeKey() !== key) build()
    const time = (now - t0) / 1000
    if (now - lastBg >= 1000 / Math.max(1, S.fps) - 1) {
      lastBg = now
      bgFrame(time)
    }
    plantFrame(time)
  }
  const offResize = host.onResize(() => {
    key = '' // rebuild on the next frame
  })
  raf = requestAnimationFrame(loop)
  return () => {
    cancelAnimationFrame(raf)
    offResize()
    host.cleanup?.()
  }
}
