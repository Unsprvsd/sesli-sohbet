import { useEffect, useRef, useState } from 'react'
import { ANTNEST, startAntNest } from '../ascii/scenes/antnest'
import type { Farm } from '../antfarm/farm'
import { loadProgress, storeProgress } from '../antfarm/nestSave'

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
type Kept = { key: string; canvas: HTMLCanvasElement; run: Run; born: number; eggDone: boolean; fed: Set<string>; w: number; h: number; stretch: number; stop: () => void }
let keptNest: Kept | null = null

/** the progress is saved this often, and when the page is hidden or closed (antfarm/nestSave.ts) */
const SAVE_MS = 5000

/** the nest keeps its size for ever; the canvas is stretched to fill the room (a new window size must never start a new nest) */
function fit(k: Kept, host: HTMLElement) {
  const W = host.clientWidth, H = host.clientHeight
  if (!W || !H) return
  k.stretch = Math.min(W / k.w, H / k.h)
  Object.assign(k.canvas.style, {
    inset: 'auto', left: `${(W - k.w * k.stretch) / 2}px`, top: `${(H - k.h * k.stretch) / 2}px`,
    width: `${k.w}px`, height: `${k.h}px`, transformOrigin: '0 0', transform: `scale(${k.stretch})`,
  })
}

/** start the nest of this server: where it was, or solid ground if there is nothing saved */
function openNest(key: string, host: HTMLElement): Kept {
  const old = loadProgress(key)
  const canvas = document.createElement('canvas')
  canvas.className = 'env-canvas'
  const w = old?.nest.w ?? Math.max(640, host.clientWidth), h = old?.nest.h ?? Math.max(360, host.clientHeight)
  const k = { key, canvas, w, h, stretch: 1, born: old?.born ?? Date.now(), eggDone: old?.eggDone ?? false, fed: new Set(old?.fed ?? []) } as Kept
  fit(k, host)
  host.appendChild(canvas)
  k.run = startAntNest(canvas, undefined, { save: old?.nest, stretch: () => k.stretch })
  const keep = () => {
    const nest = k.run.save()
    if (nest) storeProgress(key, { nest, born: k.born, eggDone: k.eggDone, fed: [...k.fed].slice(-200) })
  }
  const timer = window.setInterval(keep, SAVE_MS)
  const onHide = () => {
    if (document.hidden) keep()
  }
  window.addEventListener('pagehide', keep)
  document.addEventListener('visibilitychange', onHide)
  k.stop = () => {
    keep()
    window.clearInterval(timer)
    window.removeEventListener('pagehide', keep)
    document.removeEventListener('visibilitychange', onHide)
    k.run.stop()
  }
  return k
}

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
      // another farm (another server): this one is saved and stopped
      k.stop()
      k = keptNest = null
    }
    if (k) {
      // the same nest as before: put its canvas back and draw again
      fit(k, host)
      host.appendChild(k.canvas)
      k.run.setIdle(false)
    } else {
      ANTNEST.showLabel = false
      ANTNEST.surfaceStart = true // the queen walks in from the surface, workers come out and dig
      ANTNEST.ants = 2 // only 2 workers at the start (they do every job in turn); all the others are born from the queen's eggs
      ANTNEST.flexWorkers = true
      ANTNEST.pileLook = 8 // 1 bought food = 1 unit, drawn as a small pile
      k = keptNest = openNest(farmKey, host)
      k.run.digFromStart()
      if (farmRef.current.queenAt > 0) k.run.callQueen()
    }
    runRef.current = k.run
    if (import.meta.env.DEV) (window as unknown as { __antRun?: Run }).__antRun = k.run
    const mine = k
    const ro = new ResizeObserver(() => fit(mine, host))
    ro.observe(host)
    return () => {
      ro.disconnect()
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
