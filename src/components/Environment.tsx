import { useEffect, useRef } from 'react'
import { startAquarium } from '../ascii/scenes/aquarium'
import { startTankViewFast } from '../aquarium/tankInWorker'
import { sheetKind, type Tank } from '../aquarium/tank'
import type { FedEvent } from '../aquarium/useTank'
import type { AquaListener, AquaMsg } from '../lobby'
import { newId } from '../server'
import AntFarmView from './AntFarmView'
import type { Farm } from '../antfarm/farm'

/** Environments: a live scene in the middle of the screen. You stay in your voice room. */
export const ENVIRONMENTS = [
  { id: 'aquarium', name: 'aquarium' },
  { id: 'antfarm', name: 'ant farm' },
] as const

export type EnvId = (typeof ENVIRONMENTS)[number]['id']

export const isEnvId = (v: unknown): v is EnvId => ENVIRONMENTS.some((e) => e.id === v)

type Props = {
  env: EnvId
  /** the shared tank (null = not received yet) */
  tank: Tank | null
  /** decor seed to show (the tank's, or the admin's preview); 0 = standard */
  seed: number
  /** is the admin online (the tank comes from the admin) */
  adminOnline: boolean
  /** other people in this environment (names) */
  others: string[]
  onLeave: () => void
  /** the shared ant farm (only used when env is 'antfarm') */
  farm: Farm
  /** which server the farm belongs to (the running nest is kept per server) */
  farmKey: string
  /** I hold food: the pointer is a pellet and a click drops it */
  holding: boolean
  onStopHolding: () => void
  /** drop food at x, y (0..1); the answer comes later */
  onDrop: (reqId: string, x: number, y: number) => Promise<{ ok: true } | { ok: false; reason: string }>
  /** subscribe to food dropped by anyone ("stop listening" is returned) */
  onFed: (fn: (e: FedEvent) => void) => () => void
  /** a fish got to my food first */
  onAte: (reqId: string, fishId: string) => void
  /** subscribe to loud voices: a wave from the left at screen height `clientY` (the loud
   *  person's voice room row in the sidebar; null = use `y`, 0..1 of the water), p = strength */
  onLoud?: (fn: (clientY: number | null, y: number, p: number) => void) => () => void
  /** shared swimming: I lead (my fish positions go to the others) */
  leader: boolean
  sendAqua: (msg: AquaMsg) => void
  onAqua: (fn: AquaListener) => () => void
}

/** the leading screen sends where the fish are this often (ms) */
const SWIM_EVERY = 250
/** my pointer pellet goes to the others at most this often (ms) */
const LURE_EVERY = 100

