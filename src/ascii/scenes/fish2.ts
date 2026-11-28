// FISH v2 — a STYLIZED 3D fish, designed once from the real video, drawn from sheets.
// Settings: FISH2 below (final values from the studio: src/ascii/final.json, key "fish2").
// v1 (real video + 2.5D slices) is frozen: fish.ts, git tag fish-v1, vault "Fish v1".
//
// Two skins: stylized (<kind>3d.webp) or the real video picture put on the 3D model like a
// mockup (<kind>3dv.webp, tools/fish3d.py --skin video).
// The sheet (src/ascii/fish/<kind>3d.webp, made by tools/fish3d.py): rows = view angles
// from -90° (head away from us) over 0° (side view, head right) to +90° (head towards us),
// columns = a swim cycle. The app only PICKS the right picture: the other half of the
// circle (head to the left) is the same pictures mirrored. Between two angles it blends
// the two neighbours, so turning is smooth. No slicing / bending at run time.
//
// Movement (same as v1): it stays in the aquarium (which has depth), always swims forward
// and slowly turns its heading towards the next point — also towards / away from us.
// Letters: the picture -> hidden canvas -> letters by shape (+ optional block layer).

import { applyFinal } from '../tune'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'
import rainbowUrl from '../fish/rainbow3d.webp'
import rainbowMeta from '../fish/rainbow3d.json'
import rainbowVideoUrl from '../fish/rainbow3dv.webp'
import rainbowVideoMeta from '../fish/rainbow3dv.json'
import angelVideoUrl from '../fish/angel3dv.webp'
import angelVideoMeta from '../fish/angel3dv.json'
import clownVideoUrl from '../fish/clown3dv.webp'
import clownVideoMeta from '../fish/clown3dv.json'

type P2 = [number, number]

/** sheets made by tools/fish3d.py */
type SheetMeta = { angles: number; from: number; to: number; frames: number; w: number; h: number; fishWidth: number; cycle: number }
const KINDS: Record<string, { url: string; meta: SheetMeta }> = {
  rainbow: { url: rainbowUrl, meta: rainbowMeta }, // stylized (toon) skin
  'rainbow-video': { url: rainbowVideoUrl, meta: rainbowVideoMeta }, // the video as the skin (mockup)
  // angelfish (Pexels 3824572), video skin; made with --fins core (long fins = veils)
  'angel-video': { url: angelVideoUrl, meta: angelVideoMeta },
  // clownfish (Pexels 5548246, 16.8-19.4 s), cut out by colour, levelled (--rotate -12),
  // video skin, --fins core --thick 0.45 --veil 0.9
  'clown-video': { url: clownVideoUrl, meta: clownVideoMeta },
}

export const BLOCKS = ' ░▒▓█'

export const FISH2 = {
  kind: 'rainbow-video', // skin: 'rainbow-video' (video mockup, chosen) or 'rainbow' (stylized)
  // ---- look ----
  size: 0.22, // fish length, part of the screen height
  fontSize: 4, // letter size (smaller = more detail)
  lineHeight: 1.15,
  color: '#8a8a8a', // letter colour (grey for now)
  brightness: 1, // picture brightness before the letters
  contrast: 1.4, // picture contrast before the letters
  letters: LETTER_SETS.mixed, // letters (picked by shape)
  edge: 1.8, // sharper letter edges (1 = off)
  minInk: 0.05, // less ink than this = empty cell
  levels: 0, // 0 = all greys; 3–6 = only a few grey steps
  blocks: false, // second layer: block letters on top ("screen")
  blockMix: 0.3,
  blockFrom: 0.3,
  // ---- shine: bright parts glow white + sparkles (whimsy look, like the ASCII jellyfish reel) ----
  shineOn: 'clown-video', // which fish: 'off', 'all' or one kind (clownfish first)
  shineFrom: 0.62, // brightness where letters start to shine white (0..1)
  shineColor: '#ffffff',
  shineContrast: 1.35, // extra contrast for these fish (whites brighter, darks darker)
  glow: 0.9, // glow around the bright letters (in letter widths, 0 = none)
  shimmer: 0.35, // bright letters twinkle a little (0 = still)
  sparks: 3, // sparkles per second around the bright parts
  // ---- colour: the sheets are grey, so each letter gets ONE clean colour for its part
  //      (dark edges / body / white stripes) — flat colours, no shading filter ----
  tintOn: 'clown-video', // which fish: 'off', 'all' or one kind
  tintDark: '#3a3a3a', // dark parts (black stripe edges)
  tintMid: '#ff7300', // middle parts (the orange body), full bright orange
  tintLight: '#ffffff', // bright parts (white stripes) stay white
  tintSplit: [0.1, 0.58] as P2, // brightness where dark -> body and body -> white
  tintLift: 1, // < 1 brightens the middle greys (fuller body, but moves the split)
  // coloured fish are drawn with BIG, readable letters, one colour per letter (like the
  // clownfish ASCII art reference): letter size + letters per part (thin -> solid)
  tintFont: 7,
  bodyLetters: '.:cCoO0@', // orange body
  whiteLetters: ':+NMB8@', // white stripes
  edgeLetters: '.:', // dark edges ('' = leave empty)
  tintCover: 0.35, // a letter needs at least this much fish under it
  // ---- swimming ----
  speed: 0.07, // screen heights per second
  swimSpeed: 1, // how fast the swim cycle (tail) plays
  turnRate: 30, // how fast it can change its heading (degrees per second)
  climb: 25, // steepest climb / dive while wandering (degrees, nose up / down)
  climbChase: 60, // steepest climb / dive while chasing food or the pointer
  pitchRate: 70, // how fast the nose can turn up / down (degrees per second)
  wander: 0.35, // how far up / down the next point can be (part of the screen height)
  tankDepth: 0.6, // how deep the aquarium is (part of the screen height)
  depth: 0.45, // far away = this much smaller (and darker)
  restChance: 0.25,
  rest: [1.5, 5] as P2,
  blend: true, // blend the two nearest angles (smoother turns)
  // ---- bubbles ----
  bubbles: true,
  bubbleEvery: [3, 8] as P2,
  hitRadius: 0.5,
}
applyFinal(FISH2, 'fish2')

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const randIn = ([a, b]: P2) => rand(a, b)
const DEG = Math.PI / 180
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

