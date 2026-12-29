// SPIDER — a long-legged ASCII spider (like a harvestman / "daddy long-legs").
// Settings: SPIDER below (final values from the studio: src/ascii/final.json).
//
// Two ways to move (`mode`):
//  - 'lines' (the app): a route like the gull's. It enters at one side, walks along
//    the bottom edge, the top edge or the sidebar footer line, and at each vertical
//    layout line (sidebar | middle | online list) it turns: low -> climbs up,
//    high -> goes down; then walks on and leaves on the other side. Feet grip the
//    line, the long legs bow out to both sides. The route comes from a seed, so every
//    user sees the same spider (points follow each user's own layout).
//  - 'floor' (studio only): it wanders on the screen as on a floor, knees up (3D look).
//
// Legs: 8 legs, thigh + shin, 2-bone IK. Feet stay planted and step in two groups
// (L1 R2 L3 R4 / R1 L2 R3 L4). Drawn white on a hidden canvas, then letters are
// picked by SHAPE (src/ascii/shapeAscii.ts) -> legs become / \ | _ ' , : letters.

import { applyFinal } from '../tune'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'
import { seededRandom } from '../../seagull/engine'

type P2 = [number, number]

export const SPIDER = {
  mode: 'lines' as 'lines' | 'floor', // climb the layout lines (app) or walk on a floor (studio)
  // ---- look ----
  fontSize: 10, // letter size (smaller = finer legs)
  lineHeight: 1.15,
  color: '#7a7a7a', // letter colour
  letters: LETTER_SETS.symbols, // letters it may use
  contrast: 1.8, // sharper letter edges (1 = off)
  minInk: 0.06, // less ink than this = empty cell
  legWidth: 2.6, // leg thickness (px on the hidden canvas, before letters)
  legInk: 0.75, // leg brightness 0..1 (lower = thin letters - / \ , higher = # @)
  bodySize: 0.018, // body radius, part of the screen height
  headSize: 0.55, // head size, part of the body size
  // ---- legs ----
  legLength: 0.2, // full leg length (thigh + shin), part of the screen height
  thigh: 0.45, // part of the leg that is the thigh (rest = shin)
  reach: 0.7, // how far the feet stand from the body (part of leg length)
  legSpread: [28, 150] as P2, // angle of the front pair .. back pair (degrees from forward)
  grip: 0.18, // lines: feet this far beside the line (part of leg length; 0 = exactly on it)
  bodyHeight: 0.3, // floor: body height above the floor (part of leg length)
  tilt: 0.55, // floor: how much height shows on screen (0 = straight from above)
  // ---- moving ----
  speed: 0.05, // floor: walking speed (screen widths / s)
  lineSpeed: 0.05, // lines: climbing speed (screen heights / s)
  turn: 1.8, // floor: how fast it turns (radians / s)
  stepAt: 0.32, // a foot steps when it is this far from its rest place (part of leg length)
  stepTime: 0.16, // seconds for one step
  stepLift: 0.18, // how high a foot lifts (part of leg length)
  bob: 0.04, // floor: body moves up/down with the steps
  pause: [0.5, 2.5] as P2, // seconds it stands still at a stop
  pauseChance: 0.35, // floor: chance to stand still at each new target
  stops: [1, 3] as P2, // lines: how many pauses on the way
  floorPoints: [1, 2] as P2, // lines: free walking points in each area between the lines
  climbLength: [0.2, 0.5] as P2, // lines: how far it climbs / goes down a line (part of the height)
  followMouse: false, // floor: walk towards the mouse instead of wandering
  margin: 0.12, // floor: stay this far from the screen edge
  // ---- game (app) ----
  firstSpawn: [30, 180] as P2, // seconds until the first spider (leader)
  spawnEvery: [90, 420] as P2, // seconds between spiders
  hitRadius: 0.45, // click this close to the body counts (part of leg length)
  // ---- web (a spider that reaches a corner builds a web there and stays on it) ----
  webChance: 0.3, // chance that the route ends in a corner (top / bottom of a line, or the sidebar footer corner)
  webTime: 30, // seconds to build the web
  webSize: 0.16, // web size (part of the screen height)
  webInset: 0.35, // web corner this far from the real corner (part of leg length)
  webRadials: 7, // spokes (incl. the two edge threads)
  webRings: 9, // cross threads between the spokes
  webJitter: 0.06, // uneven threads (0 = perfect)
  webSag: 0.08, // free threads hang down this much (part of their length)
  webDense: 2, // cross threads closer together near the corner (1 = even)
  webGaps: 0.12, // chance a cross thread piece is missing
  webTangle: 20, // short tangled threads in the corner
  webStrays: 0, // loose loops out of the edge (to a point in the air or on a wall, and back); 0 = a clean outer edge (user, 2026-12-11: the pointed tips looked untidy)
  webInk: 0.5, // thread brightness 0..1
  webWidth: 1, // thread thickness (px on the hidden canvas)
  webSpeed: 0.025, // walking speed on the finished web (screen heights / s)
  webPause: [0.5, 2] as P2, // seconds it sits still on the web
  webPauseChance: 0.15, // chance to sit still at each crossing
  webPoints: 5, // points for catching a spider in its web (building or done)
  maxWebs: 2, // at most this many webs at once (more spiders just walk past)
  webFade: 1.5, // seconds the web fades after its spider is caught
  // ---- finished web: the spider glows + sparkles float off it ----
  glowColor: '#f4f4f4', // spider colour on its finished web
  glowBlur: 6, // soft light around its letters (px)
  glowIn: 1.2, // seconds to light up
  sparkRate: 4, // sparkles per second
  sparkLife: [1.2, 2.8] as P2, // seconds a sparkle lives
  sparkSpeed: 0.02, // how fast they float (screen heights / s)
  sparkSize: 8, // sparkle letter size (px)
  sparkColor: '#ffffff',
  sparkGlow: 6, // soft light around a sparkle (px)
  sparkLetters: "*+.'`", // letters a sparkle may be
}
applyFinal(SPIDER, 'spider')

// ============================ layout lines ==============================

export type LineId = 'side-r' | 'people-l' | 'foot-t'
export type Line = { x1: number; y1: number; x2: number; y2: number }
export type Lines = Partial<Record<LineId, Line>>

/**
 * The layout lines in canvas px, from the DOM under `root`:
 *  side-r   = right edge of .sidebar (top -> bottom)
 *  people-l = left edge of .people   (top -> bottom)
 *  foot-t   = top edge of .sidebar-foot (left -> the sidebar line)
 * On a phone (no columns) there are no vertical lines: the spider just walks across.
 */
