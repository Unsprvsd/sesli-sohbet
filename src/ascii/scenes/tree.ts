// TREE — grows on the main screen from a bought seed (rules: src/tree/tree.ts, this file only draws).
// Same style as the spider / butterfly: letters by shape, one grey-white, letter size 5. Fully grown
// it shines like the spider on its finished web (colour, light, sparkles are read from SPIDER).
// Shape: a trunk with branches on branches, all planned from the seed; every branch has the moment
// it starts to grow (0..1 of the whole growth), so the same age is the same picture everywhere.
// Speed (it must run at 60 pictures a second next to everything else): picking the letters is slow,
// so it happens only when the tree really changed (it grew, a fruit got ripe), in two halves on two
// frames, one tree at a time. The finished picture is then moved every frame: thin strips, each
// pushed a bit further the higher it is = smooth swaying, and nearly free.
// Settings: TREE (final values from the studio: src/ascii/final.json).

import { applyFinal } from '../tune'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'
import { seededRandom } from '../../seagull/engine'
import { CUT, GROW_S, SLOTS, firstReady, isGrown, isRipe, newTree, nextReady, type Tree } from '../../tree/tree'
import { SPIDER, mixHex } from './spider'
import { Sparkles, sprite } from './swallowtail'

export const TREE = {
  // ---- look ----
  height: 0.52, // of the grown tree, part of the middle's height
  trunk: 0.055, // trunk thickness (part of the height)
  trunkInk: 0.75, // 0..1
  leafInk: 0.42,
  leafSize: 0.03, // leaf length (part of the height)
  leaves: 4, // per twig
  color: '#868686', // while it grows (user: 20 % darker than the first version); grown = SPIDER.glowColor
  fontSize: 5,
  lineHeight: 1.15,
  letters: LETTER_SETS.symbols,
  contrast: 1.8,
  minInk: 0.06,
  // ---- fruit ----
  fruitSize: 0.021, // radius (part of the height)
  fruitColor: '#ffffff',
  fruitGlow: 5, // soft light (px)
  // ---- the X on the foot: it can be cut now ----
  markSize: 15, // px, 0 = no X
  markUp: 0.09, // height above the ground (part of the height)
  // ---- moving ----
  sway: 0.012, // how far the top moves (part of the height)
  swaySpeed: 0.7,
  fallTime: 1.6, // seconds it falls when it is cut
}
applyFinal(TREE, 'tree')

const clamp = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (v: number) => {
  const x = clamp(v)
  return x * x * (3 - 2 * x)
}
/** drawing units: 1000 = height of the grown tree */
const U = 1000

type Pt = { x: number; y: number; a: number }
type Branch = {
  parent: number // -1 = trunk
  at: number // where on the parent 0..1
  turn: number // angle from the parent's direction
  len: number
  born: number // 0..1 of the growth
  depth: number
  bends: number[]
  leaves: { at: number; a: number; s: number }[]
}

/** growth 0..1 at an age: quick at first, slower later */
const growth = (age: number) => Math.pow(clamp(age / GROW_S), 0.65)

/** The plan of one tree (its seed). */
class Shape {
  branches: Branch[] = []
  /** which branch carries the fruit of each place */
  slots: number[] = []

