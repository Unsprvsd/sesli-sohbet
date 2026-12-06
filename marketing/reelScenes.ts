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
import { fish3Size, startFish3 } from '../src/ascii/scenes/fish3'
import { FISH2, Fish2 } from '../src/ascii/scenes/fish2'
import { tankBoxAt, tankGeo, tankSurfaceY } from '../src/ascii/scenes/tankview'
import { fishNearOf } from '../src/ascii/scenes/aquarium'
import { startTankReel } from './tankReel'

export type Cam = { screen: string; zoom: number; x: number; x2: number; y: number; follow: boolean }

/** reel options set by the reel page before a scene starts */
export const reelOpts = { fish: 3, sway: 3 }

/** the part of the page the camera shows (page CSS px); kept up to date by the reel page */
export const reelView = { left: 0, top: 0, w: 0, h: 0 }

export type ReelMounted = Mounted & {
  /** the point the camera follows (page CSS px), if the scene has one */
  focus?: () => { x: number; y: number } | null
}

export type ReelScene = Scene & {
  /** code file shown below (path under src/) */
  code: string
  /** the code panel starts at the first line matching this (e.g. the drawing function) */
  codeStart?: RegExp
  /** camera to start with when this scene is picked */
  cam: Partial<Cam>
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
}

/** keeps reelOpts.fish fish in the layer (the scene makes the first one); kinds are used in
 *  turn; each new Fish2 = its own random pattern. Returns "stop". */
function keepFish(run: FishRun, kinds: string[]) {
  const fl = run.layer
  let raf = 0
  const fill = () => {
    raf = requestAnimationFrame(fill)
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
    codeStart: /^ {2}draw\(time/,
    cam: { zoom: 3.5, x: 0.5, x2: 0.5, y: 0.5, follow: false },
    mount: (canvas) => {
      const run = startFish3(canvas, which)
      viewBox(run)
      const stopFill = keepFish(run, [run.layer.kinds.video])
      return {
        stop: () => {
          stopFill()
          run.stop()
        },
        actions: { 'new fish': run.newFish, 'new pattern': run.newPattern, 'turn now': run.turnNow },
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
    codeStart: item.kind === 'anemone' ? /^function anemone\(/ : /^function plant\(/,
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
      viewBox(run)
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
      }
    },
  }
}

// sizes / seeds as in the standard tank (DECOR_ITEMS), placed in the middle
export const REEL_SCENES: ReelScene[] = [
  fishScene('clown', 'clownfish'),
  fishScene('angel', 'angelfish'),
  fishScene('rainbow', 'rainbowfish'),
  plantScene('green', 'green plant', { kind: 'plant', u: 0.5, t: 0.5, size: 0.62, seed: 12 }, { zoom: 3, y: 0.55 }),
  plantScene('red', 'red plant', { kind: 'red', u: 0.5, t: 0.5, size: 0.42, seed: 31 }, { zoom: 3.4, y: 0.7 }),
  plantScene('navy', 'navy plant', { kind: 'navy', u: 0.5, t: 0.5, size: 0.42, seed: 71 }, { zoom: 3.6, y: 0.75 }),
  plantScene('anemone', 'sea anemone', { kind: 'anemone', u: 0.5, t: 0.5, size: 0.32, seed: 81 }, { zoom: 5, y: 0.85 }),
]
