import { useEffect, useRef } from 'react'
import { TREE, TreeLayer, type Place } from '../ascii/scenes/tree'
import { drawCatchWaves } from '../seagull/render'
import { SETTINGS, type Wave } from '../seagull'
import { CUT, CUT_POINTS, FRUIT_POINTS, ageOf, type Tree } from '../tree/tree'
import type { TreeEvent } from '../tree/useTree'

type Props = {
  tree: Tree | null
  /** nothing in the middle of the screen (no game, environment, big screen view) */
  show: boolean
  /** I bought a seed: the next click in the middle plants it */
  planting: boolean
  onPlant: (x: number) => void
  onStopPlanting: () => void
  hit: (k: number) => void
  onEvent: (fn: (e: TreeEvent) => void) => () => void
  selfId: string
  nameOf: (uid: string) => string
}

/** the empty part of the middle: only there a click reaches the tree (never through a panel) */
const isFree = (t: EventTarget | null) => t instanceof Element && (t.matches('.stage, .content, .layout') || !!t.closest('.idle'))

/**
 * The shared tree on the main screen: it stands on the line of the text chat, BEHIND everything.
 * Click a ripe fruit = +1, click the foot of the grown (shining) tree = cut it, +25.
 * Rules: src/tree/tree.ts, network: src/tree/useTree.ts, look: src/ascii/scenes/tree.ts.
 */
export default function AsciiTree(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef(p)
  live.current = p
  const active = p.show && (!!p.tree || p.planting)
  /** keeps running a moment after the tree is gone (it falls) */
  const wake = useRef<() => void>(() => {})
  useEffect(() => wake.current(), [active])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const layer = new TreeLayer(canvas)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (import.meta.env.DEV) (window as unknown as { __treeLayer: TreeLayer }).__treeLayer = layer
    let waves: Wave[] = []
    let pointer: { x: number; y: number } | null = null
    let place: Place = { left: 0, right: 1, bottom: 1, height: 1 }
    let raf = 0
    let last = 0

    const stage = () => canvas.parentElement?.querySelector('.stage') ?? null
    const measure = () => {
      const r = stage()?.getBoundingClientRect()
      const c = canvas.getBoundingClientRect()
      if (r) place = { left: r.left - c.left, right: r.right - c.left, bottom: r.bottom - c.top, height: r.height }
    }
    const age = () => (live.current.tree ? ageOf(live.current.tree, Date.now()) : 0)
    /** a tree at the very edge would be cut off */
    const xOf = (px: number) => Math.max(0.12, Math.min(0.88, (px - place.left) / (place.right - place.left || 1)))

    let hand = false
    const cursor = (on: boolean) => {
      if (on === hand) return
      hand = on
      document.documentElement.classList.toggle('on-tree', on)
    }

    const loop = (now: number) => {
      const L = live.current
      const dt = Math.min(0.25, (now - last) / 1000)
      last = now
      const ctx = canvas.getContext('2d')!
      layer.tree = L.tree
      waves.forEach((w) => (w.age += dt))
      waves = waves.filter((w) => w.age < SETTINGS.catch.wave.duration)
      if (!L.show || (!layer.busy && !waves.length && !L.planting)) {
        ctx.clearRect(0, 0, layer.W, layer.H)
        waves = []
        cursor(false)
        raf = 0
        return
      }
      raf = requestAnimationFrame(loop)
      measure()
      layer.draw(dt, age(), place, still)
      drawCatchWaves(ctx, waves, { ...layer, font: layer.font, fontSize: TREE.fontSize })
      if (L.planting && pointer) {
        // the seed in my hand + where it will stand
        ctx.fillStyle = '#ffffff'
        ctx.font = `14px ${layer.font}`
        ctx.fillText('o', pointer.x + 8, pointer.y + 6)
        ctx.fillText('^', place.left + xOf(pointer.x) * (place.right - place.left) - 4, place.bottom - 14)
      }
    }
    const start = () => {
      if (raf) return
      last = performance.now()
      raf = requestAnimationFrame(loop)
    }
    wake.current = start
    start()

    const offEvent = live.current.onEvent(({ tree, k, uid }) => {
      const L = live.current
      const a = ageOf(tree, Date.now())
      if (k !== CUT) layer.hidden.delete(k)
      if (!L.show || document.hidden) return
      measure()
      layer.draw(0, a, place, still)
      const at = layer.spot(tree, a, k)
      if (k === CUT) {
        layer.cut(tree, a)
        at.x += tree.x < 0.5 ? -80 : 80 // beside the trunk, on the side it does not fall to
      }
      waves.push({ x: at.x / (layer.W || 1), y: at.y / (layer.H || 1), age: 0, label: `<${uid === L.selfId ? 'you' : L.nameOf(uid) || '?'}> +${k === CUT ? CUT_POINTS : FRUIT_POINTS}` })
      start()
    })

    const local = (e: PointerEvent | MouseEvent) => {
      const c = canvas.getBoundingClientRect()
      return { x: e.clientX - c.left, y: e.clientY - c.top }
    }
    const onMove = (e: PointerEvent) => {
      pointer = local(e)
      const L = live.current
      if (!L.show || (!L.tree && !L.planting)) return cursor(false)
      cursor(isFree(e.target) && (L.planting || layer.hitTest(pointer.x, pointer.y, age()) !== null))
    }
    // the animals listen first (they are in front); a click they took never comes here
    const onDown = (e: PointerEvent) => {
      const L = live.current
      if (e.button !== 0) {
        if (L.planting) L.onStopPlanting()
        return
      }
      if (!L.show) return
      const at = local(e)
      pointer = at
      if (L.planting) {
        measure()
        if (isFree(e.target)) L.onPlant(xOf(at.x))
        else L.onStopPlanting()
        return
      }
      if (!L.tree || !isFree(e.target)) return
      const k = layer.hitTest(at.x, at.y, age())
      if (k === null) return
      e.preventDefault()
      if (k !== CUT) {
        const f = L.tree.ready[k]
        layer.hidden.set(k, f)
        window.setTimeout(() => layer.hidden.get(k) === f && layer.hidden.delete(k), 4000) // nobody answered
      }
      L.hit(k)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && live.current.planting) live.current.onStopPlanting()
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
    window.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(raf)
      wake.current = () => {}
      cursor(false)
      offEvent()
      ro.disconnect()
      document.fonts?.removeEventListener('loadingdone', resize)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown, { capture: true })
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return <canvas ref={ref} className="ascii-tree" aria-hidden="true" />
}
