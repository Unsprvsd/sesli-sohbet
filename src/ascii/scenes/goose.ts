// GOLDEN GOOSE — walks on the ground line of the main screen and lays golden eggs
// (rules + walk: src/goose/goose.ts, this file only draws). Same style as the other animals:
// letters by shape, one grey-white, a real goose, not a cute one. Only the eggs are gold.
// Speed: every pose is turned into letters once and kept as a small picture; a frame only
// puts pictures at their exact places. Feet never slide: the step follows the way walked.
// Settings: GOOSE (final values from the studio: src/ascii/final.json).

import { applyFinal } from '../tune'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'
import { EGGS, eggAt, newGoose, nextEgg, poseAt, sitting } from '../../goose/goose'
import { CUT, type Tree } from '../../tree/tree'
import { Sparkles, sprite } from './swallowtail'
import type { Place } from './tree'

export const GOOSE = {
  // ---- goose ----
  size: 0.17, // height, part of the middle's height
  color: '#d8d8d8',
  glow: 5, // soft light (px)
  bodyInk: 0.62, // 0..1
  wingInk: 0.32, // the lines of the wing
  neckInk: 0.85,
  stride: 0.3, // one step (part of its height)
  // ---- eggs ----
  eggSize: 0.036, // height, part of the middle's height
  eggColor: '#f2c94c',
  eggGlow: 7,
  // ---- letters ----
  fontSize: 5,
  lineHeight: 1.15,
  letters: LETTER_SETS.symbols,
  contrast: 1.8,
  minInk: 0.06,
  feathers: 34, // when it is cut
}
applyFinal(GOOSE, 'goose')

const clamp = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (v: number) => {
  const x = clamp(v)
  return x * x * (3 - 2 * x)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const grey = (v: number) => `rgb(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)})`
/** pictures per double step / per movement of the neck or of sitting down: many = smooth */
const WALK_STEPS = 96
const POSE_STEPS = 24
/** pictures kept (they are made once, when they are needed first) */
const MAX_PICS = 600

/** The goose in white, looking right. 1 = its height, feet at (0, 0), up = negative.
 *  walk 0..1 = part of the step (-1 = stands), down 0..1 = head to the ground, sit 0..1. */
function drawGoose(h: CanvasRenderingContext2D, walk: number, down: number, sit: number) {
  const S = GOOSE
  const go = walk >= 0
  const w = walk * Math.PI * 2
  const lift = lerp(-0.4, -0.19, sit) + (go ? Math.abs(Math.sin(w)) * -0.012 : 0) // height of the body's middle
  h.lineCap = 'round'
  h.lineJoin = 'round'
  // legs: far one darker; the foot is on the ground for half of the step
  if (sit < 0.9)
    for (const far of [true, false]) {
      const p = go ? (walk + (far ? 0.5 : 0)) % 1 : 0.25
      const x = go ? (p < 0.5 ? lerp(0.13, -0.13, p * 2) : lerp(-0.13, 0.13, smooth((p - 0.5) * 2))) : far ? 0.05 : -0.05
      const up = go && p > 0.5 ? Math.sin((p - 0.5) * 2 * Math.PI) * 0.07 : 0
      const hipY = lift + 0.14, footY = -up - 0.015
      h.strokeStyle = h.fillStyle = grey(far ? 0.45 : 0.8)
      h.lineWidth = 0.035
      h.beginPath()
      h.moveTo(-0.02, hipY)
      h.lineTo(x * 0.5 - 0.035, (hipY + footY) / 2)
      h.lineTo(x, footY)
      h.stroke()
      h.beginPath() // webbed foot
      h.moveTo(x - 0.03, footY + 0.015)
      h.lineTo(x + 0.03, footY - 0.03)
      h.lineTo(x + 0.11, footY + 0.015 + up * 0.4)
      h.fill()
    }
  h.save()
  h.translate(0, lift)
  h.rotate(lerp(-0.1, 0.02, Math.max(down, sit)))
  // body: deep breast, flat back, pointed tail turned up
  h.fillStyle = grey(S.bodyInk)
  h.beginPath()
  h.moveTo(0.3, -0.08)
  h.bezierCurveTo(0.38, 0.06, 0.22, 0.2, 0.02, 0.19)
  h.bezierCurveTo(-0.18, 0.18, -0.32, 0.08, -0.52, -0.1)
  h.bezierCurveTo(-0.36, -0.1, -0.28, -0.16, -0.12, -0.18)
  h.bezierCurveTo(0.06, -0.21, 0.22, -0.2, 0.3, -0.08)
  h.fill()
  // folded wing: dark lines, long feathers to the tail
  h.strokeStyle = grey(S.wingInk * 0.4)
  h.lineWidth = 0.03
  for (const [y, x0, x1] of [[0.07, 0.16, -0.3], [0, 0.1, -0.38], [-0.06, 0.02, -0.42]]) {
    h.beginPath()
    h.moveTo(x0, y)
    h.quadraticCurveTo((x0 + x1) / 2, y + 0.06, x1, y - 0.07)
    h.stroke()
  }
  h.restore()
  // neck: from the breast up (an S), or down to the ground
  const nx = 0.24, ny = lift - 0.08
  const bob = go ? Math.sin(w * 2) * 0.012 : 0
  const hx = lerp(0.36, 0.56, down) + bob, hy = lerp(Math.min(-0.9, lift - 0.5), -0.09, down) + (sit > 0 ? 0.03 * sit : 0)
  const c1x = lerp(0.42, 0.44, down), c1y = lerp(ny - 0.12, ny - 0.02, down), c2x = lerp(0.2, 0.52, down), c2y = lerp(hy + 0.14, hy - 0.22, down)
  h.strokeStyle = grey(S.neckInk)
  for (const [width, part] of [[0.15, 0.35], [0.105, 0.7], [0.085, 1]]) {
    h.lineWidth = width
    h.beginPath()
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * part, u = 1 - t
      h.lineTo(u * u * u * nx + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * hx, u * u * u * ny + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * hy)
    }
    h.stroke()
  }
  // head + strong bill
  h.save()
  h.translate(hx, hy)
  h.rotate(lerp(0.08, 1.05, down))
  h.fillStyle = grey(1)
  h.beginPath()
  h.ellipse(0.015, 0, 0.075, 0.055, 0, 0, Math.PI * 2)
  h.fill()
  h.beginPath()
  h.moveTo(0.06, -0.045)
  h.quadraticCurveTo(0.13, -0.03, 0.18, 0.02)
  h.lineTo(0.06, 0.045)
  h.fill()
  h.restore()
}

