// CATERPILLAR — crawls along a HORIZONTAL layout line, spins a cocoon there and comes out
// as a shining swallowtail (looks: swallowtail.ts, flight: butterfly.ts), which flies on over the screen.
// Settings: CATERPILLAR below (final values from the studio: src/ascii/final.json).
//
// Life (all planned from the seed, so everyone sees the same one):
//   crawl (it comes out from behind the end of the line, stops now and then and looks around)
//   -> spin (curls up, silk threads grow around it) -> cocoon (rests, wiggles now and then)
//   -> hatch (the cocoon opens, the wings unfold) -> fly
// Up to "fly" everything follows from the AGE alone (no memory of the last frame): a
// newcomer or a tab from the background is at the right place at once.
// Places are measured on the reference screen (spider.ts); each screen maps them to its line.
//
// Walking like the real one: a wave runs from the tail to the head; only the parts inside the
// wave are lifted and move, all others stand still on the line (feet never slide).

import { applyFinal } from '../tune'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'
import { seededRandom } from '../../seagull/engine'
import { BUTTERFLY, Butterfly } from './butterfly'
import { SWALLOWTAIL, Sparkles, drawSwallowtail } from './swallowtail'
import { REF_H, REF_LINES, REF_W, SPIDER, layoutLines, mixHex, refMapper, type Line, type Lines } from './spider'

type P2 = [number, number]

export const CATERPILLAR = {
  // ---- look ----
  size: 0.115, // body length, part of the screen height
  parts: 11, // body parts (with the head)
  thick: 0.72, // how fat (part of the distance between two parts)
  hairs: 1.3, // length of the spines (part of the thickness, 0 = none)
  fontSize: 5,
  lineHeight: 1.15,
  color: '#7a7a7a',
  letters: LETTER_SETS.symbols,
  contrast: 1.8,
  minInk: 0.06,
  ink: 0.7, // body 0..1
  inkDark: 0.1, // the rings between the parts
  // ---- crawling ----
  speed: 0.022, // screen heights per second
  stride: 1.4, // how far one wave carries it (in body parts)
  hump: 0.9, // how high the wave lifts the body (part of the thickness x 2)
  stops: [1, 3] as P2, // stops on the way
  stopTime: [2, 4.5] as P2, // seconds it looks around
  look: 38, // how high it lifts its head then (degrees)
  // ---- cocoon ----
  spinTime: 14, // seconds until the cocoon is finished
  threads: 22, // silk threads
  cocoonTime: [45, 90] as P2, // seconds it sleeps
  hatchTime: 8, // seconds until the butterfly flies off
  cocoonLong: 0.3, // half length (part of the body length)
  cocoonFat: 0.17, // half height (part of the body length)
  // ---- game (app) ----
  firstSpawn: [90, 300] as P2, // seconds until the first one (leader)
  spawnEvery: [240, 720] as P2, // seconds between two
  points: 1, // catch the caterpillar
  butterflyPoints: 5, // wait for its butterfly and catch that
}
applyFinal(CATERPILLAR, 'caterpillar')

// ============================ the lines ==============================

export type CatLine = 'foot' | 'chat'
/** the horizontal lines: foot = above the sidebar footer, chat = above the text chat */
export type CatLines = { foot: Line; chat: Line; all: Lines }
const REF_FOOT_L = REF_LINES['foot-t']!
const REF_CHAT_L: Line = { x1: REF_LINES['side-r']!.x1, y1: 680, x2: REF_LINES['people-l']!.x1, y2: 680 }
const REF_OF = { foot: REF_FOOT_L, chat: REF_CHAT_L }

/** my own lines in canvas px. A line that is missing here (phone) = the bottom of the screen. */
export function catLines(root: ParentNode, canvas: HTMLCanvasElement): CatLines {
  const all = layoutLines(root, canvas)
  const W = canvas.clientWidth, H = canvas.clientHeight
  const c = canvas.getBoundingClientRect()
  const k = c.width / (W || 1) || 1
  const floor: Line = { x1: 0, y1: H - 1, x2: W, y2: H - 1 }
  const r = root.querySelector('.drawer')?.getBoundingClientRect()
  const y = r && r.width > 0 ? (r.top - c.top) / k : -1
  const chat = r && y > 0 && y < H ? { x1: (r.left - c.left) / k, y1: y, x2: (r.right - c.left) / k, y2: y } : floor
  return { foot: all['foot-t'] ?? floor, chat, all }
}

