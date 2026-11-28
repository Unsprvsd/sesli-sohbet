// FISH — one small ASCII fish (side view), first step towards an aquarium.
// Settings: FISH below (final values from the studio: src/ascii/final.json).
//
// It swims from point to point, now and then glides or rests (slow tail), and
// TURNS AROUND smoothly: the body gets narrow, flips, and gets wide again (looks 3D).
// Tail fin beats faster when it swims faster; small bubbles rise from its mouth now and then.
// Drawn white on a hidden canvas, then letters are picked by SHAPE (shapeAscii.ts),
// exactly like the butterfly and the spider.

import { applyFinal } from '../tune'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'

type P2 = [number, number]

export const FISH = {
  // ---- look ----
  size: 0.12, // fish length, part of the screen height
  fontSize: 7, // letter size (smaller = finer fish)
  lineHeight: 1.15,
  color: '#7a7a7a', // letter colour
  letters: LETTER_SETS.symbols, // letters it may use
  contrast: 1.8, // sharper letter edges (1 = off)
  minInk: 0.06, // less ink than this = empty cell
  bodyInk: 0.8, // body brightness 0..1
  finInk: 0.5, // fins brightness 0..1
  stripes: true, // two dark stripes on the body
  bodyHeight: 0.42, // body height, part of its length (round fish ↔ slim fish)
  // ---- swimming ----
  speed: 0.1, // screen heights per second
  tailHz: 2.2, // tail beats per second at full speed
  tailSwing: 0.45, // how far the tail fin opens / closes
  wave: 0.03, // body bends up / down with the tail (part of its length)
  turnTime: 0.7, // seconds to turn around
  tilt: 18, // body tilts up / down when it climbs / dives (degrees)
  rest: [1, 4] as P2, // seconds it stays still at a point (sometimes)
  restChance: 0.35, // chance to rest at a point
  // ---- bubbles ----
  bubbles: true,
  bubbleEvery: [2, 6] as P2, // seconds between bubbles
  hitRadius: 0.55, // click this close counts (part of the length)
}
applyFinal(FISH, 'fish')

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const randIn = ([a, b]: P2) => rand(a, b)
const DEG = Math.PI / 180

type Bubble = { x: number; y: number; r: number; age: number; wob: number }

export class Fish {
  x: number
  y: number
  vx = 0
  vy = 0
  /** -1 = looks left, 1 = looks right; between = turning (narrow) */
  face = 1
  private faceGoal = 1
  private tx = 0
  private ty = 0
  private restLeft = 0
  private tailPhase = 0
  private tiltNow = 0
  private bubbleIn = randIn(FISH.bubbleEvery)
  bubbles: Bubble[] = []

  constructor(W: number, H: number) {
    this.x = rand(0.2, 0.8) * W
    this.y = rand(0.3, 0.7) * H
    this.face = this.faceGoal = Math.random() < 0.5 ? -1 : 1
    this.pickTarget(W, H)
  }

  private pickTarget(W: number, H: number) {
    const m = FISH.size * H
    this.tx = rand(m, W - m)
    this.ty = rand(m * 0.8, H - m * 0.8)
  }

