// FISH v3 — the fish v2 clownfish (shape + movement from the video sheet, letters picked by
// shape), coloured like the aquarium decor: every letter its own colour from a gradient,
// soft glow, a few letters flashing now and then.
//   - swimming, tail, fins, mouth: the same Fish2 object + sheet as fish v2 (clown3dv.webp)
//   - colour: a second sheet with the same pictures (clown3dp.webp, tools/fish3d.py --parts):
//     R = how white, G = how dark, B = how much light falls there. Each letter cell reads it:
//     white band -> white .. blue-grey, dark edge -> dark, the rest = orange: dark orange ->
//     orange -> light orange by the light.
//   - the letter grid moves WITH the fish (smooth, like the plant letters); a dark body behind
//     the letters so the tank does not show through.
// Settings: FISH3 (clownfish, final.json key "fish3") and FISH3_ANGEL (angelfish, key
// "fish3angel"): same knobs, own colours. "main" colour = orange (clown) / silver (angel).

import type { TankGeo } from './tankview'
import { behindDecor, type DepthMap } from './depthmap'
import { applyFinal } from '../tune'
import { ShapeAscii } from '../shapeAscii'
import { FISH2, Fish2, sheetPixels } from './fish2'
import { makeFishLook, type FishLook } from './fishPattern'
import clownUvMeta from '../fish/clown3du.json'
import angelUvMeta from '../fish/angel3du.json'
import rainbowUvMeta from '../fish/rainbow3du.json'
import { LetterBlit, tap } from './fishPixels'
import { Aura } from './aura'
import tangUvMeta from '../fish/tang3du.json'
import bettaUvMeta from '../fish/betta3du.json'

