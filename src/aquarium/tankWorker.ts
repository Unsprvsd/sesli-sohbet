// AQUARIUM TANK IN A WEB WORKER — draws the tank view (water, light, floor, stones, plants)
// on its own thread with OffscreenCanvas, so the page's main thread stays free for the
// fish, the animals, clicks and the rest of the app. Started by tankInWorker.ts.
// Messages in:  { type: 'start', canvas?, bg?, size, font, part }  (OffscreenCanvas; part = 'bg' | 'plants':
//               two workers draw the two layers at the same time, see tankInWorker.ts)
//               { type: 'size', size }   { type: 'stop' }   { type: 'fish', list }  (FishNear[])
//               { type: 'seed', seed }  (decor seed, 0 = standard; also in 'start')
// Messages out: { type: 'depth', map }  (DepthMap, see depthmap.ts)

/// <reference lib="webworker" />
import { runTankView } from '../ascii/scenes/tankview'
import { decorForCached } from '../ascii/scenes/decorSeed'
import type { FishNear } from '../ascii/scenes/decor'
import fontUrl from '../assets/fonts/JetBrainsMono-Regular.woff2?url'

type Size = { W: number; H: number; dpr: number }

let size: Size = { W: 0, H: 0, dpr: 1 }
let fonts = 'loading'
const onResize: (() => void)[] = []
let stop: (() => void) | null = null
/** the fish positions from the page (plants bend away from them) */
let fish: FishNear[] = []
/** the tank's decor seed */
let seed = 0

self.onmessage = async (e: MessageEvent) => {
  const m = e.data
  if (m.type === 'start') {
    size = m.size
    seed = m.seed ?? 0
    // the app font in this thread too (workers do not see the page's @font-face)
    try {
      const face = new FontFace('JetBrains Mono', `url(${fontUrl})`, { weight: '400' })
      await face.load()
      ;(self as unknown as { fonts: FontFaceSet }).fonts.add(face)
      fonts = 'loaded'
    } catch {
      fonts = 'failed' // falls back to the next font in the list
    }
    stop = runTankView({
      // the layer this worker does not draw gets a tiny stand-in canvas
      canvas: m.canvas ?? new OffscreenCanvas(1, 1),
      bg: m.bg ?? new OffscreenCanvas(1, 1),
      part: m.part ?? 'all',
      size: () => size,
      font: m.font,
      fontsStatus: () => fonts,
      mk: () => new OffscreenCanvas(1, 1),
      onResize: (cb) => {
        onResize.push(cb)
        return () => {}
      },
      fish: () => fish,
      // the decor depth map goes to the page (fish swim behind the decor), a copy each time
      onDepth: (dm) => {
        const d = dm.d.slice()
        self.postMessage({ type: 'depth', map: { ...dm, d } }, [d.buffer])
      },
    }, () => decorForCached(seed))
  } else if (m.type === 'seed') {
    seed = m.seed ?? 0
  } else if (m.type === 'fish') {
    fish = m.list
  } else if (m.type === 'size') {
    size = m.size
    for (const cb of onResize) cb()
  } else if (m.type === 'stop') {
    stop?.()
    self.close()
  }
}
