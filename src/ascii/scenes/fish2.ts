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

import type { TankGeo } from './tankview'
import { clearBehind, type DepthMap } from './depthmap'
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
import clownPartsUrl from '../fish/clown3dp.webp'
import clownPartsMeta from '../fish/clown3dp.json'
import clownParts2Url from '../fish/clown3dq.webp'
import clownParts2Meta from '../fish/clown3dq.json'
import angelPartsUrl from '../fish/angel3dp.webp'
import angelPartsMeta from '../fish/angel3dp.json'
import angelParts2Url from '../fish/angel3dq.webp'
import angelParts2Meta from '../fish/angel3dq.json'
import rainbowPartsUrl from '../fish/rainbow3dp.webp'
import rainbowPartsMeta from '../fish/rainbow3dp.json'
import rainbowParts2Url from '../fish/rainbow3dq.webp'
import rainbowParts2Meta from '../fish/rainbow3dq.json'
import clownUvUrl from '../fish/clown3du.webp'
import clownUvMeta from '../fish/clown3du.json'
import angelUvUrl from '../fish/angel3du.webp'
import angelUvMeta from '../fish/angel3du.json'
import rainbowUvUrl from '../fish/rainbow3du.webp'
import rainbowUvMeta from '../fish/rainbow3du.json'
import tangVideoUrl from '../fish/tang3dv.webp'
import tangVideoMeta from '../fish/tang3dv.json'
import tangPartsUrl from '../fish/tang3dp.webp'
import tangPartsMeta from '../fish/tang3dp.json'
import tangParts2Url from '../fish/tang3dq.webp'
import tangParts2Meta from '../fish/tang3dq.json'
import tangUvUrl from '../fish/tang3du.webp'
import tangUvMeta from '../fish/tang3du.json'
import { FinCloth, type ClothSettings } from './finCloth'
import { SheetPixels } from './fishPixels'
import bettaVideoUrl from '../fish/betta3dv.webp'
import bettaVideoMeta from '../fish/betta3dv.json'
import bettaPartsUrl from '../fish/betta3dp.webp'
import bettaPartsMeta from '../fish/betta3dp.json'
import bettaParts2Url from '../fish/betta3dq.webp'
import bettaParts2Meta from '../fish/betta3dq.json'
import bettaUvUrl from '../fish/betta3du.webp'
import bettaUvMeta from '../fish/betta3du.json'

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
  // fish v3 only: the same clownfish, but R = white amount, G = dark amount, B = light (lossless)
  'clown-parts': { url: clownPartsUrl, meta: clownPartsMeta },
  // fish v3 only: R = side fin, G = eye ring, B = pupil (lossless)
  'clown-parts2': { url: clownParts2Url, meta: clownParts2Meta },
  // fish v3 angelfish: same two parts sheets
  'angel-parts': { url: angelPartsUrl, meta: angelPartsMeta },
  'angel-parts2': { url: angelParts2Url, meta: angelParts2Meta },
  'rainbow-parts': { url: rainbowPartsUrl, meta: rainbowPartsMeta },
  'rainbow-parts2': { url: rainbowParts2Url, meta: rainbowParts2Meta },
  // fish v3 body maps (tools/fish3d.py --uv): R = along the body, G = height, B = side / fin
  // -> every fish gets its own pattern from a seed (fish3.ts, fishPattern.ts)
  'clown-uv': { url: clownUvUrl, meta: clownUvMeta },
  'angel-uv': { url: angelUvUrl, meta: angelUvMeta },
  'rainbow-uv': { url: rainbowUvUrl, meta: rainbowUvMeta },
  // blue tang ("Dory", Pexels 11403624, 2.5-7.5 s), cut out by colour (--color blue, --rotate -6),
  // video skin, --fins core --thick 0.35 --veil 0.9, drawn side fin, vacuum mouth, painted eye
  'tang-video': { url: tangVideoUrl, meta: tangVideoMeta },
  'tang-parts': { url: tangPartsUrl, meta: tangPartsMeta },
  'tang-parts2': { url: tangParts2Url, meta: tangParts2Meta },
  'tang-uv': { url: tangUvUrl, meta: tangUvMeta },
  // betta (Pexels 37685390, 19-26.8 s), cut out by colour + "different from the water" (--color red);
  // body outline drawn by hand (--body), all the big fins are waving veils (--fin-wave)
  'betta-video': { url: bettaVideoUrl, meta: bettaVideoMeta },
  'betta-parts': { url: bettaPartsUrl, meta: bettaPartsMeta },
  'betta-parts2': { url: bettaParts2Url, meta: bettaParts2Meta },
  'betta-uv': { url: bettaUvUrl, meta: bettaUvMeta },
}