  constructor(seed: number) {
    const rnd = seededRandom(seed)
    const r = (a: number, b: number) => a + rnd() * (b - a)
    const add = (b: Omit<Branch, 'bends' | 'leaves'>, bend: number, leaves: number) => {
      const n = b.depth < 2 ? 5 : 3
      this.branches.push({
        ...b, bends: Array.from({ length: n }, () => r(-bend, bend)),
        leaves: Array.from({ length: leaves }, (_, i) => ({ at: r(0.35, 1.05), a: (i % 2 ? 1 : -1) * r(0.4, 1.3), s: r(0.75, 1.25) })),
      })
      return this.branches.length - 1
    }
    const trunk = add({ parent: -1, at: 0, turn: 0, len: 0.64 * U, born: -0.08, depth: 0 }, 0.09, 0)
    const N = 9
    const side0 = rnd() < 0.5 ? 1 : -1
    for (let i = 0; i < N; i++) {
      const up = i / (N - 1) // low branches first: long and flat, the top ones short and steep
      const s = i % 2 ? side0 : -side0
      const born = 0.02 + 0.055 * i
      const b1 = add({ parent: trunk, at: Math.min(1, 0.42 + 0.58 * up + r(-0.02, 0.02)), turn: s * (1.15 - 0.85 * up + r(-0.12, 0.12)), len: (0.42 - 0.12 * up) * U * r(0.88, 1.1), born, depth: 1 }, 0.12, 2)
      const kids = 4
      for (let j = 0; j < kids; j++) {
        const b2 = add({ parent: b1, at: 0.35 + (0.65 * (j + 0.6)) / kids, turn: (j % 2 ? 1 : -1) * r(0.45, 0.85), len: r(0.13, 0.19) * U, born: born + 0.03 + 0.05 * j, depth: 2 }, 0.15, 5)
        for (let m = 0; m < 2; m++)
          add({ parent: b2, at: r(0.4, 0.95), turn: (m ? 1 : -1) * r(0.4, 0.9), len: r(0.07, 0.11) * U, born: born + 0.12 + 0.05 * j + 0.1 * m, depth: 3 }, 0.15, 5)
      }
    }
    // fruit places: branches that are there in time, as far as possible from the other fruits
    const pose = this.pose(1)
    const opens = firstReady(seed)
    const end = (i: number) => pose[i][Math.floor(pose[i].length * 0.6)]
    for (let k = 0; k < SLOTS; k++) {
      let best = -1, bestD = -1
      this.branches.forEach((b, i) => {
        if (b.depth !== 2 || this.slots.includes(i) || b.born > growth(opens[k]) - 0.12) return
        const p = end(i)
        const d = Math.min(300, ...this.slots.map((o) => Math.hypot(end(o).x - p.x, end(o).y - p.y)))
        if (d > bestD) {
          bestD = d
          best = i
        }
      })
      this.slots.push(best < 0 ? 0 : best)
    }
  }

  /** how far branch b is grown at growth g */
  grown(b: Branch, g: number) {
    return b.depth === 0 ? 0.07 + 0.93 * smooth((g + 0.12) / 0.95) : smooth((g - b.born) / 0.34)
  }

  /** all branches as points (units, y up = negative) */
  pose(g: number): Pt[][] {
    const out: Pt[][] = []
    // a young tree is small as a whole, not a long pole with tiny branches
    const size = 0.3 + 0.7 * smooth((g + 0.1) / 0.85)
    for (const b of this.branches) {
      const n = b.bends.length
      const q = this.grown(b, g)
      let x = 0, y = 0, a = -Math.PI / 2
      if (b.parent >= 0) {
        const p = out[b.parent]
        const u = Math.min(0.9999, b.at) * (p.length - 1), i = Math.floor(u), f = u - i
        x = p[i].x + (p[i + 1].x - p[i].x) * f
        y = p[i].y + (p[i + 1].y - p[i].y) * f
        a = p[i + 1].a + b.turn
      }
      const pts: Pt[] = [{ x, y, a }]
      const step = (b.len * q * (b.depth ? size : 1)) / n
      for (let i = 0; i < n; i++) {
        a += b.bends[i]
        if (b.depth === 1) a += (-Math.PI / 2 - a) * 0.07 // the tips turn up to the light
        x += Math.cos(a) * step
        y += Math.sin(a) * step
        pts.push({ x, y, a })
      }
      out.push(pts)
    }
    return out
  }
}

/** 0..1: a fruit grows in its last 45 seconds, 1 = ripe */
const ripeness = (tree: Tree, k: number, age: number) => clamp(1 - (tree.ready[k] - age) / 45)

/** where the tree stands */
export type Place = { left: number; right: number; bottom: number; height: number }

/** a growing tree gets new letters this often (s) */
const GROW_STEP_S = 3
/** height of one strip of the picture (screen pixels) */
const STRIP = 8
/** two trees never pick letters in the same moment (ms) */
const PAINT_GAP_MS = 40
let lastPaint = 0

