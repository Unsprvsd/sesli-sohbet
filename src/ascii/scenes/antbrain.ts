// ANT BRAIN - what the nest's ants DO, kept apart from how the nest LOOKS.
// Nothing here draws. The brain knows the map ONLY through `NestWorld` (below): how far a point is from the
// nearest wall, which way is "away from the wall", a way from one spot to another (path), places to stand
// (idleSpot, entrance), the dig front (face) and removing one soil cell (dig). So the nest can change
// while the ants live in it (it is dug cell by cell); the brain never sees rooms or tunnels.
// The ants' bodies (walking legs, grooming pose) are `AntV2` in antv2.ts.
//
// What it does: wander around a spot, clean itself (groom), go to a mate nearby and touch antennae
// (meet / greet), and every so often walk to another spot of the nest. Diggers scratch the soil at the
// dig front, take a pellet in the mouth, carry it to the entrance and put it down. Foragers walk to a
// food pile on the ground, pick up one unit, carry it to the store room and put it on the stack.
// Nurses (the life cycle): an egg waits at the queen -> carry it to the nursery; else the queen is hungry ->
// take one unit from the stack and feed her. The queen eats / lays (the nest owns her timers and tells her
// brain with `queenAct()`; she stands still and shows the eating pose). Eggs hatch into BABIES (small, slow,
// paler): a hungry baby walks to the stack and eats one unit, then grows from 0.45 to 1 over `growTime`
// seconds and becomes an adult (`baby` turns false, the nest gives it a role). Babies never dig / carry.

import { ANTV2, AntV2, antV2Length } from './antv2'

/** the nest as the brain sees it */
export interface NestWorld {
  u: number // 1 % of the nest (px): the size unit of everything
  gr: number // grid step of the distance field (px)
  dist(x: number, y: number): number // distance to the nearest soil (0 inside soil)
  dir(x: number, y: number): [number, number] // unit vector away from the nearest wall (into the open space)
  ants: BrainAnt[]
  /** a way over the walls from one point to another (world px), or null. Only a SKELETON of surface cell
   *  centres: the brain smooths it and sticks it to the wall with dist / dir. */
  path(from: [number, number], to: [number, number]): [number, number][] | null
  /** a random spot (px) where an ant can stand, optionally within `radius` px of `near`; null if none */
  idleSpot(near?: [number, number], radius?: number): [number, number] | null
  /** the standing spot at the entrance (the way out to the ground); pellets are put down here */
  entrance(): [number, number]
  digOn: boolean // the ants dig the nest
  /** the dig front: a standing spot next to the soil the colony digs now; null = nothing to dig */
  face(): [number, number] | null
  /** remove the best soil cell of the current goal within `reach` px of (x, y) (the ant's mouth); true if one was removed */
  dig(x: number, y: number, reach: number): boolean
  /** an ant put a pellet down at the entrance (the mound grows) */
  drop(): void
  /** a reachable spot (px) on the ground next to the nearest food pile; null if there is no food */
  foodSpot(): [number, number] | null
  /** remove ONE unit of food from a pile within `reach` px of (x, y); true if one was taken */
  takeFood(x: number, y: number, reach: number): boolean
  /** a reachable floor spot (px) next to the food stack; null if there is no place yet */
  storeSpot(): [number, number] | null
  /** an ant put one unit of food on the stack */
  storeFood(): void
  // ---- life cycle (v2.2) ----
  /** nurse: a reachable surface spot next to the QUEEN, null if she is not reachable */
  queenSpot(): [number, number] | null
  /** is the queen waiting for food? A true answer RESERVES the job for the asking nurse until feedQueen() / cancelFeed() */
  queenWants(): boolean
  /** the nurse could not finish: undo the reservation */
  cancelFeed(): void
  /** remove ONE unit from the food stack within `reach` px of (x, y); true if taken (nurses and babies) */
  takeStored(x: number, y: number, reach: number): boolean
  /** how many units lie on the stack now (a baby only walks there when this is above 0) */
  stackCount(): number
  /** a unit reached the queen: she eats, then lays an egg (the nest owns the timers and the egg) */
  feedQueen(): void
  /** what the queen is doing now: '' nothing, 'eat' (groom pose), 'lay' (short stand-still). The nest owns the timers. */
  queenAct(): '' | 'eat' | 'lay'
  /** a floor spot (px) the queen should walk to (a deeper room), null = she stays where she is */
  queenHome(): [number, number] | null
  /** is an egg waiting next to the queen? A true answer RESERVES it for the asking nurse until takeEgg() / cancelEgg() */
  eggWaiting(): boolean
  cancelEgg(): void
  /** pick the waiting egg up (within `reach` px of (x, y)); true if taken */
  takeEgg(x: number, y: number, reach: number): boolean
  /** a reachable floor spot (px) next to the nursery clutch (chosen when needed); null if none */
  nurserySpot(): [number, number] | null
  /** the carried egg is put into the nursery (starts its hatch timer) */
  placeEgg(): void
  /** optional: a baby finished growing (`na.baby` is now false); the nest gives it a role */
  grown?(na: BrainAnt): void
}

