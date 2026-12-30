import { useEffect, useRef } from 'react'
import { SNITCH, SNITCH_POINTS, Snitch, SnitchLayer } from '../ascii/scenes/snitch'
import { drawCatchWaves } from '../seagull/render'
import { SETTINGS, type Wave } from '../seagull'
import { playSound, renderSound, stopSound } from '../sounds/play'
import { eraseEnvHole, inEnvHole } from './envHole'
import type { GullListener, GullMsg } from '../lobby'

type Props = {
  selfId: string
  /** The leader sends it out and decides who caught it (same leader as the gulls). */
  isLeader: boolean
  sendGull: (msg: GullMsg) => void
  onGull: (fn: GullListener) => () => void
  nameOf: (uid: string) => string
  onCaught: (uid: string, points: number) => void
  /** loudness of the app's sounds, 0..1 */
  volume: { current: number }
}

const quiet = () => {
  stopSound('snitch')
  stopSound('snitch-2')
}

/** ms to wait for the leader's "caught" answer before taking the points myself */
const LEADER_TIMEOUT = 2000

/**
 * The golden snitch: very rare, crosses everybody's screen in a few seconds, with a quiet
 * flutter. First click = +150 (same score as the gulls). Same way for everyone: the leader
 * sends "sn-spawn" (id + seed). Works like AsciiButterfly.tsx; look + flight: ascii/scenes/snitch.ts.
 */
export default function AsciiSnitch(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const state = useRef<{ layer: SnitchLayer | null; waves: Wave[]; caught: Set<string>; mine: Map<string, Wave> }>({ layer: null, waves: [], caught: new Set(), mine: new Map() })
  const live = useRef(p)
  live.current = p

  const add = (id: string, seed: number, age = 0) => {
    const st = state.current
    if (!st.layer || st.caught.has(id) || st.layer.list.some((s) => s.id === id)) return
    const s = new Snitch(id, seed, age)
    st.layer.list.push(s)
    if (document.visibilityState === 'visible') void playSound(s.sound, live.current.volume.current)
  }

  const applyCaught = (id: string, uid: string, x: number, y: number) => {
    const st = state.current
    if (st.caught.has(id)) return
    st.caught.add(id)
    if (st.layer) st.layer.list = st.layer.list.filter((s) => s.id !== id)
    quiet()
    const L = live.current
    const label = `<${uid === L.selfId ? 'you' : L.nameOf(uid) || '?'}> +${SNITCH_POINTS}`
    const mine = st.mine.get(id)
    if (mine) mine.label = label
    else st.waves.push({ x, y, age: 0, label })
    st.mine.delete(id)
    L.onCaught(uid, SNITCH_POINTS)
  }

  const { onGull } = p
  useEffect(
    () =>
      onGull((msg, from) => {
        const L = live.current
        if (msg.t === 'sn-spawn') add(msg.id, msg.seed)
        else if (msg.t === 'sn-hit') {
          // only the leader decides; the first hit wins
          if (!L.isLeader || state.current.caught.has(msg.id)) return
          L.sendGull({ t: 'sn-caught', id: msg.id, uid: from, x: msg.x, y: msg.y })
          applyCaught(msg.id, from, msg.x, msg.y)
        } else if (msg.t === 'sn-caught') applyCaught(msg.id, msg.uid, msg.x, msg.y)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onGull],
  )

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    // Reduced motion: no snitch.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const st = state.current
    const layer = new SnitchLayer(canvas)
    st.layer = layer

    const spawnNew = () => {
      const id = 'n' + Math.random().toString(36).slice(2, 10), seed = Math.floor(Math.random() * 4294967296)
      add(id, seed)
      live.current.sendGull({ t: 'sn-spawn', id, seed })
    }
    if (import.meta.env.DEV) (window as unknown as { __snitch: object }).__snitch = { layer, spawnNew }

    // it is only here for seconds: its sound must be ready
    const ready = window.setTimeout(() => void Promise.all([renderSound('snitch'), renderSound('snitch-2')]).catch(() => {}), 4000)

    let blockClickUntil = 0
    const onPointer = (e: PointerEvent) => {
      if (!layer.list.length || inEnvHole(e.clientX, e.clientY)) return
      const r = canvas.getBoundingClientRect(), s = layer.hitTest(e.clientX - r.left, e.clientY - r.top)
      if (!s) return
      e.preventDefault()
      e.stopImmediatePropagation()
      blockClickUntil = performance.now() + 700
      const L = live.current, at = s.at(s.t), id = s.id, { x, y } = at
      if (L.isLeader) {
        L.sendGull({ t: 'sn-caught', id, uid: L.selfId, x, y })
        applyCaught(id, L.selfId, x, y)
        return
      }
      layer.list = layer.list.filter((q) => q !== s)
      quiet()
      const w: Wave = { x, y, age: 0, label: '' }
      st.waves.push(w)
      st.mine.set(id, w)
      L.sendGull({ t: 'sn-hit', id, x, y })
      // no answer from the leader (it just left)? Then the points are mine.
      window.setTimeout(() => {
        if (state.current.caught.has(id)) return
        const me = live.current.selfId
        live.current.sendGull({ t: 'sn-caught', id, uid: me, x, y })
        applyCaught(id, me, x, y)
      }, LEADER_TIMEOUT)
    }
    const onClick = (e: MouseEvent) => {
      if (performance.now() > blockClickUntil) return
      blockClickUntil = 0
      e.preventDefault()
      e.stopImmediatePropagation()
    }

    let raf = 0, last = performance.now(), after = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(60, (now - last) / 1000)
      last = now
      // pure chance (about once in SNITCH.every minutes): nobody can wait for it, and it does not
      // matter when the leader changes
      if (live.current.isLeader && !layer.list.length && Math.random() < Math.min(1, dt) / (SNITCH.every * 60)) spawnNew()
      const had = layer.list.length > 0
      for (const w of st.waves) w.age += dt
      st.waves = st.waves.filter((w) => w.age < SETTINGS.catch.wave.duration)
      layer.update(dt)
      if (had && !layer.list.length) quiet()
      if (had || st.waves.length) after = 3 // the last sparkles
      if (after <= 0) return
      after -= dt
      layer.draw()
      const ctx = canvas.getContext('2d')!
      eraseEnvHole(ctx, canvas)
      ctx.textBaseline = 'top'
      drawCatchWaves(ctx, st.waves, layer)
    }

    const resize = () => layer.resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    document.fonts?.addEventListener('loadingdone', resize)
    window.addEventListener('pointerdown', onPointer, { capture: true })
    window.addEventListener('click', onClick, { capture: true })
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(ready)
      ro.disconnect()
      document.fonts?.removeEventListener('loadingdone', resize)
      window.removeEventListener('pointerdown', onPointer, { capture: true })
      window.removeEventListener('click', onClick, { capture: true })
      st.layer = null
    }
  }, [])

  return <canvas ref={ref} className="ascii-snitch" aria-hidden="true" />
}
