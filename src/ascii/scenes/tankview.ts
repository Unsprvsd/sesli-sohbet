// TANK VIEW — the 3D box of the aquarium, drawn in letters BEHIND the fish:
//   - water surface at the top (seen from below): moving ripples of dashes
//   - light beams coming down from the surface, slowly swaying
//   - floor: gravel (small letters, smaller + darker far away) + a few big stones
//   - moving light patterns on the floor and on top of the stones (caustics)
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
  surfaceColor: '#d6eee6',
  surfaceLetters: ' _-~=', // from low to high wave (space = gap)
  surfaceBright: 0.8,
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
  // ---- floor ----
  floorColor: '#a2a89c',
  gravelNear: 'oO0o@', // gravel letters near the glass
  gravelFar: '.,:o°', // gravel letters far away
  floorBright: 0.45,
  floorGaps: 0.15, // part of the floor cells left empty
  caustics: 0.8, // moving light pattern on the floor / stones
  causticSize: 1,
  // ---- stones ----
  rockColor: '#8e918c',
  rockLetters: '.,:;=+xX#%@',
  rocks: 0, // 0 for now (the user adds stones later)
  rockSize: 0.08, // width, part of the tank width
  rockHeight: 0.85, // height compared to the width
  rockLight: 0.8,
  rockLumps: 0.18, // how bumpy the outline is
  seed: 7, // another number = other stone / beam places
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
const L_SURF = 0, L_BEAM = 1, L_FLOOR = 2, L_ROCK = 3
const LEVELS = 10