const base = () => ({
  fontSize: 5, // letter size (5 = the same as the decor / plants)
  lineHeight: 1.15,
  // letters (picked by shape): light letters like the plants (o e - ~ / \ |), no heavy # @ % $ &
  letters: " .,:'-_~=+*oec/\\|()<>",
  edgeSharp: 1.8, // sharper letter edges (1 = off)
  minInk: 0.03, // less ink than this = empty cell
  // inside the body: letters by the brightness of the video picture (like the leaf insides);
  // the outline keeps the shape-picked letters
  fillLetters: ':;=+*oe', // dark -> bright (fuller letters: no thin . - ~ that leave gaps between rows)
  brightness: 1,
  contrast: 1.4, // picture contrast before the letters
  // ---- colours: letter by letter gradient ----
  orangeDark: '#b8370b', // orange in the shadow
  orange: '#ff7517',
  orangeLight: '#ffc66e', // orange in the light
  white: '#ffffff',
  whiteShade: '#93abc4', // white band in the shadow
  edge: '#5a1c0b', // dark edges
  whiteAt: 0.45, // a letter is "white" from this white amount
  darkAt: 0.55, // a letter is "dark" from this dark amount
  lightLo: 0.38, // light value that counts as full shadow
  lightHi: 0.66, // light value that counts as full light
  bright: 1.25,
  rim: 0.2, // extra light on the outline
  glow: 4, // soft glow (px, 0 = off)
  twinkle: 0.08, // part of the letters that flash now and then (like the moss lights)
  twinkleSpeed: 0.9,
  lightColor: '#fff2d8',
  solid: 1, // dark body behind the letters (the tank does not show through)
  bodyColor: '#020403',
  // ---- details (from the second parts sheet clown3dq.webp) ----
  finDark: 0.55, // side fin: darker orange (part of the normal light)
  finLine: '#140603', // black frame of the side fin (outer edge only)
  finLineFrom: 0.3, // no frame closer to the fin root than this (0 root .. 1 far edge): it fades in
  eyeRing: '#fff3dc', // the eye ring + the light patch behind the pupil
  eyePupil: '#000000', // the black pupil
  eyeLetter: '@', // the pupil letter
  sizeMul: 1, // fish size (1 = fish v2 size; smaller fish also swim a bit slower)
  // second main colour towards the tail (0 = off; rainbowfish: blue head -> orange tail)
  tailBlend: 0,
  tailDark: '#a8380c',
  tailColor: '#ff8a1f',
  tailLight: '#ffd682',
  tailFrom: 0.15, // the tail colour starts behind this point (-1 tail .. +1 head)
  tailSoft: 0.6, // how long the colour change is
  // ---- light dots (like the anemone): a few float up from the fish and fade ----
  dots: 0.5, // new dots per second per fish (0 = off)
  dotRise: 0.1, // how high they float (part of the screen height)
  dotLife: 3, // seconds one dot lives
  dotLetters: ".'*+o", // small -> big; colour = the flash colour (lightColor)
  // ---- own pattern per fish (fishPattern.ts): from a seed, the aquarium uses the fish id ----
  patterns: 'bar spots blotch saddle', // extra marks to pick from: spots freckles bar stripe blotch saddle
  patternAmount: 0.7, // 0 = no extra marks .. 1 = up to 3 extra marks
  patternColours: 'white dark', // colours of the extra marks (the kind's own white / dark)
  patternSize: 1, // size of the extra marks
  markWarp: 0.25, // how much the kind's own bands / stripes change per fish (thicker, thinner, wobbly)
  markWarpSize: 1, // how big the wobbles are (higher = smaller, busier wobbles)
  sideDiffer: 0.3, // 0 = both flanks the same .. 1 = quite different
  shadeVary: 0.08, // body a bit lighter / darker per fish
  tailVary: 0, // tail colour starts at another place per fish (only with tailBlend)
  hueVary: 4, // colour slides up to this many degrees to its neighbours (keep small: same colour)
  satVary: 0.2, // colour strength per fish: a bit more vivid / a bit paler (0.2 = +-20 %)
  sizeVary: 0.06, // body size per fish (0.06 = +-6 %)
  tailLenVary: 0.12, // tail length per fish (0.12 = +-12 %)
  // ---- cloth fins (finCloth.ts): big fins move like separate pieces of cloth (betta) ----
  cloth: 0, // how far they swing (0 = off, 1 = normal)
  clothPieces: 9, // how many pieces around the body
  clothSpeed: 1, // wave speed
  clothSplit: 0.8, // how much the pieces come apart at the tips
  clothFold: 0.4, // light / dark folds running through the cloth
  clothDrag: 1, // how much the fins trail behind when it swims / turns
  // ---- aura (aura.ts): short letter rings behind the swimming fish; only a picture (betta) ----
  aura: 0, // how bright (0 = off)
  auraRate: 1, // rings per second while it swims
  auraLife: 1.1, // seconds one ring lives
  auraSpeed: 0.26, // how fast it spreads (fish lengths per second); speed x life = how big it gets
  auraShape: 0.8, // 0 = perfect circle, higher = more uneven
  auraRings: 3, // thin rings close together
  auraColor: '#ff2438',
  auraLight: '#ff8f84', // the first moment of a ring
})
export type Fish3Settings = ReturnType<typeof base>
export const FISH3: Fish3Settings = base()
FISH3.hueVary = 0 // clownfish: never towards yellow, only more / less orange (satVary)
FISH3.patternColours = 'white' // clownfish: no random black spots; black only on its own band edges
applyFinal(FISH3, 'fish3')
// angelfish: silver body (blue-grey shadow -> silver -> white), dark slate stripes,
// pale gold flashes; its parts sheets: angel3dp / angel3dq (tools/fish3d.py --parts)
export const FISH3_ANGEL: Fish3Settings = {
  ...base(),
  orangeDark: '#4f6b8a', // main colour in the shadow (blue-grey)
  orange: '#b4c7da', // main colour (silver)
  orangeLight: '#f2f9ff', // main colour in the light
  white: '#ffffff',
  whiteShade: '#c9d8e6',
  sizeMul: 0.65, // 35 % smaller than the clownfish (user, 2026-11-29)
  edge: '#5d6f86', // the dark stripes (slate blue: darker than the body, but no hole)
  whiteAt: 0.5,
  darkAt: 0.5,
  bright: 1.4,
  lightLo: 0.34,
  lightColor: '#fff3cf', // pale gold flashes
  finDark: 0.7,
  finLine: '#1a2230',
  eyeRing: '#e9eef3',
  patterns: 'bar stripe blotch freckles',
  patternAmount: 0.8,
  patternColours: 'dark',
}
applyFinal(FISH3_ANGEL, 'fish3angel')
// rainbowfish: vivid blue head (deep blue -> blue -> pale blue) blending into a warm orange
// tail (like the Boeseman's rainbowfish), shiny scales white, pink-gold flashes
export const FISH3_RAINBOW: Fish3Settings = {
  ...base(),
  orangeDark: '#17368f', // main (head) colour in the shadow
  orange: '#3d86ff',
  orangeLight: '#bfe4ff',
  white: '#ffffff',
  whiteShade: '#a9c8e8',
  edge: '#22305e', // dark parts (navy)
  whiteAt: 0.5,
  darkAt: 0.55,
  tailBlend: 1,
  tailDark: '#a8380c',
  tailColor: '#ff8a1f',
  tailLight: '#ffd682',
  lightColor: '#ffd9ef', // pink-gold flashes
  finLine: '#0f1530',
  eyeRing: '#eef4ff',
  patterns: 'stripe spots freckles blotch',
  patternColours: 'white dark',
  tailVary: 0.3,
}
applyFinal(FISH3_RAINBOW, 'fish3rainbow')
// blue tang ("Dory"): built on the ANGELFISH (user, 2026-12-12: "take the angelfish as the
// example") = its tuned values (letter size, size, brightness, light, fin, patterns ...),
// only the colours are Dory's own: royal blue body (deep navy -> royal blue -> sky blue), the
// black "palette" band = dark parts, brightest spots pale sky blue, a short sharp change to a
// yellow tail fin (tailBlend), pale cyan flashes; parts sheets tang3dp / tang3dq
export const FISH3_TANG: Fish3Settings = {
  ...FISH3_ANGEL,
  orangeDark: '#0a2694', // main colour in the shadow
  orange: '#1e5cff', // royal blue
  orangeLight: '#8cc4ff', // main colour in the light
  white: '#e6f6ff',
  whiteShade: '#7fb2e6',
  edge: '#18245c', // the black band: dark navy (near-black vanished into the black tank = a hole)
  tailBlend: 1,
  tailDark: '#a88a00',
  tailColor: '#ffd319',
  tailLight: '#fff59a',
  tailFrom: -0.58, // yellow only on the tail fin (-1 tail .. +1 head)
  tailSoft: 0.1,
  lightColor: '#d6f4ff', // pale cyan flashes
  finLine: '#0a1238',
  eyeRing: '#eef6ff',
}
applyFinal(FISH3_TANG, 'fish3tang')
// betta (Siamese fighting fish): the user's tuned Dory values, own colours: white body (the parts
// sheet marks the whole body white), vivid red fins with white tips; the "dark" colour is a deep
// red, so the own pattern of each fish = red patches on the white body (koi betta)
export const FISH3_BETTA: Fish3Settings = {
  ...FISH3_TANG,
  orangeDark: '#8c0618', // red fins in the shadow
  orange: '#ff1a2c',
  orangeLight: '#ff6258', // red fins in the light
  white: '#ffffff',
  whiteShade: '#b9a6c6', // body in the shadow: pale lilac
  edge: '#ff2034', // dark fin rays + the red patches on the body
  tailBlend: 0,
  lightColor: '#ffe3dc', // pale pink flashes
  finDark: 0.8,
  finLine: '#5a0610',
  eyeRing: '#fff4ec',
  patterns: 'blotch saddle spots',
  patternColours: 'dark',
  hueVary: 0, // red never slides towards orange / pink
  patternAmount: 0.6,
  patternSize: 0.9,
  brightness: 1.3,
  bright: 1.3,
  lightLo: 0.22, // wide light range: the fin rays (bright / dark lines) stay visible
  lightHi: 0.75,
  cloth: 1,
  aura: 2,
  sizeMul: 1.15, // the length counts the long tail too, so the body itself is small
}
applyFinal(FISH3_BETTA, 'fish3betta')

