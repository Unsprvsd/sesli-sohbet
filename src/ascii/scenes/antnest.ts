// ANT NEST — side view of an ant nest, made from a seed (studio study, ant farm environment).
// Shape (user sketch + the founding-tube photo, 2026-12-08): WIDE FLAT ROOMS (flat floor,
// lumpy ceiling) joined by NARROW, wobbly corridors. Not straight down: rooms are dug next to
// rooms (mostly sideways), and nearby rooms get extra corridors = alternative routes / loops
// (carved-block nest photo, 2026-12-08). Ordered inside: the queen lives in the deepest
// finished room, brood just above her, food in the middle, top rooms empty.
// Every part has a dig time, so `growth` 0..1 shows the SAME nest at any stage
// (start / middle / full). Settings: ANTNEST (final values: src/ascii/final.json "antnest").

import { applyFinal } from '../tune'
import { hash, edgeChar } from './antShared'
import { crystalRgb, drawFloorGlow, mossLights } from './antlook_light'
import { makeBeamFossils, setBeamFossilFx, drawBeamSparkles, type BeamFossilFx } from './antlook_beam_fossils'
import { brickWall, drawLanterns, drawSilhouette, type DetailOpts } from './antlook_details'
import { ANT_FLAGS, packBits, unpackBits, type NestDelta, type NestSave, type SavedAnt } from '../../antfarm/nestSave'
import { ANTV2, AntV2, Sparks, antV2Font, antV2Length, drawAntV2At, type Proj } from './antv2'
import { newStats, newWall, stepBrain, type BrainAnt, type NestWorld } from './antbrain'
import { BugV2 } from './antbug'
import { COMBAT, bugBusy, makeFighter, stepCombat, type Fighter, stepWar } from './antcombat'
import { NestWall, WallLine, type Spot } from './nestwall'
import { NestTiles, tileDistances } from './nesttiles'
import { WaterSim } from './nestwater'
import { NESTPLANTS, drawNestPlants } from './nestplants'
import { babyTint, drawCarriedEgg, drawCarriedFood, drawClutch, drawEgg, drawPile, drawStack, type FoodLook } from './antfoodlook'
import { findPath, nearestSurface, reachable, type PathGrid } from './nestpath'
import { goalDone, goalFrontier, goalRemaining, growthWanted, planRoomGoal, type DigGoal, type GoalGrid, type GoalOpts } from './nestgoals'

function detailOpts(): DetailOpts { return { lanternCount: ANTNEST.lanternCount, lanternBright: ANTNEST.lanternBright, lanternColor: ANTNEST.lanternColor, lanternBlue: ANTNEST.lanternBlue, lanternRed: ANTNEST.lanternRed, lanternMix: ANTNEST.lanternMix, bricks: ANTNEST.bricks, brickColor: ANTNEST.brickColor, brickBright: ANTNEST.brickBright, silStrength: ANTNEST.silStrength, silRadius: ANTNEST.silRadius, seed: ANTNEST.seed } }
export const ANTNEST = {
  plants: NESTPLANTS, // small plants on the ground line (settings in nestplants.ts; knobs: studio 'plants')
  seed: 1,
  view: 'three', // 'three' = start | middle | full side by side, 'one' = overview (whole nest), 'zoom' = close camera
  zoom: 4, // zoom view: how close (1 = whole nest)
  camX: 0.5, // zoom view: camera centre (part of the nest width / height)
  camY: 0.4,
  follow: false, // zoom view: camera follows an ant
  growth: 1, // 'one' view: 0 = nothing dug .. 1 = full nest
  stageStart: 0.1,
  stageMid: 0.45,
  playSeconds: 20, // "play growth": 0 -> 1 in this many seconds
  surface: 0.1, // ground line (part of the height)
  wild: 0.55, // how messy: corridor curves + swell, room tilt
  chambers: 22, // rooms (the first one = founding room)
  down: 0.45, // 0 = grows sideways, 1 = mostly downward
  wander: 0.6, // 1 = new rooms grow from the newest ones (long wandering chains), 0 = from any room (bushy)
  loops: 0.5, // extra corridors between nearby rooms = alternative routes
  roomSize: 0.7, // smaller rooms (was 1.1)
  roomFlat: 1.15, // room width / height (was 1.4: more oval)
  floorFlat: 0, // 0 = round bottom (was 0.3), 1 = flat floor
  lumpy: 0.1, // uneven ceiling (was 0.5: smooth ovals) (the floor stays flat)
  depthShrink: 0.3, // deeper rooms this much smaller
  corridor: 1.2, // corridor half width (was 0.75) (1 = 1 % of the panel)
  corridorLen: 6, // gap between neighbour rooms (corridor length)
  // soil things (not part of the nest, always there)
  stones: 16,
  stoneSize: 1,
  crystals: 7,
  crystalSize: 1,
  pools: 2,
  poolSize: 1,
  poolFill: 0.65, // how full the water pools are
  // look
  look: 'lines', // 'lines' = white walls on black (terminal style), 'soil' = brown soil letters
  fontSize: 5,
  wall: '#e6e6e6',
  grain: 0.05, // faint soil dots (lines look)
  grainColor: '#3c3c3c',
  layers: 0.35, // soil layer bands
  rim: 7, // px: packed soil dots / lighter soil around the dug parts
  // volume (lines look): rooms are hollows lit from one side
  lightFrom: 135, // degrees: 0 = from the right, 90 = from above, 135 = top left
  bevel: 18, // px: lit inner slope along the walls
  bevelBright: 1.3,
  backDots: 0.05, // faint dots on the back wall of the rooms
  wallShade: 0.55, // walls facing away from the light this much darker
  stoneVolume: 1,
  // crystal light + ants
  v2: false, // ant farm v2 features on (set by the studio's "ant farm v2" scene; v1 = git tag antfarm-v1)
  // v2 look: surface light beam + fossils (src/ascii/scenes/antlook_beam_fossils.ts; v2 only)
  beamOn: true, // moving surface light over the whole width + a few beams going down into the soil
  beamAngle: 8, // degrees from straight down (positive = leans right)
  beamWidth: 0.012, // beam width (part of the panel width in letters)
  beamStrength: 0.7, // how dense / bright the beam letters are
  beamColor: '#ffd36b', // warm yellow
  beamX: 0.1, // shifts where the beams are (0..1, wraps around)
  beamDrift: 1, // speed of the sliding surface light, the sway and the sparkles
  topBeams: 8, // the light from above: how many soft cones from the top edge onto the ground (they overlap = edge to edge)
  topBeamWidth: 0.2, // width where a cone meets the ground (part of the nest width)
  topBeamStrength: 0.2, // how dense / bright (the first version was 0.8: too strong)
  skyColor: '#9fd0ff', // light sky blue (the colour of that light)
  skyLight: 0, // (OFF: user did not want it) // everything above the soil a bit brighter (soft warm light over the sky area, 0 = off)
  beamCount: 3, // how many swaying beams going down from the top of the canvas towards the plants
  beamReach: 16, // how far down a beam goes (letter rows below the ground line)
  beamSway: 0.6, // how far a beam sways left / right (letters)
  surfaceLight: 0, // sliding letter light along the ground line (0 = off, user did not want it for now)
  fossils: 2, // ammonite spirals buried in the soil
  fossilSize: 0.35, // size of fossils and rock lumps (small)
  fossilBright: 0.4, // very dark grey: higher = a bit lighter
  lumps: 3, // faint rock lumps in the soil
  lightsOn: false, // room lamp light + crystal light on the walls (v1: off; v2 forces it on)
  lampColor: '#ff9a3c', // warm orange lamp light (v1; crystal light stays ice blue)
  lampRed: '#ff4a4a', // v2: lamps come in four colours (each lamp has its own, fixed)
  lampPurple: '#b46bff',
  lampYellow: '#ffd23c',
  lampBlue: '#4aa8ff',
  floorGlow: 0.4, // v2: bright letter row (= - ~ _) lying on the floor of lit rooms, 0 = off
  floorGlowHeight: 1, // v2: rows of fading letters (: . ,) above the lit floor
  floorGlowColor: '#ff9a3c', // v2: floor glow colour (warm orange)
  redCrystal: 0.15, // v2: part of the crystal clusters that shine red (the red pocket), 0 = none
  redCrystalColor: '#ff4a4a', // v2: colour of the red crystal light
  mossLights: 2, // v2: green lights under the ground line (moss / plants), 0 = none
  mossColor: '#6dff7a', // v2: green light colour
  mossLight: 28, // v2: px radius of one green light
  mossStrength: 0.4, // v2: strength of the green lights
  crystalLight: 45, // px: light radius around each crystal cluster
  crystalLightStrength: 0.7,
  lamps: 0.4, // part of the finished rooms with a crystal lamp (the queen's room always)
  lampLight: 1.4, // lamp light radius (x room width)
  lampStrength: 0.8,
  airGlow: 0.04, // soft coloured glow in the air around lamps + carried crystals
  // v2 look details (antlook_details.ts)
  lanternCount: 2, // v2: small warm point lights on room / tunnel walls (0 = none)
  lanternBright: 0.6, // v2: lantern brightness
  lanternColor: '#ff8a2a', // v2: warm lantern colour
  lanternBlue: '#4aa8ff', // v2: blue lanterns (like the ice crystals)
  lanternRed: '#ff4a4a', // v2: red lanterns
  lanternMix: 0.6, // v2: part of the lanterns that are blue or red instead of warm (0 = all warm)
  bricks: false, // (off: it made the walls dim; v1 walls are bright white and clean) // v2: wall letters in a two-letter brick rhythm ([] #= |_) instead of one letter
  brickColor: '#8a7566', // v2: brick colour (dim brownish grey)
  brickBright: 0.8, // v2: brick brightness (brighter next to light)
  silStrength: 0, // v2: dark zone behind an ant in lamp light (0 = off; user did not like the black patch)
  silRadius: 1.6, // v2: size of that zone (x ant length)
  ants: 12, // ant v2 ants in the nest (per panel)
  antSpeed: 15, // px / s
  antSize: 1.1, // ant length (1 = 1 % of the nest)
  ant: '#ffffff',
  // routes: ants plan a way through the rooms + tunnels, walk it, rest in the room, go again
  routesOn: true,
  routeSpeed: 1.5, // walking a route is this much faster than wandering
  idleMin: 6, // seconds an ant stays in a room before the next trip
  idleMax: 20,
  showRoutes: false, // draw each ant's planned route (to check it)
  idleGroom: 0.25, // chance, each time an idle ant decides what to do next, that it cleans itself
  idleMeet: 0.2, // ... that it goes to a mate in the same room and touches antennae
  // digging: the nest grows only from the ants' work (view 'one' / 'zoom')
  digOn: false,
  surfaceStart: false, // dig mode: start with solid ground (nothing dug); the queen walks in from the surface, workers come out one by one
  flexWorkers: false, // surfaceStart: the first workers do every job in turn (the app: 2 workers only, the rest are born)
  pileLook: 1, // food piles are drawn as if they held this many times more units (the app: 1 bought food = 1 unit, drawn as a pile)
  // ---- hostile visitor: a beetle comes in, eats the food stack, the ants fight it (studio: "send beetle") ----
  bugEatTime: 2.5, // seconds the visitor needs to eat one unit of food at the stack
  bugScale: ANTV2.queenSize, // its size x an ant's (= the queen's size, so its letters are as big as hers)
  bugSpeed: 0.45, // its walking speed x an ant's
  bugLegs: 1, // its leg length
  carcassFood: 8, // the dead visitor is worth this many units of food (the foragers carry pieces to the stack)
  corpseTime: 40, // seconds a dead ant lies there
  knockback: 7, // a bite of the (bigger) beetle throws the ant back this fast (body lengths / s; it slows down quickly: about 1 body length in all)
  fightSparks: 4, // spark letters per bite
  bugColor: '#e2b783',
  hurtColor: '#ff5a4a', // flash after a bite
  deadColor: '#7a7a7a',
  hpDim: 0.4, // brightness of a nearly dead creature (1 = no dimming)
  biteColor: '#ffd9a0',
  alarmColor: '#ff6a5a',
  combat: { ...COMBAT }, // the fight rules (antcombat.ts): health, bites, alarm
  // ---- a second colony (its queen comes in at the other end): red ants, enemies of the first one ----
  rivalColor: '#ff5140',
  rivalQueen: '#ff8a70',
  rivalHurt: '#ffffff', // a red ant flashes white after a bite
  warWorkers: 4, // with two colonies: new workers come out of the ground until a colony has this many
  warPause: 60, // ... but not for this many seconds after one of them died
  patrol: 0.2, // with two colonies: chance that an idle trip goes to the ground between the two entrances
  heal: 0.06, // health a calm hurt ant gets back per second
  workerEvery: 8, // surfaceStart: seconds between new workers coming out of the ground (until `ants` of them)
  showLabel: true, // the small caption on top of the picture (the app turns it off)
  diggers: 0.4, // part of the ants that dig (each ant has ONE role: digger, forager, nurse or idle)
  foragers: 0.3, // part of the ants that fetch food from the ground and stack it in the nest
  nurses: 0.2, // part of the ants that feed the queen and carry her eggs to the nursery (the rest only idle)
  breed: true, // the queen lays eggs from stored food: `ants` is only the STARTING number (off: `ants` is kept live)
  maxAnts: 60, // the queen is not fed for new eggs when ants + eggs would pass this
  queenDeeper: 3, // the queen moves when a good floor is at least this many rows deeper than hers
  hatchTime: 25, // seconds an egg needs in the nursery
  growTime: 30, // seconds a baby needs to grow up (after it has eaten)
  queenGrowFrom: 1, // the queen's size at the start (1 = her standard size)
  queenGrowTo: 2.5, // ... after the last step (at most 2.5 x standard)
  queenGrowSteps: 20, // she grows in this many steps
  queenGrowEvery: 2, // a new step after every this many meals
  queenGrowCurve: 3, // 1 = every step the same, 3 = small steps first, big ones near the end
  layTime: 6, // seconds the queen eats (then she lays one egg)
  eatTime: 2, // seconds a baby needs to eat one unit of food
  pickTime: 1.5, // seconds a forager needs to pick up one unit of food
  foodPile: 12, // units of food in one drop (shift + click above the ground line, or the "drop food" button)
  digTime: 10, // seconds to dig out one pellet (about)
  cellsPerBite: 40, // soil cells in one pellet (one cell is removed every digTime / cellsPerBite seconds)
  cellsPerAnt: 700, // the colony plans a new room when it has fewer open (dry) cells than this per ant
  waterFlows: true, // water in the pools runs out when an ant digs into it
  pellet: '#c9a27a', // colour of the soil pellet in the jaws
  stoneEdge: '#a3a3a3',
  stoneFill: '#4a4a4a',
  crystal: '#bff3ff',
  crystalGlow: 6, // px
  sparkle: 0.25, // tip flashes per second (about)
  water: '#7fbfff',
  soilDark: '#3a2516',
  soilLight: '#c99a5c',
  rimLight: '#f0c98a',
  grass: '#7fae55',
  brood: '#f3e6cc',
  egg: '#f2f2f2', // the eggs (waiting, in the nursery, carried)
  food: '#e0a83c',
  // food + egg look (letters, glow, sparkles: src/ascii/scenes/antfoodlook.ts)
  foodGlow: 3, // px, glow of the food 'o' (and the egg)
  foodSparks: 0, // tiny dots drifting up from a pile (0 = none)
  foodBright: 1.6, // brightness of the food letters and their glow (1 = plain amber, more = brighter / whiter on top)
  foodDetail: 5, // letters per food unit in a pile (a pile of 12 = 60 letters); more = a fuller, finer heap
  foodLetters: 1, // letter size of food + eggs (x the letter size, grows with the zoom)
  queen: '#e0693f',
}
applyFinal(ANTNEST, 'antnest')

type Role = 'queen' | 'brood' | 'food' | 'empty' | 'start'
type P = { x: number; y: number; r: number }
type Tunnel = { pts: P[]; t0: number; t1: number; a: number; b: number } // a / b = room index at each end (-1 = ground)
type Room = {
  cx: number; cy: number; a: number; b: number; tilt: number; harm: number[]
  ex: number; ey: number; t0: number; t1: number; role: Role
}
type Blob = { cx: number; cy: number; a: number; b: number; tilt: number; harm: number[] }
type Pool = Blob & { fill: number }
type Cluster = { shards: { x0: number; y0: number; x1: number; y1: number }[]; ph: number }
type Nest = {
  W: number; H: number; top: number; entX: number; tunnels: Tunnel[]; rooms: Room[]
  stones: Blob[]; pools: Pool[]; crystals: Cluster[]
}

/** small seeded random (mulberry32) */
function rng(seed: number) {
  let a = Math.floor(seed) * 2654435761
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** smooth value noise 0..1 */
function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y)
  const fx = x - xi, fy = y - yi
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

/** the whole nest for a W x H panel */
export function genNest(W: number, H: number, seed: number): Nest {
  const S = ANTNEST
  const R = rng(seed * 7919 + 17)
  const u = Math.min(W, H) / 100
  const w = S.wild
  const top = H * S.surface
  const B = Math.min(W, H * 1.6)
  const tunnels: Tunnel[] = []
  const rooms: Room[] = []
  let swell = 0
  const radius = () => {
    swell = (swell + (R() - 0.5) * 0.5) * 0.9
    return Math.max(0.45 * u, S.corridor * u * (1 + w * 0.8 * swell))
  }
  const harm = () => [R() * 6.283, R() * 6.283, R() * 6.283, R() * 6.283]
  const gap = 4 * u
  /** true if a new corridor runs into an existing one (ends excluded) */
  const crosses = (pts: P[]) => {
    for (let i = 3; i < pts.length - 3; i++) {
      const p = pts[i]
      for (const t of tunnels) for (const q of t.pts) if (Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r + 2 * u) return true
    }
    return false
  }
  const inRoom = (x: number, y: number, skip: Room[]) =>
    rooms.some((q) => !skip.includes(q) && Math.abs(x - q.cx) < q.a + u && Math.abs(y - q.cy) < q.b + u)
  const fits = (cx: number, cy: number, a: number, b: number) => {
    if (cx - a < 2 * u || cx + a > W - 2 * u || cy - b < top + 4 * u || cy + b * 0.8 > H - 2 * u) return false
    for (const q of rooms) if (Math.abs(cx - q.cx) < a + q.a + gap && Math.abs(cy - q.cy) < b + q.b + gap) return false
    return true
  }
  /** point on a room's edge facing (tx, ty) */
  const edge = (r: Room, tx: number, ty: number): [number, number] => {
    const an = Math.atan2((ty - r.cy) / r.b, (tx - r.cx) / r.a)
    const ey = Math.sin(an)
    return [r.cx + Math.cos(an) * r.a * 0.92, r.cy + ey * r.b * 0.85]
  }
  /** wobbly corridor between two points (bent to one side) */
  const corridor = (x0: number, y0: number, x1: number, y1: number): P[] => {
    const len = Math.hypot(x1 - x0, y1 - y0)
    const nx = -(y1 - y0) / (len || 1), ny = (x1 - x0) / (len || 1)
    const bend = (R() - 0.5) * len * 0.5 * w
    const steps = Math.max(2, Math.round(len / (0.8 * u)))
    const pts: P[] = []
    const ph = R() * 6.283
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const off = bend * 4 * t * (1 - t) + Math.sin(t * 9 + ph) * u * 0.8 * w * Math.sin(t * Math.PI)
      pts.push({ x: x0 + (x1 - x0) * t + nx * off, y: y0 + (y1 - y0) * t + ny * off, r: radius() })
    }
    return pts
  }
  const makeRoom = (cx: number, cy: number, a: number, b: number, ex: number, ey: number, t0: number): Room => {
    const room: Room = { cx, cy, a, b, tilt: (R() - 0.5) * 0.25 * w, harm: harm(), ex, ey, t0, t1: t0 + 0.02 + 0.03 * (a / (B * 0.1)), role: 'empty' }
    rooms.push(room)
    return room
  }
  const size = (cy: number) => {
    const depthT = Math.max(0, (cy - top) / (H - top))
    const a = B * (0.05 + 0.045 * R()) * S.roomSize * (1 - S.depthShrink * depthT)
    return [a, Math.max(3 * u, a / (S.roomFlat * (0.8 + 0.4 * R())))]
  }

  // entrance + founding room just under the ground
  const n = Math.max(1, Math.round(S.chambers))
  const tStep = 0.9 / n
  const entX = W * (0.3 + R() * 0.4)
  {
    const [a, b] = size(top + H * 0.1)
    const cx = Math.min(W - a - 3 * u, Math.max(a + 3 * u, entX + (R() - 0.5) * a * 1.5))
    const cy = top + H * 0.06 + b + R() * H * 0.04
    const sh = corridor(entX, top - u, cx + (R() - 0.5) * a * 0.6, cy - b * 0.6)
    tunnels.push({ pts: sh, t0: 0, t1: 0.02, a: -1, b: 0 })
    const e = sh[sh.length - 1]
    const r0 = makeRoom(cx, cy, a, b, e.x, e.y, 0.02)
    r0.role = 'start'
  }

  // grow: each new room next to an existing one, joined by a corridor
  const links = new Set<string>()
  const link = (i: number, j: number) => links.add(i < j ? `${i}-${j}` : `${j}-${i}`)
  for (let k = 1; k < n; k++) {
    const t0 = 0.02 + k * tStep
    let made = false
    for (let tryN = 0; tryN < 40 && !made; tryN++) {
      const pi = R() < S.wander ? Math.max(0, rooms.length - 1 - Math.floor(R() * 3)) : Math.floor(R() * rooms.length)
      const par = rooms[pi]
      // direction: sideways mostly, downward by `down`, rarely up
      const side = R() < 0.5 ? 0 : Math.PI
      const tilt = (R() - 0.25) * (0.5 + S.down * 1.6)
      const dir = side === 0 ? tilt : Math.PI - tilt
      const [a, b] = size(par.cy + Math.sin(dir) * par.b * 3)
      const dist = S.corridorLen * u * (0.4 + R() * 0.9)
      const cx = par.cx + Math.cos(dir) * (par.a + a + dist)
      const cy = par.cy + Math.sin(dir) * (par.b + b + dist) * 1.6
      if (!fits(cx, cy, a, b)) continue
      const [x0, y0] = edge(par, cx, cy)
      const tmp: Room = { cx, cy, a, b, tilt: 0, harm: [], ex: 0, ey: 0, t0: 0, t1: 0, role: 'empty' }
      const [x1, y1] = edge(tmp, par.cx, par.cy)
      const pts = corridor(x0, y0, x1, y1)
      if (pts.some((p) => inRoom(p.x, p.y, [par])) || crosses(pts)) continue
      tunnels.push({ pts, t0: t0 - 0.015, t1: t0, a: pi, b: rooms.length })
      makeRoom(cx, cy, a, b, x1, y1, t0)
      link(pi, rooms.length - 1)
      made = true
    }
  }

  // alternative routes: extra corridors between nearby rooms that are not joined yet
  const reach = S.corridorLen * u * 2.2
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const p = rooms[i], q = rooms[j]
      if (links.has(`${i}-${j}`)) continue
      const gx = Math.abs(p.cx - q.cx) - p.a - q.a, gy = Math.abs(p.cy - q.cy) - p.b - q.b
      if (Math.max(gx, gy) > reach || R() > S.loops) continue
      const [x0, y0] = edge(p, q.cx, q.cy)
      const [x1, y1] = edge(q, p.cx, p.cy)
      const pts = corridor(x0, y0, x1, y1)
      if (pts.some((pt) => inRoom(pt.x, pt.y, [p, q])) || crosses(pts)) continue
      const t0 = Math.max(p.t1, q.t1) + 0.02 + R() * 0.05
      tunnels.push({ pts, t0, t1: t0 + 0.02, a: i, b: j })
      link(i, j)
    }
  }

  // stones, crystals and water pools in the soil (not part of the nest, there from the start).
  // Own random stream: changing these never moves the rooms.
  const R2 = rng(seed * 31 + 5)
  const stones: Blob[] = [], pools: Pool[] = [], crystals: Cluster[] = []
  const blob = (cx: number, cy: number, a: number, b: number): Blob =>
    ({ cx, cy, a, b, tilt: (R2() - 0.5) * 0.6, harm: [R2() * 6.283, R2() * 6.283, R2() * 6.283, R2() * 6.283] })
  const clear = (cx: number, cy: number, a: number, b: number, m: number) => {
    if (cx - a < 2 * u || cx + a > W - 2 * u || cy - b < top + 3 * u || cy + b > H - u) return false
    for (const q of rooms) if (Math.abs(cx - q.cx) < a + q.a + m && Math.abs(cy - q.cy) < b + q.b + m) return false
    for (const t of tunnels) for (const p of t.pts) if (Math.abs(p.x - cx) < a + p.r + m && Math.abs(p.y - cy) < b + p.r + m) return false
    for (const q of [...stones, ...pools]) if (Math.abs(cx - q.cx) < a + q.a + m && Math.abs(cy - q.cy) < b + q.b + m) return false
    return true
  }
  for (let k = 0; k < Math.round(S.pools); k++) {
    for (let tr = 0; tr < 80; tr++) {
      const a = B * (0.05 + 0.04 * R2()) * S.poolSize, b = a / (1.5 + 0.5 * R2())
      const cx = a + R2() * (W - 2 * a), cy = top + H * 0.3 + R2() * (H * 0.7 - top - b - 2 * u)
      if (clear(cx, cy, a, b, 3 * u)) { pools.push({ ...blob(cx, cy, a, b), tilt: 0, fill: S.poolFill * (0.8 + 0.4 * R2()) }); break }
    }
  }
  for (let k = 0; k < Math.round(S.stones); k++) {
    for (let tr = 0; tr < 40; tr++) {
      let a = u * (1.2 + R2() * 3.2) * S.stoneSize
      if (R2() < 0.15) a *= 2
      const b = a * (0.55 + 0.3 * R2())
      const cx = R2() * W, cy = top + 4 * u + R2() * (H - top - 5 * u)
      if (clear(cx, cy, a, b, 2 * u)) { stones.push(blob(cx, cy, a, b)); break }
    }
  }
  for (let k = 0; k < Math.round(S.crystals); k++) {
    let bx = 0, by = 0, ang = -Math.PI / 2, ok = false
    if (stones.length && R2() < 0.6) {
      const st = stones[Math.floor(R2() * stones.length)]
      bx = st.cx + (R2() - 0.5) * st.a * 0.8
      by = st.cy - st.b * 0.85
      ang = -Math.PI / 2 + (R2() - 0.5) * 0.9
      ok = true
    } else {
      for (let tr = 0; tr < 40 && !ok; tr++) {
        bx = R2() * W
        by = top + 6 * u + R2() * (H - top - 8 * u)
        ang = -Math.PI / 2 + (R2() - 0.5) * 1.6
        ok = clear(bx, by, 3 * u, 3 * u, 2 * u)
      }
    }
    if (!ok) continue
    // a tidy cluster: a fan of pointed prisms from one base, tall in the middle, shorter to the sides.
    // Each prism = two edge lines + a centre line that meet at the tip (so it has some body, not one thin line).
    const shards: Cluster['shards'] = []
    const nP = 3 + Math.floor(R2() * 3)
    const tall = u * (3.4 + R2() * 1.6) * S.crystalSize
    for (let i = 0; i < nP; i++) {
      const f = nP > 1 ? i / (nP - 1) - 0.5 : 0 // -0.5 .. 0.5 across the fan
      const an = ang + f * 0.95 + (R2() - 0.5) * 0.12
      const len = tall * (1 - 0.5 * Math.abs(f) * 2) * (0.92 + R2() * 0.16)
      const w = Math.min(0.75 * u, len * 0.2)
      const ox = f * 1.5 * u
      const tx = bx + ox + Math.cos(an) * len, ty = by + Math.sin(an) * len
      const px = -Math.sin(an), py = Math.cos(an)
      for (const side of [-1, 0, 1]) shards.push({ x0: bx + ox + px * w * side, y0: by + py * w * side, x1: tx, y1: ty })
    }
    crystals.push({ shards, ph: R2() })
  }

  return { W, H, top, entX, tunnels, rooms, stones, pools, crystals }
}

