// ANT V2 — the ant rebuilt on our SPIDER (src/ascii/scenes/spider.ts, floor mode): same walking
// (feet planted at rest places, a step group lifts when a foot is too far, it lands where the body
// will be), same 3D knees (bend UP, seen a little from above) and the same drawing: white strokes
// on a hidden canvas -> letters picked by SHAPE (src/ascii/shapeAscii.ts), one colour.
// Ant instead of spider: 6 legs on the thorax (tripod groups L1 R2 L3 / R1 L2 R3), big gaster at
// the back, waist knob, head with jaws, elbowed antennae that sweep. Studio only for now
// (user 2026-12-09: the first 3D ant looked like a fixed drawing).
// Settings: ANTV2 (final values: src/ascii/final.json "antv2").

import { applyFinal } from '../tune'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'

type P2 = [number, number]

export const ANTV2 = {
  // ---- look (as the spider) ----
  fontSize: 10,
  lineHeight: 1.15,
  color: '#9a9a9a',
  letters: LETTER_SETS.symbols,
  contrast: 1.8,
  minInk: 0.06,
  legWidth: 2.2, // px on the hidden canvas
  legInk: 0.75,
  bodyInk: 1, // body parts (1 = full white = dense letters)
  seams: 1.4, // thin dark lines between the body parts (px, 0 = off)
  // ---- body (part of the screen height) ----
  bodySize: 0.022, // gaster radius; the other parts follow it
  headSize: 0.5, // head, part of bodySize
  thorax: 0.75, // thorax length, part of bodySize
  // ---- legs ----
  legLength: 0.09, // thigh + shin (part of the screen height)
  thigh: 0.45,
  reach: 0.62, // feet distance from the hips (part of leg length)
  legSpread: [38, 140] as P2, // front .. hind leg angle (degrees from forward)
  bodyHeight: 0.32, // body above the floor (part of leg length)
  tilt: 0.55, // how much height shows (0 = straight from above)
  // ---- antennae ----
  antennaLen: 0.75, // part of leg length (scape + bent tip)
  antennaSweep: 0.35, // rad
  antennaSpeed: 2.2, // sweeps / s
  // ---- moving (as the spider) ----
  speed: 0.06, // screen widths / s
  turn: 2.4, // rad / s
  stepAt: 0.28, // a foot steps when this far from its rest place (part of leg length)
  stepTime: 0.12, // s per step
  stepLift: 0.18, // part of leg length
  bob: 0.04,
  pause: [0.3, 1.8] as P2,
  pauseChance: 0.3,
  margin: 0.1,
  followMouse: false,
  count: 3, // ants in the studio
  studioQueen: true, // studio: the first ant is a queen
  // ---- queen (bigger, long swollen gaster, bulky thorax, slow) ----
  queenSize: 1.7, // x a worker
  queenGaster: 1.55, // gaster size (x a worker's, relative to her body)
  queenThorax: 1.25, // thorax length
  queenThoraxH: 1.45, // thorax height (old wing muscles)
  queenLegs: 0.85, // leg length (relative to her body)
  queenSpeed: 0.3, // x a worker's speed
  queenWings: false, // young queen with wings (a founding queen bites them off)
  queenColor: '#fff1cf', // brighter than the workers
  queenGlow: 3, // soft light around her letters (px)
  queenGlowColor: '#ffcf70',
  queenGlowAlpha: 0.55, // glow strength (too strong = the letters melt into one blob)
  // sparkles rising off the queen (like the spider on its web)
  sparkRate: 6, // per second
  sparkLife: [1.2, 2.8] as P2, // seconds
  sparkSpeed: 0.35, // body lengths / s (away from the floor)
  sparkSize: 8, // letter size in the studio (px; in the nest it grows with the zoom)
  sparkColor: '#ffe7a8',
  sparkGlow: 6, // px
  sparkLetters: "*+.'`",
  // ---- in the nest (side view) ----
  nestScale: 1, // letter size in the nest compared to this study (1 = same look: letters grow with the zoom)
  nestColor: '#e6e6e6', // brighter than the study (was #9a9a9a: pale in the overview)
  farColor: '#ffffff', // ants as far dots (overview)
  farSize: 1.5, // letter size of those dots (x the nest letter size)
  farGlow: 5, // px glow of those dots
  footLift: 0.1, // feet stand this far off the wall line (part of leg length): letters stay out of the floor
  nestBack: false, // black cell behind every ant letter in the nest
  sideTilt: 0.3, // side view: the far side shows this much higher (part of its distance)
}
applyFinal(ANTV2, 'antv2')

