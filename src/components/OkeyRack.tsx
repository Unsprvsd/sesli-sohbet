import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { OKEY, OKEY_COLORS, OkeyPainter, type OkeyFace } from '../ascii/scenes/okey'
import type { Tile } from '../games/okey'

/** The parts both okey games share: a tile, the rack, where my tiles stand, and pulling them.
 *  The places on the rack are only mine (this browser). */

export const COLS = 15
const faceOf = (t: Tile): OkeyFace => (t.c === 4 ? 'joker' : { color: OKEY_COLORS[t.c], n: t.n })
export const nameOf = (t: Tile) => (t.c === 4 ? 'false joker' : `${OKEY_COLORS[t.c]} ${t.n}`)

let painter: OkeyPainter | null = null
const paint = (c: HTMLCanvasElement) => (painter ??= new OkeyPainter(getComputedStyle(c).fontFamily || 'monospace'))
const PAD = 10

/** one tile (null = the back); w = its width */
export function TileView({ tile, w, className = '', title }: { tile: Tile | null; w: number; className?: string; title?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const T = OkeyPainter.size(w), W = T.w + T.d, H = T.h + T.d, key = tile ? `${tile.c}:${tile.n}` : 'back'
  useLayoutEffect(() => {
    const c = ref.current!, dpr = window.devicePixelRatio || 1, g = c.getContext('2d')!
    c.width = Math.ceil((W + PAD * 2) * dpr)
    c.height = Math.ceil((H + PAD * 2) * dpr)
    g.scale(dpr, dpr)
    paint(c).draw(g, tile ? faceOf(tile) : 'back', PAD, PAD, w)
  }, [key, w, W, H])
  return (
    <span className={`ok-tile ${className}`} style={{ width: W, height: H }} title={title} role="img" aria-label={tile ? nameOf(tile) : 'tile, face down'}>
      <canvas ref={ref} style={{ left: -PAD, top: -PAD, width: W + PAD * 2, height: H + PAD * 2 }} />
    </span>
  )
}

/** the rack as a picture; tells where every place is */
export function rackPlaces(w: number) {
  const T = OkeyPainter.size(w), step = w + T.d + 3, m = w * 0.35, row = T.h + T.d + w * 0.44
  return { W: COLS * step + m * 2, H: m * 0.6 + 2 * row, step, at: (slot: number): [number, number] => [m + (slot % COLS) * step, m * 0.6 + Math.floor(slot / COLS) * row] }
}
export function Rack({ w }: { w: number }) {
  const ref = useRef<HTMLCanvasElement>(null), R = rackPlaces(w)
  useLayoutEffect(() => {
    const c = ref.current!, dpr = window.devicePixelRatio || 1, g = c.getContext('2d')!
    c.width = Math.ceil((R.W + PAD * 2) * dpr)
    c.height = Math.ceil((R.H + PAD * 2) * dpr)
    g.scale(dpr, dpr)
    paint(c).rack(g, PAD, PAD, COLS, w)
  }, [w, R.W, R.H])
  return <canvas ref={ref} className="ok-rack-pic" style={{ left: -PAD, top: -PAD, width: R.W + PAD * 2, height: R.H + PAD * 2 }} />
}

export type Places = Record<number, number>
/** put groups on the rack with a free place between them; without the gaps if there is no room */
export function layOut(groups: Tile[][]): Places {
  for (const gap of [1, 0]) {
    const out: Places = {}
    let slot = 0, fits = true
    for (const g of groups) {
      // a group stays in one row
      if (gap && g.length <= COLS && (slot % COLS) + g.length > COLS) slot = Math.ceil(slot / COLS) * COLS
      for (const t of g) out[t.u] = slot++
      if (slot > COLS * 2) fits = false
      if (gap && slot % COLS) slot++
    }
    if (fits) return out
  }
  return {}
}

/** how big a tile is: 15 have to fit next to each other, and the table above needs its height */
export function useTileSize(above: number) {
  const board = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(OKEY.size)
  useLayoutEffect(() => {
    const el = board.current
    if (!el) return
    const fit = () => {
      const T = OkeyPainter.size(1)
      const wide = (el.clientWidth - 14 - COLS * 3) / (COLS * (1 + T.d) + 0.7)
      const tall = el.clientWidth > 700 ? (el.clientHeight - above) / (2 * (T.h + T.d + 0.44) + 0.21) : 99
      setW(Math.round(Math.max(17, Math.min(OKEY.size, wide, Math.max(30, tall))) * 2) / 2)
    }
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    fit()
    return () => ro.disconnect()
  }, [above])
  return { board, w }
}

/** where my tiles stand; `handKey` = this hand of this game, `store` = where to remember it */
export function useRack(hand: Tile[], handKey: string, store: string, w: number) {
  const R = rackPlaces(w)
  const [places, setPlaces] = useState<Places>(() => {
    try {
      const s = JSON.parse(sessionStorage.getItem(store) || 'null')
      return s && typeof s.places === 'object' ? { ...s.places, key: s.key } : {}
    } catch {
      return {}
    }
  })
  /** the place a tile was pulled to before the host answered */
  const wanted = useRef(-1)
  const placed = useMemo(() => {
    const out: Places = {}, taken = new Set<number>(), same = (places as Record<string, unknown>).key === handKey
    const fresh: Tile[] = []
    for (const t of hand) {
      const s = same ? places[t.u] : undefined
      if (typeof s === 'number' && s >= 0 && s < COLS * 2 && !taken.has(s)) {
        out[t.u] = s
        taken.add(s)
      } else fresh.push(t)
    }
    // a new hand lies there by colour; a new tile goes where I pulled it, or to the first free place
    if (fresh.length === hand.length) return layOut([[...hand].sort((a, b) => a.c - b.c || a.n - b.n)])
    for (const t of fresh) {
      let s = wanted.current
      if (s < 0 || taken.has(s)) {
        s = COLS * 2 - 1
        while (taken.has(s)) s--
      }
      out[t.u] = s
      taken.add(s)
    }
    return out
  }, [hand, places, handKey])
  const placedKey = JSON.stringify(placed)
  useEffect(() => {
    if (!hand.length) return
    wanted.current = -1
    setPlaces((p) => (JSON.stringify({ ...placed, key: handKey }) === JSON.stringify(p) ? p : ({ ...placed, key: handKey } as unknown as Places)))
    try {
      sessionStorage.setItem(store, JSON.stringify({ key: handKey, places: placed }))
    } catch {
      /* storage blocked */
    }
  }, [placedKey, handKey, store])
  const put = (next: Places) => setPlaces({ ...next, key: handKey } as unknown as Places)

  /** to a free place, or between two tiles: the others move towards the next gap */
  const moveTo = (u: number, slot: number) => {
    const next = { ...placed }, who = new Map(Object.entries(next).filter(([k]) => Number(k) !== u).map(([k, s]) => [s, Number(k)]))
    delete next[u]
    if (who.has(slot)) {
      const row = Math.floor(slot / COLS)
      for (const dir of [1, -1]) {
        let gap = slot
        while (Math.floor(gap / COLS) === row && gap >= 0 && who.has(gap)) gap += dir
        if (gap < 0 || Math.floor(gap / COLS) !== row) continue
        for (let s = gap; s !== slot; s -= dir) next[who.get(s - dir)!] = s
        break
      }
    }
    next[u] = slot
    put(next)
  }

  const rackRef = useRef<HTMLDivElement>(null)
  const slotAt = (x: number, y: number): number => {
    const r = rackRef.current?.getBoundingClientRect()
    if (!r) return -1
    const px = x - r.left, py = y - r.top, row = py < R.H / 2 ? 0 : 1
    if (px < -R.step || px > R.W + R.step || py < -20 || py > R.H + 30) return -1
    return row * COLS + Math.max(0, Math.min(COLS - 1, Math.floor((px - w * 0.35) / R.step)))
  }
  return { R, rackRef, placed, put, moveTo, wanted, slotAt }
}

export type Drag = { from: 'hand' | 'pile' | 'left'; u: number; x: number; y: number; sx: number; sy: number; dx: number; dy: number; moved: boolean }
/** pull a tile with the pointer; `onDrop` also comes for a plain click (moved = false) */
export function useDrag(onDrop: (d: Drag, x: number, y: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const live = useRef({ drag, onDrop })
  live.current = { drag, onDrop }
  const start = (e: React.PointerEvent, from: Drag['from'], u: number) => {
    if (e.button) return
    e.preventDefault()
    const r = e.currentTarget.getBoundingClientRect()
    setDrag({ from, u, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false })
  }
  const dragging = !!drag
  useEffect(() => {
    if (!dragging) return
    const move = (e: PointerEvent) => setDrag((d) => d && { ...d, x: e.clientX, y: e.clientY, moved: d.moved || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5 })
    const up = (e: PointerEvent) => {
      const { drag: d, onDrop: done } = live.current
      setDrag(null)
      if (d) done(d, e.clientX, e.clientY)
    }
    const stop = () => setDrag(null)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
    }
  }, [dragging])
  return { drag, start }
}
/** is this point on the element (a bit around it counts too)? */
export const inside = (el: Element | null, x: number, y: number, more = 14) => {
  const r = el?.getBoundingClientRect()
  return !!r && x > r.left - more && x < r.right + more && y > r.top - more && y < r.bottom + more
}
