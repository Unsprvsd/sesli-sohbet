// FISH — one ASCII fish made from a REAL fish video (like timhosqo's reel: a realistic
// source, turned into letters). Settings: FISH below (final values: src/ascii/final.json).
//
// Source: a short looping clip of a real fish, cut out on black, grey
// (src/ascii/fish/<kind>.webp = all frames in a grid + <kind>.json). Made with
// tools/fish_sprite.py from a free Pexels video. The detail, the light and the 3D feel
// come from the real video; the letters only "translate" it.
//
// Every frame:
//  1. the current video frame is drawn on a hidden canvas, at the fish's place, size,
//     tilt and turn (turning = the picture gets narrow, flips, gets wide again)
//  2. layer 1 "detail": letters picked by SHAPE (shapeAscii.ts), like the butterfly
//  3. layer 2 "blocks": ░ ▒ ▓ █ by the brightness of each cell, laid over layer 1
//     with blend mode "screen" (brighter wins) — the two-layer trick from the reel
// Movement: swims point to point, sometimes rests, the clip plays faster when it swims.

import { applyFinal } from '../tune'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'
import rainbowUrl from '../fish/rainbow.webp'
import rainbowMeta from '../fish/rainbow.json'

type P2 = [number, number]

/** Fish clips we have (tools/fish_sprite.py). The fish looks to the RIGHT in the clip. */
type SpriteMeta = { frames: number; cols: number; w: number; h: number; fps: number }
const KINDS: Record<string, { url: string; meta: SpriteMeta; box: number }> = {
  // box = clip width / fish length (the --box value of the tool)
  rainbow: { url: rainbowUrl, meta: rainbowMeta, box: 1.35 },
}

export const BLOCKS = ' ░▒▓█'

export const FISH = {
  kind: 'rainbow',
  // ---- look ----
  size: 0.22, // fish length, part of the screen height
  fontSize: 4, // letter size (smaller = more detail)
  lineHeight: 1.15,
  color: '#8a8a8a', // letter colour (grey for now)
  brightness: 1, // picture brightness before the letters
  contrast: 1.7, // picture contrast before the letters
  letters: LETTER_SETS.mixed, // layer 1 letters
  edge: 1.8, // sharper letter edges (1 = off)
  minInk: 0.05, // less ink than this = empty cell
  blocks: true, // layer 2: block letters on top
  blockMix: 0.3, // how strong the block layer is (0..1)
  blockFrom: 0.3, // cells darker than this get no block
  // ---- swimming ----
  speed: 0.08, // screen heights per second
  clipSpeed: 1, // how fast the video clip plays (1 = real speed)
  turnTime: 0.8, // seconds to turn around
  tilt: 12, // nose up / down when climbing / diving (degrees)
  rest: [2, 6] as P2, // seconds it stays at a point (sometimes)
  restChance: 0.4, // chance to rest at a point
  // ---- bubbles ----
  bubbles: true,
  bubbleEvery: [3, 8] as P2, // seconds between bubbles
  hitRadius: 0.5, // click this close counts (part of the length)
}
applyFinal(FISH, 'fish')

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const randIn = ([a, b]: P2) => rand(a, b)
const DEG = Math.PI / 180

