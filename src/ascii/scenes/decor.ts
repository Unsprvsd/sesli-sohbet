// AQUARIUM DECOR — stones and plants in the tank, each one a separate OBJECT
// (kind + place + size), so we can add / remove them one by one later.
//   stone  — round lumpy stone: bright rim, light from the top left, light pattern on top
//   plant  — green stem plant: a few stems with leaves, some branch, all sway slowly
//   red    — the same, red (smaller leaves)
//   anemone — sea anemone: wavy tentacles with light running up them, rising light dots
//   coral  — branching coral, calm like the plants: earthy rose, lighter tips, small polyps
//   moss   — green carpet clump on the floor (big round letters, like the pebbles)
// Drawn by the tank view (tankview.ts) into its letter grids, BEHIND the fish.
// Settings: DECOR below (final values: src/ascii/final.json, key "decor").
// The objects: DECOR_ITEMS below (later maybe from the tank data / the shop).

import { applyFinal } from '../tune'

export const DECOR = {
  showStones: true,
  showPlants: true,
  showRed: true,
  showNavy: true,
  showMoss: true,
  showWood: true,
  showAnemone: true,
  showCoral: true,
  backDim: 0.45, // objects far back are darker (0 = no change)
  // ---- stones ----
  stoneColor: '#7b7f7a',
  stoneEdge: '#dfe4dc', // colour of the bright rim
  stoneLetters: ':;=+*o%#&@', // dark -> bright (full letters, so the inside looks solid)
  stoneBright: 0.9,
  stoneRim: 0.8, // rim brightness
  stoneLight: 1, // how strong the light from the top left is
  stoneLumps: 0.12, // how bumpy the outline is
  stoneGrain: 0.3, // rough surface
  stoneCaustic: 0.4, // moving light pattern on the top
  stoneVolume: 0.8, // light / dark split (0 = flat, 1 = strong roundness)
  stoneShadow: 0.35, // darkness on the side away from the light
  stoneBounce: 0.25, // soft glow on the lower right edge (light from the floor)
  stoneRidge: 0.7, // bright wavy line across the upper face (0 = off)
  stoneRidgeGlow: 0.3, // soft light around the ridge line (0 = none)
  stoneLine: 0.45, // thin light line just inside the lit edge
  stoneMoss: 0.6, // moss patches on top of the stones (0 = none)
  stoneMossDark: 0.6, // moss on stones / wood: brightness compared to the floor moss
  mossLit: '#e4ffa6', // the lights on top of the moss on stones / wood
  mossLitBright: 1.3,
  mossGlow: 9, // soft glow of the lights (px, like the leaves; 0 = off)
  mossTwinkle: 0.45, // part of the top moss spots that light up now and then
  twinkleSpeed: 0.8, // how fast they light up / go out
  // ---- plants: each colour its own look ----
  // green
  plantColor: '#5fb047',
  plantTip: '#b9f27a', // bright leaf edges + young leaves at the top
  plantHeight: 1, // height of these plants (1 = as placed)
  stems: 4, // stems per plant
  leafSize: 0.11, // leaf length, part of the plant height
  leafWidth: 0.32, // leaf width compared to its length
  leafEvery: 3, // a leaf every N rows
  leafUp: 0.45, // leaf angle up (0 = flat out, 1 = steep); more at the top
  // red
  redColor: '#d0644f',
  redTip: '#ffa07e',
  redHeight: 1,
  redStems: 5,
  redLeaf: 0.075,
  redLeafWidth: 0.32,
  redLeafEvery: 3,
  redLeafUp: 0.45,
  redBright: 1, // brightness of the red plants (x the plant brightness)
  redGlow: 1, // glow of the red plants (x the plant glow; above 1 = extra strong)
  // dark navy (back of the middle)
  navyColor: '#24407f',
  navyTip: '#5577c8',
  navyHeight: 1,
  navyStems: 4,
  navyLeaf: 0.11,
  navyLeafWidth: 0.32,
  navyLeafEvery: 3,
  navyLeafUp: 0.45,
  navyBright: 1, // brightness of the dark navy plants (x the plant brightness)
  navyGlow: 1, // glow of the dark navy plants (x the plant glow; above 1 = extra strong)
  // all plants
  plantBright: 1.1,
  plantCover: 1, // plant letters in front of stones / wood hide the stone letter behind (0 = mix)
  plantGlow: 6, // soft glow around the plant letters (px, 0 = off)
  plantSpread: 1, // how wide one plant is
  flutter: 0.6, // leaves move a little in the water
  leafLetters: '~=-:', // inside the leaf
  leafTips: 'oe', // leaf edge
  branches: 0.5, // chance of a side branch per stem
  sway: 0.6, // how much the plants move with the water
  swaySpeed: 0.5,
  // ---- sea anemone ----
  anemBase: '#4a2296', // deep colour at the root of the tentacles + the body
  anemMid: '#9b5cf0', // middle of the tentacles
  anemTip: '#ffa6e8', // bright tips
  anemDot: '#ffd2f4', // the rising light dots
  anemBright: 1.1,
  anemGlow: 8, // soft glow (px, like the plants; 0 = off)
  anemTentacles: 46, // how many tentacles
  anemLength: 1, // tentacle length (1 = as placed)
  anemThick: 1.8, // tentacle thickness
  anemFan: 1, // how far the tentacles open to the sides
  anemWave: 1.3, // how much the tentacles wave
  anemSpeed: 0.7, // wave speed
  anemPulse: 0.8, // light running up the tentacles (0 = none)
  anemPulseSpeed: 1.2,
  anemLetters: '=~+:', // inside a tentacle
  anemEdge: 'oc', // tentacle edge
  anemTips: '@Oo', // bulb at the tip
  anemDots: 30, // how many light dots float up at once
  anemDotRise: 0.6, // how high they go (part of the anemone height)
  anemDotLife: 4, // seconds one dot lives
  anemDotLetters: ".'*+o", // small -> big
  // ---- coral (same palette + light as the plants; bright red + white was too loud, user 2026-12-23) ----
  coralDark: '#8c4146', // shadow side
  coralColor: '#c45a5c',
  coralLight: '#de837c', // lit side
  coralTip: '#edb0a2', // branch tips + polyps
  coralTipShade: '#b97670', // tips in the shadow
  coralBright: 1.35,
  coralGlow: 5, // soft glow (px, like the plants; 0 = off)
  coralHeight: 1, // 1 = as placed
  coralBranches: 34, // how many side branches it tries to grow
  coralGap: 0.07, // free water between branches (part of the height)
  coralThick: 0.8, // branch thickness
  coralFan: 1, // how far it opens to the sides
  coralWhite: 0.16, // how much of each branch end has the light tip colour
  coralPolyps: 0.3, // small light polyps along the branches (0 = none)
  coralVary: 1, // tank seeds: how different the corals are (0 = all like the standard one)
  coralSway: 0.5, // it is stiff: only the upper branches move a little
  coralLetters: ':-=~', // inside a branch, dark -> bright (like the leaves)
  coralTipLetters: 'oe', // branch edges + tips (like the leaf edges)
  coralPolypLetters: "'*+", // closed -> open
  // ---- fish vs decor ----
  plantPush: 1, // plants / anemone bend away from a fish passing through (0 = off)
  pushReach: 1, // how close a fish must be (1 = about its own size)
  pushSpring: 1, // how fast they swing back (spring)
  // ---- wave (double-click in the tank): a ring runs out from the spot ----
  wavePlants: 2, // how hard the wave bends the plants (0 = off)
  waveSpeed: 0.55, // how fast the ring runs out (tank heights per second)
  waveLength: 0.3, // ring width (tank heights): wider = slower, softer sway
  waveLife: 1.3, // seconds until the wave is ~1/3 as strong (it keeps fading)
  waveReach: 0.45, // distance (tank heights) where it is half as strong
  fleeSpeed: 5, // fish near the spot dart away: extra speed (x normal)
  fleeTime: 1.8, // seconds a close fish keeps fleeing (fades out)
  loudRange: 2.2, // waves from a loud voice (from the left) reach this much farther + live longer
  waveShow: 0.45, // how bright the visible rings are (0 = invisible wave)
  waveRings: 3, // thin rings travelling together (like a sound wave)
  waveGap: 3.5, // space between those rings (letter sizes)
  waveFont: 5, // letter size of the rings
  waveColor: '#4f9fc8', // ring colour (dim parts)
  waveLight: '#cdeeff', // ring colour (bright parts, top of the ring)
  waveFlash: '#e6f6ff', // flashing letters
  waveGlow: 4, // soft glow (px, 0 = off)
  waveWobble: 0.02, // how wavy the ring line is (part of the ring width)
  // ---- driftwood ----
  woodColor: '#a87d55',
  woodEdge: '#e2bd8c', // lit top edge
  woodBright: 1.3,
  woodLetters: '.:;+*x%#', // dark -> bright (no direction, same look along the whole log)
  woodThick: 1, // thickness
  woodMoss: 0.55, // moss on the upper side (0 = none)
  // ---- moss (floor carpet) ----
  mossColor: '#6cbb44',
  mossTip: '#bdf47c',
  mossLetters: 'o8oO&%o',
  mossBright: 1.2,
  mossHeight: 0.35, // height compared to the width
  mossGaps: 0.06,
  // tank seed (decorSeed.ts): 0 = standard layout (aquarium-v1); other numbers = a new tank
  layoutSeed: 0,
  layoutOpen: 0.2, // half width of the open water in the middle (no big stones there)
  layoutPlants: 1, // more / fewer plants (x)
  layoutStones: 1, // more / fewer stones (x)
  layoutMoss: 1, // more / fewer moss patches (x)
  layoutCorals: 1, // more / fewer corals (x)
  layoutSizeVary: 0.18, // objects bigger / smaller than the recipe (+-)
  layoutSprigs: 1, // short single plants (1–3 stems) scattered front to back + between stones (x)
  // colours per tank seed (seed 0 = no change); each family (stones, green / red / navy plants,
  // moss, wood, anemone) shifts as one, so base + tips keep matching
  colorVary: 1, // 0 = standard colours for every seed
  colorHue: 16, // hue slide (degrees, max); red plants x1.8, wood x0.6
  colorSat: 0.22, // colour strength (+- part)
  colorLight: 0.07, // brightness (+-)
  stoneTint: 0.09, // stones: warm or cool tint (max colour strength)
  // inside one seed every plant has its own tone around its family colour (small differences)
  toneHue: 7, // degrees (+-)
  toneSat: 0.12, // colour strength (+- part)
  toneLight: 0.04, // brightness (+-)
  plantPale: 0.05, // plants + moss: how much weaker than the standard colour they may get (0 = never paler)
}
applyFinal(DECOR, 'decor')

export type DecorKind = 'stone' | 'plant' | 'red' | 'navy' | 'moss' | 'wood' | 'anemone' | 'coral'
/** One object. u = across the tank (0 left .. 1 right), t = depth (0 front glass ..
 *  1 back wall), size = width (stone / moss), height (plants) or length (wood) as part
 *  of the tank. Wood: u, t = the low end on the floor; flip = rises to the right. */