// ============================ one caterpillar ==============================

export type Stage = 'crawl' | 'spin' | 'cocoon' | 'hatch' | 'fly'
type Leg = { t0: number; t1: number; d0: number; len: number }
/** seconds it needs to start / stop walking */
const RAMP = 0.8
/** the empty cocoon fades this long after the butterfly left (s) */
const SHELL_S = 8
const clamp = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (v: number) => {
  const x = clamp(v)
  return x * x * (3 - 2 * x)
}

export class Caterpillar {
  readonly id: string
  readonly seed: number
  readonly line: CatLine
  readonly dir: 1 | -1
  age = 0
  done = false
  /** where it is on MY screen (centre) + size factor */
  sx = 0
  sy = 0
  sk = 1
  butterfly: Butterfly
  sparkles = new Sparkles()
  private legs: Leg[] = []
  private walk: number // how far the head goes (px, reference screen)
  private tSpin: number
  private tCocoon: number
  private tHatch: number
  private tFly: number
  private threads: { a: number; b: number; bend: number }[] = []
  private wig: number

  constructor(id: string, seed: number) {
    this.id = id
    this.seed = seed
    const S = CATERPILLAR
    const rnd = seededRandom(seed)
    const r = (a: number, b: number) => a + rnd() * (b - a)
    this.line = rnd() < 0.6 ? 'chat' : 'foot'
    this.dir = rnd() < 0.5 ? 1 : -1
    const L = REF_OF[this.line].x2 - REF_OF[this.line].x1
    const body = this.body
    this.walk = this.line === 'chat' ? r(0.25, 0.6) * L : Math.min(L - 12, r(1.7, 2.6) * body)
    const stops = Math.round(r(S.stops[0], S.stops[1]))
    // the way in pieces; the first one at least until the whole body is out
    const cuts = Array.from({ length: stops }, () => r(Math.min(0.9, (body * 1.1) / this.walk), 0.92)).sort((a, b) => a - b)
    const v = S.speed * REF_H
    let t = 0, d = 0
    for (const c of [...cuts, 1]) {
      const len = c * this.walk - d
      if (len < 8 && c !== 1) continue
      const T = len / v + RAMP
      this.legs.push({ t0: t, t1: t + T, d0: d, len })
      d += len
      t += T + r(S.stopTime[0], S.stopTime[1])
    }
    this.tSpin = this.legs[this.legs.length - 1].t1 + 0.6
    this.tCocoon = this.tSpin + S.spinTime
    this.tHatch = this.tCocoon + r(S.cocoonTime[0], S.cocoonTime[1])
    this.tFly = this.tHatch + S.hatchTime
    this.wig = r(0, 10)
    for (let i = 0; i < S.threads; i++) this.threads.push({ a: r(0, Math.PI * 2), b: r(1.9, 3.6), bend: r(-0.7, 0.7) })
    this.butterfly = new Butterfly(id, Math.floor(rnd() * 4294967296))
    this.butterfly.scale = SWALLOWTAIL.size / BUTTERFLY.size
  }

  /** body length (px, reference screen) */
  get body() {
    return CATERPILLAR.size * REF_H
  }
  get stage(): Stage {
    const a = this.age
    return a < this.tSpin ? 'crawl' : a < this.tCocoon ? 'spin' : a < this.tHatch ? 'cocoon' : a < this.tFly ? 'hatch' : 'fly'
  }
  /** what a catch is worth now (0 = safe in its cocoon) */
  get points() {
    const s = this.stage
    return s === 'crawl' ? CATERPILLAR.points : s === 'fly' ? CATERPILLAR.butterflyPoints : 0
  }
  /** studio: jump to a part of its life */
  jumpTo(s: 'spin' | 'hatch') {
    this.advance(Math.max(0, (s === 'spin' ? this.tSpin : this.tHatch) - 1 - this.age))
  }