type Pic = { cv: HTMLCanvasElement; x: number; y: number; w: number; h: number }
type Feather = { x: number; y: number; vx: number; vy: number; ph: number; age: number; life: number; ch: string }

/** Canvas that shows the goose and its eggs. Places in canvas px. */
export class GooseLayer {
  goose: Tree | null = null
  /** eggs I just clicked: place -> its ready age */
  hidden = new Map<number, number>()
  /** the pointer is over the goose: show the X */
  aim = false
  private pics = new Map<string, Pic>()
  private feathers: Feather[] = []
  private sparkles = new Sparkles()
  private ctx: CanvasRenderingContext2D
  private ink = document.createElement('canvas')
  private ictx = this.ink.getContext('2d', { willReadFrequently: true })!
  private matcher: ShapeAscii | null = null
  private key = ''
  private place: Place = { left: 0, right: 1, bottom: 1, height: 1 }
  private t = 0
  private walked = 0 // px, for the feet
  private lastX = NaN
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
    const S = GOOSE
    return [S.fontSize, S.lineHeight, S.letters, S.minInk, window.devicePixelRatio, document.fonts?.status].join('|')
  }

  resize() {
    const S = GOOSE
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
  /** make all pictures again */
  repaint() {
    this.pics.clear()
  }

  private get size() {
    return this.place.height * GOOSE.size
  }
  private X(x: number) {
    return this.place.left + (this.place.right - this.place.left) * x
  }

  /** One drawing as letters, kept. Box in px around (0, 0) = on the ground. */
  private pic(name: string, half: number, up: number, down: number, scale: number, color: string, glow: number, paint: (h: CanvasRenderingContext2D) => void): Pic {
    const old = this.pics.get(name)
    if (old) return old
    const { cellW, lineH, ictx, ink } = this
    const m = this.matcher!
    m.setContrast(GOOSE.contrast)
    const cl = Math.ceil(half / cellW) + 2, u = Math.ceil(up / lineH) + 1, bh = u + Math.ceil(down / lineH), bw = cl * 2
    ink.width = bw * m.sx
    ink.height = bh * m.sy
    ictx.fillStyle = '#000'
    ictx.fillRect(0, 0, ink.width, ink.height)
    ictx.setTransform((m.sx / cellW) * scale, 0, 0, (m.sy / lineH) * scale, cl * m.sx, u * m.sy)
    paint(ictx)
    const dpr = window.devicePixelRatio || 1
    const pad = Math.ceil(glow * 1.5)
    const w = bw * cellW + pad * 2, h = bh * lineH + pad * 2
    const cv = document.createElement('canvas')
    cv.width = Math.ceil(w * dpr)
    cv.height = Math.ceil(h * dpr)
    const g = cv.getContext('2d')!
    g.scale(dpr, dpr)
    g.font = `${GOOSE.fontSize}px ${this.font}`
    g.textBaseline = 'top'
    g.fillStyle = g.shadowColor = color
    g.shadowBlur = glow * dpr
    m.convert(ictx.getImageData(0, 0, ink.width, ink.height).data, bw, bh).forEach((t, r) => t.trim() && g.fillText(t, pad, pad + r * lineH))
    const p = { cv, x: -cl * cellW - pad, y: -u * lineH - pad, w: cv.width / dpr, h: cv.height / dpr }
    if (this.pics.size > MAX_PICS) this.pics.clear()
    this.pics.set(name, p)
    return p
  }

  /** is there anything to draw? */
  get busy() {
    return !!this.goose || this.feathers.length > 0
  }

  /** where egg k (or the goose itself, CUT) is, canvas px */
  spot(goose: Tree, k: number, age: number) {
    const { bottom, height } = this.place
    if (k === CUT) return { x: this.X(poseAt(goose.seed, age).x), y: bottom - this.size * 0.42 }
    return { x: this.X(eggAt(goose.seed, goose.ready[k], k)), y: bottom - (GOOSE.eggSize * height) / 2 }
  }

  /** what is under (x, y): an egg, CUT = the goose, null = nothing */
  hitTest(x: number, y: number, age: number): number | null {
    const { goose } = this
    if (!goose) return null
    let best: number | null = null, bestD = Math.max(13, GOOSE.eggSize * this.place.height * 0.8)
    for (let k = 0; k < EGGS; k++) {
      if (age < goose.ready[k] || this.hidden.get(k) === goose.ready[k]) continue
      const p = this.spot(goose, k, age), d = Math.hypot(p.x - x, p.y - y)
      if (d < bestD) {
        bestD = d
        best = k
      }
    }
    if (best !== null) return best
    const p = this.spot(goose, CUT, age)
    return Math.abs(x - p.x) < this.size * 0.45 && y > this.place.bottom - this.size && y < this.place.bottom - this.size * 0.12 ? CUT : null
  }

  /** it was cut: only feathers are left */
  cut(goose: Tree, age: number) {
    const { x, y } = this.spot(goose, CUT, age)
    const s = this.size
    for (let i = 0; i < GOOSE.feathers; i++) {
      const a = Math.random() * Math.PI * 2, v = s * (0.3 + Math.random() * 1.1)
      this.feathers.push({
        x: x + Math.cos(a) * s * 0.25 * Math.random(), y: y + Math.sin(a) * s * 0.18 * Math.random(),
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - s * 0.5, ph: Math.random() * 6, age: 0, life: 2.2 + Math.random() * 1.8,
        ch: "~'`,(){}"[Math.floor(Math.random() * 8)],
      })
    }
  }

  /** The caller clears the canvas first. */
  draw(dt: number, age: number, place: Place, still = false) {
    const { ctx, goose } = this
    const S = GOOSE
    if (this.key !== this.settingsKey()) this.resize()
    if (this.place.height !== place.height) this.repaint()
    this.place = place
    this.t += dt
    ctx.save()
    ctx.beginPath()
    ctx.rect(place.left, 0, place.right - place.left, place.bottom + 1)
    ctx.clip()
    if (goose) {
      const s = this.size, dpr = window.devicePixelRatio || 1
      const put = (p: Pic, x: number, y: number) => ctx.drawImage(p.cv, x + p.x, Math.round((y + p.y) * dpr) / dpr, p.w, p.h)
      const e = S.eggSize * place.height
      const egg = this.pic('egg', e, e * 1.2, 0, e, S.eggColor, S.eggGlow, (h) => {
        h.fillStyle = '#fff'
        h.beginPath() // pointed end up
        h.moveTo(0, -1)
        h.bezierCurveTo(0.26, -1, 0.42, -0.6, 0.42, -0.4)
        h.bezierCurveTo(0.42, -0.14, 0.24, 0, 0, 0)
        h.bezierCurveTo(-0.24, 0, -0.42, -0.14, -0.42, -0.4)
        h.bezierCurveTo(-0.42, -0.6, -0.26, -1, 0, -1)
        h.fill()
      })
      for (let k = 0; k < EGGS; k++)
        if (age >= goose.ready[k] && this.hidden.get(k) !== goose.ready[k]) put(egg, this.X(eggAt(goose.seed, goose.ready[k], k)), place.bottom)

      const p = poseAt(goose.seed, age)
      const x = this.X(p.x)
      const moved = Math.abs(x - this.lastX)
      if (moved < 60) this.walked += moved
      this.lastX = x
      const sit = Math.round(sitting(goose, age) * POSE_STEPS) / POSE_STEPS
      // standing: now and then the head goes down to look for food
      const eat = p.walking || sit > 0 || still ? 0 : smooth(p.still - 0.4) * smooth(Math.sin(p.still * 0.9 + p.step) * 2.4 - 0.9) * (0.92 + 0.08 * Math.sin(this.t * 7))
      const down = Math.round(eat * POSE_STEPS) / POSE_STEPS
      const walk = p.walking && !still ? Math.floor(((this.walked / (s * S.stride * 2)) % 1) * WALK_STEPS) / WALK_STEPS : -1
      put(
        this.pic(`${p.dir}|${walk}|${down}|${sit}`, s * 0.8, s * 1.05, s * 0.03, s, S.color, S.glow, (h) => {
          h.scale(p.dir, 1)
          drawGoose(h, walk, down, sit)
        }),
        x,
        place.bottom,
      )
      if (this.aim) {
        const c = sprite('X', 15, this.font, '#ffffff', 5, 700)
        ctx.fillStyle = '#000'
        ctx.beginPath()
        ctx.arc(x, place.bottom - s * 0.4, 10, 0, Math.PI * 2)
        ctx.fill()
        ctx.drawImage(c.cv, x - c.half, place.bottom - s * 0.4 - c.half, c.half * 2, c.half * 2)
      }
      if (!still) this.sparkles.update(Math.min(dt, 0.5), true, x, place.bottom - s * 0.5, s * 0.6, this.H)
    } else {
      this.lastX = NaN
      if (!this.feathers.length && this.pics.size) this.repaint() // gone: free the memory
      if (!still) this.sparkles.update(Math.min(dt, 0.5), false, 0, 0, 0, this.H)
    }
    if (!still) this.sparkles.draw(ctx, this.font, S.eggColor)
    for (const f of this.feathers) {
      f.age += dt
      const drag = Math.exp(-dt * 2.6)
      f.vx *= drag
      f.vy = f.vy * drag + this.size * 0.5 * dt * 2.6 * 0.35
      f.x += (f.vx + Math.sin(f.age * 3 + f.ph) * this.size * 0.16) * dt
      f.y = Math.min(place.bottom - 5, f.y + f.vy * dt)
      const c = sprite(f.ch, 9, this.font, S.color, 4)
      ctx.globalAlpha = Math.min(1, (f.life - f.age) * 1.2) * 0.95
      if (ctx.globalAlpha > 0 && f.age < f.life) ctx.drawImage(c.cv, f.x - c.half, f.y - c.half, c.half * 2, c.half * 2)
    }
    this.feathers = this.feathers.filter((f) => f.age < f.life)
    ctx.restore()
  }

  /** clears the strip above the ground it can touch */
  clear() {
    const { left, right, bottom } = this.place
    const up = this.size * 2.6
    this.ctx.clearRect(left, bottom - up, right - left, up + 2)
  }
}