export default function Environment({ env, tank, seed, adminOnline, others, onLeave, farm, farmKey, holding, onStopHolding, onDrop, onFed, onAte, onLoud, leader, sendAqua, onAqua }: Props) {
  const ateRef = useRef(onAte)
  ateRef.current = onAte
  const canvas = useRef<HTMLCanvasElement>(null)
  /** the tank box (surface, beams, floor) behind the fish */
  const back = useRef<HTMLCanvasElement>(null)
  const runRef = useRef<ReturnType<typeof startAquarium> | null>(null)
  const tankRef = useRef(tank)
  tankRef.current = tank
  const seedRef = useRef(seed)
  seedRef.current = seed
  const holdingRef = useRef(holding)
  holdingRef.current = holding
  const stopRef = useRef(onStopHolding)
  stopRef.current = onStopHolding
  const dropping = useRef(false)

  // Food dropped by anyone: show the pellet (the same reqId only makes one pellet).
  useEffect(() => {
    if (env !== 'aquarium') return
    return onFed((e) => {
      if (e.fishId) runRef.current?.assignPellet(e.reqId, e.fishId)
      else runRef.current?.addPellet({ id: e.reqId, x: e.x, y: e.y, mine: e.mine })
    })
  }, [env, onFed])

  // Shared swimming: the leader sends the fish a few times a second (only when someone
  // else is here); everyone else copies them. Pointer pellets and waves go to everyone too.
  const leaderRef = useRef(leader)
  leaderRef.current = leader
  const anyoneElse = others.length > 0
  useEffect(() => {
    if (env !== 'aquarium' || !leader || !anyoneElse) return
    const t = window.setInterval(() => {
      const f = runRef.current?.syncOut()
      if (f && f.length) sendAqua({ type: 'swim', f })
    }, SWIM_EVERY)
    return () => window.clearInterval(t)
  }, [env, leader, anyoneElse, sendAqua])
  useEffect(() => {
    if (env !== 'aquarium') return
    return onAqua((msg, from) => {
      const run = runRef.current
      if (!run) return
      if (msg.type === 'swim') {
        if (!leaderRef.current) run.syncIn(msg.f)
      } else if (msg.type === 'lure') run.setRemoteLure(from, msg.x, msg.y)
      else if (msg.type === 'wave') {
        const c = canvas.current
        if (c) run.addWave(msg.x * c.clientWidth, msg.y * c.clientHeight)
      }
    })
  }, [env, onAqua])
  const lureSentAt = useRef(0)
  const lureOut = useRef(false)
  useEffect(() => {
    // food put away (or dropped): take my pointer pellet off the others' screens
    if (!holding && lureOut.current) {
      lureOut.current = false
      sendAqua({ type: 'lure', x: -1, y: -1 })
    }
  }, [holding, sendAqua])

  // Someone was loud in voice: a wave comes in from the left.
  useEffect(() => {
    if (env !== 'aquarium' || !onLoud) return
    return onLoud((clientY, y, p) => {
      const c = canvas.current
      if (clientY !== null && c) {
        const r = c.getBoundingClientRect()
        // screen px -> canvas px (the page may be zoomed)
        runRef.current?.addWaveLeftAt(((clientY - r.top) * c.clientHeight) / Math.max(1, r.height), p)
      } else runRef.current?.addWaveLeft(y, p)
    })
  }, [env, onLoud])

  // Holding food: Esc puts it away; no pointer pellet when not holding.
  useEffect(() => {
    if (!holding) {
      runRef.current?.setLure(null)
      return
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onStopHolding()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [holding, onStopHolding])

  // Leaving the aquarium (or hiding it) puts the food away too.
  useEffect(
    () => () => {
      if (holdingRef.current) stopRef.current()
    },
    [],
  )

  /** pointer position: px in the canvas and 0..1 */
  const where = (e: React.PointerEvent | React.MouseEvent) => {
    const c = canvas.current!
    const r = c.getBoundingClientRect()
    const x = (e.clientX - r.left) / Math.max(1, r.width)
    const y = (e.clientY - r.top) / Math.max(1, r.height)
    return { x, y, px: x * c.clientWidth, py: y * c.clientHeight }
  }
  const onMove = (e: React.PointerEvent) => {
    if (!holding) return
    const p = where(e)
    runRef.current?.setLure(p.px, p.py)
    const now = performance.now()
    if (now - lureSentAt.current > LURE_EVERY && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1) {
      lureSentAt.current = now
      lureOut.current = true
      sendAqua({ type: 'lure', x: p.x, y: p.y })
    }
  }
  const onPointerLeave = () => {
    runRef.current?.setLure(null)
    if (lureOut.current) {
      lureOut.current = false
      sendAqua({ type: 'lure', x: -1, y: -1 })
    }
  }
  const onClick = (e: React.MouseEvent) => {
    if (!holding || dropping.current) return
    const { x, y } = where(e)
    if (x < 0 || x > 1 || y < 0 || y > 1) return
    const reqId = newId() + newId()
    dropping.current = true
    // show the pellet at once; take it away if the admin says no
    runRef.current?.addPellet({ id: reqId, x, y, mine: false }) // mine once the admin says yes
    onStopHolding()
    onDrop(reqId, x, y).then((r) => {
      dropping.current = false
      if (!r.ok) runRef.current?.removePellet(reqId)
    })
  }

  // double-click (not while holding food): a wave from that spot, on everyone's screen
  const onDouble = (e: React.MouseEvent) => {
    if (holding) return
    const p = where(e)
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return
    runRef.current?.addWave(p.px, p.py)
    sendAqua({ type: 'wave', x: p.x, y: p.y })
  }

  useEffect(() => {
    if (!canvas.current || env !== 'aquarium') return
    const run = startAquarium(canvas.current, (id, fishId) => ateRef.current(id, fishId))
    runRef.current = run
    // dev only: tests read the fish from the console
    if (import.meta.env.DEV) (window as unknown as { __aquaRun?: typeof run }).__aquaRun = run
    // the tank box runs in its own thread (Web Worker) so the page stays smooth
    run.setSeed(seedRef.current)
    const stopBack = back.current ? startTankViewFast(back.current, (m) => run.setOcclusion(m), () => run.fishNear(), () => seedRef.current) : () => {}
    if (tankRef.current) run.setFish(tankRef.current.fish.map((f) => ({ id: f.id, kind: sheetKind(f.kind), lastFedAt: f.lastFedAt, bornAt: f.bornAt, feeds: f.feeds })))
    return () => {
      runRef.current = null
      run.stop()
      stopBack()
    }
  }, [env])

  // A new decor seed: the fish swim around the new stones / wood (the tank view follows by itself)
  useEffect(() => {
    runRef.current?.setSeed(seed)
  }, [seed])

  // Update the fish when the tank changes (the canvas keeps running).
  useEffect(() => {
    runRef.current?.setFish((tank?.fish ?? []).map((f) => ({ id: f.id, kind: sheetKind(f.kind), lastFedAt: f.lastFedAt, bornAt: f.bornAt, feeds: f.feeds })))
  }, [tank])

  if (env === 'antfarm') return <AntFarmView farm={farm} farmKey={farmKey} others={others} onLeave={onLeave} />

  let note = ''
  if (!tank && !adminOnline) note = 'the aquarium opens when the admin is online'
  else if (!tank || tank.fish.length === 0) note = 'the tank is empty'

  const info = ENVIRONMENTS.find((e) => e.id === env)
  return (
    <div className={`env-view ${holding ? 'holding' : ''}`}>
      <div className="env-bar">
        <span>
          ~ {info?.name}
          {others.length > 0 && <small className="muted"> · with {others.join(', ')}</small>}
        </span>
        <button className="btn ghost" onClick={onLeave}>
          Leave
        </button>
      </div>
      <div className="env-stage">
        <canvas ref={back} className="env-back" aria-hidden />
        <canvas
          ref={canvas}
          className="env-canvas"
          onPointerMove={onMove}
          onPointerLeave={onPointerLeave}
          onClick={onClick}
          onDoubleClick={onDouble}
        />
      </div>
      {note && <div className="env-note">{note}</div>}
    </div>
  )
}
