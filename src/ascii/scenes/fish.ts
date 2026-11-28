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
// Movement: it stays in the aquarium, swims point to point, rests, drifts nearer / further.
// 3D TURN (2.5D, own code, no AI): the clip frame is cut into thin slices along the body;
// the head turns first and the body follows; each slice gets narrow when seen edge-on and
// shows its other side (mirrored) after that; nearer parts get bigger, edge-on darker.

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
  // ---- swimming (it stays in the aquarium) ----
  speed: 0.08, // screen heights per second
  clipSpeed: 1, // how fast the video clip plays (1 = real speed)
  tilt: 10, // nose up / down when climbing / diving (degrees)
  wander: 0.35, // how far up / down the next point can be (part of the screen height)
  restChance: 0.35, // chance to rest (hover) at a point
  rest: [1.5, 5] as P2, // seconds of resting
  depth: 0.35, // goes nearer / further: 0 = never; far = smaller, darker, slower
  // ---- 3D turn (2.5D: the picture is cut in slices along the body) ----
  turnTime: 1.6, // seconds for a whole turn
  turnLead: 0.35, // head turns first, the tail follows later (0 = all at once)
  turnSlices: 32, // more = smoother bend
  turnDepth: 0.2, // the part coming towards us gets bigger
  turnShade: 0.45, // parts seen edge-on get darker
  turnThick: 0.14, // body thickness seen edge-on (part of the fish length)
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
const smooth = (t: number) => t * t * (3 - 2 * t)
const clamp01 = (t: number) => Math.max(0, Math.min(1, t))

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

// small canvas where the turn slices are put together (shared, one fish draws at a time)
const turnCanvas = document.createElement('canvas')
const turnCtx = turnCanvas.getContext('2d')!

type Bubble = { x: number; y: number; r: number; age: number; wob: number }
type Turn = { from: number; to: number; t: number }

export class Fish {
  x = 0
  y = 0
  vy = 0
  /** body angle around the vertical axis: 0 = looks right, ±π = looks left */
  yaw = 0
  /** set while turning: from -> to (one half turn, via the front or the back) */
  turn: Turn | null = null
  /** 0 = near (full size), 1 = far back */
  z = 0
  private zGoal = 0
  private tx = 0
  private ty = 0
  private restLeft = 0
  private speedNow = 0
  private tiltNow = 0
  /** position in the clip, in frames */
  private clipPos = Math.random() * 60
  private bubbleIn = randIn(FISH.bubbleEvery)
  bubbles: Bubble[] = []

  constructor(W: number, H: number) {
    this.x = rand(0.25, 0.75) * W
    this.y = rand(0.3, 0.7) * H
    this.yaw = Math.random() < 0.5 ? 0 : Math.PI
    this.z = this.zGoal = FISH.depth > 0 ? Math.random() : 0
    this.pickTarget(W, H)
  }

  /** angle of the body slice at u (0 = tail end of the clip, 1 = head end) */
  yawAt(u: number) {
    const tr = this.turn
    if (!tr) return this.yaw
    const lead = Math.max(0, FISH.turnLead)
    const k = smooth(clamp01(tr.t * (1 + lead) - lead * (1 - u)))
    return tr.from + (tr.to - tr.from) * k
  }

  /** where the head looks on screen: 1 = right, -1 = left, between = turning */
  get face() {
    return Math.cos(this.yawAt(1))
  }

  /** size factor from depth: far = smaller */
  scale() {
    return 1 - 0.4 * FISH.depth * this.z
  }

  private pickTarget(W: number, H: number) {
    const S = FISH
    const m = S.size * H * 0.75
    this.tx = rand(m, W - m)
    this.ty = Math.max(m * 0.7, Math.min(H - m * 0.7, this.y + rand(-1, 1) * S.wander * H))
  }