const images: Record<string, HTMLImageElement> = {}
function sheet(kind: string) {
  const k = KINDS[kind] ?? KINDS.rainbow
  let img = images[kind]
  if (!img) {
    img = images[kind] = new Image()
    img.src = k.url
  }
  return { ...k, img, ready: img.complete && img.naturalWidth > 0 }
}

/** z = depth when it was let out (0 front .. 1 back), for the water surface height */
/** does this fish get the shine look? */
const shines = (kind: string) => FISH2.shineOn === 'all' || FISH2.shineOn === kind
/** does this fish get colours? */
const tinted = (kind: string) => FISH2.tintOn === 'all' || FISH2.tintOn === kind

type Spark = { x: number; y: number; age: number; life: number }

type Bubble = { x: number; y: number; r: number; age: number; wob: number; z: number }

export class Fish2 {
  x = 0
  y = 0
  /** depth in px: 0 = at the front glass, tankDepth * H = at the back */
  zPos = 0
  vy = 0
  /** heading: 0 = to the right, π = to the left, +π/2 = towards us, -π/2 = away */
  yaw = 0
  yawRate = 0
  private tx = 0
  private ty = 0
  private tz = 0
  private restLeft = 0
  private speedNow = 0
  /** nose up (+) / down (−) in radians: the fish swims along its nose (diagonal paths) */
  pitch = 0
  private pitchRate = 0
  private Hlast = 1
  /** swim cycle position, 0..1 */
  private phase = Math.random()
  private bubbleIn = randIn(FISH2.bubbleEvery)
  bubbles: Bubble[] = []
  /** water surface height (px) at a depth 0..1; bubbles pop there. null = top of the screen */
  surfaceAt: ((z: number) => number) | null = null
  /** 1 = normal; lower = slower (hungry fish). The studio never changes it. */
  speedMul = 1
  /** 1 = adult; smaller = baby. The studio never changes it. */
  sizeMul = 1
  /** sad fish stay low in the tank and look dim */
  sad = false
  /** which fish (KINDS key); null = the studio setting FISH2.kind */
  kind: string | null
  /** a point to swim to (food or the pointer), in canvas px; null = swim around freely */
  goal: { x: number; y: number } | null = null
  /** speed factor while it has a goal */
  boost = 1

  constructor(W: number, H: number, kind: string | null = null) {
    this.kind = kind
    sheet(this.k)
    this.Hlast = H
    this.x = rand(0.25, 0.75) * W
    this.y = rand(0.3, 0.7) * H
    this.zPos = rand(0, 1) * FISH2.tankDepth * H
    this.yaw = Math.random() < 0.5 ? 0 : Math.PI
    this.pickTarget(W, H)
  }

  /** 0 = front, 1 = back of the aquarium */
  get zn() {
    return this.zPos / Math.max(1, FISH2.tankDepth * this.Hlast)
  }

