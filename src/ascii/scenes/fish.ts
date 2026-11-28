// FISH — one ASCII fish made from a REAL fish video (like timhosqo's reel: a realistic
// source, turned into letters). Settings: FISH below (final values: src/ascii/final.json).
//
// Source: a short looping clip of a real fish, cut out on black, grey
// (src/ascii/fish/<kind>.webp = all frames in a grid + <kind>.json). Made with
// tools/fish_sprite.py from a free Pexels video.
//
// Every frame:
//  1. the current clip frame is drawn on a hidden canvas, at the fish's place, size, tilt
//  2. optional: only a few grey steps (levels) -> a more "drawn" look
//  3. layer 1: letters — by SHAPE (shapeAscii.ts) or classic by brightness (ramp)
//  4. layer 2: blocks ░ ▒ ▓ █ by brightness, "screen" blend (the reel's two-layer trick)
// Movement: it NEVER turns on screen (the clip only shows one side, a flat flip breaks the
// illusion). It swims across, leaves, and comes back later the other way — as if it turned
// out of sight. Depth: it drifts nearer / further (far = smaller, darker, slower).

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
  // ---- ASCII style ----
  style: 'shape', // 'shape' = letters follow the outline | 'ramp' = classic: letter by brightness
  letters: LETTER_SETS.mixed, // 'shape' letters
  ramp: ' .:-=+*#%@', // 'ramp' letters, dark -> bright
  edge: 1.8, // sharper letter edges (1 = off, 'shape' only)
  minInk: 0.05, // less ink than this = empty cell
  levels: 0, // 0 = all greys; 3–6 = only a few grey steps (looks more drawn)
  blocks: true, // second layer: block letters on top
  blockMix: 0.3, // how strong the block layer is (0..1)
  blockFrom: 0.3, // cells darker than this get no block
  clipFps: 0, // 0 = smooth clip; 6–12 = steppy, like hand-made animation
  // ---- swimming ----
  speed: 0.08, // screen heights per second
  clipSpeed: 1, // how fast the video clip plays (1 = real speed)
  tilt: 10, // nose up / down when climbing / diving (degrees)
  wander: 0.25, // how much it goes up / down on the way (part of the screen height)
  hoverChance: 0.3, // sometimes it slows down and hovers for a moment
  hover: [1.5, 4] as P2, // seconds of hovering
  depth: 0.35, // goes nearer / further: 0 = never; far = smaller, darker, slower
  away: [2, 8] as P2, // seconds out of sight before it comes back
  // ---- bubbles ----
  bubbles: true,
  bubbleEvery: [3, 8] as P2, // seconds between bubbles
  hitRadius: 0.5, // click this close counts (part of the length)
}
applyFinal(FISH, 'fish')

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const randIn = ([a, b]: P2) => rand(a, b)
const DEG = Math.PI / 180
const kindOf = () => KINDS[FISH.kind] ?? KINDS.rainbow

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
  x = 0
  y = 0
  vy = 0
  /** 1 = swims (and looks) to the right, -1 = to the left. Never changes on screen. */
  face = 1
  /** 0 = near (full size), 1 = far back */
  z = 0
  private zGoal = 0
  private ty = 0
  private hoverLeft = 0
  private hoverIn = 0
  private speedNow = 0
  private awayLeft = 0
  private tiltNow = 0
  /** position in the clip, in frames */
  private clipPos = Math.random() * 60
  private bubbleIn = randIn(FISH.bubbleEvery)
  bubbles: Bubble[] = []

  constructor(W: number, H: number, inside = true) {
    this.face = Math.random() < 0.5 ? -1 : 1
    this.enter(W, H)
    if (inside) this.x = rand(0.2, 0.8) * W
  }

  /** size factor from depth: far = smaller */
  scale() {
    return 1 - 0.4 * FISH.depth * this.z
  }

  private halfW(H: number) {
    return (FISH.size * H * kindOf().box * this.scale()) / 2
  }

  /** start just outside the screen, swimming in */
  private enter(W: number, H: number) {
    this.z = this.zGoal = FISH.depth > 0 ? Math.random() : 0
    const hw = this.halfW(H)
    this.x = this.face > 0 ? -hw : W + hw
    this.y = this.ty = rand(0.25, 0.75) * H
    this.vy = 0
    this.speedNow = FISH.speed * H * this.scale()
    this.hoverIn = rand(2, 6)
  }

  /** true while it is out of sight (between two crossings) */
  get away() {
    return this.awayLeft > 0
  }

  update(dt: number, W: number, H: number) {
    const S = FISH
    const len = S.size * H
    if (this.awayLeft > 0) {
      this.awayLeft -= dt
      if (this.awayLeft <= 0) {
        this.face = -this.face // it turned around out of sight
        this.enter(W, H)
      }
      return
    }
    // speed: normal, or hovering for a moment (not at the edges)
    const inView = this.x > len && this.x < W - len
    if (this.hoverLeft > 0) this.hoverLeft -= dt
    else if ((this.hoverIn -= dt) <= 0) {
      this.hoverIn = rand(3, 8)
      if (inView && Math.random() < S.hoverChance) this.hoverLeft = randIn(S.hover)
    }
    const want = S.speed * H * (this.hoverLeft > 0 ? 0.08 : 1) * this.scale()
    this.speedNow += (want - this.speedNow) * Math.min(1, dt * 1.2)
    this.x += this.face * this.speedNow * dt

    // up / down: drift to a new height now and then
    if (Math.abs(this.ty - this.y) < len * 0.1 && Math.random() < dt * 0.4) {
      const m = len * 0.6
      this.ty = Math.max(m, Math.min(H - m, this.y + rand(-1, 1) * S.wander * H))
    }
    const vyWant = Math.max(-1, Math.min(1, (this.ty - this.y) / (len * 0.8))) * Math.max(this.speedNow, S.speed * H * 0.3) * 0.35
    this.vy += (vyWant - this.vy) * Math.min(1, dt * 1.5)
    this.y += this.vy * dt

    // depth: slowly nearer / further
    if (Math.random() < dt * 0.15) this.zGoal = S.depth > 0 ? Math.random() : 0
    this.z += (this.zGoal - this.z) * Math.min(1, dt * 0.25)

    // the clip plays faster when it swims (the real fish beats its tail faster)
    const sp = this.speedNow / Math.max(1, S.speed * H)
    this.clipPos += dt * kindOf().meta.fps * S.clipSpeed * (0.6 + 0.6 * Math.min(1.5, sp))

    const tiltGoal = Math.max(-1, Math.min(1, -this.vy / Math.max(1, this.speedNow + 5))) * S.tilt * DEG
    this.tiltNow += (tiltGoal - this.tiltNow) * Math.min(1, dt * 3)

    // left the screen on the far side -> away for a while
    const hw = this.halfW(H)
    if ((this.face > 0 && this.x - hw > W) || (this.face < 0 && this.x + hw < 0)) {
      this.awayLeft = randIn(S.away)
      this.bubbles = []
      return
    }

    if (S.bubbles && (this.bubbleIn -= dt) <= 0) {
      this.bubbleIn = randIn(S.bubbleEvery)
      const n = 1 + Math.floor(Math.random() * 3)
      for (let i = 0; i < n; i++)
        this.bubbles.push({ x: this.x + this.face * len * 0.5 * this.scale(), y: this.y - len * 0.05, r: rand(0, 1), age: -i * 0.3, wob: rand(0, 6) })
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
    if (!c.ready || this.away) return
    const { meta } = c
    let f = Math.floor(this.clipPos)
    if (S.clipFps > 0) {
      const step = Math.max(1, meta.fps / S.clipFps)
      f = Math.floor(Math.floor(this.clipPos / step) * step)
    }
    f %= meta.frames
    const sx = (f % meta.cols) * meta.w
    const sy = Math.floor(f / meta.cols) * meta.h
    const boxW = S.size * H * c.box * this.scale()
    const boxH = (boxW * meta.h) / meta.w
    h.save()
    h.translate(this.x, this.y)
    h.rotate(this.tiltNow * this.face)
    h.scale(this.face, 1)
    // far away = darker (water between us and the fish)
    h.filter = `brightness(${S.brightness * (1 - 0.5 * S.depth * this.z)}) contrast(${S.contrast})`
    h.drawImage(c.img, sx, sy, meta.w, meta.h, -boxW / 2, -boxH / 2, boxW, boxH)
    h.restore()
  }

  box(H: number) {
    const k = kindOf()
    const pw = this.halfW(H) + 2
    const ph = (pw * k.meta.h) / k.meta.w + FISH.size * H * 0.15
    return { x0: this.x - pw, y0: this.y - ph, x1: this.x + pw, y1: this.y + ph }
  }
}