  update(dt: number, W: number, H: number) {
    const S = FISH
    const len = S.size * H
    const dx = this.tx - this.x
    const dy = this.ty - this.y
    const dist = Math.hypot(dx, dy)
    const dir = Math.cos(this.yaw) >= 0 ? 1 : -1

    // turning: one half turn, head first
    if (this.turn) {
      this.turn.t += dt / Math.max(0.2, S.turnTime)
      if (this.turn.t >= 1) {
        this.yaw = Math.atan2(Math.sin(this.turn.to), Math.cos(this.turn.to))
        if (Math.abs(this.yaw) > 3) this.yaw = Math.PI // keep "left" as +π
        this.turn = null
      }
    } else if (this.restLeft <= 0 && Math.abs(dx) > len * 0.3 && Math.sign(dx) !== dir) {
      // the next point is behind it -> turn around (randomly via the front or the back)
      const way = Math.random() < 0.5 ? 1 : -1
      this.turn = { from: this.yaw, to: this.yaw + way * Math.PI, t: 0 }
    }

    // speed: rest at a point, slow while turning
    let want = 0
    if (this.restLeft > 0) {
      this.restLeft -= dt
      if (this.restLeft <= 0) this.pickTarget(W, H)
    } else if (dist < len * 0.35) {
      if (Math.random() < S.restChance) this.restLeft = randIn(S.rest)
      else this.pickTarget(W, H)
    } else {
      want = S.speed * H * Math.min(1, dist / (len * 1.2)) * this.scale()
    }
    if (this.turn) want *= 0.35
    this.speedNow += (want - this.speedNow) * Math.min(1, dt * 1.2)
    // it swims where its middle points
    this.x += Math.cos(this.yawAt(0.5)) * this.speedNow * dt
    const vyWant = Math.max(-1, Math.min(1, dy / (len * 0.8))) * Math.max(this.speedNow, S.speed * H * 0.25) * 0.4
    this.vy += (vyWant - this.vy) * Math.min(1, dt * 1.5)
    this.y += this.vy * dt
    // never leave the aquarium
    const m = len * 0.55
    this.x = Math.max(m, Math.min(W - m, this.x))
    this.y = Math.max(len * 0.3, Math.min(H - len * 0.3, this.y))

    // depth: slowly nearer / further
    if (Math.random() < dt * 0.12) this.zGoal = S.depth > 0 ? Math.random() : 0
    this.z += (this.zGoal - this.z) * Math.min(1, dt * 0.25)

    // the clip plays faster when it swims or turns (tail beats faster)
    const sp = this.speedNow / Math.max(1, S.speed * H)
    this.clipPos += dt * kindOf().meta.fps * S.clipSpeed * (0.6 + 0.6 * Math.min(1.5, sp) + (this.turn ? 0.6 : 0))

    const tiltGoal = Math.max(-1, Math.min(1, -this.vy / Math.max(1, this.speedNow + 5))) * S.tilt * DEG
    this.tiltNow += (tiltGoal - this.tiltNow) * Math.min(1, dt * 3)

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
    if (!c.ready) return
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
    // far = darker (water between us and the fish). No canvas filters here: they are
    // very slow (each one works on the whole canvas). Brightness / contrast are done on
    // the pixels later, only around the fish (FishLayer.draw).
    const fog = 1 - 0.5 * S.depth * this.z
    h.save()
    h.translate(this.x, this.y)
    h.rotate(this.tiltNow * this.face)
    h.globalAlpha = fog

    if (!this.turn) {
      h.scale(Math.cos(this.yaw) >= 0 ? 1 : -1, 1)
      h.drawImage(c.img, sx, sy, meta.w, meta.h, -boxW / 2, -boxH / 2, boxW, boxH)
      h.restore()
      return
    }

    // 2.5D turn: slices along the body. Each slice has its own angle (head first);
    // walking along the body we add up where each slice ends on screen (x) and how far
    // it comes towards us (z). Seen edge-on a slice is thin; past edge-on we see its
    // other side (mirrored picture). The slices are put together on a small canvas
    // (clip pixels), then drawn on the big one in one go.
    const N = Math.max(4, Math.round(S.turnSlices))
    const step = meta.w / N // in clip pixels
    const thick = (S.turnThick * meta.w) / c.box
    const px = new Float32Array(N + 1)
    const pz = new Float32Array(N + 1)
    const ang = new Float32Array(N)
    for (let i = 0; i < N; i++) {
      ang[i] = this.yawAt((i + 0.5) / N)
      px[i + 1] = px[i] + Math.cos(ang[i]) * step
      pz[i + 1] = pz[i] + Math.sin(ang[i]) * step
    }
    // keep the middle of the body where the fish is
    const mid = N / 2
    const mx = (px[Math.floor(mid)] + px[Math.ceil(mid)]) / 2
    const mz = (pz[Math.floor(mid)] + pz[Math.ceil(mid)]) / 2
    // far slices first, near slices last (they cover the far ones: the clip has
    // transparency around the fish)
    const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => pz[a] + pz[a + 1] - (pz[b] + pz[b + 1]))
    const tw = Math.ceil(meta.w * (1 + S.turnDepth) + 4)
    const th = Math.ceil(meta.h * (1 + S.turnDepth) + 4)
    if (turnCanvas.width !== tw || turnCanvas.height !== th) {
      turnCanvas.width = tw
      turnCanvas.height = th
    }
    const t = turnCtx
    t.setTransform(1, 0, 0, 1, 0, 0)
    t.clearRect(0, 0, tw, th)
    for (const i of order) {
      const cs = Math.cos(ang[i])
      const cz = (pz[i] + pz[i + 1]) / 2 - mz
      // perspective: nearer (cz > 0) = bigger, in height AND width, and further out
      const ky = Math.max(0.3, 1 + (S.turnDepth * cz) / (meta.w / 2))
      const cx = ((px[i] + px[i + 1]) / 2 - mx) * ky
      const w = (Math.abs(cs) * step + Math.abs(Math.sin(ang[i])) * thick * 0.5) * ky + 0.6
      const hh = meta.h * ky
      t.setTransform(cs >= 0 ? 1 : -1, 0, 0, 1, tw / 2 + cx, th / 2)
      t.globalCompositeOperation = 'source-over'
      t.drawImage(c.img, sx + i * step, sy, step, meta.h, -w / 2, -hh / 2, w, hh)
      // edge-on = darker: a see-through black layer only on this slice's fish pixels
      const dark = S.turnShade * (1 - Math.abs(cs))
      if (dark > 0.01) {
        t.globalCompositeOperation = 'source-atop'
        t.fillStyle = `rgba(0,0,0,${dark})`
        t.fillRect(-w / 2, -hh / 2, w, hh)
      }
    }
    t.globalCompositeOperation = 'source-over'
    const k = boxW / meta.w // clip pixels -> screen
    h.drawImage(turnCanvas, (-tw / 2) * k, (-th / 2) * k, tw * k, th * k)
    h.restore()
  }

  /** studio button: turn around now and swim the other way */
  turnAround(W: number, H: number) {
    if (this.turn) return
    const way = Math.random() < 0.5 ? 1 : -1
    this.turn = { from: this.yaw, to: this.yaw + way * Math.PI, t: 0 }
    const newDir = Math.cos(this.yaw) >= 0 ? -1 : 1
    const len = FISH.size * H
    this.restLeft = 0
    this.tx = Math.max(len, Math.min(W - len, this.x + newDir * W * 0.4))
    this.ty = this.y
  }

  box(H: number) {
    const k = kindOf()
    const pw = (FISH.size * H * k.box * this.scale()) / 2 + 2
    const ph = ((pw * k.meta.h) / k.meta.w) * (1 + FISH.turnDepth) + FISH.size * H * 0.15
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

  private lut = new Uint8ClampedArray(256)
  private lutKey = ''
  /** grey value -> grey value after brightness, contrast and grey steps */
  private toneTable() {
    const S = FISH
    const key = `${S.brightness}|${S.contrast}|${S.levels}`
    if (key !== this.lutKey) {
      this.lutKey = key
      for (let v = 0; v < 256; v++) {
        let x = ((v / 255) * S.brightness - 0.5) * S.contrast + 0.5
        x = Math.max(0, Math.min(1, x))
        if (S.levels >= 2) x = Math.round(x * (S.levels - 1)) / (S.levels - 1)
        this.lut[v] = x * 255
      }
      this.lut[0] = 0 // the black background stays black
    }
    return this.lut
  }

  hitTest(x: number, y: number): Fish | null {
    return (
      this.fish.find((f) => Math.hypot(x - f.x, y - f.y) <= FISH.hitRadius * FISH.size * this.H * f.scale()) ?? null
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
        // brightness + contrast (+ fewer grey steps = a more "drawn" look), with a
        // table of 256 values; only the pixels around the fish
        const lut = this.toneTable()
        for (let p = 0; p < data.length; p += 4) data[p] = data[p + 1] = data[p + 2] = lut[data[p]]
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
    turnNow: () => layer.fish[0]?.turnAround(layer.W, layer.H),
  }
}
