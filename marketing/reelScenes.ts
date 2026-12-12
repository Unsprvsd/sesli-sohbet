// Reel-only scenes: ONE kind of asset on black, drawn by the same code as in the aquarium
// (same letters, colours, glow, motion, normal letter size), so it looks like in the app.
// - fish: several fish v3 of one kind, each with its own pattern (seed); they swim inside the
//   part of the page the camera shows (`reelView`), so all of them stay in the reel
// - plant + fish: the tank's plants layer (worker) with a one-item decor list, no water / floor,
//   and fish swimming around it with the SAME interactions as the aquarium: plants bend away
//   from the fish, fish behind the plant are hidden by it (depth map). The sway is turned up
//   for reels (`reelOpts.sway`, the app keeps its own values)

import type { Mounted, Scene } from '../src/studio/scenes'
import type { DecorItem } from '../src/ascii/scenes/decor'
import { FISH3_BY_VIDEO, fish3Size, startFish3 } from '../src/ascii/scenes/fish3'
import { FISH2, Fish2 } from '../src/ascii/scenes/fish2'
import { tankBoxAt, tankGeo, tankSurfaceY } from '../src/ascii/scenes/tankview'
import { currentDecor } from '../src/ascii/scenes/decorSeed'
import { fishNearOf } from '../src/ascii/scenes/aquarium'
import { startTankReel } from './tankReel'

export type Cam = { screen: string; zoom: number; x: number; x2: number; y: number; follow: boolean }

/** reel options set by the reel page before a scene starts */
export const reelOpts = { fish: 3, sway: 3, variety: 0.3 }

/** pattern settings scaled by the "pattern variety" slider (0 = every fish the standard look,
 *  1 = as varied as in the app); each fish's pattern is rebuilt when they change */
const VARY_KEYS = ['patternAmount', 'markWarp', 'sideDiffer', 'shadeVary', 'satVary', 'hueVary', 'tailVary', 'sizeVary', 'tailLenVary'] as const

/** apply() every frame while a fish scene runs; restore() puts the app values back */
export function patternVariety() {
  const saved = Object.values(FISH3_BY_VIDEO).map(({ S }) => ({ S, was: Object.fromEntries(VARY_KEYS.map((k) => [k, S[k]])) as Record<string, number> }))
  return {
    apply: () => {
      for (const { S, was } of saved) for (const k of VARY_KEYS) (S as Record<string, unknown>)[k] = was[k] * reelOpts.variety
    },
    restore: () => {
      for (const { S, was } of saved) for (const k of VARY_KEYS) (S as Record<string, unknown>)[k] = was[k]
    },
  }
}

/** the part of the page the camera shows (page CSS px); kept up to date by the reel page */
export const reelView = { left: 0, top: 0, w: 0, h: 0 }

export type ReelMounted = Mounted & {
  /** the point the camera follows (page CSS px), if the scene has one */
  focus?: () => { x: number; y: number } | null
  /** is any fish touching an edge of its water box now? (the recorder skips those parts) */
  wallHit?: () => boolean
  /** the scene moves the camera itself: left-right place 0..1 (instead of start -> end) */
  camX?: () => number
  /** live numbers for the corner text (used when the stats line is empty) */
  stats?: () => string
  /** recording starts: the scene starts its script from the beginning */
  onRecord?: () => void
}

export type ReelScene = Scene & {
  /** code file shown below (path under src/) */
  code: string
  /** the code panel starts at the first line matching this (e.g. the drawing function) */
  codeStart?: RegExp
  /** camera to start with when this scene is picked */
  cam: Partial<Cam>
  /** instead of the scrolling code: a panel that shows the functions running (vizPanels.ts) */
  viz?: 'graph' | 'seedmap' | 'cgraph' | 'antflow'
  /** video length this scene is written for */
  seconds?: number
  /** x the brightness slider (the reel default 1.4 is too much for some scenes) */
  bright?: number
  /** contrast of the scene picture (x the contrast slider) */
  contrast?: number
  mount: (canvas: HTMLCanvasElement, stage: HTMLElement) => ReelMounted
}

const base = { where: 'reel only', settings: {}, knobs: [] }

