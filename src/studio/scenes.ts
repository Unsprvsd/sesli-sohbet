// STUDIO SCENES — every ASCII animation the studio can show and tune.
// To add a new animation: write it in src/ascii/scenes/<name>.ts (settings object
// + applyFinal + start function), then add an entry here with its knobs.

import { applyFinal } from '../ascii/tune'
import type { Knob } from '../ascii/tune'
import { LETTER_SETS } from '../ascii/shapeAscii'
import { PLASMA, startPlasma } from '../ascii/scenes/plasma'
import { GLOW, startGlow } from '../ascii/scenes/glow'
import { SPIDER, startSpider } from '../ascii/scenes/spider'
import { BUTTERFLY, startButterfly } from '../ascii/scenes/butterfly'
import { CATERPILLAR, startCaterpillar } from '../ascii/scenes/caterpillar'
import { GOOSE, startGoose } from '../ascii/scenes/goose'
import { TREE, startTree } from '../ascii/scenes/tree'
import { SWALLOWTAIL } from '../ascii/scenes/swallowtail'
import { FISH, startFish } from '../ascii/scenes/fish'
import { FISH2, startFish2 } from '../ascii/scenes/fish2'
import { FISH3, FISH3_ANGEL, FISH3_RAINBOW, FISH3_TANG, FISH3_BETTA, startFish3 } from '../ascii/scenes/fish3'
import { TANKVIEW, startTankView, tankBoxAt, tankGeo, tankSurfaceY } from '../ascii/scenes/tankview'
import { fishNearOf } from '../ascii/scenes/aquarium'
import { DECOR } from '../ascii/scenes/decor'
import { makeWaves } from '../aquarium/wave'
import { startTankViewFast } from '../aquarium/tankInWorker'
import type { DepthMap } from '../ascii/scenes/depthmap'
import type { Fish2 } from '../ascii/scenes/fish2'

/** how the tank scenes start the tank view; the reel maker (marketing/) swaps in a two-worker
 *  version (faster). The studio keeps the page version (its knobs change the tank live). */
export const tankHook = { start: startTankView }

/** double-click on the fish canvas = a wave (like the app aquarium); returns "stop" */
type WaveLayer = { fish: Fish2[]; W: number; H: number; overlay: ((ctx: CanvasRenderingContext2D, W: number, H: number, font: string) => void) | null }
function studioWaves(fishCv: HTMLCanvasElement, layer: () => WaveLayer | null) {
  const waves = makeWaves()
  const onDbl = (e: MouseEvent) => {
    const l = layer()
    if (!l) return
    const r = fishCv.getBoundingClientRect()
    const k = r.width / (l.W || 1) || 1
    waves.add((e.clientX - r.left) / k, (e.clientY - r.top) / k)
  }
  fishCv.addEventListener('dblclick', onDbl)
  let raf = 0
  const loop = () => {
    raf = requestAnimationFrame(loop)
    const l = layer()
    if (l) {
      l.overlay = waves.draw
      waves.tick(l.fish, l.W, l.H)
    }
  }
  raf = requestAnimationFrame(loop)
  return {
    near: waves.near,
    /** a wave from the left edge, like a loud voice in the app */
    loud: () => {
      const l = layer()
      if (l) waves.addLeft(0.25 + Math.random() * 0.5, 1.2, l.W, l.H)
    },
    stop: () => {
      cancelAnimationFrame(raf)
      fishCv.removeEventListener('dblclick', onDbl)
    },
  }
}
import { CARDS, startCards } from '../ascii/scenes/cards'
import { DECK, startDeck } from '../ascii/scenes/deck'
import { DICE, startDice } from '../ascii/scenes/dice'
import { LUDO, startLudo } from '../ascii/scenes/ludo'
import { OKEY, startOkey } from '../ascii/scenes/okey'
import { TOMBALA } from '../ascii/scenes/tombala'
import { SNOW, startSnow } from '../ascii/scenes/snow'
import { mountTombala } from './tombalaDemo'
import { AVIATOR, startAviator } from '../ascii/scenes/aviator'
import { CANDLES, startCandles } from '../ascii/scenes/candles'
import { playSound, stopSound } from '../sounds/play'
import { SNITCH, startSnitch } from '../ascii/scenes/snitch'
import { ROULETTE, startRoulette } from '../ascii/scenes/roulette'
import { ANTNEST, startAntNest } from '../ascii/scenes/antnest'
import { ANT, startAnt } from '../ascii/scenes/ant'
import { ANTV2, startAntV2 } from '../ascii/scenes/antv2'
import { FIGHT, startAntFight } from '../ascii/scenes/antfight'
import { WAR, startAntWar } from '../ascii/scenes/antwar'
import { SETTINGS as GULL, SeagullFlock, GullScreen } from '../seagull'

import { color, grp, n, pair, type Mounted, type Scene } from './knobs'
export type { Mounted, Scene } from './knobs' // the reel maker (marketing/) takes them from here

/** tank view + fish v3 (the new clownfish) in front of it */
function mountTankV3(canvas: HTMLCanvasElement, stage: HTMLElement, which: 'clown' | 'angel' | 'rainbow' | 'tang' | 'betta'): Mounted {
  let fish: ReturnType<typeof startFish3> | null = null
  let wv: ReturnType<typeof studioWaves> | null = null
  // here only the fish has knobs, so the tank runs in workers like in the app (60 FPS); the reel
  // maker (marketing/) has its own start
  const onDepth = (m: DepthMap) => { if (fish) fish.layer.occlusion = m }
  const near = () => (fish ? [...fishNearOf(fish.layer), ...(wv?.near() ?? [])] : [])
  const stopTank = tankHook.start === startTankView ? startTankViewFast(canvas, onDepth, near, () => DECOR.layoutSeed) : tankHook.start(canvas, undefined, onDepth, near)
  const fishCv = document.createElement('canvas')
  stage.appendChild(fishCv)
  wv = studioWaves(fishCv, () => fish?.layer ?? null)
  fish = startFish3(fishCv, which)
  fish.layer.surfaceAt = (z) => tankSurfaceY(fish.layer.H, z)
  const fl = fish.layer
  fl.boxAt = (z) => tankBoxAt(fl.W, fl.H, z)
  fl.geoAt = () => (fl.W > 0 && fl.H > 0 ? tankGeo(fl.W, fl.H, FISH2.tankDepth * fl.H) : null)
  return {
    stop: () => {
      fish.stop()
      wv?.stop()
      fishCv.remove()
      stopTank()
    },
    actions: { 'new fish': fish.newFish, 'new pattern': fish.newPattern, 'turn now': fish.turnNow },
  }
}

/** decor scene: the tank + buttons for the tank seed (decorSeed.ts) */
function mountDecor(canvas: HTMLCanvasElement, stage: HTMLElement): Mounted {
  const m = mountTank(canvas, stage)
  return {
    ...m,
    actions: {
      'new seed': () => { DECOR.layoutSeed = 1 + Math.floor(Math.random() * 9999) },
      standard: () => { DECOR.layoutSeed = 0 },
      ...m.actions,
    },
  }
}

/** tank view + one fish v2 in front of it (used by the tank and decor scenes) */
function mountTank(canvas: HTMLCanvasElement, stage: HTMLElement): Mounted {
  let fish: ReturnType<typeof startFish2> | null = null
  // fish swim behind the decor: the tank gives its depth map to the fish layer
  let wv: ReturnType<typeof studioWaves> | null = null
  const stopTank = tankHook.start(canvas, undefined, (m) => { if (fish) fish.layer.occlusion = m }, () => (fish ? [...fishNearOf(fish.layer), ...(wv?.near() ?? [])] : []))
  // a fish v2 swims in front of the tank (its own canvas on top; click = food)
  const fishCv = document.createElement('canvas')
  stage.appendChild(fishCv)
  wv = studioWaves(fishCv, () => fish?.layer ?? null)
  fish = startFish2(fishCv)
  fish.layer.surfaceAt = (z) => tankSurfaceY(fish.layer.H, z)
  const fl = fish.layer
  fl.boxAt = (z) => tankBoxAt(fl.W, fl.H, z)
  fl.geoAt = () => (fl.W > 0 && fl.H > 0 ? tankGeo(fl.W, fl.H, FISH2.tankDepth * fl.H) : null)
  const kindBefore = FISH2.kind
  const pick = (kind: string) => () => {
    FISH2.kind = kind
    fish.newFish()
  }
  return {
    stop: () => {
      fish.stop()
      wv?.stop()
      fishCv.remove()
      stopTank()
      FISH2.kind = kindBefore
    },
    actions: {
      'loud wave (left)': () => wv?.loud(),
      rainbowfish: pick('rainbow-video'),
      angelfish: pick('angel-video'),
      clownfish: pick('clown-video'),
    },
  }
}

/** knobs of every fish v3 scene (same settings, own colours per fish) */
const FISH3_KNOBS: Knob[] = [
      color('orangeDark', 'main colour in the shadow'),
      color('orange', 'main colour'),
      color('orangeLight', 'main colour in the light'),
      color('white', 'white parts'),
      color('whiteShade', 'white parts in the shadow'),
      color('edge', 'dark parts (edges / stripes)'),
      n('bright', 'brightness', 0.3, 2, 0.05),
      n('rim', 'outline light', 0, 1, 0.05),
      n('glow', 'glow', 0, 20, 0.5, 'px, 0 = off'),
      n('twinkle', 'flashing letters', 0, 1, 0.01),
      n('twinkleSpeed', 'flash speed', 0.1, 4, 0.05),
      color('lightColor', 'flash colour'),
      n('solid', 'solid body', 0, 1, 0.05, '0 = see-through'),
      n('whiteAt', 'white from', 0.05, 0.95, 0.01, 'white amount of a letter'),
      n('darkAt', 'dark from', 0.05, 0.95, 0.01, 'dark amount of a letter'),
      n('lightLo', 'light: full shadow at', 0, 1, 0.01),
      n('lightHi', 'light: full light at', 0, 1, 0.01),
      n('tailBlend', 'tail colour', 0, 1, 0.05, '0 = off: second main colour towards the tail'),
      color('tailDark', 'tail colour in the shadow'),
      color('tailColor', 'tail colour'),
      color('tailLight', 'tail colour in the light'),
      n('tailFrom', 'tail colour starts at', -1, 1, 0.05, '-1 tail .. +1 head'),
      n('tailSoft', 'colour change length', 0.05, 2, 0.05),
      ...grp('light dots',
        n('dots', 'new dots per second', 0, 5, 0.1, '0 = off'),
        n('dotRise', 'how high they float', 0.02, 0.5, 0.01, 'part of the screen height'),
        n('dotLife', 'life (seconds)', 0.5, 10, 0.5),
        { key: 'dotLetters', label: 'dot letters', kind: 'text', hint: 'small -> big; colour = flash colour' }),
      ...grp('own pattern per fish',
        { key: 'patterns', label: 'extra marks to pick from', kind: 'text', hint: 'spots freckles bar stripe blotch saddle ("new pattern" = another seed)' },
        n('patternAmount', 'how many extra marks', 0, 1, 0.05, '0 = none .. 1 = up to 3'),
        { key: 'patternColours', label: 'mark colours', kind: 'text', hint: 'white and / or dark' },
        n('patternSize', 'mark size', 0.3, 3, 0.05)),
      ...grp('own pattern: body',
        n('markWarp', 'bands change per fish', 0, 0.8, 0.01, 'thicker / thinner / wobbly own bands and stripes'),
        n('markWarpSize', 'wobble busyness', 0.2, 4, 0.05),
        n('sideDiffer', 'left vs right flank', 0, 1, 0.05, '0 = same on both sides'),
        n('shadeVary', 'lighter / darker per fish', 0, 0.4, 0.01),
        n('satVary', 'colour strength per fish', 0, 0.6, 0.01, 'a bit more vivid / paler (more or less orange), 0.2 = +-20 %'),
        n('hueVary', 'colour slide per fish (degrees)', 0, 20, 1, 'keep small; clownfish 0 (never towards yellow)'),
        n('sizeVary', 'size per fish', 0, 0.3, 0.01, '0.06 = +-6 %'),
        n('tailLenVary', 'tail length per fish', 0, 0.5, 0.01, '0.12 = +-12 %'),
        n('tailVary', 'tail colour start per fish', 0, 1, 0.05, 'only with tail colour on')),
      ...grp('cloth fins',
        n('cloth', 'swing', 0, 2.5, 0.05, '0 = off; big fins move like cloth (made for the betta)'),
        n('clothPieces', 'pieces', 1, 16, 1, 'around the body: back, tail, belly'),
        n('clothSpeed', 'wave speed', 0.1, 3, 0.05),
        n('clothSplit', 'pieces apart', 0, 1.5, 0.05, '0 = one cloth, higher = slits at the tips'),
        n('clothFold', 'folds (light / dark)', 0, 0.9, 0.05),
        n('clothDrag', 'trails behind', 0, 3, 0.05, 'when it swims, turns or climbs')),
      ...grp('aura (rings behind it)',
        n('aura', 'brightness', 0, 4, 0.05, '0 = off; only a picture: other fish and plants do not feel it'),
        n('auraRate', 'rings per second', 0, 6, 0.1, 'while it swims; none when it rests'),
        n('auraLife', 'life (seconds)', 0.1, 2, 0.05),
        n('auraSpeed', 'spread speed', 0.05, 1.5, 0.01, 'fish lengths per second; speed x life = how big it gets'),
        n('auraShape', 'uneven shape', 0, 2, 0.05, '0 = perfect circle'),
        n('auraRings', 'rings together', 1, 5, 1),
        color('auraColor', 'colour'),
        color('auraLight', 'colour at the start')),
      n('sizeMul', 'fish size', 0.3, 1.5, 0.05, '1 = fish v2 size (press "new fish" after a change)'),
      n('fontSize', 'letter size', 3, 10, 1),
      n('contrast', 'picture contrast', 0.5, 3, 0.05, 'before the letters'),
      n('edgeSharp', 'sharper letter edges', 1, 4, 0.1),
      { key: 'letters', label: 'outline letters (picked by shape)', kind: 'text' },
      { key: 'fillLetters', label: 'inside letters', kind: 'text', hint: 'dark -> bright, empty = shape letters everywhere' },
      n('minInk', 'gaps', 0, 0.4, 0.01, 'less ink than this = empty'),
      n('finDark', 'side fin darkness', 0.1, 1, 0.05, 'lower = darker'),
      color('finLine', 'side fin frame colour'),
      n('finLineFrom', 'frame starts from the root', 0, 1, 0.05, '0 = all around, higher = more fade at the root'),
      color('eyeRing', 'eye ring colour'),
      color('eyePupil', 'pupil colour'),
      { key: 'eyeLetter', label: 'pupil letter', kind: 'text' },
    ]

