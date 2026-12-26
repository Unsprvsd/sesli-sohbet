// Reel version of src/aquarium/tankWorker.ts: draws one tank layer ('bg' or 'plants') in its
// own thread, on its OWN OffscreenCanvas, and sends every frame to the page as a picture
// (so the page can copy it into the reel). Follows the fake clock (workerClock.ts).
// Messages in:  { type: 'start', size, font, part, seed, items?, swayMul? }  { type: 'size', size }
//               { type: 'fish', list }  { type: 'seed', seed }  { type: 'stop' }  + clock messages
// Messages out: { type: 'frame', bmp }  { type: 'depth', map }  { type: 'clock-done' }

/// <reference lib="webworker" />
import { hooks } from './workerClock' // FIRST: the tank must read time through it
import { TANKVIEW, runTankView } from '../src/ascii/scenes/tankview'
import { decorForCached } from '../src/ascii/scenes/decorSeed'
import { DECOR, decorProbe } from '../src/ascii/scenes/decor'
import type { FishNear, ProbeEntry } from '../src/ascii/scenes/decor'
import fontUrl from '../src/assets/fonts/JetBrainsMono-Regular.woff2?url'

type Size = { W: number; H: number; dpr: number }

let size: Size = { W: 0, H: 0, dpr: 1 }
let fonts = 'loading'
const onResize: (() => void)[] = []
let stop: (() => void) | null = null
let fish: FishNear[] = []
let seed = 0
let probe: Map<string, ProbeEntry> | null = null // push / spring numbers since the last picture (probe on)
let sinceSeed = 0 // frames drawn since the last seed change (the page waits for the new tank)
let shown: OffscreenCanvas | null = null // the layer this worker draws

hooks.afterFrame = async () => {
  if (!shown || !shown.width || !shown.height) return
  const bmp = await createImageBitmap(shown)
  sinceSeed++
  const list = probe ? [...probe.values()] : undefined
  probe?.clear()
  self.postMessage({ type: 'frame', bmp, seed, n: sinceSeed, probe: list }, [bmp])
}

self.addEventListener('message', async (e: MessageEvent) => {
  const m = e.data
  if (m.type === 'start') {
    size = m.size
    seed = m.seed ?? 0
    if (m.probe) {
      // collision reels: report every stem (and every leaf / tentacle that moves)
      probe = new Map()
      decorProbe.on = (e) => { if (e.part === 'stem' || e.goal !== 0 || e.p !== 0) probe!.set(`${e.part}${e.key}`, e) }
    }
    if (m.swayMul && m.swayMul !== 1) {
      // reels: this worker's own copy of the plant settings moves more (the app is unchanged);
      // leaves flutter a bit more too, but less than the stems (stays calm, not jittery)
      DECOR.sway *= m.swayMul
      DECOR.flutter *= Math.sqrt(m.swayMul)
      DECOR.anemWave *= Math.sqrt(m.swayMul)
    }
    if (m.glowMul && m.glowMul !== 1) {
      // reels: stronger plant glow in this worker's own copy (the app is unchanged)
      DECOR.plantGlow *= m.glowMul
      DECOR.navyGlow *= 1.4
    }
    if (m.letter) {
      // reels: bigger letters in this worker's own copy (pebbles grow along)
      TANKVIEW.pebbleFont = Math.round((TANKVIEW.pebbleFont * m.letter) / TANKVIEW.fontSize)
      TANKVIEW.fontSize = m.letter
    }
    try {
      const face = new FontFace('JetBrains Mono', `url(${fontUrl})`, { weight: '400' })
      await face.load()
      ;(self as unknown as { fonts: FontFaceSet }).fonts.add(face)
      fonts = 'loaded'
    } catch {
      fonts = 'failed'
    }
    const canvas = new OffscreenCanvas(1, 1)
    const bg = new OffscreenCanvas(1, 1)
    shown = m.part === 'bg' ? bg : canvas
    stop = runTankView({
      canvas,
      bg,
      part: m.part,
      size: () => size,
      font: m.font,
      fontsStatus: () => fonts,
      mk: () => new OffscreenCanvas(1, 1),
      onResize: (cb) => {
        onResize.push(cb)
        return () => {}
      },
      fish: () => fish,
      onDepth: (dm) => {
        const d = dm.d.slice()
        self.postMessage({ type: 'depth', map: { ...dm, d } }, [d.buffer])
      },
    }, m.items ? () => m.items : () => decorForCached(seed)) // items = a fixed list (e.g. one plant alone)
  } else if (m.type === 'seed') {
    seed = m.seed ?? 0
    sinceSeed = 0
  } else if (m.type === 'fish') {
    fish = m.list
  } else if (m.type === 'size') {
    size = m.size
    for (const cb of onResize) cb()
  } else if (m.type === 'stop') {
    stop?.()
    self.close()
  }
})