/** sheets of each fish: video (shape + motion) and the two parts sheets */
export const FISH3_KINDS = {
  clown: { video: 'clown-video', parts: 'clown-parts', parts2: 'clown-parts2', uv: 'clown-uv', hu: clownUvMeta.heightUnits },
  angel: { video: 'angel-video', parts: 'angel-parts', parts2: 'angel-parts2', uv: 'angel-uv', hu: angelUvMeta.heightUnits },
  rainbow: { video: 'rainbow-video', parts: 'rainbow-parts', parts2: 'rainbow-parts2', uv: 'rainbow-uv', hu: rainbowUvMeta.heightUnits },
  tang: { video: 'tang-video', parts: 'tang-parts', parts2: 'tang-parts2', uv: 'tang-uv', hu: tangUvMeta.heightUnits },
  betta: { video: 'betta-video', parts: 'betta-parts', parts2: 'betta-parts2', uv: 'betta-uv', hu: bettaUvMeta.heightUnits },
}
type Kinds3 = (typeof FISH3_KINDS)['clown']

/** fish v2 video kind -> v3 colours + parts sheets (the aquarium uses the v2 kind names) */
export const FISH3_BY_VIDEO: Record<string, { S: Fish3Settings; kinds: Kinds3 }> = {
  'clown-video': { S: FISH3, kinds: FISH3_KINDS.clown },
  'angel-video': { S: FISH3_ANGEL, kinds: FISH3_KINDS.angel },
  'rainbow-video': { S: FISH3_RAINBOW, kinds: FISH3_KINDS.rainbow },
  'tang-video': { S: FISH3_TANG, kinds: FISH3_KINDS.tang },
  'betta-video': { S: FISH3_BETTA, kinds: FISH3_KINDS.betta },
}
/** extra size of a fish kind in v3 (angelfish 0.65), on top of growing */
export const fish3Size = (videoKind: string) => FISH3_BY_VIDEO[videoKind]?.S.sizeMul ?? 1

// colour tables per settings (letter by letter gradient, 16 steps; 8 head -> tail mix steps)
const STEPS = 16
const tabCache = new WeakMap<Fish3Settings, Map<string, ReturnType<typeof makeTables>>>()
/** turn a colour around the colour wheel by `deg` degrees and scale its strength by `sat`
 *  (same lightness) */
function hueTurn(c: number[], deg: number, sat = 1) {
  if (!deg && sat === 1) return c
  const [r, g, b] = c.map((v) => v / 255)
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn
  if (d < 1e-6) return c
  const s = Math.min(1, (d / (1 - Math.abs(2 * l - 1))) * sat)
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  h = (((h * 60 + deg) % 360) + 360) % 360
  const C = (1 - Math.abs(2 * l - 1)) * s, X = C * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - C / 2
  const [a, bb, cc] = h < 60 ? [C, X, 0] : h < 120 ? [X, C, 0] : h < 180 ? [0, C, X] : h < 240 ? [0, X, C] : h < 300 ? [X, 0, C] : [C, 0, X]
  return [a, bb, cc].map((v) => Math.round((v + m) * 255))
}
function makeTables(S: Fish3Settings, hue = 0, sat = 1) {
  const H = (h: string) => hueTurn(hex(h), hue, sat)
  const oD = H(S.orangeDark), oM = H(S.orange), oL = H(S.orangeLight)
  const wS = hex(S.whiteShade), wW = hex(S.white)
  const orangeAt = (t: number) => (t < 0.5 ? mix(oD, oM, t * 2) : mix(oM, oL, (t - 0.5) * 2))
  const tD = H(S.tailDark), tM = H(S.tailColor), tL = H(S.tailLight)
  const tailAt = (t: number) => (t < 0.5 ? mix(tD, tM, t * 2) : mix(tM, tL, (t - 0.5) * 2))
  const BL = S.tailBlend > 0 ? 8 : 1
  const mTab = Array.from({ length: BL }, (_, b) =>
    Array.from({ length: STEPS }, (_, i) => {
      const t = i / (STEPS - 1)
      return rgb(BL > 1 ? mix(orangeAt(t), tailAt(t), b / (BL - 1)) : orangeAt(t))
    }))
  const wTab = Array.from({ length: STEPS }, (_, i) => rgb(mix(wS, wW, i / (STEPS - 1))))
  const step = (t: number) => Math.min(STEPS - 1, Math.max(0, Math.round(clamp01(t) * (STEPS - 1))))
  /** main colour at light t, blend w (0 = head colour .. 1 = tail colour) */
  const mainCol = (t: number, w: number) => mTab[Math.round(clamp01(w) * (BL - 1))][step(t)]
  return { mainCol, wTab, step, BL, edge: rgb(H(S.edge)) }
}
/** colour tables per settings + hue turn (whole degrees, so fish share tables) */
function colourTables(S: Fish3Settings, hue = 0, sat = 1) {
  const h = Math.round(hue)
  const st = Math.round(sat * 50) / 50 // 2 % steps, so fish share tables
  const key = [S.orangeDark, S.orange, S.orangeLight, S.white, S.whiteShade, S.edge, S.tailBlend, S.tailDark, S.tailColor, S.tailLight, h, st].join('|')
  let m = tabCache.get(S)
  if (!m) tabCache.set(S, (m = new Map()))
  let t = m.get(key)
  if (!t) {
    if (m.size > 200) m.clear() // old knob values
    m.set(key, (t = makeTables(S, h, st)))
  }
  return t
}

