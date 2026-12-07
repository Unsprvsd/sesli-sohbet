import { useEffect, useRef } from 'react'
import { REF_H, REF_LINES, REF_W, SPIDER, Spider, SpiderLayer, layoutLines } from '../ascii/scenes/spider'
import { drawCatchWaves } from '../seagull/render'
import { SETTINGS, type Wave } from '../seagull'
import { eraseEnvHole, inEnvHole } from './envHole'
import type { GullListener, GullMsg } from '../lobby'

type Props = {
  selfId: string
  /** online user ids (changes when someone comes): the leader then resends the live spiders */
  peopleKey: string
  /** The leader spawns spiders and decides who caught one (same leader as the gulls). */
  isLeader: boolean
  sendGull: (msg: GullMsg) => void
  onGull: (fn: GullListener) => () => void
  nameOf: (uid: string) => string
  /** Someone (maybe me) caught a spider — counts like a gull (n points; a spider at its web = more). */
  onCaught: (uid: string, n?: number) => void
}

const rand = ([a, b]: [number, number]) => a + Math.random() * (b - a)
/** ms to wait for the leader's "caught" answer before taking the point myself */
const LEADER_TIMEOUT = 2000

/**
 * The ASCII spider on the server screen: now and then it climbs along the layout
 * lines (sidebar | middle | online list). Same spider for everyone: the leader
 * sends "sp-spawn" (id + seed), every browser plans the same route from the seed.
 * Click it to catch it (+1, same score as gulls). Look / motion:
 * src/ascii/scenes/spider.ts (tune it in the studio: ascii-studio.html).
 */