/** how floor points (x, y) + height z become screen points. Top view (studio): the floor is the
 *  screen. Side view (nest): x runs along the ant's path, y goes into the screen. */
export type Proj = { pt: (x: number, y: number, z: number) => P2; ang: (x: number) => number; side: boolean; k?: number } // k = screen px per floor unit (sizes)

/** the queen's glow colour with its strength */
function glowRgba() {
  const v = parseInt(ANTV2.queenGlowColor.replace('#', ''), 16)
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${ANTV2.queenGlowAlpha})`
}

type Spark = { x: number; y: number; vx: number; vy: number; age: number; life: number; ch: string; tw: number; ph: number; sway: number }
/** sparkles rising off the queen: drift along (ux, uy), sway, twinkle, fade in and out */
export class Sparks {
  list: Spark[] = []
  private acc = 0
  /** spawn around (x, y) within r; v = speed (px / s) */
  update(dt: number, x: number, y: number, r: number, ux: number, uy: number, v: number) {
    const S = ANTV2
    this.acc += dt * S.sparkRate
    while (this.acc >= 1) {
      this.acc -= 1
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r
      const sp = v * (0.6 + 0.8 * Math.random()), side = (Math.random() - 0.5) * 0.7
      const L = S.sparkLetters || '*'
      this.list.push({
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.6,
        vx: (ux - uy * side) * sp, vy: (uy + ux * side) * sp, age: 0,
        life: S.sparkLife[0] + Math.random() * (S.sparkLife[1] - S.sparkLife[0]),
        ch: L[Math.floor(Math.random() * L.length)], tw: 4 + Math.random() * 6, ph: Math.random() * 6.283, sway: (Math.random() - 0.5) * 2,
      })
    }
    for (const p of this.list) {
      p.age += dt
      const w = Math.sin(p.age * 2 + p.ph) * p.sway * v * 0.4
      p.x += (p.vx - uy * w) * dt
      p.y += (p.vy + ux * w) * dt
    }
    this.list = this.list.filter((p) => p.age < p.life)
  }
  draw(ctx: CanvasRenderingContext2D, toScreen: (x: number, y: number) => P2, font: string, size: number) {
    const S = ANTV2
    if (!this.list.length) return
    ctx.save()
    ctx.font = `${Math.max(3, size)}px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = S.sparkColor
    ctx.shadowColor = S.sparkColor
    ctx.shadowBlur = S.sparkGlow
    for (const p of this.list) {
      const t = p.age / p.life
      const al = Math.min(1, t * 6) * (1 - t) * (0.55 + 0.45 * Math.sin(p.age * p.tw))
      if (al <= 0.02) continue
      ctx.globalAlpha = al
      const [sx, sy] = toScreen(p.x, p.y)
      ctx.fillText(p.ch, sx, sy)
    }
    ctx.restore()
  }
}

export type Leg = { side: -1 | 1; i: number; angle: number; group: 0 | 1; foot: P2; from: P2; to: P2; t: number }