/** growth where the founding tunnel + room are dug: the ants start digging from here */
// surfaceStart: nothing is dug at all (the first goal starts at the ground line, see firstGoal)
let reelDigStart: number | null = null // marketing reel only: start half grown (null everywhere else)
const digStartOf = (n: Nest) => (ANTNEST.surfaceStart ? 0 : reelDigStart ?? Math.max(n.tunnels[0].t1, n.rooms[0].t1) + 0.005)

type View = { z: number; vx: number; vy: number }
/** the nest seen through a camera: every position and size scaled to screen pixels */
function transformNest(n: Nest, v: View): Nest {
  const X = (x: number) => (x - v.vx) * v.z, Y = (y: number) => (y - v.vy) * v.z
  const blob = <T extends Blob>(b: T): T => ({ ...b, cx: X(b.cx), cy: Y(b.cy), a: b.a * v.z, b: b.b * v.z })
  return {
    W: n.W, H: n.H, top: Y(n.top), entX: X(n.entX),
    tunnels: n.tunnels.map((t) => ({ ...t, pts: t.pts.map((p) => ({ x: X(p.x), y: Y(p.y), r: p.r * v.z })) })),
    rooms: n.rooms.map((r) => ({ ...blob(r), ex: X(r.ex), ey: Y(r.ey) })),
    stones: n.stones.map(blob),
    pools: n.pools.map(blob),
    crystals: n.crystals.map((c) => ({ ...c, shards: c.shards.map((s) => ({ x0: X(s.x0), y0: Y(s.y0), x1: X(s.x1), y1: Y(s.y1) })) })),
  }
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const prog = (g: number, t0: number, t1: number) => clamp01((g - t0) / Math.max(1e-6, t1 - t0))

/** outline of a room, `p` = how far it is dug (0..1): grows out from the corridor end */
function roomPoly(r: Room, p: number, lumpy: number): [number, number][] {
  const s = 0.2 + 0.8 * p
  const cx = r.ex + (r.cx - r.ex) * s, cy = r.ey + (r.cy - r.ey) * s
  const a = r.a * s, b = r.b * Math.min(1, 0.45 + 0.55 * p)
  const out: [number, number][] = []
  const cs = Math.cos(r.tilt), sn = Math.sin(r.tilt)
  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2
    const ex = Math.cos(t)
    let ey = Math.sin(t)
    let m = 1
    for (let k = 0; k < 4; k++) m += (lumpy * 0.22 / (k + 2)) * Math.sin((k + 2) * t + r.harm[k])
    if (ey > 0) {
      const ff = ANTNEST.floorFlat
      ey = (1 - 0.3 * ff) * Math.pow(ey, 1 - 0.55 * ff) // round .. flat floor
      m = 1 + (m - 1) * (1 - 0.85 * ff)
    } else ey = -Math.pow(-ey, 0.8) // lumpy dome
    const lx = a * ex * m, ly = b * ey * m
    out.push([cx + lx * cs - ly * sn, cy + lx * sn + ly * cs])
  }
  return out
}

/** outline of a stone / pool: round lumpy blob */
function blobPoly(b: Blob, lumpy: number): [number, number][] {
  const out: [number, number][] = []
  const cs = Math.cos(b.tilt), sn = Math.sin(b.tilt)
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * Math.PI * 2
    let m = 1
    for (let k = 0; k < 4; k++) m += (lumpy * 0.2 / (k + 2)) * Math.sin((k + 2) * t + b.harm[k])
    const lx = b.a * Math.cos(t) * m, ly = b.b * Math.sin(t) * m
    out.push([b.cx + lx * cs - ly * sn, b.cy + lx * sn + ly * cs])
  }
  return out
}

