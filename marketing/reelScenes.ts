// Reel-only scenes: ONE kind of asset on black, drawn by the same code as in the aquarium
// (same letters, colours, glow, motion). Unlike the normal page, the asset is made BIG and the
// letters SMALL (more letters = more detail): the page is the reel's scene area itself
// (screen 'reel', 1 letter px = 1 video px), with `reelLook` setting letter size + asset size.
// - fish: 3 fish of one kind, each with its own pattern (seed), swimming at different depths
// - plant alone: the tank's plants layer (worker) with a one-item decor list, no water / floor

import type { Mounted, Scene } from '../src/studio/scenes'
import type { DecorItem } from '../src/ascii/scenes/decor'
import { FISH3, FISH3_ANGEL, FISH3_RAINBOW, startFish3 } from '../src/ascii/scenes/fish3'
import { Fish2 } from '../src/ascii/scenes/fish2'
import { startTankReel } from './tankReel'

export type Cam = { screen: string; zoom: number; x: number; x2: number; y: number; follow: boolean }

/** look of the one-asset scenes (set by the reel page before a scene starts) */
export type Look = { letter: number; size: number }
export const reelLook: Look = { letter: 3, size: 4 }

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
  /** letter size + asset size to start with */
  look: Look
  mount: (canvas: HTMLCanvasElement, stage: HTMLElement) => ReelMounted
}

const base = { where: 'reel only', settings: {}, knobs: [] }
const REEL_CAM: Partial<Cam> = { screen: 'reel', zoom: 1, x: 0.5, x2: 0.5, y: 0.5, follow: false }
const FISH_COUNT = 3

// size = times the studio size (final.json: clown 0.6, angel 0.8, rainbow 1) -> all about 2.4
function fishScene(which: 'clown' | 'angel' | 'rainbow', name: string, size: number): ReelScene {
  const S = { clown: FISH3, angel: FISH3_ANGEL, rainbow: FISH3_RAINBOW }[which]
  return {
    ...base,
    id: `reel-fish-${which}`,
    name: `fish: ${name} × ${FISH_COUNT}`,
    note: `${FISH_COUNT} fish v3, each its own pattern, big + small letters, in the tank water box (no tank drawn)`,
    code: 'ascii/scenes/fish3.ts',
    codeStart: /^ {2}draw\(time/,
    cam: REEL_CAM,
    look: { letter: 3, size }, // letter 3: solid + smooth (4-5 looked striped at this size)
    mount: (canvas) => {
      // big fish, small letters (restored when the scene stops)
      const was = { fontSize: S.fontSize, sizeMul: S.sizeMul }
      S.fontSize = reelLook.letter
      S.sizeMul = was.sizeMul * reelLook.size
      const run = startFish3(canvas, which)
      const fl = run.layer
      // water box = almost the whole scene area (the tank box left the lower half empty);
      // further back = a bit smaller, towards the middle (a little depth)
      const box = (z: number) => {
        const k = 1 - 0.15 * Math.max(0, Math.min(1, z))
        const cx = fl.W / 2, cy = fl.H / 2
        return { top: cy - fl.H * 0.46 * k, floor: cy + fl.H * 0.46 * k, left: cx - fl.W * 0.5 * k, right: cx + fl.W * 0.5 * k }
      }
      fl.boxAt = box
      fl.surfaceAt = (z) => box(z).top
      // the scene makes one fish; add the others (each new Fish2 = a new random pattern seed)
      let raf = 0
      const fill = () => {
        raf = requestAnimationFrame(fill)
        if (fl.fish.length >= 1 && fl.fish.length < FISH_COUNT && fl.W > 0) {
          while (fl.fish.length < FISH_COUNT) {
            const f = new Fish2(fl.W, fl.H, fl.kinds.video)
            f.sizeMul = S.sizeMul
            fl.fish.push(f)
          }
        }
      }
      raf = requestAnimationFrame(fill)
      return {
        stop: () => {
          cancelAnimationFrame(raf)
          run.stop()
          S.fontSize = was.fontSize
          S.sizeMul = was.sizeMul
        },
        actions: { 'new fish': run.newFish, 'new pattern': run.newPattern, 'turn now': run.turnNow },
        focus: () => {
          const f = fl.fish[0]
          return f ? { x: f.x, y: f.y } : null
        },
      }
    },
  }
}

function plantAlone(id: string, name: string, item: DecorItem, size: number): ReelScene {
  return {
    ...base,
    id: `reel-plant-${id}`,
    name: `plant alone: ${name}`,
    note: 'one decor plant on black (the tank plants layer, no water / floor), big + small letters',
    code: 'ascii/scenes/decor.ts',
    codeStart: item.kind === 'anemone' ? /^function anemone\(/ : /^function plant\(/,
    cam: REEL_CAM,
    look: { letter: 3, size },
    mount: (canvas) => ({
      stop: startTankReel(canvas, undefined, undefined, undefined, {
        parts: ['plants'],
        items: [{ ...item, size: item.size * reelLook.size }],
        settings: { fontSize: reelLook.letter },
      }),
    }),
  }
}

// seeds as in the standard tank (DECOR_ITEMS); in the middle, at the front (t small = low)
export const REEL_SCENES: ReelScene[] = [
  fishScene('clown', 'clownfish', 4),
  fishScene('angel', 'angelfish', 3),
  fishScene('rainbow', 'rainbowfish', 2.4),
  plantAlone('green', 'green plant', { kind: 'plant', u: 0.5, t: 0.05, size: 0.62, seed: 12 }, 1.3),
  plantAlone('red', 'red plant', { kind: 'red', u: 0.5, t: 0.05, size: 0.42, seed: 31 }, 1.8),
  plantAlone('navy', 'navy plant', { kind: 'navy', u: 0.5, t: 0.05, size: 0.42, seed: 71 }, 1.8),
  plantAlone('anemone', 'sea anemone', { kind: 'anemone', u: 0.5, t: 0.05, size: 0.32, seed: 81 }, 2.2),
]