const DEG = Math.PI / 180
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export class AntV2 {
  x = 0
  y = 0
  heading = 0
  legs: Leg[] = []
  private lastGroup: 0 | 1 = 1
  private placed = false
  private target: P2 = [0, 0]
  private moving = true
  private wait = 0
  private t = Math.random() * 10

  /** queen or worker */
  queen = false
  /** nest idle poses (0 = off): front legs up to the face and rubbing (grooming); antennae faster + wider (meeting) */
  groom = 0
  chat = 0
  dig = 0 // front legs scratch the soil in front of the head (digging)
  private aph = Math.random() * 6.283 // antenna phase (grows faster while chatting, no jump when the speed changes)
  private pt = -1
  /** nest: growth scale (0.45 = a new baby .. 1 = grown up); a baby is smaller and walks slower */
  grow = 1
  /** body multipliers (1 = worker) */
  get m() {
    const S = ANTV2
    const g = this.grow // 1 for adults and the queen: nothing changes for them
    const sp = 0.5 + 0.5 * g
    return this.queen
      ? { size: S.queenSize * g, gaster: S.queenGaster, thorax: S.queenThorax, thoraxH: S.queenThoraxH, legs: S.queenLegs, speed: S.queenSpeed * sp, wings: S.queenWings }
      : { size: g, gaster: 1, thorax: 1, thoraxH: 1, legs: 1, speed: sp, wings: false }
  }
  protected L(H: number) { return ANTV2.legLength * H * this.m.size * this.m.legs }
  protected br(H: number) { return ANTV2.bodySize * H * this.m.size }
  /** hip of leg i (0 front .. 2 hind) along the thorax */
  private hip(leg: Leg, H: number): P2 {
    const br = this.br(H), f = [0.75, 0.38, 0.02][leg.i] * br * (ANTV2.thorax / 0.75) * this.m.thorax
    const fx = Math.cos(this.heading), fy = Math.sin(this.heading)
    return [this.x + fx * f - fy * leg.side * br * 0.28, this.y + fy * f + fx * leg.side * br * 0.28]
  }
  protected restFoot(leg: Leg, H: number): P2 {
    const R = ANTV2.reach * this.L(H)
    const a = this.heading + leg.side * leg.angle
    const [hx, hy] = this.hip(leg, H)
    return [hx + Math.cos(a) * R, hy + Math.sin(a) * R]
  }
  private makeLegs(H: number) {
    const [a0, a1] = ANTV2.legSpread
    this.legs = []
    for (let i = 0; i < 3; i++) {
      const angle = lerp(a0, a1, i / 2) * DEG
      for (const side of [-1, 1] as const) {
        const group = ((i + (side > 0 ? 1 : 0)) % 2) as 0 | 1 // tripod: L1 R2 L3 / R1 L2 R3
        const leg: Leg = { side, i, angle, group, foot: [0, 0], from: [0, 0], to: [0, 0], t: -1 }
        leg.foot = this.restFoot(leg, H)
        this.legs.push(leg)
      }
    }
  }
  /** the spider's stepping: feet move only while stepping; the group that waited longest goes */
  protected stepLegs(dt: number, H: number, speedPx: number) {
    const S = ANTV2
    const stepping = this.legs.some((l) => l.t >= 0)
    for (const leg of this.legs) {
      if (leg.t < 0) continue
      leg.t += dt / Math.max(0.03, S.stepTime)
      if (leg.t >= 1) {
        leg.t = -1
        leg.foot = leg.to
      } else {
        const k = leg.t * leg.t * (3 - 2 * leg.t)
        leg.foot = [lerp(leg.from[0], leg.to[0], k), lerp(leg.from[1], leg.to[1], k)]
      }
    }
    if (stepping) return
    const limit = S.stepAt * this.L(H)
    const far = (l: Leg) => {
      const r = this.restFoot(l, H)
      return Math.hypot(l.foot[0] - r[0], l.foot[1] - r[1])
    }
    for (const g of [this.lastGroup === 0 ? 1 : 0, this.lastGroup] as (0 | 1)[]) {
      const group = this.legs.filter((l) => l.group === g)
      if (!group.some((l) => far(l) > limit)) continue
      const ahead = speedPx * S.stepTime * 0.8
      for (const l of group) {
        const r = this.restFoot(l, H)
        l.from = l.foot
        l.to = [r[0] + Math.cos(this.heading) * ahead, r[1] + Math.sin(this.heading) * ahead]
        l.t = 0
      }
      this.lastGroup = g
      break
    }
  }
  /** wander like the spider on the floor (or follow the mouse) */
  update(dt: number, W: number, H: number, mouse: { x: number; y: number; on: boolean }) {
    const S = ANTV2
    this.t += dt
    if (!this.placed) {
      this.x = W * (0.25 + Math.random() * 0.5)
      this.y = H * (0.25 + Math.random() * 0.5)
      this.heading = (Math.random() - 0.5) * Math.PI * 2
      this.pick(W, H)
      this.makeLegs(H)
      this.placed = true
    }
    const L = this.L(H)
    if (S.followMouse && mouse.on) {
      this.target = [mouse.x, mouse.y]
      this.moving = Math.hypot(this.target[0] - this.x, this.target[1] - this.y) > L * 0.6
    } else if (!this.moving) {
      this.wait -= dt
      if (this.wait <= 0) this.moving = true
    } else if (Math.hypot(this.target[0] - this.x, this.target[1] - this.y) < L * 0.4) {
      this.pick(W, H)
      if (Math.random() < S.pauseChance) {
        this.moving = false
        this.wait = S.pause[0] + Math.random() * (S.pause[1] - S.pause[0])
      }
    }
    let v = 0
    if (this.moving) {
      const want = Math.atan2(this.target[1] - this.y, this.target[0] - this.x)
      const d = wrapAngle(want - this.heading)
      this.heading += Math.max(-S.turn * dt, Math.min(S.turn * dt, d))
      v = S.speed * W * this.m.speed * (0.35 + 0.65 * Math.max(0, Math.cos(d)))
      this.x += Math.cos(this.heading) * v * dt
      this.y += Math.sin(this.heading) * v * dt
    }
    this.stepLegs(dt, H, v)
  }
  private pick(W: number, H: number) {
    const m = ANTV2.margin
    this.target = [(m + Math.random() * (1 - 2 * m)) * W, (m + Math.random() * (1 - 2 * m)) * H]
  }

  /** draw on the hidden canvas (screen px), like the spider: legs = strokes, body = white */
  draw(h: CanvasRenderingContext2D, H: number, proj?: Proj) {
    const S = ANTV2
    const len = this.L(H), br = this.br(H)
    const a = len * S.thigh, b = len * (1 - S.thigh)
    const stepping = this.legs.some((l) => l.t >= 0)
    const bob = stepping ? S.bob * Math.sin(Math.PI * Math.max(0, ...this.legs.map((l) => l.t))) : 0
    const bz = len * (S.bodyHeight + bob)
    const tilt = S.tilt
    const pr: Proj = proj ?? { pt: (x, y, z) => [x, y - z * tilt], ang: () => this.heading, side: false }
    const K = pr.k ?? 1
    const wk = Math.max(0.5, Math.min(3, (len * K) / 80)) // line widths grow with the ant's size on screen
    const scr = (x: number, y: number, z: number): P2 => pr.pt(x, y, z)
    const fx = Math.cos(this.heading), fy = Math.sin(this.heading)
    const at = (f: number, s: number, z: number): P2 => scr(this.x + fx * f - fy * s, this.y + fy * f + fx * s, z)
    const ink = Math.round(Math.max(0, Math.min(1, S.legInk)) * 255)
    const legStroke = `rgb(${ink},${ink},${ink})`
    h.lineCap = 'round'
    h.lineJoin = 'round'

    // legs: the spider's 3D knee (bends UP in the plane through hip, foot and "up")
    const drawLeg = (leg: Leg) => {
      const [hx, hy] = this.hip(leg, H)
      const lift = leg.t >= 0 ? Math.sin(Math.PI * leg.t) * S.stepLift * len : 0
      const hipW: [number, number, number] = [hx, hy, bz]
      const footW: [number, number, number] = [leg.foot[0], leg.foot[1], lift]
      if (this.groom > 0.01 && leg.i === 0) {
        // grooming: the front legs come up to the face and rub
        const g = this.groom
        const th0 = (S.thorax / 0.75) * this.m.thorax
        const f = (0.38 + 0.72) * br * th0 + 0.42 * br * S.headSize / 0.5 + S.headSize * br
        const sd = leg.side * S.headSize * br * 0.4
        const rub = Math.sin(this.t * 13 + (leg.side > 0 ? 1.7 : 0)) * len * 0.05
        const fx0 = Math.cos(this.heading), fy0 = Math.sin(this.heading)
        footW[0] += (this.x + fx0 * (f + rub) - fy0 * sd - footW[0]) * g
        footW[1] += (this.y + fy0 * (f + rub) + fx0 * sd - footW[1]) * g
        footW[2] += (bz * 0.95 - footW[2]) * g
      }
      if (this.dig > 0.01 && leg.i === 0) {
        // digging: the front legs reach out in front of the jaws and scratch, one after the other
        const g = this.dig
        const th0 = (S.thorax / 0.75) * this.m.thorax
        const f = (0.38 + 0.72) * br * th0 + 0.42 * br * S.headSize / 0.5 + S.headSize * br * 1.4
        const sd = leg.side * S.headSize * br * 0.35
        const ph = this.t * 9 + (leg.side > 0 ? Math.PI : 0)
        const fx0 = Math.cos(this.heading), fy0 = Math.sin(this.heading)
        footW[0] += (this.x + fx0 * (f + Math.sin(ph) * len * 0.07) - fy0 * sd - footW[0]) * g
        footW[1] += (this.y + fy0 * (f + Math.sin(ph) * len * 0.07) + fx0 * sd - footW[1]) * g
        footW[2] += (len * (0.08 + 0.1 * Math.max(0, Math.cos(ph))) - footW[2]) * g
      }
      const dx = footW[0] - hipW[0], dy = footW[1] - hipW[1], dz = footW[2] - hipW[2]
      const d = Math.min(Math.hypot(dx, dy, dz), (a + b) * 0.999)
      const ux = dx / (d || 1), uy = dy / (d || 1), uz = dz / (d || 1)
      const along = (a * a - b * b + d * d) / (2 * d || 1)
      const up = Math.sqrt(Math.max(0, a * a - along * along))
      let px = -uz * ux, py = -uz * uy
      const pz0 = 1 - uz * uz
      const pl = Math.hypot(px, py, pz0) || 1
      px /= pl; py /= pl
      const kneeW: [number, number, number] = [hipW[0] + ux * along + px * up, hipW[1] + uy * along + py * up, hipW[2] + uz * along + (pz0 / pl) * up]
      const P0 = scr(...hipW), K = scr(...kneeW), F = scr(...footW)
      h.strokeStyle = legStroke
      h.lineWidth = S.legWidth * wk
      h.beginPath()
      h.moveTo(P0[0], P0[1])
      h.lineTo(K[0], K[1])
      h.lineTo(F[0], F[1])
      h.stroke()
    }
    // legs on the far (upper screen) side first, then body, then the near legs
    const nearSide = pr.side ? -1 : fx >= 0 ? 1 : -1 // the side lower on screen is nearer to the viewer
    for (const l of this.legs) if (l.side !== nearSide) drawLeg(l)

    // body parts: gaster, waist knob, thorax, head (white fills, dark seams between)
    const bi = Math.round(Math.max(0, Math.min(1, S.bodyInk)) * 255)
    const part = (f: number, rx: number, ry: number, z: number) => {
      const [cx, cy] = at(f, 0, z)
      h.beginPath()
      h.ellipse(cx, cy, rx * K, ry * K, pr.side ? pr.ang(this.x + fx * f) : this.heading, 0, Math.PI * 2)
      h.fillStyle = `rgb(${bi},${bi},${bi})`
      h.fill()
      if (S.seams > 0) {
        h.strokeStyle = '#000'
        h.lineWidth = S.seams * wk
        h.stroke()
      }
    }
    const M = this.m
    const th = (S.thorax / 0.75) * M.thorax
    const sway = Math.sin(this.t * 3) * 0.04
    const gF = -0.3 * br - 1.15 * br * M.gaster // gaster centre (bigger gaster reaches further back)
    // order: whichever part is further back on screen first
    const parts: [number, () => void][] = [
      [gF, () => part(gF + sway * br, 1.15 * br * M.gaster, 0.82 * br * (1 + (M.gaster - 1) * 0.6), bz * 1.05)],
      [-0.42 * br, () => part(-0.42 * br, 0.22 * br, 0.2 * br, bz * 1.1)],
      [0.38 * br * th, () => part(0.38 * br * th, 0.72 * br * th, 0.36 * br * M.thoraxH, bz * 1.12)],
      [(0.38 + 0.72 + 0.4) * br * th, () => part((0.38 + 0.72) * br * th + 0.42 * br * S.headSize / 0.5, S.headSize * br, S.headSize * 0.88 * br, bz * 1.15)],
    ]
    if (!pr.side) parts.sort((p, q) => (fy >= 0 ? p[0] - q[0] : q[0] - p[0]))
    parts.forEach((p) => p[1]())
    if (M.wings) {
      // young queen: two thin wing outlines lying back over the gaster
      h.strokeStyle = legStroke
      h.lineWidth = Math.max(1, S.legWidth * 0.6 * wk)
      for (const s of [-1, 1]) {
        const [cx, cy] = at(gF * 0.75, s * br * 0.25, bz * 1.45)
        h.beginPath()
        h.ellipse(cx, cy, 1.5 * br * M.gaster * K, 0.42 * br * K, (pr.side ? pr.ang(this.x + fx * gF) : this.heading) + s * 0.12, 0, Math.PI * 2)
        h.stroke()
      }
    }

    // jaws + elbowed antennae (from the head, sweeping)
    const headF = (0.38 + 0.72) * br * th + 0.42 * br * S.headSize / 0.5
    const hr = S.headSize * br
    h.strokeStyle = legStroke
    h.lineWidth = Math.max(1, S.legWidth * 0.8 * wk)
    const dT = this.pt < 0 ? 0 : Math.max(0, Math.min(0.2, this.t - this.pt))
    this.pt = this.t
    this.aph += dT * S.antennaSpeed * (1 + this.chat * 1.6) * Math.PI * 2
    for (const s of [-1, 1]) {
      const j0 = at(headF + hr * 0.85, s * hr * 0.3, bz * 1.1), j1 = at(headF + hr * 1.35, s * hr * 0.12, bz)
      h.beginPath()
      h.moveTo(j0[0], j0[1])
      h.lineTo(j1[0], j1[1])
      h.stroke()
      const sw = S.antennaSweep * (1 + this.chat * 1.2) * Math.sin(this.aph + (s > 0 ? Math.PI : 0))
      const A = S.antennaLen * len
      const base = at(headF + hr * 0.5, s * hr * 0.45, bz * 1.25)
      // scape: forward, out and up; tip part: bent forward and down
      const a1 = s * (0.75 + sw * 0.4)
      const ex = A * 0.45 * Math.cos(a1), ey = A * 0.45 * Math.sin(a1)
      const elbow = at(headF + hr * 0.5 + ex, s * hr * 0.45 + ey, bz * 1.25 + A * 0.32)
      const a2 = s * (-0.15 + sw)
      const tip = at(headF + hr * 0.5 + ex + A * 0.55 * Math.cos(a2), s * hr * 0.45 + ey + A * 0.55 * Math.sin(a2), bz * 0.7)
      h.beginPath()
      h.moveTo(base[0], base[1])
      h.lineTo(elbow[0], elbow[1])
      h.lineTo(tip[0], tip[1])
      h.stroke()
    }
    for (const l of this.legs) if (l.side === nearSide) drawLeg(l)
  }

  /** nest: put it at a spot */
  place(x: number, y: number, heading: number, H: number) {
    this.x = x
    this.y = y
    this.heading = heading
    this.makeLegs(H)
    this.placed = true
  }
  /** nest: walk towards (tx, ty) the spider's way (turn gradually, slower while the target is
   *  behind); true = arrived */
  walkTo(dt: number, H: number, tx: number, ty: number, speedPx: number, arrive: number): boolean {
    const S = ANTV2
    this.t += dt
    if (Math.hypot(tx - this.x, ty - this.y) < arrive) {
      this.stepLegs(dt, H, 0)
      return true
    }
    const want = Math.atan2(ty - this.y, tx - this.x)
    const d = wrapAngle(want - this.heading)
    this.heading += Math.max(-S.turn * dt, Math.min(S.turn * dt, d))
    const v = speedPx * (0.35 + 0.65 * Math.max(0, Math.cos(d)))
    this.x += Math.cos(this.heading) * v * dt
    this.y += Math.sin(this.heading) * v * dt
    this.stepLegs(dt, H, v)
    return false
  }
  /** nest: standing still (feet settle, antennae keep moving) */
  rest(dt: number, H: number) {
    this.t += dt
    this.stepLegs(dt, H, 0)
  }
  /** nest: the ant is moved from outside (x = distance along its path); legs step like the spider */
  follow(dt: number, x: number, H: number, speedPx: number) {
    this.t += dt
    this.x = x
    this.y = 0
    this.heading = 0
    if (!this.placed) {
      this.makeLegs(H)
      this.placed = true
    }
    this.stepLegs(dt, H, speedPx)
  }
  /** nest: a new path starts where the old one ended -> move everything by dx along it */
  shiftX(dx: number) {
    this.x += dx
    for (const l of this.legs) {
      l.foot = [l.foot[0] + dx, l.foot[1]]
      l.from = [l.from[0] + dx, l.from[1]]
      l.to = [l.to[0] + dx, l.to[1]]
    }
  }
  /** where the jaws are (for a carried crystal) */
  jaws(H: number, proj: Proj): P2 {
    const S = ANTV2, br = this.br(H), th = (S.thorax / 0.75) * this.m.thorax
    const headF = (0.38 + 0.72) * br * th + 0.42 * br * S.headSize / 0.5
    return proj.pt(this.x + headF + S.headSize * br * 1.5, 0, this.L(H) * S.bodyHeight)
  }

  box(H: number) {
    const pad = this.L(H) * 1.2 + this.br(H) * 3
    const up = this.L(H) * ANTV2.tilt
    return { x0: this.x - pad, y0: this.y - pad - up, x1: this.x + pad, y1: this.y + pad + up }
  }
}

