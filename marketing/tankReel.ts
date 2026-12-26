// The aquarium tank view for reels in TWO workers (like the app, src/aquarium/tankInWorker.ts):
// one draws the background, one the plants, at the same time on two CPU cores. Each sends its
// frames back as pictures; we show them on two canvases under `place` (the fish stay on top).
// The workers follow the fake clock: clock.ts tells them to freeze / step / unfreeze.

import { workerHooks } from './clock'
import { DECOR } from '../src/ascii/scenes/decor'
import type { DepthMap } from '../src/ascii/scenes/depthmap'
import type { FishNear } from '../src/ascii/scenes/decor'
import type { DecorItem, ProbeEntry } from '../src/ascii/scenes/decor'

/** the plants worker's push / spring numbers of its last picture (when opts.probe is on) */
export const tankProbe = { list: [] as ProbeEntry[], at: 0 }

export type TankReelOptions = {
  /** layers to draw (default both); ['plants'] = only the moving plants, no water / floor */
  parts?: ('bg' | 'plants')[]
  /** a fixed decor list (e.g. one plant alone); default = the DECOR.layoutSeed tank */
  items?: DecorItem[]
  /** plant sway times this (reels: bigger, easy to see); the app keeps its own values */
  swayMul?: number
  /** plant glow times this (reel copy only; navy plants a bit more) */
  glowMul?: number
  /** tank letter size (px) in this reel; the app keeps its own (TANKVIEW.fontSize) */
  letter?: number
  /** report every stem's / leaf's push + spring (collision reels) into tankProbe */
  probe?: boolean
}

/** same arguments as startTankView (items: the studio passes none = the DECOR.layoutSeed tank) */
export function startTankReel(place: HTMLCanvasElement, _items?: () => DecorItem[], onDepth?: (m: DepthMap) => void, fish?: () => FishNear[], opts: TankReelOptions = {}): (() => void) & { ready: (seed: number) => boolean } {
  const parent = place.parentElement!
  const show = { bg: document.createElement('canvas'), plants: document.createElement('canvas') }
  for (const c of [show.bg, show.plants]) parent.insertBefore(c, place) // under the fish
  const size = () => ({ W: place.clientWidth, H: place.clientHeight, dpr: window.devicePixelRatio || 1 })
  const font = getComputedStyle(place).fontFamily || 'monospace'
  const seed = () => DECOR.layoutSeed

  const workers = (opts.parts ?? (['bg', 'plants'] as const)).map((part) => {
    const w = new Worker(new URL('./tankWorkerReel.ts', import.meta.url), { type: 'module' })
    const out = show[part]
    const g = out.getContext('2d')!
    let done: (() => void) | null = null
    const last = { seed: -1, n: 0 } // the seed of the last picture + pictures since it changed
    w.onmessage = (e: MessageEvent) => {
      const m = e.data
      if (m.type === 'frame') {
        last.seed = m.seed
        last.n = m.n
        if (m.probe && part === 'plants') { tankProbe.list = m.probe; tankProbe.at = performance.now() } // only the plants worker has plants
        const b = m.bmp as ImageBitmap
        if (out.width !== b.width || out.height !== b.height) { out.width = b.width; out.height = b.height }
        g.clearRect(0, 0, out.width, out.height)
        g.drawImage(b, 0, 0)
        b.close()
      } else if (m.type === 'depth') {
        onDepth?.(m.map as DepthMap)
      } else if (m.type === 'clock-done') {
        done?.()
        done = null
      }
    }
    w.postMessage({ type: 'start', size: size(), font, part, seed: seed(), items: opts.items, swayMul: opts.swayMul, glowMul: opts.glowMul, letter: opts.letter, probe: opts.probe })
    return {
      w,
      last,
      step: (ms: number) => new Promise<void>((r) => {
        done = r
        w.postMessage({ type: 'clock-step', ms })
      }),
    }
  })
  const plantsWorker = workers[workers.length - 1].w

  // the fish positions go to the plants worker every frame; a new seed to both
  let raf = 0
  let lastSeed = seed()
  const sendFish = () => {
    raf = requestAnimationFrame(sendFish)
    if (fish) plantsWorker.postMessage({ type: 'fish', list: fish() })
    const s = seed()
    if (s !== lastSeed) {
      lastSeed = s
      for (const x of workers) x.w.postMessage({ type: 'seed', seed: s })
    }
  }
  raf = requestAnimationFrame(sendFish)

  const ro = new ResizeObserver(() => { for (const x of workers) x.w.postMessage({ type: 'size', size: size() }) })
  ro.observe(place)

  const hook = {
    freeze: () => { for (const x of workers) x.w.postMessage({ type: 'clock-freeze' }) },
    unfreeze: () => { for (const x of workers) x.w.postMessage({ type: 'clock-unfreeze' }) },
    step: async (ms: number) => { await Promise.all(workers.map((x) => x.step(ms))) },
  }
  workerHooks.add(hook)

  const stop = () => {
    workerHooks.delete(hook)
    ro.disconnect()
    cancelAnimationFrame(raf)
    for (const x of workers) x.w.postMessage({ type: 'stop' })
    window.setTimeout(() => workers.forEach((x) => x.w.terminate()), 200)
    show.bg.remove()
    show.plants.remove()
  }
  /** both workers have shown this seed's tank for a few pictures (no old tank left) */
  const ready = (s: number) => workers.every((x) => x.last.seed === s && x.last.n >= 3)
  return Object.assign(stop, { ready })
}