/** the numbers the brain reads (the studio knobs) */
export interface BrainParams {
  antSize: number
  antSpeed: number
  routesOn: boolean
  routeSpeed: number // walking a route is this much faster than wandering
  idleMin: number // seconds an ant stays at a spot before the next trip
  idleMax: number
  idleGroom: number // chance, each time an idle ant decides what to do next, that it cleans itself
  idleMeet: number // ... that it goes to a mate nearby and touches antennae
  digTime: number // seconds one pellet takes to dig out (about)
  cellsPerBite: number // soil cells one pellet is made of
  foragers: number // fraction of the ants that fetch food (the nest sets the roles; the brain only reads them)
  pickTime: number // seconds an ant needs to pick up one unit of food (also an egg)
  nurses: number // fraction of the ants that carry food to the queen and eggs to the nursery (the nest sets the roles)
  layTime: number // seconds the queen eats before she lays (the nest owns this timer; informational)
  eatTime: number // seconds a baby needs to eat one unit at the stack
  growTime: number // seconds a fed baby needs to grow up
}

/** counters for tests (nothing depends on them) */
export const newStats = () => ({
  planned: 0, failed: 0, arrived: 0, bites: 0, dug: 0, delivered: 0, picked: 0, stored: 0, fedQueen: 0, eggsPicked: 0, eggsPlaced: 0, eaten: 0, born: 0, maxJump: 0, maxGap: 0, pts: 0, air: 0, soil: 0,
  soilBy: {} as Record<string, number>, acts: { groom: 0, meet: 0, touch: 0 }, why: {} as Record<string, number>, fails: [] as Record<string, unknown>[],
})
export type BrainStats = ReturnType<typeof newStats>

/** distance + direction to the wall: all a wall line needs */
export interface FieldLike {
  dist(x: number, y: number): number
  dir(x: number, y: number): [number, number]
}

/** a line the ants stand on; s = distance along it */
export interface Surf {
  extend(s0: number, s1: number): void
  at(s: number): { x: number; y: number; tx: number; ty: number; ux: number; uy: number }
}

/** the wall surface an ant walks on: a line just inside the open space, traced as it goes
 *  (floor -> wall -> ceiling -> into a corridor ...). s = distance along it. */
export class Surface implements Surf {
  pts: { x: number; y: number; s: number }[] = []
  constructor(private F: FieldLike, x: number, y: number, private s0: number, private ds: number, s00 = 0) {
    const [px, py] = this.snap(x, y)
    this.pts.push({ x: px, y: py, s: s00 })
  }
  private snap(x: number, y: number): [number, number] {
    for (let k = 0; k < 5; k++) {
      const d = this.F.dist(x, y)
      const [gx, gy] = this.F.dir(x, y)
      x += gx * (this.s0 - d)
      y += gy * (this.s0 - d)
    }
    return [x, y]
  }
  private next(p: { x: number; y: number; s: number }, dir: 1 | -1) {
    const [gx, gy] = this.F.dir(p.x, p.y)
    const [qx, qy] = this.snap(p.x - gy * dir * this.ds, p.y + gx * dir * this.ds)
    return { x: qx, y: qy, s: p.s + dir * Math.max(this.ds * 0.3, Math.hypot(qx - p.x, qy - p.y)) }
  }
  /** make sure the line is traced from s0 to s1; forget far parts */
  extend(s0: number, s1: number) {
    let n = 0
    while (this.pts[this.pts.length - 1].s < s1 && n++ < 400) this.pts.push(this.next(this.pts[this.pts.length - 1], 1))
    n = 0
    while (this.pts[0].s > s0 && n++ < 400) this.pts.unshift(this.next(this.pts[0], -1))
    const lo = s0 - (s1 - s0), hi = s1 + (s1 - s0)
    while (this.pts.length > 2 && this.pts[1].s < lo) this.pts.shift()
    while (this.pts.length > 2 && this.pts[this.pts.length - 2].s > hi) this.pts.pop()
  }
  /** point, direction along it and "up" (away from the wall) at s */
  at(s: number) {
    const P = this.pts
    let lo = 0, hi = P.length - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m }
    const a = P[lo], b = P[Math.max(hi, lo + 1)] ?? a
    const l = Math.max(1e-6, b.s - a.s)
    const t = (s - a.s) / l
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t
    let tx = b.x - a.x, ty = b.y - a.y
    const tl = Math.hypot(tx, ty) || 1
    tx /= tl
    ty /= tl
    const [ux, uy] = this.F.dir(x, y)
    return { x, y, tx, ty, ux, uy }
  }
}