type Falling = { tree: Tree; t: number; dir: 1 | -1 }

/** Canvas that shows the tree. Places in canvas px. */
export class TreeLayer {
  tree: Tree | null = null
  /** fruits I just clicked (hidden until the answer comes): place -> its ready age */
  hidden = new Map<number, number>()
  private falling: Falling | null = null
  private shape: Shape | null = null
  private shapeSeed = -1
  private sparkles = new Sparkles()
  private ctx: CanvasRenderingContext2D
  private pic = document.createElement('canvas') // the finished letters (redrawn when the tree changed)
  private pctx = this.pic.getContext('2d')!
  private ink = document.createElement('canvas') // white picture the letters are picked from
  private ictx = this.ink.getContext('2d', { willReadFrequently: true })!
  private matcher: ShapeAscii | null = null
  private key = ''
  private place: Place = { left: 0, right: 1, bottom: 1, height: 1 }
  private box = { x: 0, y: 0, w: 0, h: 0 } // where pic goes
  private mark: { x: number; y: number } | null = null // the X, canvas px
  /** what the picture shows now ('' = draw it again) */
  private shown = ''
  /** second half of a new picture: writing the letters */
  private write: (() => void) | null = null
  /** the strips of the picture that are not empty: from x, y, width, height (screen pixels) */
  private strips: [number, number, number, number][] = []
  /** the fruits in the picture, canvas px from the root (up = negative) */
  private fruits: { x: number; y: number }[] = []
  private t = 0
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
    const S = TREE
    return [S.fontSize, S.lineHeight, S.letters, S.minInk, document.fonts?.status].join('|')
  }

  resize() {
    const S = TREE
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
    this.matcher = new ShapeAscii(this.font, S.fontSize, this.cellW, this.lineH, { chars: S.letters, sub: [6, 9], contrast: S.contrast, minInk: S.minInk })
    this.key = this.settingsKey()
    this.repaint()
  }

  /** clears the part of the canvas this tree can touch (much less work than the whole screen) */
  clear() {
    const tree = this.falling?.tree ?? this.tree
    if (!tree) return
    const { size } = this
    const wide = size * (this.falling ? 1.3 : 0.75)
    this.ctx.clearRect(this.rootX(tree) - wide, this.place.bottom - size * 1.3, wide * 2, size * 1.3 + 2)
  }

  /** pick the letters again */
  repaint() {
    this.shown = ''
    this.write = null
  }

  /** how far the tree is pushed aside `up` px above the ground */
  private push(up: number) {
    const u = Math.max(0, up) / this.size
    const w = this.t * TREE.swaySpeed + (this.shapeSeed % 63)
    return this.size * TREE.sway * u * Math.sqrt(u) * (1.6 * Math.sin(w) + 0.7 * Math.sin(w * 1.9 - u * 2.6))
  }

  /** px of the grown tree's height on this screen */
  private get size() {
    return this.place.height * TREE.height
  }
  private rootX(tree: Tree) {
    const { left, right } = this.place
    return left + (right - left) * tree.x
  }
  private shapeOf(tree: Tree) {
    if (!this.shape || this.shapeSeed !== tree.seed) {
      this.shape = new Shape(tree.seed)
      this.shapeSeed = tree.seed
    }
    return this.shape
  }

  /** the fruit hangs under its branch (units) */
  private fruitAt(pose: Pt[][], shape: Shape, k: number, g: number) {
    const p = pose[shape.slots[k]]
    const q = p[Math.floor(p.length * 0.6)]
    const r = TREE.fruitSize * U * (0.55 + 0.45 * smooth(g / 0.7)) // small fruit on a small tree
    return { x: q.x, y: q.y + r * 1.9, r }
  }

  /** where place k (or the foot, CUT) is, canvas px */
  spot(tree: Tree, k: number) {
    const f = k === CUT ? { x: 0, y: -0.08 * this.size } : (this.fruits[k] ?? { x: 0, y: -0.5 * this.size })
    return { x: this.rootX(tree) + f.x + this.push(-f.y), y: this.place.bottom + f.y }
  }

  /** What is under (x, y): a ripe fruit, CUT = the foot of the grown tree, null = nothing. */
  hitTest(x: number, y: number, age: number): number | null {
    const { tree } = this
    if (!tree || this.falling) return null
    const reach = Math.max(11, TREE.fruitSize * this.size * 1.7)
    let best: number | null = null, bestD = reach
    for (let k = 0; k < SLOTS; k++) {
      if (!isRipe(tree, k, age) || this.hidden.get(k) === tree.ready[k]) continue
      const p = this.spot(tree, k)
      const d = Math.hypot(p.x - x, p.y - y)
      if (d < bestD) {
        bestD = d
        best = k
      }
    }
    if (best !== null) return best
    const foot = Math.max(12, TREE.trunk * this.size)
    if (isGrown(age) && Math.abs(x - this.rootX(tree)) < foot && y <= this.place.bottom + 2 && y > this.place.bottom - 0.2 * this.size) return CUT
    return null
  }

  /** the tree was cut: it falls over */
  cut(tree: Tree) {
    this.falling = { tree, t: 0, dir: tree.x < 0.5 ? 1 : -1 }
    this.mark = null
  }

  /** is there anything to draw? */
  get busy() {
    return !!this.tree || !!this.falling
  }

  /** The caller clears the canvas first (several trees share one). */
  draw(dt: number, age: number, place: Place, still = false) {
    const { ctx } = this
    const S = TREE
    if (this.key !== this.settingsKey()) this.resize()
    const o = this.place
    if (o.left !== place.left || o.right !== place.right || o.bottom !== place.bottom || o.height !== place.height) this.repaint()
    this.place = place
    if (!still) this.t += dt
    if (this.falling && (this.falling.t += dt) > S.fallTime + 0.5) this.falling = null
    const tree = this.falling?.tree ?? this.tree
    if (!tree) return
    const shine = isGrown(age) ? clamp((age - GROW_S) / 3) : 0
    if (this.write) {
      this.write()
      this.write = null
    } else if (!this.falling) {
      const now = performance.now()
      const looks = this.looks(tree, age, shine)
      if (looks !== this.shown && (!this.shown || now - lastPaint > PAINT_GAP_MS)) {
        lastPaint = now
        const first = !this.shown
        this.shown = looks
        this.write = this.paint(tree, age, Math.round(shine * 6) / 6)
        if (first) {
          this.write()
          this.write = null
        }
      }
    }
    if (!this.pic.width || !this.box.w) return
    ctx.save()
    ctx.beginPath()
    ctx.rect(place.left, 0, place.right - place.left, place.bottom)
    ctx.clip()
    if (this.falling) {
      ctx.globalAlpha = 1 - clamp((this.falling.t - S.fallTime) / 0.5)
      ctx.translate(this.rootX(tree), place.bottom)
      ctx.rotate(this.falling.dir * (Math.PI / 2) * 0.97 * Math.pow(clamp(this.falling.t / S.fallTime), 2.6))
      ctx.drawImage(this.pic, this.box.x, this.box.y, this.box.w, this.box.h)
    } else this.drawSwaying(tree, still)
    ctx.restore()
    if (this.mark && S.markSize > 0) {
      const p = sprite('X', S.markSize, this.font, '#ffffff', 5, 700)
      ctx.globalAlpha = still ? 1 : 0.8 + 0.2 * Math.sin(this.t * 3)
      ctx.drawImage(p.cv, this.rootX(tree) + this.mark.x + this.push(-this.mark.y) - p.half, place.bottom + this.mark.y - p.half, p.half * 2, p.half * 2)
      ctx.globalAlpha = 1
    }
    if (still) return
    this.sparkles.update(Math.min(dt, 0.5), shine > 0 && !this.falling, this.rootX(tree), place.bottom - this.size * 0.6, this.size * 0.42, this.H)
    this.sparkles.draw(ctx, this.font)
  }

  /** a name for the picture this tree needs now: another name = pick the letters again */
  private looks(tree: Tree, age: number, shine: number) {
    let n = isGrown(age) ? `g${Math.round(shine * 6)}` : `${Math.floor(age / GROW_STEP_S)}`
    for (let k = 0; k < SLOTS; k++) n += this.hidden.get(k) === tree.ready[k] ? 'h' : Math.floor(ripeness(tree, k, age) * 6)
    return n
  }

  /** the finished picture in thin strips, each pushed aside a bit (whole screen pixels up and down: no gaps) */
  private drawSwaying(tree: Tree, still: boolean) {
    const { ctx, pic, box } = this
    const dpr = window.devicePixelRatio || 1
    const x = (this.rootX(tree) + box.x) * dpr, y = Math.round((this.place.bottom + box.y) * dpr)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (still) ctx.drawImage(pic, x, y)
    else
      for (const [sx, sy, w, h] of this.strips) ctx.drawImage(pic, sx, sy, w, h, x + sx + this.push(-box.y - (sy + h / 2) / dpr) * dpr, y + sy, w, h)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  /** Picks the letters of the whole tree (first half); the answer writes them on `pic` (second half). */
  private paint(tree: Tree, age: number, shine: number): () => void {
    const S = TREE
    const { pic, pctx, ink, ictx, cellW, lineH } = this
    const m = this.matcher!
    m.setContrast(S.contrast)
    const shape = this.shapeOf(tree)
    const g = growth(age)
    const pose = shape.pose(g)
    const s = this.size / U
    // a small tree needs only a small picture
    let tall = 0, broad = 0
    for (const p of pose) for (const q of p) {
      tall = Math.max(tall, -q.y)
      broad = Math.max(broad, Math.abs(q.x))
    }
    const wide = this.size * (broad / U + 0.06), high = this.size * (tall / U + 0.06)
    const cl = Math.ceil(wide / cellW), bw = cl * 2, bh = Math.ceil(high / lineH)
    const pw = bw * m.sx, ph = bh * m.sy
    if (ink.width !== pw || ink.height !== ph) {
      ink.width = pw
      ink.height = ph
    }
    const dpr = window.devicePixelRatio || 1
    const w = bw * cellW, h = bh * lineH
    const fruits: { x: number; y: number; r: number; q: number }[] = []
    for (let k = 0; k < SLOTS; k++) {
      const f = this.fruitAt(pose, shape, k, g)
      this.fruits[k] = { x: f.x * s, y: f.y * s }
      const q = this.hidden.get(k) === tree.ready[k] ? 0 : ripeness(tree, k, age)
      if (q > 0.15) fruits.push({ ...f, q })
    }
    // the X sits on the trunk (which is not quite straight)
    const up = S.markUp * U
    const i = Math.max(1, pose[0].findIndex((q) => q.y <= -up))
    const p0 = pose[0][i - 1], p1 = pose[0][i]
    const mx = p0.x + ((p1.x - p0.x) * (up + p0.y)) / (p0.y - p1.y || 1)
    const marked = isGrown(age) && S.markSize > 0
    this.mark = marked ? { x: mx * s, y: -up * s } : null
    ictx.setTransform(1, 0, 0, 1, 0, 0)
    ictx.fillStyle = '#000'
    ictx.fillRect(0, 0, pw, ph)
    ictx.setTransform((m.sx / cellW) * s, 0, 0, (m.sy / lineH) * s, cl * m.sx, ph)
    this.drawTree(shape, pose, g)
    // room around the fruits, so they are easy to see
    ictx.fillStyle = '#000'
    for (const f of fruits) disc(ictx, f.x, f.y, f.r * f.q * 1.75)
    if (marked) disc(ictx, mx, -up, (S.markSize * 0.62) / s) // a cut in the bark behind the X
    for (const f of fruits) {
      ictx.fillStyle = grey(f.q < 1 ? 0.5 : 1)
      disc(ictx, f.x, f.y, f.r * f.q)
    }
    const lines = m.convert(ictx.getImageData(0, 0, pw, ph).data, bw, bh)
    const text = lines.slice()
    // the letters of ripe fruits get their own colour: cut them out of the tree's lines
    const bright: { r: number; c: number; t: string }[] = []
    for (const f of fruits) {
      if (f.q < 1) continue
      const cx = cl + (f.x * s) / cellW, cy = bh + (f.y * s) / lineH, rx = (f.r * s * 1.4) / cellW, ry = (f.r * s * 1.4) / lineH
      const c0 = Math.max(0, Math.floor(cx - rx)), c1 = Math.min(bw, Math.ceil(cx + rx))
      for (let r = Math.max(0, Math.floor(cy - ry)); r < Math.min(bh, Math.ceil(cy + ry)); r++) {
        const t = text[r].slice(c0, c1)
        if (!t.trim()) continue
        bright.push({ r, c: c0, t })
        text[r] = text[r].slice(0, c0) + ' '.repeat(c1 - c0) + text[r].slice(c1)
      }
    }
    // where each strip has letters (+ room for the soft light)
    const strips: [number, number, number, number][] = []
    const room = Math.ceil(Math.max(SPIDER.glowBlur * shine, S.fruitGlow) * 1.5 * dpr), pwide = Math.ceil(w * dpr), phigh = Math.ceil(h * dpr)
    const from = lines.map((t) => (t.trim() ? t.length - t.trimStart().length : Infinity)), to = lines.map((t) => t.trimEnd().length)
    for (let y = 0; y < phigh; y += STRIP) {
      let a = Infinity, b = 0
      const last = Math.min(bh - 1, Math.floor((y + STRIP + room) / dpr / lineH))
      for (let r = Math.max(0, Math.floor((y - room) / dpr / lineH)); r <= last; r++) {
        a = Math.min(a, from[r])
        b = Math.max(b, to[r])
      }
      if (a >= b) continue
      const x0 = Math.max(0, Math.floor(a * cellW * dpr) - room), x1 = Math.min(pwide, Math.ceil(b * cellW * dpr) + room)
      strips.push([x0, y, x1 - x0, Math.min(STRIP, phigh - y)])
    }
    return () => {
      this.strips = strips
      this.box = { x: -w / 2, y: -h, w, h }
      pic.width = Math.ceil(w * dpr) // (also clears it)
      pic.height = Math.ceil(h * dpr)
      pctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      pctx.font = `${S.fontSize}px ${this.font}`
      pctx.textBaseline = 'top'
      const light = (color: string, blur: number, glow: string) => {
        pctx.fillStyle = color
        pctx.shadowColor = glow
        pctx.shadowBlur = blur * dpr
      }
      light(mixHex(S.color, SPIDER.glowColor, shine), SPIDER.glowBlur * shine, SPIDER.glowColor)
      text.forEach((t, r) => t.trim() && pctx.fillText(t, 0, r * lineH))
      light(S.fruitColor, S.fruitGlow, S.fruitColor)
      for (const b of bright) pctx.fillText(b.t, b.c * cellW, b.r * lineH)
      pctx.shadowBlur = 0
    }
  }

  private drawTree(shape: Shape, pose: Pt[][], g: number) {
    const S = TREE
    const h = this.ictx
    h.lineCap = 'round'
    h.lineJoin = 'round'
    const thick = S.trunk * U * (0.22 + 0.78 * smooth(g / 0.95))
    // leaves behind the wood
    h.fillStyle = grey(S.leafInk)
    const L = S.leafSize * U
    const leaf = (p: Pt[], at: number, a: number, s: number) => {
      const u = Math.min(0.999, at) * (p.length - 1), i = Math.floor(u), f = u - i
      const x = p[i].x + (p[i + 1].x - p[i].x) * f, y = p[i].y + (p[i + 1].y - p[i].y) * f
      const d = p[i + 1].a + a
      h.beginPath()
      h.ellipse(x + (Math.cos(d) * L * s) / 2, y + (Math.sin(d) * L * s) / 2, (L * s) / 2, L * s * 0.24, d, 0, Math.PI * 2)
      h.fill()
    }
    shape.branches.forEach((b, i) => {
      const q = smooth((g - b.born - 0.02) / 0.2)
      if (b.depth > 0 && q > 0.05) b.leaves.slice(0, Math.round(S.leaves)).forEach((l) => leaf(pose[i], l.at, l.a, l.s * q))
    })
    // the sprout: two leaves on top until the first branches are there
    const young = 1 - smooth((g - 0.05) / 0.12)
    if (young > 0) for (const s of [-1, 1]) leaf(pose[0], 1, s * 0.95, 1.5 * young)
    // wood
    shape.branches.forEach((b, i) => {
      const q = shape.grown(b, g)
      if (q <= 0.02) return
      const p = pose[i]
      const w0 = b.depth === 0 ? thick : thick * [1, 0.42, 0.2, 0.12][b.depth] * (0.4 + 0.6 * q)
      const w1 = w0 * (b.depth === 0 ? 0.35 : 0.4)
      h.strokeStyle = grey(S.trunkInk * (b.depth > 1 ? 0.8 : 1))
      for (let j = 0; j < p.length - 1; j++) {
        h.lineWidth = Math.max(4, w0 + ((w1 - w0) * (j + 0.5)) / (p.length - 1))
        h.beginPath()
        h.moveTo(p[j].x, p[j].y)
        h.lineTo(p[j + 1].x, p[j + 1].y)
        h.stroke()
      }
    })
    // the foot gets wider: roots
    const r = thick * 0.5
    h.fillStyle = grey(S.trunkInk)
    h.beginPath()
    h.moveTo(-r * 2.1, 0)
    h.quadraticCurveTo(-r * 0.9, -r * 0.5, -r * 0.8, -r * 3)
    h.lineTo(r * 0.8, -r * 3)
    h.quadraticCurveTo(r * 0.9, -r * 0.5, r * 2.1, 0)
    h.fill()
  }
}