  /** middle of the body / cocoon along the line, from the line's start (reference px) */
  get mid() {
    const d = this.dist(Math.min(this.age, this.tSpin)).d - this.body / 2
    return this.dir > 0 ? d : REF_OF[this.line].x2 - REF_OF[this.line].x1 - d
  }
  /** the middle of the cocoon, px above the line */
  get cocoonUp() {
    return this.body * CATERPILLAR.cocoonFat
  }

  /** where the head is at a time: distance, how much it walks (0..1), how much it looks around (0..1) */
  private dist(t: number) {
    const v = CATERPILLAR.speed * REF_H
    let look = 0
    for (let i = 0; i < this.legs.length; i++) {
      const g = this.legs[i]
      if (t < g.t0) {
        const p = this.legs[i - 1].t1
        look = smooth((t - p) / 0.9) * smooth((g.t0 - t) / 0.9)
        return { d: g.d0, go: 0, look, at: t - p }
      }
      if (t < g.t1) {
        const a = t - g.t0, b = g.t1 - t
        const ramp = Math.min(RAMP, (g.t1 - g.t0) / 2)
        const full = g.len / (g.t1 - g.t0 - ramp) // = v, a bit different on very short pieces
        const d = a < ramp ? (full * a * a) / (2 * ramp) : b < ramp ? g.len - (full * b * b) / (2 * ramp) : full * (a - ramp / 2)
        return { d: g.d0 + d, go: Math.min(1, a / ramp, b / ramp) * Math.min(1, full / v), look, at: 0 }
      }
    }
    return { d: this.walk, go: 0, look: 0, at: 0 }
  }

  /** the reference screen place of the butterfly when it leaves the cocoon */
  private birth(): P2 {
    const l = REF_OF[this.line]
    return [l.x1 + this.mid, l.y1 - this.cocoonUp * 2 - this.butterfly.span(REF_H) * 0.38]
  }

  advance(dt: number) {
    const before = this.age
    this.age += dt
    if (this.age < this.tHatch) return
    const b = this.butterfly
    b.scale = SWALLOWTAIL.size / BUTTERFLY.size
    if (before < this.tFly) {
      // it sits on the cocoon; the wings unfold slowly, open and close
      const q = (Math.min(this.age, this.tFly) - this.tHatch) / CATERPILLAR.hatchTime
      const [x, y] = this.birth()
      b.sitAt(x, y, 0.12 + 0.88 * smooth((q - 0.35) / 0.4) * (0.6 + 0.4 * Math.cos(q * 26)))
    }
    for (let t = this.age - Math.max(before, this.tFly); t > 1e-6 && !b.done; t -= 0.1) b.update(Math.min(0.1, t), REF_W, REF_H, REF_LINES)
    if (b.done && this.age > this.tFly + SHELL_S) this.done = true
  }

  /** put it on my screen */
  place(W: number, H: number, lines: CatLines) {
    const l = lines[this.line], ref = REF_OF[this.line]
    const k = (this.sk = H / REF_H)
    const cx = l.x1 + (this.mid / (ref.x2 - ref.x1)) * (l.x2 - l.x1)
    this.sx = cx
    this.sy = l.y1
    // the butterfly flies on the shared screen, but starts exactly at MY cocoon: the
    // difference melts away in its first seconds
    const b = this.butterfly, m = refMapper(W, H, lines.all)
    const [bx, by] = this.birth()
    const melt = 1 - smooth((this.age - this.tFly) / 4)
    b.sx = m.x(b.x) + (cx - m.x(bx)) * melt
    b.sy = m.y(b.y) + (l.y1 + (by - ref.y1) * k - m.y(by)) * melt
    b.sk = k
  }

  /** 0..1: how much of the cocoon is there */
  private get silk() {
    return clamp((this.age - this.tSpin) / CATERPILLAR.spinTime)
  }
  /** the empty cocoon after the hatch: 1 -> 0 */
  get shell() {
    return 1 - clamp((this.age - this.tFly) / SHELL_S)
  }
  get wings() {
    return smooth((this.age - this.tHatch - CATERPILLAR.hatchTime * 0.25) / (CATERPILLAR.hatchTime * 0.5))
  }

