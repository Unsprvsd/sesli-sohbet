// Starts the aquarium tank view in a Web Worker (its own thread, see tankWorker.ts).
// Two fresh canvases are put over `place` (the tank's spot in the page): the background
// layer and the plants on top. Both are handed to the worker (OffscreenCanvas); the page
// only tells it the size. Browsers without OffscreenCanvas use the normal page version.

import { startTankView, startWaterLayer } from '../ascii/scenes/tankview'
import { DECOR_ITEMS } from '../ascii/scenes/decor'
import type { DepthMap } from '../ascii/scenes/depthmap'
import type { FishNear } from '../ascii/scenes/decor'

/** `onDepth` gets the decor depth map (fish swim behind the decor);
 *  `fish` = where the fish are now (plants bend away from them) */
export function startTankViewFast(place: HTMLCanvasElement, onDepth?: (m: DepthMap) => void, fish?: () => FishNear[]): () => void {
  const parent = place.parentElement
  if (!parent || typeof OffscreenCanvas === 'undefined' || !('transferControlToOffscreen' in place)) return startTankView(place, () => DECOR_ITEMS, onDepth, fish)

  // fresh canvases each time (a canvas can be handed to a worker only once)
  const bg = document.createElement('canvas')
  const front = document.createElement('canvas')
  for (const c of [bg, front]) {
    c.setAttribute('aria-hidden', 'true')
    c.style.position = 'absolute'
    c.style.pointerEvents = 'none'
    parent.insertBefore(c, place) // under `place` and everything after it (the fish)
  }
  // the water colour: its own layer at the very back (under the tank canvases and the fish)
  const stopWater = startWaterLayer(place)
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

  let worker: Worker
  try {
    worker = new Worker(new URL('./tankWorker.ts', import.meta.url), { type: 'module' })
    const offBg = bg.transferControlToOffscreen()
    const offFront = front.transferControlToOffscreen()
    worker.postMessage(
      { type: 'start', canvas: offFront, bg: offBg, size: size(), font: getComputedStyle(place).fontFamily || 'monospace' },
      [offFront, offBg],
    )
  } catch {
    bg.remove()
    front.remove()
    stopWater()
    return startTankView(place, () => DECOR_ITEMS, onDepth, fish)
  }

  worker.onmessage = (e: MessageEvent) => {
    if (e.data?.type === 'depth') onDepth?.(e.data.map as DepthMap)
  }

  // the fish positions go to the worker every frame (a few numbers per fish)
  let raf = 0
  const sendFish = () => {
    raf = requestAnimationFrame(sendFish)
    if (fish) worker.postMessage({ type: 'fish', list: fish() })
  }
  if (fish) raf = requestAnimationFrame(sendFish)

  const ro = new ResizeObserver(() => {
    fit()
    worker.postMessage({ type: 'size', size: size() })
  })
  ro.observe(place)
  return () => {
    ro.disconnect()
    cancelAnimationFrame(raf)
    worker.postMessage({ type: 'stop' })
    window.setTimeout(() => worker.terminate(), 200)
    bg.remove()
    front.remove()
    stopWater()
  }
}
