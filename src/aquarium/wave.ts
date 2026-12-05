// WAVE — double-click in the aquarium: a ring runs out from that spot.
// When the ring reaches a fish, the fish darts to the other side of the tank (closer = faster
// and longer); the plants sway as the ring passes. Everything fades with time and distance.
// For now only on my own screen (not sent to the others). Settings: DECOR.wave* / flee*
// (studio "aquarium decor" → folder "wave (double-click)"). Used by the app + the studio.

import { DECOR, waveAmp, waveRadius, type FishNear } from '../ascii/scenes/decor'
import { FISH2, type Fish2 } from '../ascii/scenes/fish2'
import { tankBoxAt } from '../ascii/scenes/tankview'

type Wave = { x: number; y: number; at: number; hit: Set<Fish2> }

export function makeWaves() {
  let waves: Wave[] = []
  const age = (w: Wave, now: number) => (now - w.at) / 1000
  /** waves this old are too weak to see */
  const maxAge = () => Math.max(1, DECOR.waveLife * 4)

  return {
    /** start a wave at x, y (canvas px of the fish layer) */
    add(x: number, y: number) {
      waves.push({ x, y, at: performance.now(), hit: new Set() })
      if (waves.length > 8) waves.shift()
    },
    /** every frame: the ring reaches fish -> they flee (each fish once per wave) */
    tick(fish: Fish2[], W: number, H: number) {
      if (!waves.length) return
      const now = performance.now()
      waves = waves.filter((w) => age(w, now) < maxAge())
      const box = tankBoxAt(W, H, 0)
      const Ht = Math.max(1, box.floor - box.top)
      for (const w of waves) {
        const a = age(w, now)
        const R = waveRadius(a, Ht)
        for (const f of fish) {
          if (w.hit.has(f)) continue
          // a fish deep in the tank is farther from the glass where the wave starts
          const d = Math.hypot(f.x - w.x, f.y - w.y, f.zn * FISH2.tankDepth * H * 0.6)
          if (R < d) continue
          w.hit.add(f)
          const amp = waveAmp(a, d, Ht)
          if (amp < 0.12) continue // too weak by now: the fish does not care
          // fish are jumpy: half the wave strength already gives a full dart
          const k = Math.min(1, amp * 2.5)
          f.scare(w.x, w.y, DECOR.fleeSpeed * k, DECOR.fleeTime * (0.4 + 0.6 * k), W)
        }
      }
    },
    /** the waves as the plants see them (front-glass px; age in `w`) */
    near(): FishNear[] {
      const now = performance.now()
      return waves.map((w) => ({ X: w.x, Y: w.y, t: 0, r: 0, w: age(w, now) }))
    },
  }
}
