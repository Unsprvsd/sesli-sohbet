// Reel-only scenes: ONE asset alone on black, drawn by the same code as in the aquarium
// (same letters, colours, glow, motion), so it looks exactly like in the app.
// - plant alone: the tank's plants layer (worker) with a one-item decor list, no water / floor
// - fish alone: a fish v3 swimming in the tank's water box (no tank drawn); the camera can follow it

import type { Mounted, Scene } from '../src/studio/scenes'
import type { DecorItem } from '../src/ascii/scenes/decor'
import { startFish3 } from '../src/ascii/scenes/fish3'
import { tankBoxAt, tankSurfaceY } from '../src/ascii/scenes/tankview'
import { startTankReel } from './tankReel'

export type Cam = { screen: string; zoom: number; x: number; x2: number; y: number; follow: boolean }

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

function fishAlone(which: 'clown' | 'angel' | 'rainbow', name: string): ReelScene {
  return {
    ...base,
    id: `reel-fish-${which}`,
    name: `fish alone: ${name}`,
    note: 'one fish v3 on black, swimming in the tank water box (no tank drawn)',
    code: 'ascii/scenes/fish3.ts',
    codeStart: /^  draw\(time/,
    cam: { zoom: 4.5, follow: true, y: 0.5 },
    mount: (canvas) => {
      const run = startFish3(canvas, which)
      const fl = run.layer
      // stays inside the water like in the aquarium (no stones here, so no collision shapes)
      fl.surfaceAt = (z) => tankSurfaceY(fl.H, z)
      fl.boxAt = (z) => tankBoxAt(fl.W, fl.H, z)
      return {
        stop: run.stop,
        actions: { 'new fish': run.newFish, 'new pattern': run.newPattern, 'turn now': run.turnNow },
        focus: () => {
          const f = fl.fish[0]
          return f ? { x: f.x, y: f.y } : null
        },
      }
    },
  }
}

function plantAlone(id: string, name: string, item: DecorItem, cam: Partial<Cam>): ReelScene {
  return {
    ...base,
    id: `reel-plant-${id}`,
    name: `plant alone: ${name}`,
    note: 'one decor plant on black (the tank plants layer, no water / floor), same look as in the aquarium',
    code: 'ascii/scenes/decor.ts',
    codeStart: item.kind === 'anemone' ? /^function anemone\(/ : /^function plant\(/,
    cam: { x: 0.5, x2: 0.5, follow: false, ...cam },
    mount: (canvas) => ({
      stop: startTankReel(canvas, undefined, undefined, undefined, { parts: ['plants'], items: [item] }),
    }),
  }
}

// sizes / seeds as in the standard tank (DECOR_ITEMS), placed in the middle
export const REEL_SCENES: ReelScene[] = [
  fishAlone('clown', 'clownfish'),
  fishAlone('angel', 'angelfish'),
  fishAlone('rainbow', 'rainbowfish'),
  plantAlone('green', 'green plant', { kind: 'plant', u: 0.5, t: 0.5, size: 0.62, seed: 12 }, { zoom: 3, y: 0.55 }),
  plantAlone('red', 'red plant', { kind: 'red', u: 0.5, t: 0.5, size: 0.42, seed: 31 }, { zoom: 3.4, y: 0.7 }),
  plantAlone('navy', 'navy plant', { kind: 'navy', u: 0.5, t: 0.5, size: 0.42, seed: 71 }, { zoom: 3.6, y: 0.75 }),
  plantAlone('anemone', 'sea anemone', { kind: 'anemone', u: 0.5, t: 0.5, size: 0.32, seed: 81 }, { zoom: 5, y: 0.85 }),
]
