import { useEffect, useRef, useState } from 'react'
import { ANTNEST, startAntNest } from '../ascii/scenes/antnest'
import type { Farm } from '../antfarm/farm'

type Props = {
  farm: Farm
  /** the server: the nest is kept per server (NOT by farm.made, which changes when two farms merge) */
  farmKey: string
  others: string[]
  onLeave: () => void
}

/** food older than this is not put on the ground again when the page opens */
const FOOD_FRESH_MS = 5 * 60_000

type Run = ReturnType<typeof startAntNest>
/** the nest that lives on while nobody looks at it: leaving the room only hides the canvas (the colony keeps running
 *  without drawing); coming back puts the same canvas back. One farm per page (the key = the server). */
type Kept = { key: string; canvas: HTMLCanvasElement; run: Run; born: number; eggDone: boolean; fed: Set<string> }
let keptNest: Kept | null = null

/** Ant farm: empty until someone buys a queen. Then the nest is dug by her ants (src/ascii/scenes/antnest.ts, dig mode). */
export default function AntFarmView({ farm, farmKey, others, onLeave }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const runRef = useRef<Run | null>(null)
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
    const host = stage.current
    if (!host) return
    let k = keptNest
    if (k && k.key !== farmKey) {
      // another farm (another server): the old nest is gone
      k.run.stop()
      k = keptNest = null
    }
    if (k) {
      // the same nest as before: put its canvas back and draw again
      host.appendChild(k.canvas)
      k.run.setIdle(false)
    } else {
      const c = document.createElement('canvas')
      c.className = 'env-canvas'
      host.appendChild(c)
      ANTNEST.showLabel = false
      ANTNEST.surfaceStart = true // the queen walks in from the surface, workers come out and dig
      ANTNEST.ants = 2 // only 2 workers at the start (they do every job in turn); all the others are born from the queen's eggs
      ANTNEST.flexWorkers = true
      ANTNEST.pileLook = 8 // 1 bought food = 1 unit, drawn as a small pile
      const run = startAntNest(c)
      run.digFromStart()
      if (farmRef.current.queenAt > 0) run.callQueen()
      k = keptNest = { key: farmKey, canvas: c, run, born: Date.now(), eggDone: false, fed: new Set() }
    }
    runRef.current = k.run
    if (import.meta.env.DEV) (window as unknown as { __antRun?: Run }).__antRun = k.run
    const mine = k
    return () => {
      runRef.current = null
      // leaving the room: the nest is NOT stopped, it only stops drawing (and its canvas leaves the page)
      mine.run.setIdle(true)
      mine.canvas.remove()
    }
  }, [])

  // the queen was bought: she comes in at the surface
  useEffect(() => {
    if (hasQueen) runRef.current?.callQueen()
  }, [hasQueen])

  // her first egg (free), and the food on the ground (each pile once, at its own spot); both wait until the nest world is ready
  useEffect(() => {
    if (!hasQueen) return
    const t = window.setInterval(() => {
      const run = runRef.current
      const k = keptNest
      if (!run || !k) return
      if (!k.eggDone && run.eggAtQueen()) k.eggDone = true // her first egg is free
      // every bought food is ONE unit (drawn as a small pile); food bought while I was away is put down now
      for (const f of farmRef.current.foods) {
        if (k.fed.has(f.id) || f.at < k.born - FOOD_FRESH_MS) continue
        if (run.dropFoodFrac(f.x, 1)) k.fed.add(f.id)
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
      <div className="env-stage" ref={stage} />
      {!hasQueen && <div className="env-note">no ants yet · buy a queen in $ spend</div>}
    </div>
  )
}