const hex = (h: string): [number, number, number] => {
  const v = parseInt(h.replace('#', ''), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
/** a colour between two hex colours (t = how much of b), darkened by k (1 = not) */
const mixHex = (a: string, b: string, t: number, k = 1) => {
  const A = hex(a), B = hex(b)
  return `rgb(${Math.round((A[0] + (B[0] - A[0]) * t) * k)},${Math.round((A[1] + (B[1] - A[1]) * t) * k)},${Math.round((A[2] + (B[2] - A[2]) * t) * k)})`
}
const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] as [number, number, number]

const SOIL_RAMP = '.,:;=+*#%@'
const STONE_RAMP = ' .:-=+*'
const BEVEL_RAMP = '.,:;-=+*'

const lineChar = (dx: number, dy: number) =>
  Math.abs(dx) > 2 * Math.abs(dy) ? '-' : Math.abs(dy) > 2 * Math.abs(dx) ? '|' : dx * dy > 0 ? '\\' : '/'

/** an ant in the nest = the brain's ant (antbrain.ts) + the queen's sparkles, which are only looks */
type NestAnt = BrainAnt & { id?: number; seen?: { spot: Spot; act: string; t: number }; sparks?: Sparks; rh?: number; wasBaby?: boolean; ate?: boolean; fighter?: Fighter; bugMode?: 'eat' | 'search' | 'leave' | 'hunt'; searched?: number; leaveX?: number; huntLast?: [number, number]; huntN?: number; noHuntUntil?: number; alpha?: number; dead?: boolean; red?: boolean; knock?: number; knockDir?: 1 | -1 } // rh = the ant's own random number (0..1): its role comes from it
/** the tile world of one panel: the grid the ants walk on, the water, and (in dig mode) what the colony digs now */
type TW = {
  tiles: NestTiles
  walk: Uint8Array // what the ants can walk next to: open cells, and (dig mode) the sky above the ground line too
  pg: PathGrid // tiles + walk mask as the path finder wants it
  crys: Uint8Array // crystal cells (they are stone for the ants, but drawn as crystals, not as stone)
  entX: number; top: number // entrance (nest px) and ground line
  digging: boolean
  key: string
  sim: WaterSim | null
  rev: number // grows when an open cell changes (a dig): caches keyed on it are renewed
  wrev: number // grows when water moved
  clock: number // seconds of simulated time (dig mode)
  simAcc: number
  goal: DigGoal | null; goalsDone: number; nextId: number; planAt: number
  rand: () => number; rand2: () => number
  delivered: number // pellets put down at the entrance (the mound outside grows from them)
  dugCells: number
  A0: number // "amount dug" of the founding tunnel + room (for the mound size)
  stillKey: string // what the still picture was built from
  fieldRev: number; fieldW: number; fieldT: number // when the wall line was made: digs, water moves, sim time
  grid: { rev: number; g: GoalGrid; stone: Uint8Array; open: Uint8Array } | null
  reach: { rev: number; wrev: number; t: number; set: Set<number>; list: number[]; nest: number[] } | null
  antSeq: number; spawnAt: number // ants made so far (each gets its own role hash) / next time a new worker may come in
  food: FoodPile[]; foodSeq: number // piles of food on the ground (dropped by users)
  stack: FoodStack | null // the food stored in the nest
  stored: number // units ever put on the stack
  face: { rev: number; gid: number; reach: object | null; pt: [number, number] | null } | null
  queen: QueenState // the queen's eating / laying timer, the egg that waits next to her, the reservations
  nursery: Nursery | null // where the eggs lie
  carriedEggs: number // eggs in a nurse's jaws
  cnt: { dropped: number; fedQueen: number; eaten: number; eggsLaid: number; hatched: number; born: number; antDeaths: number; bugKills: number; bugAte: number; bugLeft: number } // counters (tests + food conservation)
  plan?: { cells: Uint8Array; total: number; left: number; faces: [number, number][]; t: number } // marketing reel: the nest the ants have to dig
  bugs: NestAnt[]; corpses: { na: NestAnt; t: number; pile: FoodPile | null; gone: boolean }[]; fx: NFx[] // hostile visitors, dead bodies, fight effects
  pendingBugs: number; fightSeq: number // visitors waiting to come in / ids for the fighters
  qGoal: { pt: [number, number]; t0: number } | null // the floor spot the queen walks to (a deeper room); null = she stays
  qCheckAt: number // next time (sim clock) to look for a deeper room for her
  qWant: boolean // a deeper room exists: no new feeding jobs until she is idle and has walked there
  noFaceSince: number // sim clock since when the current goal had no reachable dig front (-1 = it has one)
  queenMoves: number // moves she has finished
  // ---- two colonies in one nest (see makeRival): the soil, the water, the food on the ground and the clock are shared
  side: 0 | 1 // whose view of the nest this is: 0 = the first colony, 1 = the red one
  rival: TW | null // the red colony (null = there is only one)
  owner: Uint8Array // who dug a cell (0 / 1): each colony lives and stores only in its own rooms
  spotted: NestAnt[] // enemies somebody of this colony sees now
  home0?: number // the red colony: the first colony's entrance
}
/** the queen: mode '' = nothing, 'eat' = she eats the unit (layTime s), 'lay' = she lays (short); then one egg waits (`egg` = its spot) */
type QueenState = { mode: '' | 'eat' | 'lay'; t: number; eggs: number; egg: [number, number] | null; feedReserved: boolean; eggReserved: boolean }
/** the nursery: a floor spot like the stack's, with the eggs lying in it (hatchAt = clock time) */
type Nursery = { col: number; row: number; eggs: { hatchAt: number }[]; rev: number; wrev: number; t: number; bad: boolean }
/** a pile of food on the ground: x = world px, n = units left */
type FoodPile = { id: number; x: number; n: number; at?: [number, number]; total?: number } // `at` = a pile inside the nest (a dead visitor's body), `total` = its size at the start
/** a spark / ring / cross of the fight (world px) */
type NFx = { x: number; y: number; t: number; life: number; kind: 'spark' | 'ring' | 'x'; ch: string; vx: number; vy: number; r: number }
/** the stored food: stands on the floor cell (col, row) of the nest, n units; `bad` = its floor was dug / flooded and no new place exists */
type FoodStack = { col: number; row: number; n: number; rev: number; wrev: number; t: number; bad: boolean }
const NEST_GAP = 3 // cells of soil that always stay between two colonies' rooms
const STACK_HALF = 2 // cells left / right of the stack middle that must be floor (room floors are a little curved: long flat runs are rare; the widest run is still preferred)
const NARROW_HALF = 2 // the nursery and the queen need only 5 cells of flat floor (room floors are a little curved, long flat runs are rare)
const FLOOR_UP = 4 // free rows a floor needs above it for the stack / nursery / queen (the first room is only 6 rows high)
const STACK_SIDE = 6 // the ants stand about this many cells beside the middle (the nearest reachable surface cell there)
const newTW = (tiles: NestTiles, crys: Uint8Array, entX: number, top: number, digging: boolean, key: string, A0: number): TW => {
  // walk mask: in dig mode the sky counts as open space, so the ground line is a wall the ants can walk on
  const walk = new Uint8Array(tiles.open)
  if (digging) walk.fill(1, 0, tiles.skyRows * tiles.cols)
  return {
  tiles, walk, pg: { cols: tiles.cols, rows: tiles.rows, cw: tiles.cw, lh: tiles.lh, open: walk, water: tiles.water }, crys, entX, top, digging, key, sim: null, rev: 0, wrev: 0, clock: 0, simAcc: 0,
  goal: null, goalsDone: 0, nextId: 1, planAt: 0, rand: rng(ANTNEST.seed * 131 + 7), rand2: rng(ANTNEST.seed * 7 + 1),
  delivered: 0, dugCells: 0, A0, stillKey: '', fieldRev: 0, fieldW: 0, fieldT: -1, grid: null, reach: null, face: null,
  antSeq: 0, spawnAt: 0, food: [], foodSeq: 1, stack: null, stored: 0,
  queen: { mode: '', t: 0, eggs: 0, egg: null, feedReserved: false, eggReserved: false }, nursery: null, carriedEggs: 0,
  cnt: { dropped: 0, fedQueen: 0, eaten: 0, eggsLaid: 0, hatched: 0, born: 0, antDeaths: 0, bugKills: 0, bugAte: 0, bugLeft: 0 },
  bugs: [], corpses: [], fx: [], pendingBugs: 0, fightSeq: 1,
  qGoal: null, qCheckAt: 5, qWant: false, noFaceSince: -1, queenMoves: 0,
  side: 0, rival: null, owner: new Uint8Array(tiles.cols * tiles.rows), spotted: [],
  }
}
/** what a colony has for itself; everything else in TW belongs to both. (`SAVED_RIVAL` + entX are kept in the save.) */
const SAVED_RIVAL = ['goal', 'goalsDone', 'nextId', 'planAt', 'delivered', 'dugCells', 'antSeq', 'spawnAt', 'stack', 'stored', 'queen', 'nursery', 'cnt', 'qGoal', 'qCheckAt', 'queenMoves'] as const
/** the second colony: the same nest seen by it. Its own things are plain fields, all others read and write the first one's. */
function makeRival(tw: TW, entX: number): TW {
  const own: Partial<TW> = {
    side: 1, entX, home0: tw.entX, goal: null, goalsDone: 0, nextId: 1, planAt: 0, delivered: 0, dugCells: 0, A0: 0, antSeq: 1000, spawnAt: 0, stack: null, stored: 0,
    queen: { mode: '', t: 0, eggs: 0, egg: null, feedReserved: false, eggReserved: false }, nursery: null, carriedEggs: 0,
    cnt: { dropped: 0, fedQueen: 0, eaten: 0, eggsLaid: 0, hatched: 0, born: 0, antDeaths: 0, bugKills: 0, bugAte: 0, bugLeft: 0 },
    qGoal: null, qCheckAt: 5, qWant: false, noFaceSince: -1, queenMoves: 0, face: null, reach: null, grid: null, spotted: [],
  }
  const r = { ...own } as TW
  for (const k of Object.keys(tw) as (keyof TW)[]) {
    if (k in own) continue
    Object.defineProperty(r, k, { enumerable: true, get: () => tw[k], set: (v) => { (tw as unknown as Record<string, unknown>)[k] = v } })
  }
  return r
}
/** where the second colony comes in: far from the first entrance, where a shaft + room can be dug (no stone, water, rooms) */
function rivalEntrance(tw: TW): number {
  const T = tw.tiles, o = goalOpts(tw), half = Math.ceil(o.roomSize) + 2, deep = T.skyRows + Math.ceil((o.corridorLen * 0.9 * Math.sqrt(T.cw * T.lh)) / T.lh + (2 * o.roomSize) / o.roomFlat) + 4
  const ex = Math.round(tw.entX / T.cw)
  let best = ex < T.cols / 2 ? Math.round(T.cols * 0.82) : Math.round(T.cols * 0.18), bv = Infinity
  // (not in a corner: it needs soil on both sides)
  const edge = Math.max(half + 3, Math.round(T.cols * 0.14))
  for (let x = edge; x < T.cols - edge; x++) {
    const far = Math.abs(x - ex)
    if (far < T.cols * 0.28) continue
    let bad = 0
    for (let y = T.skyRows; y < Math.min(T.rows, deep); y++) for (let q = x - half; q <= x + half; q++) { const i = y * T.cols + q; if (T.open[i] || T.stone[i] || T.water[i]) bad++ }
    const v = bad - Math.min(0.45, far / T.cols) * 60
    if (v < bv) { bv = v; best = x }
  }
  return (best + 0.5) * T.cw
}
/** the ants of one colony */
const antsOf = (tw: TW | null, ants: NestAnt[], side = tw?.side ?? 0): NestAnt[] => (tw?.rival ? ants.filter((n) => !!n.red === (side === 1)) : ants)
/** did this colony dig the cell? */
const mine = (tw: TW, i: number) => !tw.rival || tw.owner[i] === tw.side
const stillKeyOf = (tw: TW) => `${tw.rev}|${tw.delivered}|${tw.rival?.delivered ?? '-'}`

/** the surface spot at the entrance (where pellets are put down) */
function entranceOf(tw: TW): [number, number] {
  const i = nearestSurface(tw.tiles, [tw.entX, tw.top])
  return i >= 0 ? tw.tiles.centre(i) : [tw.entX, tw.top]
}
/** goal grid: tiles + the CLOSED POCKETS (open cells the entrance cannot reach by open cells) marked as stone and not
 *  open, so goals never start in a pocket and the dig front never faces one. Recomputed only when a cell was dug. */
function goalGridOf(tw: TW): GoalGrid {
  if (tw.grid && tw.grid.rev === tw.rev) return tw.grid.g
  const T = tw.tiles, { cols, rows } = T
  const stone = tw.grid ? tw.grid.stone : new Uint8Array(cols * rows)
  const open = tw.grid ? tw.grid.open : new Uint8Array(cols * rows)
  stone.set(T.stone)
  open.set(T.open)
  const seen = new Uint8Array(cols * rows)
  const e = entranceOf(tw)
  const start = T.cellAt(e[0], e[1])
  if (start >= 0 && T.open[start] && mine(tw, start)) {
    const q = [start]
    seen[start] = 1
    for (let h = 0; h < q.length; h++) for (const j of T.neighbours4(q[h])) if (T.open[j] && !seen[j] && mine(tw, j)) { seen[j] = 1; q.push(j) } // (the other colony's rooms are like stone)
  }
  for (let i = 0; i < stone.length; i++) if (T.open[i] && !seen[i]) { stone[i] = 1; open[i] = 0 }
  // the two nests must never join under the ground: the soil between the entrances would become an island nobody can walk to
  if (tw.rival) {
    for (let y = T.skyRows; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      if (!T.open[i] || tw.owner[i] === tw.side) continue
      for (let dy = -NEST_GAP; dy <= NEST_GAP; dy++) for (let dx = -NEST_GAP; dx <= NEST_GAP; dx++) {
        const q = x + dx, w = y + dy
        if (q >= 0 && w >= T.skyRows && q < cols && w < rows && !open[w * cols + q]) stone[w * cols + q] = 1
      }
    }
  }
  const g: GoalGrid = { cols, rows, open, stone, water: T.water, skyRows: T.skyRows }
  tw.grid = { rev: tw.rev, g, stone, open }
  return g
}
/** surface cells the ants can reach from the entrance (renewed after a dig, and at most once a second while water moves) */
function reachOf(tw: TW) {
  const c = tw.reach
  if (c && c.rev === tw.rev && (c.wrev === tw.wrev || tw.clock - c.t < 1)) return c
  const set = reachable(tw.pg, entranceOf(tw))
  const list = Array.from(set)
  // `nest` = only the spots inside the nest (below the ground line): idle ants never stand outside
  const first = tw.tiles.skyRows * tw.tiles.cols
  return (tw.reach = { rev: tw.rev, wrev: tw.wrev, t: tw.clock, set, list, nest: list.filter((i) => i >= first && mine(tw, i)) })
}

/** a floor cell: open, dry, solid ground below, and `up` free dry cells above it */
function floorCell(T: NestTiles, x: number, y: number, up: number): boolean {
  if (x < 0 || x >= T.cols || y < 1 || y >= T.rows - 1) return false
  const i = y * T.cols + x
  if (!T.open[i] || T.water[i] || T.open[i + T.cols]) return false
  for (let k = 1; k <= up; k++) { const j = i - k * T.cols; if (j < 0 || !T.open[j] || T.water[j]) return false }
  return true
}
/** the stack's floor still holds (dry floor under all of its width, a little room above) */
function stackOk(tw: TW, st: { col: number; row: number }, half = STACK_HALF): boolean {
  for (let x = st.col - half; x <= st.col + half; x++) if (!floorCell(tw.tiles, x, st.row, 3)) return false
  return true
}
/** choose a place for the stack: the widest dry floor (>= 9 cells), deep enough, 6 cells of room above, reachable, and
 *  at least 10 cells away from the queen; if there is none, any floor that is wide enough. null if nothing fits. */
function chooseStore(tw: TW, ants: BrainAnt[]): { col: number; row: number } | null {
  return chooseFloor(tw, ants, tw.nursery && !tw.nursery.bad ? [tw.nursery] : [])
}
/** the cell (col, row) where the queen stands, or null */
function queenCell(tw: TW, ants: BrainAnt[]): { col: number; row: number } | null {
  const T = tw.tiles
  const q = ants.find((n) => n.ant.queen)
  if (!q) return null
  const p = q.surf.at(q.ant.x), c = T.cellAt(p.x, p.y)
  if (c < 0) return null
  const col = c % T.cols
  return { col, row: (c - col) / T.cols }
}
/** a wide dry floor for the stack or the nursery: at least 10 cells from the queen and from `others`; if there is none,
 *  any floor that does not overlap `others` */
function chooseFloor(tw: TW, ants: BrainAnt[], others: { col: number; row: number }[], forQueen = false, half = STACK_HALF): { col: number; row: number } | null {
  const T = tw.tiles, r = reachOf(tw)
  const qq = forQueen ? null : queenCell(tw, ants) // (a place for the queen herself does not keep away from her)
  const qc = qq ? qq.col : -999, qr = qq ? qq.row : -999
  let best: { col: number; row: number; w: number } | null = null, fallback: { col: number; row: number; w: number } | null = null
  let tight: { col: number; row: number; w: number } | null = null // side by side with the other pile: better than a queen who waits for a second room
  const deep: { col: number; row: number; w: number }[] = [] // queen: every good floor, the deepest few are compared at the end
  for (let y = T.skyRows + 9; y < T.rows - 1; y++) {
    for (let x = 0; x < T.cols;) {
      if (!floorCell(T, x, y, FLOOR_UP)) { x++; continue }
      let x1 = x
      while (x1 + 1 < T.cols && floorCell(T, x1 + 1, y, FLOOR_UP)) x1++
      const w = x1 - x + 1
      // the middle of the floor, and (when it is wide) both ends: one small room can then hold the stack, the nursery and the queen
      const cands = w >= 2 * half + 1 ? [(x + x1) >> 1, x + half, x1 - half] : []
      for (const col of cands) {
        if (!r.set.has(y * T.cols + col) || !mine(tw, y * T.cols + col)) continue
        const near = (Math.abs(col - qc) < 10 && Math.abs(y - qr) < 8) || others.some((o) => Math.abs(col - o.col) < 10 && Math.abs(y - o.row) < 8)
        const overlap = others.some((o) => Math.abs(col - o.col) < 5 + half && Math.abs(y - o.row) < 4) // the two piles would lie on each other
        if (forQueen) { if (!near) deep.push({ col, row: y, w }) }
        else {
          if (!near && (!best || w > best.w)) best = { col, row: y, w }
          if (!overlap && (!fallback || w > fallback.w)) fallback = { col, row: y, w }
          if (half < 3 && others.length && !others.some((o) => Math.abs(col - o.col) < 5 && Math.abs(y - o.row) < 4) && (!tight || w > tight.w)) tight = { col, row: y, w }
        }
      }
      x = x1 + 1
    }
  }
  if (forQueen) {
    // the deepest floor; among the floors within 3 rows of it the widest one
    if (!deep.length) return null
    const maxRow = Math.max(...deep.map((d) => d.row))
    let pick: { col: number; row: number; w: number } | null = null
    for (const d of deep) if (d.row >= maxRow - 3 && (!pick || d.w > pick.w)) pick = d
    return pick
  }
  return best ?? fallback ?? tight
}
/** where the ants stand to put food on the stack: a reachable floor cell beside it (null = no stack place) */
function storeStand(tw: TW, ants: BrainAnt[]): [number, number] | null {
  const T = tw.tiles
  let st = tw.stack
  if (st && st.bad) st = null
  if (!st) {
    const c = chooseStore(tw, ants)
    if (!c) return null
    // (a new place keeps the units already stored)
    tw.stack = st = { col: c.col, row: c.row, n: tw.stack?.n ?? 0, rev: tw.rev, wrev: tw.wrev, t: tw.clock, bad: false }
  }
  return standBeside(tw, st)
}
/** a reachable surface cell beside a stack / nursery (the side nearer to the entrance first) */
function standBeside(tw: TW, st: { col: number; row: number }): [number, number] | null {
  const T = tw.tiles, r = reachOf(tw)
  const ex = T.cellAt(tw.entX, tw.top) % T.cols
  const sides = [st.col - STACK_SIDE, st.col + STACK_SIDE].sort((p, q) => Math.abs(p - ex) - Math.abs(q - ex))
  for (const x of sides) {
    const i = nearestSurface(tw.pg, [(x + 0.5) * T.cw, (st.row + 0.5) * T.lh], 4)
    if (i >= 0 && r.set.has(i)) return T.centre(i)
  }
  return null
}
/** where the ants stand to use the nursery (it is chosen now if it does not exist yet; its eggs move with it) */
function nurseryStand(tw: TW, ants: BrainAnt[]): [number, number] | null {
  let nu = tw.nursery
  if (nu && nu.bad) nu = null
  if (!nu) {
    const c = chooseFloor(tw, ants, tw.stack && !tw.stack.bad ? [tw.stack] : [], false, NARROW_HALF)
    if (!c) return null
    tw.nursery = nu = { col: c.col, row: c.row, eggs: tw.nursery?.eggs ?? [], rev: tw.rev, wrev: tw.wrev, t: tw.clock, bad: false }
  }
  return standBeside(tw, nu)
}
/** same check as checkStack, for the nursery (the eggs and their timers stay when it moves) */
function checkNursery(tw: TW, ants: BrainAnt[]) {
  const nu = tw.nursery
  if (!nu || (nu.rev === tw.rev && (nu.wrev === tw.wrev || tw.clock - nu.t < 1))) return
  nu.rev = tw.rev
  nu.wrev = tw.wrev
  nu.t = tw.clock
  if (stackOk(tw, nu, NARROW_HALF)) { nu.bad = false; return }
  const c = chooseFloor(tw, ants, tw.stack && !tw.stack.bad ? [tw.stack] : [], false, NARROW_HALF)
  if (c) { nu.col = c.col; nu.row = c.row; nu.bad = false } else nu.bad = true
}
/** a reachable surface cell next to the queen (a few cells to the side nearer the entrance); null if she cannot be reached */
function queenStand(tw: TW, ants: BrainAnt[]): [number, number] | null {
  const T = tw.tiles, r = reachOf(tw)
  const q = ants.find((n) => n.ant.queen)
  if (!q) return null
  const p = q.surf.at(q.ant.x)
  const ex = tw.entX
  const sides = [-4, 4].sort((a, b) => Math.abs(p.x + a * T.cw - ex) - Math.abs(p.x + b * T.cw - ex))
  for (const dx of [...sides, 0]) {
    const i = nearestSurface(tw.pg, [p.x + dx * T.cw, p.y], 4)
    if (i >= 0 && r.set.has(i)) return T.centre(i)
  }
  return null
}
/** every ~5 s (sim time): is there a floor at least `queenDeeper` rows deeper than the queen's? Then she walks there (tw.qGoal).
 *  Only while she is idle: not eating / laying, no egg waiting or carried, no feeding job reserved, not walking. */
function checkQueenMove(tw: TW, ants: BrainAnt[]) {
  if (tw.clock < tw.qCheckAt) return
  tw.qCheckAt = tw.clock + 5
  const Q = tw.queen
  const q = ants.find((n) => n.ant.queen)
  if (!q || tw.qGoal || q.route) return
  const qc = queenCell(tw, ants)
  if (!qc) return
  const others: { col: number; row: number }[] = []
  if (tw.stack && !tw.stack.bad) others.push(tw.stack)
  if (tw.nursery && !tw.nursery.bad) others.push(tw.nursery)
  const c = chooseFloor(tw, ants, others, true, NARROW_HALF)
  tw.qWant = !!c && c.row >= qc.row + Math.max(1, ANTNEST.queenDeeper)
  if (!tw.qWant || !c) return
  // she is busy (eating, laying, an egg waits or is carried, a feeding job is on its way): no new feeding jobs are given
  // (queenWants says no while qWant), so she soon becomes idle and walks
  if (q.act || Q.mode || Q.eggs > 0 || Q.feedReserved || Q.eggReserved || tw.carriedEggs > 0) return
  tw.qWant = false
  tw.qGoal = { pt: tw.tiles.centre(c.row * tw.tiles.cols + c.col), t0: tw.clock }
}
/** check the stack's floor now and then (after digs, or while water moves); choose a new place if it broke */
function checkStack(tw: TW, ants: BrainAnt[]) {
  const st = tw.stack
  if (!st || (st.rev === tw.rev && (st.wrev === tw.wrev || tw.clock - st.t < 1))) return
  st.rev = tw.rev
  st.wrev = tw.wrev
  st.t = tw.clock
  if (stackOk(tw, st)) { st.bad = false; return }
  const c = chooseStore(tw, ants)
  if (c) { st.col = c.col; st.row = c.row; st.bad = false } else st.bad = true
}
/** the ground standing cell next to world x (a surface cell of the walk grid) or -1 */
function groundCell(tw: TW, x: number): number {
  return nearestSurface(tw.pg, [x, (tw.tiles.skyRows - 0.5) * tw.tiles.lh])
}
/** put a pile of `n` units on the ground at world x (joins a pile that is already close) */
function dropFoodAt(tw: TW, x: number, n: number): FoodPile {
  const T = tw.tiles
  x = Math.min(T.cols * T.cw - 4 * T.cw, Math.max(4 * T.cw, x))
  const near = tw.food.find((p) => !p.at && Math.abs(p.x - x) < 8 * T.cw)
  if (near) { near.n += n; tw.cnt.dropped += n; return near }
  const p = { id: tw.foodSeq++, x, n }
  tw.cnt.dropped += n
  tw.food.push(p)
  return p
}
/** surfaceStart: the very first dig goal, made by hand because there is no open space to start from yet:
 *  a short shaft straight down from the entrance, then a small round room */
const firstGoal = (tw: TW, id: number): DigGoal => {
  const T = tw.tiles, o = goalOpts(tw)
  const x = Math.round(tw.entX / T.cw), y0 = T.skyRows
  const rx = Math.max(3, o.corridor * 1.3), ry = Math.max(2.5, (rx * T.cw) / T.lh)
  const depth = Math.max(5, Math.round((o.corridorLen * 0.9 * Math.sqrt(T.cw * T.lh)) / T.lh))
  const stamps: DigGoal['stamps'] = []
  for (let y = y0; y < y0 + depth; y += ry * 0.9) stamps.push({ x, y, rx, ry })
  const rrx = o.roomSize
  stamps.push({ x, y: y0 + depth + (rrx / o.roomFlat) * 0.7, rx: rrx, ry: rrx / o.roomFlat })
  return { id, kind: 'room', stamps, by: 'first' }
}
const goalOpts = (tw: TW): GoalOpts => {
  const T = tw.tiles, S = ANTNEST
  const Wp = T.cols * T.cw, Hp = T.rows * T.lh, u = Math.min(Wp, Hp) / 100, B = Math.min(Wp, Hp * 1.6)
  const cm = Math.sqrt(T.cw * T.lh) // a cell is not square: use its mean size
  return {
    down: S.down, roomSize: (B * 0.07 * S.roomSize) / T.cw, roomFlat: (S.roomFlat * T.lh) / T.cw,
    corridor: (S.corridor * u) / cm, corridorLen: (S.corridorLen * u) / cm,
  }
}

/** what the ants' brain (antbrain.ts) gets to know about this nest: all of it comes from the tile world + the line
 *  around it (nestwall.ts). If the map design changes, this is the one place that must keep giving the same answers. */
/** (the red colony's view has its own entX: this is the first colony's) */
const firstEntX = (tw: TW) => tw.home0 ?? tw.entX
type WallHold = { wall: NestWall } // the line around the nest changes while the ants dig: everything reads the current one through this
const wallFrom = (tw: TW) => {
  const T = tw.tiles
  // (dig mode: the ground line outside belongs to it, the ants walk there too)
  return new NestWall({ cols: T.cols, rows: T.rows, cw: T.cw, lh: T.lh, open: tw.walk, water: T.water, minY: tw.digging ? (T.skyRows - 2) * T.lh : (T.skyRows + 1) * T.lh })
}
/** the visitor leaves (it reached the entrance) */
function bugLeave(tw: TW, na: NestAnt) {
  const i = tw.bugs.indexOf(na)
  if (i >= 0) tw.bugs.splice(i, 1)
  tw.cnt.bugLeft++
}
/** reel dig plan: is soil cell i planned and next to open (dry) space? returns that open neighbour, or -1 */
function planOpenBy(tw: TW, i: number): number {
  const T = tw.tiles
  if (!tw.plan?.cells[i] || !T.isSoil(i)) return -1
  for (const j of T.neighbours4(i)) if ((T.open[j] || j < T.skyRows * T.cols) && !T.water[j]) return j
  return -1
}
/** a random spot the ants can reach where the plan can be dug (the list is renewed every second) */
function planFace(tw: TW): [number, number] | null {
  const P = tw.plan!, T = tw.tiles
  if (tw.clock - P.t >= 1 || !P.faces.length) {
    P.t = tw.clock
    P.faces = []
    const r = reachOf(tw)
    for (let i = T.skyRows * T.cols; i < T.open.length; i++) {
      const j = planOpenBy(tw, i)
      if (j >= 0 && r.set.has(j)) P.faces.push(T.centre(j))
    }
  }
  return P.faces.length ? P.faces[Math.floor(tw.rand2() * P.faces.length)] : null
}
/** the planned cell nearest to (qx, qy) within `reach` cells that can be bitten now, -1 = none */
function planCell(tw: TW, qx: number, qy: number, reach: number): number {
  const T = tw.tiles, r = Math.ceil(reach) + 1
  let best = -1, bd = (reach + 1) ** 2
  for (let y = Math.round(qy) - r; y <= Math.round(qy) + r; y++) for (let x = Math.round(qx) - r; x <= Math.round(qx) + r; x++) {
    const i = T.idx(x, y), d = (x - qx) ** 2 + (y - qy) ** 2
    if (i >= 0 && d < bd && planOpenBy(tw, i) >= 0) { best = i; bd = d }
  }
  return best
}
function worldOf(h: WallHold, u: number, tw: TW, ants: () => BrainAnt[], digOn: boolean): NestWorld {
  const T = tw.tiles
  return {
    u, get wall() { return h.wall }, get ants() { return ants() }, digOn,
    idleSpot: (near, radius) => {
      const r = reachOf(tw)
      const list = digOn ? r.nest : r.list // dig mode: only spots inside the nest, never on the ground outside
      if (!list.length) return null
      const pick = () => T.centre(list[Math.floor(tw.rand2() * list.length)])
      // two colonies: now and then a trip to the ground between the two entrances (that is where they meet)
      if (!near && digOn && tw.rival && tw.rand2() < ANTNEST.patrol && ants().length >= 8) { // (a small colony stays at home)
        const a = tw.rival.entX, b = tw.side ? firstEntX(tw) : tw.entX
        const gi = groundCell(tw, a + (b - a) * (0.35 + 0.3 * tw.rand2()))
        if (gi >= 0 && r.set.has(gi)) return T.centre(gi)
      }
      if (!near || radius === undefined) return pick()
      for (let k = 0; k < 30; k++) {
        const p = pick()
        if (Math.hypot(p[0] - near[0], p[1] - near[1]) <= radius) return p
      }
      const close = list.filter((i) => { const p = T.centre(i); return Math.hypot(p[0] - near[0], p[1] - near[1]) <= radius })
      return close.length ? T.centre(close[Math.floor(tw.rand2() * close.length)]) : null
    },
    entrance: () => entranceOf(tw),
    // the open surface cell next to the soil cell the colony digs next
    face: () => {
      if (digOn && tw.plan) return planFace(tw)
      if (!digOn || !tw.goal) return null
      const r = reachOf(tw)
      const f = tw.face
      if (f && f.rev === tw.rev && f.gid === tw.goal.id && f.reach === r) return f.pt
      const e = entranceOf(tw), ec = T.cellAt(e[0], e[1])
      const ex = ec % T.cols, ey = (ec - ex) / T.cols
      // the soil cell nearest to the entrance may be one whose open neighbours the ants cannot walk to (a gap that is only
      // diagonal): skip it (hide it from the goal for this look) and try the next one, so one such cell never stops the digging
      const g0 = goalGridOf(tw)
      let g = g0
      let pt: [number, number] | null = null
      for (let tries = 0; tries < 40 && !pt; tries++) {
        const fc = goalFrontier(tw.goal, g, ex, ey)
        if (fc < 0) break
        let bd = Infinity
        for (const j of T.neighbours4(fc)) {
          if ((!T.open[j] && j >= T.skyRows * T.cols) || T.water[j] || !r.set.has(j)) continue // (the sky above the ground line counts as open)
          const jx = j % T.cols, d = (jx - ex) ** 2 + ((j - jx) / T.cols - ey) ** 2
          if (d < bd) { bd = d; pt = T.centre(j) }
        }
        if (!pt) {
          if (g === g0) g = { ...g0, stone: g0.stone.slice() }
          g.stone[fc] = 1
        }
      }
      tw.face = { rev: tw.rev, gid: tw.goal.id, reach: r, pt }
      return pt
    },
    dig: (x, y, reach) => {
      if (!digOn || (!tw.goal && !tw.plan)) return false
      const rc = reach / Math.sqrt(T.cw * T.lh)
      const i = tw.plan ? planCell(tw, x / T.cw - 0.5, y / T.lh - 0.5, rc) : goalFrontier(tw.goal!, goalGridOf(tw), x / T.cw - 0.5, y / T.lh - 0.5, rc)
      if (i < 0 || !T.dig(i)) return false
      tw.walk[i] = 1
      tw.owner[i] = tw.side
      tw.sim?.wakeAround(i)
      tw.dugCells++
      // thin soil that is left standing (3 or 4 open sides) crumbles away, so no loose specks stay in the open air
      const todo = [i]
      while (todo.length) {
        const c = todo.pop()!
        const cx = c % T.cols, cy = (c - cx) / T.cols
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const j = T.idx(cx + dx, cy + dy)
          if (j < 0 || !T.isSoil(j) || T.neighbours4(j).filter((k) => T.open[k]).length < 3) continue
          T.dig(j)
          tw.walk[j] = 1
          tw.owner[j] = tw.side
          tw.sim?.wakeAround(j)
          tw.dugCells++
          todo.push(j)
        }
      }
      tw.rev++
      return true
    },
    drop: () => { tw.delivered++ },
    // food: the nearest pile to the entrance -> the ground cell beside it (null = no food, or not reachable)
    foodSpot: () => {
      if (!digOn || !tw.food.length) return null
      let p = tw.food[0]
      for (const q of tw.food) if (Math.abs(q.x - tw.entX) < Math.abs(p.x - tw.entX)) p = q
      if (p.at) {
        // a dead visitor's body inside the nest: the surface spot next to it
        const b = h.wall.near(p.at[0], p.at[1], [0, -1])
        if (!b) return null
        const q = NestWall.at(b.loop, b.s)
        return [q.x, q.y]
      }
      const i = groundCell(tw, p.x)
      return i >= 0 && reachOf(tw).set.has(i) ? T.centre(i) : null
    },
    // one unit from the pile nearest to (x, y), if the ant's mouth is within `reach` of it
    takeFood: (x, y, reach) => {
      let p: FoodPile | null = null, bd = Infinity
      const gy = (T.skyRows - 0.5) * T.lh
      for (const q of tw.food) { const d = q.at ? Math.hypot(q.at[0] - x, q.at[1] - y) : Math.hypot(q.x - x, (y - gy) * 0.5); if (d < bd) { bd = d; p = q } }
      if (!p || bd > reach) return false
      if (--p.n <= 0) tw.food.splice(tw.food.indexOf(p), 1)
      return true
    },
    putBack: (x) => { dropFoodAt(tw, x, 1); tw.cnt.dropped-- }, // (the same unit, not a new one)
    storeSpot: () => (digOn ? storeStand(tw, ants()) : null),
    storeFood: () => {
      if (!tw.stack) return
      tw.stack.n++
      tw.stored++
    },
    // ---- life cycle: stack -> queen -> egg -> nursery -> baby (the nest owns every timer and counter) ----
    stackCount: () => tw.stack?.n ?? 0,
    queenSpot: () => (digOn ? queenStand(tw, ants()) : null),
    // the queen is hungry: food is stored, she is not busy, no egg waits, nobody is on the job yet, and the colony may grow.
    // A "true" reserves the job for the asking nurse.
    queenWants: () => {
      const Q = tw.queen
      if (!digOn || !ants().some((n) => n.ant.queen)) return false
      if (!tw.stack || tw.stack.n <= 0 || tw.stack.bad || Q.mode || Q.eggs > 0 || Q.feedReserved || tw.qGoal || tw.qWant) return false // (not while she walks, or is about to walk, to a new room)
      if (ants().length + (tw.cnt.eggsLaid - tw.cnt.hatched) >= ANTNEST.maxAnts) return false
      Q.feedReserved = true
      return true
    },
    cancelFeed: () => { tw.queen.feedReserved = false },
    // one unit leaves the stack (a nurse carries it to the queen, a baby eats it on the spot)
    takeStored: (x, y, reach) => {
      void reach // the ants stand beside the stack, so there is no distance check
      const st = tw.stack
      if (!st || st.n <= 0) return false
      st.n--
      void x; void y // (a baby that eats here is counted by countEaten: it is seen when its `fed` flag turns on)
      return true
    },
    // the unit reached the queen: she eats for layTime seconds, then lays one egg next to her
    feedQueen: () => {
      const Q = tw.queen
      Q.feedReserved = false
      Q.mode = 'eat'
      Q.t = Math.max(0.1, ANTNEST.layTime)
      tw.cnt.fedQueen++
    },
    eggWaiting: () => {
      const Q = tw.queen
      if (Q.eggs <= 0 || Q.eggReserved) return false
      Q.eggReserved = true
      return true
    },
    cancelEgg: () => { tw.queen.eggReserved = false },
    takeEgg: () => {
      const Q = tw.queen
      if (Q.eggs <= 0) return false
      Q.eggs--
      Q.eggReserved = false
      if (Q.eggs <= 0) Q.egg = null
      tw.carriedEggs++
      return true
    },
    nurserySpot: () => (digOn ? nurseryStand(tw, ants()) : null),
    eggBack: () => {
      if (tw.carriedEggs <= 0) return
      const Q = tw.queen, q = ants().find((n) => n.ant.queen)
      tw.carriedEggs--
      Q.eggs++
      if (q && !Q.egg) { const p = q.surf.at(q.ant.x - q.dir * ANTNEST.antSize * u * q.ant.m.size * 0.9); Q.egg = [p.x, p.y] }
    },
    placeEgg: () => {
      if (tw.carriedEggs <= 0) return
      if (!tw.nursery || tw.nursery.bad) nurseryStand(tw, ants())
      if (!tw.nursery) return
      tw.carriedEggs--
      tw.nursery.eggs.push({ hatchAt: tw.clock + ANTNEST.hatchTime })
    },
    queenAct: () => tw.queen.mode,
    // the floor spot the queen should walk to (a deeper room); null = she stays. Done when she stands close to it.
    queenHome: () => {
      const g = tw.qGoal
      if (!digOn || !g) return null
      const q = ants().find((n) => n.ant.queen)
      if (!q) { tw.qGoal = null; return null }
      const p = q.surf.at(q.ant.x)
      if (!q.route && Math.hypot(p.x - g.pt[0], p.y - g.pt[1]) < 3 * ANTNEST.antSize * u) { tw.qGoal = null; tw.queenMoves++; return null }
      if (tw.clock - g.t0 > 240) { tw.qGoal = null; return null } // she could not get there: give up
      return g.pt
    },
    // a baby has grown up: it gets the role its own random number gives
    grown: (na) => grownUp(tw, na as NestAnt),
    // ---- hostile visitor ----
    // while there is food on the stack the visitor goes to it, else it leaves through the entrance
    bugGoal: (na) => {
      // an ant close by: go for it (the visitor does not just stand there while it is bitten)
      const me = (na as NestAnt).fighter
      if (me) {
        const bl = ANTNEST.antSize * u
        let best: NestAnt | null = null, bd = Infinity
        for (const o of ants() as NestAnt[]) {
          if (o.ant.queen || o.baby) continue
          const p = o.surf.at(o.ant.x), d = Math.hypot(p.x - me.x, p.y - me.y)
          if (d < bd) { bd = d; best = o }
        }
        const nb = na as NestAnt
        if (best && bd < ANTNEST.combat.sight * bl * 1.5 && tw.clock >= (nb.noHuntUntil ?? 0)) {
          // (an ant that is close in a straight line may be far (or not reachable) along the wall: if the hunt gets nowhere
          // for a few looks, the visitor gives it up for a while and goes on with its own business)
          const q = me
          if (nb.huntLast && Math.hypot(q.x - nb.huntLast[0], q.y - nb.huntLast[1]) < 0.3 * bl) nb.huntN = (nb.huntN ?? 0) + 1
          else nb.huntN = 0
          nb.huntLast = [q.x, q.y]
          if ((nb.huntN ?? 0) >= 3) { nb.noHuntUntil = tw.clock + 10; nb.huntN = 0 }
          else {
            const p = best.surf.at(best.ant.x)
            nb.bugMode = 'hunt'
            na.poll = 0.5
            return [p.x, p.y]
          }
        }
      }
      const st = tw.stack
      if (st && !st.bad && st.n > 0) {
        const sp = storeStand(tw, ants())
        if (sp) { (na as NestAnt).bugMode = 'eat'; return sp }
      }
      // no food to eat: look around inside the nest (two places), then leave along the ground the way it came (it never
      // vanishes at the entrance)
      const nb = na as NestAnt
      if ((nb.searched ?? 0) < 2) {
        const list = reachOf(tw).nest
        if (list.length) { nb.bugMode = 'search'; return T.centre(list[Math.floor(tw.rand2() * list.length)]) }
      }
      nb.bugMode = 'leave'
      const gi = nb.leaveX !== undefined ? groundCell(tw, nb.leaveX) : -1
      return gi >= 0 && reachOf(tw).set.has(gi) ? T.centre(gi) : entranceOf(tw)
    },
    bugArrived: (na) => {
      const nb = na as NestAnt
      if (nb.bugMode === 'hunt') { na.poll = 0.3; return }
      if (nb.bugMode === 'eat') { na.act = 'bugEat'; na.actT = ANTNEST.bugEatTime; na.trip = 1e9; na.wait = 0 }
      else if (nb.bugMode === 'search') { nb.searched = (nb.searched ?? 0) + 1; na.wait = 1.5 + Math.random() * 2; na.poll = 1 } // (sniffs around, then the next place)
      else bugLeave(tw, nb)
    },
    bugEat: (na) => {
      const st = tw.stack
      if (!st || st.n <= 0) return false
      st.n--
      tw.cnt.bugAte++
      ;(na as NestAnt).searched = 99 // (it has eaten: when the food is gone it just leaves)
      return st.n > 0
    },
    // a spot right next to the nearest visitor, on this ant's side of it
    fightSpot: (na) => {
      if (tw.rival) {
        // war: the nearest enemy somebody sees; a badly hurt ant runs home instead
        if ((na as NestAnt).fighter?.fleeing) return storeStand(tw, ants()) ?? entranceOf(tw)
        const p = na.surf.at(na.ant.x), bl = ANTNEST.antSize * u
        let at: [number, number] | null = null, bd = Infinity
        for (const e of tw.spotted) {
          if (e.dead) continue
          const q = e.surf.at(e.ant.x), d = Math.hypot(q.x - p.x, q.y - p.y)
          if (d < bd) { bd = d; at = d < 0.6 * bl ? [p.x, p.y] : [q.x + ((p.x - q.x) / d) * 0.45 * bl, q.y + ((p.y - q.y) / d) * 0.45 * bl] }
        }
        return at
      }
      const live = tw.bugs.filter((b) => b.fighter?.alive)
      if (!live.length) return null
      const me = na.surf.at(na.ant.x)
      let best = live[0], bd = Infinity
      for (const b of live) { const p = b.surf.at(b.ant.x); const d = Math.hypot(p.x - me.x, p.y - me.y); if (d < bd) { bd = d; best = b } }
      const bp = best.surf.at(best.ant.x), f = best.fighter!
      const bl = ANTNEST.antSize * u
      const dx = me.x - bp.x, dy = me.y - bp.y, d = Math.hypot(dx, dy) || 1
      const R = f.r + 0.45 * bl
      return [bp.x + (dx / d) * R, bp.y + (dy / d) * R]
    },
  }
}
/** roles: ONE per ant, from its own random number: digger (first part), forager (next), nurse (next), the rest only idle */
function roleFlags(na: NestAnt, digMode: boolean) {
  const S = ANTNEST, h = na.rh ?? 1
  na.digger = h < S.diggers
  na.forager = digMode && !na.digger && h < S.diggers + S.foragers
  na.nurse = digMode && !na.digger && !na.forager && h < S.diggers + S.foragers + S.nurses
}
/** a baby became an adult: count it once and give it a role */
function grownUp(tw: TW, na: NestAnt) {
  if (!na.wasBaby) return
  na.wasBaby = false
  na.baby = false
  tw.cnt.born++
  roleFlags(na, tw.digging)
}
const LATENT: [number, number, number] = [9, 9, 9] // near black: only shows where a light falls

/** moving parts of one panel (drawn every frame over the still picture) */
type Anim = {
  x0: number; w: number
  water: { x: number; y: number; k: number; c: number; d: number; b: number }[] // k = rows under the water line, d = pool depth (rows), b = inner slope light
  lights: { x: number; y: number; ph: number }[] // crystal clusters (light on the walls)
  lamps: { x: number; y: number; r: number; ph: number; cells: [number, number][]; img?: HTMLCanvasElement; imgFor?: [number, number][]; imgRgb?: string; imgX?: number; imgY?: number }[] // crystal lamps on room floors (+ the cells their light reaches + the cached picture of that light)
  cols: number; rows: number; cw: number; lh: number
  kind: Uint8Array // 0 = soil, 1 = open (room / corridor), 2 = wall letter
  cellCh: string[] // the still letter of each cell ('' = none)
  z: number; vx: number; vy: number // camera: screen = (world - v) * z
  u: number // 1 % of the nest (world px)
  ants: NestAnt[]
  world: NestWorld | null // the nest as the ants' brain sees it
  world2?: NestWorld // ... as the red colony sees it
  hold: WallHold | null
  tw: TW | null // the tile world (ants walk on it; in dig mode it is dug live)
  bevel: ((x: number, y: number) => number) | null // inner slope light of a letter cell (water letters use it)
  crys: { x: number; y: number; ch: string; ph: number; tip: boolean; cph: number }[] // cph = phase of its cluster (v2: picks the red clusters)
  repaint: ((cells: number[]) => void) | null // dig mode: repaint the still letters around these changed tiles
}

/** cells a room light reaches from (sx, sy): spreads only through open cells (path length
 *  <= r), lights the wall letters it meets, never goes into the soil. [cell, 1 .. 0] */
function glowCells(a: Anim, sx: number, sy: number, r: number): [number, number][] {
  const { cols, rows, cw, lh, kind } = a
  let c0 = Math.floor(sx / cw), r0 = Math.floor(sy / lh)
  if (c0 < 0 || r0 < 0 || c0 >= cols || r0 >= rows || r < 1) return []
  if (kind[r0 * cols + c0] !== 1) {
    // start just off the open space (e.g. on a floor letter): use an open neighbour
    let found = false
    for (let dy = -1; dy <= 1 && !found; dy++) for (let dx = -1; dx <= 1 && !found; dx++) {
      const xx = c0 + dx, yy = r0 + dy
      if (xx >= 0 && yy >= 0 && xx < cols && yy < rows && kind[yy * cols + xx] === 1) { c0 = xx; r0 = yy; found = true }
    }
    if (!found) return []
  }
  const dg = Math.hypot(cw, lh)
  const dist = new Map<number, number>()
  const start = r0 * cols + c0
  dist.set(start, 0)
  const q = [start]
  for (let h = 0; h < q.length; h++) {
    const i = q[h]
    if (kind[i] !== 1) continue // walls catch the light, they don't pass it on
    const d = dist.get(i)!
    const x = i % cols, y = (i / cols) | 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue
      const xx = x + dx, yy = y + dy
      if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue
      const j = yy * cols + xx
      if (!kind[j]) continue
      const nd = d + (dx && dy ? dg : dx ? cw : lh)
      if (nd > r) continue
      const old = dist.get(j)
      if (old !== undefined && old <= nd) continue
      dist.set(j, nd)
      q.push(j)
    }
  }
  const out: [number, number][] = []
  for (const [i, d] of dist) out.push([i, 1 - d / r])
  return out
}