/** a planned route as a wall line; s grows along the walking direction, starting at s00 */
export class RouteSurf implements Surf {
  pts: { x: number; y: number; s: number }[] = []
  end: number
  constructor(private F: FieldLike, line: [number, number][], s00: number) {
    let s = s00
    for (const [x, y] of line) {
      const l = this.pts[this.pts.length - 1]
      if (l) {
        const d = Math.hypot(x - l.x, y - l.y)
        if (d < 1e-3) continue
        s += d
      }
      this.pts.push({ x, y, s })
    }
    this.end = s
  }
  extend() {}
  at(s: number) {
    const P = this.pts
    const ss = Math.min(this.end, Math.max(P[0].s, s))
    let lo = 0, hi = P.length - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= ss) lo = m; else hi = m }
    const a = P[lo], b = P[Math.max(hi, lo + 1)] ?? a
    const t = (ss - a.s) / Math.max(1e-6, b.s - a.s)
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t
    let tx = b.x - a.x, ty = b.y - a.y
    const tl = Math.hypot(tx, ty) || 1
    tx /= tl
    ty /= tl
    const [ux, uy] = this.F.dir(x, y)
    return { x, y, tx, ty, ux, uy }
  }
}

/** one ant's state: its body, the wall line it stands on and what it is doing */
export type BrainAnt = {
  ant: AntV2; surf: Surf; target: number; dir: 1 | -1; wait: number; home: [number, number] | null // home = the queen's stretch of floor
  route: RouteSurf | null
  trip: number // seconds until the next trip
  anchor: number // idle: it wanders around this spot on its surface
  act?: '' | 'groom' | 'meet' | 'greet' | 'dig' | 'pick' | 'pickEgg' | 'eat' | 'feed' | 'lay' // idle things: clean itself / go to a mate and touch antennae / being greeted / digging / picking up / baby eats / queen eats or lays
  actT?: number // seconds left of it
  partner?: BrainAnt | null
  touch?: boolean // meet: close enough, antennae touching
  digger?: boolean // this ant takes part in digging (the others only idle)
  forager?: boolean // this ant fetches food (never digs)
  nurse?: boolean // this ant carries food to the queen and eggs to the nursery
  baby?: boolean // a young ant: small, slow, eats at the stack and grows; never digs / carries
  fed?: boolean // baby: has eaten (it grows now)
  egg?: boolean // holds an egg
  grow?: number // body scale 0.45 (new baby) .. 1 (grown); the brain sets it for babies
  growT?: number // baby: seconds it has been growing
  atStore?: boolean // baby: waits near the stack
  poll?: number // nurse / baby: seconds until it looks for work again
  food?: boolean // holds one unit of food in its jaws
  carry?: boolean // holds a pellet of soil in its jaws
  job?: Job // what the current route is for
  digCells?: number // dig act: cells removed so far
  digMiss?: number // dig act: misses in a row
  digNext?: number // dig act: seconds until the next bite
  px: number; py: number // last world position (to spot jumps while testing)
  routeT?: number // seconds on the current route (a watchdog ends a route that takes far too long)
  routeLen?: number // its length at the start
}

/** what the current route is for: to the dig front / soil out to the entrance / to a food pile / food to the store */
type Job = '' | 'toFace' | 'haul' | 'toFood' | 'toStore' | 'toStoreTake' | 'toQueen' | 'toEgg' | 'toNursery' | 'toEat' | 'toHome'

