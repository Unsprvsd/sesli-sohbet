// LUDO BOARD — the board and the pawns of Kızma Birader in the look of the cards (cards.ts,
// deck.ts): pitch black, sharp cut corners, thin glowing lines, the inside filled with small
// noisy letters. The pawns are small 3D crystals made of flat sides (PAWN_SHAPES): every side
// is black + letters by the light, every edge is a thin bright line; the head floats and turns.
// The board is painted once onto a picture; the pawns are drawn live. Rules: src/games/kizma.ts.

import { applyFinal } from '../tune'
import { FLY_MS, HOME, PAWNS, RING, STEP_MS, act, emptyState, running, setSeats, tick } from '../../games/kizma'

export const LUDO = {
  // the card colours (CARDS.neon)
  colorA: '#ff2b2b',
  colorB: '#1e9bff',
  colorC: '#ffd21a',
  colorD: '#22e05a',
  line: '#f2f2ff', // normal squares
  // lines
  lineWidth: 1,
  lineBright: 0.5, // normal squares
  colorBright: 0.95, // coloured squares + homes
  glow: 0.3,
  glowSize: 4,
  // squares
  square: 0.42, // half width, part of a cell
  cut: 0.15, // cut corners, part of a cell
  arrows: true,
  // letters
  letters: '@%#&*+=$0123456789ABCDEFGHKLMNPRSTUVXYZ',
  fontSize: 4,
  fieldBright: 0.3, // normal squares
  fieldColor: 0.55, // coloured squares + homes
  // pawns
  pawn: 'sign', // a key of PAWN_SHAPES
  pawnSize: 1,
  pawnLetters: 1, // how bright the letters on the sides are
  pawnGlow: 0.25,
  pawnGap: 2.5, // black space round a pawn (px), so it does not melt into its square
  pawnEdges: 0.45, // the lines inside a pawn (its outline is always bright)
  spin: 0.7, // how fast the head turns
  hop: 0.35, // how high a pawn hops, part of a cell
  // light
  glints: 0.6, // sparks of light that run along the lines
}
applyFinal(LUDO, 'ludo')

type Ctx = CanvasRenderingContext2D
type P = [number, number]
const CELLS = 11.6
const EDGE = 0.88 // (a bit more room above: the pawns are tall)

const mixTo = (hex: string, k: number, alpha = 1) => {
  // k 0..1 = black -> the colour, 1..2 = the colour -> white
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0)
  return `rgba(${c.map((v) => Math.round(k <= 1 ? v * k : v + (255 - v) * Math.min(1, k - 1))).join()},${alpha})`
}
const hash = (a: number, b: number) => {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return h - Math.floor(h)
}
export const colorOf = (c: number) => [LUDO.colorA, LUDO.colorB, LUDO.colorC, LUDO.colorD][c]

// ---------------------------------------------------------------- places (cells 0..10)
const turnRight = ([x, y]: P, times: number): P => (times % 4 ? turnRight([10 - y, x], (times % 4) - 1) : [x, y])
const ARM: P[] = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0]]
const ringPlace = (i: number): P => turnRight(ARM[i % 10], Math.floor(i / 10))
const HOMES: P[] = [[0.35, 0.35], [1.65, 0.35], [0.35, 1.65], [1.65, 1.65]]
/** where pawn i of a colour stands (before the board is turned to the viewer) */
function placeOf(color: number, i: number, pos: number): P {
  if (pos === HOME) return turnRight(HOMES[i], color)
  if (pos >= RING) return turnRight([pos - RING + 1, 5], color)
  return ringPlace((pos + color * 10) % RING)
}

type Side = { color: number; pawns: number[] }
type Pawn = { color: number; i: number; pos: number; path: P[]; t0: number; fly: boolean }

/** A pawn = parts from the foot up; a part = rings [height, radius] with n flat sides (in parts
 *  of the pawn's height). `float` = hovers up and down a little, `turn` = turns with this speed. */
type Part = { sides: number; rings: P[]; at?: number; float?: number; turn?: number } | Flat | Limbs
/** ... or a flat sign standing upright, like the signs on the cards: the right half of its
 *  outline as [x, height], mirrored; `holes` = the same, left black with a thin line */
/** ... or one closed body grown from limbs: smooth lines of [x, height, half thickness]. They
 *  melt together: one outline round everything, no lines inside. */
