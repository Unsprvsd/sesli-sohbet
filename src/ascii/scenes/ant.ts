// ANT — one ant, side view, close up: how it is drawn and how it walks (studio study for the
// ant farm, vault/Decisions/055). Body = ellipsoids (gaster, petiole node, mesosoma, head) and
// capsules (legs, antennae, jaws), lit by one light in the nest's "lines" look: outline letters
// + shaded letters inside. Near legs bright, far legs dimmer (depth).
// Legs move by a GAIT: every leg has a phase in the step cycle; stance = foot planted on the
// ground while the body moves over it, swing = foot lifted and brought forward.
//   tripod   = 3 legs at a time (L1 R2 L3 | R1 L2 R3), the normal ant walk
//   tetrapod = 4 feet down at a time (3 groups of 2)
//   wave     = one leg after another, back to front (slow, very steady)
// Below the ant: the step chart (which feet are down, over time) + a top view with the support
// shape of the planted feet. Settings: ANT (final values: src/ascii/final.json "ant").

import { applyFinal } from '../tune'
import { edgeChar, hash } from './antShared'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'

export const ANT = {
  mode: 'walk', // walk | run | idle | carry | ceiling
  gait: 'tripod', // tripod | tetrapod | wave
  speed: 0.3, // body lengths / s
  slow: 1, // time scale (0.2 = slow motion)
  stride: 0.3, // body lengths
  lift: 0.06, // step height (body lengths)
  bob: 0.01, // body up / down per step (body lengths)
  antennaSweep: 0.3, // rad
  antennaSpeed: 1.6, // sweeps / s
  turnTime: 1.4, // s for a full turn around
  tilt: 0.18, // view from a little above: far parts show higher
  size: 0.42, // body length (part of the stage width)
  style: 'shape', // 'shape' = letters picked by shape like the spider (strokes -> / \\ | _ ' ,), 'shaded' = lit letter fill
  fontSize: 9, // letter size in this study
  nestFontSize: 6, // letter size of the ants in the nest
  letters: LETTER_SETS.symbols, // shape style: letters it may use
  contrast: 1.8, // shape style: sharper letter edges
  minInk: 0.06, // shape style: less ink than this = empty cell
  legInk: 0.8, // shape style: leg brightness (lower = thinner letters)
  legThin: 0.4, // shape style: leg + antenna thickness (1 = full 3D thickness)
  bodyInk: 0.85, // shape style: body brightness
  lightFrom: 135, // degrees: 135 = top left
  body: '#e8dccb',
  farDim: 0.45, // far-side legs + antenna
  shine: 0.6, // white highlight letters
  crystal: '#bff3ff',
  diagram: true,
}
applyFinal(ANT, 'ant')

// legs: index 0..2 = L1 L2 L3 (near side), 3..5 = R1 R2 R3 (far side)
const LEG_NAMES = ['L1', 'L2', 'L3', 'R1', 'R2', 'R3']
const GAITS: Record<string, { off: number[]; duty: number }> = {
  tripod: { off: [0, 0.5, 0, 0.5, 0, 0.5], duty: 0.5 },
  tetrapod: { off: [2 / 3, 1 / 3, 0, 1 / 3, 0, 2 / 3], duty: 2 / 3 },
  wave: { off: [2 / 6, 1 / 6, 0, 5 / 6, 4 / 6, 3 / 6], duty: 5 / 6 },
}
// leg build (body lengths, ant facing right, mesosoma centre = 0,0, y down): hip, foot at rest, femur, tibia, tarsus
const HIP = [[0.085, 0.035], [0.02, 0.045], [-0.045, 0.04]]
const REST_X = [0.3, 0.06, -0.27]
const FEMUR = [0.15, 0.15, 0.19]
const TIBIA = [0.17, 0.16, 0.22]
const TARSUS = [0.07, 0.06, 0.08]
const OUT = [1, 0.3, -1] // which way the foot (tarsus) points
const GROUND = 0.2 // feet line below the mesosoma centre
const FOOT_Z = [0.2, 0.26, 0.24] // feet spread out to the side (3D)
const HIP_Z = 0.035

// parts in 3D (body lengths, facing right): x forward, y down, z = towards the viewer (left side)
type Prim = {
  k: 0 | 1 // 0 = ellipsoid (centre a, radii r0 (x), r1 (y), rz (z), tilt rot), 1 = capsule a -> b, radius r0 -> r1
  ax: number; ay: number; az: number; bx: number; by: number; bz: number
  r0: number; r1: number; rz: number; rot: number
  part: number; col?: 'eye' | 'crystal'
}

