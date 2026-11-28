// AQUARIUM — the first "environment": the fish v2 swimming in the middle of the screen.
// Looks and swimming come from the fish v2 settings (FISH2, tuned in the studio);
// which fish live in the tank comes from the shared tank (see src/aquarium/).
// Each person's fish swim on their own (not the same positions for everyone).

import { Fish2, Fish2Layer } from './fish2'
import { fullness } from '../../aquarium/tank'

export const AQUARIUM = {}

export type TankFishInfo = { id: string; kind: string; lastFedAt: number }

export function startAquarium(canvas: HTMLCanvasElement) {
  const layer = new Fish2Layer(canvas)
  const fishById = new Map<string, Fish2>()
  // wanted fish; applied once the stage has a size
  let wanted: TankFishInfo[] = []
  let dirty = false

  const apply = () => {
    dirty = false
    const ids = new Set(wanted.map((f) => f.id))
    for (const id of [...fishById.keys()]) if (!ids.has(id)) fishById.delete(id)
    for (const f of wanted) {
      if (!fishById.has(f.id)) fishById.set(f.id, new Fish2(layer.W, layer.H, f.kind))
    }
    // keep the order of the list
    layer.fish = wanted.map((f) => fishById.get(f.id)!)
    mood()
  }

  // hungry fish swim slower, empty ones are sad (checked about once a second)
  const mood = () => {
    const now = Date.now()
    for (const f of wanted) {
      const fish = fishById.get(f.id)
      if (!fish) continue
      const full = fullness(f, now)
      fish.speedMul = full >= 0.25 ? 1 : 0.35 + 0.65 * (full / 0.25)
      fish.sad = full <= 0
    }
  }
  let moodAt = 0

  let raf = 0
  let last = performance.now()
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    // the stage may still be 0 px wide right after it opens: wait until it has a size
    if (dirty && layer.W > 0 && layer.H > 0) apply()
    if (now - moodAt > 1000) {
      moodAt = now
      mood()
    }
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
    /** Make the tank show exactly these fish (existing ones keep swimming). */
    setFish: (list: TankFishInfo[]) => {
      wanted = list
      dirty = true
      if (layer.W > 0 && layer.H > 0) apply()
    },
  }
}
