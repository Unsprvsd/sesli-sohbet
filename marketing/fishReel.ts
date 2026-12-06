// Fish for reels: each fish in its OWN worker (fishWorkerReel.ts), so 3 fish are drawn at the
// same time on 3 CPU cores. Each worker's picture goes on its own canvas in the stage; the
// canvases are kept in depth order (far fish first = under the near ones). Follows the fake
// clock (clock.ts -> workerHooks).

import { workerHooks } from './clock'

export type FishReelOptions = {
  which: 'clown' | 'angel' | 'rainbow'
  count: number
  letter: number // letter size (css px)
  sizeMul: number // times the studio fish size
  cellFill: number // 0..1 letter cells tinted with their colour (solid body)
}

export function startFishReel(place: HTMLCanvasElement, o: FishReelOptions) {
  const parent = place.parentElement!
  const size = { W: place.clientWidth, H: place.clientHeight, dpr: window.devicePixelRatio || 1 }
  const font = getComputedStyle(place).fontFamily || 'monospace'

  const fishes = Array.from({ length: o.count }, () => {
    const out = document.createElement('canvas')
    parent.insertBefore(out, place)
    const g = out.getContext('2d')!
    const w = new Worker(new URL('./fishWorkerReel.ts', import.meta.url), { type: 'module' })
    const me = { w, out, pos: null as { x: number; y: number; z: number } | null, done: null as (() => void) | null }
    w.onmessage = (e: MessageEvent) => {
      const m = e.data
      if (m.type === 'frame') {
        const b = m.bmp as ImageBitmap
        if (out.width !== b.width || out.height !== b.height) { out.width = b.width; out.height = b.height }
        g.clearRect(0, 0, out.width, out.height)
        g.drawImage(b, 0, 0)
        b.close()
        me.pos = m.fish
        reorder()
      } else if (m.type === 'error') {
        console.error('fish worker:', m.msg)
        ;(window as unknown as { __fishWorkerError?: string }).__fishWorkerError = m.msg
      } else if (m.type === 'clock-done') {
        me.done?.()
        me.done = null
      }
    }
    w.postMessage({ type: 'start', which: o.which, size, font, letter: o.letter, sizeMul: o.sizeMul, cellFill: o.cellFill })
    return me
  })

  // far fish (bigger z) first in the page = drawn under the near ones
  let lastOrder = ''
  function reorder() {
    const sorted = [...fishes].sort((a, b) => (b.pos?.z ?? 0) - (a.pos?.z ?? 0))
    const key = sorted.map((f) => fishes.indexOf(f)).join(',')
    if (key === lastOrder) return
    lastOrder = key
    for (const f of sorted) parent.insertBefore(f.out, place)
  }

  const hook = {
    freeze: () => { for (const f of fishes) f.w.postMessage({ type: 'clock-freeze' }) },
    unfreeze: () => { for (const f of fishes) f.w.postMessage({ type: 'clock-unfreeze' }) },
    step: async (ms: number) => {
      await Promise.all(fishes.map((f) => new Promise<void>((r) => {
        f.done = r
        f.w.postMessage({ type: 'clock-step', ms })
      })))
    },
  }
  workerHooks.add(hook)

  return {
    stop: () => {
      workerHooks.delete(hook)
      for (const f of fishes) f.w.postMessage({ type: 'stop' })
      window.setTimeout(() => fishes.forEach((f) => f.w.terminate()), 200)
      for (const f of fishes) f.out.remove()
    },
    /** the first fish (the camera can follow it) */
    focus: () => fishes[0].pos,
  }
}