/** knee for a two-part leg from hip (hx, hy) to ankle (ax, ay): the bend that puts the knee higher */
function knee(hx: number, hy: number, ax: number, ay: number, a: number, b: number): [number, number] {
  const dx = ax - hx, dy = ay - hy
  const d = Math.min(a + b - 1e-4, Math.max(Math.abs(a - b) + 1e-4, Math.hypot(dx, dy)))
  const th = Math.atan2(dy, dx)
  const al = Math.acos(Math.min(1, Math.max(-1, (a * a + d * d - b * b) / (2 * a * d))))
  const k1: [number, number] = [hx + a * Math.cos(th + al), hy + a * Math.sin(th + al)]
  const k2: [number, number] = [hx + a * Math.cos(th - al), hy + a * Math.sin(th - al)]
  return k1[1] < k2[1] ? k1 : k2
}

const ease = (q: number) => q * q * (3 - 2 * q)

/** foot offset along the body (stance: from +s/2 back to -s/2; swing: lifted forward) + lift */
function footOf(phase: number, duty: number, stride: number, lift: number): { rel: number; up: number; down: boolean } {
  const p = ((phase % 1) + 1) % 1
  if (p < duty) return { rel: stride / 2 - (stride * p) / duty, up: 0, down: true }
  const q = (p - duty) / (1 - duty)
  return { rel: -stride / 2 + stride * ease(q), up: lift * Math.sin(Math.PI * q), down: false }
}

/** the ant's parts (3D, body lengths, facing right) for one moment */
function pose(S: typeof ANT, mode: string, phase: number, duty: number, off: number[], stride: number, t: number, moving: boolean): { prims: Prim[]; down: boolean[] } {
  const prims: Prim[] = []
  const E = (ax: number, ay: number, az: number, rx: number, ry: number, rz: number, rot: number, part: number, col?: Prim['col']) =>
    prims.push({ k: 0, ax, ay, az, bx: 0, by: 0, bz: 0, r0: rx, r1: ry, rz, rot, part, col })
  const C = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r0: number, r1: number, part: number, col?: Prim['col']) =>
    prims.push({ k: 1, ax, ay, az, bx, by, bz, r0, r1, rz: 0, rot: 0, part, col })
  const run = mode === 'run'
  const carry = mode === 'carry'
  const bob = moving ? S.bob * Math.cos(phase * Math.PI * 4) : 0.003 * Math.sin(t * 2)
  const sway = moving ? 0.04 * Math.sin(phase * Math.PI * 2) : 0.03 * Math.sin(t * 1.1)
  const by = bob + (run ? -0.01 : 0)

  // legs: each one bends in its own upright plane through hip and foot, knee up
  const down: boolean[] = []
  for (let side = 0; side < 2; side++) {
    const sz = side === 0 ? 1 : -1 // 0 = left legs (towards the viewer at the start)
    for (let j = 0; j < 3; j++) {
      const li = side * 3 + j
      const f = footOf(phase + off[li], duty, moving ? stride : 0, moving ? S.lift : 0)
      down[li] = f.down
      const hx = HIP[j][0], hy = HIP[j][1] + by, hz = sz * HIP_Z
      const fx = REST_X[j] + f.rel, fy = GROUND - f.up, fz = sz * FOOT_Z[j]
      const ax = fx - OUT[j] * TARSUS[j] * 0.7, ay = fy - TARSUS[j] * 0.55, az = fz - sz * TARSUS[j] * 0.35
      const dx = ax - hx, dz = az - hz, hd = Math.hypot(dx, dz) || 1e-6
      const [kh, ky] = knee(0, hy, hd, ay, FEMUR[j], TIBIA[j])
      const kx = hx + (dx / hd) * kh, kz = hz + (dz / hd) * kh
      const part = 10 + li
      C(hx, hy, hz, kx, ky, kz, 0.02, 0.015, part)
      C(kx, ky, kz, ax, ay, az, 0.013, 0.008, part)
      C(ax, ay, az, fx, fy, fz, 0.007, 0.005, part)
    }
  }
  // body: gaster, petiole (waist knob), mesosoma (thorax), neck, head
  E(-0.3, 0.012 + by, 0, 0.19, 0.125, 0.14, -0.18 + sway, 1)
  C(-0.15, 0.012 + by, 0, -0.075, 0.004 + by, 0, 0.016, 0.016, 2)
  E(-0.115, -0.008 + by, 0, 0.03, 0.046, 0.025, 0.1, 2)
  E(-0.065, 0.002 + by, 0, 0.042, 0.044, 0.04, 0, 3)
  E(0.0, -0.01 + by, 0, 0.11, 0.055, 0.05, -0.08, 3)
  E(0.075, -0.02 + by, 0, 0.06, 0.055, 0.052, 0, 3)
  C(0.11, -0.02 + by, 0, 0.16, -0.032 + by, 0, 0.022, 0.022, 4)
  const hb = carry ? -0.02 : moving ? 0.004 * Math.sin(phase * Math.PI * 4) : 0
  const hx = 0.215, hy = -0.035 + by + hb
  E(hx, hy, 0, 0.08, 0.07, 0.068, 0.15 + (carry ? -0.15 : 0), 4)
  for (const sz of [1, -1]) {
    E(hx + 0.008, hy - 0.026, sz * 0.052, 0.02, 0.016, 0.014, 0, 5, 'eye')
    // jaws
    C(hx + 0.06, hy + 0.035, sz * 0.025, hx + 0.105, hy + 0.055, sz * 0.012, 0.012, 0.006, 6)
  }
  if (carry) E(hx + 0.125, hy + 0.05, 0, 0.035, 0.03, 0.03, 0.5, 7, 'crystal')
  // elbowed antennae: long scape up-forward and out, then the bent tip part (funiculus) down-forward
  for (let side = 0; side < 2; side++) {
    const sz = side === 0 ? 1 : -1
    const sw = S.antennaSweep * Math.sin(t * S.antennaSpeed * Math.PI * 2 + (side ? Math.PI : 0))
    const bx = hx + 0.045, byy = hy - 0.045, bz = sz * 0.03
    const a1 = -1.15 + sw * 0.5 + (carry ? 0.2 : 0)
    const ex = bx + 0.16 * Math.cos(a1), ey = byy + 0.16 * Math.sin(a1), ez = bz + sz * 0.05
    const a2 = a1 + 1.75 + sw
    const tx = ex + 0.2 * Math.cos(a2), ty = ey + 0.2 * Math.sin(a2), tz = ez + sz * (0.04 + 0.03 * sw)
    C(bx, byy, bz, ex, ey, ez, 0.009, 0.009, 20 + side)
    C(ex, ey, ez, tx, ty, tz, 0.008, 0.012, 20 + side)
  }
  return { prims, down }
}

