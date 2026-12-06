// ONE fish v3 in its own worker (reels): the unchanged fish code (fish3.ts) runs here on an
// OffscreenCanvas thanks to domShim.ts; every frame goes back to the page as a picture, with
// where the fish is (for the depth order of the fish canvases and the follow camera).
// Follows the fake clock (workerClock.ts).
// Messages in:  { type: 'start', which, size: { W, H, dpr }, font, letter, sizeMul, cellFill }
//               { type: 'stop' }  + clock messages
// Messages out: { type: 'frame', bmp, fish: { x, y, z } | null }  { type: 'clock-done' }

/// <reference lib="webworker" />
import { shim } from './domShim' // FIRST: the fish code needs document / Image / ...
import { hooks } from './workerClock' // and must read time through the fake clock
import { FISH3, FISH3_ANGEL, FISH3_RAINBOW, startFish3 } from '../src/ascii/scenes/fish3'
import fontUrl from '../src/assets/fonts/JetBrainsMono-Regular.woff2?url'

type Run = ReturnType<typeof startFish3>
let run: Run | null = null
let canvas: OffscreenCanvas | null = null

hooks.afterFrame = async () => {
  if (!canvas || !run || !canvas.width || !canvas.height) return
  const bmp = await createImageBitmap(canvas)
  const f = run.layer.fish[0]
  self.postMessage({ type: 'frame', bmp, fish: f ? { x: f.x, y: f.y, z: f.zPos } : null }, [bmp])
}

self.addEventListener('message', (e: MessageEvent) => {
  // errors inside an async handler are silent: send them to the page instead
  onMessage(e.data).catch((err) => self.postMessage({ type: 'error', msg: String(err?.stack ?? err) }))
})

async function onMessage(m: { type: string; [k: string]: any }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (m.type === 'start') {
    shim.dpr = m.size.dpr
    shim.font = m.font
    try {
      const face = new FontFace('JetBrains Mono', `url(${fontUrl})`, { weight: '400' })
      await face.load()
      ;(self as unknown as { fonts: FontFaceSet }).fonts.add(face)
    } catch {
      // falls back to the next font in the list
    }
    // this worker's copy of the fish settings: big fish, small letters, solid cells
    const S = { clown: FISH3, angel: FISH3_ANGEL, rainbow: FISH3_RAINBOW }[m.which as 'clown' | 'angel' | 'rainbow']
    S.fontSize = m.letter
    S.sizeMul = S.sizeMul * m.sizeMul
    S.cellFill = m.cellFill
    const W = m.size.W, H = m.size.H
    canvas = new OffscreenCanvas(1, 1)
    Object.defineProperty(canvas, 'clientWidth', { get: () => W })
    Object.defineProperty(canvas, 'clientHeight', { get: () => H })
    run = startFish3(canvas as unknown as HTMLCanvasElement, m.which) // makes ONE fish (own random pattern)
    const fl = run.layer
    // water box = almost the whole scene area; further back = a bit smaller (a little depth)
    const box = (z: number) => {
      const k = 1 - 0.15 * Math.max(0, Math.min(1, z))
      return { top: H / 2 - H * 0.46 * k, floor: H / 2 + H * 0.46 * k, left: W / 2 - W * 0.5 * k, right: W / 2 + W * 0.5 * k }
    }
    fl.boxAt = box
    fl.surfaceAt = (z) => box(z).top
  } else if (m.type === 'stop') {
    run?.stop()
    self.close()
  }
}
