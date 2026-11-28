// STUDIO SCENES — every ASCII animation the studio can show and tune.
// To add a new animation: write it in src/ascii/scenes/<name>.ts (settings object
// + applyFinal + start function), then add an entry here with its knobs.

import type { Knob } from '../ascii/tune'
import { LETTER_SETS } from '../ascii/shapeAscii'
import { PLASMA, startPlasma } from '../ascii/scenes/plasma'
import { GLOW, startGlow } from '../ascii/scenes/glow'
import { SPIDER, startSpider } from '../ascii/scenes/spider'
import { BUTTERFLY, startButterfly } from '../ascii/scenes/butterfly'
import { FISH, startFish } from '../ascii/scenes/fish'
import { FISH2, startFish2 } from '../ascii/scenes/fish2'
import { TANKVIEW, startTankView, tankSurfaceY } from '../ascii/scenes/tankview'
import { SETTINGS as GULL, SeagullFlock, GullScreen } from '../seagull'

export type Mounted = { stop: () => void; actions?: Record<string, () => void> }

export type Scene = {
  id: string // key in src/ascii/final.json
  name: string
  where: string // where the app shows it
  note: string
  settings: object // live settings object (the studio changes it directly)
  knobs: Knob[]
  /** start the animation on `canvas`; `stage` = the virtual screen (for mock elements) */
  mount: (canvas: HTMLCanvasElement, stage: HTMLElement) => Mounted
}

const n = (key: string, label: string, min: number, max: number, step: number, hint?: string): Knob =>
  ({ key, label, kind: 'number', min, max, step, hint })
const pair = (key: string, label: string, min: number, max: number, step: number, hint?: string): Knob =>
  ({ key, label, kind: 'pair', min, max, step, hint })
const color = (key: string, label: string, hint?: string): Knob => ({ key, label, kind: 'color', hint })

