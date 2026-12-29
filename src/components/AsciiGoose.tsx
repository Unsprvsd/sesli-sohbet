import { useEffect, useRef } from 'react'
import { GOOSE, GooseLayer } from '../ascii/scenes/goose'
import type { Place } from '../ascii/scenes/tree'
import { CUT_POINTS, EGG_POINTS } from '../goose/goose'
import { drawCatchWaves } from '../seagull/render'
import { SETTINGS, type Wave } from '../seagull'
import { CUT, ageOf, type Tree } from '../tree/tree'
import type { TreeEvent } from '../tree/useTree'
import { isFree } from './freeSpot'

type Props = {
  goose: Tree | null
  /** nothing in the middle of the screen */
  show: boolean
  /** I hold a seed: clicks belong to the tree now */
  busy: boolean
  hit: (id: string, k: number) => void
  onEvent: (fn: (e: TreeEvent) => void) => () => void
  selfId: string
  nameOf: (uid: string) => string
}

/**
 * The golden goose on the main screen (very rare, the same one for everyone), in front of the trees,
 * behind all panels. Click a golden egg = +2; click the goose (an X shows) = cut it, +50, no more eggs.
 * Rules: src/goose/goose.ts, network: src/tree/useShared.ts, look: src/ascii/scenes/goose.ts.
 */
export default function AsciiGoose(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef(p)
  live.current = p
  const wake = useRef<() => void>(() => {})
  useEffect(() => wake.current(), [p.show, p.goose])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const layer = new GooseLayer(canvas)
    const ctx = canvas.getContext('2d')!
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (import.meta.env.DEV) (window as unknown as { __gooseLayer: GooseLayer }).__gooseLayer = layer
    let waves: Wave[] = []
    let place: Place = { left: 0, right: 1, bottom: 1, height: 1 }
    let raf = 0, last = 0, measured = 0, dirty = true, drawn = false

    const measure = () => {
      const r = canvas.parentElement?.querySelector('.stage')?.getBoundingClientRect()
      const c = canvas.getBoundingClientRect()
      if (!r) return
      const n = { left: r.left - c.left, right: r.right - c.left, bottom: r.bottom - c.top, height: r.height }
      if (n.left !== place.left || n.right !== place.right || n.bottom !== place.bottom || n.height !== place.height) dirty = true
      place = n
    }
    const age = () => (live.current.goose ? ageOf(live.current.goose, Date.now()) : 0)
    let hand = false
    const cursor = (k: number | null) => {
      layer.aim = k === CUT
      if ((k !== null) === hand) return
      hand = k !== null
      document.documentElement.classList.toggle('on-goose', hand)
    }

    const loop = (now: number) => {
      const L = live.current
      const dt = Math.min(0.25, (now - last) / 1000)
      last = now
      layer.goose = L.goose
      for (const w of waves) w.age += dt
      waves = waves.filter((w) => w.age < SETTINGS.catch.wave.duration)
      if (!L.show || (!layer.busy && !waves.length)) {
        if (drawn) ctx.clearRect(0, 0, layer.W, layer.H)
        drawn = false
        waves = []
        cursor(null)
        raf = 0
        return
      }
      raf = requestAnimationFrame(loop)
      drawn = true
      if (now - measured > 100) {
        measured = now
        measure() // slow: not on every frame
      }
      if (dirty || waves.length) ctx.clearRect(0, 0, layer.W, layer.H)
      else layer.clear()
      dirty = waves.length > 0
      layer.draw(dt, age(), place, still)
      if (waves.length) drawCatchWaves(ctx, waves, { ...layer, font: layer.font, fontSize: GOOSE.fontSize })
    }
    const start = () => {
      if (raf) return
      last = performance.now()
      measured = 0
      dirty = true
      raf = requestAnimationFrame(loop)
    }
    wake.current = start
    start()

    const offEvent = live.current.onEvent(({ tree, k, uid }) => {
      const L = live.current
      if (k !== CUT) layer.hidden.delete(k)
      if (!L.show || document.hidden) return
      const a = ageOf(tree, Date.now())
      const at = layer.spot(tree, k, a)
      if (k === CUT) layer.cut(tree, a)
      waves.push({ x: at.x / (layer.W || 1), y: at.y / (layer.H || 1), age: 0, label: `<${uid === L.selfId ? 'you' : L.nameOf(uid) || '?'}> +${k === CUT ? CUT_POINTS : EGG_POINTS}` })
      start()
    })

    const under = (e: PointerEvent) => {
      const L = live.current
      if (!L.show || !L.goose || L.busy || !isFree(e.target)) return null
      const c = canvas.getBoundingClientRect()
      return layer.hitTest(e.clientX - c.left, e.clientY - c.top, age())
    }
    const onMove = (e: PointerEvent) => cursor(under(e))
    const onDown = (e: PointerEvent) => {
      const k = e.button === 0 ? under(e) : null
      const g = live.current.goose
      if (k === null || !g) return
      e.preventDefault()
      e.stopImmediatePropagation() // the tree behind it gets nothing
      if (k !== CUT) {
        const f = g.ready[k]
        layer.hidden.set(k, f)
        window.setTimeout(() => layer.hidden.get(k) === f && layer.hidden.delete(k), 4000) // nobody answered
      }
      live.current.hit(g.id, k)
    }

    const resize = () => {
      layer.resize()
      start()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    document.fonts?.addEventListener('loadingdone', resize)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerdown', onDown, { capture: true })
    return () => {
      cancelAnimationFrame(raf)
      wake.current = () => {}
      cursor(null)
      offEvent()
      ro.disconnect()
      document.fonts?.removeEventListener('loadingdone', resize)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown, { capture: true })
    }
  }, [])

  return <canvas ref={ref} className="ascii-goose" aria-hidden="true" />
}