  /** Draw caterpillar / cocoon. Origin = middle of the body on the line, y up is negative, reference px. */
  draw(h: CanvasRenderingContext2D) {
    const st = this.stage
    if (st === 'crawl' || st === 'spin') this.drawBody(h)
    if (st !== 'crawl' && this.shell > 0) this.drawCocoon(h)
  }

  private drawBody(h: CanvasRenderingContext2D) {
    const S = CATERPILLAR
    const n = Math.max(4, Math.round(S.parts))
    const gap = this.body / n
    const R = gap * S.thick
    const w = this.dist(Math.min(this.age, this.tSpin))
    const D = S.stride * gap
    const DUTY = 0.42
    const up = R * 1.35 // the body stands on short legs
    const pts: { x: number; y: number; lift: number }[] = []
    for (let i = 0; i < n; i++) {
      // the wave starts at the tail (i = n-1) and runs to the head (i = 0)
      const lag = ((n - 1 - i) / (n - 1)) * 0.9
      const ph = w.d / D - lag
      const p = clamp((ph - Math.floor(ph)) / DUTY)
      const moved = D * (Math.floor(ph) + smooth(p) + lag - 0.5 + DUTY / 2)
      const lift = Math.sin(Math.PI * p) * w.go
      pts.push({ x: moved - w.d - (i + 0.5) * gap + this.body / 2, y: -up - lift * S.hump * R * 2, lift })
    }
    // looking around: the front parts rise and sway
    const spin = this.silk
    const F = Math.min(4, n - 2)
    const weave = spin > 0 ? smooth(spin * 8) * (1 - smooth((spin - 0.45) / 0.2)) : 0
    const look = Math.max(w.look, weave)
    if (look > 0) {
      const sway = spin > 0 ? Math.sin(this.age * 2.6) * 0.75 : Math.sin(w.at * 2.1) * 0.3
      for (let i = F - 1; i >= 0; i--) {
        const a = look * (((F - i) / F) * S.look * (Math.PI / 180) * (1 + sway))
        const q = pts[i + 1]
        const x = q.x + Math.cos(a) * gap, y = q.y - Math.sin(a) * gap
        pts[i] = { x: pts[i].x + (x - pts[i].x) * look, y: pts[i].y + (y - pts[i].y) * look, lift: 1 }
      }
    }
    // spinning: it pulls itself together inside the silk and disappears behind it
    const curl = smooth(spin / 0.4)
    const fade = 1 - smooth((spin - 0.45) / 0.4)
    if (fade <= 0) return
    for (const p of pts) p.x *= 1 - 0.5 * curl

    h.save()
    h.scale(this.dir, 1)
    h.globalAlpha = fade
    h.lineCap = 'round'
    // Like a real one, not cute (user): a long body in one piece with thin rings, a small head
    // without eyes or feelers, stiff spines, thin legs in front and thick stumps behind.
    const grey = (v: number) => `rgb(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)})`
    const fat = (i: number) => R * (i === 0 ? 0.62 : i === 1 ? 0.85 : i === n - 1 ? 0.6 : i === n - 2 ? 0.85 : 1)
    for (let i = 1; i < n; i++) {
      const { x, y, lift } = pts[i]
      const r = fat(i)
      h.strokeStyle = grey(0.8)
      if (S.hairs > 0) {
        h.lineWidth = R * 0.16
        const tall = R * S.hairs * (i % 2 ? 1 : 0.7)
        line(h, x, y - r * 0.8, x - R * 0.55, y - r - tall)
        if (i % 2) line(h, x, y - r * 0.8, x + R * 0.35, y - r - tall * 0.75)
      }
      if (lift > 0.95 || i === 4 || i === 5) continue // no legs in the middle
      h.lineWidth = R * (i < 4 ? 0.2 : 0.45)
      line(h, x, y + r * 0.6, x + (i < 4 ? R * 0.3 : 0), y + R * 1.35)
    }
    // the body: thick pieces from part to part, no gaps
    h.strokeStyle = grey(S.ink)
    for (let i = n - 1; i > 0; i--) {
      h.lineWidth = fat(i) + fat(i - 1)
      line(h, pts[i].x, pts[i].y, pts[i - 1].x, pts[i - 1].y)
    }
    // thin dark rings between the parts
    h.strokeStyle = grey(S.inkDark)
    h.lineWidth = R * 0.4
    h.lineCap = 'butt'
    for (let i = n - 1; i > 0; i--) {
      const a = pts[i], b = pts[i - 1]
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const nx = (-(b.y - a.y) / len) * R, ny = ((b.x - a.x) / len) * R
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
      line(h, mx - nx, my - ny, mx + nx, my + ny)
    }
    h.restore()
  }