export type WoodStyle = 'rise' | 'lying' | 'arch'
/** coral shapes: open fan, low dense bush, tall antlers */
export type CoralStyle = 'fan' | 'bush' | 'antler'
export type DecorItem = {
  kind: DecorKind; u: number; t: number; size: number; seed: number; flip?: boolean
  /** wood only: shape made from the seed (decorSeed.ts). Missing = the standard log (aquarium-v1). */
  wood?: WoodStyle
  /** coral only: shape type (seed tanks; thickness etc. then also vary). Missing = the standard shape. */
  coral?: CoralStyle
  /** plants only: own tone 0..TONES-1 around the family colour (seed tanks). Missing / 0 = family colour. */
  tone?: number
  /** plants only: exact number of stems (seed sprigs: 1–3). Missing = the usual count. */
  stems?: number
}

// layout like the concept art: tall plants at the sides, red ones inside them,
// stones low on the left and right, moss at the front, open water in the middle for the fish
export const DECOR_ITEMS: DecorItem[] = [
  // back row
  { kind: 'plant', u: 0.36, t: 0.92, size: 0.3, seed: 21 },
  { kind: 'plant', u: 0.63, t: 0.88, size: 0.34, seed: 22 },
  // dark navy plants at the back of the middle (user, 2026-11-29)
  { kind: 'navy', u: 0.46, t: 0.96, size: 0.42, seed: 71 },
  { kind: 'navy', u: 0.54, t: 0.93, size: 0.36, seed: 72 },
  { kind: 'navy', u: 0.5, t: 0.98, size: 0.3, seed: 73 },
  { kind: 'red', u: 0.24, t: 0.78, size: 0.42, seed: 31 },
  { kind: 'red', u: 0.76, t: 0.72, size: 0.36, seed: 32 },
  // sides (tall)
  { kind: 'plant', u: 0.15, t: 0.62, size: 0.58, seed: 11 },
  { kind: 'plant', u: 0.85, t: 0.6, size: 0.62, seed: 12 },
  { kind: 'plant', u: 0.05, t: 0.35, size: 0.78, seed: 13 },
  { kind: 'plant', u: 0.94, t: 0.38, size: 0.76, seed: 14 },
  // stones
  { kind: 'stone', u: 0.22, t: 0.42, size: 0.2, seed: 41 },
  { kind: 'stone', u: 0.74, t: 0.32, size: 0.22, seed: 42 },
  { kind: 'stone', u: 0.33, t: 0.16, size: 0.12, seed: 43 },
  { kind: 'stone', u: 0.6, t: 0.1, size: 0.1, seed: 44 },
  { kind: 'stone', u: 0.87, t: 0.14, size: 0.09, seed: 45 },
  // driftwood: low end on the floor in the middle, rising to the upper left (over the left stone)
  { kind: 'wood', u: 0.47, t: 0.26, size: 0.4, seed: 61 },
  // sea anemone between the big right stone and the small one (user, 2026-12-03)
  { kind: 'anemone', u: 0.86, t: 0.24, size: 0.32, seed: 81 },
  // corals (user, 2026-12-23): against the left glass, a big one and a small one in front of it
  { kind: 'coral', u: 0.085, t: 0.2, size: 0.4, seed: 91 },
  { kind: 'coral', u: 0.185, t: 0.1, size: 0.2, seed: 92 },
  // small plant in the middle front
  { kind: 'plant', u: 0.48, t: 0.2, size: 0.22, seed: 15 },
  // moss at the front
  { kind: 'moss', u: 0.1, t: 0.05, size: 0.2, seed: 51 },
  { kind: 'moss', u: 0.4, t: 0.06, size: 0.16, seed: 52 },
  { kind: 'moss', u: 0.67, t: 0.04, size: 0.18, seed: 53 },
  { kind: 'moss', u: 0.92, t: 0.07, size: 0.14, seed: 54 },
  // moss at the feet of the big stones
  { kind: 'moss', u: 0.3, t: 0.3, size: 0.12, seed: 55 },
  { kind: 'moss', u: 0.64, t: 0.22, size: 0.12, seed: 56 },
]

// colour layers (the tank view adds its own offset)
export const D_STONE = 0, D_EDGE = 1, D_PLANT = 2, D_TIP = 3, D_RED = 4, D_RED_TIP = 5, D_MOSS = 6, D_MOSS_TIP = 7, D_WOOD = 8, D_WOOD_EDGE = 9, D_MOSS_LIT = 10, D_NAVY = 11, D_NAVY_TIP = 12,
  D_ANEM = 13, D_ANEM_MID = 14, D_ANEM_TIP = 15, D_ANEM_DOT = 16,
  D_CORAL_DARK = 17, D_CORAL = 18, D_CORAL_LIT = 19, D_CORAL_TIP = 20, D_CORAL_TIP_SHADE = 21
/** plant tones: after the 22 normal layers come (TONES - 1) copies of the plant layers, each a
 *  little different. Layer of tone v (1..) of plant layer j = TONE_BASE + (v - 1) * 6 + j. */
export const TONES = 6
const TONE_LAYERS = [D_PLANT, D_TIP, D_RED, D_RED_TIP, D_NAVY, D_NAVY_TIP]
const TONE_BASE = D_CORAL_TIP_SHADE + 1
/** the layer to draw plant layer `layer` in, for this plant's tone */
export const toneLayer = (layer: number, tone = 0) =>
  tone > 0 ? TONE_BASE + (tone - 1) * TONE_LAYERS.length + TONE_LAYERS.indexOf(layer) : layer

/** colours per layer (order = the D_* numbers, then the plant tones). tankSeed 0 = the standard colours. */
export const decorColors = (tankSeed = 0) => {
  const S = DECOR
  const c = [S.stoneColor, S.stoneEdge, S.plantColor, S.plantTip, S.redColor, S.redTip, S.mossColor, S.mossTip, S.woodColor, S.woodEdge, S.mossLit, S.navyColor, S.navyTip, S.anemBase, S.anemMid, S.anemTip, S.anemDot,
    S.coralDark, S.coralColor, S.coralLight, S.coralTip, S.coralTipShade]
  const fam = tankSeed && S.colorVary > 0 ? seedColors(c, tankSeed) : c
  return withTones(fam, tankSeed)
}

// ---- colours from the tank seed
function hexToHsl(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16)
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
  if (mx === mn) return [0, 0, l]
  const d = mx - mn
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}
function hslToHex(h: number, s: number, l: number) {
  h = ((h % 360) + 360) % 360
  s = clamp01(s)
  l = clamp01(l)
  const k = (n: number) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))))
  return '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')
}
/** colour families: layer numbers that shift together + how far their hue may slide */
const FAMILIES: { layers: number[]; hue: number; stone?: boolean }[] = [
  { layers: [D_STONE, D_EDGE], hue: 0, stone: true },
  { layers: [D_PLANT, D_TIP], hue: 1 },
  { layers: [D_RED, D_RED_TIP], hue: 1.8 },
  { layers: [D_MOSS, D_MOSS_TIP, D_MOSS_LIT], hue: 1 },
  { layers: [D_WOOD, D_WOOD_EDGE], hue: 0.6 },
  { layers: [D_NAVY, D_NAVY_TIP], hue: 1.2 },
  { layers: [D_ANEM, D_ANEM_MID, D_ANEM_TIP, D_ANEM_DOT], hue: 1.5 },
  { layers: [D_CORAL_DARK, D_CORAL, D_CORAL_LIT, D_CORAL_TIP, D_CORAL_TIP_SHADE], hue: 1.4 },
]
/** add the plant tone layers: each tone = the family colour, shifted a little (body + tip together) */
let toneKey = ''
let toneOut: string[] = []
function withTones(fam: string[], tankSeed: number): string[] {
  const S = DECOR
  const std = decorColors0()
  const key = [tankSeed, S.toneHue, S.toneSat, S.toneLight, S.plantPale, ...fam].join('|')
  if (key === toneKey) return toneOut
  const out = fam.slice(0, TONE_BASE)
  for (let v = 1; v < TONES; v++) {
    const rnd = rng(tankSeed * 7177 + v * 131 + 5)
    const pm = () => rnd() * 2 - 1
    for (let j = 0; j < TONE_LAYERS.length; j += 2) {
      // one shift per (tone, plant kind), the same for body (j) + tip (j + 1)
      const dh = pm() * S.toneHue, ds = pm() * S.toneSat, dl = pm() * S.toneLight
      for (const i of [TONE_LAYERS[j], TONE_LAYERS[j + 1]]) {
        const [h, s, l] = hexToHsl(fam[i])
        out.push(hslToHex(h + dh, notPale(i, hexToHsl(std[i])[1], s * (1 + ds)), l + dl))
      }
    }
  }
  toneKey = key
  toneOut = out
  return out
}

/** plants + moss must not look washed out: never much weaker colour than the standard (`std`) */
const PALE_GUARD = new Set([D_PLANT, D_TIP, D_RED, D_RED_TIP, D_NAVY, D_NAVY_TIP, D_MOSS, D_MOSS_TIP, D_MOSS_LIT])
const notPale = (layer: number, std: number, s: number) => (PALE_GUARD.has(layer) ? Math.max(s, std * (1 - DECOR.plantPale)) : s)
/** the standard colours (no seed) */
const decorColors0 = () => {
  const S = DECOR
  return [S.stoneColor, S.stoneEdge, S.plantColor, S.plantTip, S.redColor, S.redTip, S.mossColor, S.mossTip, S.woodColor, S.woodEdge, S.mossLit, S.navyColor, S.navyTip, S.anemBase, S.anemMid, S.anemTip, S.anemDot,
    S.coralDark, S.coralColor, S.coralLight, S.coralTip, S.coralTipShade]
}

let colKey = ''
let colOut: string[] = []
function seedColors(base: string[], tankSeed: number): string[] {
  const S = DECOR
  const key = [tankSeed, S.colorVary, S.colorHue, S.colorSat, S.colorLight, S.stoneTint, S.plantPale, ...base].join('|')
  if (key === colKey) return colOut
  const rnd = rng(tankSeed * 6151 + 29)
  const pm = () => rnd() * 2 - 1
  const v = S.colorVary
  const out = base.slice()
  for (const f of FAMILIES) {
    const dh = pm() * S.colorHue * f.hue * v, ds = pm() * S.colorSat * v, dl = pm() * S.colorLight * v
    // stones: a light warm (brown) or cool (blue-green) tint instead of a hue slide
    const tintH = rnd() < 0.5 ? 30 + pm() * 15 : 190 + pm() * 25, tintS = rnd() * S.stoneTint * v
    for (const i of f.layers) {
      const [h, s, l] = hexToHsl(base[i])
      out[i] = f.stone
        ? hslToHex(s < tintS ? tintH : h, Math.max(s, tintS * (1 - l * 0.6)), l + dl)
        : hslToHex(h + dh, notPale(i, s, s * (1 + ds)), l + dl)
    }
  }
  colKey = key
  colOut = out
  return out
}
/** glow (px) per decor layer: plants and the lit moss line glow softly */
export const decorGlow = () => {
  const g = DECOR.plantGlow
  const a = DECOR.anemGlow
  const co = DECOR.coralGlow
  const r = g * DECOR.redGlow, n = g * DECOR.navyGlow
  const base = [0, 0, g * 0.6, g, r * 0.6, r, 0, g * 0.5, 0, 0, DECOR.mossGlow, n * 0.6, n, a * 0.6, a * 0.8, a, a, co * 0.4, co * 0.8, co, co, co * 0.6]
  for (let v = 1; v < TONES; v++) for (const j of TONE_LAYERS) base.push(base[j]) // tones glow like their plant
  return base
}

