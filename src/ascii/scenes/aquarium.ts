// AQUARIUM — the first "environment": the fish swimming in the middle of the screen.
// Swimming comes from the fish v2 settings (FISH2); the LOOK is fish v3 (fish3.ts: the
// "living letters" colours per fish kind, tuned in the studio scenes "fish v3 ...").
// Which fish live in the tank comes from the shared tank (see src/aquarium/).
// The fish swim at the same places for everyone: one screen leads (syncOut, a few times a
// second) and the others copy it (syncIn, eased in). See Environment.tsx.

import { FISH2, Fish2 } from './fish2'
import { decorForCached } from './decorSeed'
import { Fish3Layer, fish3Size } from './fish3'
import { seedOf } from './fishPattern'
import { tankBoxAt, tankGeo, tankSurfaceY } from './tankview'
import type { FishNear } from './decor'
import type { DepthMap } from './depthmap'
import { fullness, growth, sizeOfGrowth } from '../../aquarium/tank'
import { makeWaves } from '../../aquarium/wave'

export const AQUARIUM = {}

export type TankFishInfo = { id: string; kind: string; lastFedAt: number; bornAt: number; feeds: number }

/** a fish this full does not go for food while others are hungry */
const FULL_ENOUGH = 0.9
/** how close the mouth must be to the food (part of the fish length) */
const BITE_REACH = 0.25

/** the fish of a layer as the decor sees them: front-glass X / Y, depth t, radius */
export function fishNearOf(layer: { fish: Fish2[]; W: number; H: number; geoAt: (() => ReturnType<typeof tankGeo> | null) | null }): FishNear[] {
  const geo = layer.geoAt?.()
  if (!geo) return []
  return layer.fish.map((f) => {
    const P = geo.toWorld(f.x, f.y, f.zn)
    return { X: P.X, Y: P.Y, t: f.zn, r: FISH2.size * layer.H * 0.3 * f.sizeMul }
  })
}