/** Runs the nest study on a canvas (sized by CSS). */
/** `reel` = only the marketing reel: its own pixel density, the growth the dig world starts at, and a picture every frame */
/** the parts of the dig world that are plain data and can be kept as they are (see NestSave) */
const SAVED_KEYS = ['clock', 'goal', 'goalsDone', 'nextId', 'planAt', 'delivered', 'dugCells', 'antSeq', 'spawnAt', 'food', 'foodSeq', 'stack', 'stored', 'queen', 'nursery', 'cnt', 'qGoal', 'qCheckAt', 'queenMoves'] as const

/** `farm` = the app's ant farm: go on with a saved nest, and how much the canvas is stretched on the screen */
export function startAntNest(canvas: HTMLCanvasElement, reel?: { dpr: number; digStart?: number; oneRoom?: boolean }, farm?: { save?: NestSave | null; stretch?: () => number; mirror?: boolean }) {
  reelDigStart = reel?.digStart ?? null
  const ctx = canvas.getContext('2d')!
  const S = ANTNEST
  const font = getComputedStyle(canvas).fontFamily || 'monospace'
  const mcv = document.createElement('canvas')
  const mctx = mcv.getContext('2d', { willReadFrequently: true })!
  const stat = document.createElement('canvas') // still picture (rebuilt only when something changes)
  const sctx = stat.getContext('2d')!
  let W = 0, H = 0, dpr = 1, lastKey = '', raf = 0, playing = false, lastT = 0, lastDraw = 0
  let nest: Nest | null = null, nestKey = ''
  let anims: Anim[] = []
  const antCache = new Map<string, { ants: NestAnt[]; hold: WallHold }>()
  let cw = 3, lh = 5
  /** a saved nest that waits: first the tiles are put back (ensureDig), then the ants (syncAnts) */
  let savedTiles: NestSave | null = farm?.save ?? null, savedAnts: NestSave['ants'] | null = farm?.save?.ants ?? null
  const dprNow = () => reel?.dpr ?? (window.devicePixelRatio || 1) * (farm?.stretch?.() ?? 1)

  const resize = () => {
    W = canvas.clientWidth
    H = canvas.clientHeight
    dpr = dprNow()
    canvas.width = stat.width = Math.round(W * dpr)
    canvas.height = stat.height = Math.round(H * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    lastKey = ''
  }

  /** draw shapes into a cell-sized mask and read it back (1 = inside) */
  const maskOf = (cols: number, rows: number, pw: number, ph: number, draw: (m: CanvasRenderingContext2D) => void) => {
    mcv.width = cols
    mcv.height = rows
    mctx.setTransform(1 / cw, 0, 0, 1 / lh, 0, 0)
    mctx.clearRect(0, 0, pw, ph)
    mctx.fillStyle = mctx.strokeStyle = '#fff'
    mctx.lineCap = mctx.lineJoin = 'round'
    draw(mctx)
    const img = mctx.getImageData(0, 0, cols, rows).data
    const out = new Uint8Array(cols * rows)
    for (let i = 0; i < cols * rows; i++) out[i] = img[i * 4 + 3] > 110 ? 1 : 0
    return out
  }
  const fillPoly = (m: CanvasRenderingContext2D, poly: [number, number][]) => {
    m.beginPath()
    poly.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)))
    m.closePath()
    m.fill()
  }

  /** draw what is dug at growth g (tunnels, rooms, water caves) into a mask; returns the "amount dug" (sets the mound size) */
  const drawDug = (m: CanvasRenderingContext2D, nn: Nest, g: number, done?: { r: Room; p: number }[]) => {
    let amount = 0
    for (const t of nn.tunnels) {
      const p = prog(g, t.t0, t.t1)
      if (p <= 0) continue
      const k = p * (t.pts.length - 1)
      for (let i = 0; i < Math.ceil(k); i++) {
        const a = t.pts[i], b = t.pts[i + 1]
        const f = Math.min(1, k - i)
        m.lineWidth = a.r + b.r
        m.beginPath()
        m.moveTo(a.x, a.y)
        m.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)
        m.stroke()
        amount += a.r * 1.6
      }
    }
    for (const r of nn.rooms) {
      const p = prog(g, r.t0, r.t1)
      if (p <= 0) continue
      fillPoly(m, roomPoly(r, p, S.lumpy))
      amount += r.a * r.b * p * 0.5
      done?.push({ r, p })
    }
    for (const pl of nn.pools) fillPoly(m, blobPoly(pl, 0.4))
    return amount
  }

  /** the tile world of the nest (nest coordinates, one tile = one letter cell) at growth g: open = what is dug + the pool
   *  caves, water = the pool cells under the water line, stone = the stone blobs + the crystal cells (undiggable) */
  const tilesOf = (base: Nest, g: number, gw: number, ph: number) => {
    const cols = Math.floor(gw / cw), rows = Math.floor(ph / lh)
    let amount = 0
    const open = maskOf(cols, rows, gw, ph, (m) => { amount = drawDug(m, base, g) })
    const stone = maskOf(cols, rows, gw, ph, (m) => { for (const st of base.stones) fillPoly(m, blobPoly(st, 0.9)) })
    const crys = new Uint8Array(cols * rows)
    for (const cl of base.crystals) for (const sh of cl.shards) {
      const dx = sh.x1 - sh.x0, dy = sh.y1 - sh.y0
      const steps = Math.max(1, Math.ceil(Math.hypot(dx / cw, dy / lh)))
      for (let s = 0; s <= steps; s++) {
        const col = Math.floor((sh.x0 + (dx * s) / steps) / cw), row = Math.floor((sh.y0 + (dy * s) / steps) / lh)
        if (col >= 0 && row >= 0 && col < cols && row < rows) crys[row * cols + col] = 1
      }
    }
    for (let i = 0; i < stone.length; i++) {
      if (open[i]) { stone[i] = 0; crys[i] = 0 } else if (crys[i]) stone[i] = 1
    }
    // water: pool cells under each pool's water line (same maths as the old pool drawing)
    const water = new Uint8Array(cols * rows)
    const poolOf = (px: number, py: number) => base.pools.find((pl) => Math.abs(px - pl.cx) < pl.a * 1.3 && Math.abs(py - pl.cy) < pl.b * 1.3)
    for (const pl of base.pools) {
      const lineY = pl.cy + pl.b - 2 * pl.b * pl.fill
      const r0 = Math.ceil(lineY / lh), r1 = Math.ceil((pl.cy + pl.b * 1.3) / lh)
      const c0 = Math.max(0, Math.floor((pl.cx - pl.a * 1.3) / cw)), c1 = Math.min(cols - 1, Math.ceil((pl.cx + pl.a * 1.3) / cw))
      for (let y = Math.max(0, r0); y < Math.min(rows, r1); y++) for (let x = c0; x <= c1; x++) {
        const i = y * cols + x
        if (open[i] && poolOf(x * cw, y * lh) === pl) water[i] = 1
      }
    }
    const tiles = new NestTiles(cols, rows, cw, lh, { open, stone, water, skyRows: Math.floor(base.top / lh) })
    return { tiles, crys, amount }
  }
  /** a fixed (not dug) tile world for a normal panel: the ants walk on it */
  const twCache = new Map<string, TW>()
  const staticTW = (base: Nest, g: number, gw: number, ph: number) => {
    const key = `${nestKey}|${g.toFixed(4)}|${S.fontSize}|${S.lumpy}`
    let tw = twCache.get(key)
    if (!tw) {
      const r = tilesOf(base, g, gw, ph)
      tw = newTW(r.tiles, r.crys, base.entX, base.top, false, key, r.amount)
      if (twCache.size > 8) twCache.clear()
      twCache.set(key, tw)
    }
    return tw
  }
  /** marketing reel: only a short shaft and one small room right under the ground (u = 1 % of the nest) */
  const shallowStart = (base: Nest, u: number): Nest => {
    const shaft = base.tunnels[0], cy = base.top + 5.5 * u
    const pts = shaft.pts.filter((p) => p.y <= cy)
    const end = pts[pts.length - 1] ?? shaft.pts[0]
    const room: Room = { ...base.rooms[0], cx: end.x, cy, a: 4.6 * u, b: 2.6 * u, tilt: 0, ex: end.x, ey: end.y, t0: 0, t1: 0.001 }
    return { ...base, tunnels: [{ ...shaft, pts, t0: 0, t1: 0.001 }], rooms: [room] }
  }
  /** the dig world: starts as the founding tunnel + room (growth digStartOf), then only the ants' work changes it */
  let digTW: TW | null = null
  const ensureDig = (base: Nest, gw: number, ph: number) => {
    const key = `${nestKey}|${S.fontSize}`
    if (digTW && digTW.key === key) return digTW
    const first = reel?.oneRoom ? shallowStart(base, Math.min(gw, ph) / 100) : base // reel: one small room just under the ground
    const r = tilesOf(first, digStartOf(base), gw, ph)
    const tw = newTW(r.tiles, r.crys, base.entX, base.top, true, key, r.amount)
    if (savedTiles) restoreTiles(tw, savedTiles)
    savedTiles = null
    tw.sim = new WaterSim(r.tiles.cols, r.tiles.rows, r.tiles.open, r.tiles.water, S.seed * 17 + 3)
    return (digTW = tw)
  }

  const colonies = (tw: TW): TW[] => (tw.rival ? [tw, tw.rival] : [tw])
  /** the red colony as plain data / taken over from it */
  const giveRival = (tw: TW, keys: readonly (typeof SAVED_RIVAL)[number][]) => (tw.rival ? { entX: tw.rival.entX, ...Object.fromEntries(keys.map((k) => [k, tw.rival![k]])) } : undefined)
  const takeRival = (tw: TW, d: Record<string, unknown>) => {
    if (typeof d.entX !== 'number' || !Number.isFinite(d.entX)) return
    tw.rival ??= makeRival(tw, d.entX)
    rivalWanted = true
    for (const k of SAVED_RIVAL) if (d[k] !== undefined) (tw.rival as unknown as Record<string, unknown>)[k] = structuredClone(d[k])
  }
  /** put a saved nest back into a fresh dig world (before the water and the ants start) */
  const restoreTiles = (tw: TW, s: NestSave) => {
    const T = tw.tiles, n = T.cols * T.rows
    const open = s.cols === T.cols && s.rows === T.rows ? unpackBits(s.open, n) : null
    const water = open && unpackBits(s.water, n)
    if (!open || !water) { savedAnts = null; return } // another grid (letter size changed): a new nest
    for (let i = 0; i < n; i++) {
      T.open[i] = open[i]
      T.water[i] = open[i] ? water[i] : 0
      if (open[i]) { T.stone[i] = 0; tw.crys[i] = 0; tw.walk[i] = 1 } else if (i >= T.skyRows * T.cols) tw.walk[i] = 0
    }
    for (const k of SAVED_KEYS) if (s.tw[k] !== undefined) (tw as unknown as Record<string, unknown>)[k] = structuredClone(s.tw[k])
    const owner = typeof s.tw.owner === 'string' ? unpackBits(s.tw.owner, n) : null
    if (owner) tw.owner.set(owner)
    if (s.tw.rival) takeRival(tw, s.tw.rival as Record<string, unknown>)
    // the places are looked at again, the jobs that were on their way are given out again
    for (const c of colonies(tw)) {
      const list = s.ants.filter((a) => a.is.includes('r') === (c.side === 1))
      for (const p of [c.stack, c.nursery]) if (p) { p.rev = -1; p.wrev = -1 }
      c.queen.feedReserved = list.some((a) => a.is.includes('n') && a.is.includes('o')) // (food on its way to the queen)
      c.queen.eggReserved = false
      c.carriedEggs = list.filter((a) => a.is.includes('g')).length
    }
    tw.rand = rng(S.seed * 131 + 7 + Math.floor(tw.clock * 10)) // (not the same plans as at the very start again)
    tw.rand2 = rng(S.seed * 7 + 1 + Math.floor(tw.clock * 10))
  }
  let antIds = 1
  let firstWanted = false // surfaceStart: the farm has a queen
  let rivalWanted = false // ... and a second one: the red colony
  /** the saved ants stand on the wall again, where they were */
  const restoreAnts = (a: Anim, tw: TW, list: NestSave['ants']) => {
    const Heff = (S.antSize * a.u) / antV2Length()
    for (const s of list) {
      if (s.id !== undefined) antIds = Math.max(antIds, s.id + 1)
      const spot = a.hold!.wall.near(s.x, s.y, s.up) ?? a.hold!.wall.near(tw.entX, (tw.tiles.skyRows - 0.5) * tw.tiles.lh, [0, -1])
      if (!spot) continue
      const queen = s.is.includes('q')
      const ant = new AntV2()
      ant.queen = queen
      ant.grow = s.grow
      ant.place(0, 0, s.dir > 0 ? 0 : Math.PI, Heff)
      const na: NestAnt = { ant, surf: new WallLine(spot, 0), target: 0, dir: s.dir, wait: Math.random(), home: queen ? [-a.u * 4, a.u * 4] : null, route: null, trip: queen || s.is.includes('b') ? 1e9 : Math.random() * 2, anchor: 0, px: 0, py: 0, rh: s.rh, growT: s.growT, id: s.id }
      for (const [k, name] of Object.entries(ANT_FLAGS)) na[name] = s.is.includes(k)
      if (na.baby) na.grow = s.grow
      a.ants.push(na)
    }
  }
  /** everything that is needed to go on later; null = there is no dig world yet */
  const save = (): NestSave | null => {
    const a = anims[0], tw = digTW
    if (!farm || !a || !tw || a.tw !== tw || !W || !H || savedAnts) return null
    const T = tw.tiles
    return { v: 1, w: W, h: H, cw: T.cw, cols: T.cols, rows: T.rows, open: packBits(T.open), water: packBits(T.water), ants: antsNow(a), tw: { ...Object.fromEntries(SAVED_KEYS.map((k) => [k, tw[k]])), ...(tw.rival ? { owner: packBits(tw.owner), rival: giveRival(tw, SAVED_RIVAL) } : {}) } }
  }
  const r2 = (v: number) => Math.round(v * 100) / 100
  const antsNow = (a: Anim): SavedAnt[] => (a.ants as NestAnt[]).filter((n) => !n.dead).map((n) => {
    const p = n.surf.at(n.ant.x)
    let is = n.ant.queen ? 'q' : ''
    for (const [k, name] of Object.entries(ANT_FLAGS)) if (n[name]) is += k
    const act = n.act === 'groom' || n.act === 'feed' || n.act === 'eat' ? 'g' : n.act === 'dig' || n.act === 'pick' || n.act === 'pickEgg' ? 'd' : n.act === 'greet' || (n.act === 'meet' && n.touch) ? 't' : n.act === 'fight' ? 'f' : ''
    return { id: (n.id ??= antIds++), x: r2(p.x), y: r2(p.y), up: [r2(p.ux), r2(p.uy)], dir: Math.cos(n.ant.heading) >= 0 ? 1 : -1, rh: n.rh, is, grow: r2(n.ant.grow), growT: n.growT === undefined ? undefined : r2(n.growT), act: act || undefined }
  })

  // ---- the others watch (the nest runs in ONE browser, src/antfarm/nestEngine.ts)
  let sent: { open: Uint8Array; water: Uint8Array; tw: string } | null = null
  const WATCHED = ['delivered', 'food', 'stack', 'queen', 'nursery', 'dugCells', 'goalsDone', 'cnt'] as const
  /** what changed since the last call (the first call only remembers the state) */
  const takeDelta = (): NestDelta | null => {
    const a = anims[0], tw = digTW
    if (!a || !tw || a.tw !== tw || savedAnts) return null
    const T = tw.tiles, d: NestDelta = { o: [], w: [], a: antsNow(a) }
    if (!sent) sent = { open: T.open.slice(), water: T.water.slice(), tw: '' }
    for (let i = 0; i < T.open.length; i++) {
      if (T.open[i] !== sent.open[i]) { d.o.push(i); sent.open[i] = T.open[i] }
      if (T.water[i] !== sent.water[i]) { d.w.push(i); sent.water[i] = T.water[i] }
    }
    const data = JSON.stringify({ ...Object.fromEntries(WATCHED.map((k) => [k, tw[k]])), rival: giveRival(tw, ['delivered', 'stack', 'queen', 'nursery', 'cnt']) })
    if (data !== sent.tw) { sent.tw = data; d.tw = JSON.parse(data) }
    return d
  }
  /** mirror: take over what changed in the nest that runs somewhere else */
  const applyDelta = (d: NestDelta) => {
    const a = anims[0], tw = digTW
    if (!a || !tw || !a.hold || savedAnts) return false
    const T = tw.tiles
    for (const i of d.o) if (T.dig(i)) { tw.walk[i] = 1; tw.rev++ }
    for (const i of d.w) if (T.open[i]) { T.setWater(i, !T.water[i]); tw.wrev++ }
    if (d.tw) for (const k of WATCHED) if (d.tw[k] !== undefined) (tw as unknown as Record<string, unknown>)[k] = d.tw[k]
    if (d.tw?.rival) takeRival(tw, d.tw.rival as Record<string, unknown>)
    const byId = new Map((a.ants as NestAnt[]).map((n) => [n.id, n]))
    for (const s of d.a) {
      let n = byId.get(s.id)
      if (!n) {
        restoreAnts(a, tw, [s])
        n = a.ants[a.ants.length - 1] as NestAnt | undefined
        if (!n || n.id !== s.id) continue
      }
      byId.delete(s.id)
      const spot = a.hold.wall.near(s.x, s.y, s.up)
      if (spot) n.seen = { spot, act: s.act ?? '', t: 0 }
      n.dir = s.dir
      n.ant.grow = s.grow
      for (const [k, name] of Object.entries(ANT_FLAGS)) n[name] = s.is.includes(k)
    }
    for (const n of byId.values()) {
      a.ants.splice(a.ants.indexOf(n), 1)
      // two colonies: who is gone has been killed
      if (tw.rival && !n.baby) { n.dead = true; tw.corpses.push({ na: n, t: 0, pile: null, gone: false }) }
    }
    return true
  }
  /** mirror: an ant walks along the wall to where it was last seen; without news it rests and cleans itself now and then */
  const stepMirror = (a: Anim, na: NestAnt, dt: number) => {
    const ant = na.ant, bodyL = S.antSize * a.u, Heff = bodyL / antV2Length()
    if (na.slip) { const k = Math.exp(-dt * 7); na.slip = Math.hypot(...na.slip) < 0.05 ? undefined : [na.slip[0] * k, na.slip[1] * k] }
    const seen = na.seen
    if (seen) seen.t += dt
    let act = seen?.act ?? ''
    if (!seen || seen.t > 4) {
      na.wait -= dt
      if (na.wait < 0) na.wait = 6 + Math.random() * 14
      act = na.wait < 3 && !na.food && !na.egg && !na.carry ? 'g' : ''
    }
    ant.groom += ((act === 'g' ? 1 : 0) - ant.groom) * Math.min(1, dt * 5)
    ant.dig += ((act === 'd' || act === 'f' ? 1 : 0) - ant.dig) * Math.min(1, dt * 6)
    ant.chat += ((act === 't' ? 1 : 0) - ant.chat) * Math.min(1, dt * 4)
    if (!seen || !(na.surf instanceof WallLine)) { ant.rest(dt, Heff); return }
    const L = seen.spot.loop
    let by = Infinity
    if (na.surf.loop === L) {
      by = (((seen.spot.s - na.surf.spot(ant.x).s) % L.len) + L.len) % L.len
      if (by > L.len / 2) by -= L.len
    }
    if (Math.abs(by) > bodyL * 14) {
      // it dropped from a ceiling, or it is far away: over there at once, the picture glides after it
      const p = na.surf.at(ant.x), o = na.slip ?? [0, 0]
      na.surf = new WallLine(seen.spot, ant.x)
      const q = na.surf.at(ant.x)
      na.slip = [o[0] + p.x - q.x, o[1] + p.y - q.y]
      ant.rest(dt, Heff)
      return
    }
    if (Math.abs(by) < bodyL * 0.12) { ant.rest(dt, Heff); return }
    const full = S.antSpeed * S.routeSpeed * ant.m.speed
    ant.walkTo(dt, Heff, ant.x + by, 0, Math.min(full * 2.5, Math.max(full * 0.35, Math.abs(by) / 0.45)), bodyL * 0.1)
  }
  /** mirror: nothing happens by itself here, only the picture follows */
  const tickMirror = (a: Anim, dt: number) => {
    const tw = a.tw
    if (!tw || !tw.digging) return
    tw.clock += dt
    ageFights(tw, dt)
    for (const n of a.ants as NestAnt[]) if (n.seen?.act === 'f' && n.seen.t < 1 && Math.random() < dt * 1.5) { const p = n.surf.at(n.ant.x); sparksAt(tw, p.x + p.ux * 2, p.y + p.uy * 2, S.antSize * a.u) }
    a.repaint?.(tw.tiles.takeDirty())
    if (savedAnts && a.hold) { const list = savedAnts; savedAnts = null; restoreAnts(a, tw, list) }
    newWallIfDug(a, tw)
  }

  /** a new worker: it stands on the ground near the entrance and walks in (the brain plans its first trip at once) */
  const spawnWorker = (a: Anim, tw: TW) => {
    const wall = a.hold!.wall
    const k = tw.antSeq++
    const uW = a.u, Heff = (S.antSize * uW) / antV2Length()
    const side = tw.rand2() < 0.5 ? -1 : 1
    const x = Math.min(tw.tiles.cols * tw.tiles.cw - 4 * tw.tiles.cw, Math.max(4 * tw.tiles.cw, tw.entX + side * uW * (5 + tw.rand2() * 9)))
    const y = (tw.tiles.skyRows - 0.5) * tw.tiles.lh
    const spot = wall.near(x, y, [0, -1])
    if (!spot) return
    const surf = new WallLine(spot, 0)
    const ant = new AntV2()
    const dir: 1 | -1 = side > 0 ? -1 : 1 // facing the entrance
    ant.place(0, 0, dir > 0 ? 0 : Math.PI, Heff)
    a.ants.push({ ant, surf, target: 0, dir, wait: 0, home: null, route: null, trip: 0.2, anchor: 0, px: 0, py: 0, rh: hash(k, 11), red: tw.side === 1 })
  }
  /** roles: ONE per ant, from its own random number: digger (first part), forager (next part), the rest only idle */
  const applyRole = (na: NestAnt) => {
    if (na.ant.queen || na.flex || na.rh === undefined || na.baby || na.route || na.act || na.carry || na.food || na.egg) return
    roleFlags(na, true)
  }
  /** an egg hatched: a small pale baby stands at the nursery (it eats, grows, then gets a role: the brain does that) */
  const spawnBaby = (a: Anim, tw: TW) => {
    const wall = a.hold!.wall
    const k = tw.antSeq++
    const uW = a.u, Heff = (S.antSize * uW) / antV2Length()
    const sp = nurseryStand(tw, antsOf(tw, a.ants))
    const nu = tw.nursery
    if (!sp || !nu) return false
    const spot = wall.near(sp[0], sp[1], [0, -1])
    if (!spot) return false
    const surf = new WallLine(spot, 0)
    const ant = new AntV2()
    ant.grow = 0.45
    const dir: 1 | -1 = tw.rand2() < 0.5 ? 1 : -1
    ant.place(0, 0, dir > 0 ? 0 : Math.PI, Heff)
    a.ants.push({ ant, surf, target: 0, dir, wait: 0, home: null, route: null, trip: 1 + tw.rand2() * 3, anchor: 0, px: 0, py: 0, rh: hash(k, 11), baby: true, fed: false, wasBaby: true, digger: false, forager: false, nurse: false, red: tw.side === 1 })
    return true
  }
  /** keep the number of workers at the `ants` knob while digging: new ones come in from the ground one by one,
   *  extra ones (idle only: not carrying, not working) leave. The tile world and the other ants stay as they are. */
  const syncAnts = (a: Anim) => {
    const tw = a.tw
    if (!tw || !tw.digging || !a.hold) return
    if (savedAnts) {
      const list = savedAnts
      savedAnts = null
      restoreAnts(a, tw, list)
    }
    if (rivalWanted && !tw.rival && S.look === 'lines') tw.rival = makeRival(tw, rivalEntrance(tw))
    for (const c of colonies(tw)) syncColony(a, c)
    for (const n of a.ants) applyRole(n)
  }
  /** ... of one colony */
  const syncColony = (a: Anim, tw: TW) => {
    const own = antsOf(tw, a.ants)
    const queenWanted = tw.side ? rivalWanted : firstWanted
    // (two colonies: at least `warWorkers` each, so a new or beaten colony gets on its feet)
    const want = Math.max(tw.rival ? S.warWorkers : 0, tw.side && !S.surfaceStart ? 0 : Math.round(S.ants))
    const workers = own.filter((n) => !n.ant.queen)
    // a war left only a few: they do every job in turn again, or a colony of three diggers would never feed its queen
    if (tw.rival) {
      const left = workers.filter((n) => !n.baby)
      if (left.length <= 4) for (const n of left) if (!n.flex) { n.flex = true; if (!n.digger && !n.forager && !n.nurse) n.digger = true }
    }
    if (S.surfaceStart || tw.side) {
      // the colony starts on the ground: the queen (when called) stands at the entrance, then workers come out one by one
      if (queenWanted && !own.some((n) => n.ant.queen)) {
        spawnWorker(a, tw)
        const q = a.ants[a.ants.length - 1]
        q.ant.queen = true
        q.trip = 1e9
        q.home = [-a.u * 4, a.u * 4] // (a queen: she wanders only along this stretch of floor, and walks to a deeper room when one is ready)
        q.wait = 1
        tw.spawnAt = tw.clock + 4
      } else if (queenWanted && workers.length < want && tw.clock >= tw.spawnAt) {
        spawnWorker(a, tw)
        // the first workers get fixed roles (digger, forager, nurse, digger, forager, digger): by chance there could be no nurse, and then nobody feeds the queen
        const nw = a.ants[a.ants.length - 1]
        nw.rh = [0.1, 0.5, 0.8, 0.2, 0.6, 0.3][workers.length % 6]
        if (S.flexWorkers || tw.side) {
          // the first workers do every job in turn (digger -> forager -> nurse), so 2 ants are enough to start a colony
          nw.flex = true
          nw.digger = workers.length % 3 === 0
          nw.forager = workers.length % 3 === 1
          nw.nurse = workers.length % 3 === 2
        }
        tw.spawnAt = tw.clock + Math.max(1, S.workerEvery)
      }
    } else if (S.breed) {
      // breeding: `ants` is only the starting number. New ants come from eggs; nothing is added or removed here.
    } else if (workers.length < want) {
      if (tw.clock >= tw.spawnAt) { spawnWorker(a, tw); tw.spawnAt = tw.clock + 0.6 }
    } else if (workers.length > want) {
      for (let k = workers.length - 1; k >= 0; k--) {
        const n = workers[k]
        if (n.route || n.act || n.carry || n.food) continue
        a.ants.splice(a.ants.indexOf(n), 1)
        for (const o of a.ants) if (o.partner === n) { o.partner = null; o.act = ''; o.touch = false }
        break
      }
    }
  }

  // ---------------------------------------------------------------- hostile visitor (a beetle) + the fight
  /** a beetle comes in: it stands on the ground a good way from the entrance and walks in (the brain gives it its goals) */
  const spawnBug = (a: Anim, tw: TW): boolean => {
    const wall = a.hold!.wall
    const uW = a.u, Heff = (S.antSize * uW) / antV2Length()
    const side = tw.rand2() < 0.5 ? -1 : 1
    const x = Math.min(tw.tiles.cols * tw.tiles.cw - 4 * tw.tiles.cw, Math.max(4 * tw.tiles.cw, tw.entX + side * uW * 30))
    const y = (tw.tiles.skyRows - 0.5) * tw.tiles.lh
    const spot = wall.near(x, y, [0, -1])
    if (!spot) return false
    const bug = new BugV2()
    bug.scale = S.bugScale
    bug.speedMul = S.bugSpeed
    bug.legMul = S.bugLegs
    const dir: 1 | -1 = side > 0 ? -1 : 1 // facing the entrance
    bug.place(0, 0, dir > 0 ? 0 : Math.PI, Heff)
    const p = NestWall.at(spot.loop, spot.s)
    const na: NestAnt = { ant: bug, surf: new WallLine(spot, 0), target: 0, dir, wait: 0, home: null, route: null, trip: 0, anchor: 0, px: 0, py: 0, bug: true, poll: 0, leaveX: p.x }
    na.fighter = makeFighter(tw.fightSeq++, 'bug', p.x, p.y, S.antSize * uW * S.bugScale * 0.36, S.combat.bugHp)
    tw.bugs.push(na)
    return true
  }
  /** an ant died: it leaves the colony and lies there as a body (nobody carries it out yet) */
  const killAnt = (a: Anim, tw: TW, na: NestAnt) => {
    const i = a.ants.indexOf(na)
    if (i >= 0) a.ants.splice(i, 1)
    for (const o of a.ants) if (o.partner === na) { o.partner = null; o.act = ''; o.touch = false }
    // what it was doing for the colony is given back (an egg it carried is lost, a reserved job is free again)
    if (na.egg) tw.carriedEggs = Math.max(0, tw.carriedEggs - 1)
    if (na.nurse && (na.food || na.job === 'toStoreTake' || na.job === 'toQueen')) tw.queen.feedReserved = false
    if (na.nurse && (na.job === 'toEgg' || na.act === 'pickEgg')) tw.queen.eggReserved = false
    na.route = null
    na.act = ''
    na.alert = 0
    na.dead = true
    tw.corpses.push({ na, t: 0, pile: null, gone: false })
    tw.cnt.antDeaths++
    if (tw.rival) tw.spawnAt = Math.max(tw.spawnAt, tw.clock + S.warPause) // (nobody walks out of the ground into a lost fight)
  }
  /** the visitor died: its body lies there and is FOOD (`carcassFood` units the foragers carry to the stack) */
  const killBug = (tw: TW, na: NestAnt) => {
    const i = tw.bugs.indexOf(na)
    if (i >= 0) tw.bugs.splice(i, 1)
    na.route = null
    na.act = ''
    na.dead = true
    let pile: FoodPile | null = null
    const n = Math.max(0, Math.round(S.carcassFood))
    if (n > 0) {
      const p = na.surf.at(na.ant.x)
      pile = { id: tw.foodSeq++, x: p.x, n, at: [p.x, p.y], total: n }
      tw.food.push(pile)
    }
    tw.corpses.push({ na, t: 0, pile, gone: !pile })
    tw.cnt.bugKills++
  }
  /** bodies fade, sparks and rings age */
  const ageFights = (tw: TW, dt: number) => {
    for (const p of tw.fx) p.t += dt
    tw.fx = tw.fx.filter((p) => p.t < p.life)
    for (const c of tw.corpses) {
      c.t += dt
      if (c.pile && !tw.food.includes(c.pile)) { c.pile = null; c.gone = true; c.t = Math.max(c.t, S.corpseTime - 4) } // eaten up: the body fades
      c.na.alpha = c.pile ? 0.2 + 0.5 * (c.pile.n / Math.max(1, c.pile.total ?? 1)) : S.corpseTime > 0 ? Math.max(0, Math.min(0.5, (S.corpseTime - c.t) / 4)) : 0.5
    }
    tw.corpses = tw.corpses.filter((c) => c.pile || S.corpseTime <= 0 || c.t < S.corpseTime)
  }
  /** the letters that fly off a bite (u = one ant body length) */
  const sparksAt = (tw: TW, x: number, y: number, u: number) => {
    for (let i = 0; i < Math.round(S.fightSparks); i++) {
      const ang = Math.random() * Math.PI * 2
      tw.fx.push({ x, y, t: 0, life: 0.35 + Math.random() * 0.3, kind: 'spark', ch: "*+'`.x"[Math.floor(Math.random() * 6)], vx: Math.cos(ang) * u * 1.2, vy: Math.sin(ang) * u * 1.2, r: 0 })
    }
  }
  /** the two colonies are enemies: who sees an enemy raises the alarm in its own colony, they bite, they die (stepWar in
   *  antcombat.ts). Queens and babies stay out of it, so a beaten colony can always start again. */
  const warTick = (a: Anim, tw: TW, dt: number) => {
    const C = S.combat, u = S.antSize * a.u, T = tw.tiles
    const fs: Fighter[] = [], byId = new Map<number, NestAnt>()
    for (const na of a.ants) {
      if (na.ant.queen || na.baby) { na.alert = 0; continue }
      const f = (na.fighter ??= makeFighter(tw.fightSeq++, 'ant', 0, 0, 0, C.antHp)), p = na.surf.at(na.ant.x)
      f.x = p.x + p.ux * u * 0.2 // (a little off the wall: it looks along the corridor, not along the floor)
      f.y = p.y + p.uy * u * 0.2
      f.colony = na.red ? 1 : 0
      if (f.alert <= 0 && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + S.heal * dt)
      fs.push(f)
      byId.set(f.id, na)
    }
    const seen: [Set<NestAnt>, Set<NestAnt>] = [new Set(), new Set()], far = C.sight * u, step = Math.min(T.cw, T.lh)
    const sees = (p: Fighter, q: Fighter) => {
      const d = Math.hypot(p.x - q.x, p.y - q.y)
      if (d > far) return false
      // not through the soil
      for (let k = step; k < d; k += step) { const i = T.cellAt(p.x + ((q.x - p.x) * k) / d, p.y + ((q.y - p.y) * k) / d); if (i < 0 || !tw.walk[i]) return false }
      seen[p.colony as 0 | 1].add(byId.get(q.id)!)
      return true
    }
    for (const e of stepWar(fs, dt, u, C, Math.random, sees)) {
      if (e.kind === 'bite') sparksAt(tw, e.x, e.y, u)
      else if (e.kind === 'alarm') tw.fx.push({ x: e.x, y: e.y, t: 0, life: 0.9, kind: 'ring', ch: '', vx: 0, vy: 0, r: u * 2.5 })
      else {
        tw.fx.push({ x: e.x, y: e.y, t: 0, life: 0.9, kind: 'x', ch: 'x', vx: 0, vy: -u * 0.3, r: 0 })
        const na = byId.get(e.id)
        if (na) killAnt(a, na.red ? tw.rival! : tw, na)
      }
    }
    tw.spotted = [...seen[0]]
    tw.rival!.spotted = [...seen[1]]
    for (const na of a.ants) if (na.fighter) na.alert = na.fighter.alert // (the brain sends alerted ants to the fight)
  }
  /** one tick of the fight world: visitors come in, alarm + bites + deaths (antcombat.ts), bodies fade, effects age */
  const fightTick = (a: Anim, dt: number) => {
    const tw = a.tw
    if (!tw || !tw.digging || !a.hold || !a.world) return
    const C = S.combat
    const u = S.antSize * a.u // one ant body length (px)
    ageFights(tw, dt)
    if (tw.rival) { tw.pendingBugs = 0; tw.bugs = []; warTick(a, tw, dt); return } // (the beetle only visits a nest with one colony)
    while (tw.pendingBugs > 0 && spawnBug(a, tw)) tw.pendingBugs--
    const live = tw.bugs.filter((b) => b.fighter?.alive)
    if (!live.length) { for (const na of a.ants) if (na.alert) na.alert = 0; return }
    const fs: Fighter[] = []
    const byId = new Map<number, NestAnt>()
    for (const na of a.ants) {
      if (na.ant.queen || na.baby) { na.alert = 0; continue } // (the queen and the babies do not fight)
      const f = (na.fighter ??= makeFighter(tw.fightSeq++, 'ant', 0, 0, 0, C.antHp))
      const p = na.surf.at(na.ant.x)
      f.x = p.x
      f.y = p.y
      fs.push(f)
      byId.set(f.id, na)
    }
    for (const b of live) {
      const f = b.fighter!
      const p = b.surf.at(b.ant.x)
      f.x = p.x
      f.y = p.y
      fs.push(f)
      byId.set(f.id, b)
    }
    for (const e of stepCombat(fs, dt, u, Math.random, C)) {
      if (e.kind === 'bite') {
        const biter = byId.get(e.from)
        if (biter?.bug) {
          (biter.ant as BugV2).lunge = 1 // the beetle leaps at what it bites
          // ... and the ant it hit is thrown back along its wall line, away from the beetle
          const hit = byId.get(e.to)
          if (hit && !hit.bug && S.knockback > 0) {
            const bf = biter.fighter!, af = hit.fighter!, q = hit.surf.at(hit.ant.x)
            hit.knockDir = (af.x - bf.x) * q.tx + (af.y - bf.y) * q.ty >= 0 ? 1 : -1
            hit.knock = (hit.knock ?? 0) + S.knockback * u
            hit.route = null // (thrown off its feet: it plans again in a moment)
            hit.act = ''
            hit.poll = 0.4
          }
        }
        sparksAt(tw, e.x, e.y, u)
      } else if (e.kind === 'alarm') {
        tw.fx.push({ x: e.x, y: e.y, t: 0, life: 0.9, kind: 'ring', ch: '', vx: 0, vy: 0, r: C.alarmRadius * u * 0.5 })
      } else {
        tw.fx.push({ x: e.x, y: e.y, t: 0, life: 0.9, kind: 'x', ch: 'x', vx: 0, vy: -u * 0.3, r: 0 })
        const na = byId.get(e.id)
        if (na) { if (na.bug) killBug(tw, na); else killAnt(a, tw, na) }
      }
    }
    for (const na of a.ants) if (na.fighter) na.alert = na.fighter.alert // (the brain sends alerted ants to the fight)
    // thrown-back ants slide along their wall line and slow down quickly (not into water / a wall: `free` stops them)
    for (const na of a.ants) {
      if (!na.knock) continue
      const d = (na.knockDir ?? 1) * na.knock * dt
      na.ant.x += na.surf.free(na.ant.x, d)
      na.knock *= Math.exp(-dt * 6)
      if (na.knock < 0.4 * u) na.knock = 0
    }
    for (const b of tw.bugs) {
      const f = b.fighter!
      const bug = b.ant as BugV2
      bug.chomp = f.chomp
      bug.lunge = Math.max(0, bug.lunge - dt * 5)
      if (!f.alive) continue
      const foe = bugBusy(f, fs, u, C)
      if (foe) {
        // an ant is in reach: it stops, turns to it, snaps its pincers and bites
        b.route = null
        b.act = 'fight'
        b.actT = 0.4
        b.wait = 0
        const q = b.surf.at(b.ant.x)
        const want = (foe.x - q.x) * q.tx + (foe.y - q.y) * q.ty >= 0 ? 0 : Math.PI
        const dh = Math.atan2(Math.sin(want - bug.heading), Math.cos(want - bug.heading))
        bug.heading += Math.max(-7 * dt, Math.min(7 * dt, dh))
        bug.chomp = Math.max(bug.chomp, 0.5 + 0.5 * Math.sin(tw.clock * 12))
      }
    }
    for (const b of tw.bugs.slice()) stepAnt(a, b, dt) // (the visitor's own walking: goals come from the brain)
  }

  /** every baby that has eaten (its `fed` flag is on) used one unit of the stack: count each baby once */
  const countEaten = (a: Anim, tw = a.tw) => {
    if (!tw) return
    for (const n of antsOf(tw, a.ants)) if (n.fed && !n.ate && (n.wasBaby || n.baby)) { n.ate = true; tw.cnt.eaten++ }
  }
  /** the life cycle timers: the queen eats then lays, grown babies get their role, eggs hatch into babies */
  const lifeTick = (a: Anim, tw: TW, ants: NestAnt[], dt: number) => {
    checkNursery(tw, ants)
    checkQueenMove(tw, ants)
    const Q = tw.queen
    // a nurse was called away by an alarm (or died): her job is free again, or the queen would never be fed
    if (Q.feedReserved && !ants.some((n) => n.nurse && (n.food || n.job === 'toStoreTake' || n.job === 'toQueen' || n.act === 'pick'))) Q.feedReserved = false
    if (Q.eggReserved && !ants.some((n) => n.nurse && (n.job === 'toEgg' || n.act === 'pickEgg'))) Q.eggReserved = false
    if (Q.mode) {
      Q.t -= dt
      if (Q.t <= 0) {
        if (Q.mode === 'eat') { Q.mode = 'lay'; Q.t = 0.8 } // she eats, then lays (short)
        else {
          // the egg lies on the floor just behind her
          const q = ants.find((n) => n.ant.queen)
          Q.mode = ''
          Q.eggs++
          tw.cnt.eggsLaid++
          if (q) {
            const bl = S.antSize * a.u * q.ant.m.size
            const p = q.surf.at(q.ant.x - q.dir * bl * 0.9)
            Q.egg = [p.x, p.y]
          }
        }
      }
    }
    // the queen grows with every meal: hardly at first, a lot towards the end (eases to the new size, no jumps)
    const qa = ants.find((n) => n.ant.queen)
    if (qa) {
      const steps = Math.max(1, Math.round(S.queenGrowSteps))
      const step = Math.min(steps, Math.floor(tw.cnt.fedQueen / Math.max(1, S.queenGrowEvery)))
      const p = (step / steps) ** Math.max(1, S.queenGrowCurve)
      const want = S.queenGrowFrom + (S.queenGrowTo - S.queenGrowFrom) * p
      qa.ant.grow += (want - qa.ant.grow) * Math.min(1, dt * 0.8)
    }
    countEaten(a, tw)
    for (const n of ants) if ((n as NestAnt).wasBaby && !n.baby) grownUp(tw, n as NestAnt) // the brain says it has grown up
    const nu = tw.nursery
    if (nu && !nu.bad) {
      for (let i = 0; i < nu.eggs.length;) {
        if (nu.eggs[i].hatchAt <= tw.clock && spawnBaby(a, tw)) { nu.eggs.splice(i, 1); tw.cnt.hatched++ } else i++
      }
    }
  }

  /** where one colony stores its food and what it digs next */
  const planDigs = (tw: TW, ants: NestAnt[]) => {
    checkStack(tw, ants)
    const grid = goalGridOf(tw)
    if (tw.goal && goalDone(tw.goal, grid)) { tw.goal = null; tw.goalsDone++ }
    if (tw.goal) {
      // what is left of the goal cannot be reached any more (e.g. closed off by a gap): after a while give it up, plan a new one
      const f = tw.face
      if (f && f.gid === tw.goal.id && f.pt === null) { if (tw.noFaceSince < 0) tw.noFaceSince = tw.clock } else tw.noFaceSince = -1
      if (tw.noFaceSince >= 0 && tw.clock - tw.noFaceSince > 8) { tw.goal = null; tw.goalsDone++; tw.noFaceSince = -1 }
    }
    if (!tw.goal && tw.clock >= tw.planAt) {
      // more room for the ants, or for something that has no place yet (food on the ground, an egg)
      const noRoom = (tw.queen.eggs > 0 && !nurseryStand(tw, ants)) || (tw.food.length > 0 && !storeStand(tw, ants))
      if (noRoom || growthWanted(grid, ants.length, S.cellsPerAnt)) {
        tw.goal = planRoomGoal(grid, tw.rand, goalOpts(tw), tw.nextId++)
        if (!tw.goal && (S.surfaceStart || tw.side) && tw.goalsDone === 0) tw.goal = firstGoal(tw, tw.nextId++)
        if (!tw.goal) tw.planAt = tw.clock + 2 // nothing fits now: try again soon
      } else tw.planAt = tw.clock + 1
    }
  }

  /** one frame of the dig world: water steps (20 / s), goals, a fresh wall line for the ants */
  const tickDig = (a: Anim, dt: number) => {
    const tw = a.tw
    if (farm?.mirror) { tickMirror(a, dt); return }
    if (!tw || !tw.digging) return
    tw.clock += dt
    if (tw.sim && S.waterFlows) {
      tw.simAcc += dt
      for (let n = 0; n < 3 && tw.simAcc >= 0.05; n++) {
        tw.simAcc -= 0.05
        if (tw.sim.step().length) tw.wrev++
      }
      tw.simAcc = Math.min(tw.simAcc, 0.05)
    }
    a.repaint?.(tw.tiles.takeDirty()) // only the letters around the dug cells are repainted
    syncAnts(a)
    for (const c of colonies(tw)) lifeTick(a, c, antsOf(c, a.ants), dt)
    fightTick(a, dt)
    for (const c of colonies(tw)) planDigs(c, antsOf(c, a.ants))
    newWallIfDug(a, tw)
  }
  /** the tiles changed: a fresh wall line for the ants (at most 4 times a second) */
  const newWallIfDug = (a: Anim, tw: TW) => {
    const hold = a.hold
    if (hold && (tw.fieldRev !== tw.rev || tw.fieldW !== tw.wrev) && tw.clock - tw.fieldT >= 0.25) {
      tw.fieldRev = tw.rev
      tw.fieldW = tw.wrev
      tw.fieldT = tw.clock
      hold.wall = wallFrom(tw)
      for (const na of a.ants) newWall(worldFor(a, na)!, na, dbg)
      for (const b of tw.bugs) newWall(a.world!, b, dbg)
    }
  }

  /** one panel (nest at growth g) at x0, width pw: still letters into `sctx`, returns the moving parts */
  const panel = (x0: number, pw: number, g: number, label: string, view?: View, gw = pw): Anim => {
    const ph = H
    const anim: Anim = { x0, w: pw, water: [], crys: [], lights: [], lamps: [], ants: [], world: null, hold: null, tw: null, bevel: null, repaint: null, cols: 0, rows: 0, cw: 1, lh: 1, kind: new Uint8Array(0), cellCh: [], z: 1, vx: 0, vy: 0, u: 1 }
    const shapeKey = JSON.stringify([gw, ph, S.seed, S.surface, S.wild, S.chambers, S.down, S.wander, S.loops, S.roomSize, S.roomFlat, S.floorFlat, S.depthShrink, S.corridor, S.corridorLen,
      S.stones, S.stoneSize, S.crystals, S.crystalSize, S.pools, S.poolSize, S.poolFill])
    if (!nest || shapeKey !== nestKey) {
      nest = genNest(gw, ph, S.seed)
      nestKey = shapeKey
    }
    const base = nest
    const ns = view ? transformNest(base, view) : base
    const zs = view ? view.z : 1
    const bev = S.bevel * Math.sqrt(zs), rimP = S.rim * Math.sqrt(zs) // grow slower than the zoom: rooms stay calm up close
    sctx.font = `${S.fontSize}px ${font}`
    cw = sctx.measureText('M').width || S.fontSize * 0.6
    // the farm: the cells keep their size (the measured one can change a little with the screen's zoom)
    if (farm) cw = savedTiles?.cw ?? digTW?.tiles.cw ?? cw
    lh = S.fontSize
    const cols = Math.floor(pw / cw), rows = Math.floor(ph / lh)
    if (cols < 2 || rows < 2) return anim
    const lines = S.look !== 'soil'
    // cell patterns follow the nest when the camera moves
    const HX = view ? Math.round((view.vx * view.z) / cw) : 0, HY = view ? Math.round((view.vy * view.z) / lh) : 0
    const hc = (a: number, b: number) => hash(a + HX, b + HY)

    // 1. masks: dug (nest so far + water caves), water caves, stones
    const digMode = S.digOn && S.view !== 'three'
    const tw = digMode ? ensureDig(base, gw, ph) : null
    let dugAmount = 0
    const done: { r: Room; p: number }[] = []
    let dug: Uint8Array, stone: Uint8Array
    if (tw) {
      // dig mode: the tiles are the truth. A letter cell takes the tile under its middle (the camera maps it in zoom view)
      const T = tw.tiles
      dug = new Uint8Array(cols * rows)
      stone = new Uint8Array(cols * rows)
      const ox = view?.vx ?? 0, oy = view?.vy ?? 0
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const t = T.cellAt(((x + 0.5) * cw) / zs + ox, ((y + 0.5) * lh) / zs + oy)
        if (t < 0) continue
        dug[y * cols + x] = T.open[t]
        stone[y * cols + x] = T.stone[t] && !tw.crys[t] && !T.open[t] ? 1 : 0
      }
      const g0 = digStartOf(base)
      for (const r of ns.rooms) { const p = prog(g0, r.t0, r.t1); if (p > 0) done.push({ r, p }) }
      dugAmount = tw.A0 + tw.delivered * S.cellsPerBite * cw * lh * 0.5
    } else {
      dug = maskOf(cols, rows, pw, ph, (m) => { dugAmount = drawDug(m, ns, g, done) })
      stone = maskOf(cols, rows, pw, ph, (m) => { for (const st of ns.stones) fillPoly(m, blobPoly(st, 0.9)) })
      for (let i = 0; i < dug.length; i++) if (dug[i]) stone[i] = 0
    }

    // 2. distance (px) from soil to the nearest dug cell (two-pass chamfer)
    let dist: Float32Array = new Float32Array(cols * rows)
    for (let i = 0; i < dist.length; i++) dist[i] = dug[i] ? 0 : 1e6
    const dg = Math.hypot(cw, lh)
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      let d = dist[i]
      if (x > 0) d = Math.min(d, dist[i - 1] + cw)
      if (y > 0) {
        d = Math.min(d, dist[i - cols] + lh)
        if (x > 0) d = Math.min(d, dist[i - cols - 1] + dg)
        if (x < cols - 1) d = Math.min(d, dist[i - cols + 1] + dg)
      }
      dist[i] = d
    }
    for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) {
      const i = y * cols + x
      let d = dist[i]
      if (x < cols - 1) d = Math.min(d, dist[i + 1] + cw)
      if (y < rows - 1) {
        d = Math.min(d, dist[i + cols] + lh)
        if (x < cols - 1) d = Math.min(d, dist[i + cols + 1] + dg)
        if (x > 0) d = Math.min(d, dist[i + cols - 1] + dg)
      }
      dist[i] = d
    }

    // inner distance (px) from a dug cell to the nearest soil: for the lit inner slope
    let dIn: Float32Array = new Float32Array(cols * rows)
    for (let i = 0; i < dIn.length; i++) dIn[i] = dug[i] ? 1e6 : 0
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      if (!dug[i]) continue
      let d = dIn[i]
      if (x > 0) d = Math.min(d, dIn[i - 1] + cw)
      if (y > 0) {
        d = Math.min(d, dIn[i - cols] + lh)
        if (x > 0) d = Math.min(d, dIn[i - cols - 1] + dg)
        if (x < cols - 1) d = Math.min(d, dIn[i - cols + 1] + dg)
      }
      dIn[i] = d
    }
    for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) {
      const i = y * cols + x
      if (!dug[i]) continue
      let d = dIn[i]
      if (x < cols - 1) d = Math.min(d, dIn[i + 1] + cw)
      if (y < rows - 1) {
        d = Math.min(d, dIn[i + cols] + lh)
        if (x < cols - 1) d = Math.min(d, dIn[i + cols + 1] + dg)
        if (x > 0) d = Math.min(d, dIn[i + cols - 1] + dg)
      }
      dIn[i] = d
    }
    if (tw) ({ dist, dIn } = tileDistances({ open: dug, cols, rows, cw, lh })) // dig mode: same maths as the incremental repaint
    const la = (S.lightFrom * Math.PI) / 180
    const LX = Math.cos(la), LY = -Math.sin(la) // towards the light (screen y down)
    const L3 = (() => { const z = 0.8, n = Math.hypot(LX, LY, z); return [LX / n, LY / n, z / n] })()
    /** inner slope light of a dug cell: bright where the slope faces the light */
    const bevelB = (x: number, y: number, i: number) => {
      const di = dIn[i]
      if (di >= bev) return 0
      let nx = (x < cols - 1 ? dIn[i + 1] : di) - (x > 0 ? dIn[i - 1] : di)
      let ny = (y < rows - 1 ? dIn[i + cols] : di) - (y > 0 ? dIn[i - cols] : di)
      const nl = Math.hypot(nx, ny) || 1
      nx /= nl
      ny /= nl
      const t = 1 - di / bev
      const lit = Math.max(0, nx * LX + ny * LY)
      return Math.pow(t, 1.4) * (0.12 + 0.88 * lit) * S.bevelBright * (0.85 + hc(x, y) * 0.3)
    }

    // 3. room contents: jobs by depth among the finished rooms (deepest = queen, next 2 = brood, middle = food)
    type Extra = Map<number, [string, [number, number, number]]>
    let extra: Extra = new Map()
    const roleOf = new Map<Room, Role>()
    {
      const fin = done.filter((d) => d.p >= 0.9).map((d) => d.r).sort((p, q) => q.cy - p.cy)
      fin.forEach((r, i) => roleOf.set(r, i === 0 ? 'queen' : i < 3 ? 'brood' : i < 3 + Math.ceil((fin.length - 3) * 0.5) ? 'food' : 'empty'))
    }
    const C = { brood: hex(S.brood), food: hex(S.food), queen: hex(S.queen) }
    const floorRow = (col: number, fromRow: number) => {
      for (let y = Math.max(0, fromRow); y < rows - 1; y++) if (dug[y * cols + col] && !dug[(y + 1) * cols + col]) return y
      return -1
    }
    /** eggs / food on the room floors + crystal lamps (the lamps remove the letters under them); renewed when the floor changes */
    const buildExtra = (): Extra => {
    const extra: Extra = new Map()
    for (const { r, p } of done) {
      if (p < 0.9 || digMode) continue // dig mode: real eggs and food exist, so no fake ones
      const role: Role = roleOf.get(r) ?? 'empty'
      if (role === 'empty') continue
      const c0 = Math.floor((r.cx - r.a * 0.7) / cw), c1 = Math.ceil((r.cx + r.a * 0.7) / cw)
      const cc = Math.round(r.cx / cw)
      const r0 = Math.floor(r.cy / lh)
      for (let c = Math.max(0, c0); c <= Math.min(cols - 1, c1); c++) {
        const fr = floorRow(c, r0)
        if (fr < 0) continue
        const hs = hc(c * 3.1 + S.seed, fr * 1.7)
        if (role === 'queen') {
          // the queen herself is an ant v2 now; her eggs lie around the middle of the floor
          if (Math.abs(c - cc) < 9 && Math.abs(c - cc) > 1 && hs < 0.7) extra.set(fr * cols + c, [hs < 0.45 ? 'o' : '.', C.brood])
        } else if (role === 'brood') {
          if (hs < 0.75) extra.set(fr * cols + c, ['oO0c'[Math.floor(hs * 5.3) % 4], C.brood])
          const mid = 1 - Math.abs(c - cc) / Math.max(1, (c1 - c0) / 2)
          if (fr > 0 && dug[(fr - 1) * cols + c] && hc(c, fr + 9) < mid * 0.8) extra.set((fr - 1) * cols + c, ['o', C.brood])
        } else if (role === 'food') {
          if (hs < 0.6) extra.set(fr * cols + c, ['*:o'[Math.floor(hs * 5) % 3], C.food])
        }
      }
    }
    anim.lamps = []
    ns.rooms.forEach((r, k) => {
      if (!fin.has(r) || (roleOf.get(r) !== 'queen' && hash(k * 7.7, S.seed) >= S.lamps)) return
      const col = Math.round((r.cx - r.a * 0.45) / cw)
      const fr = floorRow(col, Math.floor(r.cy / lh))
      if (fr < 0) return
      for (let c = col - 1; c <= col + 1; c++) extra.delete(fr * cols + c)
      anim.lamps.push({ x: col * cw, y: fr * lh, r: r.a * S.lampLight, ph: hash(k, 3), cells: [] })
    })
    return extra
    }

    // 4. crystals (drawn every frame with glow; their cells stay empty in the still picture)
    const crysCell = new Set<number>()
    for (const cl of ns.crystals) {
      for (const sh of cl.shards) {
        const dx = sh.x1 - sh.x0, dy = sh.y1 - sh.y0
        const steps = Math.max(1, Math.ceil(Math.hypot(dx / cw, dy / lh)))
        const ch = lineChar(dx / cw, dy / lh)
        for (let s = 0; s <= steps; s++) {
          const col = Math.floor((sh.x0 + (dx * s) / steps) / cw), row = Math.floor((sh.y0 + (dy * s) / steps) / lh)
          if (col < 0 || row < 0 || col >= cols || row >= rows) continue
          const i = row * cols + col
          if (dug[i] || crysCell.has(i)) continue
          crysCell.add(i)
          anim.crys.push({ x: col * cw, y: row * lh, ch: s === steps ? '*' : ch, ph: (cl.ph + s * 0.13 + hash(col, row) * 0.3) % 1, tip: s === steps, cph: cl.ph })
        }
      }
    }

    // 5. water: pool cells under each pool's water line (moving letters)
    const poolOf = (px: number, py: number) => ns.pools.find((pl) => Math.abs(px - pl.cx) < pl.a * 1.3 && Math.abs(py - pl.cy) < pl.b * 1.3)
    const water = new Set<number>()
    for (const pl of tw ? [] : ns.pools) { // dig mode: the water comes from the tiles (drawn in draw())
      const lineY = pl.cy + pl.b - 2 * pl.b * pl.fill
      const r0 = Math.ceil(lineY / lh), r1 = Math.ceil((pl.cy + pl.b * 1.3) / lh)
      const c0 = Math.max(0, Math.floor((pl.cx - pl.a * 1.3) / cw)), c1 = Math.min(cols - 1, Math.ceil((pl.cx + pl.a * 1.3) / cw))
      for (let y = Math.max(0, r0); y < Math.min(rows, r1); y++) {
        for (let x = c0; x <= c1; x++) {
          const i = y * cols + x
          if (!dug[i] || poolOf(x * cw, y * lh) !== pl) continue
          water.add(i)
          anim.water.push({ x: x * cw, y: y * lh, k: y - r0, c: x, d: Math.max(1, r1 - r0), b: lines ? bevelB(x, y, i) : 0 })
        }
      }
    }

    // 5b. crystal lamps (some finished rooms + the queen's), lights, ants carrying crystals
    const fin = new Set(done.filter((d) => d.p >= 0.9).map((d) => d.r))
    extra = buildExtra()
    anim.lights = ns.crystals.map((cl) => {
      let sx = 0, sy = 0
      for (const sh of cl.shards) { sx += (sh.x0 + sh.x1) / 2; sy += (sh.y0 + sh.y1) / 2 }
      return { x: sx / cl.shards.length, y: sy / cl.shards.length, ph: cl.ph }
    })
    if (lines) {
      const uW = Math.min(base.W, base.H) / 100
      // the ants live in nest coordinates: moving the camera keeps them walking. While they dig, the tiles change all the
      // time, so growth is not part of the key then (the same ants stay, their wall line is renewed in tickDig)
      const ck = `${nestKey}|${digMode ? 'dig' : g.toFixed(3)}|${x0}|${digMode ? '' : S.ants}|${S.antSize}` // dig mode: the ant count changes live (syncAnts)
      const twA = tw ?? staticTW(base, g, gw, ph)
      anim.tw = twA
      const old = antCache.get(ck)
      let hold: WallHold
      const mkWorld = () => worldOf(hold, uW, twA, () => antsOf(twA, anim.ants), digMode)
      if (old) {
        anim.ants = old.ants
        hold = old.hold
      } else {
        hold = { wall: wallFrom(twA) }
        const Heff = (S.antSize * uW) / antV2Length()
        const world = mkWorld()
        for (let k = 0; !S.surfaceStart && k < Math.round(S.ants); k++) {
          // start on a surface spot the colony can reach (floor, wall, ceiling)
          const sp = world.idleSpot()
          if (!sp) break
          const spot = hold.wall.near(sp[0], sp[1])
          if (!spot) break
          const surf = new WallLine(spot, 0)
          const ant = new AntV2()
          const dir: 1 | -1 = hash(k, 6) < 0.5 ? 1 : -1
          ant.place(0, 0, dir > 0 ? 0 : Math.PI, Heff)
          const rh = hash(k, 11)
          const na: NestAnt = { ant, surf, target: 0, dir, wait: hash(k, 7) * 2, home: null, route: null, trip: 2 + hash(k, 8) * S.idleMax, anchor: 0, px: 0, py: 0, rh }
          roleFlags(na, digMode)
          anim.ants.push(na)
          twA.antSeq = k + 1
        }
        // the queen: on the floor of the deepest finished room, among her eggs
        let qi = -1
        ns.rooms.forEach((r, k) => { if (fin.has(r) && (qi < 0 || base.rooms[k].cy > base.rooms[qi].cy)) qi = k })
        if (qi >= 0 && !S.surfaceStart) {
          const r = base.rooms[qi]
          let y = r.cy
          while (y < base.H && twA.walk[twA.tiles.cellAt(r.cx, y)]) y++
          const spot = hold.wall.near(r.cx, y, [0, -1])
          if (spot) {
          const surf = new WallLine(spot, 0)
          const ant = new AntV2()
          ant.queen = true
          ant.place(0, 0, hash(qi, 3) < 0.5 ? 0 : Math.PI, Heff)
          anim.ants.unshift({ ant, surf, target: 0, dir: 1, wait: 1, home: [-r.a * 0.45, r.a * 0.45], route: null, trip: 1e9, anchor: 0, px: 0, py: 0 })
          }
        }
        if (antCache.size > 12) antCache.clear()
        antCache.set(ck, { ants: anim.ants, hold })
      }
      anim.hold = hold
      anim.bevel = (x, y) => (x >= 0 && y >= 0 && x < cols && y < rows ? bevelB(x, y, y * cols + x) : 0)
      // the ants' brain sees the nest only through this
      anim.world = mkWorld()
      twA.stillKey = stillKeyOf(twA)
    }

    // 6. still letters, grouped by colour
    const dark = hex(S.soilDark), light = hex(S.soilLight), rimC = hex(S.rimLight)
    const wallC = hex(S.wall), grainC = hex(S.grainColor), sEdge = hex(S.stoneEdge), sFill = hex(S.stoneFill)
    const grassC = lines ? mix(wallC, [0, 0, 0], 0.45) : hex(S.grass)
    const sr = Math.floor(ns.top / lh)
    const entC = Math.round(ns.entX / cw)
    const moundOf = (amount: number) => Math.min(sr - 1, (Math.sqrt(amount) / lh) * 0.35)
    let moundH = moundOf(dugAmount)
    let moundW = moundH * 3.2
    // the red colony has its own mound
    const redAmount = () => (tw?.rival ? tw.rival.delivered * S.cellsPerBite * cw * lh * 0.5 : 0)
    let mound2 = moundOf(redAmount())
    const groups = new Map<string, number[]>()
    const chars: string[] = []
    const cellCh: string[] = new Array(cols * rows).fill('')
    const put = (x: number, y: number, ch: string, c: [number, number, number]) => {
      cellCh[Math.round(y / lh) * cols + Math.round(x / cw)] = ch
      const key = `rgb(${c[0] & 248},${c[1] & 248},${c[2] & 248})`
      let gr = groups.get(key)
      if (!gr) groups.set(key, (gr = []))
      gr.push(x, y, chars.length)
      chars.push(ch)
    }
    const byColour = (p: [string, number[]], q: [string, number[]]) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0)
    const flush = () => {
      // same order as the full picture in dig mode (colour groups sorted by name), so overlapping edges blend the same
      for (const [style, gr] of [...groups].sort(byColour)) {
        sctx.fillStyle = style
        for (let k = 0; k < gr.length; k += 3) sctx.fillText(chars[gr[k + 2]], x0 + gr[k], gr[k + 1])
      }
      groups.clear()
      chars.length = 0
    }
    /** (gx, gy) towards the open side, from the 8 neighbours where `open(i)` is true */
    const towards = (x: number, y: number, open: (i: number) => boolean): [number, number, number] => {
      let gx = 0, gy = 0, n = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue
        if (open(yy * cols + xx)) { gx += dx; gy += dy; n++ }
      }
      return [gx, gy, n]
    }
    /** true if a direct neighbour (left / right / up / down) is open: edges stay one letter thin */
    const touches = (x: number, y: number, open: (i: number) => boolean) =>
      (x > 0 && open(y * cols + x - 1)) || (x < cols - 1 && open(y * cols + x + 1)) ||
      (y > 0 && open((y - 1) * cols + x)) || (y < rows - 1 && open((y + 1) * cols + x))
    const stoneAt = (px: number, py: number) => ns.stones.find((st) => Math.abs(px - st.cx) < st.a * 1.4 && Math.abs(py - st.cy) < st.b * 1.4)

    /** the still letters of the cell rectangle c0..c1 x r0..r1 (the same loop for the full picture and for a repaint) */
    const paint = (c0: number, r0: number, c1: number, r1: number) => {
    for (let y = r0; y <= r1; y++) {
      for (let x = c0; x <= c1; x++) {
        const i = y * cols + x
        const px = x * cw, py = y * lh
        if (y < sr) {
          // sky: dirt pile around the entrance + ground line + grass
          const dx = Math.abs(x - entC)
          const dx2 = mound2 > 0 && tw?.rival ? Math.abs(x - Math.round(((tw.rival.entX - (view?.vx ?? 0)) * zs) / cw)) : 0
          const mh = Math.max(moundW > 0 && dx > 1 ? moundH * (1 - (dx / moundW) ** 2) : 0, dx2 > 1 ? mound2 * (1 - (dx2 / (mound2 * 3.2)) ** 2) : 0)
          if (mh > 0 && sr - y <= mh) put(px, py, hc(x, y) < 0.5 ? ':' : '.', lines ? mix(wallC, [0, 0, 0], 0.35 + hc(y, x) * 0.3) : mix(light, rimC, hc(y, x) * 0.5))
          else if (lines && y === sr - 1 && dx > 1) put(px, py, '_', mix(wallC, [0, 0, 0], 0.15))
          else if (y === sr - (lines ? 2 : 1) && dx > 2 && hc(x, 3) < (lines ? 0.25 : 0.55)) put(px, py, ",'\";|"[Math.floor(hc(x, 7) * 5)], mix(grassC, [0, 0, 0], hc(x, 1) * 0.4))
          continue
        }
        if (crysCell.has(i) || water.has(i)) continue
        const ex = extra.get(i)
        if (ex) { put(px, py, ex[0], ex[1]); continue }
        if (dug[i]) {
          if (lines) {
            const hb = hc(x + 3, y + 5)
            if (dIn[i] < bev) {
              const b = bevelB(x, y, i)
              if (b > 0.06) put(px, py, BEVEL_RAMP[Math.min(BEVEL_RAMP.length - 1, Math.floor(b * BEVEL_RAMP.length))], mix([0, 0, 0], wallC, Math.min(1, b + 0.12)))
              else if (hb < 0.6) put(px, py, hb < 0.3 ? ':' : '.', LATENT) // shadow side: shows only in crystal light
            } else if (hb < S.backDots) put(px, py, '.', mix([0, 0, 0], wallC, 0.14))
            else if (hb < 0.4) put(px, py, hc(x, y) < 0.5 ? '.' : ',', LATENT) // back wall: shows only in crystal light
            continue
          }
          if (!lines && y < rows - 1 && !dug[i + cols] && hc(x, y) < 0.35) put(px, py, '_', mix(dark, light, 0.25))
          continue
        }
        if (stone[i]) {
          const [gx, gy, n] = towards(x, y, (j) => !stone[j])
          if (n > 0 && touches(x, y, (j) => !stone[j])) {
            const gl = Math.hypot(gx, gy) || 1
            const f = -(gx * LX + gy * LY) / gl // outline facing the light = brighter
            put(px, py, edgeChar(gx, gy), mix([0, 0, 0], mix(sEdge, [255, 255, 255], Math.max(0, f) * 0.35), 1 - S.wallShade * 0.5 * (1 - f)))
            continue
          }
          const st = stoneAt(px, py)
          if (!st) continue
          // round body: normal of a squashed sphere, lit by the same light
          const nx = (px - st.cx) / st.a, ny = (py - st.cy) / st.b
          const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx + ny * ny)))
          const lam = clamp01(nx * L3[0] + ny * L3[1] + nz * L3[2])
          const l = clamp01(0.1 + (lam - 0.1) * S.stoneVolume + (hc(x, y) - 0.5) * 0.15)
          const ch = STONE_RAMP[Math.min(STONE_RAMP.length - 1, Math.floor(l * STONE_RAMP.length))]
          if (ch !== ' ') put(px, py, ch, mix(sFill, mix(sEdge, [255, 255, 255], l * 0.4), l))
          continue
        }
        const d = dist[i]
        if (lines) {
          // wall = soil cell touching the dug part
          if (d <= Math.max(cw, lh) + 0.01 && touches(x, y, (j) => !!dug[j])) {
            const [gx, gy, n] = towards(x, y, (j) => !!dug[j])
            if (n > 0) {
              const gl = Math.hypot(gx, gy) || 1
              const f = (gx * LX + gy * LY) / gl // open side towards the light = this wall is lit
              const k = 1 - S.wallShade * (1 - (f + 1) / 2)
              if (S.v2 && S.bricks) { const br = brickWall(x + HX, y + HY, (f + 1) / 2, detailOpts()); put(px, py, br.ch, br.c); continue }
              put(px, py, edgeChar(gx, gy), mix([0, 0, 0], wallC, k * (0.9 + hc(x, y) * 0.1)))
              continue
            }
          }
          if (d < rimP && hc(x + 7, y) < 0.35 * (1 - d / rimP)) { put(px, py, '.', mix(grainC, wallC, 0.25)); continue }
          const hv = hc(x, y)
          const wx = px + HX * cw, wy = py + HY * lh // (the bands stay with the soil when the camera moves)
          const band = 0.5 + 0.5 * Math.sin(wy * 0.09 + vnoise(wx * 0.01, wy * 0.02) * 4)
          if (hv < S.grain * (1 - S.layers + band * S.layers * 2)) put(px, py, hv < S.grain * 0.3 ? ',' : '.', grainC)
          else if (hv > 0.997) put(px, py, 'o', mix(grainC, wallC, 0.15))
          continue
        }
        // old brown soil look
        const depthT = (py - ns.top) / (ph - ns.top)
        const humus = py - ns.top < ph * 0.03 ? 0.18 : 0
        const band = S.layers * (0.5 + 0.5 * Math.sin(py * 0.11 + vnoise(px * 0.012, py * 0.02) * 4)) * 0.45
        let br = 0.42 - 0.18 * depthT - humus + hc(x, y) * 0.32 + band
        let rimT = 0
        if (d < rimP) {
          rimT = 1 - d / rimP
          br += rimT * 0.45
        }
        br = clamp01(br)
        put(px, py, SOIL_RAMP[Math.min(SOIL_RAMP.length - 1, Math.floor(br * SOIL_RAMP.length))], mix(mix(dark, light, br), rimC, rimT * 0.6))
      }
    }
    }
    paint(0, 0, cols - 1, rows - 1)
    sctx.textBaseline = 'top'
    for (const [style, gr] of tw ? [...groups].sort(byColour) : groups) {
      sctx.fillStyle = style
      for (let k = 0; k < gr.length; k += 3) sctx.fillText(chars[gr[k + 2]], x0 + gr[k], gr[k + 1])
    }
    const drawLabel = () => {
      if (!S.showLabel) return
      sctx.font = `12px ${font}`
      sctx.fillStyle = '#9a9a9a'
      sctx.fillText(label, x0 + 10, 8)
    }
    drawLabel()
    // v2: light beam + fossils (letters over the still picture; the sparkles are drawn per frame)
    let bfx: BeamFossilFx | null = null
    if (S.v2) {
      bfx = makeBeamFossils(sctx, S, base, { x0, cw, lh, cols, rows, sr, vx: view?.vx ?? 0, vy: view?.vy ?? 0, z: zs, seed: S.seed, cellCh,
        blocked: (i) => !!dug[i] || !!stone[i] || dist[i] < Math.max(cw, lh) * 2.5 })
      bfx.paint(0, 0, cols - 1, rows - 1)
      setBeamFossilFx(anim, bfx)
    }

    // where room light may go: open cells spread it, wall letters catch it, soil blocks it
    const kind = new Uint8Array(cols * rows)
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      kind[i] = dug[i] ? 1 : y >= sr && touches(x, y, (j) => !!dug[j]) ? 2 : 0
    }
    Object.assign(anim, { cols, rows, cw, lh, kind, cellCh, z: zs, vx: view?.vx ?? 0, vy: view?.vy ?? 0, u: Math.min(base.W, base.H) / 100 })
    if (S.lightsOn || S.v2) for (const l of anim.lamps) l.cells = glowCells(anim, l.x + cw * 0.5, l.y - lh * 0.5, l.r)

    // dig mode: repaint only the letters around the changed tiles (instead of the whole still picture)
    if (tw && tw.digging) {
      const T = tw.tiles
      const ox = view?.vx ?? 0, oy = view?.vy ?? 0
      const mx = Math.ceil(Math.max(bev, rimP) / cw) + 2, my = Math.ceil(Math.max(bev, rimP) / lh) + 2 // how far a change reaches (cells)
      type Rect = [number, number, number, number]
      T.takeDirty() // the picture above was built from the current tiles
      anim.repaint = (cells) => {
        const t0 = performance.now()
        const rects: Rect[] = []
        const add = (c0: number, r0: number, c1: number, r1: number) => {
          let r: Rect = [Math.max(0, c0), Math.max(0, r0), Math.min(cols - 1, c1), Math.min(rows - 1, r1)]
          if (r[0] > r[2] || r[1] > r[3]) return
          for (let again = true; again;) { // join with every rectangle it touches
            again = false
            for (let k = 0; k < rects.length; k++) {
              const q = rects[k]
              if (r[0] <= q[2] + 1 && q[0] <= r[2] + 1 && r[1] <= q[3] + 1 && q[1] <= r[3] + 1) {
                r = [Math.min(r[0], q[0]), Math.min(r[1], q[1]), Math.max(r[2], q[2]), Math.max(r[3], q[3])]
                rects.splice(k, 1)
                again = true
                break
              }
            }
          }
          rects.push(r)
        }
        if (cells.length) {
          // 1. the letter cells whose middle lies in a changed tile: take dug / stone again (like the full build)
          for (const t of cells) {
            const tx = t % T.cols, ty = (t - tx) / T.cols
            const lx0 = Math.max(0, Math.floor(((tx * T.cw - ox) * zs) / cw) - 1), lx1 = Math.min(cols - 1, Math.ceil((((tx + 1) * T.cw - ox) * zs) / cw) + 1)
            const ly0 = Math.max(0, Math.floor(((ty * T.lh - oy) * zs) / lh) - 1), ly1 = Math.min(rows - 1, Math.ceil((((ty + 1) * T.lh - oy) * zs) / lh) + 1)
            for (let y = ly0; y <= ly1; y++) for (let x = lx0; x <= lx1; x++) {
              const k = T.cellAt(((x + 0.5) * cw) / zs + ox, ((y + 0.5) * lh) / zs + oy)
              dug[y * cols + x] = k < 0 ? 0 : T.open[k]
              stone[y * cols + x] = k >= 0 && T.stone[k] && !tw.crys[k] && !T.open[k] ? 1 : 0
            }
            add(lx0 - mx, ly0 - my, lx1 + mx, ly1 + my)
          }
          // 2. distances again, only in a window around each rectangle (the letters only look at distances closer than
          //    max(bevel, rim), so cells far from the window border are exact)
          const tA = performance.now()
          for (const [c0, r0, c1, r1] of rects) {
            const wc0 = Math.max(0, c0 - mx), wr0 = Math.max(0, r0 - my), wc1 = Math.min(cols - 1, c1 + mx), wr1 = Math.min(rows - 1, r1 + my)
            const wcols = wc1 - wc0 + 1, wrows = wr1 - wr0 + 1
            const sub = new Uint8Array(wcols * wrows)
            for (let y = 0; y < wrows; y++) for (let x = 0; x < wcols; x++) sub[y * wcols + x] = dug[(wr0 + y) * cols + wc0 + x]
            const nd = tileDistances({ open: sub, cols: wcols, rows: wrows, cw, lh })
            for (let y = Math.max(0, r0 - 1); y <= Math.min(rows - 1, r1 + 1); y++) for (let x = Math.max(0, c0 - 1); x <= Math.min(cols - 1, c1 + 1); x++) {
              dist[y * cols + x] = nd.dist[(y - wr0) * wcols + x - wc0]
              dIn[y * cols + x] = nd.dIn[(y - wr0) * wcols + x - wc0]
            }
          }
          rp.dd += performance.now() - tA
          // 3. eggs / food / lamps follow the floor: repaint the cells where they moved
          const tB = performance.now()
          const addCell = (k: number) => add((k % cols) - 1, ((k / cols) | 0) - 1, (k % cols) + 1, ((k / cols) | 0) + 1) // a letter can spill into its neighbours
          const ne = buildExtra()
          for (const [k, v] of extra) { const w = ne.get(k); if (!w || w[0] !== v[0] || w[1] !== v[1]) addCell(k) }
          for (const k of ne.keys()) if (!extra.has(k)) addCell(k)
          extra = ne
          rp.ex += performance.now() - tB
        }
        // 4. the mound outside grows with the delivered pellets
        const mh = moundOf(tw.A0 + tw.delivered * S.cellsPerBite * cw * lh * 0.5)
        const mh2 = moundOf(redAmount())
        if (mh !== moundH || mh2 !== mound2) {
          mound2 = mh2
          moundH = mh
          moundW = mh * 3.2
          if (sr > 0) add(0, 0, cols - 1, sr) // (+ the ground row: sky letters spill into it)
        }
        if (!rects.length) return
        // 5. where room light may go (a cell next to the changed ones can change too)
        for (const [c0, r0, c1, r1] of rects) for (let y = Math.max(0, r0 - 1); y <= Math.min(rows - 1, r1 + 1); y++) for (let x = Math.max(0, c0 - 1); x <= Math.min(cols - 1, c1 + 1); x++) {
          const i = y * cols + x
          kind[i] = dug[i] ? 1 : y >= sr && touches(x, y, (j) => !!dug[j]) ? 2 : 0
        }
        if ((S.lightsOn || S.v2) && cells.length) for (const l of anim.lamps) l.cells = glowCells(anim, l.x + cw * 0.5, l.y - lh * 0.5, l.r)
        // 6. clear each rectangle (snapped to whole device pixels) and draw its letters straight onto the still canvas
        const tC = performance.now()
        sctx.font = `${S.fontSize}px ${font}`
        sctx.textBaseline = 'top'
        for (const [c0, r0, c1, r1] of rects) {
          const X0 = Math.floor((x0 + c0 * cw) * dpr) / dpr, X1 = Math.ceil((x0 + (c1 + 1) * cw) * dpr) / dpr
          const Y0 = Math.floor(r0 * lh * dpr) / dpr, Y1 = Math.ceil((r1 + 1) * lh * dpr) / dpr
          sctx.save()
          sctx.beginPath()
          sctx.rect(X0, Y0, X1 - X0, Y1 - Y0)
          sctx.clip()
          sctx.clearRect(X0, Y0, X1 - X0, Y1 - Y0)
          for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) cellCh[y * cols + x] = ''
          paint(Math.max(0, c0 - 1), Math.max(0, r0 - 1), Math.min(cols - 1, c1 + 1), Math.min(rows - 1, r1 + 1))
          flush()
          bfx?.paint(c0, r0, c1, r1)
          if (Y0 < 24) { drawLabel(); sctx.font = `${S.fontSize}px ${font}` } // the label text lies over the top rows
          sctx.restore()
        }
        rp.pt += performance.now() - tC
        const ms = performance.now() - t0
        rp.n++
        rp.sum += ms
        rp.max = Math.max(rp.max, ms)
      }
    }
    return anim
  }

  /** zoom camera: top-left corner of the view in nest coordinates */
  const viewOf = (): View => {
    const z = Math.max(1, S.zoom)
    S.camX = Math.min(1 - 0.5 / z, Math.max(0.5 / z, S.camX))
    S.camY = Math.min(1 - 0.5 / z, Math.max(0.5 / z, S.camY))
    return { z, vx: S.camX * W - W / (2 * z), vy: S.camY * H - H / (2 * z) }
  }
  /** the mouse in nest-view px (the canvas may be stretched on the screen) */
  const mouseAt = (e: MouseEvent): [number, number] => {
    const r = canvas.getBoundingClientRect()
    return [((e.clientX - r.left) * W) / (r.width || 1), ((e.clientY - r.top) * H) / (r.height || 1)]
  }
  const onDbl = (e: MouseEvent) => {
    const [mx, my] = mouseAt(e)
    if (S.view === 'one') {
      S.camX = mx / W
      S.camY = my / H
      if (S.zoom < 2) S.zoom = 4
      S.view = 'zoom'
    } else if (S.view === 'zoom') {
      S.view = 'one'
      S.follow = false
    }
  }
  /** one smooth zoom: overview (1) <-> close (12); the nest point under the mouse stays put */
  const onWheel = (e: WheelEvent) => {
    if (S.view !== 'zoom' && S.view !== 'one') return
    e.preventDefault()
    const [mx, my] = mouseAt(e)
    const v: View = S.view === 'one' ? { z: 1, vx: 0, vy: 0 } : viewOf()
    const wx = v.vx + mx / v.z, wy = v.vy + my / v.z
    const z = Math.min(12, Math.max(1, v.z * Math.exp(-e.deltaY * 0.0015)))
    if (z <= 1.001) {
      S.view = 'one'
      S.zoom = 1
      S.follow = false
      return
    }
    S.view = 'zoom'
    S.growth = 1
    S.zoom = z
    S.camX = (wx - mx / z + W / (2 * z)) / W
    S.camY = (wy - my / z + H / (2 * z)) / H
  }
  let drag: { x: number; y: number } | null = null
  const onDown = (e: PointerEvent) => {
    if (e.shiftKey && S.digOn && (S.view === 'zoom' || S.view === 'one') && digTW) {
      // shift + click above the ground line: a pile of food there
      const [mx, my] = mouseAt(e)
      const v: View = S.view === 'one' ? { z: 1, vx: 0, vy: 0 } : viewOf()
      const wx = v.vx + mx / v.z, wy = v.vy + my / v.z
      if (wy < digTW.top) dropFoodAt(digTW, wx, Math.max(1, Math.round(S.foodPile)))
      return
    }
    if (S.view === 'zoom') { drag = { x: e.clientX, y: e.clientY }; S.follow = false } }
  const onMove = (e: PointerEvent) => {
    if (!drag) return
    const r = canvas.getBoundingClientRect()
    S.camX -= (e.clientX - drag.x) / (S.zoom * (r.width || W))
    S.camY -= (e.clientY - drag.y) / (S.zoom * (r.height || H))
    drag = { x: e.clientX, y: e.clientY }
  }
  const onUp = () => { drag = null }
  canvas.addEventListener('dblclick', onDbl)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  /** follow: move the camera only when the ant gets near the edge (a move = rebuild) */
  const follow = () => {
    if (S.view !== 'zoom' || !S.follow || !anims[0]) return
    const a = anims[0]
    const na0 = a.ants[0]
    if (!na0) return
    const c = na0.surf.at(na0.ant.x)
    const sx = (c.x - a.vx) * a.z, sy = (c.y - a.vy) * a.z
    if (sx < W * 0.3 || sx > W * 0.7 || sy < H * 0.3 || sy > H * 0.7) {
      S.camX = c.x / W
      S.camY = c.y / H
    }
  }

  /** rebuild the still picture */
  let lastBuildT = -1e9
  const rp = { n: 0, sum: 0, max: 0, dd: 0, ex: 0, pt: 0 } // incremental repaint timings (ms)
  const build = () => {
    sctx.clearRect(0, 0, W, H) // transparent: crystal light colours only the letters
    anims = []
    if (S.view === 'one') {
      anims.push(panel(0, W, S.growth, `overview  ·  growth ${Math.round(S.growth * 100)} %  ·  seed ${S.seed}  ·  wheel / double-click = zoom in`))
      return
    }
    if (S.view === 'zoom') {
      anims.push(panel(0, W, S.growth, `zoom x${S.zoom.toFixed(1)}  ·  drag = move  ·  wheel = zoom  ·  double-click = overview${S.follow ? '  ·  following an ant' : ''}`, viewOf()))
      return
    }
    const gap = 12
    const pw = (W - gap * 2) / 3
    const stages: [number, string][] = [[S.stageStart, 'start'], [S.stageMid, 'middle'], [1, 'full']]
    stages.forEach(([g, name], k) => {
      sctx.save()
      sctx.beginPath()
      sctx.rect(k * (pw + gap), 0, pw, H)
      sctx.clip()
      anims.push(panel(k * (pw + gap), pw, g, `${name} · ${Math.round(g * 100)} %${k === 0 ? `  ·  seed ${S.seed}` : ''}`))
      sctx.restore()
    })
    sctx.strokeStyle = '#333'
    sctx.lineWidth = 1
    for (let k = 1; k < 3; k++) {
      const x = k * (pw + gap) - gap / 2
      sctx.beginPath()
      sctx.moveTo(x, 0)
      sctx.lineTo(x, H)
      sctx.stroke()
    }
  }

  /** the ONE place that decides when the whole still picture is rebuilt: a setting, the view or the camera changed.
   *  (Digging does not rebuild it: see anim.repaint.) `now` in seconds. */
  const maybeBuild = (now: number) => {
    const key = JSON.stringify(S) + W + 'x' + H
    if (key === lastKey && anims.length) return
    lastKey = key
    lastBuildT = now
    build()
  }

  // light = the still letters inside a circle, coloured and added on top (black stays black)
  const tmp = document.createElement('canvas')
  const tctx = tmp.getContext('2d')!
  const light = (x: number, y: number, r: number, rgb: string, k: number) => {
    if (r < 2 || k <= 0) return
    const s = Math.ceil(r * 2 * dpr)
    if (tmp.width !== s) tmp.width = tmp.height = s
    tctx.globalCompositeOperation = 'source-over'
    tctx.clearRect(0, 0, s, s)
    tctx.drawImage(stat, (x - r) * dpr, (y - r) * dpr, s, s, 0, 0, s, s)
    tctx.globalCompositeOperation = 'source-in'
    const gr = tctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    gr.addColorStop(0, `rgba(${rgb},${Math.min(1, k).toFixed(2)})`)
    gr.addColorStop(0.5, `rgba(${rgb},${(Math.min(1, k) * 0.7).toFixed(2)})`)
    gr.addColorStop(1, `rgba(${rgb},0)`)
    tctx.fillStyle = gr
    tctx.fillRect(0, 0, s, s)
    ctx.globalCompositeOperation = 'lighter'
    ctx.drawImage(tmp, 0, 0, s, s, x - r, y - r, r * 2, r * 2)
    ctx.globalCompositeOperation = 'source-over'
  }
  /** room light: the reached letters in the light colour + soft glow on the open cells.
   *  The picture of the light is drawn ONCE per lamp (cached while its cells stay the same);
   *  every frame only that picture is drawn again, a little brighter or darker (the pulse). */
  const glow = (a: Anim, l: Anim['lamps'][number], pulse: number, rgb: string) => {
    const cells = l.cells
    if (!cells.length || pulse <= 0) return
    if (l.imgFor !== cells || l.imgRgb !== rgb) {
      l.imgFor = cells
      l.imgRgb = rgb
      let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9
      for (const [i] of cells) {
        const x = (i % a.cols) * a.cw, y = ((i / a.cols) | 0) * a.lh
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x + a.cw > maxX) maxX = x + a.cw
        if (y + a.lh > maxY) maxY = y + a.lh
      }
      const bw = Math.ceil(maxX - minX), bh = Math.ceil(maxY - minY)
      const cv = document.createElement('canvas')
      cv.width = Math.max(1, Math.ceil(bw * dpr))
      cv.height = Math.max(1, Math.ceil(bh * dpr))
      const c2 = cv.getContext('2d')!
      c2.scale(dpr, dpr)
      c2.font = `${S.fontSize}px ${font}`
      c2.textBaseline = 'top'
      const k = S.lampStrength
      for (const [i, b0] of cells) {
        const b = b0 * b0 * (3 - 2 * b0)
        const x = (i % a.cols) * a.cw - minX, y = ((i / a.cols) | 0) * a.lh - minY
        if (S.airGlow > 0 && a.kind[i] === 1) {
          c2.fillStyle = `rgba(${rgb},${(S.airGlow * b).toFixed(3)})`
          c2.fillRect(x, y, a.cw, a.lh)
        }
        const ch = a.cellCh[i]
        if (ch) {
          c2.fillStyle = `rgba(${rgb},${Math.min(1, k * b).toFixed(2)})`
          c2.fillText(ch, x, y)
        }
      }
      l.img = cv
      l.imgX = minX
      l.imgY = minY
    }
    if (!l.img) return
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = Math.min(1, pulse)
    ctx.drawImage(l.img, a.x0 + (l.imgX ?? 0), l.imgY ?? 0, l.img.width / dpr, l.img.height / dpr)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  const frames = new WeakMap<AntV2, { x: number; y: number; ang: number }>() // last drawn frame of each ant
  const dbg = { ...newStats(), sim: (_sec: number) => ({}) as unknown, traceOn: false, trace: undefined as { i: number; x: number; y: number; tx: number; ty: number; ux: number; uy: number; rux: number; ruy: number }[] | undefined }
  ;(globalThis as unknown as { __antDbg: typeof dbg }).__antDbg = dbg

  /** the nest as this ant's colony sees it */
  const worldFor = (a: Anim, na: NestAnt) => (na.red && a.tw?.rival && a.hold ? (a.world2 ??= worldOf(a.hold, a.u, a.tw.rival, () => antsOf(a.tw, a.ants, 1), true)) : a.world)
  /** one ant: the brain (antbrain.ts) decides and moves its body; here only the queen's sparkles, which are looks */
  const stepAnt = (a: Anim, na: NestAnt, dt: number) => {
    if (!a.world) return
    if (farm?.mirror) stepMirror(a, na, dt)
    else stepBrain(worldFor(a, na)!, na, dt, S, dbg)
    const ant = na.ant
    if (ant.queen) {
      // sparkles rise off her back, away from the floor
      if (!na.sparks) na.sparks = new Sparks()
      const Heff = (S.antSize * a.u) / antV2Length()
      const bodyL = S.antSize * a.u
      const q = na.surf.at(ant.x)
      const bl = bodyL * ant.m.size
      const up = ANTV2.bodyHeight * ANTV2.legLength * Heff * ant.m.size * ant.m.legs * 1.3
      na.sparks.update(dt, q.x + q.ux * up, q.y + q.uy * up, bl * 0.4, q.ux, q.uy, ANTV2.sparkSpeed * bl)
    }
  }

  /** water of the tile world, one letter per screen cell (surface row = waves, deeper = noise) */
  const tileWater = (a: Anim, t: number, wc: string) => {
    const T = a.tw!.tiles, { cols, rows } = T
    for (let i = 0; i < T.water.length; i++) {
      if (!T.water[i]) continue
      const tx = i % cols, ty = (i - tx) / cols
      let k = 0
      while (k < 12 && ty - k - 1 >= 0 && T.water[i - (k + 1) * cols]) k++
      const d = 10
      // screen cells whose middle lies in this tile (zoom view: several)
      const sx0 = (tx * T.cw - a.vx) * a.z, sx1 = ((tx + 1) * T.cw - a.vx) * a.z
      const sy0 = (ty * T.lh - a.vy) * a.z, sy1 = ((ty + 1) * T.lh - a.vy) * a.z
      if (sx1 < 0 || sy1 < 0 || sx0 > a.w || sy0 > H) continue
      const c0 = Math.ceil(sx0 / a.cw - 0.5), c1 = Math.ceil(sx1 / a.cw - 0.5) - 1
      const r0 = Math.ceil(sy0 / a.lh - 0.5), r1 = Math.ceil(sy1 / a.lh - 0.5) - 1
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        if (c < 0 || r < 0 || c >= a.cols || r >= a.rows) continue
        const x = a.x0 + c * a.cw, y = r * a.lh
        ctx.fillStyle = '#000'
        ctx.fillRect(x, y, a.cw, a.lh)
        let ch = '', al = 0
        if (k === 0) {
          const v = Math.sin(c * 0.6 + t * 2.2) + 0.6 * Math.sin(c * 0.23 - t * 1.3)
          ch = v > 0.4 ? '~' : v < -0.9 ? '_' : '-'
          al = 1
        } else {
          const fade = 1 - (0.6 * k) / d
          const v = vnoise(c * 0.35 + t * 0.5, k * 0.6 - t * 0.3)
          const b = a.bevel ? a.bevel(c, r) : 0
          if (v > 0.5) { ch = '~'; al = (0.35 + (v - 0.5) * 2) * fade }
          else if (b > 0.06) { ch = BEVEL_RAMP[Math.min(BEVEL_RAMP.length - 1, Math.floor(b * BEVEL_RAMP.length))]; al = Math.min(1, b * 0.85) * fade }
          else if (hash(c, k) < 0.35) { ch = '.'; al = 0.25 * fade }
          else continue
        }
        ctx.fillStyle = `rgba(${wc},${al.toFixed(2)})`
        ctx.fillText(ch, x, y)
      }
    }
  }

  /** the look of the food and the eggs for this frame (settings -> plain numbers); letters grow with the zoom like the ants */
  const foodLook = (a: Anim, t: number): FoodLook => ({
    font, px: Math.max(3, antV2Font((S.antSize * a.u) / antV2Length(), a.z) * S.foodLetters), t, glow: S.foodGlow, rate: S.foodSparks, // (letters as small as the ants' letters)
    amber: S.food, egg: S.egg, detail: S.foodDetail, bright: S.foodBright,
  })
  /** food of the dig world: the piles on the ground and the stack in the nest (glowing letter heaps, see antfoodlook.ts).
   *  Drawn in the moving layer (every frame), never in the still picture. */
  const drawFood = (a: Anim, t: number) => {
    const tw = a.tw
    if (!tw || !tw.digging || (!tw.food.length && !tw.stack && !tw.rival)) return
    const T = tw.tiles
    const X = (wx: number) => a.x0 + (wx - a.vx) * a.z, Y = (wy: number) => (wy - a.vy) * a.z
    const L = foodLook(a, t)
    const gy = T.skyRows * T.lh - T.lh * 0.05 // food stands on the ground line
    for (const p of tw.food) if (!p.at) drawPile(ctx, L, X(p.x), Y(gy), Math.max(1, Math.round(p.n * S.pileLook)), p.id)
    // the stack: as high as the room above allows
    for (const { stack: st } of colonies(tw)) if (st && st.n > 0) {
      let free = 0
      while (free < 8 && T.open[(st.row - free) * T.cols + st.col] && !T.water[(st.row - free) * T.cols + st.col]) free++
      drawStack(ctx, L, X((st.col + 0.5) * T.cw), Y((st.row + 0.55) * T.lh), st.n, 77, free * T.lh * a.z)
    }
  }

  /** the brood of the dig world: the egg that waits next to the queen and the clutch in the nursery (moving layer only) */
  const drawBrood = (a: Anim, t: number) => {
    if (a.tw?.digging) for (const c of colonies(a.tw)) broodOf(a, c, t)
  }
  const broodOf = (a: Anim, tw: TW, t: number) => {
    const T = tw.tiles
    const X = (wx: number) => a.x0 + (wx - a.vx) * a.z, Y = (wy: number) => (wy - a.vy) * a.z
    const L = foodLook(a, t)
    const Q = tw.queen
    if (Q.eggs > 0 && Q.egg) drawEgg(ctx, L, X(Q.egg[0]), Y(Q.egg[1]) - L.px * 1.4)
    const nu = tw.nursery
    if (!nu || !nu.eggs.length) return
    let free = 0
    while (free < 8 && T.open[(nu.row - free) * T.cols + nu.col] && !T.water[(nu.row - free) * T.cols + nu.col]) free++
    // free dry floor left and right of the nursery spot (the row of eggs spreads along it)
    const dry = (c: number) => c >= 0 && c < T.cols && T.open[nu.row * T.cols + c] && !T.water[nu.row * T.cols + c]
    let lc = 0, rc = 0
    while (lc < 60 && dry(nu.col - lc - 1)) lc++
    while (rc < 60 && dry(nu.col + rc + 1)) rc++
    drawClutch(ctx, L, X((nu.col + 0.5) * T.cw), Y((nu.row + 0.9) * T.lh), nu.eggs.length, (lc + 0.5) * T.cw * a.z, (rc + 0.5) * T.cw * a.z)
  }

  /** the ants of one panel, seen through its camera (a.vx, a.vy, a.z), onto `ctx` */
  const drawAnts = (ctx: CanvasRenderingContext2D, a: Anim, t: number, dt: number) => {
    // ants (ant v2) clinging to the wall surfaces
    ctx.shadowBlur = 0
    const antColor = ANTV2.nestColor
    const babyColor = babyTint(antColor, S.egg) // babies: warmer cream, so they read
    const redBaby = babyTint(S.rivalColor, S.egg)
    const queenColor = ANTV2.queenColor
    const FL = foodLook(a, t)
    const antL = S.antSize * a.u * a.z
    const Heff = (S.antSize * a.u) / antV2Length()
    // the colony, the visitors and the dead bodies (a body is drawn grey and fainter)
    const everyone = a.tw && (a.tw.bugs.length || a.tw.corpses.length) ? [...a.ants, ...a.tw.bugs, ...a.tw.corpses.map((c) => c.na)] : a.ants
    /** the colour of one creature: hurt ones flash and dim, dead ones are grey, babies are warm (null = the normal colour) */
    const tintOf = (na: NestAnt): string | null => {
      if (na.dead) return na.bug ? S.food : S.deadColor // (the beetle's body is food: food colour)
      const f = na.fighter
      const base = na.bug ? S.bugColor : na.red ? (na.baby ? redBaby : S.rivalColor) : na.baby ? babyColor : antColor
      if (f && (na.bug || f.hurt > 0.02 || f.hp < f.maxHp)) return mixHex(base, na.red ? S.rivalHurt : S.hurtColor, Math.min(1, f.hurt), S.hpDim + (1 - S.hpDim) * (f.hp / f.maxHp))
      return na.bug || na.red ? base : na.baby ? babyColor : null
    }
    for (const na of everyone) {
      const ant = na.ant
      const sl = na.slip ?? [0, 0]
      const onWall = (x: number) => { const p = na.surf.at(x); return { ...p, x: p.x + sl[0], y: p.y + sl[1] } }
      const q0 = onWall(ant.x)
      const sx = a.x0 + (q0.x - a.vx) * a.z, sy = (q0.y - a.vy) * a.z
      if (sx < a.x0 - antL * 2 || sx > a.x0 + a.w + antL * 2 || sy < -antL * 2 || sy > H + antL * 2) continue
      if (antL < 12) {
        // far away: a bright dot with a soft glow (so it reads on the black)
        const dc = ant.queen ? (na.red ? S.rivalQueen : queenColor) : (tintOf(na) ?? (na.baby ? babyColor : ANTV2.farColor))
        ctx.fillStyle = dc
        ctx.shadowColor = dc
        ctx.shadowBlur = ANTV2.farGlow
        const fz = Math.round(S.fontSize * ANTV2.farSize)
        ctx.font = `${fz}px ${font}`
        ctx.fillText('o', sx - ctx.measureText('o').width / 2, sy - fz * 0.5)
        ctx.font = `${S.fontSize}px ${font}`
        ctx.shadowBlur = 0
        continue
      }
      // side view on its wall: x = along the surface, y = into the glass, z = away from the wall.
      // The body is RIGID: one frame at the surface point under the ant, tilted like the line
      // between the surface under its back and its front (it tilts over corners, never stretches).
      // Only the feet sit exactly on the surface (blended by height: feet on it, body rigid).
      const yOff = (ANTV2.reach * ANTV2.legLength * Heff * ant.m.legs + ANTV2.bodySize * Heff * 0.3) * ant.m.size
      const half = ((S.antSize * a.u) / 2) * ant.m.size
      const qc = onWall(ant.x), qa = onWall(ant.x - half), qb = onWall(ant.x + half)
      // the direction = from the surface under its back to the surface under its front. On a sharp tip these two are nearly
      // the same place: there the line's own direction counts. "Up" is always the same side of the line (see nestwall.ts),
      // so the ant cannot flip to the other side of the floor.
      const cdx = qb.x - qa.x, cdy = qb.y - qa.y, w0 = Math.max(0, 0.6 - Math.hypot(cdx, cdy) / Math.max(1e-6, 2 * half)) * 2 * half
      const aim = Math.atan2(cdy + qc.ty * w0, cdx + qc.tx * w0)
      const fr = frames.get(ant)
      let ang = aim
      if (fr && Math.hypot(fr.x - qc.x, fr.y - qc.y) < antL * 3 / a.z) {
        const d = Math.atan2(Math.sin(aim - fr.ang), Math.cos(aim - fr.ang)) // (turns the short way, never jumps)
        ang = fr.ang + d * (1 - Math.exp(-Math.min(0.1, dt) * 14))
      }
      const tx = Math.cos(ang), ty = Math.sin(ang), ux = ty, uy = -tx
      frames.set(ant, { x: qc.x, y: qc.y, ang })
      // in a hollow (floor -> wall) the stiff body would cut into the soil: lift it until its whole length is over the line
      let lift = 0
      for (let k = -1.2; k <= 1.21; k += 0.4) { const p = onWall(ant.x + half * k); lift = Math.max(lift, (p.x - qc.x) * ux + (p.y - qc.y) * uy) }
      lift = Math.min(lift, half)
      const bx = qc.x + ux * lift, by = qc.y + uy * lift
      const bh = ANTV2.bodyHeight * ANTV2.legLength * Heff * ant.m.size * ant.m.legs
      const footLift = ANTV2.footLift * ANTV2.legLength * Heff * ant.m.size * ant.m.legs
      const pj: Proj = {
        side: true,
        k: a.z,
        pt: (x, y, z) => {
          const up = z + (y + yOff) * ANTV2.sideTilt
          const rx = bx + tx * (x - ant.x) + ux * up, ry = by + ty * (x - ant.x) + uy * up
          const w = clamp01(z / Math.max(1e-6, bh * 0.7))
          let px = rx, py = ry
          if (w < 1) {
            const q = onWall(x)
            let qx = q.ux, qy = q.uy
            if (qx * ux + qy * uy < 0.3) { qx = ux; qy = uy } // round a sharp corner: the body's direction
            const upF = up + footLift * (1 - w) // feet stand a little off the line: the letters never poke into the floor
            px = q.x + qx * upF + (rx - q.x - qx * upF) * w
            py = q.y + qy * upF + (ry - q.y - qy * upF) * w
          }
          return [a.x0 + (px - a.vx) * a.z, (py - a.vy) * a.z]
        },
        ang: () => Math.atan2(ty, tx),
      }
      if (dbg.traceOn) (dbg.trace ||= []).push({ i: a.ants.indexOf(na), x: qc.x, y: qc.y, tx, ty, ux, uy, rux: qc.ux, ruy: qc.uy })
      const tint = tintOf(na)
      if (tint) ANTV2.nestColor = tint // babies are drawn paler, hurt ones flash, dead ones are grey
      if (na.red) ANTV2.queenColor = S.rivalQueen
      if (na.alpha !== undefined) ctx.globalAlpha = na.alpha
      drawAntV2At(ctx, ant, Heff, pj, sx, sy, antL * 1.8 * ant.m.size, font, a.x0, 0, [a.x0, 0, a.x0 + a.w, H])
      ANTV2.nestColor = antColor
      ANTV2.queenColor = queenColor
      ctx.globalAlpha = 1
      if (na.egg) {
        // an egg in its jaws: bigger than a pellet, cream, with a glow
        const [jx, jy] = ant.jaws(Heff, pj)
        drawCarriedEgg(ctx, { ...FL, px: Math.max(3.5, antL * 0.2 * S.foodLetters) }, jx, jy)
      }
      if (na.carry) {
        // the soil pellet in its jaws
        const [jx, jy] = ant.jaws(Heff, pj)
        ctx.fillStyle = S.pellet
        ctx.fillText('o', jx - cw / 2, jy - lh / 2)
      }
      if (na.food) {
        // one unit of food in its jaws: bigger and brighter than a soil pellet, with a glow
        const [jx, jy] = ant.jaws(Heff, pj)
        drawCarriedFood(ctx, { ...FL, px: Math.max(3.5, antL * 0.2 * S.foodLetters) }, jx, jy)
      }
      na.sparks?.draw(ctx, (x, y) => [a.x0 + (x - a.vx) * a.z, (y - a.vy) * a.z], font, Math.max(6, Math.round(ANTV2.sparkSize * (Heff * a.z) / 912)))
      ctx.font = `${S.fontSize}px ${font}`
    }
    // the fight: bite sparks, a cross where something died, the red ring of an alarm
    if (a.tw && a.tw.fx.length) {
      const fz = Math.max(6, Math.round(antL * 0.3))
      ctx.font = `${fz}px ${font}`
      ctx.textBaseline = 'middle'
      for (const p of a.tw.fx) {
        const k = p.t / p.life
        const X = (wx: number) => a.x0 + (wx - a.vx) * a.z, Y = (wy: number) => (wy - a.vy) * a.z
        if (p.kind === 'ring') {
          const r = p.r * (1 - Math.pow(1 - k, 2)) * a.z
          const n = Math.max(12, Math.round(r / (fz * 0.8)))
          ctx.globalAlpha = (1 - k) * 0.8
          ctx.fillStyle = S.alarmColor
          for (let i = 0; i < n; i++) { const an = (i / n) * Math.PI * 2; ctx.fillText('·.:o'[i % 4], X(p.x) + Math.cos(an) * r, Y(p.y) + Math.sin(an) * r * 0.9) }
        } else {
          ctx.globalAlpha = 1 - k
          ctx.fillStyle = p.kind === 'x' ? S.hurtColor : S.biteColor
          ctx.fillText(p.ch, X(p.x + p.vx * p.t), Y(p.y + p.vy * p.t))
        }
      }
      ctx.globalAlpha = 1
      ctx.textBaseline = 'top'
      ctx.font = `${S.fontSize}px ${font}`
    }
  }

  /** still picture + crystal light + water + crystals + lamps + ants */
  const draw = (t: number, dt: number) => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    ctx.drawImage(stat, 0, 0, W, H)
    ctx.font = `${S.fontSize}px ${font}`
    ctx.textBaseline = 'top'
    const wc = hex(S.water).join(',')
    const cc = hex(S.crystal).join(',')
    const lc = hex(S.lampColor).join(',')
    // v2: every lamp has its own colour: red, purple, yellow or blue (fixed per lamp)
    const lampRgbs = [S.lampRed, S.lampPurple, S.lampYellow, S.lampBlue].map((h) => hex(h).join(','))
    const lampRgbOf = (l: { ph: number }) => (S.v2 ? lampRgbs[Math.min(3, Math.floor(hash(l.ph * 37.1, S.seed + 9) * 4))] : lc)
    const fgc = hex(S.floorGlowColor).join(','), rcc = hex(S.redCrystalColor).join(','), mcc = hex(S.mossColor).join(',')
    for (const a of anims) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(a.x0, 0, a.w, H)
      ctx.clip()
      tickDig(a, dt)
      for (const na of a.ants) stepAnt(a, na, dt)
      if (S.showRoutes) {
        ctx.strokeStyle = 'rgba(255,200,80,0.6)'
        ctx.lineWidth = 1
        for (const na of a.ants) {
          if (!na.route) continue
          ctx.beginPath()
          const rs = na.ant.x, n = Math.ceil(Math.abs(na.route.end - rs) / 2)
          for (let i = 0; i <= n; i++) {
            const p = na.surf.at(rs + ((na.route.end - rs) * i) / Math.max(1, n))
            const x = a.x0 + (p.x - a.vx) * a.z, y = (p.y - a.vy) * a.z
            if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y)
          }
          ctx.stroke()
        }
      }
      if (S.v2) drawBeamSparkles(ctx, a, t)
      // light on the walls
      // crystal light: ALWAYS on (v1 too: only crystals, no lamps); blue, or red for the clusters drawn red above (v2)
      for (const l of a.lights) light(a.x0 + l.x, l.y, S.crystalLight * a.z, S.v2 ? crystalRgb(l.ph, S.seed, S.redCrystal, cc, rcc) : cc, S.crystalLightStrength * (0.8 + 0.2 * Math.sin(t * 1.7 + l.ph * 6.283)))
      if (S.lightsOn || S.v2) { // lamp light (v1: off unless "lights on")
        for (const l of a.lamps) glow(a, l, 0.85 + 0.15 * Math.sin(t * 1.3 + l.ph * 6.283), lampRgbOf(l))
        if (S.v2) {
          for (const l of a.lamps) drawFloorGlow(ctx, a, l, a.x0, t, { strength: S.floorGlow, height: S.floorGlowHeight, rgb: lampRgbOf(l), fontSize: S.fontSize, font, dpr })
          if (S.mossLights > 0) for (const m of mossLights(a, Math.round(S.mossLights), S.seed)) light(a.x0 + m.x, m.y, S.mossLight * a.z, mcc, S.mossStrength * (0.8 + 0.2 * Math.sin(t * 1.1 + m.ph * 6.283)))
        }
      }
      // dig mode: the water is the tile water (a black cell hides the still letter, then the water letter)
      if (a.tw?.digging) tileWater(a, t, wc)
      // water: slope light under the water (blue, darker deeper) + waves
      for (const c of a.water) {
        let ch = '', al = 0
        if (c.k === 0) {
          const v = Math.sin(c.c * 0.6 + t * 2.2) + 0.6 * Math.sin(c.c * 0.23 - t * 1.3)
          ch = v > 0.4 ? '~' : v < -0.9 ? '_' : '-'
          al = 1
        } else {
          const fade = 1 - (0.6 * c.k) / c.d
          const v = vnoise(c.c * 0.35 + t * 0.5, c.k * 0.6 - t * 0.3)
          if (v > 0.5) { ch = '~'; al = (0.35 + (v - 0.5) * 2) * fade }
          else if (c.b > 0.06) { ch = BEVEL_RAMP[Math.min(BEVEL_RAMP.length - 1, Math.floor(c.b * BEVEL_RAMP.length))]; al = Math.min(1, c.b * 0.85) * fade }
          else if (hash(c.c, c.k) < 0.35) { ch = '.'; al = 0.25 * fade }
          else continue
        }
        ctx.fillStyle = `rgba(${wc},${al.toFixed(2)})`
        ctx.fillText(ch, a.x0 + c.x, c.y)
      }
      // crystals + lamps (glowing)
      ctx.shadowColor = S.crystal
      ctx.shadowBlur = S.crystalGlow
      for (const c of a.crys) {
        const tw = 0.7 + 0.3 * Math.sin(t * 1.7 + c.ph * 6.283)
        const red = S.v2 && crystalRgb(c.cph, S.seed, S.redCrystal, cc, rcc) === rcc // a red cluster: letters + glow + light are red
        ctx.shadowColor = red ? S.redCrystalColor : S.crystal
        ctx.fillStyle = `rgba(${red ? rcc : cc},${tw.toFixed(2)})`
        ctx.fillText(c.ch, a.x0 + c.x, c.y)
        if (c.tip) {
          const f = (t * S.sparkle + c.ph * 7) % 1
          if (f < 0.08) {
            ctx.shadowBlur = S.crystalGlow * 3
            ctx.fillStyle = `rgba(255,255,255,${(1 - Math.abs(f - 0.04) / 0.04).toFixed(2)})`
            ctx.fillText('+', a.x0 + c.x, c.y)
            ctx.shadowBlur = S.crystalGlow
          }
        }
      }
      ctx.shadowColor = S.crystal
      ctx.fillStyle = `rgb(${cc})`
      for (const l of a.lamps) {
        if (S.v2) { const lr = lampRgbOf(l); ctx.fillStyle = `rgb(${lr})`; ctx.shadowColor = `rgb(${lr})` }
        ctx.fillText('\\|/', a.x0 + l.x - cw, l.y)
        ctx.fillText('*', a.x0 + l.x, l.y - lh)
      }
      // small plants covering the ground line (behind the food and the ants)
      if (a.tw) drawNestPlants(ctx, { x0: a.x0, w: a.w, vx: a.vx, vy: a.vy, z: a.z, groundY: a.tw.tiles.skyRows * a.tw.tiles.lh, seed: S.seed, cols: a.tw.tiles.cols, cw: a.tw.tiles.cw, lh: a.tw.tiles.lh, entX: a.tw.entX, font, fontSize: S.fontSize }, t)
      drawFood(a, t)
      drawBrood(a, t)
      // v2: lanterns, then a dark zone behind each ant standing in light (so it reads as a silhouette)
      ctx.shadowBlur = 0
      if (S.v2) {
        const dO = detailOpts()
        drawLanterns(ctx, a, dO, t, font, S.fontSize, dpr)
        if (dO.silStrength > 0) {
          const aL = S.antSize * a.u * a.z
          for (const na of a.ants) {
            const q = na.surf.at(na.ant.x)
            drawSilhouette(ctx, a, a.lamps, dO, a.x0 + (q.x - a.vx) * a.z, (q.y - a.vy) * a.z, aL, dpr)
          }
        }
      }
      if (!reel) drawAnts(ctx, a, t, dt) // (the marketing reel puts the ants on their own layer)
      ctx.restore()
    }
  }

  let idle = false // not on screen: only the colony runs (no resize, no drawing)
  let idleLast = 0
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop)
    if (idle) {
      // ~20 steps / s, like the real thing, but nothing is drawn
      if (t - idleLast < 50) return
      const dt = Math.min(0.1, idleLast ? (t - idleLast) / 1000 : 0) * speedMul
      idleLast = t
      for (const a of anims) { tickDig(a, dt); for (const na of a.ants) stepAnt(a, na, dt) }
      lastDraw = t
      lastT = t
      return
    }
    idleLast = 0
    if (canvas.clientWidth !== W || canvas.clientHeight !== H || (farm && dprNow() !== dpr)) resize()
    if (playing) {
      const dt = lastT ? (t - lastT) / 1000 : 0
      S.growth = Math.min(1, S.growth + dt / Math.max(1, S.playSeconds))
      if (S.growth >= 1) playing = false
    }
    lastT = t
    follow()
    maybeBuild(t / 1000)
    if (reel || t - lastDraw > 1000 / 40) {
      draw(t / 1000, Math.min(0.1, lastDraw ? (t - lastDraw) / 1000 : 0) * speedMul)
      lastDraw = t
    }
  }
  let speedMul = 1 // the app's boost: everything in the nest runs this much faster
  // test helper (no animation frames needed): run the nest for `sec` seconds in 0.05 s steps
  let simT = 1000
  dbg.sim = (sec: number) => {
    anims.length || (lastKey = '') // nothing built yet: build now
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize() // (tests change the canvas size without animation frames)
    for (let i = 0; i < Math.round(sec / 0.05); i++) {
      // like the loop: the picture is rebuilt when something changed (a setting, or digs in dig mode)
      follow()
      maybeBuild(simT)
      draw((simT += 0.05), 0.05)
    }
    return report()
  }
  /** numbers for the tests */
  const report = () => {
    const everyAnt = anims[0]?.ants ?? []
    const tw = anims[0]?.tw
    const ants = antsOf(tw ?? null, everyAnt), red = tw?.rival, reds = red ? antsOf(red, everyAnt) : []
    if (red && anims[0]) countEaten(anims[0], red)
    if (anims[0]) countEaten(anims[0])
    const T = tw?.tiles
    const grid = tw && tw.digging ? goalGridOf(tw) : null
    return {
      red: red ? { ants: reds.length, queen: reds.some((n) => n.ant.queen), babies: reds.filter((n) => n.baby).length, deaths: red.cnt.antDeaths, born: red.cnt.born, stored: red.stack?.n ?? 0, eggsLaid: red.cnt.eggsLaid, dug: red.dugCells, pellets: red.delivered, entX: Math.round(red.entX), alerted: reds.filter((n) => (n.alert ?? 0) > 0).length, hurt: reds.filter((n) => n.fighter && n.fighter.hp < n.fighter.maxHp).length } : null, entX: Math.round(tw?.entX ?? 0),
      view: S.view, digOn: S.digOn, growth: +S.growth.toFixed(3), bites: dbg.bites, delivered: dbg.delivered, planned: dbg.planned, failed: dbg.failed, arrived: dbg.arrived,
      maxJump: +dbg.maxJump.toFixed(1), falls: dbg.falls, acts: dbg.acts, why: dbg.why,
      onRoute: ants.filter((n) => n.route).length, ants: ants.length,
      tiles: T ? { cols: T.cols, rows: T.rows, open: T.openCount(), water: T.waterCount(), soil: T.soilCount() } : null,
      dug: tw?.dugCells ?? 0, pellets: tw?.delivered ?? 0, goalsDone: tw?.goalsDone ?? 0,
      goal: tw?.goal && grid ? { id: tw.goal.id, remaining: goalRemaining(tw.goal, grid), stamps: tw.goal.stamps.length } : null,
      waterSettled: tw?.sim ? tw.sim.settled() : null,
      antsAlive: ants.length, openTarget: Math.round(ants.length * S.cellsPerAnt), open: T ? T.openCount() : 0,
      foodOnGround: tw ? tw.food.reduce((s, p) => s + p.n, 0) : 0, foodStored: tw?.stack?.n ?? 0,
      bugs: tw?.bugs.length ?? 0, bugHp: tw?.bugs[0]?.fighter ? +tw.bugs[0].fighter.hp.toFixed(1) : 0, antDeaths: tw?.cnt.antDeaths ?? 0, bugKills: tw?.cnt.bugKills ?? 0, bugAte: tw?.cnt.bugAte ?? 0, bugLeft: tw?.cnt.bugLeft ?? 0, corpses: tw?.corpses.length ?? 0, alerted: ants.filter((n) => (n.alert ?? 0) > 0).length,
      foragers: ants.filter((n) => n.forager).length, diggers: ants.filter((n) => n.digger).length,
      picked: dbg.picked, stored: dbg.stored,
      // life cycle (food -> queen -> egg -> nursery -> baby -> adult)
      foodDropped: tw?.cnt.dropped ?? 0, carriedFood: ants.filter((n) => n.food).length,
      fedQueen: tw?.cnt.fedQueen ?? 0, eaten: tw?.cnt.eaten ?? 0, eggsLaid: tw?.cnt.eggsLaid ?? 0,
      eggsAtQueen: tw?.queen.eggs ?? 0, eggsCarried: ants.filter((n) => n.egg).length, eggsNursery: tw?.nursery?.eggs.length ?? 0,
      hatched: tw?.cnt.hatched ?? 0, babies: ants.filter((n) => n.baby).length, born: tw?.cnt.born ?? 0, // born = babies that grew up
      queenGoal: tw?.qGoal ? tw.qGoal.pt.map((v) => Math.round(v)) : null, deepRow: tw && tw.digging ? (chooseFloor(tw, ants, [], true)?.row ?? -1) : -1,
      queenSize: +(ants.find((n) => n.ant.queen)?.ant.grow ?? 0).toFixed(3), fedQueen2: tw?.cnt.fedQueen ?? 0,
      queenMoves: tw?.queenMoves ?? 0,queenRow: tw && ants.some((n) => n.ant.queen) ? (queenCell(tw, ants)?.row ?? -1) : -1,
      maxAnts: S.maxAnts, nurses: ants.filter((n) => n.nurse).length, queenMode: tw?.queen.mode ?? '',
    }
  }
  /** the ants dig the nest from the founding room: the nest changes only through their work */
  const digFromStart = () => {
    if (!nest) build()
    S.view = 'one'
    S.follow = false
    S.growth = nest ? digStartOf(nest) : 0.07
    S.digOn = true
    digTW = null
    // (the build above may already have used the saved nest)
    savedTiles = farm?.save ?? null
    savedAnts = farm?.save?.ants ?? null
    antCache.clear()
    lastKey = '' // rebuild at once
  }
  ;(dbg as unknown as { digFromStart: () => void; S: typeof S; report: typeof report }).digFromStart = digFromStart
  ;(dbg as unknown as { S: typeof S }).S = S
  ;(dbg as unknown as { report: typeof report }).report = report
  ;(dbg as unknown as { sendBeetle: () => void }).sendBeetle = () => { if (digTW) digTW.pendingBugs++ } // (tests)
  ;(dbg as unknown as { callQueen: () => void }).callQueen = () => { firstWanted = true } // (tests: the queen comes in)
  ;(dbg as unknown as { floor: (half?: number) => unknown }).floor = (half = NARROW_HALF) => { // (tests: where would a nursery go?)
    const a = anims[0], tw = a?.tw
    if (!a || !tw) return null
    const others = tw.stack && !tw.stack.bad ? [tw.stack] : []
    const T = tw.tiles, r = reachOf(tw)
    const runs: unknown[] = []
    for (let y = T.skyRows + 9; y < T.rows - 1; y++) for (let x = 0; x < T.cols;) {
      if (!floorCell(T, x, y, FLOOR_UP)) { x++; continue }
      let x1 = x
      while (x1 + 1 < T.cols && floorCell(T, x1 + 1, y, FLOOR_UP)) x1++
      runs.push({ y, x, x1, reach: r.set.has(y * T.cols + ((x + x1) >> 1)) })
      x = x1 + 1
    }
    return { chosen: chooseFloor(tw, a.ants, others, false, half), runs, reachSize: r.set.size }
  }
  // more test helpers: the live dig world + its adapter (ask the world what the brain would be told)
  /** a pile of food on the ground at world x (random if missing), n units (the `foodPile` knob if missing) */
  const dropFood = (x?: number, n?: number) => {
    const tw = digTW
    if (!tw) return null
    const px = x ?? tw.tiles.cols * tw.tiles.cw * (0.1 + 0.8 * Math.random())
    const p = dropFoodAt(tw, px, Math.max(1, Math.round(n ?? S.foodPile)))
    return { x: p.x, n: p.n }
  }
  ;(dbg as unknown as { dropFood: typeof dropFood }).dropFood = dropFood
  // test helpers: set a knob, and a "fast" setting so the whole life cycle shows in minutes (testing only)
  const setKnob = (key: string, value: unknown) => { (S as unknown as Record<string, unknown>)[key] = value; return value }
  ;(dbg as unknown as { set: typeof setKnob }).set = setKnob
  ;(dbg as unknown as { fast: () => void }).fast = () => { S.hatchTime = 6; S.growTime = 8; S.layTime = 2; S.pickTime = 0.6; S.digTime = 4 }
  ;(dbg as unknown as { tw: () => TW | null; world: () => NestWorld | null }).tw = () => anims[0]?.tw ?? null
  ;(dbg as unknown as { world: () => NestWorld | null }).world = () => anims[0]?.world ?? null
  /** test: copy the repainted still picture, rebuild it fully, compare pixel by pixel */
  const compare = () => {
    const a0 = anims[0]
    if (!a0?.tw?.digging) return { error: 'not in dig mode' }
    const pend = a0.tw.tiles.takeDirty()
    a0.repaint?.(pend)
    const w = stat.width, h = stat.height
    const old = document.createElement('canvas')
    old.width = w
    old.height = h
    const oc = old.getContext('2d', { willReadFrequently: true })!
    oc.drawImage(stat, 0, 0)
    const lettersOld = a0.cellCh.filter(Boolean).length
    const t0 = performance.now()
    build()
    const fullMs = performance.now() - t0
    const A = oc.getImageData(0, 0, w, h).data
    const B = sctx.getImageData(0, 0, w, h).data
    const samples: number[][] = []
    let over1 = 0 // differences of more than 1 level (1 level can come from the GPU canvas, not from the repaint)
    let different = 0, x0 = w, y0 = h, x1 = -1, y1 = -1, maxD = 0
    for (let i = 0; i < A.length; i += 4) {
      const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]), Math.abs(A[i + 3] - B[i + 3]))
      if (!d) continue
      different++
      if (d > 1) over1++
      if (samples.length < 40) samples.push([(i / 4) % w, ((i / 4) / w) | 0, A[i], A[i + 1], A[i + 2], A[i + 3], B[i], B[i + 1], B[i + 2], B[i + 3]])
      maxD = Math.max(maxD, d)
      const px = (i / 4) % w, py = ((i / 4) / w) | 0
      if (px < x0) x0 = px
      if (px > x1) x1 = px
      if (py < y0) y0 = py
      if (py > y1) y1 = py
    }
    const lettersNew = anims[0].cellCh.filter(Boolean).length
    let cellsDiff = 0
    const oldCh = a0.cellCh, newCh = anims[0].cellCh
    for (let i = 0; i < newCh.length; i++) if (oldCh[i] !== newCh[i]) cellsDiff++
    return { total: w * h, different, differentOver1: over1, maxDiffRect: different ? [x0, y0, x1, y1] : null, maxChannelDiff: maxD, samples, lettersRepainted: lettersOld, lettersFull: lettersNew, cellsDiff, fullMs: +fullMs.toFixed(1), repaints: rp.n, avgMs: +(rp.sum / Math.max(1, rp.n)).toFixed(2), maxMs: +rp.max.toFixed(2) }
  }
  ;(dbg as unknown as { compare: typeof compare; rp: typeof rp }).compare = compare
  ;(dbg as unknown as { rp: typeof rp }).rp = rp
  resize()
  raf = requestAnimationFrame(loop)

  return {
    stop: () => {
      cancelAnimationFrame(raf)
      canvas.removeEventListener('dblclick', onDbl)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    },
    overview: () => { S.view = 'one'; S.growth = 1; S.follow = false },
    zoomView: () => { S.view = 'zoom'; S.growth = 1; if (S.zoom < 2) S.zoom = 4 },
    followAnt: () => { S.view = 'zoom'; S.growth = 1; S.follow = true; if (S.zoom < 2) S.zoom = 4 },
    newNest: () => { S.seed = 1 + Math.floor(Math.random() * 99998) },
    digFromStart,
    dropFood: () => { dropFood() },
    /** studio: a second queen (red colony) */
    rivalQueen: () => { if (digTW) { firstWanted = true; rivalWanted = true } },
    /** food at a spot along the ground (0..1 of the width); false if the dig world is not ready yet */
    /** studio: a beetle comes to eat the food stack (needs the dig mode); false if the dig world is not ready */
    sendBeetle: () => { const tw = digTW; if (!tw) return false; tw.pendingBugs++; return true },
    dropFoodFrac: (f: number, n = 1) => { const tw = digTW; return tw ? !!dropFood(tw.tiles.cols * tw.tiles.cw * Math.max(0.05, Math.min(0.95, f)), n) : false },
    /** the farm is not on screen: the colony keeps living (no drawing), so it is still there when the room opens again */
    setIdle: (on: boolean) => { idle = on },
    /** the farm: everything needed to go on after a page reload (null = not ready yet) */
    save,
    /** the farm: news for the screens that watch / take them over (mirror) */
    takeDelta,
    applyDelta,
    /** the farm: `sec` seconds without a picture (also builds the nest while its canvas was never on screen) */
    live: (sec: number) => {
      if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize()
      if (!W || !H) return
      if (!anims.length || !digTW) maybeBuild(performance.now() / 1000)
      for (let i = 0; i < Math.max(1, Math.round((sec * speedMul) / 0.05)); i++) for (const a of anims) { tickDig(a, 0.05); for (const na of a.ants) stepAnt(a, na, 0.05) }
    },
    /** the numbers for the tests / the farm view (food on the ground, in the store, ants, babies ...) */
    report,
    /** one egg next to the queen (the nurses carry it to the nursery like a laid one); false if there is no queen yet / an egg waits already */
    eggAtQueen: (red = false) => {
      const a = anims[0], tw = red ? a?.tw?.rival : a?.tw
      const own = a && tw ? antsOf(tw, a.ants) : []
      const q = own.find((n) => n.ant.queen)
      if (!a || !tw || !q || tw.queen.eggs > 0 || tw.queen.mode) return false
      // surfaceStart: she walks into the first room first (an egg beside her would keep her where she is)
      if (S.surfaceStart) { const qc = queenCell(tw, own); if (!qc || qc.row < tw.tiles.skyRows + 3) return false }
      const bl = S.antSize * a.u * q.ant.m.size
      const p = q.surf.at(q.ant.x - q.dir * bl * 0.9)
      tw.queen.eggs++
      tw.cnt.eggsLaid++
      tw.queen.egg = [p.x, p.y]
      return true
    },
    /** surfaceStart: the queen comes in now (then the workers) */
    callQueen: () => { firstWanted = true },
    /** a second queen: she comes in at the other end and founds the red colony, the enemy of the first */
    callRival: () => { rivalWanted = true },
    hasRival: () => !!digTW?.rival,
    /** marketing reel: the running nest (camera, ants, world), a fresh start, the colony living without drawing */
    reel: {
      /** a way through the open space for the camera (surface cells) */
      path: (from: [number, number], to: [number, number]) => (anims[0]?.tw ? findPath(anims[0].tw.pg, from, to) : null),
      anim: () => anims[0],
      /** the living ants alone (clear background), as a camera at (vx, vy) with zoom z sees them */
      ants: (g: CanvasRenderingContext2D, v: { x: number; y: number; z: number }, t: number, dt: number) => {
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.clearRect(0, 0, g.canvas.width, g.canvas.height)
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        g.font = `${S.fontSize}px ${font}`
        g.textBaseline = 'top'
        const a = anims[0]
        if (a) drawAnts(g, { ...a, vx: v.x, vy: v.y, z: v.z }, t, dt)
      },
      restart: () => { digTW = null; antCache.clear(); lastKey = '' },
      /** marketing reel: the workers dig the FULL nest themselves (growth g): they get it as a plan and dig at
       *  every end of it at once; nothing opens without an ant biting it */
      digPlan: (g: number) => {
        const a = anims[0], tw = a?.tw
        if (!a || !tw || !nest) return
        const full = tilesOf(nest, g, a.w, H).tiles, T = tw.tiles
        const plan = new Uint8Array(T.open.length)
        for (let i = 0; i < plan.length; i++) {
          if (!full.open[i] || T.open[i] || Math.floor(i / T.cols) < T.skyRows) continue
          plan[i] = 1
          T.stone[i] = 0
          tw.crys[i] = 0
        }
        tw.plan = { cells: plan, total: plan.reduce((n, v) => n + v, 0), left: 0, faces: [], t: -1e9 }
      },
      /** how far the plan is dug (0..1) and the box around everything open under the ground (nest px) */
      dug: () => {
        const tw = anims[0]?.tw
        if (!tw?.plan) return null
        const T = tw.tiles
        let left = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1
        for (let i = T.skyRows * T.cols; i < T.open.length; i++) {
          if (tw.plan.cells[i] && !T.open[i]) left++
          if (!T.open[i] || T.water[i]) continue
          const x = i % T.cols, y = (i - x) / T.cols
          if (tw.plan.cells[i] || y < T.skyRows + 14) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
        }
        return { p: 1 - left / Math.max(1, tw.plan.total), x0: x0 * T.cw, x1: (x1 + 1) * T.cw, y0: y0 * T.lh, y1: (y1 + 1) * T.lh }
      },
      /** the middle of the start room (nest px) */
      startRoom: () => {
        const a = anims[0]
        if (!a?.tw || !nest) return null
        const T = a.tw.tiles, r = shallowStart(nest, Math.min(T.cols * T.cw, T.rows * T.lh) / 100).rooms[0]
        return { x: r.cx, y: r.cy, top: nest.top }
      },
      /** one more worker, somewhere in the open nest */
      addAnt: () => {
        const a = anims[0], tw = a?.tw
        if (!a || !tw || !a.hold || !a.world) return
        const sp = a.world.idleSpot()
        const spot = sp && a.hold.wall.near(sp[0], sp[1])
        if (!spot) return
        const k = tw.antSeq++
        const ant = new AntV2()
        const dir: 1 | -1 = hash(k, 6) < 0.5 ? 1 : -1
        ant.place(0, 0, dir > 0 ? 0 : Math.PI, (S.antSize * a.u) / antV2Length())
        const na: NestAnt = { ant, surf: new WallLine(spot, 0), target: 0, dir, wait: hash(k, 7), home: null, route: null, trip: 0.3 + hash(k, 8) * 2, anchor: 0, px: 0, py: 0, rh: hash(k, 11) }
        roleFlags(na, true)
        a.ants.push(na)
      },
      /** the colony lives `sec` seconds, without drawing (fast) */
      sim: (sec: number) => {
        if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize()
        maybeBuild(0)
        for (let i = 0; i < Math.round(sec / 0.05); i++) for (const a of anims) { tickDig(a, 0.05); for (const na of a.ants) stepAnt(a, na, 0.05) }
        return report()
      },
    },
    setSpeed: (m: number) => { speedMul = Math.max(0.1, Math.min(4, m)) },
    play: () => {
      S.view = 'one'
      S.growth = 0
      playing = true
    },
  }
}