/** canvas that shows ants as letters (the spider layer's way) */
export class AntV2Layer {
  ants: AntV2[] = []
  sparks = new Sparks()
  private ctx: CanvasRenderingContext2D
  private hidden = document.createElement('canvas')
  private hctx = this.hidden.getContext('2d', { willReadFrequently: true })!
  private matcher: ShapeAscii | null = null
  private key = ''
  readonly font: string
  /** optional: colour / opacity per creature (the fight arena shows hurt and dead ones) */
  colorOf: ((ant: AntV2) => string | null) | null = null
  alphaOf: ((ant: AntV2) => number) | null = null
  W = 0
  H = 0
  cols = 0
  rows = 0
  cellW = 6
  lineH = 12

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    this.font = getComputedStyle(canvas).fontFamily || 'monospace'
    this.resize()
  }
  private settingsKey() {
    const S = ANTV2
    return [S.fontSize, S.lineHeight, S.letters, S.minInk, document.fonts?.status, this.canvas.clientWidth, this.canvas.clientHeight].join('|')
  }
  resize() {
    const S = ANTV2
    const { canvas, ctx } = this
    this.W = canvas.clientWidth
    this.H = canvas.clientHeight
    const dpr = window.devicePixelRatio || 1
    canvas.width = this.W * dpr
    canvas.height = this.H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.font = `${S.fontSize}px ${this.font}`
    ctx.textBaseline = 'top'
    this.cellW = ctx.measureText('M').width || 6
    this.lineH = Math.round(S.fontSize * S.lineHeight)
    this.cols = Math.ceil(this.W / this.cellW)
    this.rows = Math.ceil(this.H / this.lineH)
    this.matcher = new ShapeAscii(this.font, S.fontSize, this.cellW, this.lineH, { chars: S.letters, sub: [6, 9], contrast: S.contrast, minInk: S.minInk })
    this.hidden.width = this.cols * this.matcher.sx
    this.hidden.height = this.rows * this.matcher.sy
    this.key = this.settingsKey()
  }
  draw() {
    const S = ANTV2
    if (this.key !== this.settingsKey()) this.resize()
    const { ctx, hctx, cellW, lineH, cols, rows } = this
    const m = this.matcher!
    m.setContrast(S.contrast)
    ctx.clearRect(0, 0, this.W, this.H)
    const sx = m.sx, sy = m.sy
    ctx.fillStyle = S.color
    ctx.font = `${S.fontSize}px ${this.font}`
    ctx.textBaseline = 'top'
    for (const ant of this.ants) {
      const b = ant.box(this.H)
      const c0 = Math.max(0, Math.floor(b.x0 / cellW)), c1 = Math.min(cols, Math.ceil(b.x1 / cellW))
      const r0 = Math.max(0, Math.floor(b.y0 / lineH)), r1 = Math.min(rows, Math.ceil(b.y1 / lineH))
      const bw = c1 - c0, bh = r1 - r0
      if (bw <= 0 || bh <= 0) continue
      hctx.setTransform(1, 0, 0, 1, 0, 0)
      hctx.fillStyle = '#000'
      hctx.fillRect(c0 * sx, r0 * sy, bw * sx, bh * sy)
      hctx.setTransform(sx / cellW, 0, 0, sy / lineH, 0, 0)
      ant.draw(hctx, this.H)
      const data = hctx.getImageData(c0 * sx, r0 * sy, bw * sx, bh * sy).data
      ctx.fillStyle = this.colorOf?.(ant) ?? (ant.queen ? S.queenColor : S.color)
      ctx.globalAlpha = this.alphaOf?.(ant) ?? 1
      ctx.shadowColor = glowRgba()
      ctx.shadowBlur = ant.queen ? S.queenGlow : 0
      m.convert(data, bw, bh).forEach((line, y) => {
        if (line.trim()) ctx.fillText(line, c0 * cellW, (r0 + y) * lineH)
      })
      ctx.shadowBlur = 0
      ctx.globalAlpha = 1
    }
    this.sparks.draw(ctx, (x, y) => [x, y], this.font, S.sparkSize)
  }
}

