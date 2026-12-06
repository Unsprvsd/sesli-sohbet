// Starts the aquarium tank view in two Web Workers (own threads, see tankWorker.ts).
// Two fresh canvases are put over `place` (the tank's spot in the page): the background
// layer and the plants on top. Each goes to its own worker (OffscreenCanvas), so both are
// drawn at the same time; the page only tells them the size. Browsers without
// OffscreenCanvas use the normal page version.

import { startTankView } from '../ascii/scenes/tankview'
import { decorForCached } from '../ascii/scenes/decorSeed'
import type { DepthMap } from '../ascii/scenes/depthmap'
import type { FishNear } from '../ascii/scenes/decor'

/** `onDepth` gets the decor depth map (fish swim behind the decor);
 *  `fish` = where the fish are now (plants bend away from them);
 *  `seed` = the tank's decor seed now (0 = standard, see decorSeed.ts) */
export function startTankViewFast(place: HTMLCanvasElement, onDepth?: (m: DepthMap) => void, fish?: () => FishNear[], seed: () => number = () => 0): () => void {
  const parent = place.parentElement
  const items = () => decorForCached(seed())
  if (!parent || typeof OffscreenCanvas === 'undefined' || !('transferControlToOffscreen' in place)) return startTankView(place, items, onDepth, fish)

  // fresh canvases each time (a canvas can be handed to a worker only once)
  const bg = document.createElement('canvas')
  const front = document.createElement('canvas')
  for (const c of [bg, front]) {
    c.setAttribute('aria-hidden', 'true')
    c.style.position = 'absolute'
    c.style.pointerEvents = 'none'
    parent.insertBefore(c, place) // under `place` and everything after it (the fish)
  }
  const size = () => ({ W: place.clientWidth, H: place.clientHeight, dpr: window.devicePixelRatio || 1 })
  const fit = () => {
    for (const c of [bg, front]) {
      c.style.left = `${place.offsetLeft}px`
      c.style.top = `${place.offsetTop}px`
      c.style.width = `${place.clientWidth}px`
      c.style.height = `${place.clientHeight}px`
    }
  }
  fit()

  // TWO workers on two CPU cores: one draws the background (water, light, floor, stones),
  // the other the moving plants. Before, one thread did both one after the other (~40 ms a
  // frame = 23 FPS); side by side each has ~20 ms = smooth.
  const font = getComputedStyle(place).fontFamily || 'monospace'
  let bgWorker: Worker, plantWorker: Worker
  try {
    const mkWorker = () => new Worker(new URL('./tankWorker.ts', import.meta.url), { type: 'module' })
    bgWorker = mkWorker()
    plantWorker = mkWorker()
    const offBg = bg.transferControlToOffscreen()
    const offFront = front.transferControlToOffscreen()
    bgWorker.postMessage({ type: 'start', bg: offBg, size: size(), font, part: 'bg', seed: seed() }, [offBg])
    plantWorker.postMessage({ type: 'start', canvas: offFront, size: size(), font, part: 'plants', seed: seed() }, [offFront])
  } catch {
    bg.remove()
    front.remove()
    return startTankView(place, items, onDepth, fish)
  }
  const workers = [bgWorker, plantWorker]

  plantWorker.onmessage = (e: MessageEvent) => {
    if (e.data?.type === 'depth') onDepth?.(e.data.map as DepthMap)
  }

  // the fish positions go to the plants worker every frame (a few numbers per fish);
  // a new decor seed goes to both workers
  let raf = 0
  let lastSeed = seed()
  const sendFish = () => {
    raf = requestAnimationFrame(sendFish)
    if (fish) plantWorker.postMessage({ type: 'fish', list: fish() })
    const s = seed()
    if (s !== lastSeed) {
      lastSeed = s
      for (const w of workers) w.postMessage({ type: 'seed', seed: s })
    }
  }
  raf = requestAnimationFrame(sendFish)

  const ro = new ResizeObserver(() => {
    fit()
    for (const w of workers) w.postMessage({ type: 'size', size: size() })
  })
  ro.observe(place)
  return () => {
    ro.disconnect()
    cancelAnimationFrame(raf)
    for (const w of workers) w.postMessage({ type: 'stop' })
    window.setTimeout(() => workers.forEach((w) => w.terminate()), 200)
    bg.remove()
    front.remove()
  }
}