export const SCENES: Scene[] = [
  {
    id: 'cards',
    name: 'UFO cards',
    where: 'card table game room (not in the app yet)',
    note: 'The cards of the UFO card game in living letters. Move the mouse over a card: it lifts. "show" = a few at real size or every card.',
    settings: CARDS,
    knobs: [
      { key: 'show', label: 'show', kind: 'choice', options: { 'a few (real size)': 'some', 'every card (smaller)': 'all' } },
      { key: 'style', label: 'style', kind: 'choice', options: { 'neon (CRT, full of letters)': 'neon', 'soft (first pastel cards)': 'soft' } },
      { key: 'labels', label: 'names under cards', kind: 'bool' },
      ...grp('neon colours', color('neon.red', 'red'), color('neon.blue', 'blue'), color('neon.yellow', 'yellow'), color('neon.green', 'green'), color('neon.white', 'white (wild, back)'), color('neon.body', 'card body'),
        n('neon.fade', 'fade (pale colours)', 0, 0.9, 0.01, '0 = full colour, higher = paler like the app lines'), { key: 'neon.thin', label: 'thin letters', kind: 'bool' }),
      ...grp('neon shape', n('neon.cols', 'width (letters)', 24, 80, 1), n('neon.rows', 'height (letters)', 24, 80, 1), n('neon.radius', 'round corners', 0, 8, 0.5),
        { key: 'neon.lines', label: 'clean thin lines', kind: 'bool' }, n('neon.lineWidth', 'line width (px)', 0.5, 4, 0.25),
        n('neon.border', 'letter border thickness', 0.5, 4, 0.1), { key: 'neon.borderLetters', label: 'border / ring letters', kind: 'text' },
        n('neon.ring', 'porthole size', 0, 0.5, 0.01, '0 = no porthole'), n('neon.ringTall', 'porthole height', 1, 2, 0.01, '1 = circle, more = upright ellipse'), n('neon.ringWidth', 'porthole line', 0.5, 4, 0.1),
        n('neon.box', 'corner signs', 0, 0.3, 0.01, '0 = none'), { key: 'neon.boxFrame', label: 'frame around corner signs', kind: 'bool' }),
      ...grp('neon symbol', n('neon.symbolSize', 'symbol size', 0.15, 0.6, 0.01), { key: 'neon.glyph', label: 'clean glyph (not letters)', kind: 'bool' }, { key: 'neon.heavy', label: 'solid letters', kind: 'text' }, { key: 'neon.soft', label: 'edge letters', kind: 'text' }, n('neon.solidFrom', 'clean edge', 0.1, 0.9, 0.01, 'higher = less thin outline'),
        n('neon.dots', 'wild: coloured lights', 0, 16, 1), n('neon.wheel', 'back: colour wheel size', 0.3, 2, 0.05)),
      ...grp('neon field', { key: 'neon.field', label: 'field letters', kind: 'text' }, n('neon.fieldDensity', 'how full', 0, 1, 0.02), n('neon.fieldBright', 'brightness', 0, 1, 0.02),
        n('neon.fieldInside', 'inside the porthole', 0, 1.5, 0.05), n('neon.patches', 'bright / dark patches', 0, 1, 0.05),
        { key: 'neon.backField', label: 'back: fill with letters', kind: 'bool' },
        n('neon.fillBright', 'wheel / colour squares letters', 0, 1, 0.02)),
      ...grp('neon light', n('neon.glow', 'glow', 0, 2, 0.05), n('neon.glowSize', 'glow size', 0, 10, 0.5), n('neon.glowFrom', 'glow from brightness', 0, 1, 0.02),
        n('neon.scan', 'scan lines', 0, 1, 0.02)),
      ...grp('soft colours', color('red', 'red'), color('blue', 'blue'), color('yellow', 'yellow'), color('green', 'green'), color('white', 'white (wild, back)'),
        n('shadow', 'shadow depth', 0, 1, 0.05, 'dark + vivid end of each colour'), n('light', 'light end', 0, 1, 0.05, '1 = white'), color('body', 'card body')),
      ...grp('soft size', n('cols', 'width (letters)', 20, 70, 1), n('rows', 'height (letters)', 20, 70, 1), n('fontSize', 'letter size', 4, 10, 1), n('radius', 'round corners', 0, 8, 0.5)),
      ...grp('symbol', n('symbolSize', 'big symbol size', 0.2, 0.8, 0.01), n('cornerSize', 'corner symbol size', 0, 0.3, 0.01, '0 = no corner symbols'),
        n('weight', 'line thickness', 0, 0.2, 0.005, 'thicker = more inside letters'),
        n('minInk', 'gaps', 0.05, 0.6, 0.01, 'less cover than this = empty'),
        { key: 'inside', label: 'inside letters', kind: 'text' }, { key: 'edge', label: 'edge letters', kind: 'text' }),
      ...grp('border', { key: 'frame', label: 'border letters', kind: 'text' }, n('frameBright', 'border brightness', 0, 1, 0.05)),
      ...grp('behind', n('halo', 'halo size', 0, 1.2, 0.02), n('haloBright', 'halo brightness', 0, 1, 0.02), { key: 'haloLetters', label: 'halo letters', kind: 'text' },
        n('stars', 'stars', 0, 0.2, 0.005)),
      ...grp('light', n('glow', 'glow', 0, 1.5, 0.05), n('glowSize', 'glow size', 0, 8, 0.5), n('glowFrom', 'glow from brightness', 0, 1, 0.02),
        n('flashRate', 'flashing letters / s', 0, 6, 0.1)),
    ],
    mount(canvas) {
      return { stop: startCards(canvas) }
    },
  },
  {
    id: 'deck',
    name: 'playing cards (52 + jokers)',
    where: 'not in the app yet (a normal card deck for future games)',
    note: 'A normal playing-card deck in the same neon look as the UFO cards. Card size, body colour, fade and line width come from the "UFO cards" scene. Hearts + diamonds red, clubs + spades white. J / Q / K = letter-art portraits, joker = jester, back = neon diamond lattice. "show" = a few or the whole deck.',
    settings: DECK,
    knobs: [
      { key: 'show', label: 'show', kind: 'choice', options: { 'a few (real size)': 'some', 'whole deck (smaller)': 'all' } },
      { key: 'labels', label: 'names under cards', kind: 'bool' },
      ...grp('colours', color('red', 'red suits'), color('white', 'white suits'), color('accent', 'gold (crowns, emblems)')),
      { key: 'field', label: 'letters fill the card (like UFO)', kind: 'bool' },
      { key: 'courtStyle', label: 'J Q K big letter', kind: 'choice', options: { 'thin empty outline': 'outline', 'filled with letters': 'letters', 'outline + letters inside': 'both' } },
      ...grp('number cards', { key: 'pipStyle', label: 'suit signs', kind: 'choice', options: { 'thin empty outline (like UFO)': 'outline', 'filled with letters': 'letters' } }, n('pip', 'suit sign size', 0.08, 0.22, 0.005), n('aceSize', 'ace sign size (x)', 1, 3, 0.1),
        { key: 'fill', label: 'letters inside', kind: 'text' },
        n('fillBright', 'letter brightness', 0.3, 1, 0.02),
        n('clubHole', 'club: hole size', 0, 0.2, 0.005), n('clubOpen', 'club: letters left out', 0, 0.8, 0.05, 'higher = airier inside'), n('minInk', 'clean edge', 0.1, 0.9, 0.01, 'higher = smoother edge')),
      ...grp('corner signs', n('index', 'rank size', 0.04, 0.12, 0.005), n('cornerSuit', 'small suit size', 0.02, 0.09, 0.005)),
      ...grp('J Q K + joker', { key: 'inside', label: 'letters', kind: 'text' },
        n('faceBright', 'brightness', 0.3, 1, 0.02), { key: 'frame', label: 'frame around portraits', kind: 'bool' }),
      ...grp('sign line glow', n('lineGlow', 'glow strength', 0, 4, 0.1, '0 = off. Only the thin lines of the suit signs glow'), n('lineGlowSize', 'glow size (px)', 0, 10, 0.5)),
      ...grp('back', color('backA', 'colour A'), color('backB', 'colour B'), n('backStep', 'lattice size (letters)', 4, 24, 2),
        n('backBright', 'brightness', 0.3, 1, 0.02), n('medallion', 'medallion size', 0.1, 0.4, 0.01)),
      ...grp('light', n('glow', 'glow', 0, 1.5, 0.05), n('glowSize', 'glow size', 0, 8, 0.5), n('glowFrom', 'glow from brightness', 0, 1, 0.02)),
    ],
    mount(canvas) {
      return { stop: startDeck(canvas) }
    },
  },
  {
    id: 'aviator',
    name: 'aviator (plane + number)',
    where: 'game table Aviator',
    note: 'Bet, then take your money before the plane flies away. Play chips; ada, can and ece are pretend friends. "fly to 100x" shows a long flight.',
    settings: AVIATOR,
    knobs: [
      ...grp('plane (letters + grey = seagulls)', n('size', 'size', 0.04, 0.2, 0.005), n('tilt', 'follows the line', 0, 1, 0.05), n('bob', 'floating up and down', 0, 0.08, 0.005), n('prop', 'propeller speed', 0, 60, 1)),
      ...grp('line', color('line', 'colour'), n('climb', 'shape (1 = straight)', 1, 3, 0.1), n('field', 'letters under it', 0, 1, 0.02), n('wind', 'wind (px / s)', 0, 300, 5)),
      ...grp('number', color('gone', 'flew away'), color('gold', 'my win'), n('number', 'size', 0.08, 0.35, 0.01), n('dots', 'passing dots', 0, 1, 0.05)),
    ],
    mount(canvas) {
      const d = startAviator(canvas)
      return { stop: d.stop, actions: { 'fly to 100x': d.long } }
    },
  },
  {
    id: 'candles',
    name: 'coin candles (up / down)',
    where: 'game table Up / Down',
    note: 'Real old prices, a random piece. 12 new candles grow one by one.',
    settings: CANDLES,
    knobs: [
      ...grp('colours', color('up', 'up'), color('down', 'down')),
      ...grp('candles', n('body', 'width', 0.2, 1, 0.02), n('lines', 'outline brightness', 0.2, 1.5, 0.05)),
      ...grp('letters', { key: 'letters', label: 'letters', kind: 'text' }, n('fontSize', 'letter size (px)', 3, 8, 0.5), n('field', 'inside the candles', 0, 1, 0.05)),
      ...grp('lines + number', n('grid', 'price lines', 0, 0.4, 0.01), n('start', 'line of the bet', 0, 1, 0.05), n('number', 'big number', 0.05, 0.3, 0.01)),
    ],
    mount(canvas) {
      const d = startCandles(canvas)
      return { stop: d.stop, actions: { 'new chart': d.again } }
    },
  },
  {
    id: 'roulette',
    name: 'roulette (wheel + table)',
    where: 'studio only (a first try)',
    note: 'European roulette with play chips. Pick a chip, click the table (on a line between fields = both of them, right click = take it back), then spin. The number is chosen fairly BEFORE the ball runs. "Black" is white, because the table is black.',
    settings: ROULETTE,
    knobs: [
      { key: 'look', label: 'look', kind: 'choice', options: { 'neat (flat, plain)': 'neat', 'detail (bowl, rays, letters)': 'detail' } },
      ...grp('colours', color('red', 'red'), color('black', 'black (white here)'), color('green', 'zero'), color('line', 'lines'), color('win', 'winning number')),
      ...grp('wheel', n('tilt', 'look from above (degrees)', 35, 90, 1), n('idle', 'quiet turning', 0, 1, 0.02), n('ball', 'ball size', 0.012, 0.045, 0.001), n('trail', 'light behind the ball', 0, 2, 0.1)),
      ...grp('lines', n('bright', 'main lines', 0.05, 1, 0.01, '0.23 = the lines of the menu'), n('dim', 'quiet lines', 0, 1, 0.01), n('numbers', 'numbers', 0.3, 1.3, 0.05), n('glow', 'glow of the lines', 0, 1, 0.05), n('winGlow', 'glow of the winning number', 0, 1, 0.05), n('glowSize', 'glow size (px)', 0, 14, 0.5)),
      ...grp('letters', { key: 'letters', label: 'letters', kind: 'text' }, n('fontSize', 'letter size (px)', 3, 8, 0.5), n('field', 'pockets + numbers', 0, 1, 0.02), n('fieldDim', 'bowl + big fields', 0, 1, 0.02)),
      ...grp('rules', { key: 'partage', label: 'zero: half of red / black, even / odd, low / high comes back', kind: 'bool' }),
      ...grp('sound (the dice knocks)', n('volume', 'volume', 0, 1, 0.05), n('pitch', 'pitch', 0.5, 2.5, 0.05), n('body', 'wood', 0, 2, 0.1)),
    ],
    mount(canvas) {
      const d = startRoulette(canvas)
      return { stop: d.stop, actions: { spin: d.spin } }
    },
  },
  {
    id: 'okey',
    name: 'okey tiles (106 + rack)',
    where: 'studio only (for an okey game later)',
    note: '4 colours x 1-13, the false joker (star), the back, and a rack with a hand: move the mouse over it. The "black" tiles are white, because the table is black. "compare designs" shows all designs, big and at real size.',
    settings: OKEY,
    knobs: [
      { key: 'design', label: 'tile design', kind: 'choice', options: { 'neat (flat, plain)': 'neat', 'slab (thick, empty number)': 'slab', 'card (flat)': 'card', 'solid (number made of letters)': 'solid', 'cut (cut corners)': 'cut' } },
      ...grp('colours', color('red', 'red'), color('blue', 'blue'), color('yellow', 'yellow'), color('black', 'black (white here)'), color('joker', 'false joker'), color('line', 'tile + rack')),
      ...grp('tile', n('size', 'width (px)', 30, 90, 1), n('tall', 'height / width', 1.1, 1.8, 0.02), n('thick', 'thickness', 0, 0.3, 0.01), n('cut', 'cut corners', 0.05, 0.35, 0.01)),
      ...grp('neat design', n('neatNumber', 'number size', 0.3, 0.75, 0.01), n('neatPale', 'how pale the colours are', 0, 1, 0.02, '0 = pure, 1 = grey'), n('neatBright', 'number brightness', 0.4, 1.4, 0.02), n('neatEdge', 'line of the tile', 0.05, 1, 0.01, '0.23 = the lines of the menu'), n('neatDot', 'dot under the number', 0, 0.12, 0.005, '0 = none')),
      ...grp('number + sign', n('number', 'number size', 0.35, 0.85, 0.01), n('numberBright', 'brightness', 0.4, 1.8, 0.05), { key: 'sign', label: 'sign under it', kind: 'choice', options: { 'circle (classic)': 'ring', 'every colour its own': 'shapes' } }, n('signSize', 'sign size', 0.05, 0.25, 0.01)),
      ...grp('lines', n('lineWidth', 'line width (px)', 0.5, 3, 0.25), n('edgeBright', 'edge brightness', 0.1, 1.5, 0.05), n('tint', 'edge in its colour', 0, 1, 0.05), n('glow', 'glow strength', 0, 1, 0.05), n('numberGlow', 'glow of the numbers', 0, 1, 0.02), n('glowSize', 'glow size (px)', 0, 14, 0.5)),
      ...grp('letters', { key: 'letters', label: 'letters', kind: 'text' }, n('fontSize', 'letter size (px)', 3, 8, 0.5), n('field', 'on the tile', 0, 1, 0.02), n('fill', 'inside the number (solid)', 0, 1.5, 0.05), n('rack', 'on the rack', 0, 1, 0.02)),
    ],
    mount(canvas) {
      const d = startOkey(canvas)
      return { stop: d.stop, actions: { 'compare designs': d.compare } }
    },
  },
  {
    id: 'tombala',
    name: 'tombala (cards + bag)',
    where: 'game table Tombala',
    note: 'The real game screen: you play against three bots. Click the numbers that came, press "check" for the next one. "auto" is chosen before the game.',
    settings: TOMBALA,
    knobs: [
      ...grp('colours', color('card1', 'first card'), color('card2', 'second card'), color('card3', 'third card'), n('pale', 'how pale', 0, 1, 0.02, '0 = pure, 1 = grey'), n('bright', 'brightness', 0.4, 1.3, 0.02)),
      { key: 'tint', label: 'card colour', kind: 'choice', group: 'card', options: { 'plain (grey lines)': 'plain', 'coloured lines': 'lines', 'coloured empty fields': 'fields', 'whole card coloured': 'full' } },
      ...grp('card', n('tintBright', 'strength of the card colour', 0.1, 1, 0.05), n('field', 'height of a field (px)', 28, 56, 1), n('number', 'number size (px)', 11, 28, 1), n('lines', 'lines', 0.05, 1, 0.01, '0.23 = the lines of the menu'), n('empty', 'empty fields', 0, 0.5, 0.01)),
      { key: 'shape', label: 'marked number', kind: 'choice', group: 'marked', options: { 'round counter': 'round', 'square counter': 'square', 'only a ring': 'ring' } },
      ...grp('marked', n('counter', 'size (px)', 16, 40, 1), { key: 'fullRow', label: 'fill a full row', kind: 'bool' }),
      ...grp('drawn number', n('ball', 'circle (px)', 60, 160, 2), n('ballNumber', 'number size (px)', 20, 80, 1)),
      ...grp('board of 90', n('board', 'number size (px)', 9, 16, 0.5), n('notOut', 'numbers still in the bag', 0, 0.8, 0.01)),
      ...grp('sound', n('volume', 'volume', 0, 1, 0.05), n('pitch', 'pitch', 0.5, 1.6, 0.05)),
    ],
    mount: mountTombala,
  },
  {
    id: 'ludo',
    name: 'ludo board (kızma birader)',
    where: 'game table Kızma Birader',
    note: 'Four bots play, so you see the pawns walk, hit and come home.',
    settings: LUDO,
    knobs: [
      { key: 'pawn', label: 'pawn design', kind: 'choice', options: { 'root (your drawing)': 'root', 'sign (flat, like the card signs)': 'sign', 'trooper (helmet + visor)': 'trooper', 'stack (floating plates + cube)': 'stack', 'crystal (pyramid + floating diamond)': 'crystal', 'sentinel (waist, ring, gem)': 'sentinel', 'obelisk (split blade)': 'obelisk' } },
      ...grp('colours', color('colorA', 'player 1'), color('colorB', 'player 2'), color('colorC', 'player 3'), color('colorD', 'player 4'), color('line', 'normal squares')),
      ...grp('lines', n('lineWidth', 'line width (px)', 0.5, 3, 0.25), n('lineBright', 'normal squares', 0.1, 1.5, 0.05), n('colorBright', 'coloured squares', 0.1, 1.5, 0.05), n('glow', 'glow strength', 0, 2, 0.05), n('glowSize', 'glow size (px)', 0, 20, 1), n('glints', 'running lights', 0, 4, 0.2)),
      ...grp('squares', n('square', 'size', 0.3, 0.48, 0.01), n('cut', 'cut corners', 0, 0.3, 0.01), { key: 'arrows', label: 'arrows', kind: 'bool' }),
      ...grp('letters', { key: 'letters', label: 'letters', kind: 'text' }, n('fontSize', 'letter size (px)', 3, 8, 0.5), n('fieldBright', 'in normal squares', 0, 1, 0.05), n('fieldColor', 'in coloured squares', 0, 1, 0.05)),
      ...grp('pawns', n('pawnSize', 'size', 0.6, 1.4, 0.05), n('pawnLetters', 'letters on the sides', 0, 2, 0.1), n('pawnEdges', 'inner lines', 0, 1, 0.05), n('pawnGlow', 'glow', 0, 2, 0.05), n('pawnGap', 'black space around (px)', 0, 6, 0.5), n('spin', 'head turns', 0, 3, 0.1), n('hop', 'hop height', 0, 1, 0.05)),
    ],
    mount(canvas) {
      const d = startLudo(canvas)
      return { stop: d.stop, actions: { 'compare pawns': d.compare, 'new game': d.fresh } }
    },
  },
  {
    id: 'dice',
    name: 'dice (shake + throw)',
    where: 'studio only (for the dice games later)',
    note: 'Hold the mouse on the tray and shake, let go = throw (towards where you were moving). A quick click = a small throw. The numbers are chosen fairly BEFORE the throw, the shaking never changes them. Same lines and glow as the playing cards.',
    settings: DICE,
    knobs: [
      n('count', 'how many dice', 1, 6, 1),
      ...grp('colours', color('line', 'lines + letters'), color('pip', 'pips'), n('fade', 'paler', 0, 0.8, 0.05)),
      ...grp('die', n('size', 'die size', 0.5, 1.3, 0.05), n('round', 'round corners', 0, 0.4, 0.02), n('lineWidth', 'line width (px)', 0.5, 3, 0.25),
        { key: 'pipStyle', label: 'pips', kind: 'choice', options: { 'thin outline (like the cards)': 'outline', 'filled with letters': 'letters', 'outline + letters': 'both' } },
        n('pipSize', 'pip size', 0.08, 0.26, 0.01)),
      ...grp('letters on the sides', { key: 'fill', label: 'letters', kind: 'text' }, n('fontSize', 'letter size (px)', 4, 9, 0.5), n('fillBright', 'brightness', 0, 1, 0.02), n('fillGaps', 'left out', 0, 0.8, 0.05)),
      ...grp('light', n('shade', 'dark sides', 0, 1, 0.05, '0 = every side equally bright'), n('glow', 'glow strength', 0, 3, 0.1), n('glowSize', 'glow size (px)', 0, 14, 0.5)),
      ...grp('table', n('tilt', 'look from above (degrees)', 30, 80, 1), { key: 'tray', label: 'tray lines', kind: 'bool' }, n('floor', 'floor letters', 0, 1, 0.05, 'the letters under a die show how high it is'),
        n('sparks', 'sparks on a hit', 0, 2, 0.1)),
      ...grp('throw', n('gravity', 'gravity', 15, 80, 1, 'less = floats longer'), n('bounce', 'bounce', 0, 0.7, 0.02), n('friction', 'grip of the table', 0.1, 0.9, 0.02), n('speed', 'throw speed', 0.5, 1.6, 0.05)),
      ...grp('shaking', n('shakeMove', 'rattle', 0, 0.5, 0.02), n('shakeSpin', 'spin', 0, 20, 0.5)),
      ...grp('sound', n('volume', 'volume', 0, 1, 0.05, '0 = no sound'), n('pitch', 'pitch', 0.5, 1.8, 0.05, 'lower = bigger, heavier dice'), n('body', 'wood of the table', 0, 2, 0.1), n('rattle', 'clicks while shaking', 0, 2, 0.1)),
    ],
    mount(canvas) {
      const d = startDice(canvas)
      return { stop: d.stop, actions: { 'throw': () => d.roll() } }
    },
  },
  {
    id: 'tankview',
    name: 'aquarium tank (surface + floor)',
    where: 'aquarium environment (behind the fish), local for now',
    note: 'Buttons above = put that fish in; click the water = food. The 3D box of the aquarium in letters: layered water surface (own brightness per layer, white glints, dim layers under it), light beams coming down, pebbles = one round letter each in tight rows (bright row at the front, fading below), moving light (caustics) on them. Change "seed" for other beam places. Stones + plants: scene "aquarium decor".',
    settings: TANKVIEW,
    knobs: [
      ...grp('tank + glass',
        n('fontSize', 'letter size', 4, 14, 1),
        n('fps', 'frames per second (water, floor)', 10, 60, 1),
        n('plantFps', 'frames per second (plants)', 10, 120, 1),
        n('backScale', 'back wall size', 0.5, 0.98, 0.01, 'smaller = deeper box'),
        n('horizon', 'eye height', 0.1, 0.9, 0.01, 'up = more floor, down = more surface'),
        n('topY', 'glass top', 0, 0.3, 0.005),
        n('bottomY', 'glass bottom', 0.7, 1, 0.005),
        n('margin', 'side space', 0, 0.2, 0.005),
        color('glassColor', 'glass colour'),
        n('glassAlpha', 'glass strength', 0, 1, 0.05)),
      ...grp('water surface',
        color('surfaceColor', 'surface colour'),
        n('surfaceBright', 'surface brightness', 0, 1, 0.05),
        n('waveSpeed', 'wave speed', 0, 3, 0.05),
        n('waveSize', 'wave size', 0.3, 3, 0.05),
        { key: 'surfaceLetters', label: 'surface letters', kind: 'text', hint: 'low wave -> high wave' },
        color('glintColor', 'glint colour', 'bright wave tops'),
        n('glintAt', 'glints from wave height', -1, 1, 0.05, 'higher = fewer glints'),
        n('surfaceBands', 'surface layers', 1, 16, 1),
        n('dashLength', 'dash length', 1, 20, 1, 'letters'),
        n('surfaceGaps', 'surface gaps', 0, 0.9, 0.01),
        n('drift', 'dash slide speed', 0, 3, 0.05),
        n('underDepth', 'layers under the surface', 0, 0.25, 0.005, 'part of the height'),
        n('underBright', 'under layers brightness', 0, 1.5, 0.05)),
      ...grp('light beams',
        color('beamColor', 'beam colour'),
        n('beams', 'beams', 0, 14, 1),
        n('beamBright', 'beam brightness', 0, 1.5, 0.05),
        n('beamWidth', 'beam width', 0.005, 0.1, 0.005),
        n('beamSlant', 'beam slant', -0.8, 0.8, 0.02, '0 = straight down'),
        n('beamSway', 'beam sway', 0, 2, 0.05),
        n('beamSpeed', 'beam sway speed', 0, 2, 0.05),
        n('beamReach', 'beam length', 0.2, 1, 0.05, '1 = to the floor'),
        { key: 'beamLetters', label: 'beam letters', kind: 'text', hint: 'faint -> bright' },
        n('seed', 'seed (places)', 1, 99, 1)),
      ...grp('floor (pebbles)',
        color('floorColor', 'pebble colour'),
        n('floorBright', 'pebble brightness', 0, 1.5, 0.05),
        n('pebbleFont', 'floor letter size (pebbles + moss)', 4, 16, 1, 'the whole aquarium floor'),
        n('pebbleGaps', 'pebble gaps', 0, 0.8, 0.01),
        n('floorTop', 'floor surface brightness', 0, 1, 0.05, 'behind the bright row'),
        n('bedHeight', 'gravel bed height', 0, 0.15, 0.005, 'seen through the front glass'),
        n('bedPeak', 'bright row position', 0, 1, 0.05, '0 = top of the bed, 1 = bottom'),
        n('bedFade', 'fade below the bright row', 0.3, 5, 0.1, 'bigger = faster'),
        { key: 'pebbleLetters', label: 'pebble letters', kind: 'text', hint: 'one letter = one pebble' },
        { key: 'pebbleFar', label: 'pebble letters (far)', kind: 'text' },
        n('caustics', 'floor light pattern', 0, 1.5, 0.05),
        n('causticSize', 'light pattern size', 0.3, 3, 0.05)),
    ],
    mount: mountTank,
  },
  {
    id: 'decor',
    name: 'aquarium decor (stones + plants)',
    where: 'aquarium environment (behind the fish), local for now',
    note: 'Stones, plants, wood, anemone and moss. Folder "seed + layout": one tank seed makes the whole layout (0 = standard = aquarium-v1, the list DECOR_ITEMS in decor.ts); "new seed" = a random new tank, "standard" = back to ours. The other folders = how the objects LOOK. Fish buttons = put that fish in.',
    settings: DECOR,
    knobs: [
      ...grp('seed + layout',
        n('layoutSeed', 'tank seed', 0, 9999, 1, '0 = standard (aquarium-v1); "new seed" button = a random one'),
        n('layoutOpen', 'open water in the middle', 0, 0.3, 0.01),
        n('layoutPlants', 'plants (more / fewer)', 0.3, 2, 0.05),
        n('layoutStones', 'stones (more / fewer)', 0, 2, 0.05),
        n('layoutMoss', 'moss patches (more / fewer)', 0, 2, 0.05),
        n('layoutCorals', 'corals (more / fewer)', 0, 2, 0.05),
        n('layoutSprigs', 'short single plants (more / fewer)', 0, 3, 0.05),
        n('layoutSizeVary', 'size spread', 0, 0.5, 0.01)),
      ...grp('seed: colours',
        n('colorVary', 'colour change per seed', 0, 2, 0.05, '0 = standard colours for every seed'),
        n('colorHue', 'hue slide (degrees)', 0, 45, 1, 'red plants x1.8, anemone x1.5, coral x1.4, navy x1.2, wood x0.6'),
        n('colorSat', 'colour strength (+-)', 0, 0.6, 0.01),
        n('colorLight', 'brightness (+-)', 0, 0.2, 0.005),
        n('stoneTint', 'stone warm / cool tint', 0, 0.3, 0.01),
        n('plantPale', 'plants + moss: max paler than standard', 0, 0.5, 0.01, '0 = never paler, only stronger')),
      ...grp('seed: own tone per plant',
        n('toneHue', 'hue difference (degrees)', 0, 25, 0.5, 'each plant a little different from its family colour'),
        n('toneSat', 'colour strength difference', 0, 0.4, 0.01),
        n('toneLight', 'brightness difference', 0, 0.12, 0.005)),
      ...grp('show / hide',
        { key: 'showStones', label: 'stones', kind: 'bool' },
        { key: 'showPlants', label: 'green plants', kind: 'bool' },
        { key: 'showRed', label: 'red plants', kind: 'bool' },
        { key: 'showNavy', label: 'dark navy plants', kind: 'bool' },
        { key: 'showWood', label: 'driftwood', kind: 'bool' },
        { key: 'showAnemone', label: 'sea anemone', kind: 'bool' },
        { key: 'showCoral', label: 'corals', kind: 'bool' },
        { key: 'showMoss', label: 'moss carpet', kind: 'bool' },
        n('backDim', 'far objects darker', 0, 1, 0.05)),
      ...grp('stones: colour + letters',
        color('stoneColor', 'stone colour'),
        color('stoneEdge', 'stone rim colour'),
        n('stoneBright', 'stone brightness', 0, 1.5, 0.05),
        { key: 'stoneLetters', label: 'stone letters', kind: 'text', hint: 'dark -> bright' }),
      ...grp('stones: shape',
        n('stoneLumps', 'stone bumps', 0, 0.5, 0.01),
        n('stoneGrain', 'stone roughness', 0, 1, 0.05)),
      ...grp('stones: light + volume',
        n('stoneLight', 'stone light (top left)', 0, 2, 0.05),
        n('stoneVolume', 'stone roundness (light / dark)', 0, 1.5, 0.05),
        n('stoneShadow', 'stone shadow side', 0, 1, 0.05),
        n('stoneBounce', 'stone glow lower right', 0, 1, 0.05),
        n('stoneCaustic', 'light pattern on stones', 0, 1.5, 0.05)),
      ...grp('stones: light lines',
        n('stoneRim', 'stone rim brightness', 0, 1.5, 0.05),
        n('stoneLine', 'light line (lit side)', 0, 1.5, 0.05),
        n('stoneRidge', 'ridge line brightness', 0, 1.5, 0.05),
        n('stoneRidgeGlow', 'ridge line glow', 0, 1, 0.05)),
      ...grp('moss on stones + wood',
        n('stoneMoss', 'moss on the stones', 0, 1, 0.05, '0 = none'),
        n('woodMoss', 'moss on the wood', 0, 1, 0.05, '0 = none'),
        n('stoneMossDark', 'moss brightness', 0.1, 1.5, 0.05, 'compared to the floor moss'),
        color('mossLit', 'moss lights colour'),
        n('mossLitBright', 'moss lights brightness', 0, 2, 0.05),
        n('mossGlow', 'moss lights glow', 0, 20, 0.5, 'px, 0 = off'),
        n('mossTwinkle', 'moss lights (how many)', 0, 1, 0.05, 'part of the top moss spots'),
        n('twinkleSpeed', 'moss lights speed', 0.1, 4, 0.05)),
      ...grp('driftwood',
        color('woodColor', 'wood colour'),
        color('woodEdge', 'wood top edge colour'),
        n('woodBright', 'wood brightness', 0, 1.5, 0.05),
        n('woodThick', 'wood thickness', 0.3, 2.5, 0.05),
        { key: 'woodLetters', label: 'wood letters', kind: 'text', hint: 'dark -> bright' }),
      ...grp('green plants',
        color('plantColor', 'colour'),
        color('plantTip', 'top colour (young leaves, edges)'),
        n('plantHeight', 'plant height', 0.3, 2, 0.05, '1 = as placed'),
        n('stems', 'stems per plant', 1, 12, 1),
        n('leafSize', 'leaf length', 0.02, 0.3, 0.005, 'part of the plant height'),
        n('leafWidth', 'leaf width', 0.1, 0.8, 0.01, 'compared to its length'),
        n('leafEvery', 'leaf every N rows', 1, 8, 1, 'smaller = more leaves'),
        n('leafUp', 'leaf angle up', 0, 1, 0.05)),
      ...grp('red plants',
        color('redColor', 'colour'),
        color('redTip', 'top colour (young leaves, edges)'),
        n('redBright', 'brightness', 0, 3, 0.05, '1 = like the other plants'),
        n('redGlow', 'glow', 0, 3, 0.05, 'x the plant glow; 0 = none, 3 = very strong'),
        n('redHeight', 'plant height', 0.3, 2, 0.05, '1 = as placed'),
        n('redStems', 'stems per plant', 1, 12, 1),
        n('redLeaf', 'leaf length', 0.02, 0.3, 0.005, 'part of the plant height'),
        n('redLeafWidth', 'leaf width', 0.1, 0.8, 0.01, 'compared to its length'),
        n('redLeafEvery', 'leaf every N rows', 1, 8, 1, 'smaller = more leaves'),
        n('redLeafUp', 'leaf angle up', 0, 1, 0.05)),
      ...grp('dark navy plants',
        color('navyColor', 'colour'),
        color('navyTip', 'top colour (young leaves, edges)'),
        n('navyBright', 'brightness', 0, 3, 0.05, '1 = like the other plants'),
        n('navyGlow', 'glow', 0, 3, 0.05, 'x the plant glow; 0 = none, 3 = very strong'),
        n('navyHeight', 'plant height', 0.3, 2, 0.05, '1 = as placed'),
        n('navyStems', 'stems per plant', 1, 12, 1),
        n('navyLeaf', 'leaf length', 0.02, 0.3, 0.005, 'part of the plant height'),
        n('navyLeafWidth', 'leaf width', 0.1, 0.8, 0.01, 'compared to its length'),
        n('navyLeafEvery', 'leaf every N rows', 1, 8, 1, 'smaller = more leaves'),
        n('navyLeafUp', 'leaf angle up', 0, 1, 0.05)),
      ...grp('fish vs plants',
        n('plantPush', 'plants bend away from fish', 0, 3, 0.05, '0 = off'),
        n('pushReach', 'how close the fish must be', 0.3, 3, 0.05),
        n('pushSpring', 'swing back speed', 0.2, 3, 0.05)),
      ...grp('wave (double-click)',
        n('wavePlants', 'how hard plants sway', 0, 4, 0.05, '0 = off'),
        n('waveSpeed', 'ring speed', 0.1, 3, 0.05, 'tank heights / s'),
        n('waveLength', 'ring width', 0.05, 1, 0.01, 'wider = softer sway'),
        n('waveLife', 'fades after', 0.2, 5, 0.05, 's'),
        n('waveReach', 'reach', 0.1, 2, 0.05, 'half as strong this far (tank heights)'),
        n('fleeSpeed', 'fish dart speed', 0, 8, 0.1, 'extra, x normal'),
        n('fleeTime', 'fish flee time', 0.2, 5, 0.1, 's'),
        n('loudRange', 'loud voice wave: range', 1, 5, 0.1, 'x reach + life (from the left)')),
      ...grp('wave: how it looks',
        n('waveShow', 'ring brightness', 0, 3, 0.05, '0 = invisible'),
        n('waveRings', 'rings', 1, 6, 1, 'thin rings travelling together'),
        n('waveGap', 'space between rings', 1, 15, 0.5, 'letter sizes'),
        n('waveFont', 'letter size', 3, 12, 1),
        color('waveColor', 'colour (dim parts)'),
        color('waveLight', 'colour (bright parts)'),
        color('waveFlash', 'flashing letters'),
        n('waveGlow', 'glow', 0, 20, 0.5, 'soft band width, 0 = off'),
        n('waveWobble', 'wavy line', 0, 0.5, 0.01)),
      ...grp('anemone: colours',
        color('anemBase', 'root + body colour'),
        color('anemMid', 'middle colour'),
        color('anemTip', 'tip colour'),
        n('anemBright', 'brightness', 0, 2, 0.05),
        n('anemGlow', 'glow', 0, 20, 0.5, 'px, like the plants, 0 = off')),
      ...grp('anemone: shape',
        n('anemTentacles', 'tentacles', 6, 160, 1),
        n('anemLength', 'tentacle length', 0.3, 2, 0.05, '1 = as placed'),
        n('anemThick', 'tentacle thickness', 0.3, 3, 0.05),
        n('anemFan', 'open to the sides', 0, 2, 0.05),
        { key: 'anemLetters', label: 'inside letters', kind: 'text' },
        { key: 'anemEdge', label: 'edge letters', kind: 'text' },
        { key: 'anemTips', label: 'tip letters', kind: 'text' }),
      ...grp('anemone: motion + light',
        n('anemWave', 'wave', 0, 3, 0.05),
        n('anemSpeed', 'wave speed', 0, 3, 0.05),
        n('anemPulse', 'light running up', 0, 2, 0.05, '0 = none'),
        n('anemPulseSpeed', 'light speed', 0.1, 4, 0.05)),
      ...grp('anemone: light dots',
        color('anemDot', 'dot colour'),
        n('anemDots', 'how many', 0, 100, 1),
        n('anemDotRise', 'how high they float', 0.1, 2, 0.05),
        n('anemDotLife', 'life (seconds)', 0.5, 12, 0.5),
        { key: 'anemDotLetters', label: 'dot letters', kind: 'text', hint: 'small -> big' }),
      ...grp('coral: colours',
        color('coralColor', 'branch colour'),
        color('coralLight', 'lit side'),
        color('coralDark', 'shadow side'),
        color('coralTip', 'light tips + polyps'),
        color('coralTipShade', 'tips in the shadow'),
        n('coralBright', 'brightness', 0, 2, 0.05),
        n('coralGlow', 'glow', 0, 20, 0.5, 'px, like the plants, 0 = off')),
      ...grp('coral: shape',
        n('coralHeight', 'height', 0.3, 2, 0.05, '1 = as placed'),
        n('coralBranches', 'side branches', 0, 80, 1),
        n('coralGap', 'free space between branches', 0.03, 0.2, 0.005),
        n('coralThick', 'branch thickness', 0.3, 2.5, 0.05),
        n('coralFan', 'open to the sides', 0.2, 2, 0.05),
        n('coralVary', 'difference between corals', 0, 1.5, 0.05, 'tank seeds only: fan / bush / antler shapes; 0 = all like the standard one')),
      ...grp('coral: tips, polyps, motion',
        n('coralWhite', 'light part of the tips', 0, 0.8, 0.02),
        n('coralPolyps', 'polyps', 0, 1, 0.05, 'they close when a fish is near; 0 = none'),
        n('coralSway', 'sway', 0, 3, 0.05, 'stiff: only the upper branches move')),
      ...grp('coral: letters',
        { key: 'coralLetters', label: 'inside letters', kind: 'text', hint: 'dark -> bright' },
        { key: 'coralTipLetters', label: 'edge + tip letters', kind: 'text' },
        { key: 'coralPolypLetters', label: 'polyp letters', kind: 'text', hint: 'closed -> open' }),
      ...grp('plants: all',
        n('plantBright', 'plant brightness', 0, 2, 0.05),
        n('plantGlow', 'plant glow', 0, 20, 0.5, 'px, 0 = off'),
        n('plantCover', 'plants hide the stone behind them', 0, 1, 0.05, '1 = plant looks solid in front of stones, 0 = letters mix'),
        n('plantSpread', 'plant width', 0.2, 3, 0.05),
        n('branches', 'side branches', 0, 1, 0.05, 'chance per stem'),
        n('flutter', 'leaf flutter', 0, 2, 0.05),
        n('sway', 'sway', 0, 3, 0.05),
        n('swaySpeed', 'sway speed', 0, 3, 0.05),
        { key: 'leafLetters', label: 'leaf inside letters', kind: 'text' },
        { key: 'leafTips', label: 'leaf edge letters', kind: 'text' }),
      ...grp('moss carpet (floor)',
        color('mossColor', 'moss colour'),
        color('mossTip', 'moss top colour'),
        n('mossBright', 'moss brightness', 0, 1.5, 0.05),
        n('mossHeight', 'moss height', 0.05, 0.8, 0.01),
        n('mossGaps', 'moss gaps', 0, 0.8, 0.01),
        { key: 'mossLetters', label: 'moss letters', kind: 'text' }),
    ],
    mount: mountDecor,
  },
  {
    id: 'fish3',
    name: 'fish v3 (clownfish, video shape + decor colours)',
    where: 'studio only (fish v2 clownfish, coloured like the decor)',
    note: 'Shape, letters and movement = the fish v2 clownfish (video sheet). Colour = a second sheet made from the same 3D fish (clown3dp.webp, tools/fish3d.py --parts): it tells for every letter if it is a white band, a dark edge or orange, and how much light falls there. Every letter gets its own colour from a gradient (dark orange -> orange -> light orange, white -> blue-grey), soft glow, a few letters flash. Letters move with the fish, dark body behind them. Click the water = food.',
    settings: FISH3,
    knobs: FISH3_KNOBS,
    mount: (canvas, stage) => mountTankV3(canvas, stage, 'clown'),
  },
  {
    id: 'fish3angel',
    name: 'fish v3 (angelfish, video shape + decor colours)',
    where: 'studio only (fish v2 angelfish, coloured like the decor)',
    note: 'Same as fish v3 clownfish, for the angelfish: shape, letters and movement = the fish v2 angelfish (video sheet), colour = its parts sheets (angel3dp / angel3dq.webp, tools/fish3d.py --parts). Silver body (blue-grey shadow -> silver -> white), dark slate stripes, pale gold flashes, glow, side fin with a frame, eye. Click the water = food.',
    settings: FISH3_ANGEL,
    knobs: FISH3_KNOBS,
    mount: (canvas, stage) => mountTankV3(canvas, stage, 'angel'),
  },
  {
    id: 'fish3rainbow',
    name: 'fish v3 (rainbowfish, video shape + decor colours)',
    where: 'studio only (fish v2 rainbowfish, coloured like the decor)',
    note: 'Same as fish v3 clownfish, for the rainbowfish: shape, letters and movement = the fish v2 rainbowfish (video sheet), colour = its parts sheets (rainbow3dp / rainbow3dq.webp). Vivid blue head blending into a warm orange tail (tail colour knobs), shiny scales white, pink-gold flashes, glow, side fin with a frame, eye. Click the water = food.',
    settings: FISH3_RAINBOW,
    knobs: FISH3_KNOBS,
    mount: (canvas, stage) => mountTankV3(canvas, stage, 'rainbow'),
  },
  {
    id: 'fish3tang',
    name: 'fish v3 (blue tang "Dory", video shape + decor colours)',
    where: 'app aquarium + studio',
    note: 'Same as fish v3 clownfish, for the blue tang (Dory): video Pexels 11403624, cut out by colour (tools/fish_sprite.py --color blue), 3D sheet tang3dv + parts sheets tang3dp / tang3dq. Royal blue body, black band = dark parts, short change to a yellow tail fin (tail colour knobs: tail starts at / tail change length), pale cyan flashes, glow, drawn side fin, painted eye. Click the water = food.',
    settings: FISH3_TANG,
    knobs: FISH3_KNOBS,
    mount: (canvas, stage) => mountTankV3(canvas, stage, 'tang'),
  },
  {
    id: 'fish3betta',
    name: 'fish v3 (betta, video shape + decor colours)',
    where: 'app aquarium + studio',
    note: 'Same as fish v3 clownfish, for the betta (Siamese fighting fish): video Pexels 37685390, cut out by colour (tools/fish_sprite.py --color red), 3D sheet betta3dv + parts sheets betta3dp / betta3dq. White body, vivid red waving fins with white tips; every fish has its own red patches ("new pattern"; amount = pattern knobs, colour = dark parts). Click the water = food.',
    settings: FISH3_BETTA,
    knobs: FISH3_KNOBS,
    mount: (canvas, stage) => mountTankV3(canvas, stage, 'betta'),
  },
  {
    id: 'fish2',
    name: 'fish v2',
    where: 'studio only for now (aquarium fish, version 2)',
    note: 'STYLIZED 3D fish designed from the rainbowfish video (tools/fish3d.py): rendered in advance from 25 angles x 12 swim frames; the app only picks / blends pictures, the other half is mirrored. Slow steering turns through the depth. "turn now" = next point behind it.',
    settings: FISH2,
    knobs: [
      { key: 'kind', label: 'fish', kind: 'choice', options: { 'rainbowfish (video skin)': 'rainbow-video', 'rainbowfish (stylized)': 'rainbow', 'angelfish (video skin)': 'angel-video', 'clownfish (video skin)': 'clown-video' } },
      n('size', 'size (length)', 0.04, 0.6, 0.005, 'part of the screen height'),
      n('fontSize', 'letter size', 3, 16, 1, 'smaller = more detail'),
      n('brightness', 'brightness', 0.3, 3, 0.05),
      n('contrast', 'contrast', 0.3, 3, 0.05),
      { key: 'letters', label: 'letters', kind: 'choice', options: { symbols: LETTER_SETS.symbols, mixed: LETTER_SETS.mixed, all: LETTER_SETS.all } },
      n('edge', 'edge sharpness', 1, 4, 0.1),
      n('minInk', 'min ink', 0, 0.5, 0.01),
      n('levels', 'grey steps', 0, 8, 1, '0 = all'),
      { key: 'blocks', label: 'block layer', kind: 'bool' },
      n('blockMix', 'block strength', 0, 1, 0.01),
      n('blockFrom', 'blocks from brightness', 0, 0.9, 0.01),
      color('color', 'colour'),
      { key: 'shineOn', label: 'shine look on', kind: 'choice', options: { off: 'off', 'clownfish only': 'clown-video', 'angelfish only': 'angel-video', 'rainbowfish only': 'rainbow-video', all: 'all' } },
      n('shineFrom', 'shine from brightness', 0.2, 1, 0.01, 'lower = more letters shine white'),
      color('shineColor', 'shine colour'),
      n('shineContrast', 'shine contrast', 1, 3, 0.05, 'extra contrast for these fish'),
      n('glow', 'glow', 0, 4, 0.1, 'letter widths'),
      n('shimmer', 'twinkle', 0, 1, 0.05),
      n('sparks', 'sparkles per second', 0, 20, 0.5),
      n('speed', 'swim speed', 0.01, 0.5, 0.005, 'screen heights per second'),
      n('swimSpeed', 'tail speed', 0.2, 3, 0.05),
      n('turnRate', 'turn speed (deg/s)', 5, 120, 1, 'small = slow, wide curves'),
      { key: 'blend', label: 'blend angles', kind: 'bool' },
      n('climb', 'climb (deg)', 0, 80, 1, 'steepest up / down path while wandering'),
      n('climbChase', 'climb to food (deg)', 0, 85, 1, 'click an empty spot = food'),
      n('pitchRate', 'nose turn (deg/s)', 10, 200, 5, 'how fast it turns up / down'),
      n('wander', 'up / down', 0, 0.8, 0.01),
      n('tankDepth', 'aquarium depth', 0, 1.5, 0.05),
      n('depth', 'far = smaller', 0, 0.9, 0.01),
      n('restChance', 'rest chance', 0, 1, 0.05),
      pair('rest', 'rest time (s)', 0, 15, 0.5),
      { key: 'bubbles', label: 'bubbles', kind: 'bool' },
      pair('bubbleEvery', 'bubbles every (s)', 0.5, 20, 0.5),
    ],
    mount(canvas) {
      const run = startFish2(canvas)
      return { stop: run.stop, actions: { 'new fish': run.newFish, 'turn now': run.turnNow } }
    },
  },
  {
    id: 'fish',
    name: 'fish v1',
    where: 'studio only for now (first step towards an aquarium)',
    note: 'Made from a REAL fish video (rainbowfish, Pexels), turned into letters live. Stays in the aquarium; when the next point is behind it, it TURNS in 3D (2.5D slices: head first, body follows). Button "turn now" to test. Click the fish to catch it.',
    settings: FISH,
    knobs: [
      { key: 'kind', label: 'fish', kind: 'choice', options: { rainbowfish: 'rainbow', angelfish: 'angel' } },
      n('size', 'size (length)', 0.04, 0.6, 0.005, 'part of the screen height'),
      n('fontSize', 'letter size', 3, 16, 1, 'smaller = more detail, bigger = more ASCII'),
      { key: 'style', label: 'letter style', kind: 'choice', options: { 'by shape': 'shape', 'classic ramp': 'ramp' } },
      { key: 'letters', label: 'shape letters', kind: 'choice', options: { symbols: LETTER_SETS.symbols, mixed: LETTER_SETS.mixed, all: LETTER_SETS.all } },
      { key: 'ramp', label: 'ramp letters', kind: 'choice', options: { 'classic .:-=+*#%@': ' .:-=+*#%@', 'soft .,:;+*': ' .,:;+*', 'lines .-~=#': ' .-~=#', 'dense .:oO0@': ' .:oO0@' } },
      n('levels', 'grey steps', 0, 8, 1, '0 = all; 3–5 = more drawn'),
      n('brightness', 'brightness', 0.3, 3, 0.05),
      n('contrast', 'contrast', 0.3, 3, 0.05),
      n('edge', 'edge sharpness', 1, 4, 0.1, 'shape style'),
      n('minInk', 'min ink', 0, 0.5, 0.01),
      { key: 'blocks', label: 'block layer', kind: 'bool' },
      n('blockMix', 'block strength', 0, 1, 0.01),
      n('blockFrom', 'blocks from brightness', 0, 0.9, 0.01, 'darker cells get no block'),
      n('clipFps', 'clip steps / s', 0, 24, 1, '0 = smooth video; 6–12 = steppy, hand-made feel'),
      color('color', 'colour'),
      n('speed', 'swim speed', 0.01, 0.5, 0.005, 'screen heights per second'),
      n('clipSpeed', 'clip speed', 0.2, 3, 0.05, 'how fast the video plays'),
      n('turnRate', 'turn speed (deg/s)', 5, 120, 1, 'small = slow, wide curves'),
      n('bend', 'body bends in turns', 0, 3, 0.05),
      n('tilt', 'tilt (deg)', 0, 45, 1),
      n('wander', 'up / down', 0, 0.8, 0.01, 'part of the screen height'),
      n('tankDepth', 'aquarium depth', 0, 1.5, 0.05, 'part of the screen height'),
      n('depth', 'far = smaller', 0, 0.9, 0.01),
      n('restChance', 'rest chance', 0, 1, 0.05),
      pair('rest', 'rest time (s)', 0, 15, 0.5),
      n('turnSlices', 'slices', 4, 80, 1, 'more = smoother bend'),
      n('turnDepth', 'near part bigger', 0, 1, 0.01),
      n('turnShade', 'edge-on darker', 0, 1, 0.01),
      n('turnThick', 'body thickness', 0, 0.4, 0.01),
      { key: 'bubbles', label: 'bubbles', kind: 'bool' },
      pair('bubbleEvery', 'bubbles every (s)', 0.5, 20, 0.5),
    ],
    mount(canvas) {
      const run = startFish(canvas)
      return { stop: run.stop, actions: { 'new fish': run.newFish, 'turn now': run.turnNow } }
    },
  },
  {
    id: 'antv2',
    name: 'ant v2 (spider-based)',
    where: 'not in the app yet: the ants of the ant farm',
    note: 'The ant rebuilt on our spider: same walking (feet planted, a tripod group steps when a foot is too far, lands where the body will be), same 3D knees seen a little from above, same drawing (white strokes on a hidden canvas -> letters picked by shape, one colour). Ant body: gaster, waist knob, thorax with 6 legs, head with jaws, elbowed antennae. Turn on "follow the mouse" to lead them.',
    settings: ANTV2,
    knobs: [
      ...grp('look (as the spider)',
        n('fontSize', 'letter size', 4, 20, 1, 'smaller = finer legs'),
        color('color', 'colour'),
        { key: 'letters', label: 'letter set', kind: 'choice', options: { symbols: LETTER_SETS.symbols, mixed: LETTER_SETS.mixed, all: LETTER_SETS.all } },
        n('contrast', 'edge contrast', 1, 4, 0.1),
        n('minInk', 'min ink', 0, 0.4, 0.01),
        n('legWidth', 'leg thickness (px)', 0.5, 6, 0.1),
        n('legInk', 'leg ink', 0.1, 1, 0.01),
        n('bodyInk', 'body ink', 0.1, 1, 0.01),
        n('seams', 'seams between body parts (px)', 0, 4, 0.1)),
      ...grp('body',
        n('bodySize', 'size', 0.005, 0.08, 0.001, 'gaster radius, part of the screen height'),
        n('headSize', 'head', 0.2, 1, 0.01),
        n('thorax', 'thorax length', 0.3, 1.5, 0.01)),
      ...grp('legs',
        n('legLength', 'leg length', 0.02, 0.3, 0.001, 'part of the screen height'),
        n('thigh', 'thigh / shin', 0.2, 0.8, 0.01),
        n('reach', 'feet distance', 0.3, 0.95, 0.01),
        pair('legSpread', 'leg angles (front - hind)', 0, 180, 1),
        n('bodyHeight', 'body height', 0, 0.8, 0.01),
        n('tilt', '3D view', 0, 1.2, 0.01, '0 = straight from above')),
      ...grp('antennae',
        n('antennaLen', 'length', 0.2, 1.5, 0.01, 'part of leg length'),
        n('antennaSweep', 'sweep (rad)', 0, 1, 0.01),
        n('antennaSpeed', 'sweeps / s', 0, 6, 0.05)),
      ...grp('walking',
        n('speed', 'speed', 0.005, 0.3, 0.005, 'screen widths / s'),
        n('turn', 'turn speed', 0.5, 12, 0.1),
        n('stepAt', 'step when foot is this far', 0.05, 0.8, 0.01),
        n('stepTime', 'step time (s)', 0.04, 0.5, 0.01),
        n('stepLift', 'step height', 0, 0.6, 0.01),
        n('bob', 'body bob', 0, 0.2, 0.005),
        pair('pause', 'pause (s)', 0, 6, 0.1),
        n('pauseChance', 'pause chance', 0, 1, 0.01),
        { key: 'followMouse', label: 'follow the mouse', kind: 'bool' },
        n('count', 'ants', 1, 12, 1)),
      ...grp('queen',
        { key: 'studioQueen', label: 'show a queen (first ant)', kind: 'bool' },
        n('queenSize', 'size (x worker)', 1, 3, 0.05),
        n('queenGaster', 'gaster', 0.8, 2.5, 0.05),
        n('queenThorax', 'thorax length', 0.8, 2, 0.05),
        n('queenThoraxH', 'thorax height', 0.8, 2.5, 0.05),
        n('queenLegs', 'legs', 0.5, 1.3, 0.01),
        n('queenSpeed', 'speed (x worker)', 0.05, 1, 0.01),
        { key: 'queenWings', label: 'wings (young queen)', kind: 'bool' },
        color('queenColor', 'queen colour'), n('queenGlow', 'glow (px)', 0, 30, 0.5), color('queenGlowColor', 'glow colour'), n('queenGlowAlpha', 'glow strength', 0, 1, 0.01)),
      ...grp('queen sparkles',
        n('sparkRate', 'per second', 0, 40, 0.5),
        pair('sparkLife', 'life (s)', 0.2, 8, 0.1),
        n('sparkSpeed', 'speed (body lengths / s)', 0, 3, 0.05),
        n('sparkSize', 'letter size', 3, 20, 1),
        color('sparkColor', 'colour'), n('sparkGlow', 'glow (px)', 0, 20, 0.5),
        { key: 'sparkLetters', label: 'letters', kind: 'text' }),
      ...grp('in the nest',
        n('nestScale', 'nest letter scale', 0.3, 3, 0.05, '1 = same look as this study'),
        color('nestColor', 'nest colour'),
        color('farColor', 'far dots colour (overview)'), n('farSize', 'far dots size', 0.5, 4, 0.1), n('farGlow', 'far dots glow (px)', 0, 20, 0.5),
        n('footLift', 'feet off the wall line', 0, 0.4, 0.01, 'part of leg length'),
        { key: 'nestBack', label: 'black behind letters', kind: 'bool' },
        n('sideTilt', 'side view: far side higher', 0, 1, 0.01)),
    ],
    mount(canvas) {
      const run = startAntV2(canvas)
      return { stop: run.stop, actions: { 'new ants': run.newAnts } }
    },
  },
  {
    id: 'ant',
    name: 'ant (walk study)',
    where: 'not in the app yet: the ants of the ant farm',
    note: 'One ant close up. Body: gaster, waist knob, thorax, head, elbowed antennae, 6 legs (near bright, far dim). Gait = how the legs take turns: tripod (3 at a time, normal walk), tetrapod (4 down), wave (one after another). A foot stays planted while the body moves over it, then lifts and swings forward. Below: step chart (= foot on the ground) + top view with the support shape of the planted feet.',
    settings: ANT,
    knobs: [
      ...grp('movement',
        { key: 'mode', label: 'mode', kind: 'choice', options: { walk: 'walk', run: 'run', 'idle (standing)': 'idle', 'carry a crystal': 'carry', 'on the ceiling': 'ceiling' } },
        { key: 'gait', label: 'gait', kind: 'choice', options: { 'tripod (3 legs at a time)': 'tripod', 'tetrapod (4 down)': 'tetrapod', 'wave (one by one)': 'wave' } },
        n('speed', 'speed (body lengths / s)', 0.05, 1.5, 0.01),
        n('slow', 'time (1 = normal, 0.2 = slow motion)', 0.05, 2, 0.05),
        n('turnTime', 'turn time (s)', 0.3, 5, 0.05)),
      ...grp('steps',
        n('stride', 'stride (body lengths)', 0.05, 0.6, 0.01),
        n('lift', 'step height', 0, 0.15, 0.005),
        n('bob', 'body up / down', 0, 0.05, 0.001)),
      ...grp('antennae',
        n('antennaSweep', 'sweep (rad)', 0, 1, 0.01),
        n('antennaSpeed', 'sweeps / s', 0, 5, 0.05)),
      ...grp('look',
        n('size', 'ant size', 0.1, 0.8, 0.01, 'part of the stage width'),
        { key: 'style', label: 'style', kind: 'choice', options: { 'shape letters (like the spider)': 'shape', 'shaded fill (old)': 'shaded' } },
        n('fontSize', 'letter size (this study)', 3, 16, 1),
        n('nestFontSize', 'letter size in the nest', 3, 12, 1),
        { key: 'letters', label: 'letter set', kind: 'choice', options: { symbols: LETTER_SETS.symbols, mixed: LETTER_SETS.mixed, all: LETTER_SETS.all } },
        n('contrast', 'edge contrast', 1, 4, 0.1),
        n('minInk', 'min ink', 0, 0.4, 0.01),
        n('legInk', 'leg brightness', 0.1, 1, 0.01),
        n('legThin', 'leg thickness', 0.1, 1.5, 0.05),
        n('bodyInk', 'body brightness', 0.2, 1, 0.01),
        n('lightFrom', 'light from (deg)', 0, 360, 1),
        n('tilt', 'view from above', 0, 0.6, 0.01),
        color('body', 'body colour'), n('farDim', 'far legs brightness', 0, 1, 0.01),
        n('shine', 'white shine letters', 0, 2, 0.05), color('crystal', 'crystal colour'),
        { key: 'diagram', label: 'step chart + top view', kind: 'bool' }),
    ],
    mount(canvas) {
      const run = startAnt(canvas)
      return {
        stop: run.stop,
        actions: { walk: () => run.setMode('walk'), run: () => run.setMode('run'), idle: () => run.setMode('idle'), carry: () => run.setMode('carry'), ceiling: () => run.setMode('ceiling'), 'turn now': run.turnNow },
      }
    },
  },
  {
    id: 'antnest',
    name: 'ant nest (side view)',
    where: 'not in the app yet: ant farm environment study',
    note: 'One seed = one nest. Wide flat rooms (flat floor, lumpy ceiling), narrow wobbly corridors. New rooms are dug next to rooms (mostly sideways); nearby rooms get extra corridors = alternative routes. Every part has a dig time: "three stages" shows the SAME nest at start / middle / full. "play growth" digs it in the big view. The queen lives in the deepest finished room, brood just above her, food (amber) in the middle.',
    settings: ANTNEST,
    knobs: [
      ...grp('nest + stages',
        n('seed', 'seed', 1, 99999, 1),
        { key: 'view', label: 'view', kind: 'choice', options: { 'three stages': 'three', 'overview (whole nest)': 'one', 'zoom (close camera)': 'zoom' } },
        n('stageStart', 'start stage', 0, 1, 0.01),
        n('stageMid', 'middle stage', 0, 1, 0.01),
        n('growth', 'growth (one big)', 0, 1, 0.01),
        n('playSeconds', 'play time (s)', 3, 120, 1)),
      ...grp('plants (on the ground)',
        { key: 'plants.on', label: 'plants on the ground', kind: 'bool' },
        n('plants.spacing', 'distance between plants (cells)', 1, 12, 0.1, 'smaller = denser'),
        n('plants.random', 'random', 0, 1, 0.01, '0 = even row, 1 = scattered: uneven gaps, clumps, bare patches, different heights'),
        n('plants.gap', 'free space at the entrance (cells)', 0, 40, 1),
        pair('plants.height', 'height (rows)', 1, 20, 0.1),
        pair('plants.leafLen', 'leaf length (rows)', 0.5, 6, 0.1),
        n('plants.leafEvery', 'rows between leaves', 0.7, 4, 0.1),
        n('plants.twoStems', 'plants with a 2nd stem', 0, 1, 0.01),
        n('plants.sway', 'sway (cells)', 0, 4, 0.05), n('plants.swaySpeed', 'sway speed', 0, 4, 0.05),
        n('plants.letterScale', 'letter size', 0.3, 2, 0.05)),
      ...grp('plants: colours + glow',
        color('plants.stemLow', 'stem (foot)'), color('plants.stemHigh', 'stem (top)'),
        color('plants.leaf', 'leaf'), color('plants.leafTip', 'bright tips'),
        n('plants.glow', 'tip glow (px)', 0, 16, 0.5), n('plants.tipSize', 'tip letter size', 0.3, 1.5, 0.05),
        n('plants.tipEvery', 'every n-th tip twinkles', 1, 10, 1),
        { key: 'plants.leafLetters', label: 'leaf letters', kind: 'text' },
        { key: 'plants.tipLetters', label: 'tip letters', kind: 'text' }),
      ...grp('zoom camera',
        n('zoom', 'zoom', 1, 12, 0.1, '1 = whole nest'),
        n('camX', 'camera x', 0, 1, 0.005),
        n('camY', 'camera y', 0, 1, 0.005),
        { key: 'follow', label: 'follow an ant', kind: 'bool' }),
      ...grp('shape: growth',
        n('wild', 'wildness', 0, 1, 0.01, 'corridor curves + swell, room tilt'),
        n('down', 'down', 0, 1, 0.01, '0 = grows sideways, 1 = mostly downward'),
        n('wander', 'wander', 0, 1, 0.01, '1 = long wandering chains, 0 = bushy'),
        n('loops', 'alternative routes', 0, 1, 0.01, 'extra corridors between nearby rooms'),
        n('surface', 'ground line', 0.04, 0.3, 0.01, 'part of the height')),
      ...grp('shape: rooms',
        n('chambers', 'rooms', 1, 40, 1),
        n('roomSize', 'room size', 0.4, 2.5, 0.05),
        n('roomFlat', 'width / height', 1, 6, 0.1, '1 = round'),
        n('floorFlat', 'flat floor', 0, 1, 0.01, '0 = round bottom'),
        n('lumpy', 'lumpy ceiling', 0, 1.5, 0.05, 'the floor stays flat'),
        n('depthShrink', 'smaller deeper down', 0, 0.9, 0.01)),
      ...grp('shape: corridors',
        n('corridor', 'corridor width', 0.3, 2.5, 0.05),
        n('corridorLen', 'corridor length', 1, 20, 0.5)),
      ...grp('look',
        { key: 'look', label: 'look', kind: 'choice', options: { 'lines: white walls on black': 'lines', 'soil: brown letters (old)': 'soil' } },
        n('fontSize', 'letter size', 4, 12, 1),
        color('wall', 'walls'),
        n('grain', 'soil dots', 0, 0.3, 0.005, 'lines look'), color('grainColor', 'soil dot colour'),
        n('layers', 'soil layers', 0, 1, 0.01),
        n('rim', 'packed soil near walls (px)', 0, 30, 1)),
      ...grp('volume (3D)',
        n('lightFrom', 'light from (deg)', 0, 360, 1, '0 = right, 90 = above, 135 = top left'),
        n('bevel', 'inner slope width (px)', 0, 40, 1),
        n('bevelBright', 'inner slope brightness', 0, 2, 0.05),
        n('backDots', 'back wall dots', 0, 0.3, 0.005),
        n('wallShade', 'walls away from light darker', 0, 1, 0.01),
        n('stoneVolume', 'stone volume', 0, 2, 0.05)),
      ...grp('stones',
        n('stones', 'how many', 0, 60, 1), n('stoneSize', 'size', 0.3, 3, 0.05),
        color('stoneEdge', 'outline'), color('stoneFill', 'inside (shade)')),
      ...grp('crystals',
        n('crystals', 'clusters', 0, 30, 1), n('crystalSize', 'size', 0.3, 3, 0.05),
        color('crystal', 'colour'), n('crystalGlow', 'glow (px)', 0, 20, 0.5), n('sparkle', 'tip flashes', 0, 2, 0.05)),
      ...grp('v2 floor glow',
        n('floorGlow', 'strength', 0, 1.5, 0.05, 'v2 only; 0 = off'), n('floorGlowHeight', 'rows above the floor', 0, 6, 1),
        color('floorGlowColor', 'colour')),
      ...grp('v2 colour zones',
        n('redCrystal', 'red crystal rarity', 0, 1, 0.01, 'part of the clusters that shine red'), color('redCrystalColor', 'red colour'),
        n('mossLights', 'green lights (moss)', 0, 20, 1), color('mossColor', 'green colour'),
        n('mossLight', 'green radius (px)', 0, 100, 1), n('mossStrength', 'green strength', 0, 2, 0.05)),
      ...grp('light from above (v2)',
        n('topBeams', 'how many cones', 0, 14, 1), n('topBeamStrength', 'strength', 0, 1.5, 0.05),
        n('topBeamWidth', 'width (part of nest)', 0.02, 0.4, 0.01)),
      ...grp('surface light (v2)',
        { key: 'beamOn', label: 'light on', kind: 'bool' },
        n('skyLight', 'brighter sky (above the soil)', 0, 3, 0.05, '0 = off; soft light over everything above the ground'),
        color('skyColor', 'sky colour'),
        n('surfaceLight', 'sliding surface letters', 0, 1.5, 0.05, '0 = off'), color('beamColor', 'colour'),
        n('beamDrift', 'movement speed', 0, 4, 0.1)),
      ...grp('beams going down (v2)',
        n('beamCount', 'how many', 0, 8, 1), n('beamReach', 'length (rows)', 2, 60, 1),
        n('beamWidth', 'width', 0.003, 0.05, 0.001), n('beamStrength', 'strength', 0, 1.5, 0.05),
        n('beamAngle', 'angle (degrees from down)', -45, 45, 1), n('beamSway', 'sway (letters)', 0, 4, 0.1),
        n('beamX', 'shift the places', 0, 1, 0.01)),
      ...grp('fossils + rock lumps (v2)',
        n('fossils', 'ammonite spirals', 0, 12, 1), n('lumps', 'rock lumps', 0, 30, 1),
        n('fossilSize', 'size', 0.1, 2.5, 0.05), n('fossilBright', 'brightness (very dark grey)', 0, 1.5, 0.05)),
      ...grp('crystal light + ants',
        { key: 'lightsOn', label: 'lights on', kind: 'bool' },
        color('lampColor', 'lamp colour (v1)'),
        color('lampRed', 'v2 lamp: red'), color('lampPurple', 'v2 lamp: purple'), color('lampYellow', 'v2 lamp: yellow'), color('lampBlue', 'v2 lamp: blue'),
        n('crystalLight', 'crystal light radius (px)', 0, 150, 1),
        n('crystalLightStrength', 'crystal light strength', 0, 2, 0.05),
        n('lamps', 'rooms with a lamp', 0, 1, 0.01, 'the queen room always has one'),
        n('lampLight', 'lamp light (x room width)', 0, 4, 0.05),
        n('lampStrength', 'lamp strength', 0, 2, 0.05),
        n('airGlow', 'air glow', 0, 0.5, 0.005, 'soft glow between the letters'),
        n('ants', 'ants (ant v2)', 0, 60, 1),
        n('antSpeed', 'ant speed (px / s)', 1, 80, 1),
        n('antSize', 'ant size', 0.5, 8, 0.1, '3D ant once it is 22 px or bigger (zoom in)'),
        color('ant', 'ant colour')),
      ...grp('lanterns (v2)',
        n('lanternCount', 'lanterns', 0, 20, 1, 'small warm point lights on the walls (seeded)'),
        n('lanternBright', 'brightness', 0, 2, 0.05),
        color('lanternColor', 'warm colour'), color('lanternBlue', 'blue colour'), color('lanternRed', 'red colour'),
        n('lanternMix', 'blue / red share', 0, 1, 0.05, '0 = all warm; the rest is split half blue, half red')),
      ...grp('brick walls (v2)',
        { key: 'bricks', label: 'brick walls', kind: 'bool' },
        color('brickColor', 'colour'),
        n('brickBright', 'brightness', 0, 2, 0.05)),
      ...grp('ant silhouette (v2)',
        n('silStrength', 'strength', 0, 1, 0.05, 'dark zone behind an ant in lamp light'),
        n('silRadius', 'radius (x ant length)', 0.5, 5, 0.1)),
      ...grp('ant routes',
        { key: 'routesOn', label: 'ants travel between rooms', kind: 'bool' },
        n('routeSpeed', 'route speed (x walking)', 0.5, 4, 0.1),
        n('idleMin', 'rest in a room, min (s)', 1, 60, 1),
        n('idleMax', 'rest in a room, max (s)', 1, 120, 1),
        n('idleGroom', 'cleans itself (chance)', 0, 1, 0.01, 'each time an idle ant decides what to do'),
        n('idleMeet', 'greets a mate (chance)', 0, 1, 0.01, 'goes to an ant in the same room, touches antennae'),
        { key: 'showRoutes', label: 'show planned routes', kind: 'bool' }),
      ...grp('ant digging',
        { key: 'digOn', label: 'ants dig the nest (use "dig from start")', kind: 'bool' },
        n('diggers', 'part of the ants that dig', 0, 1, 0.01),
        n('foragers', 'part of the ants that fetch food', 0, 1, 0.01, 'each ant has one role; the rest only idle'),
        n('nurses', 'part of the ants that nurse', 0, 1, 0.01, 'feed the queen, carry her eggs to the nursery'),
        n('digTime', 'seconds per pellet', 1, 30, 0.5),
        n('cellsPerBite', 'soil cells in one pellet', 1, 200, 1, 'fewer = faster digging'),
        n('cellsPerAnt', 'open cells wanted per ant', 50, 3000, 10, 'below this the ants plan a new room'),
        { key: 'waterFlows', label: 'water flows (dug pools run out)', kind: 'bool' },
        n('foodPile', 'units in one food drop', 1, 60, 1, 'shift + click above the ground line, or "drop food"'),
        n('pickTime', 'seconds to pick up food', 0.2, 6, 0.1),
        color('pellet', 'pellet colour'),
        color('food', 'food colour (amber)')),
      ...grp('ant life cycle',
        { key: 'breed', label: 'queen lays eggs (ants = starting number)', kind: 'bool' },
        n('maxAnts', 'most ants', 1, 200, 1, 'the queen is not fed for new eggs above this'),
        n('queenDeeper', 'queen moves when a floor is this many rows deeper', 1, 30, 1),
        n('layTime', 'queen eats (s)', 0.5, 20, 0.5, 'then she lays one egg'),
        n('hatchTime', 'egg hatches after (s)', 2, 120, 1),
        n('queenGrowFrom', 'queen size at start', 0.3, 2, 0.05), n('queenGrowTo', 'queen size when full (x standard)', 0.5, 3, 0.05),
        n('queenGrowSteps', 'growth steps', 1, 60, 1), n('queenGrowEvery', 'meals per step', 1, 10, 1),
        n('queenGrowCurve', 'growth curve (1 even, 3 late)', 1, 5, 0.1),
        n('eatTime', 'baby eats (s)', 0.5, 10, 0.1),
        n('growTime', 'baby grows up in (s)', 2, 120, 1),
        color('egg', 'egg colour')),
      ...grp('red colony (press "enemy queen")',
        color('rivalColor', 'red ants'), color('rivalQueen', 'red queen'), color('rivalHurt', 'flash after a bite'),
        n('warWorkers', 'workers a colony always gets', 2, 12, 1, 'only with two colonies'),
        n('warPause', 'no new worker after a death (s)', 0, 300, 5),
        n('patrol', 'trips to the ground between the nests', 0, 1, 0.05, 'that is where the colonies meet'),
        n('heal', 'healing (health / s)', 0, 0.5, 0.01, 'calm ants only')),
      ...grp('beetle visitor (press "send beetle")',
        n('bugScale', 'beetle size (x an ant)', 1, 4, 0.05, 'default = the queen\'s size'),
        n('bugSpeed', 'beetle speed (x an ant)', 0.1, 1.5, 0.05),
        n('bugLegs', 'beetle leg length', 0.5, 1.6, 0.05),
        n('bugEatTime', 'eats one unit in (s)', 0.5, 10, 0.1),
        n('carcassFood', 'dead beetle = food units', 0, 30, 1, 'foragers carry pieces of it to the stack'),
        color('bugColor', 'beetle colour')),
      ...grp('fight rules: ants',
        n('combat.antHp', 'ant health', 1, 20, 0.5),
        n('combat.antBite', 'bite damage', 0.1, 5, 0.1),
        n('combat.antCooldown', 'bite every (s)', 0.2, 4, 0.1),
        n('combat.antReach', 'bite reach', 0.2, 2, 0.05, 'body lengths'),
        n('combat.fleeAt', 'runs away below (part of health)', 0, 1, 0.05, '0 = never')),
      ...grp('fight rules: beetle',
        n('combat.bugHp', 'beetle health', 1, 80, 1),
        n('combat.bugBite', 'bite damage', 0.1, 10, 0.1),
        n('combat.bugCooldown', 'bite every (s)', 0.3, 5, 0.1),
        n('combat.bugReach', 'bite reach', 0.2, 2, 0.05, 'body lengths'),
        n('knockback', 'throws ants back', 0, 20, 0.5, 'body lengths / s, 0 = no')),
      ...grp('fight alarm',
        n('combat.sight', 'ants see the beetle', 1, 12, 0.5, 'body lengths'),
        n('combat.alarmRadius', 'alarm reaches', 2, 60, 1, 'body lengths'),
        n('combat.alarmSpeed', 'alarm speed', 2, 80, 1, 'body lengths / s'),
        n('combat.alertTime', 'stay alerted (s)', 2, 60, 1)),
      ...grp('fight look',
        color('hurtColor', 'bite flash colour'),
        color('deadColor', 'dead body colour'),
        n('hpDim', 'dimming when nearly dead', 0.1, 1, 0.05, '1 = none'),
        n('corpseTime', 'dead ants stay (s)', 0, 300, 1, '0 = forever'),
        color('biteColor', 'bite sparks'),
        n('fightSparks', 'spark letters per bite', 0, 12, 1),
        color('alarmColor', 'alarm ring colour')),
      ...grp('food + egg look',
        n('foodGlow', 'glow (px)', 0, 16, 0.5), n('foodSparks', 'tiny dots per pile', 0, 4, 1, '0 = none'),
        n('foodLetters', 'letter scale', 0.6, 2.5, 0.05),
        n('foodDetail', 'letters per food unit', 1, 12, 1, 'more = a fuller, finer heap'),
        n('foodBright', 'food brightness', 0.3, 3, 0.05, '1 = plain amber, more = brighter and whiter on top'),
        color('food', 'food colour'), color('egg', 'egg colour')),
      ...grp('water pools',
        n('pools', 'how many', 0, 8, 1), n('poolSize', 'size', 0.3, 3, 0.05), n('poolFill', 'how full', 0.1, 1, 0.01),
        color('water', 'water colour')),
      ...grp('room contents',
        color('brood', 'eggs + brood'), color('queen', 'queen')),
      ...grp('old soil look',
        color('soilDark', 'soil dark'), color('soilLight', 'soil light'), color('rimLight', 'rim colour'), color('grass', 'grass')),
    ],
    mount(canvas) {
      const run = startAntNest(canvas)
      return { stop: run.stop, actions: { 'new nest': run.newNest, 'play growth': run.play, 'dig from start': run.digFromStart, 'drop food': run.dropFood, 'send beetle': run.sendBeetle, 'enemy queen': run.rivalQueen, 'three stages': () => { ANTNEST.view = 'three' }, overview: run.overview, 'zoom view': run.zoomView, 'follow ant': run.followAnt } }
    },
  },
  {
    id: 'caterpillar',
    name: 'caterpillar',
    where: 'server screen: crawls along a horizontal line, spins a cocoon, flies off as a butterfly; click = catch (caterpillar +1, its butterfly +5)',
    note: 'The grey lines stand for the app layout. It crawls on the line above the sidebar footer or above the text chat. Buttons: jump to the cocoon / to the butterfly. In the cocoon it cannot be caught. How its butterfly looks: scene "shining butterfly".',
    settings: CATERPILLAR,
    knobs: [
      ...grp('body',
        n('size', 'length', 0.03, 0.3, 0.002, 'part of the screen height'),
        n('parts', 'body parts', 5, 16, 1),
        n('thick', 'thickness', 0.3, 1.2, 0.01),
        n('hairs', 'spine length', 0, 3, 0.05, '0 = none'),
        n('ink', 'body ink', 0.1, 1, 0.01),
        n('inkDark', 'rings between parts', 0, 1, 0.01)),
      ...grp('crawling',
        n('speed', 'speed', 0.005, 0.1, 0.001, 'screen heights per second'),
        n('stride', 'step length', 0.4, 2.5, 0.05, 'one wave, in body parts'),
        n('hump', 'wave height', 0, 2, 0.05),
        pair('stops', 'stops', 0, 5, 1),
        pair('stopTime', 'stop time (s)', 1, 12, 0.5),
        n('look', 'lifts its head (deg)', 0, 120, 1)),
      ...grp('cocoon',
        n('spinTime', 'spinning time (s)', 3, 60, 1),
        pair('cocoonTime', 'sleep time (s)', 3, 600, 1),
        n('hatchTime', 'hatch time (s)', 3, 20, 0.5),
        n('threads', 'silk threads', 5, 90, 1),
        n('cocoonLong', 'length', 0.1, 0.6, 0.01),
        n('cocoonFat', 'thickness', 0.05, 0.4, 0.01)),
      ...grp('letters',
        color('color', 'colour'),
        n('fontSize', 'letter size', 4, 12, 1),
        { key: 'letters', label: 'letter set', kind: 'choice', options: { symbols: LETTER_SETS.symbols, mixed: LETTER_SETS.mixed, all: LETTER_SETS.all } },
        n('contrast', 'edge contrast', 1, 4, 0.1),
        n('minInk', 'min ink', 0, 0.4, 0.01)),
      ...grp('game (app only)',
        pair('firstSpawn', 'first one after (s)', 5, 900, 5),
        pair('spawnEvery', 'time between (s)', 10, 1800, 5),
        n('points', 'points: caterpillar', 1, 10, 1),
        n('butterflyPoints', 'points: its butterfly', 1, 10, 1)),
    ],
    mount(canvas, stage) {
      const mock = document.createElement('div')
      mock.className = 'mock-layout'
      mock.innerHTML =
        '<div class="sidebar"><div class="sidebar-foot"></div></div><div class="people"></div><div class="drawer"></div>'
      stage.appendChild(mock)
      const run = startCaterpillar(canvas, { linesRoot: mock })
      return {
        stop: () => { run.stop(); mock.remove() },
        actions: { 'new caterpillar': run.newOne, 'to the cocoon': run.toCocoon, 'to the butterfly': run.toButterfly },
      }
    },
  },
  {
    id: 'tree',
    name: 'tree (from a seed)',
    where: 'main screen: bought as a seed (2 / 5 / 15 points), at most 3 at once, shared; ripe fruit +1, cutting the shining tree +25',
    note: 'Click a fruit to pick it, click the foot of the grown tree to cut it. Growing time, fruits and points are rules, not looks: src/tree/tree.ts. Shine + sparkles = scene "spider".',
    settings: TREE,
    knobs: [
      ...grp('tree',
        n('height', 'height', 0.2, 0.9, 0.01, 'grown, part of the screen height'),
        n('trunk', 'trunk thickness', 0.01, 0.15, 0.005),
        n('trunkInk', 'wood ink', 0, 1, 0.01),
        n('leafInk', 'leaf ink', 0, 1, 0.01),
        n('leafSize', 'leaf size', 0, 0.1, 0.002),
        n('leaves', 'leaves per twig', 0, 5, 1)),
      ...grp('fruit',
        n('fruitSize', 'size', 0.005, 0.05, 0.001),
        color('fruitColor', 'colour'),
        n('fruitGlow', 'glow', 0, 20, 0.5)),
      ...grp('X on the foot',
        n('markSize', 'size (px)', 0, 40, 1, '0 = no X'),
        n('markUp', 'height', 0.03, 0.18, 0.01, 'part of the tree')),
      ...grp('moving',
        n('sway', 'sway', 0, 0.06, 0.001, 'how far the top moves'),
        n('swaySpeed', 'sway speed', 0, 3, 0.05),
        n('fallTime', 'fall time (s)', 0.5, 5, 0.1)),
      ...grp('letters',
        color('color', 'colour'),
        n('fontSize', 'letter size', 4, 12, 1),
        { key: 'letters', label: 'letter set', kind: 'choice', options: { symbols: LETTER_SETS.symbols, mixed: LETTER_SETS.mixed, all: LETTER_SETS.all } },
        n('contrast', 'edge contrast', 1, 4, 0.1),
        n('minInk', 'min ink', 0, 0.4, 0.01)),
    ],
    mount(canvas) {
      return startTree(canvas)
    },
  },
  {
    id: 'goose',
    name: 'golden goose',
    where: 'main screen: appears very rarely, one for everyone; golden egg +2, cutting the goose +25 (then no more eggs)',
    note: 'Click an egg to pick it, click the goose to cut it. How often it comes, eggs and points are rules, not looks: src/goose/goose.ts.',
    settings: GOOSE,
    knobs: [
      ...grp('goose',
        n('size', 'height', 0.06, 0.5, 0.005, 'part of the screen height'),
        color('color', 'colour'),
        n('glow', 'glow', 0, 20, 0.5),
        n('bodyInk', 'body ink', 0, 1, 0.01),
        n('wingInk', 'wing lines ink', 0, 1, 0.01),
        n('neckInk', 'neck ink', 0, 1, 0.01),
        n('stride', 'step length', 0.1, 0.8, 0.01)),
      ...grp('eggs',
        n('eggSize', 'size', 0.01, 0.12, 0.002),
        color('eggColor', 'colour'),
        n('eggGlow', 'glow', 0, 20, 0.5)),
      ...grp('letters',
        n('fontSize', 'letter size', 4, 12, 1),
        { key: 'letters', label: 'letter set', kind: 'choice', options: { symbols: LETTER_SETS.symbols, mixed: LETTER_SETS.mixed, all: LETTER_SETS.all } },
        n('contrast', 'edge contrast', 1, 4, 0.1),
        n('minInk', 'min ink', 0, 0.4, 0.01)),
      ...grp('when it is cut', n('feathers', 'feathers', 0, 100, 1)),
    ],
    mount(canvas) {
      return startGoose(canvas)
    },
  },
  {
    id: 'swallowtail',
    name: 'shining butterfly (from the cocoon)',
    where: 'server screen: comes out of the caterpillar\'s cocoon; click = catch (+5)',
    note: 'Shines like the spider on its finished web: colour, glow and sparkles = scene "spider". Letters = scene "caterpillar". Flight = scene "butterfly".',
    settings: SWALLOWTAIL,
    knobs: [
      ...grp('look',
        n('size', 'wingspan', 0.04, 0.3, 0.005, 'part of the screen height'),
        n('wingInk', 'fore wing ink', 0, 1, 0.01),
        n('hindInk', 'hind wing ink', 0, 1, 0.01),
        n('edge', 'sharp outline', 0, 0.2, 0.005),
        n('antennae', 'antennae', 0, 0.15, 0.005, '0 = none')),
    ],
    mount(canvas, stage) {
      const mock = document.createElement('div')
      mock.className = 'mock-layout'
      mock.innerHTML =
        '<div class="sidebar"><div class="sidebar-foot"></div></div><div class="people"></div><div class="drawer"></div>'
      stage.appendChild(mock)
      const run = startCaterpillar(canvas, { linesRoot: mock, onlyButterfly: true })
      return { stop: () => { run.stop(); mock.remove() }, actions: { 'new butterfly': run.newOne } }
    },
  },
  {
    id: 'snitch',
    name: 'golden snitch',
    where: 'server screen: very rare, a few seconds, click = +150',
    note: 'One after the other, with its sound, exactly as in the app (each one has sound 1 or 2 by chance; press a button once: the browser allows sound only after a click). Click it to catch it. Loudness: audio studio, "snitch" + "snitch-2".',
    settings: SNITCH,
    knobs: [
      ...grp('flight', pair('stops', 'stops in the air', 1, 20, 1), pair('hang', 'hangs there (s)', 0.05, 2, 0.01), pair('dart', 'from place to place (s)', 0.08, 1, 0.01), n('buzz', 'trembling', 0, 0.03, 0.001)),
      ...grp('app', n('every', 'about once in (minutes)', 5, 480, 5, 'by chance'), n('hit', 'click this close (px)', 10, 80, 1)),
      ...grp('look', n('size', 'size with wings', 0.03, 0.2, 0.005), color('gold', 'gold'), color('wing', 'wings'), n('flapHz', 'wing beats / s', 2, 40, 1), n('glow', 'glow (px)', 0, 16, 1), n('trail', 'trail (s)', 0, 0.5, 0.01), n('fontSize', 'letter size', 3, 8, 0.5)),
    ],
    mount(canvas) {
      let on = true
      const quiet = () => {
        stopSound('snitch')
        stopSound('snitch-2')
      }
      const d = startSnitch(canvas, { start: (name) => on && void playSound(name, 1, true), stop: quiet })
      const mute = () => {
        on = !on
        if (!on) quiet()
      }
      return { stop: d.stop, actions: { 'sound 1': () => d.again(0), 'sound 2': () => d.again(1), 'sound on / off': mute } }
    },
  },
  {
    id: 'butterfly',
    name: 'butterfly',
    where: 'server screen: now and then flutters over the screen and lands on the layout lines; click = catch (+1, gull score)',
    note: 'The grey lines stand for the app layout. It lands on them, rests, slowly opens / closes its wings, then flies on. Click it to catch it.',
    settings: BUTTERFLY,
    knobs: [
      n('size', 'size (wingspan)', 0.015, 0.15, 0.001, 'part of the screen height'),
      n('flySpeed', 'fly speed', 0.01, 0.4, 0.005, 'screen heights per second'),
      n('flapHz', 'wing beats / s', 0.5, 12, 0.1),
      n('minOpen', 'wings close to', 0, 1, 0.01, 'on each beat; 0 = fully closed'),
      n('bob', 'bob with beats', 0, 1, 0.01, 'part of the wingspan'),
      n('wobble', 'wavy path', 0, 2, 0.05, 'radians'),
      n('turn', 'turn speed', 0.5, 12, 0.1),
      n('tilt', 'body tilt (deg)', 0, 60, 1),
      pair('freePoints', 'free points', 0, 5, 1, 'before each landing'),
      pair('landings', 'landings', 0, 6, 1),
      pair('rest', 'sit time (s)', 0.5, 30, 0.5),
      n('restPeriod', 'slow wing time (s)', 0.3, 8, 0.1, 'one open + close while sitting'),
      n('restMin', 'sitting: wings close to', 0, 1, 0.01),
      pair('firstSpawn', 'first butterfly after (s)', 5, 900, 5, 'app only'),
      pair('spawnEvery', 'time between (s)', 10, 1800, 5, 'app only'),
      n('hitRadius', 'hit size', 0.2, 2, 0.05, 'part of the wingspan around the body'),
      n('wingInk', 'fore wing ink', 0.1, 1, 0.01),
      n('hindInk', 'hind wing ink', 0.1, 1, 0.01),
      { key: 'spots', label: 'wing spots', kind: 'bool' },
      n('antennae', 'antennae', 0, 4, 0.1, '0 = none'),
      color('color', 'colour'),
      n('fontSize', 'letter size', 4, 20, 1, 'smaller = finer wings'),
      { key: 'letters', label: 'letter set', kind: 'choice', options: { symbols: LETTER_SETS.symbols, mixed: LETTER_SETS.mixed, all: LETTER_SETS.all } },
      n('contrast', 'edge contrast', 1, 4, 0.1),
      n('minInk', 'min ink', 0, 0.4, 0.01),
    ],
    mount(canvas, stage) {
      const mock = document.createElement('div')
      mock.className = 'mock-layout'
      mock.innerHTML =
        '<div class="sidebar"><div class="sidebar-foot"></div></div><div class="people"></div>'
      stage.appendChild(mock)
      const run = startButterfly(canvas, { linesRoot: mock })
      return { stop: () => { run.stop(); mock.remove() }, actions: { 'new butterfly': run.newButterfly } }
    },
  },
  {
    id: 'spider',
    name: 'spider',
    where: 'server screen: now and then walks a route over the layout lines; click = catch (+1, gull score)',
    note: 'The grey lines here stand for the app layout (sidebar | middle | online list + sidebar footer). Mode "floor" = the old walking version. Click the spider to catch it.',
    settings: SPIDER,
    knobs: [
      { key: 'mode', label: 'mode', kind: 'choice', options: { 'climb lines (app)': 'lines', 'floor (studio only)': 'floor' } },
      n('lineSpeed', 'climb speed', 0.005, 0.3, 0.005, 'screen heights per second'),
      n('grip', 'feet beside the line', 0, 0.6, 0.01, '0 = feet exactly on the line'),
      pair('stops', 'pauses on the way', 0, 6, 1),
      pair('floorPoints', 'free walking points', 0, 5, 1, 'per area between the lines'),
      pair('climbLength', 'climb length', 0.05, 0.8, 0.01, 'how far it climbs / goes down a line (part of the height)'),
      pair('firstSpawn', 'first spider after (s)', 5, 600, 5, 'app only'),
      pair('spawnEvery', 'time between spiders (s)', 10, 1200, 5, 'app only'),
      n('hitRadius', 'hit size', 0.1, 1.5, 0.05, 'part of the leg length around the body'),
      n('legLength', 'leg length', 0.05, 0.5, 0.005, 'part of the screen height'),
      n('thigh', 'thigh / shin', 0.2, 0.8, 0.01, 'part of the leg that is the upper part'),
      n('reach', 'feet distance', 0.3, 0.95, 0.01, 'how far the feet stand from the body'),
      n('bodyHeight', 'body height', 0, 0.8, 0.01, 'body above the floor (part of leg length)'),
      n('tilt', '3D view', 0, 1.2, 0.01, '0 = straight from above'),
      pair('legSpread', 'leg angles (front – back)', 0, 180, 1, 'degrees from forward'),
      n('bodySize', 'body size', 0.004, 0.06, 0.001),
      n('headSize', 'head size', 0, 1, 0.01, 'part of the body size'),
      n('legWidth', 'leg thickness', 0.5, 6, 0.1),
      n('legInk', 'leg ink', 0.1, 1, 0.01, 'low = thin letters - / \\ , high = # @'),
      color('color', 'colour'),
      n('fontSize', 'letter size', 5, 20, 1, 'smaller = finer legs'),
      { key: 'letters', label: 'letter set', kind: 'choice', options: { symbols: LETTER_SETS.symbols, mixed: LETTER_SETS.mixed, all: LETTER_SETS.all } },
      n('contrast', 'edge contrast', 1, 4, 0.1),
      n('minInk', 'min ink', 0, 0.4, 0.01),
      n('speed', 'walk speed', 0, 0.3, 0.005, 'screen widths per second'),
      n('turn', 'turn speed', 0.2, 6, 0.1),
      n('stepAt', 'step distance', 0.05, 0.8, 0.01, 'foot steps when this far from its place'),
      n('stepTime', 'step time (s)', 0.05, 0.6, 0.01),
      n('stepLift', 'step height', 0, 0.5, 0.01),
      n('bob', 'body bob', 0, 0.2, 0.005),
      pair('pause', 'stand still (s)', 0, 10, 0.1),
      n('pauseChance', 'stand still chance', 0, 1, 0.05),
      { key: 'followMouse', label: 'follow mouse', kind: 'bool' },
      ...grp('web: when',
        n('webChance', 'web chance', 0, 1, 0.05, 'chance that its route ends in a corner'),
        n('maxWebs', 'max webs at once', 0, 6, 1),
        n('webPoints', 'points in the web', 1, 10, 1)),
      ...grp('web: building',
        n('webTime', 'build time (s)', 5, 120, 1),
        n('webSize', 'web size', 0.05, 0.4, 0.005, 'part of the screen height'),
        n('webInset', 'gap to the corner', 0, 2, 0.05, 'part of the leg length'),
        n('webRadials', 'spokes', 3, 14, 1),
        n('webRings', 'cross threads', 1, 20, 1),
        n('webJitter', 'uneven threads', 0, 0.2, 0.005)),
      ...grp('web: organic',
        n('webSag', 'threads hang down', 0, 0.3, 0.005, 'part of the thread length'),
        n('webDense', 'dense in the corner', 1, 3, 0.05, '1 = even'),
        n('webGaps', 'missing pieces', 0, 0.5, 0.01),
        n('webTangle', 'tangle threads', 0, 40, 1),
        n('webStrays', 'loose loops', 0, 12, 1)),
      ...grp('web done: glow + sparkles',
        color('glowColor', 'spider glow colour'),
        n('glowBlur', 'spider glow', 0, 20, 0.5),
        n('glowIn', 'light up time (s)', 0.1, 5, 0.1),
        n('sparkRate', 'sparkles per second', 0, 20, 0.5),
        pair('sparkLife', 'sparkle life (s)', 0.2, 6, 0.1),
        n('sparkSpeed', 'sparkle speed', 0, 0.1, 0.001, 'screen heights per second'),
        n('sparkSize', 'sparkle size', 4, 16, 1),
        color('sparkColor', 'sparkle colour'),
        n('sparkGlow', 'sparkle glow', 0, 20, 0.5)),
      ...grp('web: look',
        n('webInk', 'thread ink', 0.1, 1, 0.01),
        n('webWidth', 'thread thickness', 0.3, 4, 0.1),
        n('webFade', 'fade after catch (s)', 0.2, 10, 0.1)),
      ...grp('web: living on it',
        n('webSpeed', 'walk speed', 0.002, 0.1, 0.001, 'screen heights per second'),
        pair('webPause', 'sit still (s)', 0, 20, 0.5),
        n('webPauseChance', 'sit still chance', 0, 1, 0.05)),
    ],
    mount(canvas, stage) {
      // mock layout with the same class names as the app (the spider reads its lines)
      const mock = document.createElement('div')
      mock.className = 'mock-layout'
      mock.innerHTML =
        '<div class="sidebar"><div class="sidebar-foot"></div></div><div class="people"></div>'
      stage.appendChild(mock)
      const run = startSpider(canvas, { linesRoot: mock })
      return { stop: () => { run.stop(); mock.remove() }, actions: { 'new spider': run.newSpider, 'web spider': run.webSpider } }
    },
  },
  {
    id: 'seagull',
    name: 'seagulls',
    where: 'server screen (behind everything), same gull for everyone, click = catch',
    note: 'Click a gull to test the catch wave. In the app a gull comes every few minutes; here one comes at once.',
    settings: GULL,
    knobs: [
      n('render.size', 'size', 0.02, 0.15, 0.001, 'gull width, part of the screen width'),
      color('render.color', 'colour', 'brighter = more visible'),
      n('render.fontSize', 'letter size', 4, 14, 1, 'smaller = more letters, more detail'),
      { key: 'render.letters', label: 'letters by', kind: 'choice', options: { shape: 'shape', brightness: 'ramp' } },
      { key: 'render.shape.chars', label: 'letter set', kind: 'choice', options: { symbols: LETTER_SETS.symbols, mixed: LETTER_SETS.mixed, all: LETTER_SETS.all } },
      n('render.shape.contrast', 'edge contrast', 1, 4, 0.1, '1 = off, higher = sharper edges'),
      n('render.shape.minInk', 'min ink', 0, 0.4, 0.01, 'less ink than this = empty letter'),
      n('flight.move.level.0', 'speed', 0.02, 0.2, 0.005, 'screen widths per second'),
      n('flight.flapHz', 'wing beats / s', 0.4, 3, 0.1),
      pair('flight.spawnEvery', 'time between gulls (s)', 10, 600, 5, 'app only'),
      pair('flight.firstSpawn', 'first gull after (s)', 5, 300, 5, 'app only'),
      n('catch.hitRadius', 'hit size', 0.2, 1, 0.05, 'part of the gull width that counts as a hit'),
      color('catch.wave.color', 'wave colour'),
      n('catch.wave.duration', 'wave time (s)', 0.5, 4, 0.1),
    ],
    mount(canvas) {
      const flock = new SeagullFlock()
      const screen = new GullScreen(canvas, flock)
      const ro = new ResizeObserver(() => screen.resize())
      ro.observe(canvas)
      let wait = 0.5, raf = 0, last = performance.now()
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop)
        const dt = Math.min(0.25, (now - last) / 1000)
        last = now
        if (!flock.gulls.length) {
          wait -= dt
          if (wait <= 0) {
            flock.spawnNew()
            wait = 1.5
          }
        }
        flock.update(dt)
        screen.draw()
      }
      const onDown = (e: PointerEvent) => {
        const r = canvas.getBoundingClientRect()
        const k = r.width / canvas.clientWidth
        const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k
        const g = flock.hitTest(x, y, { w: canvas.clientWidth, h: canvas.clientHeight })
        if (!g) return
        flock.remove(g.id)
        flock.addWave(g.x, g.y, '<you> +1')
      }
      canvas.addEventListener('pointerdown', onDown)
      raf = requestAnimationFrame(loop)
      return {
        stop: () => {
          cancelAnimationFrame(raf)
          ro.disconnect()
          canvas.removeEventListener('pointerdown', onDown)
        },
        actions: {
          'new gull': () => {
            flock.gulls = []
            flock.spawnNew()
          },
        },
      }
    },
  },
  {
    id: 'snow',
    name: 'snow (winter)',
    where: 'server screen (behind everything), December to February',
    note: 'Letters fall in three depths. Some stay lying on the lines of the layout and melt again.',
    settings: SNOW,
    knobs: [
      ...grp('flakes', n('amount', 'how many', 0, 500, 5), pair('size', 'size far / near (px)', 5, 28, 1), pair('bright', 'brightness far / near', 0, 1, 0.02), { key: 'farLetters', label: 'far letters', kind: 'text' }, { key: 'midLetters', label: 'middle letters', kind: 'text' }, { key: 'nearLetters', label: 'near letters', kind: 'text' }),
      ...grp('movement', pair('speed', 'fall far / near (px / s)', 2, 160, 1), n('sway', 'to and fro (px)', 0, 40, 1), n('wind', 'side wind (px / s)', 0, 80, 1)),
      ...grp('lying snow', n('cover', 'always covered up to (px)', 0, 20, 0.5), n('stay', 'flakes that stay', 0, 1, 0.05), n('heap', 'highest heap (px)', 0, 24, 1), n('melt', 'melting (px / s)', 0, 0.5, 0.01), n('heapBright', 'brightness', 0, 1, 0.02), { key: 'heapLetters', label: 'letters', kind: 'text' }),
    ],
    mount(canvas, stage) {
      const mock = document.createElement('div') // the lines of the app
      mock.style.cssText = 'position:absolute;inset:0;pointer-events:none'
      const L = [[0, 0.84, 0.16], [0.17, 0.92, 0.69], [0.87, 0.92, 0.12]]
      mock.innerHTML = L.map(([x, y, w]) => `<div style="position:absolute;left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:1px;background:#262626"></div>`).join('')
      stage.append(mock)
      const stop = startSnow(canvas, () => L.map(([x, y, w]) => ({ x: x * canvas.clientWidth, y: y * canvas.clientHeight, w: w * canvas.clientWidth })), true)
      return { stop: () => { stop(); mock.remove() } }
    },
  },
  {
    id: 'glow',
    name: 'glow lines',
    where: 'server screen (behind everything)',
    note: 'Invisible lines of letters; a glow runs along them and lights the letters.',
    settings: GLOW,
    knobs: [
      n('peak', 'brightness', 10, 255, 1, '0x48 = 72 now; 0x20 very faint, 0x70 clear'),
      n('curve', 'glow shape', 0.5, 4, 0.1, '1 = soft and wide, 2 = now, higher = sharp point'),
      pair('speed', 'speed (letters / s)', 1, 40, 0.5),
      pair('rise', 'front length', 1, 30, 1, 'letters in front of the brightest one'),
      pair('fade', 'tail length', 1, 80, 1, 'letters behind it'),
      n('maxGlows', 'max at once', 1, 20, 1),
      pair('spawn', 'time between glows (s)', 0.2, 15, 0.1),
      n('doubleChance', 'double rows', 0, 1, 0.05, 'part of the glows with two rows'),
      n('spacing', 'letter spacing', 1, 3, 0.05, '1 = normal text'),
      n('fontSize', 'letter size', 8, 24, 1),
      pair('yRange', 'height range', 0, 1, 0.01, '0 = top, 1 = bottom'),
      n('minGap', 'min distance', 0, 0.3, 0.01, 'between glows, part of the screen height'),
      { key: 'chars', label: 'letters', kind: 'text' },
    ],
    mount(canvas) {
      return { stop: startGlow(canvas) }
    },
  },
  {
    id: 'plasma',
    name: 'login waves',
    where: 'login screen (around the form)',
    note: 'Slow waves of letters. The box in the middle stands for the login form; move the mouse over the screen.',
    settings: PLASMA,
    knobs: [
      color('color', 'colour', 'lower = fainter'),
      n('speed', 'speed', 0, 4, 0.05, '1 = as before'),
      n('scale', 'wave size', 0.3, 4, 0.05, 'bigger = wider, calmer waves'),
      { key: 'ramp', label: 'letters (dark → bright)', kind: 'text' },
      n('fontSize', 'letter size', 8, 24, 1),
      n('lineHeight', 'line height (px)', 8, 32, 1),
      n('fps', 'frames / s', 5, 60, 1),
      n('mouseRadius', 'mouse glow size', 0, 30, 0.2, 'in letters'),
      n('mouseBoost', 'mouse glow strength', 0, 1.5, 0.05),
      n('clearMargin', 'gap around form (px)', 0, 200, 1),
      n('clearFade', 'fade around form (px)', 0, 600, 5),
      n('clearJitter', 'uneven edge', 0, 1, 0.05),
    ],
    mount(canvas, stage) {
      const form = document.createElement('div')
      form.className = 'mock-form'
      form.textContent = 'login form'
      stage.appendChild(form)
      const stop = startPlasma(canvas, { clearRect: () => form.getBoundingClientRect() })
      return { stop: () => { stop(); form.remove() } }
    },
  },
  {
    id: 'antfight',
    name: 'ant fight (arena)',
    where: 'not in the app yet: combat system step 1 (plan: vault/Research/Ant farm/Combat brainstorm)',
    note: 'A beetle walks in from the right to eat the food pile on the left. The ants that see it raise the alarm (red ring), the alarm spreads, the others run to the bug and bite it from every side. Hurt ants run away, dead ones lie there. "new fight" starts again. Tune who wins with the numbers (ants, hp, bite, cooldown).',
    settings: FIGHT,
    knobs: [
      ...grp('the fight',
        n('ants', 'ants at the start', 1, 20, 1, 'press "new fight" to apply'),
        n('food', 'food units', 0, 30, 1),
        n('carcassFood', 'dead beetle = food units', 0, 30, 1, 'ants carry pieces of it to the pile; 0 = none'),
        n('timeScale', 'time speed', 0.1, 8, 0.05, '0.25 = slow motion, to watch a fight'),
        n('runMul', 'running speed (x walking)', 1, 4, 0.05),
        n('corpseTime', 'dead bodies stay (s)', 0, 120, 1, '0 = forever'),
        { key: 'autoRestart', label: 'start a new fight by itself', kind: 'bool' }),
      ...grp('ants (fight rules)',
        n('combat.antHp', 'ant health', 1, 20, 0.5),
        n('combat.antBite', 'ant bite damage', 0.1, 5, 0.1),
        n('combat.antCooldown', 'ant bite every (s)', 0.2, 4, 0.1),
        n('combat.antReach', 'ant bite reach', 0.2, 2, 0.05, 'body lengths'),
        n('combat.fleeAt', 'runs away below (part of health)', 0, 1, 0.05, '0 = never')),
      ...grp('beetle (fight rules)',
        n('combat.bugHp', 'beetle health', 1, 80, 1),
        n('combat.bugBite', 'beetle bite damage', 0.1, 10, 0.1),
        n('combat.bugCooldown', 'beetle bite every (s)', 0.3, 5, 0.1),
        n('combat.bugReach', 'beetle bite reach', 0.2, 2, 0.05, 'body lengths'),
        n('bugSpeed', 'beetle speed (x an ant)', 0.1, 1.5, 0.05),
        n('eatEvery', 'eats a unit every (s)', 0.5, 10, 0.1)),
      ...grp('alarm',
        n('combat.sight', 'ants see the bug', 1, 12, 0.5, 'body lengths'),
        n('combat.alarmRadius', 'alarm reaches', 2, 40, 1, 'body lengths'),
        n('combat.alarmSpeed', 'alarm speed', 2, 60, 1, 'body lengths / s'),
        n('combat.alertTime', 'stay alerted (s)', 2, 60, 1)),
      ...grp('beetle look',
        n('bugScale', 'beetle size (x an ant)', 1, 4, 0.05, 'press "new fight" to apply'),
        n('bugLegs', 'leg length', 0.5, 1.6, 0.05),
        color('bugColor', 'beetle colour')),
      ...grp('fight look',
        color('antColor', 'ant colour'),
        color('hurtColor', 'bite flash colour'),
        color('deadColor', 'dead body colour'),
        n('hpDim', 'dimming when nearly dead', 0.1, 1, 0.05, '1 = none'),
        color('biteColor', 'bite sparks'),
        n('sparks', 'spark letters per bite', 0, 12, 1),
        color('alarmColor', 'alarm ring colour'),
        { key: 'alarmLetters', label: 'alarm ring letters', kind: 'text' },
        color('foodColor', 'food colour'),
        { key: 'showText', label: 'show the numbers', kind: 'bool' }),
    ],
    mount(canvas) {
      const f = startAntFight(canvas)
      return { stop: f.stop, actions: { 'new fight': f.newFight } }
    },
  },
  {
    id: 'antwar',
    name: 'ant vs ant (arena)',
    where: 'not in the app yet: combat system step 1b (colony against colony, plan: vault/Research/Ant farm/Combat brainstorm)',
    note: 'Two colonies, blue on the left and red on the right, each with its own pile. A few scouts of each colony wander into the middle; when scouts of the two colonies see each other the alarm spreads through each colony and everybody runs at the nearest enemy. Same fight rules as the beetle arena, but its own copy of the numbers. "new war" starts again.',
    settings: WAR,
    knobs: [
      ...grp('the war',
        n('antsA', 'blue ants', 1, 20, 1, 'press "new war" to apply'),
        n('antsB', 'red ants', 1, 20, 1, 'press "new war" to apply'),
        n('scouts', 'scouts per colony', 0, 10, 1, 'wander into the middle field'),
        n('timeScale', 'time speed', 0.1, 8, 0.05, '0.25 = slow motion'),
        n('runMul', 'running speed (x walking)', 1, 4, 0.05),
        n('endAfter', 'fight is over after quiet (s)', 2, 40, 1, 'nobody alerted for this long'),
        n('corpseTime', 'dead bodies stay (s)', 0, 120, 1, '0 = forever'),
        { key: 'autoRestart', label: 'start a new war by itself', kind: 'bool' }),
      ...grp('ant rules (both colonies)',
        n('combat.antHp', 'ant health', 1, 20, 0.5),
        n('combat.antBite', 'bite damage', 0.1, 5, 0.1),
        n('combat.antCooldown', 'bite every (s)', 0.2, 4, 0.1),
        n('combat.antReach', 'bite reach', 0.2, 2, 0.05, 'body lengths'),
        n('combat.fleeAt', 'runs away below (part of health)', 0, 1, 0.05, '0 = never')),
      ...grp('alarm',
        n('combat.sight', 'ants see an enemy', 1, 12, 0.5, 'body lengths'),
        n('combat.alarmRadius', 'alarm reaches', 2, 40, 1, 'body lengths'),
        n('combat.alarmSpeed', 'alarm speed', 2, 60, 1, 'body lengths / s'),
        n('combat.alertTime', 'stay alerted (s)', 2, 60, 1)),
      ...grp('look',
        color('colorA', 'blue colony'),
        color('colorB', 'red colony'),
        color('hurtColor', 'bite flash colour'),
        color('deadColor', 'dead body colour'),
        n('hpDim', 'dimming when nearly dead', 0.1, 1, 0.05, '1 = none'),
        color('biteColor', 'bite sparks'),
        n('sparks', 'spark letters per bite', 0, 12, 1),
        { key: 'alarmLetters', label: 'alarm ring letters', kind: 'text' },
        n('food', 'food in each home pile', 0, 30, 1),
        color('foodColor', 'food colour'),
        { key: 'showText', label: 'show the numbers', kind: 'bool' }),
    ],
    mount(canvas) {
      const f = startAntWar(canvas)
      return { stop: f.stop, actions: { 'new war': f.newWar } }
    },
  },
]

// Ant farm v1 / v2: the SAME nest code, one `v2` flag. v1 = the frozen look (git tag antfarm-v1), v2 = the new
// letter-lighting features (vault/Decisions/060). Each scene loads its own saved Final values when opened.
{
  const i = SCENES.findIndex((s) => s.id === 'antnest')
  const v1 = SCENES[i]
  const mountV1 = v1.mount
  v1.name = 'ant farm v1 (side view)'
  v1.mount = (canvas, stage) => {
    applyFinal(ANTNEST, 'antnest')
    ANTNEST.v2 = false
    return mountV1(canvas, stage)
  }
  SCENES.splice(i + 1, 0, {
    ...v1,
    id: 'antnest2',
    name: 'ant farm v2 (new look)',
    note: 'Same nest as v1, plus the new look: lamp light as a fast cached picture in warm orange (more coming: floor glow line, colour zones, light beam, fossils). Reference notes: vault/Research/Ant farm/Look reference. Final saves go to "antnest2", v1 stays untouched.',
    mount: (canvas, stage) => {
      applyFinal(ANTNEST, 'antnest')
      applyFinal(ANTNEST, 'antnest2')
      ANTNEST.v2 = true
      return mountV1(canvas, stage)
    },
  })
}