export function layoutLines(root: ParentNode, canvas: HTMLCanvasElement): Lines {
  const cr = canvas.getBoundingClientRect()
  const k = cr.width / (canvas.clientWidth || 1) || 1
  const X = (x: number) => (x - cr.left) / k, Y = (y: number) => (y - cr.top) / k
  const H = canvas.clientHeight
  const box = (sel: string) => {
    const el = root.querySelector(sel)
    const r = el?.getBoundingClientRect()
    return r && r.width > 0 && r.height > 0 ? r : null
  }
  const narrow = (r: DOMRect | null) => !!r && r.width < (cr.width / k) * 0.6
  const side = box('.sidebar'), people = box('.people'), foot = box('.sidebar-foot')
  const lines: Lines = {}
  if (side && narrow(side)) {
    const x = X(side.right) - 0.5
    lines['side-r'] = { x1: x, y1: 0, x2: x, y2: H }
    if (foot) lines['foot-t'] = { x1: X(side.left), y1: Y(foot.top), x2: x, y2: Y(foot.top) }
  }
  if (people && narrow(people) && narrow(side)) {
    const x = X(people.left) + 0.5
    lines['people-l'] = { x1: x, y1: 0, x2: x, y2: H }
  }
  return lines
}
// ===================== one shared reference screen =====================
// Screens differ (sizes, column widths), so the animals move on ONE fixed reference
// screen - the same for everyone, so they are at the same place at the same time - and
// every screen maps that onto its own layout: the reference column lines land exactly
// on my column lines (piecewise straight in x and y), sizes scale with my height.
export const REF_W = 1536
export const REF_H = 730
const REF_SIDE = 250, REF_PEOPLE = REF_W - 210, REF_FOOT = 600
export const REF_LINES: Lines = {
  'side-r': { x1: REF_SIDE, y1: 0, x2: REF_SIDE, y2: REF_H },
  'foot-t': { x1: 0, y1: REF_FOOT, x2: REF_SIDE, y2: REF_FOOT },
  'people-l': { x1: REF_PEOPLE, y1: 0, x2: REF_PEOPLE, y2: REF_H },
}
export type RefMap = { x: (v: number) => number; y: (v: number) => number; k: number }
/** reference screen -> my screen (my size + my layout lines) */
export function refMapper(W: number, H: number, lines: Lines): RefMap {
  const ax: P2[] = [[0, 0]]
  if (lines['side-r']) ax.push([REF_SIDE, lines['side-r'].x1])
  if (lines['people-l']) ax.push([REF_PEOPLE, lines['people-l'].x1])
  ax.push([REF_W, W])
  const ay: P2[] = [[0, 0]]
  if (lines['foot-t'] && lines['foot-t'].y1 > 0 && lines['foot-t'].y1 < H) ay.push([REF_FOOT, lines['foot-t'].y1])
  ay.push([REF_H, H])
  // straight between the anchors; outside the screen the end piece goes on
  const pw = (a: P2[], v: number) => {
    let i = 0
    while (i < a.length - 2 && v > a[i + 1][0]) i++
    const [r0, s0] = a[i], [r1, s1] = a[i + 1]
    return s0 + ((v - r0) * (s1 - s0)) / Math.max(1e-6, r1 - r0)
  }
  return { x: (v) => pw(ax, v), y: (v) => pw(ay, v), k: H / REF_H }
}

// ============================ route ==============================
// Like the gull: the route is planned once from the seed (same for everyone).
// It MIXES free walking and climbing:
//   enter at one side -> walk freely over the screen (1–2 points) -> reach the next
//   vertical layout line -> climb a part of it (LOW? climb up; HIGH? go down) ->
//   leave the line and walk freely again (between the lines) -> next line -> ...
//   -> leave the screen on the other side.
// Free walking = normal walking pose; on a line = climbing pose.
// Each user turns the plan into points on their own layout (their own lines).

type Plan = {
  dir: 1 | -1
  startY: number // 0..1 of the screen height
  endY: number
  /** per area between the lines (3 areas): free walking points (x = 0..1 of the area) */
  areas: P2[][]
  /** per vertical line in walking order: where it gets on and off (0..1 of the height) */
  climbs: { line: LineId; inY: number; outY: number }[]
  pauses: { at: number; time: number }[]
  /** the route ends in a corner and the spider builds a web there (null = it walks out) */
  web: { climb: number; at: 'top' | 'bottom' | 'foot'; side: 1 | -1 } | null
}
type SegKind = 'floor' | 'line'

// ============================ one spider ==============================

/** a web in a corner: the weaving walk (steps; lay[i] = the step from i to i+1 lays a thread) + crossings */
type Web = {
  real: P2; c: P2; steps: P2[]; lay: boolean[]; done: boolean; R: number
  /** crossings + the threads between them (walking on the finished web) */
  nodes: P2[]; adj: { to: number; pts: P2[] }[][]
  /** finished web: the spider glows (0..1) and sparkles float off it */
  glow: number; sparks: Spark[]; sparkWait: number
}
type Spark = { x: number; y: number; vx: number; vy: number; sway: number; wob: number; ph: number; age: number; life: number; ch: string; tw: number }

type Leg = {
  side: -1 | 1 // -1 = left, +1 = right
  angle: number // rest direction (radians from forward)
  group: 0 | 1 // step group
  foot: P2 // planted foot (px)
  from: P2
  to: P2
  t: number // step progress 0..1, or -1 = planted
}