// ============================ studio runner ==============================

/** One goose for the studio: eggs every few seconds, picking and cutting (no points). */
export function startGoose(canvas: HTMLCanvasElement) {
  const layer = new GooseLayer(canvas)
  let raf = 0, last = performance.now(), seen = 0, knobs = '', age = 0, speed = 1
  const fresh = () => {
    layer.goose = newGoose('studio', Math.floor(Math.random() * 4294967296), 0)
    age = 30
    speed = 1
  }
  fresh()
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    age += dt * speed
    if (now - seen > 150) {
      seen = now
      const k = JSON.stringify(GOOSE)
      if (k !== knobs) layer.repaint() // a knob was moved
      knobs = k
    }
    canvas.getContext('2d')!.clearRect(0, 0, layer.W, layer.H)
    layer.draw(dt, age, { left: 0, right: layer.W, bottom: layer.H - 1, height: layer.H })
  }
  const at = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect(), z = r.width / (layer.W || 1) || 1
    return layer.hitTest((e.clientX - r.left) / z, (e.clientY - r.top) / z, age)
  }
  const cut = () => {
    if (!layer.goose) return
    layer.cut(layer.goose, age)
    layer.goose = null
    window.setTimeout(fresh, 4500)
  }
  const onMove = (e: PointerEvent) => void (layer.aim = at(e) === CUT)
  const onDown = (e: PointerEvent) => {
    const k = at(e), g = layer.goose
    if (k === null || !g) return
    if (k === CUT) cut()
    else g.ready[k] = nextEgg(g, k, age)
  }
  const ro = new ResizeObserver(() => layer.resize())
  ro.observe(canvas)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  raf = requestAnimationFrame(loop)
  return {
    stop: () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
    },
    actions: {
      'new goose': fresh,
      'lay an egg': () => {
        const next = layer.goose && Math.min(...layer.goose.ready.filter((r) => r > age + 7))
        if (next && Number.isFinite(next)) age = next - 7
      },
      cut,
    },
  }
}