export const SCENES: Scene[] = [
  {
    id: 'tankview',
    name: 'aquarium tank (surface + floor)',
    where: 'aquarium environment (behind the fish), local for now',
    note: 'Buttons above = put that fish in; click the water = food. The 3D box of the aquarium in letters: layered water surface (own brightness per layer, white glints, dim layers under it), light beams coming down, pebbles = one round letter each in tight rows (bright row at the front, fading below), moving light (caustics) on them. Change "seed" for other stone / beam places.',
    settings: TANKVIEW,
    knobs: [
      n('fontSize', 'letter size', 4, 14, 1),
      n('fps', 'frames per second', 10, 60, 1),
      n('backScale', 'back wall size', 0.5, 0.98, 0.01, 'smaller = deeper box'),
      n('horizon', 'eye height', 0.1, 0.9, 0.01, 'up = more floor, down = more surface'),
      n('topY', 'glass top', 0, 0.3, 0.005),
      n('bottomY', 'glass bottom', 0.7, 1, 0.005),
      n('margin', 'side space', 0, 0.2, 0.005),
      color('glassColor', 'glass colour'),
      n('glassAlpha', 'glass strength', 0, 1, 0.05),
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
      n('underBright', 'under layers brightness', 0, 1.5, 0.05),
      color('beamColor', 'beam colour'),
      n('beams', 'beams', 0, 14, 1),
      n('beamBright', 'beam brightness', 0, 1.5, 0.05),
      n('beamWidth', 'beam width', 0.005, 0.1, 0.005),
      n('beamSlant', 'beam slant', -0.8, 0.8, 0.02, '0 = straight down'),
      n('beamSway', 'beam sway', 0, 2, 0.05),
      n('beamSpeed', 'beam sway speed', 0, 2, 0.05),
      n('beamReach', 'beam length', 0.2, 1, 0.05, '1 = to the floor'),
      { key: 'beamLetters', label: 'beam letters', kind: 'text', hint: 'faint -> bright' },
      color('floorColor', 'pebble colour'),
      n('floorBright', 'pebble brightness', 0, 1.5, 0.05),
      n('pebbleFont', 'pebble letter size', 4, 16, 1),
      n('pebbleGaps', 'pebble gaps', 0, 0.8, 0.01),
      n('floorTop', 'floor surface brightness', 0, 1, 0.05, 'behind the bright row'),
      n('bedHeight', 'gravel bed height', 0, 0.15, 0.005, 'seen through the front glass'),
      n('bedPeak', 'bright row position', 0, 1, 0.05, '0 = top of the bed, 1 = bottom'),
      n('bedFade', 'fade below the bright row', 0.3, 5, 0.1, 'bigger = faster'),
      { key: 'pebbleLetters', label: 'pebble letters', kind: 'text', hint: 'one letter = one pebble' },
      { key: 'pebbleFar', label: 'pebble letters (far)', kind: 'text' },
      n('caustics', 'floor light pattern', 0, 1.5, 0.05),
      n('causticSize', 'light pattern size', 0.3, 3, 0.05),
      color('rockColor', 'stone colour'),
      n('rocks', 'stones', 0, 12, 1),
      n('rockSize', 'stone size', 0.02, 0.25, 0.005, 'part of the tank width'),
      n('rockHeight', 'stone height', 0.2, 1.5, 0.05, 'compared to the width'),
      n('rockLight', 'stone light', 0, 1.5, 0.05),
      n('rockLumps', 'stone bumps', 0, 0.5, 0.01),
      { key: 'rockLetters', label: 'stone letters', kind: 'text', hint: 'dark -> bright' },
      n('seed', 'seed (places)', 1, 99, 1),
    ],
    mount(canvas, stage) {
      const stopTank = startTankView(canvas)
      // a fish v2 swims in front of the tank (its own canvas on top; click = food)
      const fishCv = document.createElement('canvas')
      stage.appendChild(fishCv)
      const fish = startFish2(fishCv)
      fish.layer.surfaceAt = (z) => tankSurfaceY(fish.layer.H, z)
      const kindBefore = FISH2.kind
      const pick = (kind: string) => () => {
        FISH2.kind = kind
        fish.newFish()
      }
      return {
        stop: () => {
          fish.stop()
          fishCv.remove()
          stopTank()
          FISH2.kind = kindBefore
        },
        actions: {
          rainbowfish: pick('rainbow-video'),
          angelfish: pick('angel-video'),
          clownfish: pick('clown-video'),
        },
      }
    },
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
      { key: 'tintOn', label: 'colour on', kind: 'choice', options: { off: 'off', 'clownfish only': 'clown-video', 'angelfish only': 'angel-video', 'rainbowfish only': 'rainbow-video', all: 'all' } },
      color('tintDark', 'colour: dark parts (edges)'),
      color('tintMid', 'colour: body (orange)'),
      color('tintLight', 'colour: bright parts (white)'),
      pair('tintSplit', 'part split (brightness)', 0, 1, 0.01, 'dark -> body, body -> white'),
      n('tintLift', 'fill (lift middle greys)', 0.2, 1, 0.01, '1 = off; lower = fuller body'),
      n('tintFont', 'colour fish: letter size', 4, 20, 1, 'big = each letter readable'),
      { key: 'bodyLetters', label: 'letters: body', kind: 'text', hint: 'thin -> solid' },
      { key: 'whiteLetters', label: 'letters: white parts', kind: 'text', hint: 'thin -> solid' },
      { key: 'edgeLetters', label: 'letters: dark edges', kind: 'text', hint: 'empty = none' },
      n('tintCover', 'min fish under a letter', 0, 1, 0.05),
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
    ],
    mount(canvas, stage) {
      // mock layout with the same class names as the app (the spider reads its lines)
      const mock = document.createElement('div')
      mock.className = 'mock-layout'
      mock.innerHTML =
        '<div class="sidebar"><div class="sidebar-foot"></div></div><div class="people"></div>'
      stage.appendChild(mock)
      const run = startSpider(canvas, { linesRoot: mock })
      return { stop: () => { run.stop(); mock.remove() }, actions: { 'new spider': run.newSpider } }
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
]