  get face() {
    return Math.cos(this.yaw)
  }

  get k() {
    return this.kind ?? FISH2.kind
  }

  private get meta() {
    return (KINDS[this.k] ?? KINDS.rainbow).meta
  }

  scale() {
    return (1 - FISH2.depth * this.zn) * this.sizeMul
  }

  private wasChasing = false

  /** the mouth, in canvas px */
  mouth(H: number) {
    const half = FISH2.size * H * 0.5 * this.scale()
    return { x: this.x + this.face * Math.cos(this.pitch) * half, y: this.y - Math.sin(this.pitch) * half }
  }

  /** a little puff of bubbles at the mouth (after eating) */
  puff(H: number) {
    const m = this.mouth(H)
    for (let i = 0; i < 3; i++) this.bubbles.push({ x: m.x, y: m.y - FISH2.size * H * 0.05, r: rand(0, 1), age: -i * 0.15, wob: rand(0, 6), z: this.zn })
  }

  private pickTarget(W: number, H: number) {
    const S = FISH2
    const m = S.size * H * 0.75
    this.tx = rand(m, W - m)
    const wantY = this.sad ? rand(0.65, 0.85) * H : this.y + rand(-1, 1) * S.wander * H
    this.ty = Math.max(m * 0.7, Math.min(H - m * 0.7, wantY))
    this.tz = rand(0, 1) * S.tankDepth * H
  }

  update(dt: number, W: number, H: number) {
    const S = FISH2
    this.Hlast = H
    const len = S.size * H
    const chasing = this.goal !== null
    if (this.goal) {
      // chase the goal: no resting, swim to the front of the tank
      this.tx = this.goal.x
      this.ty = this.goal.y
      this.tz = 0
      this.restLeft = 0
    } else if (this.wasChasing) {
      this.pickTarget(W, H)
    }
    this.wasChasing = chasing
    const dx = this.tx - this.x
    const dz = this.tz - this.zPos
    const dy = this.ty - this.y
    const dist = Math.hypot(dx, dz)

    let want = S.speed * H * this.speedMul * (0.6 + 0.4 * this.sizeMul)
    if (chasing) {
      want *= this.boost
      // close to the point: slow down (no jitter)
      const near = Math.hypot(dx, dy)
      if (near < len * 0.3) want *= Math.max(0.15, near / (len * 0.3))
    } else if (this.restLeft > 0) {
      this.restLeft -= dt
      want *= 0.15
      if (this.restLeft <= 0) this.pickTarget(W, H)
    } else if (dist < len * 0.6) {
      if (Math.random() < S.restChance) this.restLeft = randIn(S.rest)
      else this.pickTarget(W, H)
    }
    this.speedNow += (want - this.speedNow) * Math.min(1, dt * 0.8)

    // steer slowly towards the point (also in depth); towards us = +π/2
    const goal = Math.atan2(-dz, dx)
    const diff = wrapAngle(goal - this.yaw)
    const max = S.turnRate * DEG * (chasing ? 2 : 1)
    const rateWant = Math.max(-max, Math.min(max, diff * 1.2))
    this.yawRate += (rateWant - this.yawRate) * Math.min(1, dt * 1.5)
    this.yaw = wrapAngle(this.yaw + this.yawRate * dt)

    // nose up / down towards the point: the steeper the point, the steeper the path
    // (up to `climb`, or `climbChase` while chasing); it turns smoothly like the heading
    const yTop = len * 0.3, yBot = H - len * 0.3
    const maxPitch = (chasing ? S.climbChase : S.climb) * DEG
    let pitchGoal = Math.atan2(-dy, Math.max(Math.hypot(dx, dz), len * 0.4))
    pitchGoal = Math.max(-maxPitch, Math.min(maxPitch, pitchGoal))
    if ((this.y <= yTop + 1 && pitchGoal > 0) || (this.y >= yBot - 1 && pitchGoal < 0)) pitchGoal = 0
    const pMax = S.pitchRate * DEG * (chasing ? 1.5 : 1)
    const pWant = Math.max(-pMax, Math.min(pMax, (pitchGoal - this.pitch) * 2))
    this.pitchRate += (pWant - this.pitchRate) * Math.min(1, dt * 3)
    this.pitch += this.pitchRate * dt

    // swim along the nose: part of the speed goes up / down
    const flat = Math.cos(this.pitch) * this.speedNow
    this.x += Math.cos(this.yaw) * flat * dt
    this.zPos -= Math.sin(this.yaw) * flat * dt
    this.vy = -Math.sin(this.pitch) * this.speedNow
    this.y += this.vy * dt
    const m = len * 0.5
    this.x = Math.max(m, Math.min(W - m, this.x))
    this.y = Math.max(yTop, Math.min(yBot, this.y))
    this.zPos = Math.max(0, Math.min(S.tankDepth * H, this.zPos))

    // swim cycle: faster when it swims fast or turns
    const sp = this.speedNow / Math.max(1, S.speed * H)
    this.phase = (this.phase + (dt / this.meta.cycle) * S.swimSpeed * (1 + 0.5 * (1 - this.sizeMul)) * (0.4 + 0.6 * this.speedMul) * (0.5 + 0.6 * Math.min(1.5, sp) + Math.min(0.5, Math.abs(this.yawRate)))) % 1


    if (S.bubbles && (this.bubbleIn -= dt) <= 0) {
      this.bubbleIn = randIn(S.bubbleEvery)
      const n = 1 + Math.floor(Math.random() * 3)
      for (let i = 0; i < n; i++)
        this.bubbles.push({ x: this.mouth(H).x, y: this.mouth(H).y - len * 0.05, r: rand(0, 1), age: -i * 0.3, wob: rand(0, 6), z: this.zn })
    }
    for (const b of this.bubbles) {
      b.age += dt
      if (b.age > 0) {
        b.y -= dt * H * 0.06
        b.x += Math.sin(b.age * 3 + b.wob) * dt * len * 0.12
      }
    }
    const surf = this.surfaceAt
    this.bubbles = this.bubbles.filter((b) => b.y > (surf ? surf(b.z) : -20) && b.age < 14)
  }