/** What the tank view gives us to draw into. */
export type DecorGrid = {
  cols: number; rows: number; cellW: number; lineH: number // main grid (small letters)
  fCols: number; fRows: number; fCellW: number; fLineH: number // pebble grid (big letters)
  L: number; R: number; TOP: number; FLOOR_Y: number; BOT: number
  proj: (X: number, Y: number, t: number) => { x: number; y: number; s: number }
  /** main cell is inside the tank (water or floor, not the surface) */
  inside: (i: number) => boolean
  /** main grid; solid = hides what is behind (also when it is dark) */
  put: (i: number, layer: number, b: number, code: number, solid?: boolean) => void
  /** pebble grid */
  putF: (i: number, layer: number, b: number, code: number) => void
  /** a letter at an exact spot (moving plants: no jumping from cell to cell) */
  putAt: (x: number, y: number, layer: number, b: number, code: number) => void
  /** depth (t) of the object being drawn now (plants behind a stone stay hidden) */
  depth: number
  caustic: (u: number, t: number, time: number) => number
  /** fish in the tank (front-glass px X / Y, depth t 0..1, radius px): plants bend away */
  fish: FishNear[]
}
/** a fish as the decor sees it: X, Y on the front-glass plane (px), t = depth 0..1, r = radius (px).
 *  With `w` it is not a fish but a WAVE started at X / Y, `w` seconds ago (double-click or a
 *  loud voice), `p` = its strength (1 = normal), `g` = range (x reach and life, 1 = normal). */
export type FishNear = { X: number; Y: number; t: number; r: number; w?: number; p?: number; g?: number }

/** How strong a wave of age `age` is at distance `d` (px); `Ht` = tank height px.
 *  Fades with time and with distance. Shared by the plants and the fish. */
export function waveAmp(age: number, d: number, Ht: number, range = 1) {
  const S = DECOR
  return Math.exp(-age / Math.max(0.05, S.waveLife * range)) / (1 + d / Math.max(1, S.waveReach * range * Ht))
}
/** the ring's radius (px) after `age` seconds */
export const waveRadius = (age: number, Ht: number) => DECOR.waveSpeed * Ht * age

/** the waves' push at a point: the ring front pushes the plant outwards, behind it the
 *  plant swings back and forth a few times, smaller and smaller */
function wavePush(g: DecorGrid, it: DecorItem, X: number, Y: number) {
  const S = DECOR
  if (S.wavePlants <= 0) return 0
  const Ht = Math.max(1, g.FLOOR_Y - g.TOP)
  let goal = 0
  for (const f of g.fish) {
    if (f.w === undefined) continue
    const dx = X - f.X, dy = Y - f.Y
    const d = Math.hypot(dx, dy)
    const s = (waveRadius(f.w, Ht) - d) / Math.max(1, S.waveLength * Ht) // >0 = the ring has passed
    if (s < -1.5 || s > 5) continue
    const shape = s < 0 ? Math.exp(-4 * s * s) : Math.cos(Math.PI * s) * Math.exp(-0.9 * s)
    const side = dx / Math.max(d, 0.08 * Ht) // plants right under / over the spot bend less
    goal += side * shape * waveAmp(f.w, d, Ht, f.g ?? 1) * (f.p ?? 1) * (1 - 0.4 * it.t) * S.wavePlants
  }
  return goal
}

/** Plants / anemone bend away from fish, EVERY PART ON ITS OWN: each stem, each leaf, each
 *  tentacle has its own spring (push -1..1: moves smoothly, overshoots a little, swings back
 *  after the fish has gone) with its own stiffness, so they all go their own way.
 *  Kept per object + part key; works in the worker too. */
type Spring = { g: number; p: number; v: number; last: number }
/** REEL MAKER ONLY (marketing/): when `on` is set, every push + spring is reported (the app
 *  never sets it = no cost). X / Y = the part's point (front-glass px), rx / ry = its reach. */
export type ProbeEntry = { part: 'stem' | 'leaf' | 'tent'; key: number; X: number; Y: number; rx: number; ry: number; goal: number; p: number; v: number }
export const decorProbe: { on: ((e: ProbeEntry) => void) | null } = { on: null }
let probeAt = { X: 0, Y: 0, rx: 0, ry: 0 } // the point of the last fishPush (for the probe)
const springs = new WeakMap<DecorItem, Map<number, Spring>>()
/** how hard the fish push at a point (front-glass px X / Y), away from them: -1..1.
 *  rx / ry = how far the push reaches from that point (without the fish size) */
function fishPush(g: DecorGrid, it: DecorItem, X: number, Y: number, rx: number, ry: number) {
  const S = DECOR
  if (decorProbe.on) probeAt = { X, Y, rx, ry }
  if (S.plantPush <= 0 || !g.fish.length) return 0
  let goal = wavePush(g, it, X, Y)
  const zr = 0.12 * S.pushReach
  for (const f of g.fish) {
    if (f.w !== undefined) continue // a wave, not a fish
    const dz = Math.abs(f.t - it.t)
    if (dz > zr) continue
    const ax = (rx + f.r * 1.2) * S.pushReach, ay = (ry + f.r) * S.pushReach
    const dx = X - f.X, dy = Y - f.Y
    const d = Math.hypot(dx / ax, dy / ay)
    if (d >= 1) continue
    // smooth falloff (smoothstep): the push grows and fades softly, no sudden start
    const w = 1 - d, wz = 1 - dz / zr
    goal += (dx >= 0 ? 1 : -1) * w * w * (3 - 2 * w) * wz * wz * (3 - 2 * wz) // away from the fish
  }
  return Math.max(-1, Math.min(1, goal))
}
/** the spring of one part (key) of an object: follows `goal`; `stiff` = this part's own speed */
function spring(it: DecorItem, key: number, time: number, goal: number, stiff: number, part: ProbeEntry['part'] = 'stem') {
  const S = DECOR
  let m = springs.get(it)
  if (!m) springs.set(it, (m = new Map()))
  let st = m.get(key)
  if (!st) m.set(key, (st = { g: 0, p: 0, v: 0, last: time }))
  const dt = Math.min(0.1, Math.max(0, time - st.last))
  st.last = time
  if (goal === 0 && Math.abs(st.g) < 1e-4 && Math.abs(st.p) < 1e-4 && Math.abs(st.v) < 1e-4) {
    decorProbe.on?.({ part, key, ...probeAt, goal: 0, p: 0, v: 0 })
    return 0 // at rest
  }
  // ease in / ease out, like water: 1) the goal itself glides (no jumps), 2) a critically
  // damped spring follows it: starts with no speed, slows down at the end, no bouncing
  const sp = S.pushSpring * stiff
  st.g += (goal - st.g) * (1 - Math.exp(-dt * 2.5 * sp))
  const kS = 9 * sp, damp = 2 * Math.sqrt(kS)
  // small steps keep it smooth at low frame rates
  const n = Math.max(1, Math.ceil(dt / (1 / 120)))
  for (let i = 0; i < n; i++) {
    const h = dt / n
    st.v += ((st.g - st.p) * kS - st.v * damp) * h
    st.p += st.v * h
  }
  decorProbe.on?.({ part, key, ...probeAt, goal, p: st.p, v: st.v })
  return st.p * S.plantPush
}