/** One line of letters per cell row: average brightness of each cell -> a letter of `chars`. */
function cellLetters(data: Uint8ClampedArray, bw: number, bh: number, sx: number, sy: number, chars: string, from: number) {
  const rowPx = bw * sx * 4
  const n = chars.length
  const lines: string[] = []
  for (let cy = 0; cy < bh; cy++) {
    let line = ''
    for (let cx = 0; cx < bw; cx++) {
      let sum = 0
      for (let yy = 0; yy < sy; yy++) {
        const o = (cy * sy + yy) * rowPx + cx * sx * 4
        for (let xx = 0; xx < sx; xx++) sum += data[o + xx * 4]
      }
      const t = (sum / (sx * sy * 255) - from) / Math.max(0.01, 1 - from)
      line += t <= 0 ? ' ' : chars[Math.min(n - 1, 1 + Math.floor(t * (n - 1)))]
    }
    lines.push(line)
  }
  return lines
}

// ============================ the layer ==============================

/** Canvas that shows fish as letters (two layers: letters + blocks). */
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
    return (
      this.fish.find((f) => !f.away && Math.hypot(x - f.x, y - f.y) <= FISH.hitRadius * FISH.size * this.H * f.scale()) ?? null
    )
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
      if (f.away) continue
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
        // fewer grey steps = a more "drawn" look
        if (S.levels >= 2) {
          const q = S.levels - 1
          for (let p = 0; p < data.length; p += 4) {
            const v = Math.round((data[p] / 255) * q) * (255 / q)
            data[p] = data[p + 1] = data[p + 2] = v
          }
        }
        const write = (lines: string[]) =>
          lines.forEach((line, y) => {
            if (line.trim()) ctx.fillText(line, c0 * cellW, (r0 + y) * lineH)
          })
        // layer 1: letters (by shape, or classic by brightness)
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
        write(S.style === 'ramp' ? cellLetters(data, bw, bh, sx, sy, S.ramp, S.minInk) : m.convert(data, bw, bh))
        // layer 2: blocks by cell brightness, "screen" over layer 1
        if (S.blocks && S.blockMix > 0) {
          ctx.globalCompositeOperation = 'screen'
          ctx.globalAlpha = Math.min(1, S.blockMix)
          write(cellLetters(data, bw, bh, sx, sy, BLOCKS, S.blockFrom))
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