/** studio runner: a few ants wandering (or following the mouse) */
export function startAntV2(canvas: HTMLCanvasElement) {
  const layer = new AntV2Layer(canvas)
  const mouse = { x: -1, y: -1, on: false }
  let raf = 0, last = performance.now()
  const sync = () => {
    const n = Math.max(1, Math.round(ANTV2.count))
    while (layer.ants.length < n) layer.ants.push(new AntV2())
    if (layer.ants.length > n) layer.ants.length = n
    layer.ants.forEach((a, i) => { a.queen = i === 0 && ANTV2.studioQueen })
  }
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    sync()
    for (const a of layer.ants) a.update(dt, layer.W, layer.H, mouse)
    const q = layer.ants.find((a) => a.queen)
    if (q) {
      // sparkles rise off her back (up on screen)
      const bl = antV2Length() * layer.H * q.m.size
      layer.sparks.update(dt, q.x, q.y - ANTV2.legLength * layer.H * ANTV2.bodyHeight * ANTV2.tilt * q.m.size, bl * 0.4, 0, -1, ANTV2.sparkSpeed * bl)
    } else layer.sparks.update(dt, 0, 0, 0, 0, -1, 0)
    layer.draw()
  }
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    const k = r.width / (layer.W || 1) || 1
    mouse.x = (e.clientX - r.left) / k
    mouse.y = (e.clientY - r.top) / k
    mouse.on = mouse.x >= 0 && mouse.y >= 0 && mouse.x <= layer.W && mouse.y <= layer.H
  }
  const ro = new ResizeObserver(() => layer.resize())
  ro.observe(canvas)
  window.addEventListener('pointermove', onMove)
  raf = requestAnimationFrame(loop)
  return {
    stop: () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('pointermove', onMove)
    },
    newAnts: () => { layer.ants = [] },
  }
}