const hash = (a: number, b: number, k = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453
  return s - Math.floor(s)
}
function rng(seed: number) {
  let a = seed >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
/** smooth noise 0..1 (soft blobs, for moss patches) */
const noise2 = (x: number, y: number, k: number) => {
  const xi = Math.floor(x), yi = Math.floor(y)
  const fx = x - xi, fy = y - yi
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const a = hash(xi, yi, k), b = hash(xi + 1, yi, k), c = hash(xi, yi + 1, k), d = hash(xi + 1, yi + 1, k)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}
/** a top moss spot: dark moss most of the time, now and then it lights up and glows.
 *  Returns [layer, brightness]. h1, h2 = this spot's own random numbers (0..1). */
const mossSpot = (h1: number, h2: number, time: number, base: number): [number, number] => {
  const S = DECOR
  if (h2 < S.mossTwinkle) {
    const w = Math.max(0, Math.sin(time * S.twinkleSpeed * (0.6 + 0.8 * h1) + h1 * 40 + h2 * 17))
    const tw = w * w * w // flashes, longer dark time
    if (tw > 0.1) return [D_MOSS_LIT, Math.min(1, S.mossLitBright * (0.45 + 0.55 * tw))]
  }
  return [D_MOSS_TIP, base]
}
const letterAt = (set: string, b: number) => set.charCodeAt(Math.min(set.length - 1, Math.floor(clamp01(b) * set.length)))

const shown = (it: DecorItem) => {
  const S = DECOR
  if (it.kind === 'stone') return S.showStones
  if (it.kind === 'plant') return S.showPlants
  if (it.kind === 'red') return S.showRed
  if (it.kind === 'navy') return S.showNavy
  if (it.kind === 'wood') return S.showWood
  if (it.kind === 'anemone') return S.showAnemone
  if (it.kind === 'coral') return S.showCoral
  return S.showMoss
}

/** Draw the objects, far ones first (near ones cover them).
 *  'still' = stones + moss (drawn with the water), 'plants' = the moving plants (own, faster pass). */
export function paintDecor(g: DecorGrid, items: DecorItem[], time: number, which: 'still' | 'plants') {
  const isPlant = (it: DecorItem) => it.kind === 'plant' || it.kind === 'red' || it.kind === 'navy' || it.kind === 'anemone' || it.kind === 'coral'
  const list = items.filter((it) => shown(it) && isPlant(it) === (which === 'plants')).sort((p, q) => q.t - p.t)
  for (const it of list) {
    g.depth = it.t
    if (it.kind === 'stone') stone(g, it, time)
    else if (it.kind === 'moss') moss(g, it, time)
    else if (it.kind === 'wood') wood(g, it, time)
    else if (it.kind === 'anemone') anemone(g, it, time)
    else if (it.kind === 'coral') coral(g, it, time)
    else plant(g, it, time, it.kind)
  }
}

// ---------------------------------------------------------------- stone
function stone(g: DecorGrid, it: DecorItem, time: number) {
  const S = DECOR
  const tw = g.R - g.L
  const p = g.proj(g.L + it.u * tw, g.FLOOR_Y, it.t)
  const rnd = rng(it.seed * 7919 + 3)
  const rx = (it.size * tw * p.s) / 2
  const ry = rx * (0.75 + rnd() * 0.35) // taller, rounder stones
  const skew = (rnd() - 0.5) * 0.5 // top leans a bit left / right
  const sd = rnd() * 100
  const df = 1 - S.backDim * it.t
  const ramp = S.stoneLetters || '#'
  const lx = -0.5, ly = 0.75, lz = 0.45
  const ll = Math.hypot(lx, ly, lz)
  /** shape: 0 = middle .. 1 = outline, > 1 = outside */
  const shape = (c: number, r: number) => {
    const ny = (p.y - (r + 0.5) * g.lineH) / ry
    if (ny < -0.08) return 2 // a bit sunk into the gravel
    const yy = Math.max(0, ny)
    const nx = ((c + 0.5) * g.cellW - p.x) / rx - skew * yy
    const ang = Math.atan2(yy, nx)
    const lump = 1 + S.stoneLumps * (Math.sin(ang * 3 + sd) * 0.6 + Math.sin(ang * 7 + sd * 2) * 0.4)
    return Math.pow(Math.pow(Math.abs(nx), 2.3) + Math.pow(yy, 2.3), 1 / 2.3) / lump
  }
  const c0 = Math.max(0, Math.floor((p.x - rx * 1.4) / g.cellW)), c1 = Math.min(g.cols, Math.ceil((p.x + rx * 1.4) / g.cellW))
  const r0 = Math.max(0, Math.floor((p.y - ry * 1.3) / g.lineH)), r1 = Math.min(g.rows, Math.ceil((p.y + g.lineH) / g.lineH))
  for (let r = r0; r < r1; r++)
    for (let c = c0; c < c1; c++) {
      const i = r * g.cols + c
      if (!g.inside(i)) continue
      const d = shape(c, r)
      if (d > 1) continue
      const ny = (p.y - (r + 0.5) * g.lineH) / ry
      const yy = Math.max(0, ny)
      const nx = ((c + 0.5) * g.cellW - p.x) / rx - skew * yy
      const nz = Math.sqrt(Math.max(0, 1 - d * d))
      const lam = Math.max(0, (nx * lx + yy * ly + nz * lz) / ll) * S.stoneLight
      // moss on the top: soft uneven patches, more where the stone faces up and the light comes from
      const facesUp = yy - 0.15 * nx
      if (S.stoneMoss > 0 && facesUp > 0.35) {
        // big soft patches (few, whole pieces), no holes inside them
        const patch = noise2(((c + 0.5) * g.cellW) / (g.cellW * 16), ((r + 0.5) * g.lineH) / (g.lineH * 6), sd)
        const need = 1 - S.stoneMoss * clamp01((facesUp - 0.35) * 2.2)
        if (patch > need) {
          const set = S.mossLetters || 'o'
          const top = shape(c, r - 1) > 1 // top spots: some of them light up now and then
          const mb = S.mossBright * S.stoneMossDark * df * (0.55 + 0.45 * clamp01(lam))
          const code = set.charCodeAt(Math.floor(hash(c, r, sd + 4) * set.length))
          if (top) {
            const [layer, b] = mossSpot(hash(c, r, sd + 6), hash(c, r, sd + 7), time, mb)
            g.put(i, layer, layer === D_MOSS_LIT ? b * df : b, code, true)
          } else g.put(i, D_MOSS, mb * 0.85, code, true)
          continue
        }
      }
      // outline = one letter thick: a cell with the outside right above / left / right of it
      if (ny > 0.03 && (shape(c, r - 1) > 1 || shape(c - 1, r) > 1 || shape(c + 1, r) > 1)) {
        // bright rim (brighter where the light hits)
        const b = S.stoneRim * (0.35 - 0.2 * S.stoneVolume + (0.65 + 0.2 * S.stoneVolume) * clamp01(lam)) * df
        g.put(i, D_EDGE, b, letterAt(ramp, 0.55 + 0.45 * b), true)
        continue
      }
      const grain = (hash(c, r, sd) - 0.5) * S.stoneGrain
      // volume: stronger light/dark split, a dark shadow side, a soft glow from the floor
      // on the lower right, and a thin light line just inside the lit edge
      const vol = S.stoneVolume
      const shade = Math.pow(clamp01(lam), 1 + 0.6 * vol)
      let b = S.stoneBright * (0.42 - 0.3 * vol + (0.6 + 0.5 * vol) * shade + grain) * (0.6 + 0.4 * nz)
      const shadowSide = clamp01(-(nx * lx + yy * ly) / 1.1) // faces away from the light
      b -= S.stoneShadow * shadowSide * (0.35 + 0.65 * d)
      b += S.stoneBounce * shadowSide * clamp01((d - 0.7) * 3.3) * 0.5
      const band = Math.exp(-Math.pow((d - 0.78) / 0.09, 2)) // narrow ring near the edge
      b += S.stoneLine * band * clamp01(lam * 1.5 - 0.15)
      // bright ridge: a wavy light line across the upper face, rising to the right, with a short branch
      if (S.stoneRidge > 0) {
        const th = Math.max(0.06, (g.lineH * 0.9) / ry) // about one letter thick
        const curve = 0.42 + 0.22 * nx + 0.07 * Math.sin(nx * 5 + sd)
        const along = clamp01(1 - Math.abs(nx - 0.1) / 0.85) // fades at both ends
        let ridge = Math.exp(-Math.pow((yy - curve) / th, 2)) * Math.pow(along, 0.6)
        // branch: starts at the line near nx 0.25 and goes up and right
        const bx = nx - 0.25
        if (bx > 0 && bx < 0.3) {
          const by = curve + bx * 1.5
          ridge = Math.max(ridge, Math.exp(-Math.pow((yy - by) / th, 2)) * (1 - bx / 0.3))
        }
        // glow: the same line again, 3x wider and soft, so the letters beside it light up too
        const th2 = th * 3
        let halo = Math.exp(-Math.pow((yy - curve) / th2, 2)) * Math.pow(along, 0.6)
        if (bx > 0 && bx < 0.3) halo = Math.max(halo, Math.exp(-Math.pow((yy - (curve + bx * 1.5)) / th2, 2)) * (1 - bx / 0.3))
        b += (S.stoneRidge * ridge + S.stoneRidgeGlow * halo) * clamp01(nz * 1.6)
      }
      const up = clamp01(yy * 1.6 - 0.4) * nz
      if (up > 0) b += g.caustic(it.u + nx * it.size * 0.5, it.t, time) * S.stoneCaustic * up
      b = clamp01(b) * df
      g.put(i, D_STONE, b, letterAt(ramp, b), true)
    }
}

// ---------------------------------------------------------------- plants
function plant(g: DecorGrid, it: DecorItem, time: number, kind: DecorKind) {
  const S = DECOR
  // this colour's own look
  const P = kind === 'red'
    ? { body: D_RED, tip: D_RED_TIP, height: S.redHeight, stems: S.redStems, leaf: S.redLeaf, width: S.redLeafWidth, every: S.redLeafEvery, up: S.redLeafUp, bright: S.redBright }
    : kind === 'navy'
      ? { body: D_NAVY, tip: D_NAVY_TIP, height: S.navyHeight, stems: S.navyStems, leaf: S.navyLeaf, width: S.navyLeafWidth, every: S.navyLeafEvery, up: S.navyLeafUp, bright: S.navyBright }
      : { body: D_PLANT, tip: D_TIP, height: S.plantHeight, stems: S.stems, leaf: S.leafSize, width: S.leafWidth, every: S.leafEvery, up: S.leafUp, bright: 1 }
  if (it.tone) {
    P.body = toneLayer(P.body, it.tone)
    P.tip = toneLayer(P.tip, it.tone)
  }
  const tw = g.R - g.L
  const X = g.L + it.u * tw
  const p = g.proj(X, g.FLOOR_Y, it.t)
  const topY = g.proj(X, g.TOP, it.t).y + g.lineH * 3 // stop under the water surface
  const H0 = it.size * P.height * (g.FLOOR_Y - g.TOP) * p.s
  if (H0 < g.lineH * 2) return
  const spread = H0 * 0.22 * S.plantSpread
  const rnd = rng(it.seed * 104729 + 11)
  const nStems = it.stems ?? Math.max(1, Math.round(P.stems * (0.7 + rnd() * 0.6)))
  const df = 1 - S.backDim * it.t
  const body = P.body
  const tipL = P.tip
  const leafLen = P.leaf * H0
  const leafSet = S.leafLetters || '-'
  const tipSet = S.leafTips || 'o'
  const every = Math.max(1, Math.round(P.every))
  const T = time * S.swaySpeed
  // slow water current: pushes the whole plant one way, then the other, never quite repeating
  const current = 0.6 * Math.sin(T * 0.37 + it.u * 2.1) + 0.4 * Math.sin(T * 0.23 + it.seed)
  const amp = S.sway * g.lineH * 3
  // screen px at this depth -> front-glass px (where the fish are given)
  const fX = (x: number) => X + (x - p.x) / p.s, fY = (y: number) => g.FLOOR_Y + (y - p.y) / p.s
  /** sideways push at height y: the current bends the stem, and a wave runs up it
   *  (the tip follows later than the bottom); ph = this stem's own small delay */
  // gusts: the current gets stronger and weaker now and then (slow, smooth noise)
  const gust = 0.55 + 0.9 * noise2(T * 0.09 + it.seed * 0.7, it.u * 3, 31)
  /** sideways push at height y: the current bends the stem, a wave runs up it (the tip
   *  follows later than the bottom) and a little smooth noise makes it never look like a
   *  machine. ph = this stem's own delay, fm = its own speed (stems are not in step) */
  const swayX = (y: number, ph: number, push = 0, fm = 1) => {
    const hh = clamp01((p.y - y) / H0)
    const Tw = T * fm
    const w = 0.5 * Math.sin(Tw - hh * 2.4 + ph) + 0.22 * Math.sin(Tw * 1.73 - hh * 3.3 + ph * 1.3)
      + 0.45 * (noise2(Tw * 0.55 + ph * 7, hh * 1.4, it.seed) - 0.5)
    return amp * Math.pow(hh, 1.6) * (0.8 * current * gust + w) + push * Math.pow(hh, 1.2)
  }

  /** one leaf: a pointed oval from (x0, y0) going out to `side`, tilted up by `ang`.
   *  Its letters sit on a small grid fixed to the leaf, so the leaf moves smoothly. */
  const leaf = (x0: number, y0: number, side: number, ang: number, _ang0: number, len: number, b0: number, top: boolean, sd: number) => {
    const dx = side * Math.cos(ang), dy = -Math.sin(ang) // along the leaf
    const px = -dy, py = dx // across the leaf
    const wid = len * P.width * 0.5
    const ex = dx * len, ey = dy * len
    const c0 = Math.floor((Math.min(0, ex) - wid) / g.cellW), c1 = Math.ceil((Math.max(0, ex) + wid) / g.cellW)
    const r0 = Math.floor((Math.min(0, ey) - wid) / g.lineH), r1 = Math.ceil((Math.max(0, ey) + wid) / g.lineH)
    const ribCode = Math.abs(dy) < 0.35 ? 45 /* - */ : dx * dy < 0 ? 47 /* / */ : 92 /* \ */
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        const rx = c * g.cellW, ry = r * g.lineH
        const a = (rx * dx + ry * dy) / len
        if (a < 0.05 || a > 1) continue
        const across = rx * px + ry * py
        const half = wid * Math.pow(Math.sin(Math.PI * a), 0.65)
        const rib = Math.abs(across) < g.lineH * 0.5 && a < 0.92
        if (Math.abs(across) > half && !rib) continue
        const rel = half > 0 ? Math.abs(across) / half : 0
        const upper = across * py < 0 // the side that faces up gets more light
        const x = x0 + rx, y = y0 + ry
        if (rel > 0.62) {
          // bright edge of the leaf
          g.putAt(x, y, upper || top ? tipL : body, b0 * (upper ? 1 : 0.75), tipSet.charCodeAt(Math.floor(hash(c, r, sd + 1) * tipSet.length)))
        } else if (rel < 0.3 && rib) {
          g.putAt(x, y, top ? tipL : body, b0 * 0.9, ribCode) // centre line
        } else {
          g.putAt(x, y, body, b0 * (upper ? 0.7 : 0.5), leafSet.charCodeAt(Math.floor(hash(c, r, sd + 2) * leafSet.length)))
        }
      }
  }

  /** own push of one stem: the fish near its middle bend it away (px at this depth) */
  const stemPush = (x0: number, y0: number, h: number, lean: number, sd: number) => {
    const mx = x0 + lean * h * 0.5, my = y0 - h * 0.5
    const goal = fishPush(g, it, fX(mx), fY(my), (g.cellW * 3 + leafLen) / p.s, (h * 0.55) / p.s)
    return spring(it, sd, time, goal, 0.6 + 0.8 * hash(sd, 9)) * h * 0.45
  }
  const stem = (x0: number, y0: number, h: number, lean: number, curve: number, sd: number, ph: number, push: number) => {
    const steps = Math.max(2, Math.ceil(h / g.lineH))
    const fm = 0.8 + 0.45 * hash(sd, 11) // this stem's own speed
    const base = swayX(y0, ph, push, fm)
    let prevX = x0
    let side = hash(sd, 1) < 0.5 ? -1 : 1
    for (let k = 0; k <= steps; k++) {
      const s = k / steps
      const yRest = y0 - s * h
      if (yRest < topY) break
      const off = swayX(yRest, ph, push, fm) - base
      // a bent stem keeps its length: the more it leans out, the lower its top
      const y = yRest + Math.min(s * h * 0.3, (off * off) / (2 * Math.max(g.lineH * 4, s * h)))
      const x = x0 + (lean * s + curve * s * s) * h + off
      const dx = x - prevX
      prevX = x
      const sCode = Math.abs(dx) < g.cellW * 0.45 ? 124 /* | */ : dx > 0 ? 47 /* / */ : 92 /* \ */
      const atTop = s > 0.78
      const b = S.plantBright * P.bright * df * (0.55 + 0.45 * s) * (0.88 + 0.12 * hash(k, sd, 2))
      g.putAt(x, y, atTop ? tipL : body, b * 0.85, sCode)
      // leaves at the nodes (alternate sides, sometimes a pair)
      if (k < 2 || (k + Math.floor(hash(sd, 5) * every)) % every) continue
      side = -side
      const both = hash(k, sd, 3) < 0.3
      const bend = dx / g.lineH // where the stem leans now
      for (const sg of both ? [-1, 1] : [side]) {
        const len = leafLen * (0.7 + 0.45 * hash(k, sd, 4 + sg)) * (1 - 0.35 * s)
        // leaves on the side the water pushes to lie flatter; each one flutters a bit
        // each leaf also has its own spring: the fish right next to it flick it aside
        const lk = sd * 1000 + k * 2 + (sg > 0 ? 1 : 0)
        const lGoal = fishPush(g, it, fX(x + sg * len * 0.5), fY(y), (len * 0.6) / p.s, (len * 0.5) / p.s)
        const lPush = spring(it, lk, time, lGoal, 0.8 + 1.4 * hash(lk, 3), 'leaf')
        const ang0 = 0.25 + P.up * (0.6 + 0.9 * s)
        // flutter: each leaf its own rhythm, smooth noise + a slow wave (never in step)
        const lf = 0.75 + 0.6 * hash(lk, 7)
        const flut = ((noise2(time * 0.9 * lf + lk * 0.37, k * 0.3, sd) - 0.5) * 0.24
          + Math.sin(time * 1.3 * lf + k * 0.9 + sd) * 0.06) * S.flutter
        const ang = ang0 - sg * bend * 0.6 - sg * lPush * 0.8 + flut
        leaf(x, y, sg, Math.max(0.05, Math.min(1.45, ang)), Math.max(0.05, Math.min(1.45, ang0)), len, b, atTop, sd * 31 + k * 2 + (sg > 0 ? 1 : 0))
      }
    }
  }

  // stems spread evenly left + right of the centre (in a shuffled order), a little jitter;
  // so the plant always stands on its own spot (pure random stems could all land on one side)
  const slots = Array.from({ length: nStems }, (_, k) => (nStems === 1 ? 0 : (k / (nStems - 1)) * 2 - 1))
  for (let k = slots.length - 1; k > 0; k--) {
    const j = Math.floor(rnd() * (k + 1))
    ;[slots[k], slots[j]] = [slots[j], slots[k]]
  }
  for (let k = 0; k < nStems; k++) {
    const x0 = p.x + (slots[k] * 0.8 + (rnd() - 0.5) * 0.3) * spread
    const h = H0 * (0.45 + 0.55 * rnd())
    const lean = ((x0 - p.x) / Math.max(1, spread)) * 0.15 + (rnd() - 0.5) * 0.12
    const curve = (rnd() - 0.5) * 0.25
    const sd = it.seed * 10 + k
    const hasBranch = rnd() < S.branches
    const at = 0.25 + rnd() * 0.35, bSide = rnd() < 0.5 ? -1 : 1, bh = 0.5 + rnd() * 0.3
    const ph = rnd() * 0.9 // stems move almost together, not exactly
    const push = stemPush(x0, p.y, h, lean, sd)
    stem(x0, p.y, h, lean, curve, sd, ph, push)
    if (hasBranch) {
      // side branch from a point on the stem, bending back up; it gets its own push on top
      const by = p.y - at * h
      const fmS = 0.8 + 0.45 * hash(sd, 11)
      const bx = x0 + (lean * at + curve * at * at) * h + swayX(by, ph, push, fmS) - swayX(p.y, ph, push, fmS)
      const bH = h * (1 - at) * bh
      stem(bx, by, bH, lean + bSide * 0.4, -bSide * 0.3, sd + 500, ph, stemPush(bx, by, bH, lean + bSide * 0.4, sd + 500))
    }
  }
}