  private drawCocoon(h: CanvasRenderingContext2D) {
    const S = CATERPILLAR
    const A = this.body * S.cocoonLong, B = this.cocoonUp
    const silk = this.silk
    const open = smooth((this.age - this.tHatch) / (S.hatchTime * 0.35))
    // wiggles: now and then, more and more often before it hatches
    const near = smooth(1 - (this.tHatch - this.age) / 12)
    const t = this.age + this.wig
    const burst = silk < 1 || open >= 1 ? 0 : Math.max(near * 0.8, smooth((Math.sin(t * 0.55) - 0.86) / 0.1))
    h.save()
    h.globalAlpha = this.shell
    h.rotate(Math.sin(t * 13) * 0.07 * burst)
    h.translate(0, -B)
    h.lineCap = 'round'
    // threads that hold it on the line
    const grey = (v: number) => `rgb(${v},${v},${v})`
    h.strokeStyle = grey(120)
    h.lineWidth = B * 0.12
    const q = smooth(silk * 5)
    for (const s of [-1, 1]) for (const f of [1.25, 1.6]) line(h, s * A * 0.8, B * 0.1, s * A * (0.8 + (f - 0.8) * q), B * (0.1 + 0.9 * q))
    // body of the cocoon, fuller while the threads grow
    const fill = smooth((silk - 0.25) / 0.7)
    h.fillStyle = grey(Math.round(45 * fill))
    if (fill > 0) oval(h, A, B)
    h.save()
    h.beginPath()
    h.ellipse(0, 0, A * 1.02, B * 1.02, 0, 0, Math.PI * 2)
    h.clip()
    const shown = silk * this.threads.length
    this.threads.forEach((th, i) => {
      const part = clamp(shown - i)
      if (part <= 0) return
      h.strokeStyle = grey(i % 3 ? 130 : 255)
      h.lineWidth = B * (i % 3 ? 0.1 : 0.15)
      h.beginPath()
      for (let j = 0; j <= 8 * part; j++) {
        const u = j / 8
        const g = th.a + th.b * u
        const rr = 1 - Math.sin(Math.PI * u) * (0.45 + 0.4 * th.bend)
        h.lineTo(Math.cos(g) * A * rr, Math.sin(g) * B * rr)
      }
      h.stroke()
    })
    h.restore()
    if (silk > 0.6) {
      h.strokeStyle = grey(Math.round(230 * smooth((silk - 0.6) / 0.4)))
      h.lineWidth = B * 0.14
      h.beginPath()
      h.ellipse(0, 0, A, B, 0, 0, Math.PI * 2)
      h.stroke()
    }
    // it opens at the top
    if (open > 0) {
      h.fillStyle = '#000'
      h.beginPath()
      h.moveTo(-A * 0.62 * open, -B * 1.3)
      h.lineTo(-A * 0.3 * open, -B * 0.25)
      h.lineTo(-A * 0.08, -B * 0.55 * open)
      h.lineTo(A * 0.14 * open, B * 0.35 * open)
      h.lineTo(A * 0.34 * open, -B * 0.4)
      h.lineTo(A * 0.62 * open, -B * 1.3)
      h.fill()
    }
    h.restore()
  }
}