/** the ant's one role; an ant with several role flags (or none) does none of them */
function roleOf(na: BrainAnt): 'baby' | 'digger' | 'forager' | 'nurse' | '' {
  if (na.baby) return 'baby'
  const n = (na.digger ? 1 : 0) + (na.forager ? 1 : 0) + (na.nurse ? 1 : 0)
  if (n !== 1) return ''
  return na.digger ? 'digger' : na.forager ? 'forager' : 'nurse'
}

/** the spot at the mouth, 0.8 body lengths ahead (a baby is smaller) */
function headOf(na: BrainAnt, bodyL: number) {
  const sign = Math.cos(na.ant.heading) >= 0 ? 1 : -1
  return na.surf.at(na.ant.x + sign * bodyL * 0.8 * na.ant.grow)
}

/** a skeleton from NestWorld.path (surface cell centres) -> a smooth line on the wall: points about 0.4 u apart,
 *  each one stuck to the wall; null (with the reason counted in st.why) if two neighbours end up too far apart */
export function routeFromSkeleton(w: NestWorld, skeleton: [number, number][], st: BrainStats): [number, number][] | null {
  const u = w.u, s0 = 0.4 * w.gr, ds = 0.4 * u
  // stick = move along "away from the wall" until the wall is s0 away (5 rounds)
  const stick = (p: [number, number]): [number, number] => {
    let [x, y] = p
    for (let k = 0; k < 5; k++) {
      const d = w.dist(x, y), [gx, gy] = w.dir(x, y)
      x += gx * (s0 - d)
      y += gy * (s0 - d)
    }
    return [x, y]
  }
  const fail = (why: string) => { st.why[why] = (st.why[why] ?? 0) + 1; return null }
  if (skeleton.length < 1) return fail('empty skeleton')
  // 1. more points: about ds apart
  let line: [number, number][] = [skeleton[0]]
  for (let i = 1; i < skeleton.length; i++) {
    const a = skeleton[i - 1], b = skeleton[i]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (d < 1e-6) continue
    const n = Math.max(1, Math.ceil(d / ds))
    for (let k = 1; k <= n; k++) line.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n])
  }
  // 2. stick to the wall, smooth a little (3-point average), stick again
  line = line.map(stick)
  if (line.length > 2) {
    const sm = line.map((p, i) => (i === 0 || i === line.length - 1 ? p : [(line[i - 1][0] + p[0] + line[i + 1][0]) / 3, (line[i - 1][1] + p[1] + line[i + 1][1]) / 3] as [number, number]))
    line = sm.map(stick)
  }
  // 3. a big jump = a bad route
  for (let i = 1; i < line.length; i++) {
    const d = Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])
    if (d > 8 * u) {
      if (st.fails.length < 40) st.fails.push({ jump: +d.toFixed(1), from: line[i - 1].map((v) => +v.toFixed(1)), to: line[i].map((v) => +v.toFixed(1)) })
      return fail('jump')
    }
    st.maxGap = Math.max(st.maxGap, d)
  }
  for (const [x, y] of line) {
    const d = w.dist(x, y)
    st.pts++
    if (d > 2.5 * w.gr) st.air++ // not on a wall
    if (d < 1e-3) { st.soil++; st.soilBy.route = (st.soilBy.route ?? 0) + 1 } // inside the soil
  }
  return line
}

/** plan a walk from where the ant stands to `to`: a line along the wall, or null */
function planTo(w: NestWorld, na: BrainAnt, to: [number, number], st: BrainStats): [number, number][] | null {
  const cur = na.surf.at(na.ant.x)
  const p = w.path([cur.x, cur.y], to)
  if (!p || !p.length) { st.why['no path'] = (st.why['no path'] ?? 0) + 1; return null }
  return routeFromSkeleton(w, [[cur.x, cur.y], ...p], st)
}

/** start walking `line` (what it is for: job) */
function startRoute(w: NestWorld, na: BrainAnt, line: [number, number][], job: Job, st: BrainStats) {
  na.act = ''
  na.partner = null
  na.touch = false
  na.route = new RouteSurf(w, line, na.ant.x)
  na.routeT = 0
  na.routeLen = undefined
  na.px = 0
  na.surf = na.route
  na.job = job
  st.planned++
}

/** one step of one ant (dt seconds): walks its route, or idles: wander around its spot, clean itself,
 *  greet a mate; every `idleMin..idleMax` seconds it plans a trip to another spot. Diggers dig at the
 *  dig front and carry pellets to the entrance. Moves the ant's BODY (AntV2) along its wall line; does not draw. */
