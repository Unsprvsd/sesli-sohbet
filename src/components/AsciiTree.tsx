import { useEffect, useRef } from 'react'
import { TREE, TreeLayer, type Place } from '../ascii/scenes/tree'
import { drawCatchWaves } from '../seagull/render'
import { SETTINGS, type Wave } from '../seagull'
import { CUT, CUT_POINTS, FRUIT_POINTS, ageOf, freeX, type Tree } from '../tree/tree'
import type { TreeEvent } from '../tree/useTree'

type Props = {
  trees: Tree[]
  /** nothing in the middle of the screen (no game, environment, big screen view) */
  show: boolean
  /** I bought a seed: the next click in the middle plants it */
  planting: boolean
  onPlant: (x: number) => void
  onStopPlanting: () => void
  hit: (id: string, k: number) => void
  onEvent: (fn: (e: TreeEvent) => void) => () => void
  selfId: string
  nameOf: (uid: string) => string
}

/** the empty part of the middle: only there a click reaches the tree (never through a panel) */
const isFree = (t: EventTarget | null) => t instanceof Element && (t.matches('.stage, .content, .layout') || !!t.closest('.idle'))

/**
 * The shared trees on the main screen: they stand on the line of the text chat, BEHIND everything.
 * Click a ripe fruit = +1, click the foot of the grown (shining) tree = cut it, +25.
 * Rules: src/tree/tree.ts, network: src/tree/useTree.ts, look: src/ascii/scenes/tree.ts.
 */
export default function AsciiTree(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef(p)
  live.current = p
  const active = p.show && (!!p.trees.length || p.planting)
  /** keeps running a moment after a tree is gone (it falls) */
  const wake = useRef<() => void>(() => {})
  useEffect(() => wake.current(), [active])

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    /** one layer per tree (it stays until the tree has fallen), all on this canvas */
    const layers = new Map<string, TreeLayer>()
    const grid = new TreeLayer(canvas) // no tree: only the letter sizes for the waves
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (import.meta.env.DEV) (window as unknown as { __treeLayers: object }).__treeLayers = layers
    let waves: Wave[] = []
    let pointer: { x: number; y: number } | null = null
    let place: Place = { left: 0, right: 1, bottom: 1, height: 1 }
    let raf = 0
    let last = 0
    let measured = 0
    let dirty = true
    const ctx = canvas.getContext('2d')!

    const stage = () => canvas.parentElement?.querySelector('.stage') ?? null
    const measure = () => {
      const r = stage()?.getBoundingClientRect()
      const c = canvas.getBoundingClientRect()
      if (r) place = { left: r.left - c.left, right: r.right - c.left, bottom: r.bottom - c.top, height: r.height }
    }
    /** where a seed dropped at px would stand */
    const xOf = (px: number) => freeX((px - place.left) / (place.right - place.left || 1), live.current.trees.map((t) => t.x))
    /** layers = the trees there are now + the ones that are falling */
    const sync = () => {
      const { trees } = live.current
      for (const [id, l] of layers) {
        l.tree = trees.find((t) => t.id === id) ?? null
        if (!l.busy) {
          layers.delete(id)
          dirty = true // its last picture is still there
        }
      }
      for (const t of trees)
        if (!layers.has(t.id)) {
          const l = new TreeLayer(canvas)
          l.tree = t
          layers.set(t.id, l)
        }
    }
    /** what can be clicked at this place */
    const find = (at: { x: number; y: number }) => {
      let foot: { tree: Tree; k: number } | null = null
      for (const l of layers.values()) {
        const k = l.tree && l.hitTest(at.x, at.y, ageOf(l.tree, Date.now()))
        if (l.tree && k !== null) {
          if (k !== CUT) return { tree: l.tree, k } // a fruit wins over a trunk
          foot = { tree: l.tree, k }
        }
      }
      return foot
    }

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
      sync()
      waves.forEach((w) => (w.age += dt))
      waves = waves.filter((w) => w.age < SETTINGS.catch.wave.duration)
      if (!L.show || (!layers.size && !waves.length && !L.planting)) {
        ctx.clearRect(0, 0, grid.W, grid.H)
        waves = []
        cursor(false)
        raf = 0
        return
      }
      raf = requestAnimationFrame(loop)
      if (now - measured > 100) {
        measured = now
        const { left, right, bottom, height } = place
        measure()
        if (left !== place.left || right !== place.right || bottom !== place.bottom || height !== place.height) dirty = true
        // asking the page for places is slow: not on every frame
      }
      // only clear what was drawn: the trees' own places, or everything after waves / a seed in the hand
      const more = waves.length > 0 || L.planting
      if (more || dirty) ctx.clearRect(0, 0, grid.W, grid.H)
      else for (const l of layers.values()) l.clear()
      dirty = more
      for (const l of layers.values()) l.draw(dt, l.tree ? ageOf(l.tree, Date.now()) : 0, place, still)
      drawCatchWaves(ctx, waves, { ...grid, font: grid.font, fontSize: TREE.fontSize })
      if (L.planting && pointer) {
        // the seed in my hand + where it will stand
        ctx.fillStyle = '#ffffff'
        ctx.font = `14px ${grid.font}`
        ctx.fillText('o', pointer.x + 8, pointer.y + 6)
        ctx.fillText('^', place.left + xOf(pointer.x) * (place.right - place.left) - 4, place.bottom - 14)
      }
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
      const layer = layers.get(tree.id)
      if (!layer) return
      if (k !== CUT) layer.hidden.delete(k)
      if (!L.show || document.hidden) return
      const at = layer.spot(tree, k)
      if (k === CUT) {
        layer.cut(tree)
        at.x += tree.x < 0.5 ? -80 : 80 // beside the trunk, on the side it does not fall to
      }
      waves.push({ x: at.x / (grid.W || 1), y: at.y / (grid.H || 1), age: 0, label: `<${uid === L.selfId ? 'you' : L.nameOf(uid) || '?'}> +${k === CUT ? CUT_POINTS : FRUIT_POINTS}` })
      start()
    })

    const local = (e: PointerEvent | MouseEvent) => {
      const c = canvas.getBoundingClientRect()
      return { x: e.clientX - c.left, y: e.clientY - c.top }
    }
    const onMove = (e: PointerEvent) => {
      pointer = local(e)
      const L = live.current
      if (!L.show || (!L.trees.length && !L.planting)) return cursor(false)
      cursor(isFree(e.target) && (L.planting || !!find(pointer)))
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
      if (!isFree(e.target)) return
      const got = find(at)
      if (!got) return
      const { tree, k } = got
      e.preventDefault()
      const layer = layers.get(tree.id)
      if (k !== CUT && layer) {
        const f = tree.ready[k]
        layer.hidden.set(k, f)
        window.setTimeout(() => layer.hidden.get(k) === f && layer.hidden.delete(k), 4000) // nobody answered
      }
      L.hit(tree.id, k)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && live.current.planting) live.current.onStopPlanting()
    }

    const resize = () => {
      grid.resize()
      for (const l of layers.values()) l.resize()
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
