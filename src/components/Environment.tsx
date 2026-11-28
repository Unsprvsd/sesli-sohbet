import { useEffect, useRef } from 'react'
import { startAquarium } from '../ascii/scenes/aquarium'
import { sheetKind, type Tank } from '../aquarium/tank'

/** Environments: a live scene in the middle of the screen. You stay in your voice room. */
export const ENVIRONMENTS = [{ id: 'aquarium', name: 'aquarium' }] as const

export type EnvId = (typeof ENVIRONMENTS)[number]['id']

export const isEnvId = (v: unknown): v is EnvId => ENVIRONMENTS.some((e) => e.id === v)

type Props = {
  env: EnvId
  /** the shared tank (null = not received yet) */
  tank: Tank | null
  /** is the admin online (the tank comes from the admin) */
  adminOnline: boolean
  /** other people in this environment (names) */
  others: string[]
  onLeave: () => void
}

export default function Environment({ env, tank, adminOnline, others, onLeave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const runRef = useRef<ReturnType<typeof startAquarium> | null>(null)
  const tankRef = useRef(tank)
  tankRef.current = tank

  useEffect(() => {
    if (!canvas.current || env !== 'aquarium') return
    const run = startAquarium(canvas.current)
    runRef.current = run
    if (tankRef.current) run.setFish(tankRef.current.fish.map((f) => ({ id: f.id, kind: sheetKind(f.kind), lastFedAt: f.lastFedAt, bornAt: f.bornAt, feeds: f.feeds })))
    return () => {
      runRef.current = null
      run.stop()
    }
  }, [env])

  // Update the fish when the tank changes (the canvas keeps running).
  useEffect(() => {
    runRef.current?.setFish((tank?.fish ?? []).map((f) => ({ id: f.id, kind: sheetKind(f.kind), lastFedAt: f.lastFedAt, bornAt: f.bornAt, feeds: f.feeds })))
  }, [tank])

  let note = ''
  if (!tank && !adminOnline) note = 'the aquarium opens when the admin is online'
  else if (!tank || tank.fish.length === 0) note = 'the tank is empty'

  const info = ENVIRONMENTS.find((e) => e.id === env)
  return (
    <div className="env-view">
      <div className="env-bar">
        <span>
          ~ {info?.name}
          {others.length > 0 && <small className="muted"> · with {others.join(', ')}</small>}
        </span>
        <button className="btn ghost" onClick={onLeave}>
          Leave
        </button>
      </div>
      <canvas ref={canvas} className="env-canvas" />
      {note && <div className="env-note">{note}</div>}
    </div>
  )
}