const line = (h: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) => {
  h.beginPath()
  h.moveTo(x1, y1)
  h.lineTo(x2, y2)
  h.stroke()
}
const oval = (h: CanvasRenderingContext2D, a: number, b: number) => {
  h.beginPath()
  h.ellipse(0, 0, a, b, 0, 0, Math.PI * 2)
  h.fill()
}

// ============================ the layer ==============================

/** Canvas that shows caterpillars (and their butterflies) as letters. */
export class CaterpillarLayer {
  list: Caterpillar[] = []
  private ctx: CanvasRenderingContext2D
  private hidden = document.createElement('canvas')
  private hctx = this.hidden.getContext('2d', { willReadFrequently: true })!
  private matcher: ShapeAscii | null = null
  private key = ''
  private lines: CatLines | null = null
  readonly font: string
  W = 0
  H = 0
  cols = 0
  rows = 0
  cellW = 3
  lineH = 6

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    this.font = getComputedStyle(canvas).fontFamily || 'monospace'
    this.resize()
  }

  private settingsKey() {
    const S = CATERPILLAR
    return [S.fontSize, S.lineHeight, S.letters, S.minInk, document.fonts?.status].join('|')
  }

  resize() {
    const S = CATERPILLAR
    const { canvas, ctx } = this
    this.W = canvas.clientWidth
    this.H = canvas.clientHeight
    const dpr = window.devicePixelRatio || 1
    canvas.width = this.W * dpr
    canvas.height = this.H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.font = `${S.fontSize}px ${this.font}`
    ctx.textBaseline = 'top'
    this.cellW = ctx.measureText('M').width || 3
    this.lineH = Math.round(S.fontSize * S.lineHeight)
    this.cols = Math.ceil(this.W / this.cellW)
    this.rows = Math.ceil(this.H / this.lineH)
    this.matcher = new ShapeAscii(this.font, S.fontSize, this.cellW, this.lineH, {
      chars: S.letters, sub: [6, 9], contrast: S.contrast, minInk: S.minInk,
    })
    this.key = this.settingsKey()
  }

  update(dt: number, lines: CatLines) {
    this.lines = lines
    for (const c of this.list) c.advance(dt)
    this.list = this.list.filter((c) => !c.done)
    for (const c of this.list) {
      c.place(this.W, this.H, lines)
      const out = c.stage === 'fly' && !c.butterfly.done
      if (c.stage !== 'hatch' && !out) continue
      const b = c.butterfly
      c.sparkles.update(Math.min(dt, 0.5), out || c.wings > 0.5, b.sx, b.sy, (b.span(REF_H) / 2) * b.sk, this.H)
    }
  }

  /** The one under (x, y) canvas px that can be caught now, if any. */
  hitTest(x: number, y: number): Caterpillar | null {
    return (
      this.list.find((c) => {
        if (c.stage === 'fly') {
          const b = c.butterfly
          return !b.done && Math.hypot(x - b.sx, y - (b.sy + b.bobY * b.sk)) <= b.span(this.H) * 0.6
        }
        const half = (c.body / 2 + 6) * c.sk
        return c.points > 0 && Math.abs(x - c.sx) <= half && y <= c.sy + 6 && y >= c.sy - c.body * 0.45 * c.sk
      }) ?? null
    )
  }

  /** where it is now, 0..1 of my screen (for the catch wave) */
  spot(c: Caterpillar) {
    const b = c.stage === 'fly' ? c.butterfly : c
    return { x: b.sx / (this.W || 1), y: b.sy / (this.H || 1) }
  }

  /** One picture as letters: the letter grid moves WITH the animal (no jumping from cell to cell). */
  private stamp(x: number, y: number, halfW: number, above: number, below: number, k: number, color: string, paint: (h: CanvasRenderingContext2D) => void) {
    const { ctx, hctx, hidden, cellW, lineH } = this
    const m = this.matcher!
    const cl = Math.ceil((halfW * k) / cellW), up = Math.ceil((above * k) / lineH), down = Math.ceil((below * k) / lineH)
    const bw = cl * 2, bh = up + down
    if (x + cl * cellW < 0 || x - cl * cellW > this.W || y + down * lineH < 0 || y - up * lineH > this.H) return
    const pw = bw * m.sx, ph = bh * m.sy
    if (hidden.width < pw || hidden.height < ph) {
      hidden.width = Math.max(hidden.width, pw)
      hidden.height = Math.max(hidden.height, ph)
    }
    hctx.setTransform(1, 0, 0, 1, 0, 0)
    hctx.fillStyle = '#000'
    hctx.fillRect(0, 0, pw, ph)
    hctx.setTransform((m.sx / cellW) * k, 0, 0, (m.sy / lineH) * k, cl * m.sx, up * m.sy)
    paint(hctx)
    const data = hctx.getImageData(0, 0, pw, ph).data
    ctx.fillStyle = color
    ctx.font = `${CATERPILLAR.fontSize}px ${this.font}`
    m.convert(data, bw, bh).forEach((text, r) => {
      if (text.trim()) ctx.fillText(text, x - cl * cellW, y + (r - up) * lineH)
    })
  }

  /** Draw all of them (clears the canvas first). */
  draw() {
    const S = CATERPILLAR
    const { ctx } = this
    if (this.key !== this.settingsKey()) this.resize()
    this.matcher!.setContrast(S.contrast)
    ctx.clearRect(0, 0, this.W, this.H)
    if (!this.lines) return
    for (const c of this.list) {
      const l = this.lines[c.line]
      if (c.stage !== 'fly' || c.shell > 0) {
        // it comes out from BEHIND the end of the line: nothing is drawn past it
        ctx.save()
        ctx.beginPath()
        ctx.rect(l.x1, 0, l.x2 - l.x1, this.H)
        ctx.clip()
        this.stamp(c.sx, l.y1, c.body * 0.8, c.body * 0.65, 0, c.sk, S.color, (h) => c.draw(h))
        ctx.restore()
      }
      const b = c.butterfly
      if ((c.stage === 'hatch' && c.wings > 0) || (c.stage === 'fly' && !b.done)) {
        // it lights up while the wings unfold, then shines like the spider on its web
        const lit = c.stage === 'hatch' ? c.wings : 1
        const span = b.span(REF_H)
        ctx.shadowColor = SPIDER.glowColor
        ctx.shadowBlur = SPIDER.glowBlur * lit
        this.stamp(b.sx, b.sy + b.bobY * b.sk, span * 0.65, span * 0.65, span * 0.7, b.sk, mixHex(S.color, SPIDER.glowColor, lit), (h) =>
          drawSwallowtail(h, b, (span / 2) * (0.2 + 0.8 * lit)))
        ctx.shadowBlur = 0
      }
      c.sparkles.draw(ctx, this.font)
    }
  }
}