const grey = (v: number) => `rgb(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)})`
const disc = (h: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  h.beginPath()
  h.arc(x, y, r, 0, Math.PI * 2)
  h.fill()
}

// ============================ studio runner ==============================

/** One tree for the studio: any age, time lapse, picking and cutting (no points). */
export function startTree(canvas: HTMLCanvasElement) {
  const layer = new TreeLayer(canvas)
  let raf = 0, last = performance.now(), age = GROW_S * 0.6, fast = 0, seen = 0, knobs = ''
  const fresh = () => {
    layer.tree = newTree('studio', Math.floor(Math.random() * 4294967296), 0.5, 0)
  }
  fresh()
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    age += dt * (fast ? GROW_S / 30 : 1)
    if (fast && age > GROW_S + 5) fast = 0
    if (now - seen > 150) {
      seen = now
      const k = JSON.stringify(TREE)
      if (k !== knobs) layer.repaint() // a knob was moved
      knobs = k
    }
    canvas.getContext('2d')!.clearRect(0, 0, layer.W, layer.H)
    layer.draw(dt, age, { left: 0, right: layer.W, bottom: layer.H - 1, height: layer.H })
  }
  const onDown = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    const z = r.width / (layer.W || 1) || 1
    const k = layer.hitTest((e.clientX - r.left) / z, (e.clientY - r.top) / z, age)
    const t = layer.tree
    if (k === null || !t) return
    if (k === CUT) {
      layer.cut(t)
      layer.tree = null
      window.setTimeout(() => { fresh(); age = 0 }, TREE.fallTime * 1000 + 700)
    } else t.ready[k] = nextReady(t, k, age)
  }
  const ro = new ResizeObserver(() => layer.resize())
  ro.observe(canvas)
  canvas.addEventListener('pointerdown', onDown)
  raf = requestAnimationFrame(loop)
  const at = (part: number) => () => {
    fast = 0
    age = GROW_S * part
  }
  return {
    stop: () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
    },
    actions: {
      'new shape': fresh,
      'grow (30 s)': () => { fresh(); age = 0; fast = 1 },
      sprout: at(0.01), young: at(0.2), half: at(0.5), grown: at(1.01),
    },
  }
}
