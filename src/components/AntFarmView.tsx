import { useEffect, useRef, useState } from 'react'
import type { Farm } from '../antfarm/farm'
import { nestEngine } from '../antfarm/nestEngine'

type Props = {
  farm: Farm
  /** the nest runs in the admin's browser: without the admin the colony rests */
  adminOnline: boolean
  others: string[]
  onLeave: () => void
}

/** Ant farm: empty until someone buys a queen. The nest itself lives in src/antfarm/nestEngine.ts (useNest.ts). */
export default function AntFarmView({ farm, adminOnline, others, onLeave }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => Date.now())
  const boosting = farm.boostUntil > now

  // a clock for the boost countdown (only while it runs)
  useEffect(() => {
    if (farm.boostUntil <= Date.now()) return
    setNow(Date.now())
    const t = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [farm.boostUntil])

  useEffect(() => nestEngine.show(stage.current!), [])

  const left = Math.max(0, Math.ceil((farm.boostUntil - now) / 1000))
  return (
    <div className="env-view">
      <div className="env-bar">
        <span>
          ~ ant farm
          {!adminOnline && <small className="muted"> · the admin is not here: the colony rests</small>}
          {adminOnline && boosting && <small className="muted"> · boost x2 · {left}s</small>}
          {others.length > 0 && <small className="muted"> · with {others.join(', ')}</small>}
        </span>
        <button className="btn ghost" onClick={onLeave}>
          Leave
        </button>
      </div>
      <div className="env-stage" ref={stage} />
      {!farm.queenAt && <div className="env-note">no ants yet · buy a queen in $ spend</div>}
    </div>
  )
}
