import { useEffect, useRef, useState } from 'react'
import { ANTNEST, startAntNest } from '../ascii/scenes/antnest'
import type { Farm } from '../antfarm/farm'

type Props = {
  farm: Farm
  others: string[]
  onLeave: () => void
}

/** food older than this is not put on the ground again when the page opens */
const FOOD_FRESH_MS = 5 * 60_000

/** Ant farm: empty until someone buys a queen. Then the nest is dug by her ants (src/ascii/scenes/antnest.ts, dig mode). */
export default function AntFarmView({ farm, others, onLeave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const runRef = useRef<ReturnType<typeof startAntNest> | null>(null)
  const farmRef = useRef(farm)
  farmRef.current = farm
  const hasQueen = farm.queenAt > 0
  const [now, setNow] = useState(() => Date.now())
  const boosting = farm.boostUntil > now

  // a clock for the boost countdown (only while it runs)
  useEffect(() => {
    if (farm.boostUntil <= Date.now()) return
    setNow(Date.now())
    const t = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [farm.boostUntil])

  // the ground is there from the start (solid soil, nothing dug); the queen comes later
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    ANTNEST.showLabel = false
    ANTNEST.surfaceStart = true // the queen walks in from the surface, workers come out and dig
    ANTNEST.ants = 6 // how many workers come out one by one
    const run = startAntNest(c)
    runRef.current = run
    run.digFromStart()
    if (farmRef.current.queenAt > 0) run.callQueen()
    if (import.meta.env.DEV) (window as unknown as { __antRun?: typeof run }).__antRun = run
    return () => {
      runRef.current = null
      run.stop()
    }
  }, [])

  // the queen was bought: she comes in at the surface
  useEffect(() => {
    if (hasQueen) runRef.current?.callQueen()
  }, [hasQueen])

  // her first egg, and the food on the ground (each pile once, at its own spot); both wait until the nest world is ready
  const eggDone = useRef(false)
  const fed = useRef(new Set<string>())
  useEffect(() => {
    if (!hasQueen) {
      eggDone.current = false
      fed.current.clear()
      return
    }
    const t = window.setInterval(() => {
      const run = runRef.current
      if (!run) return
      if (!eggDone.current && run.eggAtQueen()) eggDone.current = true
      for (const f of farmRef.current.foods) {
        if (fed.current.has(f.id) || f.at < Date.now() - FOOD_FRESH_MS) continue
        if (run.dropFoodFrac(f.x)) fed.current.add(f.id)
        else break // not ready yet: try again next round
      }
    }, 700)
    return () => window.clearInterval(t)
  }, [hasQueen])

  // boost: everything runs twice as fast
  useEffect(() => {
    runRef.current?.setSpeed(boosting ? 2 : 1)
  }, [boosting, hasQueen])

  const left = Math.max(0, Math.ceil((farm.boostUntil - now) / 1000))
  return (
    <div className="env-view">
      <div className="env-bar">
        <span>
          ~ ant farm
          {boosting && <small className="muted"> · boost x2 · {left}s</small>}
          {others.length > 0 && <small className="muted"> · with {others.join(', ')}</small>}
        </span>
        <button className="btn ghost" onClick={onLeave}>
          Leave
        </button>
      </div>
      <div className="env-stage">
        <canvas ref={canvas} className="env-canvas" />
      </div>
      {!hasQueen && <div className="env-note">no ants yet · buy a queen in $ spend</div>}
    </div>
  )
}