  /** Draw the right sheet picture(s) on the hidden canvas (screen units, black below).
   *  cover: first erase what is under this fish (a fish further back), so it does not shine through. */
  draw(h: CanvasRenderingContext2D, H: number, cover = false) {
    const S = FISH2
    const c = sheet(this.k)
    if (!c.ready) return
    const { meta } = c
    // heading -> view angle of the sheet (-90..+90) + mirror for the left half
    let view = this.yaw
    let mirror = false
    if (Math.abs(view) > Math.PI / 2) {
      view = wrapAngle(Math.PI - view)
      mirror = true
    }
    const deg = Math.max(meta.from, Math.min(meta.to, view / DEG))
    const pos = ((deg - meta.from) / (meta.to - meta.from)) * (meta.angles - 1)
    const r0 = Math.floor(pos)
    const r1 = Math.min(meta.angles - 1, r0 + 1)
    const wB = S.blend ? pos - r0 : Math.round(pos - r0)
    // mirrored = the tail bend is mirrored too -> half a cycle later
    const ph = (this.phase + (mirror ? 0.5 : 0)) % 1
    const col = Math.floor(ph * meta.frames) % meta.frames
    const boxW = (S.size * H * this.scale()) / meta.fishWidth
    const boxH = (boxW * meta.h) / meta.w
    const fog = (1 - 0.6 * S.depth * this.zn) * (this.sad ? 0.7 : 1)
    h.save()
    h.translate(this.x, this.y)
    // nose up = turn the picture against the clock when it faces right (canvas y points down);
    // face = cos(heading): full tilt from the side, none when it faces us / swims away
    h.rotate(-this.pitch * this.face)
    if (mirror) h.scale(-1, 1)
    const put = (row: number, a: number) => {
      if (a <= 0.002) return
      h.globalAlpha = a * fog
      h.drawImage(c.img, col * meta.w, row * meta.h, meta.w, meta.h, -boxW / 2, -boxH / 2, boxW, boxH)
    }
    if (cover) {
      // cut this fish's shape out of what is already there (fish behind it)
      h.globalCompositeOperation = 'destination-out'
      const put1 = (row: number, a: number) => {
        if (a <= 0.002) return
        h.globalAlpha = a
        h.drawImage(c.img, col * meta.w, row * meta.h, meta.w, meta.h, -boxW / 2, -boxH / 2, boxW, boxH)
      }
      put1(r0, 1 - wB)
      if (r1 !== r0) put1(r1, wB)
    }
    // "lighter" adds the two neighbours on the black background: A·(1-w) + B·w
    h.globalCompositeOperation = 'lighter'
    put(r0, 1 - wB)
    if (r1 !== r0) put(r1, wB)
    h.restore()
  }

  /** studio button: make it turn around (the next point is behind it) */
  turnAround(W: number, H: number) {
    const len = FISH2.size * H
    const dir = Math.cos(this.yaw) >= 0 ? 1 : -1
    this.restLeft = 0
    this.tx = Math.max(len, Math.min(W - len, this.x - dir * W * 0.45))
    this.tz = rand(0, 1) * FISH2.tankDepth * H
  }