// ---- the nest's ants: one ant v2 drawn in letters at a screen spot (side view) ----
const hidden = document.createElement('canvas')
const hctx = hidden.getContext('2d', { willReadFrequently: true })!
const matchers = new Map<string, ShapeAscii>()
function matcherFor(font: string, fontSize: number, cw: number, lh: number) {
  const S = ANTV2
  const key = [font, fontSize, cw.toFixed(3), lh, S.letters, S.minInk, document.fonts?.status].join('|')
  let m = matchers.get(key)
  if (!m) {
    if (matchers.size > 6) matchers.clear()
    m = new ShapeAscii(font, fontSize, cw, lh, { chars: S.letters, sub: [6, 9], contrast: S.contrast, minInk: S.minInk })
    matchers.set(key, m)
  }
  m.setContrast(S.contrast)
  return m
}

/** studio stage height the look was tuned on (letters per ant) */
const REF_H = 912

/** letter size (px) of an ant v2 in the nest: the same for everything that wants to look like the ants (food, eggs) */
export const antV2Font = (H: number, k: number, size = 1) => Math.max(4, Math.round(ANTV2.fontSize * ANTV2.nestScale * (H * k * size) / REF_H))

/** body length of an ant v2 in units of its H (to size it in the nest) */
export const antV2Length = () => 5 * ANTV2.bodySize