/** `onAte` = a fish reached MY food first */
export function startAquarium(canvas: HTMLCanvasElement, onAte?: (pelletId: string, fishId: string) => void) {
  const layer = new Fish3Layer(canvas)
  // bubbles pop at the water surface of the tank view behind the fish
  layer.surfaceAt = (z) => tankSurfaceY(layer.H, z)
  // fish stay inside the tank box at their depth (3D: far fish never swim over the front floor)
  layer.boxAt = (z) => tankBoxAt(layer.W, layer.H, z)
  // stones / wood are hard: the fish swim around them
  let decorSeed = 0 // the tank's decor seed (setSeed): which stones / wood are there
  layer.geoAt = () => (layer.W > 0 && layer.H > 0 ? tankGeo(layer.W, layer.H, FISH2.tankDepth * layer.H, decorForCached(decorSeed)) : null)
  const fishById = new Map<string, Fish2>()
  // double-click waves (fish flee, plants sway)
  const waves = makeWaves()
  layer.overlay = waves.draw // the rings, in letters, on top of the fish
  // wanted fish; applied once the stage has a size
  let wanted: TankFishInfo[] = []
  let dirty = false

  const apply = () => {
    dirty = false
    const ids = new Set(wanted.map((f) => f.id))
    for (const id of [...fishById.keys()]) if (!ids.has(id)) fishById.delete(id)
    for (const f of wanted) {
      if (!fishById.has(f.id)) {
        const fish = new Fish2(layer.W, layer.H, f.kind)
        fish.sizeMul = sizeOfGrowth(growth(f, Date.now())) * fish3Size(f.kind)
        fish.seed = seedOf(f.id) // own pattern, the same on every friend's screen
        fishById.set(f.id, fish)
      }
    }
    // keep the order of the list
    layer.fish = wanted.map((f) => fishById.get(f.id)!)
    mood()
  }

  // the size each fish is growing towards
  const sizeGoal = new Map<string, number>()

  // hungry fish swim slower, empty ones are sad (checked about once a second)
  // per fish: how full it is + its everyday speed (a fish going for food hurries)
  const fullOf = new Map<string, number>()
  const calmSpeed = new Map<string, number>()
  const mood = () => {
    const now = Date.now()
    for (const f of wanted) {
      const fish = fishById.get(f.id)
      if (!fish) continue
      const full = fullness(f, now)
      fullOf.set(f.id, full)
      calmSpeed.set(f.id, full >= 0.25 ? 1 : 0.35 + 0.65 * (full / 0.25))
      fish.speedMul = calmSpeed.get(f.id)!
      fish.sad = full <= 0
      sizeGoal.set(f.id, sizeOfGrowth(growth(f, now)) * fish3Size(f.kind))
    }
  }
  let moodAt = 0

  // food pellets: sink slowly, the eater fish swims to its pellet and eats it
  // eater '' = nobody got it yet; mine = I dropped it, so the first fish to reach it here wins
  type Pellet = { id: string; x: number; y: number; eater: string; mine: boolean; age: number; wob: number }
  const pellets = new Map<string, Pellet>()
  const PELLET_LIFE = 25
  // the pellet on my pointer (set while I hold food), in canvas px
  let lure: { x: number; y: number } | null = null
  // other people's pointer pellets (0..1 of the tank, by user id); gone after 2 s without news
  const remoteLures = new Map<string, { x: number; y: number; at: number }>()
  /** every pellet on a pointer now (mine + others'), canvas px */
  const allLures = () => {
    const now = performance.now()
    const out: { x: number; y: number }[] = lure ? [lure] : []
    for (const [id, l] of remoteLures) {
      if (now - l.at > 2000) remoteLures.delete(id)
      else out.push({ x: l.x * layer.W, y: l.y * layer.H })
    }
    return out
  }

  const nearestPellet = (fish: Fish2) => {
    let best: Pellet | null = null
    let bd = Infinity
    for (const p of pellets.values()) {
      const d = Math.hypot(p.x - fish.x, p.y - fish.y)
      if (d < bd) {
        bd = d
        best = p
      }
    }
    return best
  }

  const updatePellets = (dt: number) => {
    const len = FISH2.size * layer.H
    // stops where a fish can still reach it
    const floor = layer.H - len * 0.3 - 1
    for (const p of pellets.values()) {
      p.age += dt
      p.y = Math.min(floor, p.y + dt * layer.H * 0.04)
      p.x += Math.sin(p.age * 2 + p.wob) * dt * 3
      if (p.age > PELLET_LIFE) pellets.delete(p.id)
    }
    // full fish leave the food to the others (unless every fish is full)
    const someHungry = [...fishById.keys()].some((id) => (fullOf.get(id) ?? 0) < FULL_ENOUGH)
    const lures = allLures()
    for (const [id, fish] of fishById) {
      const wants = !someHungry || (fullOf.get(id) ?? 0) < FULL_ENOUGH
      const m = fish.mouth(layer.H)
      // a bite: food meant for this fish, or my own food that no fish has reached yet
      const bite = [...pellets.values()].find((p) => (p.eater === id || (!p.eater && p.mine && wants)) && Math.hypot(p.x - m.x, p.y - m.y) < len * BITE_REACH)
      if (bite) {
        pellets.delete(bite.id)
        fish.puff(layer.H)
        if (!bite.eater) onAte?.(bite.id, id)
      }
      const own = [...pellets.values()].find((p) => p.eater === id)
      // a pellet on someone's pointer wins (the nearest one); else food; else swim around
      let near: { x: number; y: number } | null = null
      for (const l of lures) if (!near || Math.hypot(l.x - fish.x, l.y - fish.y) < Math.hypot(near.x - fish.x, near.y - fish.y)) near = l
      const target = near ?? (own ?? (wants ? nearestPellet(fish) : null))
      fish.speedMul = own || (wants && target && !near) ? 1 : (calmSpeed.get(id) ?? 1)
      fish.goal = target ? { x: target.x, y: target.y } : null
      fish.boost = near ? 1.8 : own ? 2.2 : 1.8
    }
    layer.marks = [...pellets.values()].map((p) => ({ x: p.x, y: p.y, ch: 'o' }))
    for (const l of lures) layer.marks.push({ x: l.x, y: l.y, ch: 'o' })
  }

  let raf = 0
  let last = performance.now()
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    // the stage may still be 0 px wide right after it opens: wait until it has a size
    if (dirty && layer.W > 0 && layer.H > 0) apply()
    if (now - moodAt > 1000) {
      moodAt = now
      mood()
    }
    // grow smoothly
    for (const [id, goal] of sizeGoal) {
      const fish = fishById.get(id)
      if (fish) fish.sizeMul += (goal - fish.sizeMul) * Math.min(1, dt * 0.5)
    }
    updatePellets(dt)
    waves.tick(layer.fish, layer.W, layer.H)
    layer.update(dt)
    layer.draw(now / 1000)
  }
  const ro = new ResizeObserver(() => layer.resize())
  ro.observe(canvas)
  raf = requestAnimationFrame(loop)
  return {
    /** the fish layer (read-only use: e.g. the reel maker reads fish positions) */
    layer,
    stop: () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    },
    /** the tank's decor seed (0 = standard): the fish swim around that seed's stones / wood */
    setSeed: (s: number) => {
      decorSeed = s
    },
    /** Put a food pellet in the tank (x, y = 0..1 of the canvas). Same id again = update it. */
    addPellet: (p: { id: string; x: number; y: number; mine: boolean }) => {
      const old = pellets.get(p.id)
      if (old) old.mine = old.mine || p.mine
      else pellets.set(p.id, { id: p.id, x: p.x * layer.W, y: p.y * layer.H, eater: '', mine: p.mine, age: 0, wob: Math.random() * 6 })
    },
    /** The dropper's screen decided: this fish eats that pellet (if I still see it). */
    assignPellet: (id: string, fishId: string) => {
      const p = pellets.get(id)
      if (p) p.eater = fishId
    },
    removePellet: (id: string) => {
      pellets.delete(id)
    },
    /** The pellet on my pointer (canvas px), or null. */
    setLure: (x: number | null, y = 0) => {
      lure = x === null ? null : { x, y }
    },
    /** Someone else holds food: their pointer pellet (0..1 of the tank); x < 0 = put away. */
    setRemoteLure: (who: string, x: number, y: number) => {
      if (x < 0) remoteLures.delete(who)
      else remoteLures.set(who, { x, y, at: performance.now() })
    },
    /** The fish as the leading screen sends them: [fish id, ...Fish2.syncOut] per fish. */
    syncOut: (): (string | number)[][] => (layer.W > 0 && layer.H > 0 ? [...fishById].map(([id, f]) => [id, ...f.syncOut(layer.W, layer.H)]) : []),
    /** The leading screen's fish: mine swim to the same places (eased in). */
    syncIn: (list: (string | number)[][]) => {
      if (!(layer.W > 0 && layer.H > 0)) return
      for (const [id, ...a] of list) fishById.get(id as string)?.syncIn(a as number[], layer.W, layer.H)
    },
    /** Where the fish are now, as the decor sees them (plants bend away from them). */
    fishNear: (): FishNear[] => [...fishNearOf(layer), ...waves.near()],
    /** A wave from this spot (canvas px): near fish dart away, the plants sway. */
    addWave: (x: number, y: number) => waves.add(x, y),
    /** A wave from the left edge (someone was loud): y = height 0..1, p = strength. */
    addWaveLeft: (y: number, p: number) => waves.addLeft(y, p, layer.W, layer.H),
    /** The same at an exact height (canvas px), e.g. level with a voice room in the sidebar. */
    addWaveLeftAt: (y: number, p: number) => waves.addLeftAt(y, p, layer.W, layer.H),
    /** The decor depth map from the tank (fish swim behind stones / plants). */
    setOcclusion: (m: DepthMap) => {
      layer.occlusion = m
    },
    /** Make the tank show exactly these fish (existing ones keep swimming). */
    setFish: (list: TankFishInfo[]) => {
      wanted = list
      dirty = true
      if (layer.W > 0 && layer.H > 0) apply()
    },
  }
}