// the clip images (loaded once)
const images: Record<string, HTMLImageElement> = {}
function clip(kind: string) {
  const k = KINDS[kind] ?? KINDS.rainbow
  let img = images[kind]
  if (!img) {
    img = images[kind] = new Image()
    img.src = k.url
  }
  return { ...k, img, ready: img.complete && img.naturalWidth > 0 }
}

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
  private tiltNow = 0
  /** position in the clip, in frames */
  private clipPos = Math.random() * 60
  private bubbleIn = randIn(FISH.bubbleEvery)
  bubbles: Bubble[] = []

  constructor(W: number, H: number) {
    this.x = rand(0.25, 0.75) * W
    this.y = rand(0.3, 0.7) * H
    this.face = this.faceGoal = Math.random() < 0.5 ? -1 : 1
    this.pickTarget(W, H)
  }

  private pickTarget(W: number, H: number) {
    const m = FISH.size * H * 0.8
    this.tx = rand(m, W - m)
    this.ty = rand(m * 0.7, H - m * 0.7)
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
      want = S.speed * H * Math.min(1, dist / (len * 1.5))
    }
    if (Math.abs(dx) > len * 0.25 && this.restLeft <= 0) this.faceGoal = Math.sign(dx)
    const turning = Math.abs(this.face - this.faceGoal) > 0.05
    const step = (2 / Math.max(0.1, S.turnTime)) * dt
    this.face += Math.max(-step, Math.min(step, this.faceGoal - this.face))
    if (turning) want *= 0.25

    const ux = dist > 1e-3 ? dx / dist : 0
    const uy = dist > 1e-3 ? dy / dist : 0
    const k = Math.min(1, dt * 1.5)
    this.vx += (ux * want - this.vx) * k
    this.vy += (uy * want * 0.5 - this.vy) * k
    this.x += this.vx * dt
    this.y += this.vy * dt

    // the clip plays faster when it swims (the real fish beats its tail faster)
    const sp = Math.hypot(this.vx, this.vy) / Math.max(1, S.speed * H)
    const fps = (KINDS[S.kind] ?? KINDS.rainbow).meta.fps
    this.clipPos += dt * fps * S.clipSpeed * (0.7 + 0.8 * Math.min(1.5, sp) + (turning ? 0.5 : 0))

    const tiltGoal = Math.max(-1, Math.min(1, -this.vy / Math.max(1, Math.abs(this.vx) + 15))) * S.tilt * DEG
    this.tiltNow += (tiltGoal - this.tiltNow) * Math.min(1, dt * 3)

    if (S.bubbles && (this.bubbleIn -= dt) <= 0) {
      this.bubbleIn = randIn(S.bubbleEvery)
      const n = 1 + Math.floor(Math.random() * 3)
      for (let i = 0; i < n; i++)
        this.bubbles.push({ x: this.x + this.face * len * 0.5, y: this.y - len * 0.05, r: rand(0, 1), age: -i * 0.3, wob: rand(0, 6) })
    }
    for (const b of this.bubbles) {
      b.age += dt
      if (b.age > 0) {
        b.y -= dt * H * 0.06
        b.x += Math.sin(b.age * 3 + b.wob) * dt * len * 0.12
      }
    }
    this.bubbles = this.bubbles.filter((b) => b.y > -20 && b.age < 14)
  }

  /** Draw the current clip frame on the hidden canvas (screen units). */
  draw(h: CanvasRenderingContext2D, H: number) {
    const S = FISH
    const c = clip(S.kind)
    if (!c.ready) return
    const { meta } = c
    const f = Math.floor(this.clipPos) % meta.frames
    const sx = (f % meta.cols) * meta.w
    const sy = Math.floor(f / meta.cols) * meta.h
    const boxW = S.size * H * c.box
    const boxH = (boxW * meta.h) / meta.w
    h.save()
    h.translate(this.x, this.y)
    h.rotate(this.tiltNow * Math.sign(this.face || 1))
    h.scale(Math.max(0.05, Math.abs(this.face)) * Math.sign(this.face || 1), 1)
    // a turning fish is seen more from the front/back: a bit darker
    h.filter = `brightness(${S.brightness * (0.55 + 0.45 * Math.abs(this.face))}) contrast(${S.contrast})`
    h.drawImage(c.img, sx, sy, meta.w, meta.h, -boxW / 2, -boxH / 2, boxW, boxH)
    h.restore()
  }

  box(H: number) {
    const k = KINDS[FISH.kind] ?? KINDS.rainbow
    const pw = (FISH.size * H * k.box) / 2 + 2
    const ph = (pw * k.meta.h) / k.meta.w + FISH.size * H * 0.15
    return { x0: this.x - pw, y0: this.y - ph, x1: this.x + pw, y1: this.y + ph }
  }
}

// ============================ the layer ==============================

/** Canvas that shows fish as letters (two layers: detail letters + blocks). */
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
    clip(FISH.kind) // start loading the clip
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
      chars: S.letters, sub: [6, 9], contrast: S.edge, minInk: S.minInk,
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
    m.setContrast(S.edge)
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
        hctx.filter = 'none'
        hctx.fillStyle = '#000'
        hctx.fillRect(c0 * sx, r0 * sy, bw * sx, bh * sy)
        hctx.setTransform(sx / cellW, 0, 0, sy / lineH, 0, 0)
        f.draw(hctx, this.H)
        const data = hctx.getImageData(c0 * sx, r0 * sy, bw * sx, bh * sy).data
        // layer 1: detail letters (by shape)
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
        m.convert(data, bw, bh).forEach((line, y) => {
          if (line.trim()) ctx.fillText(line, c0 * cellW, (r0 + y) * lineH)
        })
        // layer 2: blocks by cell brightness, "screen" over layer 1
        if (S.blocks && S.blockMix > 0) {
          ctx.globalCompositeOperation = 'screen'
          ctx.globalAlpha = Math.min(1, S.blockMix)
          const rowPx = bw * sx * 4
          for (let cy = 0; cy < bh; cy++) {
            let line = ''
            for (let cx = 0; cx < bw; cx++) {
              let sum = 0
              for (let yy = 0; yy < sy; yy++) {
                const o = (cy * sy + yy) * rowPx + cx * sx * 4
                for (let xx = 0; xx < sx; xx++) sum += data[o + xx * 4]
              }
              const v = sum / (sx * sy * 255)
              const t = (v - S.blockFrom) / Math.max(0.01, 1 - S.blockFrom)
              line += t <= 0 ? ' ' : BLOCKS[Math.min(BLOCKS.length - 1, 1 + Math.floor(t * (BLOCKS.length - 1)))]
            }
            if (line.trim()) ctx.fillText(line, c0 * cellW, (r0 + cy) * lineH)
          }
          ctx.globalCompositeOperation = 'source-over'
          ctx.globalAlpha = 1
        }
      }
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
  if (import.meta.env.DEV) (window as unknown as { __studioFish: FishLayer }).__studioFish = layer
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