export default function AsciiSpider({ selfId, peopleKey, isLeader, sendGull, onGull, nameOf, onCaught }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef<{ layer: SpiderLayer | null; waves: Wave[]; caught: Set<string>; mine: Map<string, Wave> }>({
    layer: null, waves: [], caught: new Set(), mine: new Map(),
  })
  const live = useRef({ selfId, isLeader, sendGull, nameOf, onCaught })
  live.current = { selfId, isLeader, sendGull, nameOf, onCaught }

  const addSpider = (id: string, seed: number, age = 0) => {
    const st = stateRef.current
    const layer = st.layer
    if (!layer || st.caught.has(id) || layer.spiders.some((s) => s.id === id)) return
    const sp = new Spider(id, seed)
    // a corner takes one web; and only a few webs at once - the others walk past
    const webs = layer.spiders.filter((s) => !s.gone && s.webKey)
    if (webs.length >= SPIDER.maxWebs || webs.some((s) => s.webKey === sp.webKey)) sp.cancelWeb()
    // came late (resent to a newcomer): catch up to where it is for the others
    const step = Math.max(0.1, age / 5000)
    for (let t = age; t > 1e-6; t -= step) sp.updateLines(Math.min(step, t), REF_W, REF_H, REF_LINES)
    if (!sp.done) layer.spiders.push(sp)
  }

  const applyCaught = (id: string, uid: string, x: number, y: number, n = 1) => {
    const st = stateRef.current
    if (st.caught.has(id)) return
    st.caught.add(id)
    const sp = st.layer?.spiders.find((s) => s.id === id)
    sp?.leave() // a spider at its web leaves the web, fading
    if (st.layer) st.layer.spiders = st.layer.spiders.filter((s) => !s.done)
    const L = live.current
    const label = `<${uid === L.selfId ? 'you' : L.nameOf(uid) || '?'}> +${n}`
    const mine = st.mine.get(id)
    if (mine) mine.label = label
    else {
      // wave where the spider is on MY screen (layouts differ between users)
      const W = st.layer?.W || 1, H = st.layer?.H || 1
      st.waves.push({ x: sp ? sp.sx / W : x, y: sp ? sp.sy / H : y, age: 0, label })
    }
    st.mine.delete(id)
    L.onCaught(uid, n)
  }

  // someone came: the leader sends the live spiders again (with their age), so the
  // newcomer sees them too - also one sitting in its web
  useEffect(() => {
    const t = window.setTimeout(() => {
      const L = live.current
      const layer = stateRef.current.layer
      if (!L.isLeader || !layer) return
      for (const s of layer.spiders) if (!s.gone) L.sendGull({ t: 'sp-spawn', id: s.id, seed: s.seed, age: Math.round(s.age * 10) / 10 })
    }, 1500 + Math.random() * 1500)
    return () => window.clearTimeout(t)
  }, [peopleKey])

  // messages from the others
  useEffect(
    () =>
      onGull((msg, from) => {
        const L = live.current
        if (msg.t === 'sp-spawn') addSpider(msg.id, msg.seed, msg.age ?? 0)
        else if (msg.t === 'sp-hit') {
          // only the leader decides; the first hit wins (worth more if it is at its web)
          if (!L.isLeader || stateRef.current.caught.has(msg.id)) return
          const n = stateRef.current.layer?.spiders.find((s) => s.id === msg.id)?.points ?? 1
          L.sendGull({ t: 'sp-caught', id: msg.id, uid: from, x: msg.x, y: msg.y, n })
          applyCaught(msg.id, from, msg.x, msg.y, n)
        } else if (msg.t === 'sp-caught') applyCaught(msg.id, msg.uid, msg.x, msg.y, msg.n ?? 1)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onGull],
  )

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    // Reduced motion: no spider.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const st = stateRef.current
    const layer = new SpiderLayer(canvas)
    st.layer = layer
    const root = canvas.parentElement ?? document
    let nextSpawn = rand(SPIDER.firstSpawn)
    let wasLeader = false

    const spawnNew = () => {
      const id = 's' + Math.random().toString(36).slice(2, 10)
      const seed = Math.floor(Math.random() * 4294967296)
      addSpider(id, seed)
      live.current.sendGull({ t: 'sp-spawn', id, seed })
    }
    if (import.meta.env.DEV) (window as unknown as { __spiders: object }).__spiders = { layer, spawnNew }

    // click on the spider: it wins over what is under it (like the gull)
    let blockClickUntil = 0
    const onPointer = (e: PointerEvent) => {
      if (inEnvHole(e.clientX, e.clientY)) return // the animal is behind the aquarium
      const r = canvas.getBoundingClientRect()
      const sp = layer.hitTest(e.clientX - r.left, e.clientY - r.top)
      if (!sp) return
      e.preventDefault()
      e.stopImmediatePropagation()
      blockClickUntil = performance.now() + 700
      const L = live.current
      const x = sp.sx / layer.W, y = sp.sy / layer.H
      const n = sp.points
      if (L.isLeader) {
        L.sendGull({ t: 'sp-caught', id: sp.id, uid: L.selfId, x, y, n })
        applyCaught(sp.id, L.selfId, x, y, n)
      } else {
        sp.leave()
        layer.spiders = layer.spiders.filter((s) => !s.done)
        const w: Wave = { x, y, age: 0, label: '' }
        st.waves.push(w)
        st.mine.set(sp.id, w)
        L.sendGull({ t: 'sp-hit', id: sp.id, x, y })
        // No answer from the leader (e.g. a friend on an older app version that
        // doesn't know spiders, or the leader just left)? Then the point is mine.
        const id = sp.id
        window.setTimeout(() => {
          if (stateRef.current.caught.has(id)) return
          const me = live.current.selfId
          live.current.sendGull({ t: 'sp-caught', id, uid: me, x, y, n })
          applyCaught(id, me, x, y, n)
        }, LEADER_TIMEOUT)
      }
    }
    const onClick = (e: MouseEvent) => {
      if (performance.now() > blockClickUntil) return
      blockClickUntil = 0
      e.preventDefault()
      e.stopImmediatePropagation()
    }

    let raf = 0
    let last = performance.now()
    let drawn = false
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      // real time passed; after a background tab (paused) catch up, so it matches the others
      const dt = Math.min(60, (now - last) / 1000)
      last = now
      // leader: send a spider now and then (one at a time)
      const leader = live.current.isLeader
      if (leader && !wasLeader) nextSpawn = rand(SPIDER.firstSpawn)
      wasLeader = leader
      // (spiders sitting in their webs don't count: a new one may still come)
      if (leader && !layer.spiders.some((s) => s.phase === 'route')) {
        nextSpawn -= dt
        if (nextSpawn <= 0) {
          spawnNew()
          nextSpawn = rand(SPIDER.spawnEvery)
        }
      }
      for (const w of st.waves) w.age += dt
      st.waves = st.waves.filter((w) => w.age < SETTINGS.catch.wave.duration)
      if (!layer.spiders.length && !st.waves.length) {
        if (drawn) layer.draw() // clears
        drawn = false
        return
      }
      drawn = true
      const lines = layoutLines(root, canvas)
      // they walk on the shared reference screen (same place + time for everyone), then mapped onto my layout
      for (let t = dt; t > 1e-6; t -= 0.1) for (const s of layer.spiders) s.updateLines(Math.min(0.1, t), REF_W, REF_H, REF_LINES)
      layer.place(lines)
      layer.spiders = layer.spiders.filter((s) => !s.done)
      layer.draw()
      const ctx = canvas.getContext('2d')!
      eraseEnvHole(ctx, canvas) // animals pass behind the aquarium, waves stay whole
      drawCatchWaves(ctx, st.waves, { ...layer, font: layer.font, fontSize: SPIDER.fontSize })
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
      ro.disconnect()
      document.fonts?.removeEventListener('loadingdone', resize)
      window.removeEventListener('pointerdown', onPointer, { capture: true })
      window.removeEventListener('click', onClick, { capture: true })
      st.layer = null
    }
  }, [])

  return <canvas ref={ref} className="ascii-spider" aria-hidden="true" />
}