type Limbs = { limbs: [number, number, number][][] }
type Flat = { flat: P[]; holes?: P[][]; float?: number }
export const PAWN_SHAPES: Record<string, Part[]> = {
  // from the user's own drawing: a big curled head, a thin twisted trunk, curling roots
  root: [
    {
      limbs: [
        // trunk + head, up and round into the curl
        [[0.03, 0.17, 0.1], [0.01, 0.27, 0.085], [0, 0.38, 0.055], [-0.02, 0.47, 0.052], [-0.09, 0.56, 0.062], [-0.18, 0.67, 0.074], [-0.18, 0.82, 0.08], [-0.06, 0.925, 0.075], [0.1, 0.91, 0.066], [0.2, 0.8, 0.056], [0.17, 0.675, 0.046], [0.06, 0.63, 0.038], [-0.02, 0.7, 0.03], [0.01, 0.78, 0.02], [0.07, 0.77, 0.006]],
        // the corner of the head
        [[0.13, 0.9, 0.05], [0.2, 0.92, 0.025], [0.26, 0.9, 0.003]],
        // thorns on the trunk
        [[0.01, 0.36, 0.045], [0.08, 0.44, 0.026], [0.14, 0.51, 0.016], [0.19, 0.5, 0.004]],
        [[-0.01, 0.34, 0.04], [-0.09, 0.39, 0.022], [-0.14, 0.45, 0.003]],
        // roots: along the ground left + right, then down
        [[0, 0.24, 0.075], [-0.14, 0.22, 0.042], [-0.27, 0.2, 0.026], [-0.38, 0.25, 0.003]],
        [[0.03, 0.24, 0.08], [0.17, 0.2, 0.048], [0.3, 0.19, 0.032], [0.39, 0.13, 0.024], [0.45, 0.17, 0.016], [0.42, 0.22, 0.004]],
        [[-0.02, 0.2, 0.08], [-0.14, 0.12, 0.048], [-0.24, 0.03, 0.034], [-0.35, 0.01, 0.026], [-0.38, 0.09, 0.018], [-0.32, 0.11, 0.004]],
        [[0, 0.18, 0.085], [-0.06, 0.06, 0.046], [-0.05, -0.04, 0.032], [0.02, -0.05, 0.022], [0.03, 0.01, 0.005]],
        [[0.04, 0.18, 0.085], [0.13, 0.08, 0.046], [0.18, -0.02, 0.034], [0.28, -0.03, 0.025], [0.31, 0.05, 0.016], [0.26, 0.07, 0.004]],
      ],
    },
  ],
  // flat like a card sign: cut head, neck gap, wide shoulders, foot plate
  sign: [
    { flat: [[0, 0], [0.3, 0], [0.3, 0.07], [0.25, 0.12], [0, 0.12]] },
    { flat: [[0, 0.17], [0.22, 0.17], [0.09, 0.5], [0.16, 0.55], [0.16, 0.6], [0, 0.6]] },
    { flat: [[0, 0.65], [0.1, 0.65], [0.19, 0.74], [0.19, 0.89], [0.1, 0.98], [0, 0.98]], float: 0.015 },
  ],
  // a helmet with a visor over an armour collar
  trooper: [
    { flat: [[0, 0], [0.2, 0], [0.31, 0.12], [0.31, 0.27], [0.21, 0.38], [0.1, 0.38], [0, 0.28]], holes: [[[0, 0.08], [0.07, 0.15], [0, 0.22]]] },
    { flat: [[0, 0.38], [0.09, 0.45], [0.2, 0.49], [0.25, 0.6], [0.25, 0.8], [0.14, 0.98], [0, 0.98]], holes: [[[0, 0.62], [0.05, 0.66], [0.19, 0.7], [0.19, 0.78], [0, 0.74]]], float: 0.012 },
  ],
  // three plates that get smaller and a cube on top
  stack: [
    { sides: 4, rings: [[0, 0.36], [0.13, 0.36]], at: 0 },
    { sides: 4, rings: [[0.2, 0.28], [0.33, 0.28]], at: 0, float: 0.006 },
    { sides: 4, rings: [[0.4, 0.2], [0.53, 0.2]], at: 0, float: 0.012 },
    { sides: 4, rings: [[0.62, 0.17], [0.88, 0.17]], at: 0, float: 0.02, turn: 1 },
  ],
  // a slim pyramid with a floating diamond
  crystal: [
    { sides: 6, rings: [[0, 0.32], [0.07, 0.32], [0.12, 0.25]] },
    { sides: 4, rings: [[0.13, 0.25], [0.54, 0.07]], at: 0.15 },
    { sides: 4, rings: [[0.55, 0], [0.76, 0.21], [1, 0]], float: 0.02, turn: 1 },
  ],
  // a chess pawn from the future: waist, floating ring, cut gem
  sentinel: [
    { sides: 8, rings: [[0, 0.31], [0.08, 0.31], [0.14, 0.22]] },
    { sides: 8, rings: [[0.14, 0.22], [0.42, 0.1], [0.52, 0.18]] },
    { sides: 8, rings: [[0.56, 0.25], [0.6, 0.25]], float: 0.012, turn: -0.6 },
    { sides: 6, rings: [[0.63, 0.09], [0.78, 0.2], [0.92, 0.14], [0.98, 0.05]], float: 0.02, turn: 1 },
  ],
  // two halves of a blade with light between them
  obelisk: [
    { sides: 3, rings: [[0, 0.35], [0.06, 0.35]], at: 0.25 },
    { sides: 3, rings: [[0.09, 0.29], [0.5, 0.2]], at: 0.25 },
    { sides: 3, rings: [[0.55, 0.2], [1, 0]], at: 0.25, float: 0.02, turn: 1 },
  ],
}
/** how far from above we look at the pawns */
const TILT = 0.36

