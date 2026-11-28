// TANK VIEW — the 3D box of the aquarium, drawn in letters BEHIND the fish:
//   - water surface at the top (seen from below): LAYERS of broken dash lines, each
//     with its own brightness, white glints on the wave tops, and dim layers under it
//   - light beams coming down from the surface, slowly swaying
//   - floor: round pebbles lying over each other (bright on top, dark below), on the
//     floor surface and stacked in rows behind the front glass (upper rows brighter)
//   - moving light patterns on the pebbles (caustics)
//   - thin glass edges of the box
// Settings: TANKVIEW below (final values: src/ascii/final.json, key "tankview").
// The box is a simple perspective: the front glass is the canvas, the back wall is
// a smaller copy of it around the eye point (horizon).

import { applyFinal } from '../tune'

export const TANKVIEW = {
  fontSize: 5, // letter size (small = quiet background, the fish stand out)
  lineHeight: 1.15,
  fps: 30, // frames per second (lower = less work)
  // ---- box ----
  margin: 0.015, // empty space left / right of the glass (part of the width)
  topY: 0.04, // front glass top (part of the height)
  bottomY: 0.97, // front glass bottom
  backScale: 0.86, // back wall size compared to the front glass (smaller = deeper)
  horizon: 0.45, // eye height (0 = top, 1 = bottom): more surface above, more floor below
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
  floorColor: '#a2a89c',
  pebbleLetters: '.:;=oO0@', // dark -> bright
  floorBright: 0.9,
  pebbleSize: 0.012, // pebble width, part of the tank width
  pebbleFlat: 0.55, // height / width of a pebble on the floor surface
  pebbles: 1.3, // how many (1 = about covered, more = more on top of each other)
  bedHeight: 0.06, // gravel seen through the front glass (part of the height)
  bedLayers: 3, // rows of pebbles in it (upper rows are brighter)
  caustics: 0.8, // moving light pattern on the pebbles / stones
  causticSize: 1,
  // ---- stones ----
  rockColor: '#8e918c',
  rockLetters: '.,:;=+xX#%@',
  rocks: 0, // 0 for now (the user adds stones later)
  rockSize: 0.08, // width, part of the tank width
  rockHeight: 0.85, // height compared to the width
  rockLight: 0.8,
  rockLumps: 0.18, // how bumpy the outline is
  seed: 7, // another number = other pebble / stone / beam places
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

// ---- small helpers ----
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
const OUT = 0, WATER = 1, SURFACE = 2, FLOOR = 3, ROCK = 4
// layers (colour) for drawing
const L_SURF = 0, L_BEAM = 1, L_FLOOR = 2, L_ROCK = 3, L_GLINT = 4
const LEVELS = 10

type Rock = { u: number; t: number; r: number; h: number; seed: number }
type Beam = { u: number; t: number; slant: number; phase: number; speed: number; width: number }
type Band = { mul: number; shift: number; dir: number }

/** Runs the tank view on a canvas (sized by CSS). Returns stop(). */
export function startTankView(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const S = TANKVIEW
  const font = getComputedStyle(canvas).fontFamily || 'monospace'
  let W = 0, H = 0, cols = 0, rows = 0, cellW = 6, lineH = 8
  let key = ''
  // per cell (static, rebuilt when the size or a shape setting changes)
  let kind = new Uint8Array(0)
  let U = new Float32Array(0) // across the tank 0..1
  let T = new Float32Array(0) // depth 0 (front) .. 1 (back)
  let base = new Float32Array(0) // fixed brightness (pebbles / stones)
  let top = new Float32Array(0) // how much a cell faces up (gets caustics)
  let ch = new Uint16Array(0) // fixed letter (pebbles / stones)
  // per cell (each frame)
  let bucket = new Int16Array(0)
  let out = new Uint16Array(0)
  let beams: Beam[] = []
  let bands: Band[] = []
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
      S.pebbleSize, S.pebbleFlat, S.pebbles, S.bedHeight, S.bedLayers, S.rockLetters, S.rocks, S.rockSize,
      S.rockHeight, S.rockLight, S.rockLumps, S.seed, S.beams, S.beamWidth, S.beamSlant, S.surfaceBands,
      document.fonts?.status, W, H].join('|')

  /** one pebble: an oval, bright on top, dark below; covers what is under it */
  const stamp = (px: number, py: number, rx: number, ry: number, mul: number, up: number, u: number, t: number, seed: number) => {
    const letters = S.pebbleLetters || 'o'
    const c0 = Math.max(0, Math.floor((px - rx) / cellW)), c1 = Math.min(cols, Math.ceil((px + rx) / cellW))
    const r0 = Math.max(0, Math.floor((py - ry) / lineH)), r1 = Math.min(rows, Math.ceil((py + ry) / lineH))
    for (let r = r0; r < r1; r++)
      for (let c = c0; c < c1; c++) {
        const i = r * cols + c
        if (kind[i] === OUT || kind[i] === SURFACE) continue
        const x = (c + 0.5) * cellW, y = (r + 0.5) * lineH
        if (y > BOT) continue
        const nx = (x - px) / rx, ny = (py - y) / ry // ny > 0 = upper half
        const d2 = nx * nx + ny * ny
        if (d2 > 1) continue
        const nz = Math.sqrt(1 - d2)
        // light from above: the top of each pebble is bright, the bottom dark
        const lam = clamp01(0.55 * ny + 0.7 * nz)
        // dark edge: each pebble stands apart from the ones under it
        const rim = d2 > 0.6 ? 0.4 : 1
        const b = clamp01(mul * rim * (0.1 + 0.9 * lam) * (0.8 + 0.4 * hash(c, r, seed)))
        kind[i] = FLOOR
        base[i] = b
        top[i] = up * clamp01(0.4 + 0.6 * ny)
        U[i] = u
        T[i] = t
        ch[i] = letters.charCodeAt(Math.min(letters.length - 1, Math.floor(b * letters.length)))
      }
  }

  const build = () => {
    W = canvas.clientWidth
    H = canvas.clientHeight
    const dpr = window.devicePixelRatio || 1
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
    base = new Float32Array(n)
    top = new Float32Array(n)
    ch = new Uint16Array(n)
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

    // 2) pebbles on the floor surface: far ones first, near ones lie over them
    const prand = rng(S.seed * 7919 + 3)
    const tw = R - L
    const nu = Math.max(4, Math.round((1 / (S.pebbleSize * 2)) * S.pebbles))
    const bandPx = Math.max(1, FLOOR_Y - floorBack)
    const nt = Math.max(2, Math.round((bandPx / (lineH * 0.9)) * S.pebbles))
    const list: { u: number; t: number; size: number }[] = []
    for (let j = 0; j < nt; j++)
      for (let i = 0; i < nu; i++) list.push({ u: (i + prand()) / nu, t: (j + prand()) / nt, size: 0.6 + prand() * 0.8 })
    list.sort((p, q) => q.t - p.t)
    for (const pb of list) {
      const p = proj(L + pb.u * tw, FLOOR_Y, pb.t)
      const rx = Math.max(cellW * 0.8, S.pebbleSize * pb.size * tw * p.s)
      const ry = Math.max(lineH * 0.55, rx * S.pebbleFlat)
      stamp(p.x, p.y, rx, ry, 1 - 0.35 * pb.t, 1, pb.u, pb.t, pb.u * 99)
    }

    // 3) pebbles stacked behind the front glass: bottom row first, upper rows lie on
    //    top of it and are brighter
    const layers = Math.max(1, Math.round(S.bedLayers))
    const layerH = (BOT - FLOOR_Y) / layers
    for (let j = 0; j < layers; j++) {
      const cy = BOT - (j + 0.5) * layerH
      const mul = 0.3 + 0.7 * Math.pow((j + 1) / layers, 1.2)
      let x = L - prand() * 10
      while (x < R + 10) {
        const ry = Math.max(lineH * 0.55, layerH * (0.6 + prand() * 0.4))
        const rx = Math.max(cellW, ry * (1.3 + prand() * 0.8))
        stamp(x, cy + (prand() - 0.5) * layerH * 0.5, rx, ry, mul, j === layers - 1 ? 0.6 : 0.15, (x - L) / tw, 0, j * 13 + x)
        x += rx * (1.3 + prand() * 0.6)
      }
    }

    // 4) stones: far ones first, near ones cover them
    const rand = rng(S.seed * 9973 + 1)
    const rocks: Rock[] = []
    for (let j = 0; j < S.rocks; j++)
      rocks.push({ u: 0.06 + rand() * 0.88, t: 0.12 + rand() * 0.8, r: S.rockSize * (0.6 + rand() * 0.8), h: S.rockHeight * (0.7 + rand() * 0.6), seed: rand() * 100 })
    rocks.sort((p, q) => q.t - p.t)
    const letters = S.rockLetters || '#'
    const lx = -0.45, ly = 0.8, lz = 0.4
    const ll = Math.hypot(lx, ly, lz)
    for (const rk of rocks) {
      const p = proj(L + rk.u * tw, FLOOR_Y, rk.t)
      const rx = rk.r * tw * p.s
      const ry = rx * rk.h
      const c0 = Math.max(0, Math.floor((p.x - rx * 1.3) / cellW)), c1 = Math.min(cols, Math.ceil((p.x + rx * 1.3) / cellW))
      const r0 = Math.max(0, Math.floor((p.y - ry * 1.3) / lineH)), r1 = Math.min(rows, Math.ceil((p.y + ry * 0.2) / lineH))
      for (let r = r0; r < r1; r++)
        for (let c = c0; c < c1; c++) {
          const i = r * cols + c
          if (kind[i] === OUT || kind[i] === SURFACE) continue
          const nx = ((c + 0.5) * cellW - p.x) / rx
          const ny = (p.y - (r + 0.5) * lineH) / ry
          if (ny < -0.1) continue
          // bumpy outline: radius changes with the angle
          const ang = Math.atan2(ny, nx)
          const lump = 1 + S.rockLumps * (Math.sin(ang * 3 + rk.seed) * 0.6 + Math.sin(ang * 7 + rk.seed * 2) * 0.4)
          const d = Math.hypot(nx, Math.max(0, ny)) / lump
          if (d > 1) continue
          const nz = Math.sqrt(Math.max(0, 1 - d * d))
          const lam = Math.max(0, (nx * lx + ny * ly + nz * lz) / ll)
          // rough surface + dark rim (looks round)
          const grain = hash(c, r, rk.seed) * 0.35 - 0.15
          let b = (0.18 + lam * S.rockLight + grain) * (0.55 + 0.45 * nz)
          b *= 1 - 0.35 * rk.t
          b = clamp01(b)
          kind[i] = ROCK
          base[i] = b
          top[i] = clamp01(ny * 1.2) * nz
          U[i] = rk.u + nx * rk.r
          T[i] = rk.t
          ch[i] = letters.charCodeAt(Math.min(letters.length - 1, Math.floor(b * letters.length)))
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
  const put = (i: number, layer: number, b: number, code: number) => {
    const lv = level(b)
    if (!lv || code === 32) return
    bucket[i] = layer * (LEVELS + 1) + lv
    out[i] = code
  }

  const frame = (time: number) => {
    if (shapeKey() !== key) build()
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
        } else if (k === FLOOR) {
          if (!ch[i]) continue // gap between pebbles
          const cs = top[i] > 0 ? caustic(U[i], T[i], time) * S.caustics * top[i] * (0.3 + base[i]) : 0
          const b = clamp01(base[i] * S.floorBright + cs + beamAt((c + 0.5) * cellW, y, c) * S.beamBright * 0.3 * top[i])
          put(i, L_FLOOR, b, ch[i])
        } else {
          const cs = top[i] > 0 ? caustic(U[i], T[i], time) * S.caustics * top[i] : 0
          put(i, L_ROCK, clamp01(base[i] + cs), ch[i])
        }
      }
    }

    // draw: one text line per (row, colour, brightness)
    ctx.clearRect(0, 0, W, H)
    ctx.font = `${S.fontSize}px ${font}`
    const colors = [S.surfaceColor, S.beamColor, S.floorColor, S.rockColor, S.glintColor]
    const seen = new Set<number>()
    const line: number[] = new Array(cols)
    for (let r = 0; r < rows; r++) {
      seen.clear()
      const o = r * cols
      for (let c = 0; c < cols; c++) if (bucket[o + c] >= 0) seen.add(bucket[o + c])
      for (const bk of seen) {
        let last = -1
        for (let c = 0; c < cols; c++) {
          if (bucket[o + c] === bk) {
            line[c] = out[o + c]
            last = c
          } else line[c] = 32
        }
        ctx.fillStyle = colors[Math.floor(bk / (LEVELS + 1))]
        ctx.globalAlpha = (bk % (LEVELS + 1)) / LEVELS
        ctx.fillText(String.fromCharCode(...line.slice(0, last + 1)), 0, r * lineH)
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

  let raf = 0
  let lastDraw = -1e9
  const t0 = performance.now()
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    if (now - lastDraw < 1000 / Math.max(1, S.fps)) return
    lastDraw = now
    if (canvas.clientWidth > 0 && canvas.clientHeight > 0) frame((now - t0) / 1000)
  }
  const ro = new ResizeObserver(() => {
    key = '' // rebuild on the next frame
  })
  ro.observe(canvas)
  raf = requestAnimationFrame(loop)
  return () => {
    cancelAnimationFrame(raf)
    ro.disconnect()
  }
}