// ============================ studio runner ==============================

/** Runs one caterpillar after the other on a canvas for the studio. */
export function startCaterpillar(canvas: HTMLCanvasElement, opt: { linesRoot?: ParentNode; onlyButterfly?: boolean } = {}) {
  const layer = new CaterpillarLayer(canvas)
  if (import.meta.env.DEV) (window as unknown as { __studioCaterpillars: CaterpillarLayer }).__studioCaterpillars = layer
  let raf = 0, last = performance.now(), n = 0
  const spawn = () => {
    layer.list = [new Caterpillar(`studio${n++}`, Math.floor(Math.random() * 4294967296))]
    if (opt.onlyButterfly) layer.list[0].jumpTo('hatch')
  }
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (!layer.list.length) spawn()
    layer.update(dt, catLines(opt.linesRoot ?? document, canvas))
    layer.draw()
  }
  const onDown = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    const k = r.width / (layer.W || 1) || 1
    const c = layer.hitTest((e.clientX - r.left) / k, (e.clientY - r.top) / k)
    if (c) layer.list = layer.list.filter((o) => o !== c)
  }
  const ro = new ResizeObserver(() => layer.resize())
  ro.observe(canvas)
  canvas.addEventListener('pointerdown', onDown)
  raf = requestAnimationFrame(loop)
  return {
    stop: () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
    },
    newOne: spawn,
    toCocoon: () => layer.list[0]?.jumpTo('spin'),
    toButterfly: () => layer.list[0]?.jumpTo('hatch'),
  }
}