  box(H: number) {
    const meta = this.meta
    const pw = (FISH2.size * H * this.scale()) / meta.fishWidth / 2 + 2
    const ph = (pw * meta.h) / meta.w + FISH2.size * H * 0.12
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

export class Fish2Layer {
  fish: Fish2[] = []
  /** single letters drawn on top, in canvas px (set by the scene every frame) */
  marks: { x: number; y: number; ch: string }[] = []
  /** water surface height (px) at a depth 0..1 (set by the tank); bubbles pop there */
  surfaceAt: ((z: number) => number) | null = null
  private ctx: CanvasRenderingContext2D
  private hidden = document.createElement('canvas')
  private hctx = this.hidden.getContext('2d', { willReadFrequently: true })!
  private matcher: ShapeAscii | null = null
  private key = ''
  private lut = new Uint8ClampedArray(256)
  private lutKey = ''
  private lutShine = new Uint8ClampedArray(256)
  private lift = new Uint8ClampedArray(256)
  private bigKey = ''
  private bigW = 6
  private bigH = 10
  private liftKey = -1
  private lutShineKey = ''
  /** sparkles around the bright parts (canvas px) */
  private sparks: Spark[] = []
  private lastDraw = performance.now()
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
    sheet(FISH2.kind)
    this.resize()
  }

  private settingsKey() {
    const S = FISH2
    return [S.fontSize, S.lineHeight, S.letters, S.minInk, document.fonts?.status].join('|')
  }

  resize() {
    const S = FISH2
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

  /** grey -> grey after brightness, contrast and grey steps (black stays black);
   *  shine = the extra contrast of the shine look */
  private toneTable(shine = false) {
    const S = FISH2
    const c = S.contrast * (shine ? S.shineContrast : 1)
    const key = `${S.brightness}|${c}|${S.levels}`
    const lut = shine ? this.lutShine : this.lut
    if (key !== (shine ? this.lutShineKey : this.lutKey)) {
      if (shine) this.lutShineKey = key
      else this.lutKey = key
      for (let v = 0; v < 256; v++) {
        let x = ((v / 255) * S.brightness - 0.5) * c + 0.5
        x = Math.max(0, Math.min(1, x))
        if (S.levels >= 2) x = Math.round(x * (S.levels - 1)) / (S.levels - 1)
        lut[v] = x * 255
      }
      lut[0] = 0
    }
    return lut
  }

  /** grey -> brighter grey for coloured fish (middle greys lifted, black stays black) */
  private liftTable() {
    const k = FISH2.tintLift
    if (k !== this.liftKey) {
      this.liftKey = k
      for (let v = 0; v < 256; v++) this.lift[v] = v === 0 ? 0 : 255 * Math.pow(v / 255, Math.max(0.1, k))
    }
    return this.lift
  }

  /** Coloured fish: a coarser grid of BIG letters (tintFont), each letter readable on
   *  its own and drawn in the flat colour of its part (dark edges / orange body / white
   *  stripes). The letter comes from the part's letter set: thin where the part is dim
   *  or only partly covered, solid where it is bright and full. White letters glow,
   *  twinkle and start sparkles (when the shine look is on for this fish). */
  private drawBig(data: Uint8ClampedArray, c0: number, r0: number, bw: number, bh: number, sx: number, sy: number,
    time: number, dt: number, nFish: number, shine: boolean) {
    const S = FISH2
    const { ctx, cellW, lineH } = this
    ctx.font = `${S.tintFont}px ${this.font}`
    const key = `${S.tintFont}|${S.lineHeight}|${this.font}`
    if (key !== this.bigKey) {
      this.bigKey = key
      this.bigW = ctx.measureText('M').width || S.tintFont * 0.6
      this.bigH = Math.max(2, Math.round(S.tintFont * S.lineHeight))
    }
    const BW = this.bigW, BH = this.bigH
    const x0 = c0 * cellW, y0 = r0 * lineH
    const dw = bw * sx, dh = bh * sy
    const kx = sx / cellW, ky = sy / lineH // data px per canvas px
    const C0 = Math.floor(x0 / BW), C1 = Math.ceil((x0 + bw * cellW) / BW)
    const R0 = Math.floor(y0 / BH), R1 = Math.ceil((y0 + bh * lineH) / BH)
    const [a, b] = S.tintSplit
    const sets = [S.edgeLetters, S.bodyLetters, S.whiteLetters]
    const bounds: P2[] = [[0, a], [a, b], [b, 1]]
    const parts: { x: number; y: number; ch: string }[][] = [[], [], []]
    for (let R = R0; R < R1; R++) {
      const iy0 = Math.max(0, Math.floor((R * BH - y0) * ky)), iy1 = Math.min(dh, Math.ceil(((R + 1) * BH - y0) * ky))
      if (iy1 <= iy0) continue
      for (let C = C0; C < C1; C++) {
        const ix0 = Math.max(0, Math.floor((C * BW - x0) * kx)), ix1 = Math.min(dw, Math.ceil(((C + 1) * BW - x0) * kx))
        if (ix1 <= ix0) continue
        let sum = 0, n = 0, cnt = 0
        for (let iy = iy0; iy < iy1; iy++) {
          let o = (iy * dw + ix0) * 4
          for (let ix = ix0; ix < ix1; ix++, o += 4) {
            n++
            const v = data[o]
            if (v > 8) {
              sum += v
              cnt++
            }
          }
        }
        const cover = cnt / Math.max(1, n)
        if (cover < S.tintCover) continue
        const v = sum / cnt / 255 // mean of the fish part only
        const q = v < a ? 0 : v < b ? 1 : 2
        const set = sets[q]
        if (!set) continue
        const [lo, hi] = bounds[q]
        const f = Math.min(0.999, Math.max(0, 0.5 * ((v - lo) / Math.max(0.01, hi - lo)) + 0.5 * cover))
        const ch = set[Math.floor(f * set.length)]
        if (ch && ch !== ' ') parts[q].push({ x: C * BW, y: R * BH, ch })
      }
    }
    ctx.save()
    ctx.globalAlpha = 1
    ctx.fillStyle = S.tintDark
    for (const l of parts[0]) ctx.fillText(l.ch, l.x, l.y)
    ctx.fillStyle = S.tintMid
    for (const l of parts[1]) ctx.fillText(l.ch, l.x, l.y)
    ctx.fillStyle = S.tintLight
    if (shine) {
      ctx.shadowColor = S.shineColor
      ctx.shadowBlur = S.glow * BW
    }
    for (const l of parts[2]) {
      ctx.globalAlpha = shine ? 1 - S.shimmer * (0.5 + 0.5 * Math.sin(time * 5 + l.x * 0.13 + l.y * 0.29)) * 0.6 : 1
      ctx.fillText(l.ch, l.x, l.y)
    }
    ctx.restore()
    ctx.font = `${S.fontSize}px ${this.font}`
    ctx.fillStyle = S.color
    // sparkles next to the white letters
    if (!shine || !parts[2].length) return
    let want = S.sparks * dt * nFish
    while (want >= 1 || Math.random() < want) {
      want -= 1
      const l = parts[2][Math.floor(Math.random() * parts[2].length)]
      this.sparks.push({ x: l.x + rand(-2, 2) * BW, y: l.y + rand(-1.5, 1.5) * BH, age: 0, life: rand(0.5, 1.1) })
    }
  }

  /** Shine look: letters brighter than shineFrom are drawn again in white with a glow,
   *  twinkling a little; new sparkles start next to them. */
  private drawShine(data: Uint8ClampedArray, lines: string[], c0: number, r0: number, bw: number, bh: number,
    sx: number, sy: number, time: number, dt: number, nFish: number) {
    const S = FISH2
    const { ctx, cellW, lineH } = this
    const rowW = bw * sx
    const from = S.shineFrom * 255
    // 3 brightness steps, one text line per row and step
    const steps: string[][] = [[], [], []]
    const bright: [number, number][] = []
    for (let y = 0; y < bh; y++) {
      const line = lines[y] ?? ''
      const row: string[][] = [[], [], []]
      for (let x = 0; x < bw; x++) {
        const ch = line[x] ?? ' '
        let v = 0
        if (ch !== ' ') {
          let sum = 0
          for (let j = 0; j < sy; j++) {
            const o = ((y * sy + j) * rowW + x * sx) * 4
            for (let i = 0; i < sx; i++) sum += data[o + i * 4]
          }
          const avg = sum / (sx * sy)
          if (avg >= from) {
            const k = (avg - from) / Math.max(1, 255 - from) // 0..1 above the line
            const tw = 1 - S.shimmer * (0.5 + 0.5 * Math.sin(time * 5 + (c0 + x) * 0.9 + (r0 + y) * 1.7))
            v = Math.min(2, Math.floor((0.35 + 0.65 * k) * tw * 3))
            bright.push([c0 + x, r0 + y])
          } else v = -1
        } else v = -1
        for (let q = 0; q < 3; q++) row[q].push(q === v ? ch : ' ')
      }
      for (let q = 0; q < 3; q++) steps[q].push(row[q].join(''))
    }
    ctx.save()
    ctx.fillStyle = S.shineColor
    ctx.shadowColor = S.shineColor
    ctx.shadowBlur = S.glow * cellW
    const alpha = [0.55, 0.8, 1]
    for (let q = 0; q < 3; q++) {
      ctx.globalAlpha = alpha[q]
      steps[q].forEach((line, y) => {
        if (line.trim()) ctx.fillText(line, c0 * cellW, (r0 + y) * lineH)
      })
    }
    ctx.restore()
    // new sparkles next to bright letters
    let want = S.sparks * dt * nFish
    while (bright.length && (want >= 1 || Math.random() < want)) {
      want -= 1
      const [c, r] = bright[Math.floor(Math.random() * bright.length)]
      this.sparks.push({
        x: (c + rand(-3, 3)) * cellW,
        y: (r + rand(-2, 2)) * lineH,
        age: 0,
        life: rand(0.5, 1.1),
      })
    }
  }

  /** sparkles: . + * + . over their short life, white with a glow */
  private drawSparks(dt: number) {
    const S = FISH2
    const { ctx, cellW } = this
    if (!this.sparks.length) return
    const seq = '.+*+.'
    ctx.save()
    ctx.fillStyle = S.shineColor
    ctx.shadowColor = S.shineColor
    ctx.shadowBlur = S.glow * cellW * 1.5
    ctx.font = `${Math.round(S.fontSize * 1.6)}px ${this.font}`
    for (const sp of this.sparks) {
      sp.age += dt
      const f = sp.age / sp.life
      if (f >= 1) continue
      ctx.globalAlpha = Math.sin(Math.PI * f)
      ctx.fillText(seq[Math.min(seq.length - 1, Math.floor(f * seq.length))], sp.x, sp.y)
    }
    ctx.restore()
    this.sparks = this.sparks.filter((sp) => sp.age < sp.life)
  }

  hitTest(x: number, y: number): Fish2 | null {
    return this.fish.find((f) => Math.hypot(x - f.x, y - f.y) <= FISH2.hitRadius * FISH2.size * this.H * f.scale()) ?? null
  }

  update(dt: number) {
    for (const f of this.fish) {
      f.surfaceAt = this.surfaceAt
      f.update(dt, this.W, this.H)
    }
  }

  draw() {
    const S = FISH2
    const { ctx, hctx, cellW, lineH, cols, rows } = this
    if (this.key !== this.settingsKey()) this.resize()
    const m = this.matcher!
    m.setContrast(S.edge)
    ctx.clearRect(0, 0, this.W, this.H)
    const nowMs = performance.now()
    const dt = Math.min(0.1, (nowMs - this.lastDraw) / 1000)
    this.lastDraw = nowMs
    const time = nowMs / 1000
    ctx.fillStyle = S.color
    ctx.font = `${S.fontSize}px ${this.font}`
    const sx = m.sx, sy = m.sy
    // fish whose boxes overlap are drawn together (far ones first, near ones cover them),
    // so their letters do not get mixed up
    const groups: { b: { x0: number; y0: number; x1: number; y1: number }; fish: Fish2[] }[] =
      this.fish.map((f) => ({ b: f.box(this.H), fish: [f] }))
    for (let merged = true; merged; ) {
      merged = false
      for (let i = 0; i < groups.length && !merged; i++)
        for (let j = i + 1; j < groups.length && !merged; j++) {
          const a = groups[i].b, o = groups[j].b
          if (a.x0 < o.x1 && o.x0 < a.x1 && a.y0 < o.y1 && o.y0 < a.y1) {
            groups[i] = {
              b: { x0: Math.min(a.x0, o.x0), y0: Math.min(a.y0, o.y0), x1: Math.max(a.x1, o.x1), y1: Math.max(a.y1, o.y1) },
              fish: [...groups[i].fish, ...groups[j].fish],
            }
            groups.splice(j, 1)
            merged = true
          }
        }
    }
    for (const g of groups) {
      const b = g.b
      const c0 = Math.max(0, Math.floor(b.x0 / cellW)), c1 = Math.min(cols, Math.ceil(b.x1 / cellW))
      const r0 = Math.max(0, Math.floor(b.y0 / lineH)), r1 = Math.min(rows, Math.ceil(b.y1 / lineH))
      const bw = c1 - c0, bh = r1 - r0
      if (bw > 0 && bh > 0) {
        hctx.setTransform(1, 0, 0, 1, 0, 0)
        hctx.globalCompositeOperation = 'source-over'
        hctx.globalAlpha = 1
        hctx.fillStyle = '#000'
        hctx.fillRect(c0 * sx, r0 * sy, bw * sx, bh * sy)
        hctx.setTransform(sx / cellW, 0, 0, sy / lineH, 0, 0)
        const order = [...g.fish].sort((p, q) => q.zPos - p.zPos)
        order.forEach((f, i) => f.draw(hctx, this.H, i > 0))
        const data = hctx.getImageData(c0 * sx, r0 * sy, bw * sx, bh * sy).data
        const shine = g.fish.some((f) => shines(f.k))
        const lut = this.toneTable(shine)
        const tint = g.fish.some((f) => tinted(f.k))
        const lift = tint ? this.liftTable() : null
        for (let p = 0; p < data.length; p += 4) {
          const v = lift ? lift[lut[data[p]]] : lut[data[p]]
          data[p] = data[p + 1] = data[p + 2] = v
        }
        const write = (lines: string[]) =>
          lines.forEach((line, y) => {
            if (line.trim()) ctx.fillText(line, c0 * cellW, (r0 + y) * lineH)
          })
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
        if (tint) this.drawBig(data, c0, r0, bw, bh, sx, sy, time, dt, g.fish.length, shine)
        else {
          const lines = m.convert(data, bw, bh)
          write(lines)
          if (shine) this.drawShine(data, lines, c0, r0, bw, bh, sx, sy, time, dt, g.fish.length)
        }
        if (S.blocks && S.blockMix > 0) {
          ctx.globalCompositeOperation = 'screen'
          ctx.globalAlpha = Math.min(1, S.blockMix)
          write(cellLetters(data, bw, bh, sx, sy, BLOCKS, S.blockFrom))
          ctx.globalCompositeOperation = 'source-over'
          ctx.globalAlpha = 1
        }
      }
    }
    this.drawSparks(dt)
    ctx.fillStyle = S.color
    ctx.font = `${S.fontSize}px ${this.font}`
    for (const f of this.fish) {
      for (const bb of f.bubbles) {
        if (bb.age < 0) continue
        const ch = bb.age < 1.2 ? '.' : bb.r < 0.5 ? 'o' : 'O'
        const c = Math.round(bb.x / cellW), r = Math.round(bb.y / lineH)
        if (c >= 0 && c < cols && r >= 0 && r < rows) ctx.fillText(ch, c * cellW, r * lineH)
      }
    }
    // extra letters (food pellets, the pointer pellet)
    for (const mk of this.marks) {
      const c = Math.round(mk.x / cellW), r = Math.round(mk.y / lineH)
      if (c >= 0 && c < cols && r >= 0 && r < rows) ctx.fillText(mk.ch, c * cellW, r * lineH)
    }
  }
}

// ============================ studio runner ==============================

export function startFish2(canvas: HTMLCanvasElement) {
  const layer = new Fish2Layer(canvas)
  if (import.meta.env.DEV) (window as unknown as { __studioFish2: Fish2Layer }).__studioFish2 = layer
  let raf = 0, last = performance.now(), wait = 0.3
  const spawn = () => {
    layer.fish = [new Fish2(layer.W, layer.H)]
  }
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (!layer.fish.length && (wait -= dt) <= 0) {
      spawn()
      wait = 1.2
    }
    feedStep(dt)
    layer.update(dt)
    layer.draw()
  }
  // click on the fish = catch it; click on an empty spot = food there ('o'): the fish
  // swims to it (try diagonal paths up / down), the food is gone when the mouth reaches it
  let food: { x: number; y: number; t: number } | null = null
  const onDown = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    const k = r.width / (layer.W || 1) || 1
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k
    const f = layer.hitTest(x, y)
    if (f) layer.fish = layer.fish.filter((o) => o !== f)
    else food = { x, y, t: 0 }
  }
  const feedStep = (dt: number) => {
    const f = layer.fish[0]
    if (!food || !f) {
      if (f) f.goal = null
      layer.marks = []
      return
    }
    food.t += dt
    f.goal = { x: food.x, y: food.y }
    f.boost = 1.8
    layer.marks = [{ x: food.x, y: food.y, ch: 'o' }]
    const mo = f.mouth(layer.H)
    if (Math.hypot(mo.x - food.x, mo.y - food.y) < FISH2.size * layer.H * 0.15 || food.t > 12) {
      if (food.t <= 12) f.puff(layer.H)
      food = null
      f.goal = null
      layer.marks = []
    }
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
    layer,
    turnNow: () => layer.fish[0]?.turnAround(layer.W, layer.H),
  }
}