const hex = (h: string): [number, number, number] => {
  const v = parseInt(h.replace('#', ''), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
const RAMP = '.:-=+*#%'

/** gait numbers for a mode (shared with the nest's ants) */
export function antGait(mode: string) {
  const g = GAITS[ANT.gait] ?? GAITS.tripod
  const run = mode === 'run'
  return { duty: run ? 0.4 : g.duty, off: run ? GAITS.tripod.off : g.off, stride: ANT.stride * (run ? 1.3 : 1) }
}

// ---- shape letters (like the spider): paint the ant on a hidden canvas, letters picked by shape ----
const hidden = document.createElement('canvas')
const hctx = hidden.getContext('2d', { willReadFrequently: true })!
const matchers = new Map<string, ShapeAscii>()
function matcherFor(font: string, fontSize: number, cw: number, lh: number) {
  const key = [font, fontSize, cw.toFixed(3), lh, ANT.letters, ANT.minInk, document.fonts?.status].join('|')
  let m = matchers.get(key)
  if (!m) {
    if (matchers.size > 6) matchers.clear()
    m = new ShapeAscii(font, fontSize, cw, lh, { chars: ANT.letters, sub: [6, 9], contrast: ANT.contrast, minInk: ANT.minInk })
    matchers.set(key, m)
  }
  m.setContrast(ANT.contrast)
  return m
}
type PP = { k: 0 | 1; ax: number; ay: number; bx: number; by: number; da: number; db: number; r0: number; r1: number; rot: number; col?: 'eye' | 'crystal' }
function shapeLetters(ctx: CanvasRenderingContext2D, o: AntDraw, P: PP[], c0: number, r0: number, cols: number, rows: number, cw: number, lh: number, gx: number, gy: number, L: number) {
  const S = ANT
  const m = matcherFor(o.font, o.fontSize, cw, lh)
  const sx = m.sx, sy = m.sy
  if (hidden.width < cols * sx) hidden.width = cols * sx
  if (hidden.height < rows * sy) hidden.height = rows * sy
  hctx.setTransform(1, 0, 0, 1, 0, 0)
  hctx.fillStyle = '#000'
  hctx.fillRect(0, 0, cols * sx, rows * sy)
  const kx = sx / cw, ky = sy / lh
  hctx.setTransform(kx, 0, 0, ky, -(gx + c0 * cw) * kx, -(gy + r0 * lh) * ky)
  const la = (S.lightFrom * Math.PI) / 180
  const lx = Math.cos(la), ly = -Math.sin(la)
  const inkOf = (d: number) => (d >= -0.02 ? 1 : Math.max(S.farDim, 1 - ((-d - 0.02) / 0.2) * (1 - S.farDim)))
  const grey = (v: number) => { const g = Math.round(255 * Math.max(0, Math.min(1, v))); return `rgb(${g},${g},${g})` }
  const edge = Math.max(0.8, cw * 0.3) // thin black edge: overlapping parts stay apart
  // back to front
  const order = P.map((_, i) => i).sort((a, b) => (P[a].da + P[a].db) - (P[b].da + P[b].db))
  hctx.lineCap = 'round'
  for (const i of order) {
    const p = P[i]
    if (p.col === 'crystal') continue
    const ink = inkOf((p.da + p.db) / 2)
    if (p.k === 0) {
      hctx.beginPath()
      hctx.ellipse(p.ax, p.ay, p.r0, p.r1, p.rot, 0, Math.PI * 2)
      if (p.col === 'eye') { hctx.fillStyle = '#000'; hctx.fill(); continue }
      // lit from the light side: bright spot there, darker at the far edge
      const R = Math.max(p.r0, p.r1)
      const gr = hctx.createRadialGradient(p.ax + lx * p.r0 * 0.45, p.ay + ly * p.r1 * 0.45, 0, p.ax, p.ay, R * 1.1)
      gr.addColorStop(0, grey(ink * S.bodyInk))
      gr.addColorStop(1, grey(ink * S.bodyInk * 0.35))
      hctx.fillStyle = gr
      hctx.fill()
      hctx.strokeStyle = '#000'
      hctx.lineWidth = edge
      hctx.stroke()
    } else {
      const w = Math.max(cw * 0.35, (p.r0 + p.r1) * S.legThin)
      hctx.beginPath()
      hctx.moveTo(p.ax, p.ay)
      hctx.lineTo(p.bx, p.by)
      hctx.strokeStyle = '#000'
      hctx.lineWidth = w + edge * 2
      hctx.stroke()
      hctx.strokeStyle = grey(ink * S.legInk)
      hctx.lineWidth = w
      hctx.stroke()
    }
  }
  const data = hctx.getImageData(0, 0, cols * sx, rows * sy).data
  const txt = m.convert(data, cols, rows)
  const col = hex(S.body)
  txt.forEach((line, y) => {
    if (!line.trim()) return
    const Y = gy + (r0 + y) * lh
    if (o.back) {
      ctx.fillStyle = '#000'
      for (let x = 0; x < line.length; x++) if (line[x] !== ' ') ctx.fillRect(gx + (c0 + x) * cw - 0.5, Y, cw + 1, lh)
    }
    ctx.fillStyle = `rgb(${col.join(',')})`
    ctx.fillText(line, gx + c0 * cw, Y)
  })
  void L
}

export type AntDraw = {
  x: number; y: number // screen point under the ant (on the ground, below the thorax)
  L: number // body length (px)
  yaw: number // 0 = facing right, PI = facing left (turns go through 3D)
  pitch: number // tilt in the screen plane (walking up / down a slope)
  flip?: number // -1 = upside down (ceiling)
  phase: number; t: number; moving: boolean; mode?: string
  font: string; fontSize: number // letters (cell size comes from them)
  gx?: number; gy?: number // letter grid origin
  back?: boolean // black cell behind every ant letter (readable on busy ground)
  clip?: [number, number, number, number]
}

/** draws one 3D ant in letters (the walk study and the nest use this). Returns which feet are down
 *  and where the carried crystal is. Look + gait come from ANT (studio "ant (walk study)"). */
export function drawAnt3D(ctx: CanvasRenderingContext2D, o: AntDraw): { down: boolean[]; crystal: [number, number] | null } {
  const S = ANT
  const mode = o.mode ?? 'walk'
  const { duty, off, stride } = antGait(mode)
  const { prims, down } = pose(S, mode, o.phase, duty, off, stride, o.t, o.moving)
  const shape = S.style !== 'shaded'
  ctx.font = `${o.fontSize}px ${o.font}`
  ctx.textBaseline = 'top'
  const cw = ctx.measureText('M').width || o.fontSize * 0.6
  const lh = shape ? Math.round(o.fontSize * 1.15) : o.fontSize
  const L = o.L, flip = o.flip ?? 1
  const gx = o.gx ?? 0, gy = o.gy ?? 0
  const clip = o.clip ?? [-1e9, -1e9, 1e9, 1e9]
  const cY = Math.cos(o.yaw), sY = Math.sin(o.yaw), cP = Math.cos(o.pitch), sP = Math.sin(o.pitch)
  const minR = 0.5 * Math.max(cw, lh) // thin legs / antennae stay one unbroken letter line
  const proj = (px: number, py: number, pz: number): [number, number, number] => {
    const xr = px * cY - pz * sY, d = px * sY + pz * cY
    const rx = xr * L, ry = flip * (py - GROUND) * L + d * S.tilt * L
    return [o.x + rx * cP - ry * sP, o.y + rx * sP + ry * cP, d]
  }
  const P = prims.map((p) => {
    const [ax, ay, da] = proj(p.ax, p.ay, p.az)
    if (p.k === 0) {
      return { ...p, ax, ay, bx: 0, by: 0, da, db: da, r0: Math.max(0.5, L * Math.hypot(p.r0 * cY, p.rz * sY)), r1: p.r1 * L, dr: Math.hypot(p.r0 * sY, p.rz * cY), rot: p.rot * cY * flip + o.pitch }
    }
    const [bx, by, db] = proj(p.bx, p.by, p.bz)
    return { ...p, ax, ay, bx, by, da, db, r0: Math.max(minR, p.r0 * L), r1: Math.max(minR, p.r1 * L), dr: 0 }
  })
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  const box = P.map((p) => {
    const r = Math.max(p.r0, p.r1)
    const b = p.k === 0
      ? [p.ax - r, p.ay - r, p.ax + r, p.ay + r]
      : [Math.min(p.ax, p.bx) - r, Math.min(p.ay, p.by) - r, Math.max(p.ax, p.bx) + r, Math.max(p.ay, p.by) + r]
    x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3])
    return b
  })
  x0 = Math.max(x0, clip[0]); y0 = Math.max(y0, clip[1]); x1 = Math.min(x1, clip[2]); y1 = Math.min(y1, clip[3])
  const cr = P.find((p) => p.col === 'crystal')
  const crystal: [number, number] | null = cr ? [cr.ax, cr.ay] : null
  if (x1 <= x0 || y1 <= y0) return { down, crystal }
  const c0 = Math.floor((x0 - gx) / cw) - 1, c1 = Math.ceil((x1 - gx) / cw) + 1
  const r0 = Math.floor((y0 - gy) / lh) - 1, r1 = Math.ceil((y1 - gy) / lh) + 1
  const cols = c1 - c0, rows = r1 - r0
  if (shape) {
    shapeLetters(ctx, o, P, c0, r0, cols, rows, cw, lh, gx, gy, L)
    if (crystal) {
      const cc = hex(S.crystal).join(',')
      ctx.shadowColor = S.crystal
      ctx.shadowBlur = 6
      ctx.fillStyle = `rgb(${cc})`
      ctx.fillText('*', crystal[0] - cw / 2, crystal[1] - lh / 2)
      ctx.shadowBlur = 0
    }
    return { down, crystal }
  }
  // per cell: the NEAREST surface (depth buffer), its normal and how bright its depth is
  const part = new Int16Array(cols * rows).fill(-1)
  const dep = new Float32Array(cols * rows)
  const dimA = new Float32Array(cols * rows)
  const nxA = new Float32Array(cols * rows), nyA = new Float32Array(cols * rows), nzA = new Float32Array(cols * rows)
  const pi = new Int16Array(cols * rows)
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = gx + (c0 + c + 0.5) * cw, py = gy + (r0 + r + 0.5) * lh
      let best = -1, bd = -1e9, bnx = 0, bny = 0, bnz = 0
      for (let k = 0; k < P.length; k++) {
        const b = box[k]
        if (px < b[0] || px > b[2] || py < b[1] || py > b[3]) continue
        const p = P[k]
        let z = 0, nx = 0, ny = 0, d = 0
        if (p.k === 0) {
          const dx = px - p.ax, dy = py - p.ay
          const cs = Math.cos(p.rot), sn = Math.sin(p.rot)
          const u = (dx * cs + dy * sn) / p.r0, w = (-dx * sn + dy * cs) / p.r1
          const d2 = u * u + w * w
          if (d2 >= 1) continue
          z = Math.sqrt(1 - d2)
          nx = u * cs - w * sn
          ny = u * sn + w * cs
          d = p.da + z * p.dr
        } else {
          const vx = p.bx - p.ax, vy = p.by - p.ay
          const l2 = vx * vx + vy * vy || 1
          const tt = Math.max(0, Math.min(1, ((px - p.ax) * vx + (py - p.ay) * vy) / l2))
          const qx = p.ax + vx * tt, qy = p.ay + vy * tt
          const rr = p.r0 + (p.r1 - p.r0) * tt
          const dd = Math.hypot(px - qx, py - qy)
          if (dd >= rr) continue
          z = Math.sqrt(1 - (dd / rr) ** 2)
          nx = (px - qx) / rr
          ny = (py - qy) / rr
          d = p.da + (p.db - p.da) * tt + (z * rr) / L
        }
        if (d > bd) { best = k; bd = d; bnx = nx; bny = ny; bnz = z }
      }
      const i = r * cols + c
      if (best >= 0) {
        part[i] = P[best].part
        dep[i] = bd
        dimA[i] = bd >= -0.02 ? 1 : Math.max(S.farDim, 1 - ((-bd - 0.02) / 0.2) * (1 - S.farDim))
        pi[i] = best
        nxA[i] = bnx; nyA[i] = bny; nzA[i] = bnz
      }
    }
  }
  // letters: outline where the part ends (or a nearer part starts), shaded letters inside
  const la = (S.lightFrom * Math.PI) / 180
  let lx = Math.cos(la), ly = -Math.sin(la)
  const lz = 0.8, ln = Math.hypot(lx, ly, lz)
  lx /= ln; ly /= ln
  const lzn = lz / ln
  const bodyC = hex(S.body), cryC = hex(S.crystal)
  const put = (c: number, r: number, ch: string, rgb: [number, number, number], k: number) => {
    const X = gx + (c0 + c) * cw, Y = gy + (r0 + r) * lh
    if (o.back) { ctx.fillStyle = '#000'; ctx.fillRect(X - 0.5, Y, cw + 1, lh) }
    const kk = Math.max(0, Math.min(1, k))
    ctx.fillStyle = `rgb(${(rgb[0] * kk) | 0},${(rgb[1] * kk) | 0},${(rgb[2] * kk) | 0})`
    ctx.fillText(ch, X, Y)
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c
      if (part[i] < 0) continue
      const p = P[pi[i]]
      const nx = nxA[i], ny = nyA[i], nz = nzA[i]
      const lam = Math.max(0, nx * lx + ny * ly + nz * lzn)
      const br = (0.18 + 0.82 * lam) * dimA[i]
      let gxx = 0, gyy = 0, edge = false
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const cc = c + dx, rr = r + dy
        const j = cc >= 0 && rr >= 0 && cc < cols && rr < rows ? rr * cols + cc : -1
        if (j < 0 || part[j] < 0 || (part[j] !== part[i] && dep[j] < dep[i] - 0.01)) { edge = true; gxx += dx; gyy += dy }
      }
      if (p.col === 'eye') { put(c, r, nz > 0.8 && nx * lx + ny * ly > 0.2 ? '.' : 'o', [70, 70, 70], 1); continue }
      if (p.col === 'crystal') { put(c, r, edge ? '*' : '+', cryC, 0.7 + 0.3 * lam); continue }
      if (edge && (gxx || gyy)) { put(c, r, edgeChar(-gxx, -gyy), bodyC, (0.55 + 0.45 * lam) * dimA[i]); continue }
      const spec = Math.pow(Math.max(0, nx * lx * 0.5 + ny * ly * 0.5 + nz * 0.85), 24)
      if (spec * S.shine > 0.5 && dimA[i] > 0.9) { put(c, r, '@', [255, 255, 255], 1); continue }
      put(c, r, RAMP[Math.min(RAMP.length - 1, Math.floor(br * RAMP.length))], bodyC, Math.max(0.25, br))
    }
  }
  return { down, crystal }
}