  update(dt: number, W: number, H: number) {
    const S = FISH
    const len = S.size * H
    const dx = this.tx - this.x
    const dy = this.ty - this.y
    const dist = Math.hypot(dx, dy)
    let want = 0
    if (this.restLeft > 0) {
      this.restLeft -= dt
      if (this.restLeft <= 0) this.pickTarget(W, H)
    } else if (dist < len * 0.3) {
      if (Math.random() < S.restChance) this.restLeft = randIn(S.rest)
      else this.pickTarget(W, H)
    } else {
      // slow down near the point, a gentle swim otherwise
      want = S.speed * H * Math.min(1, dist / (len * 1.5))
    }
    // it must look where it goes: turn first, then swim
    if (Math.abs(dx) > len * 0.2 && this.restLeft <= 0) this.faceGoal = Math.sign(dx)
    const turning = Math.abs(this.face - this.faceGoal) > 0.05
    const step = (2 / Math.max(0.1, S.turnTime)) * dt
    this.face += Math.max(-step, Math.min(step, this.faceGoal - this.face))
    if (turning) want *= 0.3

    // velocity eases towards the wanted direction
    const ux = dist > 1e-3 ? dx / dist : 0
    const uy = dist > 1e-3 ? dy / dist : 0
    const k = Math.min(1, dt * 1.8)
    this.vx += (ux * want - this.vx) * k
    this.vy += (uy * want * 0.6 - this.vy) * k
    this.x += this.vx * dt
    this.y += this.vy * dt

    // tail: beats faster with speed, never fully stops
    const sp = Math.hypot(this.vx, this.vy) / Math.max(1, S.speed * H)
    this.tailPhase += dt * Math.PI * 2 * S.tailHz * (0.25 + 0.75 * Math.min(1.5, sp) + (turning ? 0.6 : 0))
    // tilt: nose up when climbing
    const tiltGoal = Math.max(-1, Math.min(1, -this.vy / Math.max(1, Math.abs(this.vx) + 20))) * S.tilt * DEG
    this.tiltNow += (tiltGoal - this.tiltNow) * Math.min(1, dt * 3)

    // bubbles
    if (S.bubbles && (this.bubbleIn -= dt) <= 0) {
      this.bubbleIn = randIn(S.bubbleEvery)
      const n = 1 + Math.floor(Math.random() * 3)
      for (let i = 0; i < n; i++)
        this.bubbles.push({
          x: this.x + this.face * len * 0.5,
          y: this.y - len * 0.05 + i * len * 0.12,
          r: rand(0, 1),
          age: -i * 0.25,
          wob: rand(0, 6),
        })
    }
    for (const b of this.bubbles) {
      b.age += dt
      if (b.age > 0) {
        b.y -= dt * H * 0.07
        b.x += Math.sin(b.age * 3 + b.wob) * dt * len * 0.15
      }
    }
    this.bubbles = this.bubbles.filter((b) => b.y > -20 && b.age < 12)
  }

  /** Draw the fish on the hidden canvas (white = ink), around (x, y). */
  draw(h: CanvasRenderingContext2D, H: number) {
    const S = FISH
    const L = S.size * H
    const ink = (v: number) => {
      const c = Math.round(Math.max(0, Math.min(1, v)) * 255)
      return `rgb(${c},${c},${c})`
    }
    const bh = S.bodyHeight / 2 // half body height (length = 1)
    const beat = Math.sin(this.tailPhase)
    const bend = beat * S.wave
    h.save()
    h.translate(this.x, this.y)
    h.rotate(this.tiltNow * Math.sign(this.face || 1))
    h.scale(L * Math.max(0.06, Math.abs(this.face)) * Math.sign(this.face || 1), L)
    // units: nose at x = +0.5, tail root at x = -0.32, fish faces +x

    // tail fin (opens / closes with the beat)
    const open = 1 - S.tailSwing * (0.5 + 0.5 * beat)
    h.fillStyle = ink(S.finInk)
    h.beginPath()
    h.moveTo(-0.3, bend)
    h.quadraticCurveTo(-0.45, bend - 0.05, -0.56, bend - bh * 0.95 * open)
    h.quadraticCurveTo(-0.5, bend, -0.56, bend + bh * 0.95 * open)
    h.quadraticCurveTo(-0.45, bend + 0.05, -0.3, bend)
    h.fill()
    // dorsal fin (top) and belly fin
    h.beginPath()
    h.moveTo(0.12, -bh * 0.85)
    h.quadraticCurveTo(-0.02, -bh * 1.7, -0.2, -bh * 1.25)
    h.quadraticCurveTo(-0.12, -bh * 0.8, -0.18, -bh * 0.55)
    h.fill()
    h.beginPath()
    h.moveTo(0.0, bh * 0.85)
    h.quadraticCurveTo(-0.08, bh * 1.45, -0.18, bh * 1.2)
    h.quadraticCurveTo(-0.14, bh * 0.85, -0.16, bh * 0.6)
    h.fill()

    // body: a lemon shape that bends a little with the tail
    h.fillStyle = ink(S.bodyInk)
    h.beginPath()
    h.moveTo(0.5, 0)
    h.bezierCurveTo(0.45, -bh * 1.05, 0.0, -bh * 1.1, -0.2, -bh * 0.55 + bend * 0.5)
    h.quadraticCurveTo(-0.3, -bh * 0.2 + bend, -0.34, bend)
    h.quadraticCurveTo(-0.3, bh * 0.2 + bend, -0.2, bh * 0.55 + bend * 0.5)
    h.bezierCurveTo(0.0, bh * 1.1, 0.45, bh * 1.05, 0.5, 0)
    h.fill()

    // stripes, gill line, side fin, eye (dark)
    h.strokeStyle = '#000'
    h.lineCap = 'round'
    if (S.stripes) {
      h.lineWidth = 0.05
      for (const sx of [0.08, -0.1]) {
        h.beginPath()
        h.moveTo(sx + 0.03, -bh * 0.95)
        h.quadraticCurveTo(sx - 0.03, 0, sx + 0.03, bh * 0.95)
        h.stroke()
      }
    }
    h.lineWidth = 0.025
    h.beginPath()
    h.arc(0.42, 0, bh * 0.75, Math.PI * 0.72, Math.PI * 1.28)
    h.stroke()
    // side fin flaps a little
    h.fillStyle = ink(S.finInk)
    h.beginPath()
    h.ellipse(0.16, bh * 0.35, 0.09, 0.03 + 0.02 * Math.sin(this.tailPhase * 1.5), 0.5, 0, Math.PI * 2)
    h.fill()
    h.fillStyle = '#000'
    h.beginPath()
    h.arc(0.33, -bh * 0.25, 0.045, 0, Math.PI * 2)
    h.fill()
    h.restore()
  }