const DEG = Math.PI / 180
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** mix two #rrggbb colours (t = 0 -> a, 1 -> b) */
export function mixHex(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) || 0)
  const A = p(a), B = p(b)
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`
}

export class Spider {
  readonly id: string
  private rnd: () => number
  x = 0
  y = 0
  heading = 0
  /** where it is on MY screen (x, y mapped from the reference screen) + size factor */
  sx = 0
  sy = 0
  sk = 1
  legs: Leg[] = []
  private lastGroup: 0 | 1 = 1
  private placed = false
  done = false // left the screen
  /** 0 = walking pose (horizontal path, knees up), 1 = climbing pose (vertical line, knees out) */
  climb = 0
  /** +1 = knees point up the screen, -1 = down (walking along the top edge, like on a ceiling) */
  private upSign = 1
  // lines mode: plan (from the seed) + progress along this user's path
  private plan: Plan
  private path: P2[] = []
  private kinds: SegKind[] = [] // 'floor' (free walking) or 'line' (climbing), per segment
  private pathKey = ''
  private seg = 0 // current segment of the path
  private f = 0 // 0..1 along it
  private pauseAt = 0 // index of the next pause in plan.pauses
  private wait = 0
  /** 'route' = walking its route, 'weave' = building its web, 'web' = living on it */
  phase: 'route' | 'weave' | 'web' = 'route'
  /** seconds since it came (sent to newcomers, so they see it at the same place) */
  age = 0
  /** caught while in its web: the web fades out (1 .. 0), the spider is gone */
  gone = false
  fade = 1
  /** the corner its route ends in (set by buildPath) and its web */
  private corner: { real: P2; c: P2; u: P2; v: P2 } | null = null
  web: Web | null = null
  /** 0..1: how much it has moved over from the layout's places to its web's places (see screenPos) */
  onWeb = 0
  private node = 0 // web walking: the crossing it is going to
  private prevNode = -1
  private weaveSpeed = 0
  // floor mode
  private target: P2 = [0, 0]
  private moving = true

  readonly seed: number

  constructor(id: string, seed: number) {
    this.id = id
    this.seed = seed
    this.rnd = seededRandom(seed)
    this.plan = this.makePlan()
  }

  private r(a: number, b: number) {
    return a + this.rnd() * (b - a)
  }

  /** the route plan, from the seed only (no screen sizes): the same for everyone */
  private makePlan(): Plan {
    const S = SPIDER
    const dir: 1 | -1 = this.rnd() < 0.5 ? 1 : -1
    const y = () => this.r(0.15, 0.85)
    const startY = y()
    const areas: P2[][] = []
    for (let i = 0; i < 3; i++) {
      const n = Math.round(this.r(S.floorPoints[0], S.floorPoints[1]))
      // points go forward through the area (sorted), at random heights
      const xs = Array.from({ length: n }, () => this.r(0.2, 0.8)).sort((a, b) => a - b)
      areas.push(xs.map((x) => [x, y()] as P2))
    }
    const order: LineId[] = dir > 0 ? ['side-r', 'people-l'] : ['people-l', 'side-r']
    const climbs = order.map((line) => {
      const inY = y()
      const len = this.r(S.climbLength[0], S.climbLength[1])
      // low -> climb up, high -> go down
      const outY = Math.min(0.9, Math.max(0.1, inY > 0.5 ? inY - len : inY + len))
      return { line, inY, outY }
    })
    const endY = y()
    // pauses at random places along the whole route (0..1 of its segments)
    const n = Math.round(this.r(S.stops[0], S.stops[1]))
    const pauses = Array.from({ length: n }, () => ({ at: this.r(0.08, 0.92), time: this.r(S.pause[0], S.pause[1]) }))
      .sort((a, b) => a.at - b.at)
    // a web? Which line, which end (going up -> the top corner, down -> the bottom one; on the
    // sidebar line it may stop at the footer corner on the way), which side of the line
    const wantWeb = this.rnd() < S.webChance
    const ci = this.rnd() < 0.5 ? 0 : 1
    const side: 1 | -1 = this.rnd() < 0.5 ? -1 : 1
    const footFirst = this.rnd() < 0.5
    let web: Plan['web'] = null
    if (wantWeb) {
      const c = climbs[ci]
      const up = c.inY > 0.5
      const footY = REF_FOOT / REF_H
      const passesFoot = c.line === 'side-r' && (up ? c.inY > footY : c.inY < footY)
      web = passesFoot && footFirst ? { climb: ci, at: 'foot', side: -1 } : { climb: ci, at: up ? 'top' : 'bottom', side }
    }
    return { dir, startY, endY, areas, climbs, pauses, web }
  }

  /** which corner its web takes (two webs never share one); '' = no web */
  get webKey() {
    const w = this.plan.web
    return w ? `${this.plan.climbs[w.climb].line}:${w.at}:${w.side}` : ''
  }
  /** this spider walks past (the corner is taken, or there are enough webs) */
  cancelWeb() {
    if (this.phase !== 'route') return
    this.plan.web = null
    this.pathKey = ''
  }
  /** studio: this spider will build a web */
  forceWeb() {
    if (this.plan.web) return
    const c = this.plan.climbs[0]
    this.plan.web = { climb: 0, at: c.inY > 0.5 ? 'top' : 'bottom', side: this.rnd() < 0.5 ? -1 : 1 }
    this.pathKey = ''
  }

  /** the plan as points on this user's layout (+ the kind of every segment) */
  private buildPath(W: number, H: number, lines: Lines): { pts: P2[]; kinds: SegKind[] } {
    const { dir, areas, climbs } = this.plan
    const out = this.L(H) * 1.5 + 4 // start / end outside the screen
    const startX = dir > 0 ? -out : W + out, endX = dir > 0 ? W + out : -out
    const present = climbs.filter((c) => lines[c.line])
    const pts: P2[] = [[startX, this.plan.startY * H]]
    const kinds: SegKind[] = []
    const add = (p: P2, kind: SegKind) => {
      pts.push(p)
      kinds.push(kind)
    }
    if (present.length === climbs.length) {
      // area edges in walking order: screen side, line, line, other side
      const xs = [dir > 0 ? 0 : W, ...climbs.map((c) => lines[c.line]!.x1), dir > 0 ? W : 0]
      const web = this.plan.web
      for (let i = 0; i < areas.length; i++) {
        for (const [fx, fy] of areas[i]) add([lerp(xs[i], xs[i + 1], fx), fy * H], 'floor')
        const c = climbs[i]
        if (!c) continue
        const x = xs[i + 1]
        add([x, c.inY * H], 'floor') // walk to the line
        if (web && web.climb === i) {
          // climb on to the corner and build the web there (the route ends here)
          const foot = web.at === 'foot' ? lines['foot-t'] : undefined
          const at = foot ? 'foot' : web.at === 'foot' ? (c.inY > 0.5 ? 'top' : 'bottom') : web.at
          const cy = foot ? foot.y1 : at === 'top' ? 0 : H
          // v = along the line, away from the corner; the footer corner's web hangs ABOVE the
          // footer line (in the sidebar), so there v points up too
          const v: P2 = [0, at === 'top' ? 1 : -1]
          const u: P2 = [at === 'foot' ? -1 : web.side, 0]
          const ins = SPIDER.webInset * this.L(H)
          const corner: P2 = [x + (u[0] + v[0]) * ins, cy + (u[1] + v[1]) * ins]
          add([x, cy + v[1] * ins], 'line')
          add(corner, 'line')
          this.corner = { real: [x, cy], c: corner, u, v }
          return { pts, kinds }
        }
        add([x, c.outY * H], 'line') // climb along it
      }
    } else {
      // no columns (phone): only free walking across the screen
      const all = areas.flatMap((area, i) => area.map(([fx, fy]) => [(i + fx) / 3, fy] as P2))
      for (const [fx, fy] of all) add([lerp(dir > 0 ? 0 : W, dir > 0 ? W : 0, fx), fy * H], 'floor')
    }
    this.corner = null
    add([endX, this.plan.endY * H], 'floor')
    return { pts, kinds }
  }

  // ---------- legs ----------
  private L(H: number) {
    return SPIDER.legLength * H
  }

  /** direction of the current path segment */
  private segDir(): P2 {
    const a = this.path[this.seg], b = this.path[this.seg + 1]
    if (!a || !b) return [Math.cos(this.heading), Math.sin(this.heading)]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
  }

  /**
   * Rest place of a foot: the walking pose (feet around the body) mixed with the
   * climbing pose (feet along the vertical line, a bit beside it) by `climb`.
   */
  private restFoot(leg: Leg, H: number): P2 {
    const S = SPIDER
    const R = S.reach * this.L(H)
    const a = this.heading + leg.side * leg.angle
    const walk: P2 = [this.x + Math.cos(a) * R, this.y + Math.sin(a) * R]
    const k = this.climb
    if (k <= 0.001) return walk
    const [dx, dy] = this.segDir()
    const nx = -dy, ny = dx
    const along = Math.cos(leg.angle) * R
    const beside = Math.sin(leg.angle) * S.grip * this.L(H) * leg.side
    const grip: P2 = [this.x + dx * along + nx * beside, this.y + dy * along + ny * beside]
    return [lerp(walk[0], grip[0], k), lerp(walk[1], grip[1], k)]
  }

  private makeLegs(H: number) {
    const [a0, a1] = SPIDER.legSpread
    this.legs = []
    for (let i = 0; i < 4; i++) {
      const angle = lerp(a0, a1, i / 3) * DEG
      for (const side of [-1, 1] as const) {
        const group = ((i + (side > 0 ? 1 : 0)) % 2) as 0 | 1
        const leg: Leg = { side, angle, group, foot: [0, 0], from: [0, 0], to: [0, 0], t: -1 }
        leg.foot = this.restFoot(leg, H)
        this.legs.push(leg)
      }
    }
  }

  private stepLegs(dt: number, H: number, speedPx: number) {
    if (this.phase === 'route') this.stepLegsRoute(dt, H, speedPx)
    else this.stepLegsWeb(dt, H, speedPx)
  }

  /** normal walking (the route): exactly as before the web feature */
  private stepLegsRoute(dt: number, H: number, speedPx: number) {
    const S = SPIDER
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
    // the group that waited longest goes first, if any of its feet is too far
    for (const g of [this.lastGroup === 0 ? 1 : 0, this.lastGroup] as (0 | 1)[]) {
      const group = this.legs.filter((l) => l.group === g)
      if (!group.some((l) => far(l) > limit)) continue
      const ahead = speedPx * S.stepTime * 0.8 // land where the body will be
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

  /** weaving / on the web: faster steps, lagging feet catch up */
  private stepLegsWeb(dt: number, H: number, speedPx: number) {
    const S = SPIDER
    // fast (e.g. weaving): quicker steps, so the feet keep up with the body
    const stepTime = speedPx > 0 ? Math.max(0.05, Math.min(S.stepTime, (S.stepAt * this.L(H) * 0.9) / speedPx)) : S.stepTime
    for (const leg of this.legs) {
      if (leg.t < 0) continue
      leg.t += dt / Math.max(0.03, stepTime)
      if (leg.t >= 1) {
        leg.t = -1
        leg.foot = leg.to
      } else {
        const k = leg.t * leg.t * (3 - 2 * leg.t)
        leg.foot = [lerp(leg.from[0], leg.to[0], k), lerp(leg.from[1], leg.to[1], k)]
      }
    }
    const limit = S.stepAt * this.L(H)
    const far = (l: Leg) => {
      const r = this.restFoot(l, H)
      return Math.hypot(l.foot[0] - r[0], l.foot[1] - r[1])
    }
    const ahead = speedPx * stepTime * 0.8 // land where the body will be
    // a foot left far behind (sharp turn, fast walk) steps at once, whatever its group
    for (const l of this.legs) {
      if (l.t >= 0 || Math.hypot(l.foot[0] - this.x, l.foot[1] - this.y) < this.L(H) * 0.85) continue
      const r = this.restFoot(l, H)
      l.from = l.foot
      l.to = [r[0] + Math.cos(this.heading) * ahead, r[1] + Math.sin(this.heading) * ahead]
      l.t = 0
    }
    if (this.legs.some((l) => l.t >= 0)) return
    // the group that waited longest goes first, if any of its feet is too far
    for (const g of [this.lastGroup === 0 ? 1 : 0, this.lastGroup] as (0 | 1)[]) {
      const group = this.legs.filter((l) => l.group === g)
      if (!group.some((l) => far(l) > limit)) continue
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

  // ---------- moving ----------
  /** lines mode: follow the route (rail -> vertical line -> rail -> … -> other side). */
  updateLines(dt: number, W: number, H: number, lines: Lines) {
    const S = SPIDER
    this.age += dt
    if (this.phase !== 'route') return this.updateWeb(dt, H)
    // (re)build the path when the layout changes; progress (segment + f) is kept
    const key = [W, H, ...Object.values(lines).map((l) => `${l!.x1 | 0},${l!.y1 | 0}`)].join('|')
    if (key !== this.pathKey) {
      const built = this.buildPath(W, H, lines)
      this.path = built.pts
      this.kinds = built.kinds
      this.pathKey = key
      this.seg = Math.min(this.seg, this.path.length - 2)
    }
    const segs = this.path.length - 1
    const pos = () => {
      const a = this.path[this.seg], b = this.path[this.seg + 1]
      return [lerp(a[0], b[0], this.f), lerp(a[1], b[1], this.f)] as P2
    }
    // climbing only on vertical lines; on horizontal paths it walks normally
    const vertical = () => this.kinds[this.seg] === 'line'
    if (!this.placed) {
      ;[this.x, this.y] = pos()
      const [dx, dy] = this.segDir()
      this.heading = Math.atan2(dy, dx)
      this.climb = vertical() ? 1 : 0
      this.upSign = 1
      this.makeLegs(H)
      this.placed = true
    }
    let speedPx = 0
    if (this.wait > 0) {
      this.wait -= dt
    } else {
      // walk along the path; segments are passed in order, corners are turns
      let move = S.lineSpeed * H * dt
      speedPx = S.lineSpeed * H
      while (move > 0 && this.seg < segs) {
        const a = this.path[this.seg], b = this.path[this.seg + 1]
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const left = (1 - this.f) * len
        if (move < left) {
          this.f += move / len
          move = 0
        } else {
          move -= left
          this.seg++
          this.f = 0
        }
      }
      // a planned pause? (positions are parts of the whole route: segment + f)
      const p = this.plan.pauses[this.pauseAt]
      if (p && (this.seg + this.f) / segs >= p.at) {
        this.wait = p.time
        this.pauseAt++
      }
      if (this.seg >= segs) {
        if (this.corner) this.startWeave(H)
        else this.done = true
        return
      }
    }
    ;[this.x, this.y] = pos()
    // turn smoothly towards the walking direction (corners)
    const [dx, dy] = this.segDir()
    this.heading += wrapAngle(Math.atan2(dy, dx) - this.heading) * Math.min(1, dt * 8)
    // pose: soft change at the corners (~0.2 s)
    this.climb += ((vertical() ? 1 : 0) - this.climb) * Math.min(1, dt * 6)
    // near the top edge the knees hang down (like on a ceiling), else they point up
    if (!vertical()) this.upSign = this.y < this.L(H) * 1.5 ? -1 : 1
    this.stepLegs(dt, H, speedPx)
  }

  /** points for catching it: a spider at its web is worth more */
  get points() {
    return this.phase === 'route' ? 1 : Math.max(1, Math.round(SPIDER.webPoints))
  }
  /** caught: a spider at its web leaves the web behind, fading; others just go */
  leave() {
    if (this.phase === 'route') this.done = true
    else this.gone = true
  }

  /**
   * Plan the web in the corner (from the seed, the same for everyone) and the
   * spider's weaving walk. Like a real corner web (photos, 2026-12-08): dense in the
   * corner and thinner outwards, every free thread sags a little (gravity = down on the
   * screen), the outer edge hangs in curves, uneven spokes and gaps, a tangle in the
   * corner and a few loose threads. Order: frame (wall, sagging edge, wall), spokes,
   * cross threads outside -> in, tangle, loose threads. It takes `webTime` seconds.
   */
  private startWeave(H: number) {
    const S = SPIDER
    const k = this.corner!
    const R = S.webSize * H
    const n = Math.max(3, Math.round(S.webRadials)), m = Math.max(1, Math.round(S.webRings))
    const J = S.webJitter
    const jit = (amt = J) => 1 + (this.rnd() * 2 - 1) * amt
    // (r, a) around the web corner; a = 0 along the wall u, PI/2 along the wall v
    const pt = (r: number, a: number): P2 => [k.c[0] + r * (Math.cos(a) * k.u[0] + Math.sin(a) * k.v[0]), k.c[1] + r * (Math.cos(a) * k.u[1] + Math.sin(a) * k.v[1])]
    // keep a point inside the corner (never through the walls)
    const inside = (p: P2): P2 => {
      const dx = p[0] - k.c[0], dy = p[1] - k.c[1]
      const a = Math.max(0, dx * k.u[0] + dy * k.u[1]), b = Math.max(0, dx * k.v[0] + dy * k.v[1])
      return [k.c[0] + a * k.u[0] + b * k.v[0], k.c[1] + a * k.u[1] + b * k.v[1]]
    }
    /** a free thread from p to q, sagging down by `sag` x its length (a few points) */
    const curve = (p: P2, q: P2, sag: number): P2[] => {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1])
      const steps = Math.max(2, Math.min(10, Math.round(len / 8)))
      const cx = (p[0] + q[0]) / 2, cy = (p[1] + q[1]) / 2 + sag * len * jit(0.5)
      return Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps, s = 1 - t
        return inside([s * s * p[0] + 2 * s * t * cx + t * t * q[0], s * s * p[1] + 2 * s * t * cy + t * t * q[1]])
      })
    }
    const straight = (p: P2, q: P2): P2[] => [p, q]
    const rev = (pts: P2[]) => [...pts].reverse()

    // spokes: uneven angles, each ending a bit nearer / further (edge spokes lie on the walls)
    const ang = Array.from({ length: n }, (_, i) => (i / (n - 1)) * (Math.PI / 2) + (i > 0 && i < n - 1 ? (this.rnd() - 0.5) * (0.9 / n) : 0))
    const len = ang.map((a) => (R / Math.pow(Math.pow(Math.cos(a), 1.6) + Math.pow(Math.sin(a), 1.6), 1 / 1.6)) * jit(J * 2))
    const ends = ang.map((a, i) => pt(len[i], a))
    // cross threads: closer together near the corner (dense there, thin outside)
    const ringS = Array.from({ length: m }, (_, j) => 0.1 + 0.8 * Math.pow(1 - (m > 1 ? j / (m - 1) : 0), S.webDense))
    const ring = ringS.map((s) => ang.map((a, i) => pt(len[i] * s * jit(), a)))
    const sag = S.webSag

    // the weaving walk: points + "this step lays a thread"
    const steps: P2[] = [k.c]
    const lay: boolean[] = []
    let at: P2 = k.c
    const walk = (pts: P2[], l: boolean) => {
      for (const p of pts.slice(1)) {
        steps.push(p)
        lay.push(l)
      }
      at = pts[pts.length - 1]
    }
    const thread = (pts: P2[]) => {
      if (Math.hypot(at[0] - pts[0][0], at[1] - pts[0][1]) > 0.5) walk([at, pts[0]], false)
      walk(pts, true)
    }
    // the walkable web: crossings (nodes) + threads between them (both ways)
    const nodes: P2[] = [], adj: { to: number; pts: P2[] }[][] = []
    const node = (p: P2) => (nodes.push(p), adj.push([]), nodes.length - 1)
    const join = (a: number, b: number, pts: P2[]) => {
      adj[a].push({ to: b, pts })
      adj[b].push({ to: a, pts: rev(pts) })
    }
    const ringN = ring.map((r) => r.map((p) => node(p)))
    const endN = ends.map((p) => node(p))

    // 1. frame: out along one wall, the sagging outer edge across, back along the other wall
    const edge: P2[][] = []
    for (let i = n - 1; i > 0; i--) edge.push(curve(ends[i], ends[i - 1], sag * 1.5))
    thread(straight(k.c, ends[n - 1]))
    for (const e of edge) thread(e)
    thread(straight(ends[0], k.c))
    edge.forEach((e, x) => join(endN[n - 1 - x], endN[n - 2 - x], e))
    // 2. spokes (tight: straight)
    for (let i = 1; i < n - 1; i++) {
      thread(straight(k.c, ends[i]))
      walk(straight(ends[i], k.c), false)
    }
    for (let i = 0; i < n; i++) {
      join(endN[i], ringN[0][i], straight(ends[i], ring[0][i]))
      for (let j = 0; j < m - 1; j++) join(ringN[j][i], ringN[j + 1][i], straight(ring[j][i], ring[j + 1][i]))
    }
    // 3. cross threads, back and forth from the outside in; some pieces missing (gaps)
    walk(straight(at, ring[0][0]), false)
    for (let j = 0; j < m; j++) {
      const order = j % 2 ? [...ang.keys()].reverse() : [...ang.keys()]
      if (j > 0) walk(straight(at, ring[j][order[0]]), false) // along the spoke to the next ring
      for (let x = 1; x < order.length; x++) {
        const a = order[x - 1], b = order[x]
        if (this.rnd() < S.webGaps) {
          walk(straight(at, ring[j][b]), false)
          continue
        }
        const pts = curve(ring[j][a], ring[j][b], sag * (0.5 + 0.5 * ringS[j]))
        thread(pts)
        join(ringN[j][a], ringN[j][b], pts)
      }
    }
    // Every thread end must sit on another thread (user: no stranded threads):
    // 4. a tangle in the corner: short threads between crossings near the corner
    const d2 = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1])
    const inner = [k.c, ...ring.flat()].filter((p) => d2(p, k.c) < R * 0.5)
    for (let t = 0, tries = 0; t < Math.round(S.webTangle) && tries < 400 && inner.length > 2; tries++) {
      const p = inner[Math.floor(this.rnd() * inner.length)], q = inner[Math.floor(this.rnd() * inner.length)]
      const dd = d2(p, q)
      if (dd < R * 0.06 || dd > R * 0.4) continue
      thread(curve(p, q, sag * 2))
      t++
    }
    // 5. loose loops: from one spoke end out to a point (in the air, or on a wall a bit further)
    //    and back to the next spoke end - so the outer point holds two threads
    for (let t = 0; t < Math.round(S.webStrays); t++) {
      if (this.rnd() < 0.4) {
        const onU = this.rnd() < 0.5 // which wall
        const i = onU ? 0 : n - 1, j = onU ? 1 : n - 2
        const w = pt(R * this.r(1.15, 1.5), onU ? 0 : Math.PI / 2)
        thread(curve(ends[j], w, sag * 1.2))
        thread(curve(w, ends[i], 0))
      } else {
        const i = Math.floor(this.rnd() * (n - 1)), j = Math.min(n - 1, i + 1 + Math.floor(this.rnd() * 2))
        const out = pt(((len[i] + len[j]) / 2) * this.r(1.2, 1.45), (ang[i] + ang[j]) / 2 + (this.rnd() - 0.5) * 0.15)
        thread(curve(ends[i], out, sag * 1.5))
        thread(curve(out, ends[j], sag * 1.5))
      }
    }
    // 6. rest in the middle of the inner rings
    const hubI = Math.floor(n / 2)
    walk(straight(at, ring[m - 1][hubI]), false)

    let total = 0
    for (let i = 1; i < steps.length; i++) total += Math.hypot(steps[i][0] - steps[i - 1][0], steps[i][1] - steps[i - 1][1])
    this.web = { real: k.real, c: k.c, steps, lay, done: false, nodes, adj, R, sparks: [], glow: 0, sparkWait: 0 }
    this.phase = 'weave'
    this.path = steps
    this.kinds = this.path.slice(1).map(() => 'line')
    this.seg = 0
    this.f = 0
    this.weaveSpeed = total / Math.max(1, S.webTime)
    this.node = ringN[m - 1][hubI]
  }

  /** weaving, then walking from crossing to crossing on the web (sometimes sitting still) */
  private updateWeb(dt: number, H: number) {
    const S = SPIDER
    const web = this.web!
    this.onWeb = Math.min(1, this.onWeb + dt / 2)
    this.updateSparks(dt, H)
    if (this.gone) {
      this.fade -= dt / Math.max(0.1, S.webFade)
      if (this.fade <= 0) this.done = true
      return
    }
    let speedPx = 0
    if (this.wait > 0) this.wait -= dt
    else {
      speedPx = this.phase === 'weave' ? this.weaveSpeed : S.webSpeed * H
      let move = speedPx * dt
      for (let guard = 0; move > 0 && guard < 64; guard++) {
        const segs = this.path.length - 1
        if (this.seg >= segs) {
          if (this.phase === 'weave') {
            this.phase = 'web'
            web.done = true
          }
          // next crossing: along a thread to a neighbour, not straight back if it can help it
          const from = this.node
          const all = web.adj[from]
          if (!all.length) break
          const opts = all.filter((e) => e.to !== this.prevNode)
          const pick = opts.length ? opts : all
          const e = pick[Math.floor(this.rnd() * pick.length)]
          this.prevNode = from
          this.node = e.to
          this.path = e.pts
          this.kinds = e.pts.slice(1).map(() => 'line')
          this.seg = 0
          this.f = 0
          if (this.rnd() < S.webPauseChance) {
            this.wait = this.r(S.webPause[0], S.webPause[1])
            break
          }
          continue
        }
        const a = this.path[this.seg], b = this.path[this.seg + 1]
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
        const left = (1 - this.f) * len
        if (move < left) {
          this.f += move / len
          move = 0
        } else {
          move -= left
          this.seg++
          this.f = 0
        }
      }
    }
    if (this.seg < this.path.length - 1) {
      const a = this.path[this.seg], b = this.path[this.seg + 1]
      this.x = lerp(a[0], b[0], this.f)
      this.y = lerp(a[1], b[1], this.f)
      const [dx, dy] = this.segDir()
      this.heading += wrapAngle(Math.atan2(dy, dx) - this.heading) * Math.min(1, dt * 8)
    }
    this.climb += (1 - this.climb) * Math.min(1, dt * 6) // flat on the web, legs out
    this.stepLegs(dt, H, speedPx)
  }

  /**
   * Web done: the spider glows brighter and lets little sparkles float off (only a look:
   * Math.random, not the seed - they need not match between screens).
   */
  private updateSparks(dt: number, H: number) {
    const S = SPIDER
    const w = this.web!
    const on = w.done && !this.gone
    w.glow = Math.max(0, Math.min(1, w.glow + (on ? dt / Math.max(0.05, S.glowIn) : -dt / 0.4)))
    for (const p of w.sparks) {
      p.age += dt
      p.x += p.vx * dt + Math.sin(p.age * p.wob + p.ph) * p.sway * dt
      p.y += p.vy * dt
    }
    w.sparks = w.sparks.filter((p) => p.age < p.life)
    if (!on || S.sparkRate <= 0) return
    w.sparkWait -= dt
    while (w.sparkWait <= 0 && w.sparks.length < 60) {
      w.sparkWait += (1 / S.sparkRate) * (0.4 + Math.random() * 1.2)
      const a = Math.random() * Math.PI * 2, v = S.sparkSpeed * H * (0.4 + Math.random() * 0.8)
      const r = S.bodySize * H * 1.5
      const L = S.sparkLetters
      w.sparks.push({
        x: this.x + Math.cos(a) * r, y: this.y + Math.sin(a) * r,
        vx: Math.cos(a) * v * 0.6, vy: Math.sin(a) * v * 0.6 - v, // drift out + float up
        sway: v * 1.5, wob: 2 + Math.random() * 3, ph: Math.random() * 6.3,
        age: 0, life: this.r(S.sparkLife[0], S.sparkLife[1]) * (0.7 + Math.random() * 0.6),
        ch: L[Math.floor(Math.random() * L.length)] || '*', tw: 6 + Math.random() * 10,
      })
    }
  }

  /** the threads laid so far */
  private threads(): [P2, P2][] {
    const w = this.web
    if (!w) return []
    const out: [P2, P2][] = [[w.real, w.c]] // the short anchor thread to the real corner
    const upTo = w.done ? w.lay.length : this.seg
    for (let i = 0; i < Math.min(upTo, w.lay.length); i++) if (w.lay[i]) out.push([w.steps[i], w.steps[i + 1]])
    if (!w.done && this.seg < w.lay.length && w.lay[this.seg]) out.push([w.steps[this.seg], [this.x, this.y]])
    return out
  }

  /** floor mode (studio): wander or follow the mouse. */
  updateFloor(dt: number, W: number, H: number, mouse: { x: number; y: number; on: boolean }) {
    const S = SPIDER
    if (!this.placed) {
      this.x = W / 2
      this.y = H / 2
      this.heading = this.r(-Math.PI, Math.PI)
      this.pick(W, H)
      this.makeLegs(H)
      this.placed = true
    }
    const L = this.L(H)
    if (S.followMouse && mouse.on) {
      this.target = [mouse.x, mouse.y]
      this.moving = Math.hypot(this.target[0] - this.x, this.target[1] - this.y) > L * 0.3
    } else if (!this.moving) {
      this.wait -= dt
      if (this.wait <= 0) this.moving = true
    } else if (Math.hypot(this.target[0] - this.x, this.target[1] - this.y) < L * 0.3) {
      this.pick(W, H)
      if (this.rnd() < S.pauseChance) {
        this.moving = false
        this.wait = this.r(S.pause[0], S.pause[1])
      }
    }
    let v = 0
    if (this.moving) {
      const want = Math.atan2(this.target[1] - this.y, this.target[0] - this.x)
      const d = wrapAngle(want - this.heading)
      this.heading += Math.max(-S.turn * dt, Math.min(S.turn * dt, d))
      v = S.speed * W * (0.35 + 0.65 * Math.max(0, Math.cos(d)))
      this.x += Math.cos(this.heading) * v * dt
      this.y += Math.sin(this.heading) * v * dt
    }
    this.stepLegs(dt, H, v)
  }

  private pick(W: number, H: number) {
    const m = SPIDER.margin
    this.target = [this.r(m, 1 - m) * W, this.r(m, 1 - m) * H]
  }

  // ---------- drawing ----------
  /** Draw on a hidden canvas (already transformed to screen px). */
  draw(h: CanvasRenderingContext2D, H: number, part: 'all' | 'web' | 'body' = 'all') {
    const S = SPIDER
    const len = this.L(H)
    const a = len * S.thigh, b = len * (1 - S.thigh)
    const k = this.climb // 0 = walking pose, 1 = climbing pose (mixed at corners)
    const stepping = this.legs.some((l) => l.t >= 0)
    const bob = stepping ? S.bob * Math.sin(Math.PI * Math.max(0, ...this.legs.map((l) => l.t))) : 0
    const bz = len * (S.bodyHeight + bob) // walking: body above the path
    const tilt = S.tilt * this.upSign
    const br = S.bodySize * H
    const scr = (x: number, y: number, z: number): P2 => [x, y - z * tilt]
    const mix = (p: P2, q: P2): P2 => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)]

    if (this.web && part !== 'body') {
      const wi = Math.round(Math.max(0, Math.min(1, S.webInk)) * 255)
      h.strokeStyle = `rgb(${wi},${wi},${wi})`
      h.lineWidth = S.webWidth
      h.lineCap = 'round'
      h.beginPath()
      for (const [p, q] of this.threads()) {
        h.moveTo(p[0], p[1])
        h.lineTo(q[0], q[1])
      }
      h.stroke()
    }
    if (this.gone || part === 'web') return

    const ink = Math.round(Math.max(0, Math.min(1, S.legInk)) * 255)
    h.strokeStyle = `rgb(${ink},${ink},${ink})`
    h.lineWidth = S.legWidth
    h.lineCap = 'round'
    h.lineJoin = 'round'
    for (const leg of this.legs) {
      const ha = this.heading + leg.side * leg.angle
      const hx = this.x + Math.cos(ha) * br * 0.8, hy = this.y + Math.sin(ha) * br * 0.8
      const lift = leg.t >= 0 ? Math.sin(Math.PI * leg.t) * S.stepLift * len : 0
      // weaving / on the web: never draw a leg longer than it is (a lagging foot is drawn at
      // the leg's reach); normal walking stays exactly as before the web feature
      let foot: P2 = leg.foot
      const fd = Math.hypot(foot[0] - hx, foot[1] - hy), reachMax = (a + b) * 0.97
      if (this.phase !== 'route' && fd > reachMax) foot = [hx + ((foot[0] - hx) * reachMax) / fd, hy + ((foot[1] - hy) * reachMax) / fd]

      // walking pose (3D): the knee bends UP in the plane through hip, foot and "up"
      const hipW: [number, number, number] = [hx, hy, bz]
      const footW: [number, number, number] = [foot[0], foot[1], lift]
      let dx = footW[0] - hipW[0], dy = footW[1] - hipW[1]
      const dz = footW[2] - hipW[2]
      let d = Math.min(Math.hypot(dx, dy, dz), (a + b) * 0.999)
      let ux = dx / (d || 1), uy = dy / (d || 1)
      const uz = dz / (d || 1)
      // weaving / on the web: a foot very near the hip has no real knee place (d < shin - thigh)
      // and the formula threw the knee up to a leg length away -> the knee stays within the
      // thigh's length and the leg folds outwards. Floor walking pose: unchanged on the route.
      const fold = this.phase !== 'route'
      const knee = (v: number) => (fold ? Math.max(-a * 0.3, Math.min(a, v)) : v)
      let along = knee((a * a - b * b + d * d) / (2 * d || 1))
      let up = Math.sqrt(Math.max(0, a * a - along * along))
      let px = -uz * ux, py = -uz * uy
      const pz0 = 1 - uz * uz
      const pl = Math.hypot(px, py, pz0) || 1
      px /= pl; py /= pl
      const kneeW: [number, number, number] = [hipW[0] + ux * along + px * up, hipW[1] + uy * along + py * up, hipW[2] + uz * along + (pz0 / pl) * up]

      // climbing pose (flat 2D): the knee bows OUT to the leg's side; a lifted foot
      // moves a little outwards too
      const ox = -Math.sin(this.heading) * leg.side, oy = Math.cos(this.heading) * leg.side
      const footC: P2 = [foot[0] + ox * lift, foot[1] + oy * lift]
      dx = footC[0] - hx
      dy = footC[1] - hy
      d = Math.min(Math.hypot(dx, dy), (a + b) * 0.999)
      ux = dx / (d || 1)
      uy = dy / (d || 1)
      // climbing pose (lines, weaving, web): the knee always stays within the thigh's length
      along = Math.max(-a * 0.3, Math.min(a, (a * a - b * b + d * d) / (2 * d || 1)))
      up = Math.sqrt(Math.max(0, a * a - along * along))
      let qx = -uy, qy = ux
      if (qx * ox + qy * oy < 0) { qx = -qx; qy = -qy }
      const kneeC: P2 = [hx + ux * along + qx * up, hy + uy * along + qy * up]

      const P0 = mix(scr(...hipW), [hx, hy]), K = mix(scr(...kneeW), kneeC), F = mix(scr(...footW), footC)
      h.beginPath()
      h.moveTo(P0[0], P0[1])
      h.lineTo(K[0], K[1])
      h.lineTo(F[0], F[1])
      h.stroke()
    }
    // body + head (full white = dense letters)
    const [bx, by] = mix(scr(this.x, this.y, bz), [this.x, this.y])
    h.fillStyle = '#fff'
    h.beginPath()
    h.ellipse(bx, by, br, br * 0.8, this.heading, 0, Math.PI * 2)
    h.fill()
    const hr = br * S.headSize
    h.beginPath()
    h.ellipse(bx + Math.cos(this.heading) * br * 1.15, by + Math.sin(this.heading) * br * 1.15, hr, hr * 0.85, this.heading, 0, Math.PI * 2)
    h.fill()
  }

  /** screen box around the spider (px), for drawing and hit tests */
  box(H: number) {
    const pad = this.L(H) * 1.1 + SPIDER.bodySize * H * 2
    const up = this.L(H) * SPIDER.tilt * (1 - this.climb) // walking: knees above / below
    const b = { x0: this.x - pad, y0: this.y - pad - up, x1: this.x + pad, y1: this.y + pad + up }
    const w = this.web
    if (w) {
      for (const [x, y] of [w.real, ...w.steps]) {
        b.x0 = Math.min(b.x0, x - 4)
        b.y0 = Math.min(b.y0, y - 4)
        b.x1 = Math.max(b.x1, x + 4)
        b.y1 = Math.max(b.y1, y + 4)
      }
    }
    return b
  }
}

// ============================ the layer ==============================

/** Canvas that shows spiders as letters. */
export class SpiderLayer {
  spiders: Spider[] = []
  private ctx: CanvasRenderingContext2D
  private hidden = document.createElement('canvas')
  private hctx = this.hidden.getContext('2d', { willReadFrequently: true })!
  private matcher: ShapeAscii | null = null
  private key = ''
  readonly font: string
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
    const S = SPIDER
    return [S.fontSize, S.lineHeight, S.letters, S.minInk, document.fonts?.status].join('|')
  }

  resize() {
    const S = SPIDER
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
    this.matcher = new ShapeAscii(this.font, S.fontSize, this.cellW, this.lineH, {
      chars: S.letters, sub: [6, 9], contrast: S.contrast, minInk: S.minInk,
    })
    this.hidden.width = this.cols * this.matcher.sx
    this.hidden.height = this.rows * this.matcher.sy
    this.key = this.settingsKey()
  }

  /** true = the spiders move on the reference screen (REF_W x REF_H) and are mapped here */
  ref = false
  private map: RefMap | null = null
  /** map the spiders onto my layout (call after updating them on the reference screen) */
  place(lines: Lines) {
    this.ref = true
    this.map = refMapper(this.W, this.H, lines)
  }
  private screenPos() {
    const m = this.ref ? this.map : null
    for (const s of this.spiders) {
      s.sx = m ? m.x(s.x) : s.x
      s.sy = m ? m.y(s.y) : s.y
      s.sk = m ? m.k : 1
      if (m && s.web) {
        // The web hangs on MY corner and never moves; its spider walks on the web, not on the
        // layout. (Before, the web was drawn around the spider's body: on screens with other
        // proportions than the reference one the whole web slid along with every step.)
        const [wx, wy] = this.webPos(s, s.x, s.y)
        const q = s.onWeb * s.onWeb * (3 - 2 * s.onWeb)
        s.sx += (wx - s.sx) * q
        s.sy += (wy - s.sy) * q
      }
    }
  }

  /** a place on the spider's web -> my screen: measured from the corner the web hangs in */
  private webPos(s: Spider, x: number, y: number): P2 {
    const m = this.ref ? this.map : null
    if (!m || !s.web) return [x, y]
    const [cx, cy] = s.web.real
    return [m.x(cx) + (x - cx) * m.k, m.y(cy) + (y - cy) * m.k]
  }

  /** The spider under (x, y) canvas px, if any. */
  hitTest(x: number, y: number): Spider | null {
    this.screenPos()
    const r = SPIDER.hitRadius * SPIDER.legLength * this.H
    return this.spiders.find((s) => !s.gone && Math.hypot(x - s.sx, y - s.sy) <= r) ?? null
  }

  /** Draw all spiders (clears the canvas first). */
  draw() {
    const S = SPIDER
    const { ctx, hctx, cellW, lineH, cols, rows } = this
    if (this.key !== this.settingsKey()) this.resize()
    const m = this.matcher!
    m.setContrast(S.contrast)
    ctx.clearRect(0, 0, this.W, this.H)
    const sx = m.sx, sy = m.sy
    this.screenPos()
    const simH = this.ref ? REF_H : this.H
    for (const sp of this.spiders) {
      const rb = sp.box(simH)
      const b = { x0: sp.sx + (rb.x0 - sp.x) * sp.sk, y0: sp.sy + (rb.y0 - sp.y) * sp.sk, x1: sp.sx + (rb.x1 - sp.x) * sp.sk, y1: sp.sy + (rb.y1 - sp.y) * sp.sk }
      if (sp.web) {
        const [x0, y0] = this.webPos(sp, rb.x0, rb.y0), [x1, y1] = this.webPos(sp, rb.x1, rb.y1)
        b.x0 = Math.min(b.x0, x0)
        b.y0 = Math.min(b.y0, y0)
        b.x1 = Math.max(b.x1, x1)
        b.y1 = Math.max(b.y1, y1)
      }
      const c0 = Math.max(0, Math.floor(b.x0 / cellW)), c1 = Math.min(cols, Math.ceil(b.x1 / cellW))
      const r0 = Math.max(0, Math.floor(b.y0 / lineH)), r1 = Math.min(rows, Math.ceil(b.y1 / lineH))
      const bw = c1 - c0, bh = r1 - r0
      if (bw <= 0 || bh <= 0) continue
      hctx.setTransform(1, 0, 0, 1, 0, 0)
      hctx.fillStyle = '#000'
      hctx.fillRect(c0 * sx, r0 * sy, bw * sx, bh * sy)
      /** reference screen -> my screen, so that (x, y) lands on (mx, my) */
      const around = (mx: number, my: number, x: number, y: number) => {
        hctx.setTransform(sx / cellW, 0, 0, sy / lineH, 0, 0)
        hctx.translate(mx, my)
        hctx.scale(sp.sk, sp.sk)
        hctx.translate(-x, -y)
      }
      const glow = sp.web?.glow ?? 0
      // glowing spider: draw the web alone first, so we know which letters are the spider's
      let webOnly: Uint8ClampedArray | null = null
      if (sp.web) {
        const [cx, cy] = sp.web.real
        around(...this.webPos(sp, cx, cy), cx, cy)
        sp.draw(hctx, simH, 'web')
        if (glow > 0) webOnly = hctx.getImageData(c0 * sx, r0 * sy, bw * sx, bh * sy).data
      }
      around(sp.sx, sp.sy, sp.x, sp.y)
      sp.draw(hctx, simH, 'body')
      const data = hctx.getImageData(c0 * sx, r0 * sy, bw * sx, bh * sy).data
      ctx.fillStyle = S.color
      ctx.font = `${S.fontSize}px ${this.font}`
      ctx.globalAlpha = sp.gone ? Math.max(0, sp.fade) : 1
      const rowsTxt = m.convert(data, bw, bh)
      const bright: string[] = []
      if (webOnly) {
        // a letter belongs to the spider where its drawing added ink on top of the web
        const rw = bw * sx, need = 0.06 * 255 * sx * sy
        rowsTxt.forEach((line, y) => {
          let dim = '', lit = ''
          for (let x = 0; x < line.length; x++) {
            let add = 0
            for (let yy = y * sy; yy < (y + 1) * sy; yy++)
              for (let xx = x * sx; xx < (x + 1) * sx; xx++) {
                const i = (yy * rw + xx) * 4
                add += Math.max(0, data[i] - webOnly![i])
              }
            const mine = add > need && line[x] !== ' '
            dim += mine ? ' ' : line[x]
            lit += mine ? line[x] : ' '
          }
          rowsTxt[y] = dim
          bright[y] = lit
        })
      }
      rowsTxt.forEach((line, y) => {
        if (line.trim()) ctx.fillText(line, c0 * cellW, (r0 + y) * lineH)
      })
      if (webOnly) {
        ctx.fillStyle = mixHex(S.color, S.glowColor, glow)
        ctx.shadowColor = S.glowColor
        ctx.shadowBlur = S.glowBlur * glow
        bright.forEach((line, y) => {
          if (line.trim()) ctx.fillText(line, c0 * cellW, (r0 + y) * lineH)
        })
        ctx.shadowBlur = 0
      }
      // sparkles at exact places, twinkling, fading in and out
      const sparks = sp.web?.sparks
      if (sparks?.length) {
        ctx.font = `${S.sparkSize}px ${this.font}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = S.sparkColor
        ctx.shadowColor = S.sparkColor
        ctx.shadowBlur = S.sparkGlow
        const base = ctx.globalAlpha
        for (const p of sparks) {
          const t = p.age / p.life
          const a = Math.min(1, t * 6) * (1 - t) * (0.55 + 0.45 * Math.sin(p.age * p.tw))
          if (a <= 0.02) continue
          ctx.globalAlpha = base * a
          ctx.fillText(p.ch, ...this.webPos(sp, p.x, p.y))
        }
        ctx.shadowBlur = 0
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
      }
      ctx.globalAlpha = 1
    }
  }
}