/** draw one ant (already moved with follow) around screen point (cx, cy), radius pad (px).
 *  Letters on a grid starting at (gx, gy); black cell behind every letter. */
export function drawAntV2At(ctx: CanvasRenderingContext2D, ant: AntV2, H: number, proj: Proj, cx: number, cy: number, pad: number,
  font: string, gx: number, gy: number, clip: [number, number, number, number]) {
  const S = ANTV2
  // same letters-per-ant as the study (its stage is about REF_H tall): letters grow with the zoom
  const fs = antV2Font(H, proj.k ?? 1, ant.m.size)
  ctx.font = `${fs}px ${font}`
  ctx.textBaseline = 'top'
  const cw = ctx.measureText('M').width || fs * 0.6
  const lh = Math.round(fs * S.lineHeight)
  const x0 = Math.max(clip[0], cx - pad), y0 = Math.max(clip[1], cy - pad), x1 = Math.min(clip[2], cx + pad), y1 = Math.min(clip[3], cy + pad)
  if (x1 <= x0 || y1 <= y0) return
  const c0 = Math.floor((x0 - gx) / cw), r0 = Math.floor((y0 - gy) / lh)
  const cols = Math.ceil((x1 - gx) / cw) - c0, rows = Math.ceil((y1 - gy) / lh) - r0
  if (cols <= 0 || rows <= 0) return
  const m = matcherFor(font, fs, cw, lh)
  const sx = m.sx, sy = m.sy
  if (hidden.width < cols * sx) hidden.width = cols * sx
  if (hidden.height < rows * sy) hidden.height = rows * sy
  hctx.setTransform(1, 0, 0, 1, 0, 0)
  hctx.fillStyle = '#000'
  hctx.fillRect(0, 0, cols * sx, rows * sy)
  const kx = sx / cw, ky = sy / lh
  hctx.setTransform(kx, 0, 0, ky, -(gx + c0 * cw) * kx, -(gy + r0 * lh) * ky)
  ant.draw(hctx, H, proj)
  const txt = m.convert(hctx.getImageData(0, 0, cols * sx, rows * sy).data, cols, rows)
  txt.forEach((line, y) => {
    if (!line.trim()) return
    const Y = gy + (r0 + y) * lh
    if (S.nestBack) {
      ctx.fillStyle = '#000'
      for (let x = 0; x < line.length; x++) if (line[x] !== ' ') ctx.fillRect(gx + (c0 + x) * cw - 0.5, Y, cw + 1, lh)
    }
    ctx.fillStyle = ant.queen ? S.queenColor : S.nestColor
    ctx.shadowColor = glowRgba()
    ctx.shadowBlur = ant.queen ? S.queenGlow : 0
    ctx.fillText(line, gx + c0 * cw, Y)
    ctx.shadowBlur = 0
  })
}