export const BLOCKS = ' ░▒▓█'

/** where the tail root is in each kind's pictures (part of the picture width from the left,
 *  side view, head right), measured from the outline: the narrow point before the tail fin */
const TAIL_ROOT: Record<string, number> = { clown: 0.25, rainbow: 0.23, angel: 0.29, tang: 0.24, betta: 0.39 }

/** base size of a kind, under its own size setting. betta: 15 % smaller (user, 2026-12-23) */
const KIND_SIZE: Record<string, number> = { betta: 0.85 }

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

const pixels = new Map<string, SheetPixels>()
/** a sheet as plain numbers (fish v3); null = still loading */
export function sheetPixels(kind: string): SheetPixels | null {
  const c = sheet(kind)
  if (!c.ready) return null
  let p = pixels.get(kind)
  if (!p) pixels.set(kind, (p = new SheetPixels(c.img, c.meta)))
  return p
}

/** z = depth when it was let out (0 front .. 1 back), for the water surface height */
/** does this fish get the shine look? */
const shines = (kind: string) => FISH2.shineOn === 'all' || FISH2.shineOn === kind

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
  /** how fast it swims now (1 = the normal speed) */
  get pace() {
    return this.speedNow / Math.max(1, FISH2.speed * this.Hlast)
  }
  /** cloth fins (betta): set by the fish v3 layer; null = the plain sheet picture */
  clothS: ClothSettings | null = null
  private cloth: FinCloth | null = null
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
  /** the tank box at a depth 0..1 (set by the tank): the fish stays inside it, so deep fish
   *  stay higher on the screen (3D: it never swims over the front floor while far back) */
  boxAt: ((z: number) => { top: number; floor: number; left: number; right: number }) | null = null
  /** the tank's 3D shape (set by the tank): hard objects to swim around */
  geo: TankGeo | null = null
  /** 1 = normal; lower = slower (hungry fish). The studio never changes it. */
  speedMul = 1
  /** 1 = adult; smaller = baby. The studio never changes it. */
  sizeMul = 1
  /** pattern seed (fish v3): same seed = same marks. The aquarium sets it from the fish id,
   *  so every friend sees the same pattern on the same fish */
  seed = Math.floor(Math.random() * 2 ** 31)
  /** own body size (fish v3 pattern: a few % bigger / smaller per fish) */
  ownSize = 1
  /** own tail length (1 = as drawn; only the tail part of the picture is stretched) */
  tailMul = 1
  /** sad fish stay low in the tank and look dim */
  sad = false
  /** which fish (KINDS key); null = the studio setting FISH2.kind */
  kind: string | null
  /** a point to swim to (food or the pointer), in canvas px; null = swim around freely */
  goal: { x: number; y: number } | null = null
  /** speed factor while it has a goal */
  boost = 1
  /** fleeing from a wave: where to, how long still, how long in all, extra speed */
  private flee = { x: 0, y: 0, left: 0, total: 1, extra: 0 }

  // --- shared swimming (aquarium): one screen leads, the others copy its fish ---
  /** seconds left in which this fish copies the leader's screen (it makes no own choices) */
  private followLeft = 0
  /** got the leader's state at least once (the first one is taken at once) */
  private synced = false
  /** what is still left to move towards the leader's fish (eased in over a few frames) */
  private corr = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }

  /** this fish's swimming for the other screens, in units that do not depend on the screen size */
  syncOut(W: number, H: number): number[] {
    const D = Math.max(1, FISH2.tankDepth * H)
    const r = (v: number) => Math.round(v * 1000) / 1000
    return [r(this.x / W), r(this.y / H), r(this.zPos / D), r(this.yaw), r(this.pitch), r(this.tx / W), r(this.ty / H), r(this.tz / D), r(this.restLeft), r(this.speedNow / H)]
  }

  /** the leader's state for this fish (from syncOut): same target; the position is eased in */
  syncIn(a: number[], W: number, H: number) {
    const D = Math.max(1, FISH2.tankDepth * H)
    const [x, y, z, yaw, pitch, tx, ty, tz, rest, sp] = a
    this.tx = tx * W
    this.ty = ty * H
    this.tz = tz * D
    this.restLeft = rest
    const ex = x * W - this.x, ey = y * H - this.y, ez = z * D - this.zPos
    if (!this.synced || Math.hypot(ex, ey) > FISH2.size * H * 1.5) {
      // far off (first time, or after a long gap): jump there
      this.x = x * W
      this.y = y * H
      this.zPos = z * D
      this.yaw = yaw
      this.pitch = pitch
      this.yawRate = 0
      this.pitchRate = 0
      this.speedNow = sp * H
      this.corr = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }
    } else {
      this.corr = { x: ex, y: ey, z: ez, yaw: wrapAngle(yaw - this.yaw), pitch: pitch - this.pitch }
      this.speedNow += (sp * H - this.speedNow) * 0.5
    }
    this.synced = true
    this.followLeft = 1.5
  }

  /** A wave hit this fish: dart away from (x, y) to the other side of the tank.
   *  `extra` = extra speed at the start (x normal), `time` = seconds; both fade out. */
  scare(x: number, y: number, extra: number, time: number, W: number) {
    const dx = this.x - x
    const away = Math.abs(dx) < 2 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(dx)
    const box = this.boxAt?.(this.zn)
    const f = this.flee
    f.x = away > 0 ? (box ? box.right : W) : box ? box.left : 0
    f.y = this.y + (this.y - y) * 0.4 // a bit up / down too, away from the spot
    // a new, stronger scare wins; a weaker one does not slow a fleeing fish down
    const k = f.left > 0 ? f.left / f.total : 0
    if (extra < f.extra * k) return
    f.extra = extra
    f.left = f.total = Math.max(0.2, time)
    this.restLeft = 0
  }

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
    return (1 - FISH2.depth * this.zn) * this.sizeMul * this.ownSize * (KIND_SIZE[this.k.split('-')[0]] ?? 1)
  }

  private wasChasing = false

  /** the mouth, in canvas px — where it is IN THE PICTURE (see draw): seen from the side
   *  the nose is half a fish ahead, tilted by the pitch; when the fish faces us / swims away
   *  the body is short on screen and the picture is not tilted, so the mouth is near the middle */
  mouth(H: number) {
    const f = this.face
    const af = Math.abs(f)
    const nose = FISH2.size * H * 0.5 * this.scale() * af
    const tilt = this.pitch * af
    return { x: this.x + Math.sign(f) * Math.cos(tilt) * nose, y: this.y - Math.sin(tilt) * nose }
  }

  /** a little puff of bubbles at the mouth (after eating) */
  puff(H: number) {
    const m = this.mouth(H)
    for (let i = 0; i < 3; i++) this.bubbles.push({ x: m.x, y: m.y - FISH2.size * H * 0.05, r: rand(0, 1), age: -i * 0.15, wob: rand(0, 6), z: this.zn })
  }

  private pickTarget(W: number, H: number) {
    // copying the leader's screen: the leader picks the next point
    if (this.followLeft > 0) return
    const S = FISH2
    const m = S.size * H * 0.75
    // a few tries: the target must not be inside a stone / the wood
    for (let tries = 0; tries < 8; tries++) {
      this.tz = rand(0, 1) * S.tankDepth * H
      // the target lies inside the tank box at the target depth
      const bx = this.boxAt?.(this.tz / Math.max(1, S.tankDepth * H))
      const x0 = bx ? bx.left + m : m, x1 = bx ? bx.right - m : W - m
      const y0 = bx ? bx.top + m * 0.7 : m * 0.7, y1 = bx ? bx.floor - m * 0.35 : H - m * 0.7
      this.tx = rand(x0, Math.max(x0, x1))
      const wantY = this.sad ? y0 + rand(0.65, 0.85) * (y1 - y0) : this.y + rand(-1, 1) * S.wander * H
      this.ty = Math.max(y0, Math.min(Math.max(y0, y1), wantY))
      if (!this.insideHard(this.tx, this.ty, this.tz, H, 1.2)) break
    }
  }

  /** world radius of this fish (front-glass px) */
  private radius(H: number) {
    return FISH2.size * H * 0.25 * this.sizeMul
  }

  /** is a point (screen x, y at depth px z) inside a hard object (grown by the fish size * grow)? */
  private insideHard(x: number, y: number, z: number, H: number, grow = 1) {
    const geo = this.geo
    if (!geo) return false
    const zn = z / Math.max(1, geo.depthPx)
    const P = geo.toWorld(x, y, zn)
    const rf = this.radius(H) * grow
    return geo.obstacles.some((o) => Math.hypot((P.X - o.X) / (o.rx + rf), (P.Y - o.Y) / (o.ry + rf), (z - o.Z) / (o.rz + rf)) < 1)
  }

  /** Look ahead along the heading: a hard object in the way -> how much to turn (radians,
   *  away from the object's middle) and whether to go over it. */
  private avoidance(H: number, len: number) {
    const geo = this.geo
    if (!geo || !geo.obstacles.length) return { turn: 0, over: false }
    const P = geo.toWorld(this.x, this.y, this.zn)
    const Z = this.zPos
    const hx = Math.cos(this.yaw), hz = -Math.sin(this.yaw) // heading in (x, depth)
    const rf = this.radius(H)
    let turn = 0, over = false
    for (const look of [0.6, 1.2, 1.9]) {
      const ax = P.X + hx * len * look, az = Z + hz * len * look
      for (const o of geo.obstacles) {
        const d = Math.hypot((ax - o.X) / (o.rx + rf), (P.Y - o.Y) / (o.ry + rf), (az - o.Z) / (o.rz + rf))
        if (d >= 1.1) continue
        // the object's middle is on which side of my heading? turn to the other side
        const cx = o.X - P.X, cz = o.Z - Z
        const side = hx * cz - hz * cx > 0 ? 1 : -1
        const w = ((1.1 - d) / 1.1) * (2.2 - look) // nearer = stronger
        turn += side * w
        if (P.Y < o.Y - o.ry * 0.35) over = true // already high: go over the top
      }
    }
    return { turn: Math.max(-1.4, Math.min(1.4, turn)), over }
  }

  /** inside a hard object (after moving): push the fish out to its surface */
  private collide(H: number) {
    const geo = this.geo
    if (!geo) return
    const rf = this.radius(H)
    for (let pass = 0; pass < 2; pass++)
      for (const o of geo.obstacles) {
        const P = geo.toWorld(this.x, this.y, this.zn)
        const ex = (P.X - o.X) / (o.rx + rf), ey = (P.Y - o.Y) / (o.ry + rf), ez = (this.zPos - o.Z) / (o.rz + rf)
        const d = Math.hypot(ex, ey, ez)
        if (d >= 1) continue
        let X = P.X, Y = P.Y, Z = this.zPos
        if (d < 1e-3) Y = o.Y - (o.ry + rf) // right in the middle: up and out
        else {
          X = o.X + (P.X - o.X) / d
          Y = o.Y + (P.Y - o.Y) / d
          Z = o.Z + (this.zPos - o.Z) / d
        }
        this.zPos = Math.max(0, Math.min(geo.depthPx, Z))
        const q = geo.toScreen(X, Y, this.zn)
        this.x = q.x
        this.y = q.y
      }
  }

  update(dt: number, W: number, H: number) {
    const S = FISH2
    this.Hlast = H
    const len = S.size * H
    if (this.followLeft > 0) {
      // ease towards the leader's fish (no jumps)
      this.followLeft -= dt
      const k = Math.min(1, dt * 4)
      const c = this.corr
      this.x += c.x * k
      this.y += c.y * k
      this.zPos += c.z * k
      this.yaw = wrapAngle(this.yaw + c.yaw * k)
      this.pitch += c.pitch * k
      c.x -= c.x * k
      c.y -= c.y * k
      c.z -= c.z * k
      c.yaw -= c.yaw * k
      c.pitch -= c.pitch * k
    }
    const fl = this.flee
    const fleeing = fl.left > 0
    // 1 at the start of a scare -> 0 at its end (the fright fades)
    const fright = fleeing ? fl.left / fl.total : 0
    const chasing = this.goal !== null && !fleeing
    if (fleeing) {
      // a wave scared it: dart to the other side (food / pointer wait)
      fl.left -= dt
      this.tx = fl.x
      this.ty = fl.y
      this.tz = this.zPos // straight sideways, same depth
      this.restLeft = 0
      if (fl.left <= 0) this.pickTarget(W, H)
    } else if (this.goal) {
      // chase the goal: no resting, swim to the front of the tank
      // steer the MOUTH (not the middle of the body) onto the goal: the body's middle aims
      // at the goal minus the mouth's offset, so the nose is not held above / below the food
      const m = this.mouth(H)
      this.tx = this.goal.x - (m.x - this.x)
      this.ty = this.goal.y - (m.y - this.y)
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
    if (fleeing) {
      // even a hungry, slow fish darts; the extra speed fades with the fright
      want = S.speed * H * Math.max(0.7, this.speedMul) * (0.6 + 0.4 * this.sizeMul) * (1 + fl.extra * fright)
    } else if (chasing) {
      want *= this.boost
      // close to the point: slow down (no jitter)
      const near = Math.hypot(dx, dy)
      if (near < len * 0.3) want *= Math.max(0.15, near / (len * 0.3))
    } else if (this.restLeft > 0) {
      this.restLeft -= dt
      want *= 0.15
      if (this.restLeft <= 0) this.pickTarget(W, H)
    } else if (dist < len * 0.6 && this.followLeft <= 0) {
      if (Math.random() < S.restChance) this.restLeft = randIn(S.rest)
      else this.pickTarget(W, H)
    }
    // a scared fish speeds up at once (a startle), then calms down slowly
    this.speedNow += (want - this.speedNow) * Math.min(1, dt * (fleeing ? 1 + 5 * fright : 0.8))

    // steer slowly towards the point (also in depth); towards us = +π/2
    // hard objects in the way: turn aside (around it) or go over it
    const av = this.avoidance(H, len)
    const goal = Math.atan2(-dz, dx) + av.turn
    const diff = wrapAngle(goal - this.yaw)
    const max = S.turnRate * DEG * (chasing ? 2 : 1) * (fleeing ? 1 + 10 * fright : 1) * (1 + Math.abs(av.turn) * 1.5)
    const rateWant = Math.max(-max, Math.min(max, diff * (fleeing ? 3 : 1.2)))
    this.yawRate += (rateWant - this.yawRate) * Math.min(1, dt * (fleeing ? 12 : 1.5))
    this.yaw = wrapAngle(this.yaw + this.yawRate * dt)

    // nose up / down towards the point: the steeper the point, the steeper the path
    // (up to `climb`, or `climbChase` while chasing); it turns smoothly like the heading
    // the tank box at this depth (deep = smaller box, higher floor line)
    const box = this.boxAt?.(this.zn)
    const sc = this.scale()
    const yTop = box ? box.top + len * 0.3 * sc : len * 0.3, yBot = box ? Math.max(yTop, box.floor - len * 0.2 * sc) : H - len * 0.3
    const maxPitch = (chasing || fleeing ? S.climbChase : S.climb) * DEG
    let pitchGoal = Math.atan2(-dy, Math.max(Math.hypot(dx, dz), len * 0.4))
    if (av.over) pitchGoal = Math.max(pitchGoal, maxPitch * 0.8) // over the top of it
    pitchGoal = Math.max(-maxPitch, Math.min(maxPitch, pitchGoal))
    if ((this.y <= yTop + 1 && pitchGoal > 0) || (this.y >= yBot - 1 && pitchGoal < 0)) pitchGoal = 0
    const pMax = S.pitchRate * DEG * (chasing || fleeing ? 1.5 : 1)
    const pWant = Math.max(-pMax, Math.min(pMax, (pitchGoal - this.pitch) * 2))
    this.pitchRate += (pWant - this.pitchRate) * Math.min(1, dt * 3)
    this.pitch += this.pitchRate * dt

    // swim along the nose: part of the speed goes up / down
    const flat = Math.cos(this.pitch) * this.speedNow
    if (this.clothS && this.clothS.cloth > 0) {
      this.cloth ??= new FinCloth(Math.floor(this.seed) || 1)
      const len = S.size * H * this.scale() // one fish length in px
      // how fast it swims towards its nose, and how fast that nose climbs
      this.cloth.step(dt, this.speedNow / len, (Math.sin(this.pitch) * this.speedNow) / len, this.yawRate, this.clothS)
    }
    this.x += Math.cos(this.yaw) * flat * dt
    this.zPos -= Math.sin(this.yaw) * flat * dt
    this.vy = -Math.sin(this.pitch) * this.speedNow
    this.y += this.vy * dt
    this.zPos = Math.max(0, Math.min(S.tankDepth * H, this.zPos))
    const m = len * 0.5 * (box ? sc : 1)
    const xL = box ? box.left + m : m, xR = box ? Math.max(xL, box.right - m) : W - m
    this.x = Math.max(xL, Math.min(xR, this.x))
    this.y = Math.max(yTop, Math.min(yBot, this.y))
    // never inside a stone / the wood
    this.collide(H)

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

  /** Where the picture is and which one (for fish v3, which looks the sheets up directly):
   *  the same numbers as in draw() below. */
  pose(H: number) {
    const S = FISH2
    const meta = this.meta
    let view = this.yaw
    let mirror = false
    if (Math.abs(view) > Math.PI / 2) {
      view = wrapAngle(Math.PI - view)
      mirror = true
    }
    const deg = Math.max(meta.from, Math.min(meta.to, view / DEG))
    const pos = ((deg - meta.from) / (meta.to - meta.from)) * (meta.angles - 1)
    const r0 = Math.floor(pos)
    const boxW = (S.size * H * this.scale()) / meta.fishWidth
    const root = TAIL_ROOT[this.k.split('-')[0]] ?? 0
    return {
      r0, r1: Math.min(meta.angles - 1, r0 + 1), wB: S.blend ? pos - r0 : Math.round(pos - r0),
      col: Math.floor(((this.phase + (mirror ? 0.5 : 0)) % 1) * meta.frames) % meta.frames,
      boxW, mirror, turn: -this.pitch * this.face,
      root, stretch: root ? 1 + (this.tailMul - 1) * Math.cos(view) : 1,
      bend: this.clothS && this.clothS.cloth > 0 && this.cloth ? this.cloth.bend(Math.cos(view), meta, this.clothS) : null,
    }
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
    // own tail length: the part behind the tail root is stretched sideways (full from the
    // side, none when the fish faces us / swims away: then the tail is not to the side)
    const root = TAIL_ROOT[this.k.split('-')[0]] ?? 0
    const k = 1 + (this.tailMul - 1) * Math.cos(view)
    const tx = Math.round(root * meta.w) // tail root in sheet px
    const s = boxW / meta.w
    const img = (row: number) => {
      if (!root || Math.abs(k - 1) < 0.005) {
        h.drawImage(c.img, col * meta.w, row * meta.h, meta.w, meta.h, -boxW / 2, -boxH / 2, boxW, boxH)
        return
      }
      const seam = -boxW / 2 + tx * s
      h.drawImage(c.img, col * meta.w, row * meta.h, tx, meta.h, seam - tx * s * k, -boxH / 2, tx * s * k, boxH)
      h.drawImage(c.img, col * meta.w + tx, row * meta.h, meta.w - tx, meta.h, seam, -boxH / 2, (meta.w - tx) * s, boxH)
    }
    const put = (row: number, a: number) => {
      if (a <= 0.002) return
      h.globalAlpha = a * fog
      img(row)
    }
    if (cover) {
      // cut this fish's shape out of what is already there (fish behind it)
      h.globalCompositeOperation = 'destination-out'
      const put1 = (row: number, a: number) => {
        if (a <= 0.002) return
        h.globalAlpha = a
        img(row)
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
    const pw = ((FISH2.size * H * this.scale()) / meta.fishWidth / 2) * (1 + Math.max(0, this.tailMul - 1) * 0.3) + 2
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
  /** drawn on top after everything (e.g. the wave rings); canvas px, the ctx is restored after */
  overlay: ((ctx: CanvasRenderingContext2D, W: number, H: number, font: string) => void) | null = null
  /** water surface height (px) at a depth 0..1 (set by the tank); bubbles pop there */
  surfaceAt: ((z: number) => number) | null = null
  /** the tank box at a depth 0..1 (set by the tank) */
  boxAt: ((z: number) => { top: number; floor: number; left: number; right: number }) | null = null
  /** the tank's 3D shape (set by the tank, asked every frame): hard objects to swim around */
  geoAt: (() => TankGeo | null) | null = null
  /** decor depth map from the tank: fish parts behind the decor are cut out */
  occlusion: DepthMap | null = null
  private ctx: CanvasRenderingContext2D
  private hidden = document.createElement('canvas')
  private hctx = this.hidden.getContext('2d', { willReadFrequently: true })!
  private matcher: ShapeAscii | null = null
  private key = ''
  private lut = new Uint8ClampedArray(256)
  private lutKey = ''
  private lutShine = new Uint8ClampedArray(256)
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
      f.boxAt = this.boxAt
      f.geo = this.geoAt?.() ?? null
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
        for (let p = 0; p < data.length; p += 4) data[p] = data[p + 1] = data[p + 2] = lut[data[p]]
        const write = (lines: string[]) =>
          lines.forEach((line, y) => {
            if (line.trim()) ctx.fillText(line, c0 * cellW, (r0 + y) * lineH)
          })
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
        const lines = m.convert(data, bw, bh)
        write(lines)
        if (shine) this.drawShine(data, lines, c0, r0, bw, bh, sx, sy, time, dt, g.fish.length)
        if (S.blocks && S.blockMix > 0) {
          ctx.globalCompositeOperation = 'screen'
          ctx.globalAlpha = Math.min(1, S.blockMix)
          write(cellLetters(data, bw, bh, sx, sy, BLOCKS, S.blockFrom))
          ctx.globalCompositeOperation = 'source-over'
          ctx.globalAlpha = 1
        }
        // behind the decor: cut the fish out where a stone / plant is nearer (the tank shows there);
        // fish drawn together: the nearest one decides (a fish is never hidden too much)
        if (this.occlusion) clearBehind(ctx, this.occlusion, this.W, this.H, Math.min(...g.fish.map((f) => f.zn)), b)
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
    if (this.overlay) {
      ctx.save()
      this.overlay(ctx, this.W, this.H, this.font)
      ctx.restore()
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