export class LudoBoard {
  S = 0
  /** pawns I may move now (of my colour) and where they would land */
  choices = new Map<number, number>()
  myColor = -1
  hover = -1
  /** the number in the middle */
  number = 0
  numberColor = 0
  private ctx: Ctx
  private font: string
  private pawns: Pawn[] = []
  private rot = 0
  private key = ''
  private back: HTMLCanvasElement | null = null
  private fields: CanvasPattern[] = []
  private bodies = new Map<string, Path2D>()

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    this.font = getComputedStyle(canvas).fontFamily || 'monospace'
  }

  resize() {
    this.S = Math.min(this.canvas.clientWidth, this.canvas.clientHeight)
    const dpr = window.devicePixelRatio || 1
    this.canvas.width = this.canvas.height = Math.round(this.S * dpr)
    this.key = ''
  }

  /** the colour that sits bottom left on this screen */
  face(color: number) {
    const rot = (3 - color + 4) % 4
    if (rot !== this.rot) this.key = ''
    this.rot = rot
  }

  /** the newest places; what changed walks there (`jump` = just put them down) */
  set(sides: Side[], now: number, jump = false) {
    const next: Pawn[] = []
    let walk = 0
    const sent: Pawn[] = []
    for (const s of sides) {
      s.pawns.forEach((pos, i) => {
        const old = this.pawns.find((p) => p.color === s.color && p.i === i)
        if (old && old.pos === pos) return void next.push(old)
        const p: Pawn = { color: s.color, i, pos, path: [placeOf(s.color, i, pos)], t0: now, fly: false }
        next.push(p)
        if (!old || jump) return
        if (pos === HOME || old.pos === HOME || pos < old.pos) {
          p.path = [placeOf(s.color, i, old.pos), p.path[0]]
          p.fly = true
          if (pos === HOME) sent.push(p)
          else walk = Math.max(walk, FLY_MS)
        } else {
          p.path = Array.from({ length: pos - old.pos + 1 }, (_, k) => placeOf(s.color, i, old.pos + k))
          walk = Math.max(walk, (pos - old.pos) * STEP_MS)
        }
      })
    }
    // the pawn that was hit waits until the other one arrives
    for (const p of sent) p.t0 = now + walk
    this.pawns = next
  }

  private get u() {
    return this.S / CELLS
  }
  private px(p: P): P {
    const [x, y] = turnRight(p, this.rot)
    return [(x + EDGE) * this.u, (y + EDGE) * this.u]
  }
  private spot(p: Pawn, now: number): { at: P; up: number } {
    const end = this.px(p.path[p.path.length - 1])
    const n = p.path.length - 1
    const t = (now - p.t0) / (p.fly ? FLY_MS : STEP_MS)
    if (n < 1 || t >= n) return { at: end, up: 0 }
    const k = Math.max(0, Math.floor(t)), f = Math.max(0, t - k), e = f * f * (3 - 2 * f)
    const a = this.px(p.path[k]), b = this.px(p.path[k + 1])
    return { at: [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e], up: Math.sin(Math.PI * f) * (p.fly ? 1.4 : LUDO.hop) * this.u }
  }

  /** the pawn of mine under the pointer that may move (-1 = none) */
  pick(x: number, y: number): number {
    let best = -1, near = this.u * 0.62
    for (const p of this.pawns) {
      if (p.color !== this.myColor || !this.choices.has(p.i)) continue
      const [cx, cy] = this.px(p.path[p.path.length - 1])
      const d = Math.hypot(x - cx, y - (cy - this.u * 0.2))
      if (d < near) [near, best] = [d, p.i]
    }
    return best
  }

  // -------------------------------------------------------------- lines + letters
  /** a tile full of noisy letters in one colour, like the inside of the cards */
  private field(color: string, seed: number): CanvasPattern {
    const f = LUDO.fontSize, dpr = window.devicePixelRatio || 1, cols = 48, rows = 32
    const c = document.createElement('canvas')
    c.width = Math.round(cols * f * 0.64 * dpr)
    c.height = Math.round(rows * f * dpr)
    const g = c.getContext('2d')!, set = [...LUDO.letters]
    g.font = `${f * dpr}px ${this.font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        g.fillStyle = mixTo(color, 0.65 + 0.5 * hash(x + seed * 13, y + 7))
        g.fillText(set[Math.floor(hash(x, y + seed * 31) * set.length)] ?? '', ((x + 0.5) / cols) * c.width, ((y + 0.5) / rows) * c.height)
      }
    const p = this.ctx.createPattern(c, 'repeat')!
    p.setTransform(new DOMMatrix().scale(1 / dpr))
    return p
  }
  private trace(g: Ctx, pts: P[], close = true) {
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    if (close) g.closePath()
  }
  /** a square with cut corners: two of them, or all four */
  private cutBox(x: number, y: number, h: number, cut: number, all = false): P[] {
    const c = cut, out: P[] = [[x - h + c, y - h]]
    if (all) out.push([x + h - c, y - h], [x + h, y - h + c])
    else out.push([x + h, y - h])
    out.push([x + h, y + h - c], [x + h - c, y + h])
    if (all) out.push([x - h + c, y + h], [x - h, y + h - c])
    else out.push([x - h, y + h])
    out.push([x - h, y - h + c])
    return out
  }
  /** a thin clean line with a soft glow under it (for the painted board) */
  private line(g: Ctx, pts: P[], color: string, bright: number, close = true, width = LUDO.lineWidth) {
    g.save()
    g.lineJoin = 'miter'
    g.lineWidth = width
    g.strokeStyle = mixTo(color, bright)
    if (LUDO.glow > 0) {
      g.shadowColor = mixTo(color, Math.min(1, bright), Math.min(1, LUDO.glow * 0.9))
      g.shadowBlur = LUDO.glowSize * (window.devicePixelRatio || 1)
    }
    this.trace(g, pts, close)
    g.stroke()
    if (LUDO.glow > 1) g.stroke()
    g.restore()
  }
  private fill(g: Ctx, pts: P[], pattern: CanvasPattern, bright: number) {
    this.trace(g, pts)
    g.fillStyle = '#000'
    g.fill()
    g.globalAlpha = Math.max(0, Math.min(1, bright))
    g.fillStyle = pattern
    g.fill()
    g.globalAlpha = 1
  }

  // -------------------------------------------------------------- the board
  private box(p: P): P[] {
    const [x, y] = this.px(p)
    return this.cutBox(x, y, this.u * LUDO.square, this.u * LUDO.cut)
  }
  /** `to` = the next place: a small arrow points there */
  private square(g: Ctx, p: P, color: number, to?: P) {
    const box = this.box(p), c = color < 0 ? LUDO.line : colorOf(color)
    this.fill(g, box, this.fields[color < 0 ? 4 : color], color < 0 ? LUDO.fieldBright : LUDO.fieldColor)
    this.line(g, box, c, color < 0 ? LUDO.lineBright : LUDO.colorBright)
    if (!to || !LUDO.arrows) return
    const [x, y] = this.px(p), [tx, ty] = this.px(to), l = Math.hypot(tx - x, ty - y) || 1
    const dx = (tx - x) / l, dy = (ty - y) / l, a = this.u * 0.15
    // keep the letters away from the arrow
    const arrow: P[] = [[x - dx * a * 0.5 - dy * a, y - dy * a * 0.5 + dx * a], [x + dx * a * 0.6, y + dy * a * 0.6], [x - dx * a * 0.5 + dy * a, y - dy * a * 0.5 - dx * a]]
    g.save()
    g.strokeStyle = '#000'
    g.lineWidth = this.u * 0.14
    this.trace(g, arrow, false)
    g.stroke()
    g.restore()
    this.line(g, arrow, c, LUDO.colorBright * 1.15, false, LUDO.lineWidth * 1.25)
  }

  private paintBack() {
    const dpr = window.devicePixelRatio || 1, u = this.u
    const c = document.createElement('canvas')
    c.width = c.height = Math.ceil(this.S * dpr)
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    // the way: a thin line through all the squares
    this.line(g, Array.from({ length: RING }, (_, i) => this.px(ringPlace(i))), LUDO.line, LUDO.lineBright * 0.7)
    for (let i = 0; i < RING; i++) if (i % 10) this.square(g, ringPlace(i), -1)
    for (let k = 0; k < 4; k++) {
      const color = colorOf(k)
      this.square(g, ringPlace(k * 10), k, ringPlace(k * 10 + 1))
      for (let i = 0; i < PAWNS; i++) this.square(g, placeOf(k, i, RING + i), k, turnRight([i + 2, 5], k))
      // the home: a plate full of letters, a second frame inside, four empty places
      const [mx, my] = this.px(turnRight([1, 1], k)), h = u * 1.38
      const plate = this.cutBox(mx, my, h, u * 0.42)
      this.fill(g, plate, this.fields[k], LUDO.fieldColor * 0.8)
      this.line(g, plate, color, LUDO.colorBright)
      this.line(g, this.cutBox(mx, my, h - u * 0.12, u * 0.4), color, LUDO.colorBright * 0.4)
      for (let i = 0; i < PAWNS; i++) {
        const [x, y] = this.px(placeOf(k, i, HOME)), r = u * 0.46
        const d: P[] = [[x, y - r], [x + r, y], [x, y + r], [x - r, y]]
        this.trace(g, d)
        g.fillStyle = '#000'
        g.fill()
        this.line(g, d, color, LUDO.colorBright)
      }
    }
    const [x, y] = this.px([5, 5])
    const mid = this.cutBox(x, y, u * 0.47, u * 0.17, true)
    this.trace(g, mid)
    g.fillStyle = '#000'
    g.fill()
    this.line(g, mid, LUDO.line, 0.9)
    this.back = c
  }

  // -------------------------------------------------------------- the pawns
  /** at = the middle of the foot (px); k = extra light (0..1) */
  private drawPawn(g: Ctx, color: number, at: P, now: number, seed: number, k: number, shape = LUDO.pawn, H = this.u * 1.02 * LUDO.pawnSize) {
    const hex = colorOf(color), pattern = this.fields[color]
    const t = now / 1000, down = Math.cos(TILT)
    g.save()
    g.translate(at[0], at[1])
    g.lineJoin = 'round'
    // the light it throws on the square
    const pool = g.createRadialGradient(0, 0, 0, 0, 0, H * 0.5)
    pool.addColorStop(0, mixTo(hex, 1, Math.min(1, 0.45 * LUDO.pawnGlow)))
    pool.addColorStop(1, mixTo(hex, 1, 0))
    g.save()
    g.scale(1, 0.5)
    g.fillStyle = pool
    g.beginPath()
    g.arc(0, 0, H * 0.5, 0, 7)
    g.fill()
    g.restore()
    for (const part of PAWN_SHAPES[shape] ?? PAWN_SHAPES.crystal) {
      if ('limbs' in part) {
        const body = this.grow(shape, part.limbs, H)
        // the outline is drawn first and the inside over it: so the limbs melt into one body
        g.strokeStyle = '#000'
        g.lineWidth = (LUDO.pawnGap + LUDO.lineWidth) * 2
        g.stroke(body)
        if (LUDO.pawnGlow > 0) {
          g.strokeStyle = mixTo(hex, 1, Math.min(1, 0.3 * LUDO.pawnGlow))
          g.lineWidth = LUDO.lineWidth * 2 + 3
          g.stroke(body)
        }
        g.strokeStyle = mixTo(hex, 1.2 + k * 0.6)
        g.lineWidth = LUDO.lineWidth * 2
        g.stroke(body)
        g.fillStyle = mixTo(hex, 0.12)
        g.fill(body)
        g.globalAlpha = Math.min(1, LUDO.pawnLetters * 0.8)
        g.fillStyle = pattern
        g.fill(body)
        g.globalAlpha = 1
        continue
      }
      if ('flat' in part) {
        const lift = (part.float ?? 0) * Math.sin(t * 1.8 + seed)
        // (stands a bit in front of the middle, so the foot is on the square)
        const mirror = (half: P[]): P[] => [...half, ...half.filter(([x]) => x > 0).reverse().map(([x, h]): P => [-x, h])].map(([x, h]) => [x * H, H * 0.06 - (h + lift) * H * 0.97])
        const body = mirror(part.flat), holes = (part.holes ?? []).map(mirror)
        this.gap(g, [body])
        this.trace(g, body)
        g.fillStyle = mixTo(hex, 0.1)
        g.fill()
        g.globalAlpha = Math.min(1, LUDO.pawnLetters * 0.75)
        g.fillStyle = pattern
        g.fill()
        g.globalAlpha = 1
        for (const h of holes) {
          this.trace(g, h)
          g.fillStyle = '#000'
          g.fill()
        }
        this.edges(g, [body, ...holes], hex, 1.2 + k * 0.6)
        continue
      }
      const n = part.sides, a0 = ((part.at ?? 0) / n) * Math.PI * 2 + (part.turn ?? 0) * LUDO.spin * t + (part.turn ? seed : 0)
      const lift = (part.float ?? 0) * Math.sin(t * 1.8 + seed)
      const spot = ([h, r]: P, i: number): P => {
        const a = a0 + (i / n) * Math.PI * 2
        return [Math.cos(a) * r * H, Math.sin(a) * r * H * TILT - (h + lift) * H * down]
      }
      const faces: { pts: P[]; light: number }[] = []
      for (let j = 0; j + 1 < part.rings.length; j++) {
        const low = part.rings[j], top = part.rings[j + 1]
        for (let i = 0; i < n; i++) {
          const pts = [spot(low, i), spot(top, i), spot(top, i + 1), spot(low, i + 1)]
          // seen from behind? (the corners run the other way round)
          const area = pts.reduce((sum, [x, y], m) => sum + x * pts[(m + 1) % 4][1] - pts[(m + 1) % 4][0] * y, 0)
          if (area >= 0) continue
          const a = a0 + ((i + 0.5) / n) * Math.PI * 2
          const up = Math.atan2(low[1] - top[1], top[0] - low[0]) // leans back = faces the light above
          faces.push({ pts, light: Math.max(0, (-0.62 * Math.cos(a) + 0.45 * Math.sin(a)) * Math.cos(up) + 0.6 * Math.sin(up)) })
        }
      }
      const last = part.rings[part.rings.length - 1]
      if (last[1] > 0) faces.push({ pts: Array.from({ length: n }, (_, i) => spot(last, i)), light: 0.75 })
      this.gap(g, faces.map((f) => f.pts))
      for (const f of faces) {
        this.trace(g, f.pts)
        g.fillStyle = mixTo(hex, 0.04 + 0.3 * f.light)
        g.fill()
        g.globalAlpha = Math.min(1, LUDO.pawnLetters * (0.25 + 0.75 * f.light))
        g.fillStyle = pattern
        g.fill()
        g.globalAlpha = 1
      }
      // the outline = edges that belong to only one side we see: bright; the others: dim
      const id = (p: P) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`
      const all = new Map<string, { line: P[]; n: number }>()
      for (const f of faces)
        f.pts.forEach((p, i) => {
          const q = f.pts[(i + 1) % f.pts.length], a = id(p), b = id(q)
          if (a === b) return
          const e = all.get(a < b ? a + b : b + a)
          if (e) e.n++
          else all.set(a < b ? a + b : b + a, { line: [p, q], n: 1 })
        })
      const lines = [...all.values()]
      this.edges(g, lines.filter((e) => e.n > 1).map((e) => e.line), hex, 1, LUDO.pawnEdges, false)
      this.edges(g, lines.filter((e) => e.n === 1).map((e) => e.line), hex, 1.2 + k * 0.6, 1, false)
    }
    g.restore()
  }

  /** the limbs of a pawn as smooth closed bodies (px), all turning the same way = one filled shape */
  private grow(name: string, limbs: Limbs['limbs'], H: number): Path2D {
    const key = `${name}|${H.toFixed(2)}`, old = this.bodies.get(key)
    if (old) return old
    const path = new Path2D(), N = 8
    for (const limb of limbs) {
      const line: number[][] = []
      for (let i = 0; i + 1 < limb.length; i++) {
        const [a, b, c, d] = [limb[Math.max(0, i - 1)], limb[i], limb[i + 1], limb[Math.min(limb.length - 1, i + 2)]]
        for (let j = 0; j < N + (i + 2 === limb.length ? 1 : 0); j++) {
          const t = j / N // (a smooth curve through all the points)
          line.push([0, 1, 2].map((m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t)))
        }
      }
      const sides: P[][] = [[], []]
      line.forEach(([x, h, w], i) => {
        const p = line[Math.max(0, i - 1)], q = line[Math.min(line.length - 1, i + 1)]
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, nh = (q[0] - p[0]) / l
        for (const k of [0, 1]) {
          const o = Math.max(0.002, w) * (k ? -1 : 1)
          sides[k].push([(x + nx * o) * H, H * 0.02 - (h + nh * o) * H * 0.97])
        }
      })
      ;[...sides[0], ...sides[1].reverse()].forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)))
      path.closePath()
    }
    this.bodies.set(key, path)
    return path
  }

  private gap(g: Ctx, shapes: P[][]) {
    if (LUDO.pawnGap <= 0) return
    g.strokeStyle = '#000'
    g.lineWidth = LUDO.pawnGap * 2
    for (const pts of shapes) {
      this.trace(g, pts)
      g.stroke()
    }
  }

  /** thin clean lines; a wide faint copy under them = the glow */
  private edges(g: Ctx, lines: P[][], hex: string, bright: number, alpha = 1, close = true) {
    g.lineCap = 'round'
    for (const [w, a, b] of [[4, 0.3 * LUDO.pawnGlow * alpha, 1], [LUDO.lineWidth, alpha, bright]]) {
      if (a <= 0) continue
      g.strokeStyle = mixTo(hex, b, Math.min(1, a))
      g.lineWidth = w
      g.beginPath()
      for (const l of lines) {
        l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
        if (close) g.closePath()
      }
      g.stroke()
    }
    g.lineCap = 'butt'
  }

  /** studio: every pawn design next to each other, big and as small as on the board */
  drawAll(now: number) {
    this.draw(now) // (prepares the letters)
    const g = this.ctx, names = Object.keys(PAWN_SHAPES), w = this.S / 3
    g.fillStyle = '#000'
    g.fillRect(0, 0, this.S, this.S)
    names.forEach((name, i) => {
      const x = w * ((i % 3) + 0.5), y = w * (Math.floor(i / 3) + 0.8), c = i % 4
      this.drawPawn(g, c, [x - w * 0.12, y], now, i, 0, name, w * 0.68)
      this.drawPawn(g, c, [x + w * 0.36, y], now, i, 0, name)
      g.font = `13px ${this.font}`
      g.textAlign = 'center'
      g.fillStyle = name === LUDO.pawn ? '#fff' : '#7c7c7c'
      g.fillText(name, x, y + this.S * 0.05)
    })
  }

  /** four bright corners round a square (a pawn that may move, the place it would land) */
  private corners(g: Ctx, p: P, h: number, color: string, alpha: number) {
    const l = h * 0.45
    g.beginPath()
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = p[0] + sx * h, y = p[1] + sy * h
      g.moveTo(x - sx * l, y)
      g.lineTo(x, y)
      g.lineTo(x, y - sy * l)
    }
    for (const [w, a] of [[4, 0.3 * LUDO.glow], [1.25, 1]]) {
      g.lineWidth = w
      g.strokeStyle = mixTo(color, 1.3, a * alpha)
      g.stroke()
    }
  }

  /** a short piece of light that runs once round a line */
  private glint(g: Ctx, pts: P[], t: number, color: string) {
    const n = pts.length, len = pts.map((p, i) => Math.hypot(pts[(i + 1) % n][0] - p[0], pts[(i + 1) % n][1] - p[1]))
    const all = len.reduce((a, b) => a + b, 0)
    const on = (d: number): P => {
      d = ((d % all) + all) % all
      let i = 0
      while (d > len[i] && i < n - 1) d -= len[i++]
      const a = pts[i], b = pts[(i + 1) % n], k = d / (len[i] || 1)
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]
    }
    for (let k = 0; k < 9; k++) {
      const a = on(t * all - k * 3), b = on(t * all - (k + 1) * 3)
      g.strokeStyle = mixTo(color, 1.6, 0.8 * Math.sin(Math.PI * t) * (1 - k / 9))
      g.lineWidth = LUDO.lineWidth + (k ? 0 : 0.5)
      g.beginPath()
      g.moveTo(...a)
      g.lineTo(...b)
      g.stroke()
    }
  }

  draw(now: number) {
    const g = this.ctx, dpr = window.devicePixelRatio || 1
    if (!this.S) return
    const key = `${this.S}|${dpr}|${this.rot}|${JSON.stringify(LUDO)}`
    if (key !== this.key) {
      this.key = key
      this.fields = [0, 1, 2, 3].map((k) => this.field(colorOf(k), k + 1)).concat(this.field(LUDO.line, 9))
      this.paintBack()
      this.bodies.clear()
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, this.S, this.S)
    g.drawImage(this.back!, 0, 0, this.back!.width / dpr, this.back!.height / dpr)
    const u = this.u
    for (let k = 0; k < 5 * LUDO.glints; k++) {
      const beat = now / 2600 + hash(k, 3) * 9, n = Math.floor(beat), at = Math.floor(hash(k, n) * (RING + 20))
      const side = Math.floor(hash(n, k) * 4)
      const color = at >= RING ? side : at % 10 ? -1 : at / 10
      this.glint(g, this.box(at < RING ? ringPlace(at) : placeOf(side, 0, RING + (at % 4))), beat - n, color < 0 ? LUDO.line : colorOf(color))
    }
    if (this.number) {
      // a thin empty outline, like the big letters on the cards
      const [x, y] = this.px([5, 5]), color = colorOf(this.numberColor)
      g.font = `700 ${u * 0.72}px ${this.font}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.lineJoin = 'miter'
      for (const [w, a] of [[4, 0.35 * LUDO.glow], [1.2, 1]]) {
        g.lineWidth = w
        g.strokeStyle = mixTo(color, 1.25, a)
        g.strokeText(String(this.number), x, y + u * 0.04)
      }
    }
    // where the pawn under the pointer would land
    const to = this.choices.get(this.hover)
    if (to !== undefined) {
      const at = this.px(placeOf(this.myColor, this.hover, to))
      this.trace(g, this.cutBox(at[0], at[1], u * LUDO.square, u * LUDO.cut))
      g.fillStyle = 'rgba(255,255,255,0.18)'
      g.fill()
      this.corners(g, at, u * (LUDO.square + 0.07), '#ffffff', 1)
    }
    const list = this.pawns.map((p) => ({ p, ...this.spot(p, now) }))
    // back to front; the ones in the air last
    list.sort((a, b) => Number(a.up > 0) - Number(b.up > 0) || a.at[1] - b.at[1])
    for (const { p, at, up } of list) {
      const can = p.color === this.myColor && this.choices.has(p.i), over = can && p.i === this.hover
      const wave = can ? 0.5 + 0.5 * Math.sin(now / 190) : 0
      if (can) this.corners(g, at, u * (LUDO.square + 0.05 + wave * 0.05), over ? '#ffffff' : colorOf(p.color), 0.6 + wave * 0.4)
      const lift = up + (can ? wave * u * 0.08 : 0)
      this.drawPawn(g, p.color, [at[0], at[1] + u * 0.2 - lift], now, p.color * 1.7 + p.i * 0.9, over ? 1 : can ? wave * 0.6 : 0)
    }
  }
}

/** studio: four bots play on the board (the die is only a number here) */
export function startLudo(canvas: HTMLCanvasElement) {
  canvas.style.objectFit = 'contain' // the stage is wide, the board is square
  const board = new LudoBoard(canvas)
  let game = emptyState()
  const fresh = () => {
    game = emptyState()
    setSeats(game, [{ pid: 'x', name: 'x' }], Date.now())
    act(game, 'x', { a: 'stake', stake: 1, fun: true }, 'x', Date.now())
    act(game, 'x', { a: 'in', value: true }, 'x', Date.now())
    setSeats(game, [], Date.now()) // the person leaves: only the computer plays
    // start in the middle of a game, so there is something to see
    game.seats.forEach((p, i) => (p.pawns = [[41, 12, 3, HOME], [24, 0, HOME, HOME], [42, 43, 7, HOME], [31, 5, HOME, HOME]][i]))
    board.set(game.seats, performance.now(), true)
  }
  fresh()
  const ro = new ResizeObserver(() => board.resize())
  ro.observe(canvas)
  board.resize()
  let raf = 0, compare = false
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    if (compare) return board.drawAll(now)
    if (!running(game.phase)) fresh()
    if (tick(game, Date.now())) {
      board.set(game.seats, now)
      board.number = game.phase === 'roll' ? 0 : (game.last?.values[0] ?? 0)
      if (game.phase === 'pick' || game.phase === 'move') board.numberColor = game.seats[game.turn].color
    }
    board.draw(now)
  }
  raf = requestAnimationFrame(frame)
  return {
    stop() {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.style.objectFit = ''
    },
    fresh,
    compare: () => void (compare = !compare),
  }
}