// ============================ studio runner ==============================

type StudioOptions = {
  /** where to read the layout lines from (the studio's mock layout) */
  linesRoot?: ParentNode
  /** called when a spider is caught (x, y = 0..1 of the canvas) */
  onCatch?: (x: number, y: number) => void
}

/** Runs spiders on a canvas for the studio. Returns stop() + actions. */
export function startSpider(canvas: HTMLCanvasElement, opt: StudioOptions = {}) {
  const layer = new SpiderLayer(canvas)
  if (import.meta.env.DEV) (window as unknown as { __studioSpiders: SpiderLayer }).__studioSpiders = layer
  const mouse = { x: -1, y: -1, on: false }
  let wait = 0.3, raf = 0, last = performance.now(), n = 0
  const spawn = () => {
    // a new walking spider; spiders at their webs stay (only the old walker goes)
    const sp = new Spider(`studio${n++}`, Math.floor(Math.random() * 4294967296))
    const webs = layer.spiders.filter((s) => s.phase !== 'route' && !s.gone)
    if (webs.length >= SPIDER.maxWebs || webs.some((s) => s.webKey === sp.webKey)) sp.cancelWeb()
    layer.spiders = [...layer.spiders.filter((s) => s.phase !== 'route'), sp]
  }
  /** a spider that surely builds a web (old webs stay; a taken corner -> it walks past) */
  const spawnWeb = () => {
    const sp = new Spider(`studio${n++}`, Math.floor(Math.random() * 4294967296))
    sp.forceWeb()
    if (layer.spiders.some((s) => s.web && s.webKey === sp.webKey)) sp.cancelWeb()
    layer.spiders = [...layer.spiders.filter((s) => s.phase !== 'route'), sp]
  }
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (!layer.spiders.some((s) => s.phase === 'route')) {
      wait -= dt
      if (wait <= 0) {
        spawn()
        wait = 1.2
      }
    }
    if (SPIDER.mode === 'lines') {
      const lines = layoutLines(opt.linesRoot ?? document, canvas)
      for (const s of layer.spiders) s.updateLines(dt, layer.W, layer.H, lines)
    } else {
      for (const s of layer.spiders) s.updateFloor(dt, layer.W, layer.H, mouse)
    }
    layer.spiders = layer.spiders.filter((s) => !s.done)
    layer.draw()
  }
  const pos = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    const k = r.width / (layer.W || 1) || 1
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }
  }
  const onMove = (e: PointerEvent) => {
    const p = pos(e)
    mouse.x = p.x
    mouse.y = p.y
    mouse.on = p.x >= 0 && p.y >= 0 && p.x <= layer.W && p.y <= layer.H
  }
  const onDown = (e: PointerEvent) => {
    const p = pos(e)
    const s = layer.hitTest(p.x, p.y)
    if (!s) return
    s.leave()
    opt.onCatch?.(s.x / layer.W, s.y / layer.H)
  }
  const ro = new ResizeObserver(() => layer.resize())
  ro.observe(canvas)
  window.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerdown', onDown)
  raf = requestAnimationFrame(loop)
  return {
    stop: () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      window.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerdown', onDown)
    },
    newSpider: spawn,
    webSpider: spawnWeb,
  }
}