// ---------------------------------------------------------------- sea anemone
// A short body on the floor, a ring of thick wavy tentacles on top (back ones first, then the
// body, then the front ones), light pulses running up to the bright tips, and light dots that
// float up and fade. Everything comes from `time` (no state), so it also works in the worker.
function anemone(g: DecorGrid, it: DecorItem, time: number) {
  const S = DECOR
  const tw = g.R - g.L
  const X = g.L + it.u * tw
  const p = g.proj(X, g.FLOOR_Y, it.t)
  const H0 = it.size * S.anemLength * (g.FLOOR_Y - g.TOP) * p.s
  if (H0 < g.lineH * 3) return
  const rnd = rng(it.seed * 15485863 + 7)
  const df = 1 - S.backDim * it.t
  const B = S.anemBright * df
  const R = H0 * 0.22 // radius of the tentacle ring
  const colH = H0 * 0.16 // body height (floor -> ring)
  const cx = p.x, cy = p.y - colH // centre of the ring
  const T = time * S.anemSpeed
  const current = 0.6 * Math.sin(T * 0.37 + it.u * 2.1) + 0.4 * Math.sin(T * 0.23 + it.seed)
  const inSet = S.anemLetters || '='
  const edgeSet = S.anemEdge || 'o'
  const tipSet = S.anemTips || 'O'
  const pick = (set: string, h: number) => set.charCodeAt(Math.floor(h * set.length) % set.length)
  const colour = (s: number, glow: number) => {
    const v = s + glow * 0.5
    return v > 0.82 ? D_ANEM_TIP : v > 0.4 ? D_ANEM_MID : D_ANEM
  }

  // tentacles: a ring of roots; each its own length, lean, wave delay
  const n = Math.max(3, Math.round(S.anemTentacles))
  // roots spread over the whole top disc (not only a ring) = a full mound of tentacles, like the
  // photos; the outer ones are shorter and open more to the side
  type Ten = { a: number; rr: number; len: number; ph: number; curl: number; sd: number }
  const tens: Ten[] = []
  for (let k = 0; k < n; k++) {
    const rr = Math.sqrt((k + 0.5) / n) * (0.85 + 0.15 * rnd())
    tens.push({ a: k * 2.39996 + (rnd() - 0.5) * 0.4, rr, len: H0 * (0.34 + 0.3 * (1 - rr * rr) + 0.16 * rnd()), ph: rnd() * 6.28, curl: (rnd() - 0.5) * 0.7, sd: it.seed * 100 + k })
  }

  const tentacle = (tn: Ten) => {
    const ca = Math.cos(tn.a), sa = Math.sin(tn.a)
    const x0 = cx + R * tn.rr * ca, y0 = cy + R * 0.28 * tn.rr * sa // disc seen a bit from above
    // start direction: up, opened to the side by where the root sits on the disc
    const open = ca * tn.rr * 1.2 * S.anemFan + tn.curl * 0.3
    // this tentacle's own push: a fish near its middle bends it away (own spring speed)
    const mx = x0 + Math.sin(open) * tn.len * 0.5, my = y0 - Math.cos(open) * tn.len * 0.5
    const goal = fishPush(g, it, X + (mx - p.x) / p.s, g.FLOOR_Y + (my - p.y) / p.s, (g.cellW * 2) / p.s, (tn.len * 0.5) / p.s)
    const push = spring(it, tn.sd, time, goal, 0.6 + 0.9 * hash(tn.sd, 5), 'tent') * 1.2
    const steps = Math.max(4, Math.ceil(tn.len / (g.lineH * 0.55)))
    const thick0 = g.cellW * 1.5 * S.anemThick
    let x = x0, y = y0, ang = open, px = x0, py = y0
    for (let k = 0; k <= steps; k++) {
      const s = k / steps
      // wave running up the tentacle + the slow current, more at the tip
      const w = Math.sin(T * 2 - s * 4.2 + tn.ph) * 0.55 + Math.sin(T * 1.3 - s * 2.6 + tn.ph * 1.7) * 0.3
      ang = open * (1 - 0.35 * s) + tn.curl * s + (w * 0.5 + current * 0.35) * S.anemWave * s + push * s
      if (k > 0) {
        const step = tn.len / steps
        x += Math.sin(ang) * step
        y -= Math.cos(ang) * step * (0.9 + 0.1 * Math.abs(Math.cos(ang)))
      }
      const dx = x - px, dy = y - py
      px = x; py = y
      // light running up toward the tip
      const pulse = S.anemPulse * Math.pow(Math.max(0, Math.sin(time * S.anemPulseSpeed * 2 - s * 5 + tn.ph * 3)), 6)
      const b = B * (0.45 + 0.45 * s + pulse * 0.6) * (0.9 + 0.1 * hash(k, tn.sd))
      const layer = colour(s, pulse)
      if (s > 0.9) {
        // round bulb at the tip (a small cluster of letters), a little flashing
        const fl = 0.85 + 0.15 * Math.sin(time * 3 + tn.ph * 5)
        const bb = Math.min(1, B * (0.9 + pulse) * fl)
        const rB = thick0 * 0.55
        for (let oy = -rB; oy <= rB + 0.01; oy += g.lineH * 0.8)
          for (let ox = -rB; ox <= rB + 0.01; ox += g.cellW * 0.9) {
            const q = (ox * ox) / (rB * rB + 1e-6) + (oy * oy) / (rB * rB + 1e-6)
            if (q > 1.05) continue
            g.putAt(x + ox, y + oy, q < 0.5 ? D_ANEM_TIP : D_ANEM_MID, bb * (q < 0.5 ? 1 : 0.8), pick(q < 0.5 ? tipSet : edgeSet, hash(tn.sd, ox, oy)))
          }
        if (s > 0.95) break
        continue
      }
      // thickness: wide at the root, thin near the tip; letters across it
      const half = (thick0 * (1 - 0.2 * s)) / 2 // tubes: almost the same thickness up to the bulb
      const len = Math.hypot(dx, dy) || 1
      const nx = -dy / len, ny = dx / len
      const core = Math.abs(dx) < Math.abs(dy) * 0.4 ? 124 /* | */ : dx * dy < 0 ? 47 /* / */ : 92 /* \ */
      for (let o = -half; o <= half + 0.01; o += g.cellW * 0.9) {
        const rel = half > 0 ? Math.abs(o) / half : 0
        const xx = x + nx * o, yy = y + ny * o
        if (rel > 0.6) g.putAt(xx, yy, layer, b * (o * nx < 0 ? 1 : 0.7), pick(edgeSet, hash(k, tn.sd, o)))
        else g.putAt(xx, yy, layer, b * 0.8, half < g.cellW * 0.6 ? core : pick(inSet, hash(k, tn.sd, 2 + o)))
      }
    }
  }

  // back tentacles (root on the far side of the ring) first
  const depthOf = (tn: Ten) => Math.sin(tn.a) * tn.rr
  const back = tens.filter((tn) => depthOf(tn) < 0).sort((a, b) => depthOf(a) - depthOf(b))
  const front = tens.filter((tn) => depthOf(tn) >= 0).sort((a, b) => depthOf(a) - depthOf(b))
  for (const tn of back) tentacle(tn)

  // body: a short soft column, a bit wider at the bottom, lit from the left
  const rows = Math.max(2, Math.ceil(colH / g.lineH) + 1)
  for (let r = 0; r <= rows; r++) {
    const y = p.y - (r / rows) * colH
    const wHalf = R * (1.15 - 0.15 * (r / rows))
    for (let xx = -wHalf; xx <= wHalf; xx += g.cellW) {
      const rel = Math.abs(xx) / wHalf
      const lit = 0.55 + 0.35 * (-xx / wHalf)
      const edge = rel > 0.82
      g.putAt(cx + xx, y, edge ? D_ANEM_MID : D_ANEM, B * lit * (edge ? 0.8 : 0.6), pick(edge ? edgeSet : inSet, hash(r, Math.round(xx), it.seed)))
    }
  }

  for (const tn of front) tentacle(tn)

  // light dots: start around the tentacle tips, float up with a little wobble, fade out
  const nd = Math.round(S.anemDots)
  const life = Math.max(0.5, S.anemDotLife)
  const dotSet = S.anemDotLetters || '.'
  for (let j = 0; j < nd; j++) {
    const off = hash(j, it.seed, 9)
    const tt = time / life + off
    const cyc = Math.floor(tt), ph = tt - cyc // ph: 0 = born .. 1 = gone
    const h1 = hash(j, cyc, it.seed), h2 = hash(cyc, j, it.seed + 3)
    const sx = cx + (h1 - 0.5) * 2 * R * 2.2 * S.anemFan
    const sy = cy - H0 * (0.45 + 0.35 * h2)
    const x = sx + Math.sin(ph * 5 + h1 * 20) * g.cellW * 1.5 + current * ph * g.cellW * 2
    const y = sy - ph * H0 * S.anemDotRise
    const fade = Math.sin(Math.PI * Math.min(1, ph * 1.4)) * (1 - ph) // quick light-up, slow fade
    const b = B * fade * 1.8
    if (b < 0.05) continue
    g.putAt(x, y, D_ANEM_DOT, Math.min(1, b), dotSet.charCodeAt(Math.min(dotSet.length - 1, Math.floor(fade * dotSet.length * (0.6 + 0.6 * h2)))))
  }
}