type Rock = { u: number; t: number; r: number; h: number; seed: number }
type Beam = { u: number; t: number; slant: number; phase: number; speed: number; width: number }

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
  let base = new Float32Array(0) // fixed brightness (floor / stones)
  let top = new Float32Array(0) // how much a stone cell faces up (gets caustics)
  let ch = new Uint16Array(0) // fixed letter (floor / stones)
  // per cell (each frame)
  let bucket = new Int16Array(0)
  let out = new Uint16Array(0)
  let beams: Beam[] = []
  // box in px
  let L = 0, R = 0, TOP = 0, BOT = 0, vx = 0, vy = 0, a = 0

  const scaleAt = (t: number) => 1 / (1 + a * t)
  /** point on the front glass (X, Y) pushed back to depth t -> screen */
  const proj = (X: number, Y: number, t: number) => {
    const s = scaleAt(t)
    return { x: vx + (X - vx) * s, y: vy + (Y - vy) * s, s }
  }

  const shapeKey = () =>
    [S.fontSize, S.lineHeight, S.margin, S.topY, S.bottomY, S.backScale, S.horizon, S.gravelNear, S.gravelFar,
      S.floorGaps, S.rockLetters, S.rocks, S.rockSize, S.rockHeight, S.rockLight, S.rockLumps, S.seed, S.beams,
      S.beamWidth, S.beamSlant, document.fonts?.status, W, H].join('|')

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
    vx = W / 2
    vy = S.horizon * H
    a = 1 / Math.max(0.2, Math.min(0.99, S.backScale)) - 1
    const k = scaleAt(1)
    const surfBack = vy + (TOP - vy) * k
    const floorBack = vy + (BOT - vy) * k
    const near = S.gravelNear || 'o'
    const far = S.gravelFar || '.'

    // 1) water, surface, floor
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * lineH
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c
        const x = (c + 0.5) * cellW
        if (x < L || x > R || y < TOP || y > BOT) continue
        let plane = 0
        if (y < surfBack) plane = TOP
        else if (y > floorBack) plane = BOT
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
        const u = (X - L) / (R - L)
        const t = clamp01((1 / s - 1) / a)
        U[i] = u
        T[i] = t
        if (plane === TOP) {
          kind[i] = SURFACE
          continue
        }
        kind[i] = FLOOR
        const h1 = hash(c, r, 1), h2 = hash(c, r, 2), h3 = hash(c, r, 3)
        // far away: more gaps, smaller letters, darker
        if (h1 < S.floorGaps + t * 0.25) {
          kind[i] = WATER
          continue
        }
        const set = h2 < 1 - t ? near : far
        ch[i] = set.charCodeAt(Math.floor(h3 * set.length))
        base[i] = (0.35 + 0.65 * hash(c, r, 4)) * (1 - 0.55 * t)
      }
    }

    // 2) stones: far ones first, near ones cover them
    const rand = rng(S.seed * 9973 + 1)
    const rocks: Rock[] = []
    for (let j = 0; j < S.rocks; j++)
      rocks.push({ u: 0.06 + rand() * 0.88, t: 0.12 + rand() * 0.8, r: S.rockSize * (0.6 + rand() * 0.8), h: S.rockHeight * (0.7 + rand() * 0.6), seed: rand() * 100 })
    rocks.sort((p, q) => q.t - p.t)
    const letters = S.rockLetters || '#'
    const lx = -0.45, ly = 0.8, lz = 0.4
    const ll = Math.hypot(lx, ly, lz)
    for (const rk of rocks) {
      const p = proj(L + rk.u * (R - L), BOT, rk.t)
      const rx = rk.r * (R - L) * p.s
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

    // 3) light beams: start points on the surface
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

  const frame = (time: number) => {
    if (shapeKey() !== key) build()
    const surfLetters = S.surfaceLetters || '-'
    const beamLetters = S.beamLetters || '.'
    // beams now: screen line + width
    const floorBack = vy + (BOT - vy) * scaleAt(1)
    const bs = beams.map((b) => {
      const p = proj(L + b.u * (R - L), TOP, b.t)
      const w = S.beamWidth * (R - L) * p.s * b.width
      const sway = Math.sin(time * S.beamSpeed * b.speed + b.phase) * S.beamSway * w * 3
      const yEnd = vy + (BOT - vy) * p.s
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
          const h = wave(U[i], T[i], time)
          const f = (h + 1) / 2
          const li = Math.min(surfLetters.length - 1, Math.floor(f * surfLetters.length))
          const code = surfLetters.charCodeAt(li)
          if (code === 32) continue
          const b = S.surfaceBright * (0.25 + 0.75 * f * f) * (1 - 0.45 * T[i])
          const lv = level(b)
          if (!lv) continue
          bucket[i] = L_SURF * (LEVELS + 1) + lv
          out[i] = code
        } else if (k === WATER) {
          if (y > floorBack + lineH) continue
          const b = beamAt((c + 0.5) * cellW, y, c) * S.beamBright
          const lv = level(b)
          if (!lv) continue
          bucket[i] = L_BEAM * (LEVELS + 1) + lv
          out[i] = beamLetters.charCodeAt(Math.min(beamLetters.length - 1, Math.floor(clamp01(b * 1.6) * beamLetters.length)))
        } else if (k === FLOOR) {
          const cs = caustic(U[i], T[i], time) * S.caustics * (1 - 0.5 * T[i])
          const b = clamp01(base[i] * S.floorBright + cs + beamAt((c + 0.5) * cellW, y, c) * S.beamBright * 0.5)
          const lv = level(b)
          if (!lv) continue
          bucket[i] = L_FLOOR * (LEVELS + 1) + lv
          out[i] = ch[i]
        } else {
          const cs = top[i] > 0 ? caustic(U[i], T[i], time) * S.caustics * top[i] : 0
          const b = clamp01(base[i] + cs)
          const lv = level(b)
          if (!lv) continue
          bucket[i] = L_ROCK * (LEVELS + 1) + lv
          out[i] = ch[i]
        }
      }
    }

    // draw: one text line per (row, colour, brightness)
    ctx.clearRect(0, 0, W, H)
    ctx.font = `${S.fontSize}px ${font}`
    const colors = [S.surfaceColor, S.beamColor, S.floorColor, S.rockColor]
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