// each fish's own pattern, worked out once (again only when its seed or the knobs change)
const lookCache = new WeakMap<Fish2, { key: string; look: FishLook }>()
function lookOf(f: Fish2, S: Fish3Settings, kinds: Kinds3): FishLook {
  const key = [f.seed, kinds.uv, S.patterns, S.patternAmount, S.patternColours, S.patternSize, S.markWarp, S.markWarpSize, S.sideDiffer, S.shadeVary, S.tailVary, S.hueVary, S.satVary, S.sizeVary, S.tailLenVary].join('|')
  let c = lookCache.get(f)
  if (!c || c.key !== key) {
    c = { key, look: makeFishLook(f.seed, kinds.uv, S, kinds.hu) }
    lookCache.set(f, c)
  }
  return c.look
}

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const hash = (a: number, b: number, k = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453
  return s - Math.floor(s)
}
const hex = (h: string) => {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
const rgb = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`

/** time per frame for drawing fish pictures (ms); one frame at 60 FPS is 16.7 */
const DRAW_MS = 6

// ---------------------------------------------------------------- the layer
export class Fish3Layer {
  fish: Fish2[] = []
  /** decor depth map from the tank: fish letters behind the decor are left out */
  occlusion: DepthMap | null = null
  marks: { x: number; y: number; ch: string }[] = []
  /** drawn on top after everything (e.g. the wave rings); canvas px, the ctx is restored after */
  overlay: ((ctx: CanvasRenderingContext2D, W: number, H: number, font: string) => void) | null = null
  surfaceAt: ((z: number) => number) | null = null
  /** the tank's 3D shape (set by the tank, asked every frame): hard objects to swim around */
  geoAt: (() => TankGeo | null) | null = null
  /** the tank box at a depth 0..1 (set by the tank) */
  boxAt: ((z: number) => { top: number; floor: number; left: number; right: number }) | null = null
  W = 0
  H = 0
  cellW = 3
  lineH = 5
  private ctx: CanvasRenderingContext2D
  /** the picture of every fish (letters + glow), redrawn when there is time (see draw) */
  private pics = new Map<Fish2, LetterBlit>()
  private tick = 0
  private dpr = 1 // screen pixels per CSS px (set in resize)
  private glowCv = document.createElement('canvas')
  private gx = this.glowCv.getContext('2d')!
  private matcher: ShapeAscii | null = null
  /** light dots floating up from the fish (canvas px, depth zn for hiding behind decor) */
  private dots: { x: number; y: number; zn: number; age: number; life: number; seed: number; col: string; letters: string; rise: number }[] = []
  private aura = new Aura()
  private lut = new Uint8ClampedArray(256)
  private font: string
  private key = ''

  constructor(private canvas: HTMLCanvasElement, readonly S: Fish3Settings = FISH3, readonly kinds: Kinds3 = FISH3_KINDS.clown) {
    this.ctx = canvas.getContext('2d')!
    this.font = getComputedStyle(canvas).fontFamily || 'monospace'
    this.resize()
  }

  private settingsKey() {
    const S = this.S
    return [S.fontSize, S.lineHeight, S.letters, S.minInk, document.fonts?.status].join('|')
  }

  resize() {
    const S = this.S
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
    this.lineH = Math.max(2, Math.round(S.fontSize * S.lineHeight))
    this.matcher = new ShapeAscii(this.font, S.fontSize, this.cellW, this.lineH, {
      chars: S.letters, sub: [4, 6], contrast: S.edgeSharp, minInk: S.minInk,
    })
    this.pics.clear()
    this.dpr = dpr
    this.glowCv.width = Math.max(1, Math.ceil(this.W / 4))
    this.glowCv.height = Math.max(1, Math.ceil(this.H / 4))
    this.gx.setTransform(0.25, 0, 0, 0.25, 0, 0)
    this.gx.textBaseline = 'top'
    this.key = this.settingsKey()
  }

  hitTest(x: number, y: number): Fish2 | null {
    return this.fish.find((f) => Math.hypot(x - f.x, y - f.y) <= FISH2.hitRadius * FISH2.size * this.H * f.scale()) ?? null
  }

  update(dt: number) {
    for (const f of this.fish) {
      f.surfaceAt = this.surfaceAt
      f.clothS = (FISH3_BY_VIDEO[f.k] ?? { S: this.S }).S
      f.boxAt = this.boxAt
      f.geo = this.geoAt?.() ?? null
      f.update(dt, this.W, this.H)
      // now and then a light dot leaves the body
      const look3 = FISH3_BY_VIDEO[f.k] ?? { S: this.S, kinds: this.kinds }
      const S = look3.S
      // own size + tail length from this fish's pattern seed
      const own = lookOf(f, S, look3.kinds)
      f.ownSize = own.size
      f.tailMul = own.tailLen
      this.aura.emit(f, dt, FISH2.size * this.H * f.scale(), S)
      if (S.dots > 0 && Math.random() < S.dots * dt) {
        const half = (FISH2.size * this.H * f.scale()) / 2
        this.dots.push({
          x: f.x + (Math.random() - 0.5) * half * 1.2, y: f.y + (Math.random() - 0.6) * half * 0.4, zn: f.zn,
          age: 0, life: S.dotLife * (0.7 + 0.6 * Math.random()), seed: Math.random(),
          col: S.lightColor, letters: S.dotLetters || '.', rise: S.dotRise * this.H * (0.7 + 0.6 * Math.random()),
        })
      }
    }
    this.aura.step(dt)
    for (const d of this.dots) d.age += dt
    this.dots = this.dots.filter((d) => d.age < d.life)
  }

  /** the light dots: rise with a little wobble, light up quickly, fade slowly (+ glow) */
  private drawDots() {
    const { ctx, gx, cellW } = this
    for (const d of this.dots) {
      const ph = d.age / d.life
      const fade = Math.sin(Math.PI * Math.min(1, ph * 1.4)) * (1 - ph)
      if (fade < 0.04) continue
      const x = d.x + Math.sin(ph * 5 + d.seed * 20) * cellW * 1.5
      const y = d.y - ph * d.rise
      if (this.occlusion && behindDecor(this.occlusion, x, y, this.W, this.H, d.zn)) continue
      const a = Math.min(1, fade * 1.5) * (1 - 0.5 * FISH2.depth * d.zn)
      const ch = d.letters[Math.min(d.letters.length - 1, Math.floor(fade * d.letters.length * (0.6 + 0.6 * d.seed)))]
      ctx.fillStyle = gx.fillStyle = d.col
      ctx.globalAlpha = gx.globalAlpha = a
      ctx.fillText(ch, x, y)
      gx.fillText(ch, x, y)
    }
    ctx.globalAlpha = gx.globalAlpha = 1
  }

  private toneTable() {
    const S = this.S
    for (let v = 0; v < 256; v++) {
      const x = clamp01(((v / 255) * S.brightness - 0.5) * S.contrast + 0.5)
      this.lut[v] = x * 255
    }
    this.lut[0] = 0
    return this.lut
  }

  draw(time: number) {
    const S = this.S
    if (this.key !== this.settingsKey()) this.resize()
    const { ctx, cellW, lineH } = this
    const m = this.matcher!
    m.setContrast(S.edgeSharp)
    ctx.clearRect(0, 0, this.W, this.H)
    const gx = this.gx
    gx.save()
    gx.setTransform(1, 0, 0, 1, 0, 0)
    gx.clearRect(0, 0, this.glowCv.width, this.glowCv.height)
    gx.restore()
    gx.font = ctx.font = `${S.fontSize}px ${this.font}`
    const lut = this.toneTable()

    // the aura is under all fish, inside the water, behind nearer plants / stones
    this.aura.draw(ctx, gx, this.font, Math.max(4, S.fontSize), (x, y, zn) => {
      const box = this.boxAt?.(zn)
      if (box && (x < box.left || x > box.right || y > box.floor || y < (this.surfaceAt?.(zn) ?? box.top))) return true
      return behindDecor(this.occlusion, x, y, this.W, this.H, zn)
    })

    const order = [...this.fish].sort((p, q) => q.zPos - p.zPos) // far ones first
    /** draw one fish into its own picture */
    const render = (f: Fish2, blit: LetterBlit) => {
      // this fish's own colours + parts sheets (the aquarium mixes kinds)
      const look = FISH3_BY_VIDEO[f.k] ?? { S: this.S, kinds: this.kinds }
      const S = look.S
      // this fish's own pattern (+ its own small colour turn)
      const pat = lookOf(f, S, look.kinds)
      const { mainCol, wTab, step, BL, edge: edgeCol } = colourTables(S, pat.hue, pat.sat)
      const b = f.box(this.H)
      // the letter grid moves with the fish: shift by its part-cell position
      const ox = ((f.x % cellW) + cellW) % cellW
      const oy = ((f.y % lineH) + lineH) % lineH
      const c0 = Math.floor((b.x0 - ox) / cellW) - 1, c1 = Math.ceil((b.x1 - ox) / cellW) + 1
      const r0 = Math.floor((b.y0 - oy) / lineH) - 1, r1 = Math.ceil((b.y1 - oy) / lineH) + 1
      const bw = c1 - c0, bh = r1 - r0
      if (bw <= 0 || bh <= 0) return
      // the four sheets of this fish at its angle now: 0 letters (grey), 1 colours, 2 side fin + eye,
      // 3 body map (where on the body each letter is -> this fish's own pattern)
      const sheets = [look.kinds.video, look.kinds.parts, look.kinds.parts2, look.kinds.uv].map(sheetPixels)
      if (sheets.some((q) => !q)) return // still loading
      const pose = f.pose(this.H)
      const wB = Math.round(pose.wB * 32) / 32 // small angle changes do not need a new mix
      const mixKey = `${look.kinds.video}|${pose.r0}|${wB}|${pose.col}`
      if (blit.mixKey !== mixKey) {
        blit.mixKey = mixKey
        blit.mixes = sheets.map((q, i) => q!.mix(pose.r0, pose.r1, wB, pose.col, blit.mixes[i]))
      }
      const T = blit.mixes as Float32Array[]
      const SW = sheets.map((q) => q!.meta.w), SH = sheets.map((q) => q!.meta.h)
      const turnC = Math.cos(pose.turn), turnS = Math.sin(pose.turn)
      const seam = (pose.root - 0.5) * pose.boxW
      const { bend } = pose
      let cu = 0, cv = 0, lit = 1, open = 1 // cloth bend of the cell: shift, light, 0 = open slit
      // the middle of a cell in the picture (0 = middle of the fish) + how it changes over a cell
      let U = 0, V = 0, ux = 0, uy = 0
      const inv = 1 / pose.boxW, flip = pose.mirror ? -1 : 1
      const vx = -turnS * inv * cellW, vy = turnC * inv * lineH
      const P = new Float64Array(4)
      /** go to a cell: its place in the picture and how the cloth is bent there */
      const goTo = (X: number, Y: number) => {
        const dx = X + cellW / 2 - f.x, dy = Y + lineH / 2 - f.y
        let qx = (dx * turnC + dy * turnS) * flip
        const k = qx < seam ? 1 / pose.stretch : 1 // own tail length
        if (qx < seam) qx = seam + (qx - seam) * k
        U = qx * inv
        V = (dy * turnC - dx * turnS) * inv
        ux = turnC * flip * inv * k * cellW
        uy = turnS * flip * inv * k * lineH
        cu = cv = 0
        lit = open = 1
        if (!bend) return
        const gx = (U + 0.5) * (bend.gw - 1), gy = ((V * SW[0]) / SH[0] + 0.5) * (bend.gh - 1)
        const i = Math.floor(gx), j = Math.floor(gy)
        if (i < 0 || j < 0 || i >= bend.gw - 1 || j >= bend.gh - 1) return
        const u = gx - i, v = gy - j, o = j * bend.gw + i, e = o + bend.gw
        const a = (1 - u) * (1 - v), b = u * (1 - v), c = (1 - u) * v, d = u * v
        cu = bend.dx[o] * a + bend.dx[o + 1] * b + bend.dx[e] * c + bend.dx[e + 1] * d
        cv = bend.dy[o] * a + bend.dy[o + 1] * b + bend.dy[e] * c + bend.dy[e + 1] * d
        lit = 1 + bend.fold[o] * a + bend.fold[o + 1] * b + bend.fold[e] * c + bend.fold[e + 1] * d
        open = 1 - (bend.cut[o] * a + bend.cut[o + 1] * b + bend.cut[e] * c + bend.cut[e + 1] * d)
      }
      /** sheet i in this cell, (a, b) = -0.5 .. 0.5 away from its middle -> P */
      const look4 = (i: number, a: number, b: number) =>
        tap(T[i], SW[i], SH[i], (U + a * ux + b * uy + 0.5 - cu) * SW[i] - 0.5, (V + a * vx + b * vy) * SW[i] + (0.5 - cv) * SH[i] - 0.5, P)
      /** brightness of the letters picture there (0..1) */
      const grey = (a: number, b: number) => {
        look4(0, a, b)
        return lut[Math.min(255, Math.round(P[0] * fog * open * (1 + (lit - 1) * 0.5)))] / 255
      }
      /** the letter that fits the shape in this cell (only outlines need it) */
      const shapeLetter = (X: number, Y: number) => {
        goTo(X, Y)
        for (let q = 0; q < 6; q++) part[q] = grey(q & 1 ? 0.25 : -0.25, ((q >> 1) - 1) / 3)
        return m.letter(part)
      }
      // points looked up per cell: one is enough when the cell is not bigger than a sheet pixel
      const NX = (cellW * inv) * SW[0] > 1.4 ? 2 : 1, NY = (lineH * inv) * SW[0] > 1.4 ? 2 : 1, n = NX * NY
      const part = new Float32Array(6) // brightness of the 2 x 3 parts of a cell
      // the picture is mirrored when the fish faces left: then we see its OTHER flank
      const mirrored = Math.cos(f.yaw) < 0 ? 1 : 0
      const fog = (1 - 0.6 * FISH2.depth * f.zn) * (f.sad ? 0.7 : 1) // far / sad (very hungry) = darker
      // behind a stone / plant nearer than this fish? (then the tank shows there, not the fish)
      const occ = this.occlusion
      const hid = (x: number, y: number) => behindDecor(occ, x + cellW / 2, y + lineH / 2, this.W, this.H, f.zn)
      // fish cell = cell index relative to the fish (flashing letters stay on the body)
      const fc = Math.round(f.x / cellW), fr = Math.round(f.y / lineH)
      // where along the body a letter is (-1 tail .. +1 head) -> how much tail colour
      const half = Math.max(1, (FISH2.size * this.H * f.scale()) / 2)
      const dir = Math.cos(f.yaw) >= 0 ? 1 : -1
      const tailW = (x: number) =>
        BL > 1 ? clamp01((S.tailFrom + pat.tailShift - ((x + cellW / 2 - f.x) * dir) / half) / Math.max(0.05, S.tailSoft)) * S.tailBlend : 0
      const cov = new Float32Array(bw * bh)
      type Out = { x: number; y: number; ch: string; col: string; a: number; glow: boolean }
      const outs: Out[] = []
      const finA = new Float32Array(bw * bh) // side fin amount per cell
      const finD = new Float32Array(bw * bh) // how far from the fin root (0 root .. 1 far edge)
      // pm = own pattern mark (> 0.5 white, < -0.5 dark), wh / dk already shifted by the pattern
      type C = { i: number; x: number; y: number; ch: string; g: number; wh: number; dk: number; li: number; ring: number; pup: number; pm: number }
      const cells: C[] = []
      let glint: C | null = null // the pupil cell that gets the small shine
      for (let y = 0; y < bh; y++) {
        for (let x = 0; x < bw; x++) {
          let as = 0, ws = 0, ds = 0, ls = 0, gs = 0, fs = 0, fc2 = 0, rs = 0, ps = 0, ua = 0, us = 0, vs = 0, ss = 0
          const X = ox + (c0 + x) * cellW, Y = oy + (r0 + y) * lineH
          goTo(X, Y)
          const k = fog * open
          for (let q = 0; q < n; q++) {
            look4(1, ((q % NX) + 0.5) / NX - 0.5, (Math.floor(q / NX) + 0.5) / NY - 0.5)
            as += (P[3] / 255) * k
            ws += P[0] * k
            ds += P[1] * k
            ls += Math.min(P[3], P[2] * lit) * k
          }
          if (as / n < 0.0125) {
            cov[y * bw + x] = as / n
            continue
          }
          for (let q = 0; q < n; q++) {
            look4(2, ((q % NX) + 0.5) / NX - 0.5, (Math.floor(q / NX) + 0.5) / NY - 0.5)
            if (P[0] > 8 * (P[3] / 255)) {
              fc2 += (P[3] / 255) * k
              fs += P[0] * k
            }
            rs += P[1] * k
            ps += P[2] * k
          }
          // the body map is smooth: one point is enough (counted for the whole cell)
          look4(3, 0, 0)
          const k3 = k * n
          ua = (P[3] / 255) * k3
          us = P[0] * k3
          vs = P[1] * k3
          ss = P[2] * k3
          cov[y * bw + x] = as / n
          finA[y * bw + x] = fc2 / n
          finD[y * bw + x] = fc2 > 0 ? clamp01((fs / fc2 / 255 - 0.25) / 0.75) : 0
          const ring = as > 0.05 ? rs / as / 255 : 0, pup = as > 0.05 ? ps / as / 255 : 0
          gs = (grey(-0.25, -1 / 3) + grey(0.25, 0) + grey(-0.25, 1 / 3)) / 3
          // the shape letter is looked up later, only for the outline (see below)
          const thin = as / n < 0.3
          const ch = thin ? shapeLetter(X, Y) : ''
          const cell: C = { i: y * bw + x, x: X, y: Y, ch, g: gs, wh: ws / as / 255, dk: ds / as / 255, li: ls / as / 255, ring, pup, pm: 0 }
          if (ua > 0.05 * n) {
            // body map: side 255 = right flank, 170 = left flank, 85 = fins (no extra marks)
            const side = ss / ua
            const fl = side > 212 ? 0 : side > 127 ? 1 : -1
            const k = pat.at(us / ua / 255, vs / ua / 255, fl < 0 ? 0 : fl ^ mirrored)
            cell.wh += pat.white[k]
            cell.dk += pat.dark[k]
            if (fl >= 0) cell.pm = pat.mark[k]
          }
          if (pup > 0.3 && (!glint || pup > glint.pup)) glint = cell
          // empty shape letter: inside the body it still gets a letter (no holes in dark
          // parts like the angelfish band); outside the body it stays empty (the eye always shows)
          if (ch === ' ' && as / n < 0.3 && ring < 0.3 && pup < 0.3) continue
          if (ch === ' ') cell.ch = (S.fillLetters || ':')[0]
          cells.push(cell)
        }
      }
      const inside = (i: number) => i >= 0 && i < cov.length && cov[i] > 0.3
      const fill = S.fillLetters
      const eyeBack: C[] = [] // pupil cells: get a small light patch, so the black pupil shows
      for (const c of cells) {
        const rim = !inside(c.i - 1) || !inside(c.i + 1) || !inside(c.i - bw) || !inside(c.i + bw)
        // inside: letter by the picture brightness; outline: the shape-picked letter
        if (!c.ch && (rim || !fill)) {
          c.ch = shapeLetter(c.x, c.y)
          if (c.ch === ' ') c.ch = (S.fillLetters || ':')[0]
        }
        if (!rim && fill) c.ch = fill[Math.min(fill.length - 1, Math.floor(clamp01(c.g) * fill.length))]
        const t = clamp01(((c.li - S.lightLo) / Math.max(0.01, S.lightHi - S.lightLo)) * S.bright + (rim ? S.rim : 0) + pat.shade)
        // eye: black pupil on a small light patch, light ring around it
        if (c.pup > 0.3) {
          eyeBack.push(c)
          if (c === glint) outs.push({ x: c.x, y: c.y, ch: S.eyeLetter, col: S.eyePupil, a: 1, glow: false })
          continue
        }
        if (c.ring > 0.3) {
          outs.push({ x: c.x, y: c.y, ch: 'o', col: S.eyeRing, a: fog, glow: true })
          continue
        }
        // side fin: darker orange further out, fading into the body at its root;
        // black frame only on the outer edge (not where it is joined to the body)
        if (finA[c.i] > 0.45) {
          const dd = finD[c.i]
          const fade = clamp01((dd - 0.08) / 0.4)
          const nb = (k: number) => k >= 0 && k < finA.length && cov[k] > 0.3 && finA[k] <= 0.45
          const edge = nb(c.i - 1) || nb(c.i + 1) || nb(c.i - bw) || nb(c.i + bw)
          if (edge && dd > S.finLineFrom) outs.push({ x: c.x, y: c.y, ch: c.ch === ' ' ? ':' : c.ch, col: S.finLine, a: fog, glow: false })
          else outs.push({ x: c.x, y: c.y, ch: c.ch, col: mainCol(t * (1 - (1 - S.finDark) * fade), tailW(c.x)), a: fog, glow: false })
          continue
        }
        // a few letters flash now and then (fixed on the body)
        if (S.twinkle > 0) {
          const cx = Math.round(c.x / cellW) - fc, cy = Math.round(c.y / lineH) - fr
          const h1 = hash(cx, cy, 1), h2 = hash(cx, cy, 2)
          if (h2 < S.twinkle) {
            const w = Math.max(0, Math.sin(time * S.twinkleSpeed * (0.6 + 0.8 * h1) + h1 * 40 + h2 * 17))
            if (w * w * w > 0.35) {
              outs.push({ x: c.x, y: c.y, ch: c.ch, col: S.lightColor, a: fog, glow: true })
              continue
            }
          }
        }
        // this fish's own extra marks (spots, bars, ...) first, then the kind's white / dark parts
        if (c.pm > 0.5) outs.push({ x: c.x, y: c.y, ch: c.ch, col: wTab[step(t)], a: fog, glow: true })
        else if (c.pm < -0.5) outs.push({ x: c.x, y: c.y, ch: c.ch, col: edgeCol, a: fog * 0.9, glow: false })
        else if (c.wh >= S.whiteAt) outs.push({ x: c.x, y: c.y, ch: c.ch, col: wTab[step(t)], a: fog, glow: true })
        else if (c.dk >= S.darkAt) outs.push({ x: c.x, y: c.y, ch: c.ch, col: edgeCol, a: fog * 0.9, glow: false })
        else outs.push({ x: c.x, y: c.y, ch: c.ch, col: mainCol(t, tailW(c.x)), a: fog, glow: t > 0.55 })
      }
      blit.begin(ox + c0 * cellW, oy + r0 * lineH, ox + c1 * cellW, oy + r1 * lineH, f.x, f.y)
      // solid body: the tank does not show through the fish
      if (S.solid > 0) {
        for (let y = 0; y < bh; y++) {
          let start = -1
          for (let x = 0; x <= bw; x++) {
            const inn = x < bw && cov[y * bw + x] > 0.3 && !(occ && hid(ox + (c0 + x) * cellW, oy + (r0 + y) * lineH))
            if (inn && start < 0) start = x
            else if (!inn && start >= 0) {
              blit.rect(ox + (c0 + start) * cellW, oy + (r0 + y) * lineH, (x - start) * cellW, lineH, S.bodyColor, Math.min(1, S.solid))
              start = -1
            }
          }
        }
      }
      // eye: light patch behind the black pupil
      for (const c of eyeBack) if (!(occ && hid(c.x, c.y))) blit.rect(c.x - 0.5, c.y, cellW + 1, lineH, S.eyeRing, fog)
      for (const o of outs) if (!(occ && hid(o.x, o.y))) blit.letter(o.ch, o.x, o.y, o.col, o.a, o.glow && S.glow > 0)
      blit.end(this.tick)
    }
    // The letters are fixed on the fish, so its picture only has to MOVE every frame. It is drawn
    // new as long as there is time in this frame, the longest-waiting fish first: a few fish =
    // all of them every frame; a full tank = each one a bit less often, the movement stays smooth.
    this.tick++
    const picOf = (f: Fish2) => {
      let p = this.pics.get(f)
      if (!p) this.pics.set(f, (p = new LetterBlit(this.font, this.S.fontSize, this.dpr)))
      return p
    }
    if (this.pics.size > order.length) for (const f of this.pics.keys()) if (!order.includes(f)) this.pics.delete(f)
    const began = performance.now()
    for (const f of [...order].sort((p, q) => picOf(p).at - picOf(q).at)) {
      render(f, picOf(f))
      if (performance.now() - began > DRAW_MS) break
    }
    for (const f of order) picOf(f).show(ctx, gx, f.x, f.y)
    this.drawDots()
    // glow: the bright letters drawn small, stretched back up, added as light
    if (S.glow > 0) {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = Math.min(1, S.glow / 8)
      ctx.drawImage(this.glowCv, -2, -2, this.W + 4, this.H + 4)
      if (S.glow > 8) {
        ctx.globalAlpha = Math.min(1, (S.glow - 8) / 8)
        ctx.drawImage(this.glowCv, -6, -6, this.W + 12, this.H + 12)
      }
      ctx.restore()
    }
    // bubbles + food
    ctx.fillStyle = '#9fc4d6'
    ctx.globalAlpha = 0.8
    for (const f of this.fish)
      for (const bb of f.bubbles) {
        if (bb.age < 0) continue
        ctx.fillText(bb.age < 1.2 ? '.' : bb.r < 0.5 ? 'o' : 'O', bb.x, bb.y)
      }
    ctx.globalAlpha = 1
    // food: drawn CENTRED on its point (the fish aim their mouth at that point), bright
    // warm letter with a soft glow + a gentle twinkle so it is easy to see
    if (this.marks.length) {
      const t = performance.now() / 1000
      ctx.save()
      ctx.font = `bold ${Math.round(S.fontSize * 1.5)}px ${this.font}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.shadowColor = '#ffd27a'
      for (const mk of this.marks) {
        const tw = 0.5 + 0.5 * Math.sin(t * 5 + mk.x * 0.13 + mk.y * 0.07)
        ctx.shadowBlur = 8 + 6 * tw
        ctx.fillStyle = '#fff1c4'
        ctx.globalAlpha = 0.85 + 0.15 * tw
        ctx.fillText(mk.ch, mk.x, mk.y)
      }
      ctx.restore()
    }
    if (this.overlay) {
      ctx.save()
      this.overlay(ctx, this.W, this.H, this.font)
      ctx.restore()
    }
  }
}