// ---------------------------------------------------------------- coral
// A branching coral. Its skeleton is GROWN once from the seed: a few trunks from one foot, then
// side branches that turn upwards and stop before they touch another branch, in two sheets
// (a dim back one and a bright front one) for depth. Every frame the skeleton only bends a
// little (stiff at the foot, softer at the top) and is drawn as round tubes: light from the top
// left, dim at the foot and lighter at the top like the plants, small polyps that close when a fish is near.
/** one branch, in parts of the coral height: angles from straight up, one per step */
type CoralBranch = { parent: number; at: number; angs: number[]; r0: number; r1: number; back: boolean; sd: number; y0: number }
const CORAL_STEP = 0.022
const coralCache = new WeakMap<DecorItem, { key: string; list: CoralBranch[] }>()

/** how one coral differs from the standard one (x the knobs); its own numbers from its seed */
type CoralLook = { fan: number; branches: number; thick: number; gap: number; height: number; white: number; polyps: number; trunks: number }
const CORAL_LOOKS: Record<CoralStyle, CoralLook> = {
  fan: { fan: 1.3, branches: 1.3, thick: 0.85, gap: 0.95, height: 0.95, white: 1, polyps: 1, trunks: 4 },
  bush: { fan: 1.15, branches: 1.7, thick: 1.1, gap: 0.85, height: 0.72, white: 1.2, polyps: 1.4, trunks: 5 },
  antler: { fan: 0.8, branches: 1.1, thick: 1.15, gap: 1.12, height: 1.2, white: 1.2, polyps: 0.6, trunks: 3 },
}
function coralLook(it: DecorItem): CoralLook {
  const std: CoralLook = { fan: 1, branches: 1, thick: 1, gap: 1, height: 1, white: 1, polyps: 1, trunks: 3 }
  if (!it.coral) return std
  const rnd = rng(it.seed * 2750159 + 5)
  const L = CORAL_LOOKS[it.coral], v = DECOR.coralVary
  const mul = (x: number) => Math.max(0.3, 1 + (x * (0.85 + 0.3 * rnd()) - 1) * v)
  return {
    fan: mul(L.fan), branches: mul(L.branches), thick: mul(L.thick), gap: mul(L.gap), height: mul(L.height),
    white: mul(L.white), polyps: mul(L.polyps), trunks: Math.max(1, Math.round(3 + (L.trunks - 3) * v)),
  }
}

function growCoral(it: DecorItem, K: CoralLook): CoralBranch[] {
  const S = DECOR
  const fan = S.coralFan * K.fan, gap = S.coralGap * K.gap
  const rnd = rng(it.seed * 6700417 + 11)
  const out: CoralBranch[] = []
  const pts: { x: number; y: number }[][] = []
  /** walk a branch; it stops before it touches another one of its sheet */
  const grow = (parent: number, at: number, ang: number, len: number, r0: number, back: boolean, aim: number) => {
    let { x, y } = parent < 0 ? { x: at, y: 0 } : pts[parent][at]
    const y0 = y
    const line = [{ x, y }]
    const angs: number[] = []
    const n = Math.round(len / CORAL_STEP)
    const wob = rnd() * 6.28
    ang = Math.max(-1.4, Math.min(1.4, ang)) // side branches never start downwards
    for (let k = 0; k < n; k++) {
      ang += (aim - ang) * 0.09 + Math.sin(k * 0.55 + wob) * 0.05
      const nx = x + Math.sin(ang) * CORAL_STEP, ny = y + Math.cos(ang) * CORAL_STEP
      const own = parent < 0 ? 8 : 4 // the first steps are still at the parent
      if (k > own && ny > 0.1) {
        const hit = out.some((b, j) => b.back === back && pts[j].some((q, qi) =>
          !(j === parent && Math.abs(qi - at) < 5) && Math.hypot(q.x - nx, q.y - ny) < gap))
        if (hit) break
      }
      if (k > 1 && ny < 0.05) break // never down into the gravel
      if (ny > 1 || Math.abs(nx) > 0.62 * fan) break
      x = nx
      y = ny
      line.push({ x, y })
      angs.push(ang)
    }
    if (angs.length < (parent < 0 ? 5 : 6)) return
    out.push({ parent, at: parent < 0 ? 0 : at, angs, r0, r1: r0 * 0.62, back, sd: it.seed * 100 + out.length, y0 })
    pts.push(line)
  }
  for (const back of [true, false]) {
    const first = out.length
    const trunks = back ? 2 : K.trunks
    for (let k = 0; k < trunks; k++) {
      const side = trunks > 1 ? (k / (trunks - 1)) * 2 - 1 : 0
      const a = (side * 0.62 + (rnd() - 0.5) * 0.25) * fan
      grow(-1, side * 0.05, a, (0.95 - 0.22 * Math.abs(side)) * (0.85 + 0.15 * rnd()), 0.034, back, a * 0.45)
    }
    const tries = Math.round(S.coralBranches * K.branches * (back ? 0.4 : 1))
    for (let k = 0; k < tries; k++) {
      const n = out.length - first
      if (n <= 0) break
      const j = first + Math.floor(rnd() * n)
      const P = out[j]
      const at = Math.floor(P.angs.length * (0.2 + 0.6 * rnd()))
      const sd = rnd() < 0.5 ? -1 : 1
      const a = P.angs[at] + sd * (0.75 + 0.45 * rnd()) * fan
      const r = P.r0 + (P.r1 - P.r0) * (at / P.angs.length)
      grow(j, at, a, 0.16 + 0.3 * rnd(), r * 0.84, back, a * 0.35)
    }
  }
  return out
}