type FishRun = ReturnType<typeof startFish3>

/** water box = the part of the page the camera shows (small margin), so every fish stays in
 *  the reel; before the reel page knows the view: the normal tank box */
function viewBox(run: FishRun) {
  const fl = run.layer
  const box = (z: number) => {
    if (reelView.w <= 0) return tankBoxAt(fl.W, fl.H, z)
    const m = Math.min(reelView.w, reelView.h) * 0.04
    return { top: reelView.top + m, floor: reelView.top + reelView.h - m, left: reelView.left + m, right: reelView.left + reelView.w - m }
  }
  fl.boxAt = box
  fl.surfaceAt = (z) => (reelView.w > 0 ? box(z).top : tankSurfaceY(fl.H, z))
  /** same limits as Fish2.update: a fish is stopped there = looks like hitting a wall */
  return () => {
    const len = FISH2.size * fl.H
    return fl.fish.some((f) => {
      const b = box(f.zn), sc = f.scale(), e = 2
      return f.x <= b.left + len * 0.5 * sc + e || f.x >= b.right - len * 0.5 * sc - e
        || f.y <= b.top + len * 0.3 * sc + e || f.y >= b.floor - len * 0.2 * sc - e
    })
  }
}

/** keeps reelOpts.fish fish in the layer (the scene makes the first one); kinds are used in
 *  turn; each new Fish2 = its own random pattern. Returns "stop". */
function keepFish(run: FishRun, kinds: string[], everyFrame?: () => void) {
  const fl = run.layer
  let raf = 0
  const fill = () => {
    raf = requestAnimationFrame(fill)
    everyFrame?.()
    const want = Math.max(1, Math.round(reelOpts.fish))
    if (fl.fish.length < 1 || fl.W <= 0) return
    while (fl.fish.length < want) {
      const kind = kinds[fl.fish.length % kinds.length]
      const f = new Fish2(fl.W, fl.H, kind)
      f.sizeMul = fish3Size(kind)
      if (reelView.w > 0) {
        f.x = reelView.left + (0.15 + 0.7 * Math.random()) * reelView.w
        f.y = reelView.top + (0.15 + 0.7 * Math.random()) * reelView.h
      }
      fl.fish.push(f)
    }
    if (fl.fish.length > want) fl.fish.length = want
  }
  raf = requestAnimationFrame(fill)
  return () => cancelAnimationFrame(raf)
}

