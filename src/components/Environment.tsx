import { useEffect, useRef } from 'react'
import { startAquarium } from '../ascii/scenes/aquarium'

/** Environments: a live scene in the middle of the screen. You stay in your voice room. */
export const ENVIRONMENTS = [{ id: 'aquarium', name: 'aquarium' }] as const

export type EnvId = (typeof ENVIRONMENTS)[number]['id']

export const isEnvId = (v: unknown): v is EnvId => ENVIRONMENTS.some((e) => e.id === v)

type Props = {
  env: EnvId
  /** other people in this environment (names) */
  others: string[]
  onLeave: () => void
}

export default function Environment({ env, others, onLeave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!canvas.current || env !== 'aquarium') return
    const run = startAquarium(canvas.current)
    return () => run.stop()
  }, [env])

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
    </div>
  )
}