export function stepBrain(w: NestWorld, na: BrainAnt, dt: number, P: BrainParams, st: BrainStats) {
  const Heff = (P.antSize * w.u) / antV2Length()
  const bodyL = P.antSize * w.u
  const ant = na.ant
  // a baby grows (only after it has eaten): smooth 0.45 -> 1, then it is an adult
  if (na.baby) {
    if (na.fed) {
      na.growT = (na.growT ?? 0) + dt
      const k = Math.min(1, na.growT / Math.max(0.01, P.growTime))
      ant.grow = 0.45 + 0.55 * k * k * (3 - 2 * k)
      if (k >= 1) {
        ant.grow = 1
        na.baby = false
        na.fed = false
        na.atStore = false
        na.trip = 1 + Math.random() * 3
        st.born++
        w.grown?.(na)
      }
    } else ant.grow = 0.45
    na.grow = ant.grow
  }
  na.surf.extend(ant.x - bodyL * 3, ant.x + bodyL * 3)
  // idle poses ease in and out (eating = the groom pose, picking things up = the dig pose)
  ant.groom += ((na.act === 'groom' || na.act === 'feed' || na.act === 'eat' ? 1 : 0) - ant.groom) * Math.min(1, dt * 5)
  ant.dig += ((na.act === 'dig' || na.act === 'pick' || na.act === 'pickEgg' ? 1 : 0) - ant.dig) * Math.min(1, dt * 6)
  ant.chat += ((na.act === 'greet' || (na.act === 'meet' && na.touch) ? 1 : 0) - ant.chat) * Math.min(1, dt * 4)
  if (na.route) {
    // walking a planned route; at its end the ant gets a normal wall line again
    const rt = na.route
    const spd = P.antSpeed * P.routeSpeed * ant.m.speed
    na.routeT = (na.routeT ?? 0) + dt
    if (na.routeLen === undefined) na.routeLen = Math.abs(rt.end - ant.x)
    let done = ant.walkTo(dt, Heff, rt.end, 0, spd, bodyL * 0.3)
    // safety: an ant that is close enough along the line counts as arrived (the sideways drift of the body must not
    // keep it walking forever), and a route that takes far too long is ended where the ant is. Otherwise a job
    // (and its reservation at the world) could hang for ever.
    if (!done && Math.abs(rt.end - ant.x) < bodyL * 0.5) done = true
    if (!done && na.routeT > 6 + (3 * na.routeLen) / Math.max(1, spd)) { done = true; st.why['route timeout'] = (st.why['route timeout'] ?? 0) + 1 }
    const q = rt.at(ant.x)
    if (dt > 0 && na.px) st.maxJump = Math.max(st.maxJump, Math.hypot(q.x - na.px, q.y - na.py))
    na.px = q.x
    na.py = q.y
    if (done) {
      na.surf = new Surface(w, q.x, q.y, w.gr * 0.4, w.u * 0.4, ant.x)
      na.route = null
      na.routeT = 0
      na.routeLen = undefined
      na.trip = P.idleMin + Math.random() * Math.max(0, P.idleMax - P.idleMin)
      na.target = ant.x
      na.anchor = ant.x
      na.wait = Math.random() * 1.5
      st.arrived++
      if (na.job === 'toFace') {
        // at the dig front: start scratching (nobody pulls the ant away meanwhile)
        na.act = 'dig'
        na.actT = P.digTime * 3 // time-out
        na.digCells = 0
        na.digMiss = 0
        na.digNext = P.digTime / Math.max(1, P.cellsPerBite)
        na.trip = 1e9
        na.wait = 0
      } else if (na.job === 'haul') {
        // at the entrance: put the pellet down
        na.carry = false
        w.drop()
        st.delivered++
        na.trip = 0.5 + Math.random() * 1.5
      } else if (na.job === 'toStoreTake') {
        // nurse at the stack: take one unit
        na.act = 'pick'
        na.actT = P.pickTime
        na.trip = 1e9
        na.wait = 0
      } else if (na.job === 'toQueen') {
        // nurse at the queen: she eats (the nest runs her timer and lays the egg)
        na.food = false
        w.feedQueen()
        st.fedQueen++
        na.poll = 0.5 + Math.random() * 0.5
      } else if (na.job === 'toEgg') {
        // nurse at the queen: pick the egg up (dig pose)
        na.act = 'pickEgg'
        na.actT = P.pickTime
        na.trip = 1e9
        na.wait = 0
      } else if (na.job === 'toNursery') {
        // nurse at the nursery: put the egg down
        na.egg = false
        w.placeEgg()
        st.eggsPlaced++
        na.poll = 0.5 + Math.random() * 0.5
      } else if (na.job === 'toEat') {
        // baby at the stack: eat if there is food, else wait here and ask again
        if (w.stackCount() > 0) {
          na.act = 'eat'
          na.actT = P.eatTime
          na.trip = 1e9
          na.wait = 0
        } else na.atStore = true
        na.poll = 2
      } else if (na.job === 'toHome') {
        // the queen reached her new room: her stretch of floor is now around this spot (same width as before, but not wider than 5 body lengths)
        const half = Math.min(na.home ? (na.home[1] - na.home[0]) / 2 : 5 * bodyL, 5 * bodyL)
        na.home = [ant.x - half, ant.x + half]
        na.wait = 1 + Math.random() * 2
      } else if (na.job === 'toFood') {
        // at the food pile: grab with the front legs (same pose as digging)
        na.act = 'pick'
        na.actT = P.pickTime
        na.trip = 1e9
        na.wait = 0
      } else if (na.job === 'toStore') {
        // at the store: put the unit on the stack, short pause, then fetch the next one
        na.food = false
        w.storeFood()
        st.stored++
        na.trip = 0.5 + Math.random() * 1.0
      }
      if (na.baby) na.trip = 1e9 // a baby makes no trips of its own
      na.job = ''
    }
    return
  }
  if (na.home) {
    // the queen: while the nest says she eats / lays she stands still (eating = the groom pose)
    const qa = w.queenAct()
    if (qa) {
      na.act = qa === 'eat' ? 'feed' : 'lay'
      na.partner = null
      na.touch = false
      ant.rest(dt, Heff)
      return
    }
    if (na.act === 'feed' || na.act === 'lay') na.act = ''
    // the nest says a deeper room is ready: walk there (looked at every 2 s; slow like everything she does)
    na.poll = (na.poll ?? 0) - dt
    if (na.poll <= 0) {
      na.poll = 2
      const to = w.queenHome()
      if (to) {
        const line = planTo(w, na, to, st)
        if (line && line.length > 1) { startRoute(w, na, line, 'toHome', st); return }
        na.poll = 5 // no way there now: try again later (the nest gives up after a while)
      }
    }
  }
  const role = roleOf(na)
  if (na.baby) na.trip = 1e9
  if (!na.home && P.routesOn) {
    na.trip -= dt
    na.poll = (na.poll ?? 0) - dt
    // nurses and babies look for work often (every 1 s / 2 s), not only when the idle timer ends
    const pollNow = (role === 'nurse' || role === 'baby') && na.poll <= 0 && !na.act
    if (pollNow) na.poll = role === 'nurse' ? 1 : 2
    const idleTrip = na.trip <= 0
    if (idleTrip || pollNow) {
      let to: [number, number] | null = null, job: Job = ''
      let reserved: '' | 'egg' | 'feed' = '' // a job the world holds for this nurse
      if (role === 'forager') {
        // forager: carrying food -> to the store; else to the nearest food pile (null = idle like the others)
        if (na.food) { to = w.storeSpot(); if (to) job = 'toStore' }
        else { to = w.foodSpot(); if (to) job = 'toFood' }
      } else if (role === 'digger' && w.digOn) {
        if (na.carry) { to = w.entrance(); job = 'haul' } // carry the pellet out to the ground
        else { to = w.face(); if (to) job = 'toFace' } // go to the dig front (null = idle like the others)
      } else if (role === 'nurse') {
        if (na.egg) { to = w.nurserySpot(); if (to) job = 'toNursery' } // carrying an egg
        else if (na.food) { to = w.queenSpot(); if (to) job = 'toQueen' } // carrying food for the queen
        else if (w.eggWaiting()) { reserved = 'egg'; to = w.queenSpot(); if (to) job = 'toEgg' }
        else if (w.queenWants()) { reserved = 'feed'; to = w.storeSpot(); if (to) job = 'toStoreTake' }
      } else if (role === 'baby' && !na.fed) {
        // hungry: walk to the stack (once to look, again whenever it has food)
        if (w.stackCount() > 0 || !na.atStore) { to = w.storeSpot(); if (to) job = 'toEat' }
      }
      const carrying = !!(na.food || na.egg)
      const undo = () => {
        if (reserved === 'egg') w.cancelEgg()
        else if (reserved === 'feed') w.cancelFeed()
        reserved = ''
      }
      if (!to && carrying) {
        // carrying something but no place yet: stand still and ask again in 2 s
        na.trip = 2
        na.poll = 2
        na.wait = 2
        st.why[na.egg ? 'no nursery' : role === 'nurse' ? 'no queen' : 'no store'] = (st.why[na.egg ? 'no nursery' : role === 'nurse' ? 'no queen' : 'no store'] ?? 0) + 1
        return
      }
      if (!to && idleTrip && role !== 'baby') {
        // a spot at least 6 body lengths away
        undo()
        const me = na.surf.at(ant.x)
        for (let k = 0; k < 6 && !to; k++) {
          const s = w.idleSpot()
          if (s && Math.hypot(s[0] - me.x, s[1] - me.y) > bodyL * 6) to = s
        }
        if (!to) st.why['no spot'] = (st.why['no spot'] ?? 0) + 1
      }
      if (!to) undo() // reserved a job but no spot: give it back
      const line = to ? planTo(w, na, to, st) : null
      if (line && line.length > (job ? 0 : 1)) {
        startRoute(w, na, line, job, st)
        return
      }
      if (to) {
        st.failed++
        undo() // no way there: give the reserved job back
        if (role === 'nurse' || role === 'baby') na.poll = carrying ? 2 : 3
      }
      if (idleTrip) na.trip = 3
    }
  }
  if (na.act) {
    na.actT = (na.actT ?? 0) - dt
    if (na.act === 'meet') {
      const o = na.partner
      if (!o || o.route || na.actT <= 0) {
        na.act = ''
        na.partner = null
        na.touch = false
      } else {
        // where on my wall line is the mate? stop one body length short of it
        na.surf.extend(ant.x - bodyL * 9, ant.x + bodyL * 9)
        const pw = o.surf.at(o.ant.x)
        let best = ant.x, bd = Infinity
        for (let k = -16; k <= 16; k++) {
          const s = ant.x + k * bodyL * 0.5, q = na.surf.at(s)
          const d = Math.hypot(q.x - pw.x, q.y - pw.y)
          if (d < bd) { bd = d; best = s }
        }
        if (bd > bodyL * 14) {
          na.act = ''
          na.partner = null
        } else {
          const tgt = best - Math.sign(best - ant.x || 1) * bodyL
          if (bd < bodyL * 1.4 || Math.abs(ant.x - tgt) < bodyL * 0.3) {
            if (!na.touch) {
              na.touch = true
              na.actT = 3 + Math.random() * 3
              st.acts.touch++
              if (!o.act) { o.act = 'greet'; o.actT = na.actT + 0.5; o.partner = na }
            }
            ant.rest(dt, Heff)
          } else ant.walkTo(dt, Heff, tgt, 0, P.antSpeed * ant.m.speed, bodyL * 0.3)
          return
        }
      }
    } else if (na.act === 'pick') {
      // grab: when the time is up take one unit at the mouth
      ant.rest(dt, Heff)
      if (na.actT <= 0) {
        const hd = headOf(na, bodyL)
        if (role === 'nurse') {
          // nurse at the stack: take one unit for the queen (the reservation stays until she is fed)
          if (w.takeStored(hd.x, hd.y, bodyL * 3)) { na.food = true; na.trip = 0; na.poll = 0 }
          else { w.cancelFeed(); na.trip = 3; na.poll = 3 }
        } else if (w.takeFood(hd.x, hd.y, bodyL * 3)) { na.food = true; st.picked++; na.trip = 0 }
        else na.trip = 1 // the pile is gone: try again after 1 s
        na.act = ''
        na.partner = null
      }
      return
    } else if (na.act === 'pickEgg') {
      // nurse at the queen: when the time is up take the waiting egg
      ant.rest(dt, Heff)
      if (na.actT <= 0) {
        const hd = headOf(na, bodyL)
        if (w.takeEgg(hd.x, hd.y, bodyL * 3)) { na.egg = true; st.eggsPicked++; na.trip = 0; na.poll = 0 }
        else { w.cancelEgg(); na.trip = 3; na.poll = 3 }
        na.act = ''
        na.partner = null
      }
      return
    } else if (na.act === 'eat') {
      // baby at the stack: eat one unit when the time is up (groom pose)
      ant.rest(dt, Heff)
      if (na.actT <= 0) {
        const hd = headOf(na, bodyL)
        if (w.takeStored(hd.x, hd.y, bodyL * 3)) { na.fed = true; na.growT = 0; na.atStore = false; st.eaten++ }
        else { na.atStore = true; na.poll = 2 } // someone was faster: ask again in 2 s
        na.act = ''
        na.partner = null
      }
      return
    } else if (na.act === 'dig') {
      // scratch: every digTime / cellsPerBite seconds take one soil cell at the mouth
      ant.rest(dt, Heff)
      na.digNext = (na.digNext ?? 0) - dt
      const per = P.digTime / Math.max(1, P.cellsPerBite)
      let n = 0
      while (na.digNext <= 0 && na.act === 'dig' && n++ < 4) {
        na.digNext += per
        const hd = headOf(na, bodyL)
        if (w.dig(hd.x, hd.y, bodyL * 3)) { na.digCells = (na.digCells ?? 0) + 1; na.digMiss = 0; st.dug++ }
        else na.digMiss = (na.digMiss ?? 0) + 1
        if ((na.digCells ?? 0) >= P.cellsPerBite || (na.digMiss ?? 0) >= 3) na.actT = 0
      }
      if (na.actT <= 0) {
        // done: with at least one cell the ant takes a pellet and carries it out
        if ((na.digCells ?? 0) > 0) { na.carry = true; st.bites++ }
        na.trip = 0
        na.act = ''
        na.partner = null
        na.digCells = 0
        na.digMiss = 0
      }
      return
    } else {
      // groom / greet: stand still until the time is up
      ant.rest(dt, Heff)
      if (na.actT <= 0) {
        na.act = ''
        na.partner = null
      }
      return
    }
    na.target = ant.x
  }
  if (na.wait > 0) {
    na.wait -= dt
    ant.rest(dt, Heff)
    return
  }
  if (Math.abs(ant.x - na.target) < bodyL * 0.3) {
    if (na.home) {
      // the queen: mostly rests, now and then a few slow steps on her own floor
      if (Math.random() < 0.75) na.wait = (ANTV2.pause[0] + Math.random() * (ANTV2.pause[1] - ANTV2.pause[0])) * 3
      na.target = na.home[0] + Math.random() * (na.home[1] - na.home[0])
    } else {
      // an idle ant: clean itself, or go and greet a mate nearby, else the usual walk / pause
      const roll = Math.random()
      const busy = !!(na.carry || na.food || na.egg || na.baby) // carrying something (or a baby): no cleaning or chatting
      if (!busy && P.routesOn && roll < P.idleGroom) {
        na.act = 'groom'
        na.actT = 2.5 + Math.random() * 3.5
        st.acts.groom++
        return
      }
      if (!busy && P.routesOn && roll < P.idleGroom + P.idleMeet) {
        const me = na.surf.at(ant.x)
        let mate: BrainAnt | null = null, md = bodyL * 14
        for (const o of w.ants) {
          if (o === na || o.home || o.baby || o.route || o.act) continue
          const q = o.surf.at(o.ant.x), d = Math.hypot(q.x - me.x, q.y - me.y)
          if (d < md) { md = d; mate = o }
        }
        if (mate) {
          na.act = 'meet'
          na.partner = mate
          na.touch = false
          na.actT = 14
          st.acts.meet++
          return
        }
      }
      if (Math.random() < ANTV2.pauseChance) na.wait = ANTV2.pause[0] + Math.random() * (ANTV2.pause[1] - ANTV2.pause[0])
      if (Math.random() < 0.25) na.dir = (na.dir > 0 ? -1 : 1)
      // stay around the spot where the ant arrived 
      const lim = bodyL * 6
      let tg = ant.x + na.dir * bodyL * (2 + Math.random() * 6)
      if (P.routesOn && Math.abs(tg - na.anchor) > lim) {
        na.dir = ant.x > na.anchor ? -1 : 1
        tg = ant.x + na.dir * bodyL * (2 + Math.random() * 4)
      }
      na.target = tg
    }
  }
  ant.walkTo(dt, Heff, na.target, 0, P.antSpeed * ant.m.speed, bodyL * 0.25 * ant.m.size)
}