  box(H: number) {
    const pad = FISH.size * H * 0.75
    return { x0: this.x - pad, y0: this.y - pad, x1: this.x + pad, y1: this.y + pad }
  }
}

// ============================ the layer ==============================

/** Canvas that shows fish as letters. */
export class FishLayer {
  fish: Fish[] = []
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
    const S = FISH
    return [S.fontSize, S.lineHeight, S.letters, S.minInk, document.fonts?.status].join('|')
  }

  resize() {
    const S = FISH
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

  hitTest(x: number, y: number): Fish | null {
    const r = FISH.hitRadius * FISH.size * this.H
    return this.fish.find((f) => Math.hypot(x - f.x, y - f.y) <= r) ?? null
  }

  update(dt: number) {
    for (const f of this.fish) f.update(dt, this.W, this.H)
  }

  draw() {
    const S = FISH
    const { ctx, hctx, cellW, lineH, cols, rows } = this
    if (this.key !== this.settingsKey()) this.resize()
    const m = this.matcher!
    m.setContrast(S.contrast)
    ctx.clearRect(0, 0, this.W, this.H)
    ctx.fillStyle = S.color
    ctx.font = `${S.fontSize}px ${this.font}`
    const sx = m.sx, sy = m.sy
    for (const f of this.fish) {
      const b = f.box(this.H)
      const c0 = Math.max(0, Math.floor(b.x0 / cellW)), c1 = Math.min(cols, Math.ceil(b.x1 / cellW))
      const r0 = Math.max(0, Math.floor(b.y0 / lineH)), r1 = Math.min(rows, Math.ceil(b.y1 / lineH))
      const bw = c1 - c0, bh = r1 - r0
      if (bw > 0 && bh > 0) {
        hctx.setTransform(1, 0, 0, 1, 0, 0)
        hctx.fillStyle = '#000'
        hctx.fillRect(c0 * sx, r0 * sy, bw * sx, bh * sy)
        hctx.setTransform(sx / cellW, 0, 0, sy / lineH, 0, 0)
        f.draw(hctx, this.H)
        const data = hctx.getImageData(c0 * sx, r0 * sy, bw * sx, bh * sy).data
        m.convert(data, bw, bh).forEach((line, y) => {
          if (line.trim()) ctx.fillText(line, c0 * cellW, (r0 + y) * lineH)
        })
      }
      // bubbles: single letters on the grid, bigger as they rise
      for (const bb of f.bubbles) {
        if (bb.age < 0) continue
        const ch = bb.age < 1.2 ? '.' : bb.r < 0.5 ? 'o' : 'O'
        const c = Math.round(bb.x / cellW), r = Math.round(bb.y / lineH)
        if (c >= 0 && c < cols && r >= 0 && r < rows) ctx.fillText(ch, c * cellW, r * lineH)
      }
    }
  }
}

// ============================ studio runner ==============================

/** Runs one fish on a canvas for the studio. Click = catch (a new one comes). */
export function startFish(canvas: HTMLCanvasElement) {
  const layer = new FishLayer(canvas)
  let raf = 0, last = performance.now(), wait = 0.3
  const spawn = () => {
    layer.fish = [new Fish(layer.W, layer.H)]
  }
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (!layer.fish.length && (wait -= dt) <= 0) {
      spawn()
      wait = 1.2
    }
    layer.update(dt)
    layer.draw()
  }
  const onDown = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    const k = r.width / (layer.W || 1) || 1
    const f = layer.hitTest((e.clientX - r.left) / k, (e.clientY - r.top) / k)
    if (f) layer.fish = layer.fish.filter((o) => o !== f)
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
    newFish: spawn,
  }
}