function coral(g: DecorGrid, it: DecorItem, time: number) {
  const S = DECOR
  const X = g.L + it.u * (g.R - g.L)
  const p = g.proj(X, g.FLOOR_Y, it.t)
  const K = coralLook(it)
  const H0 = it.size * S.coralHeight * K.height * (g.FLOOR_Y - g.TOP) * p.s
  if (H0 < g.lineH * 4) return
  const key = [it.seed, it.coral, S.coralBranches, S.coralGap, S.coralFan, S.coralVary].join('|')
  let c = coralCache.get(it)
  if (!c || c.key !== key) coralCache.set(it, (c = { key, list: growCoral(it, K) }))
  const B = S.coralBright * (1 - S.backDim * it.t)
  const set = S.coralLetters || 'o', tipSet = S.coralTipLetters || 'o', polSet = S.coralPolypLetters || '*'
  const step = CORAL_STEP * H0
  const T = time * S.swaySpeed
  // light from the top left (screen y goes down)
  const lx = -0.53, ly = -0.85

  // where each branch is now (a branch starts on its parent, so parents come first)
  const lines: { x: number[]; y: number[]; bend: number[]; push: number }[] = []
  for (const b of c.list) {
    const P = b.parent < 0 ? null : lines[b.parent]
    let x = P ? P.x[b.at] : p.x + (b.sd % 5 - 2) * H0 * 0.012
    let y = P ? P.y[b.at] : p.y
    const n = b.angs.length
    // its own push from fish: near the middle of the branch
    const my = y - n * step * 0.4, mx = x + Math.sin(b.angs[n >> 1]) * n * step * 0.4
    const goal = fishPush(g, it, X + (mx - p.x) / p.s, g.FLOOR_Y + (my - p.y) / p.s, (g.cellW * 3) / p.s, (n * step * 0.5) / p.s)
    const push = spring(it, b.sd, time, goal, 0.9 + 0.8 * hash(b.sd, 5))
    const ph = hash(b.sd, 9) * 6.28
    const own = (0.5 * Math.sin(T * 1.1 + it.u * 5) + 0.3 * Math.sin(T * 1.9 + ph)) * 0.16 * S.coralSway + push * 0.22
    const bend0 = P ? P.bend[b.at] : 0
    const L = { x: [x], y: [y], bend: [bend0], push: Math.abs(push) }
    for (let k = 0; k < n; k++) {
      const h = Math.min(1, b.y0 + (k + 1) * CORAL_STEP) // higher = softer
      const bend = bend0 + own * h * ((k + 1) / n)
      const a = b.angs[k] + bend
      x += Math.sin(a) * step
      y -= Math.cos(a) * step
      L.x.push(x)
      L.y.push(y)
      L.bend.push(bend)
    }
    lines.push(L)
  }

  c.list.forEach((b, j) => {
    const L = lines[j]
    const n = b.angs.length
    const sheet = B * (b.back ? 0.55 : 1)
    const whiteFrom = 1 - S.coralWhite * K.white * (b.parent < 0 ? 0.6 : 1)
    const sub = Math.max(1, Math.ceil(step / (g.lineH * 0.55)))
    for (let q = 0; q <= n * sub; q++) {
      const f = q / sub
      const k = Math.min(n - 1, Math.floor(f)), u = f - k
      const s = f / n
      const x = L.x[k] + (L.x[k + 1] - L.x[k]) * u, y = L.y[k] + (L.y[k + 1] - L.y[k]) * u
      const a = b.angs[k] + L.bend[k + 1]
      const high = clamp01((p.y - y) / H0) // 0 = foot .. 1 = top
      const nx = Math.cos(a), ny = Math.sin(a) // across the branch, to the right
      // thickness: a wide foot, thinner upwards, a round swollen tip
      const foot = b.parent < 0 ? 1 + 1.3 * Math.exp(-s * 14) : 1
      const swell = s > 0.86 ? 1.25 * Math.sqrt(Math.max(0.15, 1 - Math.pow((s - 0.86) / 0.14, 2) * 0.8)) : 1
      const half = Math.max(g.cellW * 0.95, (b.r0 + (b.r1 - b.r0) * s) * H0 * S.coralThick * K.thick * foot * swell)
      const m = Math.max(1, Math.round(half / (g.cellW * 0.85)))
      for (let w = -m; w <= m; w++) {
        const rel = w / m
        const grain = hash(q, b.sd, w)
        const lam = clamp01(0.5 + 0.5 * rel * (nx * lx + ny * ly) + 0.28 * Math.sqrt(1 - rel * rel) + (grain - 0.5) * 0.22)
        const tip = s > whiteFrom + (grain - 0.5) * 0.12
        const edge = Math.abs(rel) > 0.6
        const layer = tip ? (lam > 0.5 ? D_CORAL_TIP : D_CORAL_TIP_SHADE)
          : lam > 0.7 && high > 0.45 ? D_CORAL_LIT : lam > 0.4 ? D_CORAL : D_CORAL_DARK
        // like the leaves: the edge towards the light is brightest, the inside is dimmer
        const br = sheet * (0.5 + 0.5 * high) * (edge || tip ? 0.55 + 0.45 * lam : 0.3 + 0.5 * lam)
        g.putAt(x + nx * half * rel, y + ny * half * rel, layer, br, edge || tip ? tipSet.charCodeAt(Math.floor(grain * tipSet.length)) : letterAt(set, lam))
      }
      // polyps: tiny flowers just outside the branch, slowly opening and closing
      if (S.coralPolyps > 0 && q % 3 === 0 && s > 0.12 && s < whiteFrom && hash(q, b.sd, 77) < S.coralPolyps * K.polyps) {
        const side = hash(q, b.sd, 78) < 0.5 ? -1 : 1
        const open = clamp01((0.6 + 0.4 * Math.sin(time * 0.7 + (x + y) * 0.02 + b.sd)) * (1 - L.push * 2.5))
        const o = side * (half + g.cellW * (0.4 + 0.7 * open))
        g.putAt(x + nx * o, y + ny * o, open > 0.45 ? D_CORAL_TIP : D_CORAL_TIP_SHADE, sheet * (0.5 + 0.5 * high) * (0.25 + 0.45 * open), letterAt(polSet, open * 0.99))
      }
    }
  })
}

// ---------------------------------------------------------------- driftwood
// The wood does not move, so its letters are worked out once and kept (until the size or
// a wood setting changes).
/** spot = a top moss spot that can light up: [h1, h2, depth dim] */
type Cell = { i: number; layer: number; b: number; code: number; spot?: [number, number, number] }
const woodCache = new WeakMap<DecorItem, { key: string; cells: Cell[] }>()

function wood(g: DecorGrid, it: DecorItem, time: number) {
  const S = DECOR
  const key = [g.cols, g.rows, g.cellW, g.lineH, g.L, g.R, g.FLOOR_Y, g.TOP, it.u, it.t, it.size, it.seed, it.flip,
    S.woodBright, S.woodLetters, S.woodThick, S.woodMoss, S.mossLetters, S.mossBright, S.stoneMossDark, S.backDim].join('|')
  let c = woodCache.get(it)
  if (!c || c.key !== key) {
    c = { key, cells: woodCells(g, it) }
    woodCache.set(it, c)
  }
  for (const q of c.cells) {
    if (q.spot) {
      const [layer, b] = mossSpot(q.spot[0], q.spot[1], time, q.b)
      g.put(q.i, layer, layer === D_MOSS_LIT ? b * q.spot[2] : b, q.code, true)
    } else g.put(q.i, q.layer, q.b, q.code, true)
  }
}

/** The log's shape in screen px: limbs = lines of points with a radius (shared by the
 *  drawing and the fish collision). `g` only needs proj / L / R / FLOOR_Y / cellW. */
export type WoodPt = { x: number; y: number; r: number }
export function woodLimbs(g: Pick<DecorGrid, 'proj' | 'L' | 'R' | 'FLOOR_Y' | 'cellW'>, it: DecorItem): WoodPt[][] {
  const S = DECOR
  const tw = g.R - g.L
  const p = g.proj(g.L + it.u * tw, g.FLOOR_Y, it.t)
  const rnd = rng(it.seed * 3301 + 7)
  const side = it.flip ? 1 : -1 // which way it rises
  const len = it.size * tw * p.s
  const R0 = len * 0.075 * S.woodThick
  type Pt = WoodPt
  const limbs: Pt[][] = []
  const limb = (x0: number, y0: number, dir: number, ang: number, bend: number, length: number, r0: number, r1: number) => {
    const n = Math.max(6, Math.ceil(length / (g.cellW * 2)))
    const pts: Pt[] = []
    let x = x0, y = y0
    for (let k = 0; k <= n; k++) {
      const s = k / n
      pts.push({ x, y, r: r0 + (r1 - r0) * s })
      const a = ang + bend * s + Math.sin(s * 9 + it.seed) * 0.05 // a little knobbly
      x += Math.cos(a) * dir * (length / n)
      y -= Math.sin(a) * (length / n)
    }
    limbs.push(pts)
    return pts
  }
  if (it.wood) return woodFromSeed(g, it, limb, p, len, R0, side, rnd)
  const a0 = 0.48 + rnd() * 0.12
  // main log: starts a bit past the low end, lying on the floor, then rises
  const main = limb(p.x - side * len * 0.08, p.y - R0 * 0.7, side, a0 * 0.35, a0 * 0.9, len, R0, R0 * 0.45)
  const at = (s: number) => main[Math.round(s * (main.length - 1))]
  // fork at the top end + a side branch, and a short stump at the low end
  const f = at(0.72)
  limb(f.x, f.y, side, a0 + 0.45, 0.15, len * 0.34, f.r * 0.85, f.r * 0.35)
  const f2 = at(0.88)
  limb(f2.x, f2.y, side, a0 - 0.35, -0.1, len * 0.2, f2.r * 0.8, f2.r * 0.35)
  const s0 = at(0.12)
  limb(s0.x, s0.y, side, 1.25 + rnd() * 0.2, -0.3, len * 0.12, s0.r * 0.7, s0.r * 0.35)
  return limbs
}

/** seed tanks: a new driftwood shape every seed, in one of three styles
 *    rise  — rises at an angle (own angle, bend, 0–3 branches, maybe a stump)
 *    lying — lies flat on the floor, short broken stubs up, maybe a root clump at one end
 *    arch  — goes up and comes down again to the floor, a branch or two on top
 *  u = low end (rise), middle (lying / arch). Nothing goes under the floor. */
