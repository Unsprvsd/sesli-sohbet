// AQUARIUM — the first "environment": the fish v2 swimming in the middle of the screen.
// Looks and swimming come from the fish v2 settings (FISH2, tuned in the studio);
// here only: which fish live in the tank. Just watching for now (no feeding, no catching).
// Each person's fish swim on their own (not the same positions for everyone).

import { Fish2, Fish2Layer } from './fish2'

export const AQUARIUM = {
  /** one fish of each kind (KINDS keys in fish2.ts), video skin */
  kinds: ['rainbow-video', 'angel-video', 'clown-video'],
}

export function startAquarium(canvas: HTMLCanvasElement) {
  const layer = new Fish2Layer(canvas)
  let raf = 0
  let last = performance.now()
  let wait = 0.2
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    // the stage may still be 0 px wide right after it opens: wait until it has a size
    if (!layer.fish.length && layer.W > 0 && layer.H > 0 && (wait -= dt) <= 0)
      layer.fish = AQUARIUM.kinds.map((k) => new Fish2(layer.W, layer.H, k))
    layer.update(dt)
    layer.draw()
  }
  const ro = new ResizeObserver(() => layer.resize())
  ro.observe(canvas)
  raf = requestAnimationFrame(loop)
  return {
    stop: () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    },
  }
}