/** Runs the ant study on a canvas (sized by CSS). */
export function startAnt(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const S = ANT
  const font = getComputedStyle(canvas).fontFamily || 'monospace'
  let W = 0, H = 0, raf = 0, last = 0
  let phase = 0, x = 0.3, yaw = 0, yawFrom = 0, turn = -1, tSim = 0
  const hist: boolean[][] = [] // step chart: one sample = which feet are down
  let histAcc = 0

  const resize = () => {
    W = canvas.clientWidth
    H = canvas.clientHeight
    const dpr = window.devicePixelRatio || 1
    canvas.width = W * dpr
    canvas.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize()
    const dtReal = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    const dt = dtReal * S.slow
    tSim += dt

    const g = GAITS[S.gait] ?? GAITS.tripod
    const run = S.mode === 'run'
    const duty = run ? 0.4 : g.duty
    const off = run ? GAITS.tripod.off : g.off
    const stride = S.stride * (run ? 1.3 : 1)
    const v = S.mode === 'idle' ? 0 : S.speed * (run ? 2.4 : S.mode === 'carry' ? 0.7 : 1)
    const L = S.size * W

    // walk across; near the edges turn around: a real turn around the up axis (yaw), eased,
    // stepping on the spot. Halfway the ant faces you (or shows its back).
    if (turn >= 0) {
      turn = Math.min(1, turn + dt / Math.max(0.2, S.turnTime))
      const q = turn < 0.5 ? 4 * turn ** 3 : 1 - (-2 * turn + 2) ** 3 / 2
      yaw = yawFrom + Math.PI * q
      phase += dt / 0.6
      if (turn >= 1) {
        turn = -1
        yaw = ((yawFrom + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2)
      }
    } else if (v > 0) {
      const dir = Math.cos(yaw) >= 0 ? 1 : -1
      x += (dir * v * L * dt) / W
      phase += dt / (stride / (v * duty))
      const nose = x * W + dir * 0.45 * L
      if ((dir > 0 && nose > W * 0.97) || (dir < 0 && nose < W * 0.03)) { turn = 0; yawFrom = yaw }
    }
    const moving = turn >= 0 || v > 0
    const ceil = S.mode === 'ceiling'
    const areaH = S.diagram ? H * 0.68 : H
    const groundY = ceil ? areaH * 0.22 : areaH * 0.78
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    ctx.font = `5px ${font}`
    ctx.textBaseline = 'top'
    const cw = ctx.measureText('M').width || 5 * 0.6
    const lh = 5
    const res = drawAnt3D(ctx, { x: x * W, y: groundY, L, yaw, pitch: 0, flip: ceil ? -1 : 1, phase, t: tSim, moving, mode: S.mode, font, fontSize: S.fontSize, clip: [0, 0, W, areaH] })
    ctx.font = `5px ${font}`
    const down = res.down

    // step chart samples (30 / s of ant time)
    histAcc += dt
    while (histAcc > 1 / 30) {
      histAcc -= 1 / 30
      hist.push(down.slice())
      if (hist.length > 400) hist.shift()
    }

    // ground (or ceiling) line + faint soil dots
    const gr = Math.round(groundY / lh)
    ctx.fillStyle = '#cfcfcf'
    for (let c = 0; c < Math.ceil(W / cw); c++) ctx.fillText(ceil ? '_' : '‾', c * cw, (ceil ? gr - 1 : gr) * lh)
    ctx.fillStyle = '#3a3a3a'
    for (let r = ceil ? 0 : gr + 1; ceil ? r < gr - 1 : r < areaH / lh; r++)
      for (let c = 0; c < Math.ceil(W / cw); c++) if (hash(c, r) < 0.05) ctx.fillText('.', c * cw, r * lh)
    if (S.mode === 'carry') {
      // the carried crystal glows
      const cr = res.crystal
      const cryC = hex(S.crystal)
      if (cr) {
        const gl = ctx.createRadialGradient(cr[0], cr[1], 0, cr[0], cr[1], L * 0.25)
        gl.addColorStop(0, `rgba(${cryC.join(',')},0.18)`)
        gl.addColorStop(1, `rgba(${cryC.join(',')},0)`)
        ctx.globalCompositeOperation = 'lighter'
        ctx.fillStyle = gl
        ctx.fillRect(cr[0] - L * 0.25, cr[1] - L * 0.25, L * 0.5, L * 0.5)
        ctx.globalCompositeOperation = 'source-over'
      }
    }

    if (S.diagram) drawDiagram(areaH, down, phase, duty, off, stride)
  }

  /** step chart (left) + top view with the support shape (right) */
  const drawDiagram = (top: number, down: boolean[], phase: number, duty: number, off: number[], stride: number) => {
    const fs = 11
    ctx.font = `${fs}px ${font}`
    ctx.textBaseline = 'top'
    const cw = ctx.measureText('M').width
    ctx.strokeStyle = '#333'
    ctx.beginPath()
    ctx.moveTo(0, top + 0.5)
    ctx.lineTo(W, top + 0.5)
    ctx.stroke()
    ctx.fillStyle = '#9a9a9a'
    const g = S.mode === 'run' ? 'tripod (run)' : S.gait
    ctx.fillText(`${S.mode} · ${g} · feet down ${Math.round(duty * 100)} % of a step · = foot on the ground`, 10, top + 8)
    // step chart: newest sample on the right
    const chartW = W * 0.58
    const n = Math.floor((chartW - 4 * cw) / cw)
    const rowH = fs + 3
    for (let li = 0; li < 6; li++) {
      const y = top + 30 + li * rowH
      ctx.fillStyle = li < 3 ? '#cfcfcf' : '#7a7a7a'
      ctx.fillText(LEG_NAMES[li], 10, y)
      for (let k = 0; k < n; k++) {
        const h = hist[hist.length - n + k]
        if (!h) continue
        ctx.fillStyle = h[li] ? (li < 3 ? '#e8dccb' : '#8a8073') : '#2a2a2a'
        ctx.fillText(h[li] ? '=' : '.', 10 + 4 * cw + k * cw, y)
      }
    }
    // top view: body along x, left legs up, right legs down; @ = foot down, o = in the air
    const sc = Math.min(W * 0.2, (H - top - 40) * 1.6)
    const cx = W * 0.8, cy = top + 30 + Math.max(2.5 * rowH, 0.3 * sc)
    const body = '(O)=o@'
    ctx.fillStyle = '#cfcfcf'
    ctx.fillText(body, cx - cw * 3, cy - fs / 2)
    const feet: [number, number, boolean][] = []
    for (let li = 0; li < 6; li++) {
      const j = li % 3, side = li < 3 ? -1 : 1
      const f = footOf(phase + off[li], duty, S.mode === 'idle' ? 0 : stride, 0)
      const hx = cx + HIP[j][0] * sc, hy = cy + side * 0.03 * sc
      const fx = cx + (REST_X[j] + f.rel) * sc, fy = cy + side * 0.26 * sc
      ctx.strokeStyle = '#555'
      ctx.beginPath()
      ctx.moveTo(hx, hy)
      ctx.lineTo(fx, fy)
      ctx.stroke()
      feet.push([fx, fy, down[li]])
      ctx.fillStyle = down[li] ? '#ffffff' : '#666'
      ctx.fillText(down[li] ? '@' : 'o', fx - cw / 2, fy - fs / 2)
    }
    // support shape: outline around the planted feet (the body is safe while its centre is inside)
    const pts = feet.filter((f) => f[2]).map((f) => [f[0], f[1]] as [number, number])
    if (pts.length >= 3) {
      const hull = convexHull(pts)
      ctx.strokeStyle = 'rgba(191,243,255,0.6)'
      ctx.beginPath()
      hull.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
      ctx.closePath()
      ctx.stroke()
    }
    ctx.fillStyle = '#7a7a7a'
    ctx.fillText('top view · @ = foot down · blue = support shape', W * 0.62, top + 8)
  }

  resize()
  raf = requestAnimationFrame(frame)
  return {
    stop: () => cancelAnimationFrame(raf),
    turnNow: () => { if (turn < 0) { turn = 0; yawFrom = yaw } },
    setMode: (m: string) => { S.mode = m },
  }
}

/** convex hull (monotone chain) */
function convexHull(p: [number, number][]): [number, number][] {
  const a = [...p].sort((u, v) => u[0] - v[0] || u[1] - v[1])
  const cross = (o: number[], u: number[], v: number[]) => (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0])
  const lo: [number, number][] = [], up: [number, number][] = []
  for (const q of a) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q) }
  for (const q of a.reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q) }
  return lo.slice(0, -1).concat(up.slice(0, -1))
}