function woodFromSeed(
  g: Pick<DecorGrid, 'FLOOR_Y' | 'cellW'>, it: DecorItem,
  limb: (x0: number, y0: number, dir: number, ang: number, bend: number, length: number, r0: number, r1: number) => WoodPt[],
  p: { x: number; y: number; s: number }, len: number, R0: number, side: number, rnd: () => number,
): WoodPt[][] {
  const between = (a: number, b: number) => a + (b - a) * rnd()
  const all: WoodPt[][] = []
  const add = (pts: WoodPt[]) => (all.push(pts), pts)
  const at = (l: WoodPt[], s: number) => l[Math.round(s * (l.length - 1))]
  /** a branch out of limb `l` at s, going up (ang from the ground, own side `d`) */
  const branch = (l: WoodPt[], s: number, d: number, ang: number, length: number, thin = 0.75) => {
    const q = at(l, s)
    return add(limb(q.x, q.y, d, ang, between(-0.3, 0.3), length, q.r * thin, q.r * 0.3))
  }
  /** n spots along a limb (lo..hi), at least `gap` apart, so branches never bunch up side by side */
  const spots = (n: number, lo: number, hi: number, gap: number) => {
    const out: number[] = []
    for (let tries = 0; out.length < n && tries < 40; tries++) {
      const s = between(lo, hi)
      if (out.every((o) => Math.abs(o - s) >= gap)) out.push(s)
    }
    return out.sort((a, b) => a - b)
  }
  const R = R0 * between(0.8, 1.25) * (it.wood === 'lying' ? 1.4 : 1) // lying logs: thicker, they sit low
  let main: WoodPt[]
  if (it.wood === 'lying') {
    // flat on the floor, a slight hump; starts half a length to one side of u
    const tilt = between(-0.02, 0.06)
    main = add(limb(p.x - side * len * 0.5, p.y - R * 0.7, side, tilt, between(-0.12, 0.1), len, R, R * between(0.5, 0.8)))
    // broken stubs / short branches standing up
    // stubs well apart, leaning alternately forward / back
    let d = rnd() < 0.5 ? side : -side
    for (const sp of spots(Math.floor(between(1, 3.99)), 0.25, 0.9, 0.22)) {
      branch(main, sp, d, between(0.75, 1.35), len * between(0.1, 0.3))
      d = -d
    }
    // root clump at the thick end: short roots fanning out
    if (rnd() < 0.6) {
      const q = main[0]
      const roots = Math.floor(between(3, 5.99))
      for (let k = 0; k < roots; k++) {
        const a = 0.2 + (k / Math.max(1, roots - 1)) * 1.9 + between(-0.15, 0.15) // fan from up to back-down
        add(limb(q.x, q.y, -side, a, between(-0.4, 0.4), len * between(0.07, 0.16), q.r * 0.55, q.r * 0.2))
      }
    }
  } else if (it.wood === 'arch') {
    const a = between(0.45, 0.8)
    main = add(limb(p.x - side * len * 0.5, p.y - R * 0.7, side, a, -2 * a * between(0.9, 1.05), len, R, R * 0.7))
    let d = rnd() < 0.5 ? side : -side
    for (const sp of spots(Math.floor(between(1, 2.99)), 0.25, 0.75, 0.3)) {
      branch(main, sp, d, between(0.8, 1.4), len * between(0.15, 0.32))
      d = -d
    }
  } else {
    // rise: like the standard, but its own angle, bend and branches
    const a0 = between(0.3, 0.75)
    main = add(limb(p.x - side * len * 0.08, p.y - R * 0.7, side, a0 * between(0.1, 0.5), a0 * between(0.5, 1.2), len, R, R * between(0.35, 0.6)))
    // 0–2 branches, far apart; one goes up, the next one down (never two parallel ones)
    let up = rnd() < 0.5
    for (const sp of spots(Math.floor(between(0, 2.99)), 0.45, 0.92, 0.25)) {
      branch(main, sp, side, a0 + (up ? between(0.55, 0.95) : -between(0.45, 0.7)), len * between(0.15, 0.38), 0.85)
      up = !up
    }
    if (rnd() < 0.6) branch(main, between(0.08, 0.2), rnd() < 0.7 ? side : -side, between(1.0, 1.5), len * between(0.08, 0.15), 0.7)
  }
  // nothing under the floor
  for (const l of all) for (const q of l) q.y = Math.min(q.y, p.y - q.r * 0.6)
  return all
}

function woodCells(g: DecorGrid, it: DecorItem): Cell[] {
  const S = DECOR
  const df = 1 - S.backDim * it.t
  const limbs = woodLimbs(g, it)
  const p = g.proj(g.L + it.u * (g.R - g.L), g.FLOOR_Y, it.t)

  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
  for (const l of limbs)
    for (const q of l) {
      x0 = Math.min(x0, q.x - q.r); x1 = Math.max(x1, q.x + q.r)
      y0 = Math.min(y0, q.y - q.r); y1 = Math.max(y1, q.y + q.r)
    }
  const c0 = Math.max(0, Math.floor(x0 / g.cellW)), c1 = Math.min(g.cols, Math.ceil(x1 / g.cellW))
  const r0 = Math.max(0, Math.floor(y0 / g.lineH)), r1 = Math.min(g.rows, Math.ceil(y1 / g.lineH))
  const lx = -0.35, ly = -0.85, lz = 0.4 // light from the top (screen y goes down)
  const ll = Math.hypot(lx, ly, lz)
  const mossSet = S.mossLetters || 'o'
  /** nearest limb surface: v = 0 on the middle line .. 1 on the outline (> 1 outside) */
  const near = (x: number, y: number) => {
    let best = 9, nx = 0, ny = 0, tx = 1, ty = 0
    for (const l of limbs)
      for (let k = 0; k < l.length - 1; k++) {
        const A = l[k], B = l[k + 1]
        const dx = B.x - A.x, dy = B.y - A.y
        const L2 = dx * dx + dy * dy || 1
        const u = clamp01(((x - A.x) * dx + (y - A.y) * dy) / L2)
        const px = A.x + dx * u, py = A.y + dy * u
        const r = A.r + (B.r - A.r) * u
        const d = Math.hypot(x - px, y - py)
        const v = d / Math.max(0.5, r)
        if (v < best) {
          best = v
          nx = d ? (x - px) / d : 0
          ny = d ? (y - py) / d : -1
          const dl = Math.sqrt(L2)
          tx = dx / dl
          ty = dy / dl
        }
      }
    return { v: best, nx, ny, tx, ty }
  }
  const cells: Cell[] = []
  for (let r = r0; r < r1; r++)
    for (let c = c0; c < c1; c++) {
      const i = r * g.cols + c
      if (!g.inside(i)) continue
      const x = (c + 0.5) * g.cellW, y = (r + 0.5) * g.lineH
      if (y > p.y + g.lineH) continue // not below the floor
      const q = near(x, y)
      if (q.v > 1) continue
      const nz = Math.sqrt(Math.max(0, 1 - q.v * q.v))
      const lam = Math.max(0, (q.nx * q.v * lx + q.ny * q.v * ly + nz * lz) / ll)
      const up = -q.ny * q.v // > 0 = upper side
      const outline = near(x, y - g.lineH).v > 1 || near(x - g.cellW, y).v > 1 || near(x + g.cellW, y).v > 1
      // moss on the upper side, in soft patches
      if (S.woodMoss > 0 && up > 0.25) {
        const patch = noise2(x / (g.cellW * 16), y / (g.lineH * 6), it.seed)
        if (patch > 1 - S.woodMoss * clamp01((up - 0.25) * 2)) {
          const mb = S.mossBright * S.stoneMossDark * df * (0.55 + 0.45 * lam) * (outline ? 1 : 0.85)
          cells.push({ i, layer: D_MOSS, b: mb, spot: outline ? [hash(c, r, it.seed + 6), hash(c, r, it.seed + 7), df] : undefined, code: mossSet.charCodeAt(Math.floor(hash(c, r, it.seed + 5) * mossSet.length)) })
          continue
        }
      }
      // bark: letters follow the wood, with long streaks along it
      const along = x * q.tx + y * q.ty
      const across = (q.nx * q.ty - q.ny * q.tx) * q.v
      const streak = 0.75 + 0.25 * Math.sin(across * 9 + hash(Math.floor(along / (g.cellW * 6)), 0, it.seed) * 2)
      let b = S.woodBright * (0.4 + 0.7 * lam) * streak * (0.6 + 0.4 * nz)
      b = clamp01(b) * df
      // one letter set for the whole log (by brightness only), so the texture is the same
      // from end to end; the streaks along the wood come from the light / dark lines
      const edge = outline && up > 0
      const bb = edge ? Math.min(1, b * 1.3 + 0.15) : b
      cells.push({ i, layer: edge ? D_WOOD_EDGE : D_WOOD, b: bb, code: letterAt(S.woodLetters || '#', bb) })
    }
  return cells
}

// ---------------------------------------------------------------- moss
function moss(g: DecorGrid, it: DecorItem, time: number) {
  const S = DECOR
  const tw = g.R - g.L
  const p = g.proj(g.L + it.u * tw, g.FLOOR_Y, it.t)
  const rx = (it.size * tw * p.s) / 2
  const hgt = Math.max(g.fLineH, rx * S.mossHeight)
  // near the front glass the clump also covers the top of the gravel bed
  const down = it.t < 0.12 ? (g.BOT - g.FLOOR_Y) * 0.6 : g.fLineH * 0.8
  const df = 1 - S.backDim * it.t
  const set = S.mossLetters || 'o'
  const c0 = Math.max(0, Math.floor((p.x - rx) / g.fCellW)), c1 = Math.min(g.fCols, Math.ceil((p.x + rx) / g.fCellW))
  const r0 = Math.max(0, Math.floor((p.y - hgt * 1.2) / g.fLineH)), r1 = Math.min(g.fRows, Math.ceil((p.y + down) / g.fLineH))
  for (let r = r0; r < r1; r++) {
    const y = (r + 0.5) * g.fLineH
    if (y < g.TOP || y > g.BOT) continue
    for (let c = c0; c < c1; c++) {
      const x = (c + 0.5) * g.fCellW
      if (x < g.L || x > g.R) continue
      const nx = (x - p.x) / rx
      const w = 1 - nx * nx
      if (w <= 0) continue
      const bump = w * (0.55 + 0.45 * hash(c, 0, it.seed)) // uneven top
      const up = (p.y - y) / hgt
      if (up > bump) continue
      if (up < 0 && -up * hgt > down * w) continue // rounded underside
      if (hash(c, r, it.seed + 3) < S.mossGaps) continue
      const topness = clamp01(up / Math.max(0.05, bump))
      const tw2 = 0.88 + 0.12 * Math.sin(time * 1.3 + hash(c, r, it.seed + 5) * 6)
      const b = S.mossBright * df * (0.45 + 0.55 * topness) * tw2
      g.putF(r * g.fCols + c, topness > 0.55 ? D_MOSS_TIP : D_MOSS, b, set.charCodeAt(Math.floor(hash(c, r, it.seed + 7) * set.length)))
    }
  }
}