// ============================ studio runner ==============================

export function startFish3(canvas: HTMLCanvasElement, which: keyof typeof FISH3_KINDS = 'clown') {
  const settings = { clown: FISH3, angel: FISH3_ANGEL, rainbow: FISH3_RAINBOW, tang: FISH3_TANG, betta: FISH3_BETTA }[which]
  const layer = new Fish3Layer(canvas, settings, FISH3_KINDS[which])
  if (import.meta.env.DEV) (window as unknown as { __studioFish3: Fish3Layer }).__studioFish3 = layer
  let raf = 0, last = performance.now(), wait = 0.3
  const spawn = () => {
    const f = new Fish2(layer.W, layer.H, layer.kinds.video)
    f.sizeMul = layer.S.sizeMul
    layer.fish = [f]
  }
  let food: { x: number; y: number; t: number } | null = null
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
    layer.draw(now / 1000)
  }
  const onDown = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    const k = r.width / (layer.W || 1) || 1
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k
    const f = layer.hitTest(x, y)
    if (f) layer.fish = layer.fish.filter((o) => o !== f)
    else food = { x, y, t: 0 }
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
    /** same fish, another random pattern */
    newPattern: () => {
      const f = layer.fish[0]
      if (f) f.seed = Math.floor(Math.random() * 2 ** 31)
    },
    layer,
    turnNow: () => layer.fish[0]?.turnAround(layer.W, layer.H),
  }
}