function fishScene(which: 'clown' | 'angel' | 'rainbow', name: string): ReelScene {
  return {
    ...base,
    id: `reel-fish-${which}`,
    name: `fish: ${name}`,
    note: 'several fish v3 of one kind, each its own pattern, swimming inside the camera view (no tank drawn)',
    code: 'ascii/scenes/fish3.ts',
    codeStart: /^ {6}for \(let y = 0; y < bh; y\+\+\) \{/, // the per-letter loop: letter, colour, eye, fin, sparkle
    cam: { zoom: 3.5, x: 0.5, x2: 0.5, y: 0.5, follow: false },
    mount: (canvas) => {
      const vary = patternVariety() // close to the standard look (user)
      vary.apply()
      const run = startFish3(canvas, which)
      const wallHit = viewBox(run)
      const stopFill = keepFish(run, [run.layer.kinds.video], vary.apply)
      return {
        stop: () => {
          stopFill()
          run.stop()
          vary.restore()
        },
        actions: { 'new fish': run.newFish, 'new pattern': run.newPattern, 'turn now': run.turnNow },
        wallHit,
        focus: () => {
          const f = run.layer.fish[0]
          return f ? { x: f.x, y: f.y } : null
        },
      }
    },
  }
}

function plantScene(id: string, name: string, item: DecorItem, cam: Partial<Cam>): ReelScene {
  const items = [item] // one fixed list (tankGeo caches by this array)
  return {
    ...base,
    id: `reel-plant-${id}`,
    name: `plant + fish: ${name}`,
    note: 'one decor plant on black (tank plants layer, no water / floor) + fish; plants bend away from the fish, fish hide behind the plant',
    code: 'ascii/scenes/decor.ts',
    // drawing code: the anemone's tentacle loop / the plant's sway wave + leaves
    codeStart: item.kind === 'anemone' ? /^ {4}const steps = Math\.max\(4/ : /^ {2}const swayX = /,
    cam: { x: 0.5, x2: 0.5, follow: false, ...cam },
    mount: (canvas, stage) => {
      let run: FishRun | null = null
      // like the studio aquarium (mountTankV3): the plants worker gets the fish positions
      // (plants bend away) and gives back its depth map (fish behind the plant are hidden)
      const stopTank = startTankReel(
        canvas,
        undefined,
        (m) => { if (run) run.layer.occlusion = m },
        () => (run ? fishNearOf(run.layer) : []),
        { parts: ['plants'], items, swayMul: reelOpts.sway },
      )
      const fishCv = document.createElement('canvas')
      stage.appendChild(fishCv) // on top of the plant canvases
      run = startFish3(fishCv, 'clown')
      const fl = run.layer
      // the plant's geometry (no stones here = nothing hard to swim around)
      fl.geoAt = () => (fl.W > 0 && fl.H > 0 ? tankGeo(fl.W, fl.H, FISH2.tankDepth * fl.H, items) : null)
      const wallHit = viewBox(run)
      const stopFill = keepFish(run, ['clown-video', 'angel-video', 'rainbow-video'])
      const r = run
      return {
        stop: () => {
          stopFill()
          r.stop()
          fishCv.remove()
          stopTank()
        },
        actions: { 'new fish': r.newFish, 'new pattern': r.newPattern },
        wallHit,
      }
    },
  }
}

/** private steering fields of a fish (its target point and rest timer) */
type Steer = { tx: number; ty: number; tz: number; restLeft: number }

/** 3 clownfish: one near the front glass, two further back swimming round a flat ring
 *  (left-right + front-back, so we see them turn towards / away from us), on opposite sides */
function circlesScene(which: 'clown' | 'angel', name: string): ReelScene {
  return {
    ...base,
    id: which === 'clown' ? 'reel-clown-circles' : `reel-${which}-circles`, // clown id kept (saved settings)
    name: `3 ${name}: one in front, two circling behind`,
    note: `one ${name.replace(/fish$/, 'fish')} at the front glass; two further back swim circles (flat ring, opposite sides)`,
    code: 'ascii/scenes/fish3.ts',
    codeStart: /^ {6}for \(let y = 0; y < bh; y\+\+\) \{/, // the per-letter loop: letter, colour, eye, fin, sparkle
    cam: { zoom: 3.5, x: 0.5, x2: 0.5, y: 0.5, follow: false },
    mount: (canvas) => {
      const vary = patternVariety() // close to the standard clownfish (user)
      vary.apply()
      const run = startFish3(canvas, which)
      const wallHit = viewBox(run)
      const fl = run.layer
      // the circling fish must turn tighter + swim a bit faster (one round ~10 s); this
      // scene only, put back when it stops
      const turnWas = FISH2.turnRate
      FISH2.turnRate = 55
      const D = () => FISH2.tankDepth * fl.H // depth in px (0 front .. D back)
      const ring = () => ({
        cx: reelView.w > 0 ? reelView.left + reelView.w / 2 : fl.W / 2,
        cy: reelView.w > 0 ? reelView.top + reelView.h * 0.45 : fl.H / 2,
        rx: Math.max(90, (reelView.w > 0 ? reelView.w : fl.W) * 0.27),
        cz: 0.66 * D(),
        rz: 0.24 * D(),
      })
      let placed = false
      let raf = 0
      const direct = () => {
        raf = requestAnimationFrame(direct)
        vary.apply()
        if (fl.fish.length < 1 || fl.W <= 0 || reelView.w <= 0) return
        while (fl.fish.length < 3) {
          const f = new Fish2(fl.W, fl.H, `${which}-video`)
          f.sizeMul = fish3Size(`${which}-video`)
          fl.fish.push(f)
        }
        const R = ring()
        if (!placed) {
          // start: front fish in the middle at the glass, the other two on the ring
          placed = true
          const front = fl.fish[0]
          front.zPos = 0.03 * D()
          front.x = R.cx - reelView.w * 0.15
          front.y = reelView.top + reelView.h * 0.62
          fl.fish.slice(1).forEach((f, i) => {
            const a = i * Math.PI
            f.x = R.cx + R.rx * Math.cos(a)
            f.zPos = R.cz + R.rz * Math.sin(a)
            f.y = R.cy + (i ? 0.06 : -0.04) * reelView.h
            f.yaw = Math.PI / 2 + a // already swimming along the ring
            f.speedMul = 1.5
          })
        }
        // front fish: at the front glass, slowly left-right
        const fs = fl.fish[0] as unknown as Steer
        fs.tz = 0.03 * D()
        // slow left-right path across the view (it got stuck at the edge on its own)
        fs.tx = R.cx + Math.sin(performance.now() / 1000 * 0.35) * reelView.w * 0.3
        fs.ty = reelView.top + reelView.h * 0.62
        fs.restLeft = 0
        // back fish: target a bit ahead on the ring = they keep circling
        fl.fish.slice(1, 3).forEach((f, i) => {
          const st = f as unknown as Steer
          const a = Math.atan2((f.zPos - R.cz) / R.rz, (f.x - R.cx) / R.rx) + 0.7 // 0.7 rad ahead
          st.tx = R.cx + R.rx * Math.cos(a)
          st.tz = R.cz + R.rz * Math.sin(a)
          st.ty = R.cy + (i ? 0.06 : -0.04) * reelView.h
          st.restLeft = 0 // no resting while circling
          f.speedMul = 1.5
        })
        if (fl.fish.length > 3) fl.fish.length = 3
      }
      raf = requestAnimationFrame(direct)
      return {
        stop: () => {
          cancelAnimationFrame(raf)
          run.stop()
          FISH2.turnRate = turnWas
          vary.restore()
        },
        actions: { 'new patterns': run.newPattern },
        wallHit,
      }
    },
  }
}

/** the whole aquarium (like the app: water, floor, stones, wood, plants) with 4 small clownfish,
 *  2 angelfish and 3 small rainbowfish; the camera glides from one end of the tank to the other.
 *  Same links as the studio aquarium: plants bend away from the fish, fish hide behind nearer
 *  decor (depth map), stones / wood are solid (tankGeo). */
function walkthroughScene(): ReelScene {
  // who swims in the tank: kind + size (× the kind's normal size; "small" = 0.75)
  const CAST: { kind: string; size: number }[] = [ // clownfish stay around the anemone
    { kind: 'clown-video', size: 0.75 },
    { kind: 'clown-video', size: 0.75 },
    { kind: 'clown-video', size: 0.75 },
    { kind: 'clown-video', size: 0.75 },
    { kind: 'angel-video', size: 1 },
    { kind: 'angel-video', size: 1 },
    { kind: 'rainbow-video', size: 0.75 },
    { kind: 'rainbow-video', size: 0.75 },
    { kind: 'rainbow-video', size: 0.75 },
  ]
  return {
    ...base,
    id: 'reel-aquarium-walk',
    name: 'aquarium walkthrough: 4 small clownfish (at the anemone), 2 angelfish, 3 small rainbowfish',
    note: 'the whole tank; the camera glides from one end to the other (camera start / end)',
    code: 'ascii/scenes/tankview.ts',
    codeStart: /^ {2}const bgFrame = /, // water, light, letter grid -> drawGrid -> plantFrame
    cam: { zoom: 2.2, x: 0, x2: 1, y: 0.55, follow: false },
    mount: (canvas, stage) => {
      const vary = patternVariety() // near-standard patterns (user)
      vary.apply()
      let run: FishRun | null = null
      const stopTank = startTankReel(
        canvas,
        undefined,
        (m) => { if (run) run.layer.occlusion = m },
        () => (run ? fishNearOf(run.layer) : []),
      )
      const fishCv = document.createElement('canvas')
      stage.appendChild(fishCv) // on top of the tank canvases
      run = startFish3(fishCv, 'clown')
      const fl = run.layer
      fl.surfaceAt = (z) => tankSurfaceY(fl.H, z)
      fl.boxAt = (z) => tankBoxAt(fl.W, fl.H, z)
      fl.geoAt = () => (fl.W > 0 && fl.H > 0 ? tankGeo(fl.W, fl.H, FISH2.tankDepth * fl.H) : null)
      /** around the anemone (screen x / y, depth px): a bit left / right, from just above the
       *  floor up to the tentacle tops, a bit in front of / behind it. null = no anemone */
      const anemoneZone = () => {
        const a = currentDecor().find((it) => it.kind === 'anemone')
        if (!a) return null
        const b = tankBoxAt(fl.W, fl.H, a.t)
        const D = FISH2.tankDepth * fl.H
        const x = b.left + a.u * (b.right - b.left)
        const tall = (b.floor - b.top) * Math.min(0.5, a.size * 1.1) // about the tentacle height
        const hw = fl.W * 0.045 // close around it (a wider / higher zone had them among the plants)
        return {
          x0: x - hw, x1: x + hw,
          y0: b.floor - tall * 0.85, y1: b.floor - tall * 0.1,
          z0: Math.max(0, a.t - 0.1) * D, z1: Math.min(1, a.t + 0.1) * D,
        }
      }
      const home = new WeakSet<Fish2>() // clownfish already placed at the anemone
      let raf = 0
      const cast = () => {
        raf = requestAnimationFrame(cast)
        vary.apply()
        if (fl.fish.length < 1 || fl.W <= 0) return
        while (fl.fish.length < CAST.length) fl.fish.push(new Fish2(fl.W, fl.H, CAST[fl.fish.length].kind))
        // the first fish was made by the scene as a clownfish = CAST[0]; sizes every frame
        fl.fish.forEach((f, i) => { f.sizeMul = fish3Size(CAST[i].kind) * CAST[i].size })
        // clownfish live in the anemone: a new swim target outside its zone -> a place near it
        const zone = anemoneZone()
        if (!zone) return
        fl.fish.forEach((f, i) => {
          if (CAST[i].kind !== 'clown-video') return
          const st = f as unknown as Steer
          if (!home.has(f)) {
            // start right at the anemone
            home.add(f)
            f.x = zone.x0 + Math.random() * (zone.x1 - zone.x0)
            f.y = zone.y0 + Math.random() * (zone.y1 - zone.y0)
            f.zPos = zone.z0 + Math.random() * (zone.z1 - zone.z0)
          }
          const inside = st.tx >= zone.x0 && st.tx <= zone.x1 && st.ty >= zone.y0 && st.ty <= zone.y1 && st.tz >= zone.z0 && st.tz <= zone.z1
          if (inside) return
          st.tx = zone.x0 + Math.random() * (zone.x1 - zone.x0)
          st.ty = zone.y0 + Math.random() * (zone.y1 - zone.y0)
          st.tz = zone.z0 + Math.random() * (zone.z1 - zone.z0)
        })
      }
      raf = requestAnimationFrame(cast)
      const r = run
      return {
        stop: () => {
          cancelAnimationFrame(raf)
          r.stop()
          fishCv.remove()
          stopTank()
          vary.restore()
        },
        actions: { 'new patterns': r.newPattern },
      }
    },
  }
}

// sizes / seeds as in the standard tank (DECOR_ITEMS), placed in the middle
export const REEL_SCENES: ReelScene[] = [
  circlesScene('clown', 'clownfish'),
  circlesScene('angel', 'angelfish'),
  walkthroughScene(),
  fishScene('clown', 'clownfish'),
  fishScene('angel', 'angelfish'),
  fishScene('rainbow', 'rainbowfish'),
  plantScene('green', 'green plant', { kind: 'plant', u: 0.5, t: 0.5, size: 0.62, seed: 12 }, { zoom: 3, y: 0.55 }),
  plantScene('red', 'red plant', { kind: 'red', u: 0.5, t: 0.5, size: 0.42, seed: 31 }, { zoom: 3.4, y: 0.7 }),
  plantScene('navy', 'navy plant', { kind: 'navy', u: 0.5, t: 0.5, size: 0.42, seed: 71 }, { zoom: 3.6, y: 0.75 }),
  plantScene('anemone', 'sea anemone', { kind: 'anemone', u: 0.5, t: 0.5, size: 0.32, seed: 81 }, { zoom: 5, y: 0.85 }),
]
