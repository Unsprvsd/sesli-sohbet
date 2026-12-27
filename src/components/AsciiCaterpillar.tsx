import { useEffect, useRef } from 'react'
import { CATERPILLAR, Caterpillar, CaterpillarLayer, catLines } from '../ascii/scenes/caterpillar'
import { drawCatchWaves } from '../seagull/render'
import { SETTINGS, type Wave } from '../seagull'
import { eraseEnvHole, inEnvHole } from './envHole'
import type { GullListener, GullMsg } from '../lobby'

type Props = {
  selfId: string
  /** online user ids (changes when someone comes): the leader then resends the live caterpillars */
  peopleKey: string
  /** The leader spawns caterpillars and decides who caught one (same leader as the gulls). */
  isLeader: boolean
  sendGull: (msg: GullMsg) => void
  onGull: (fn: GullListener) => () => void
  nameOf: (uid: string) => string
  /** Someone (maybe me) caught a caterpillar — counts like a gull (n points). */
  onCaught: (uid: string, n?: number) => void
}

const rand = ([a, b]: [number, number]) => a + Math.random() * (b - a)
/** ms to wait for the leader's "caught" answer before taking the point myself */
const LEADER_TIMEOUT = 2000

/**
 * The ASCII caterpillar on the server screen: it crawls along a horizontal line (above the
 * sidebar footer or the text chat), spins a cocoon and flies off as a butterfly. Same one for
 * everyone: the leader sends "ct-spawn" (id + seed). Click the caterpillar = +1; wait for its
 * butterfly = +5; in the cocoon it is safe. Look / motion: src/ascii/scenes/caterpillar.ts
 * (tune it in the studio: ascii-studio.html).
 */
export default function AsciiCaterpillar({ selfId, peopleKey, isLeader, sendGull, onGull, nameOf, onCaught }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef<{ layer: CaterpillarLayer | null; waves: Wave[]; caught: Set<string>; mine: Map<string, Wave> }>({
    layer: null, waves: [], caught: new Set(), mine: new Map(),
  })
  const live = useRef({ selfId, isLeader, sendGull, nameOf, onCaught })
  live.current = { selfId, isLeader, sendGull, nameOf, onCaught }

  const addCaterpillar = (id: string, seed: number, age = 0) => {
    const st = stateRef.current
    const layer = st.layer
    if (!layer || st.caught.has(id) || layer.list.some((s) => s.id === id)) return
    const c = new Caterpillar(id, seed)
    c.advance(Math.min(age, 3600)) // came late (resent to a newcomer): where it is for the others
    if (!c.done) layer.list.push(c)
  }

  const applyCaught = (id: string, uid: string, x: number, y: number, n = 1) => {
    const st = stateRef.current
    if (st.caught.has(id)) return
    st.caught.add(id)
    const c = st.layer?.list.find((s) => s.id === id)
    const at = c && st.layer ? st.layer.spot(c) : { x, y }
    if (st.layer) st.layer.list = st.layer.list.filter((s) => s !== c)
    const L = live.current
    const label = `<${uid === L.selfId ? 'you' : L.nameOf(uid) || '?'}> +${n}`
    const mine = st.mine.get(id)
    if (mine) mine.label = label
    else {
      // wave where it is on MY screen (layouts differ between users)
      st.waves.push({ ...at, age: 0, label })
    }
    st.mine.delete(id)
    L.onCaught(uid, n)
  }

  // someone came: the leader sends the live caterpillars again (with their age), so the
  // newcomer sees them too - also one sitting in its web
  useEffect(() => {
    const t = window.setTimeout(() => {
      const L = live.current
      const layer = stateRef.current.layer
      if (!L.isLeader || !layer) return
      for (const s of layer.list) L.sendGull({ t: 'ct-spawn', id: s.id, seed: s.seed, age: Math.round(s.age * 10) / 10 })
    }, 1500 + Math.random() * 1500)
    return () => window.clearTimeout(t)
  }, [peopleKey])

  // messages from the others
  useEffect(
    () =>
      onGull((msg, from) => {
        const L = live.current
        if (msg.t === 'ct-spawn') addCaterpillar(msg.id, msg.seed, msg.age ?? 0)
        else if (msg.t === 'ct-hit') {
          // only the leader decides; the first hit wins (its butterfly is worth more)
          if (!L.isLeader || stateRef.current.caught.has(msg.id)) return
          const n = stateRef.current.layer?.list.find((s) => s.id === msg.id)?.points || 1
          L.sendGull({ t: 'ct-caught', id: msg.id, uid: from, x: msg.x, y: msg.y, n })
          applyCaught(msg.id, from, msg.x, msg.y, n)
        } else if (msg.t === 'ct-caught') applyCaught(msg.id, msg.uid, msg.x, msg.y, msg.n ?? 1)
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onGull],
  )

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    // Reduced motion: no caterpillar.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const st = stateRef.current
    const layer = new CaterpillarLayer(canvas)
    st.layer = layer
    const root = canvas.parentElement ?? document
    let nextSpawn = rand(CATERPILLAR.firstSpawn)
    let wasLeader = false

    const spawnNew = () => {
      const id = 'c' + Math.random().toString(36).slice(2, 10)
      const seed = Math.floor(Math.random() * 4294967296)
      addCaterpillar(id, seed)
      live.current.sendGull({ t: 'ct-spawn', id, seed })
    }
    if (import.meta.env.DEV) (window as unknown as { __caterpillars: object }).__caterpillars = { layer, spawnNew }

    // click on the caterpillar: it wins over what is under it (like the gull)
    let blockClickUntil = 0
    const onPointer = (e: PointerEvent) => {
      if (inEnvHole(e.clientX, e.clientY)) return // the animal is behind the aquarium
      const r = canvas.getBoundingClientRect()
      const c = layer.hitTest(e.clientX - r.left, e.clientY - r.top)
      if (!c) return
      e.preventDefault()
      e.stopImmediatePropagation()
      blockClickUntil = performance.now() + 700
      const L = live.current
      const { x, y } = layer.spot(c)
      const n = c.points
      if (L.isLeader) {
        L.sendGull({ t: 'ct-caught', id: c.id, uid: L.selfId, x, y, n })
        applyCaught(c.id, L.selfId, x, y, n)
      } else {
        layer.list = layer.list.filter((s) => s !== c)
        const w: Wave = { x, y, age: 0, label: '' }
        st.waves.push(w)
        st.mine.set(c.id, w)
        L.sendGull({ t: 'ct-hit', id: c.id, x, y })
        // No answer from the leader (e.g. a friend on an older app version that
        // doesn't know caterpillars, or the leader just left)? Then the point is mine.
        const id = c.id
        window.setTimeout(() => {
          if (stateRef.current.caught.has(id)) return
          const me = live.current.selfId
          live.current.sendGull({ t: 'ct-caught', id, uid: me, x, y, n })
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
      const dt = Math.min(3600, (now - last) / 1000)
      last = now
      // leader: send a caterpillar now and then (one at a time)
      const leader = live.current.isLeader
      if (leader && !wasLeader) nextSpawn = rand(CATERPILLAR.firstSpawn)
      wasLeader = leader
      if (leader && !layer.list.length) {
        nextSpawn -= dt
        if (nextSpawn <= 0) {
          spawnNew()
          nextSpawn = rand(CATERPILLAR.spawnEvery)
        }
      }
      for (const w of st.waves) w.age += dt
      st.waves = st.waves.filter((w) => w.age < SETTINGS.catch.wave.duration)
      if (!layer.list.length && !st.waves.length) {
        if (drawn) layer.draw() // clears
        drawn = false
        return
      }
      drawn = true
      layer.update(dt, catLines(root, canvas))
      layer.draw()
      const ctx = canvas.getContext('2d')!
      eraseEnvHole(ctx, canvas) // animals pass behind the aquarium, waves stay whole
      drawCatchWaves(ctx, st.waves, { ...layer, font: layer.font, fontSize: CATERPILLAR.fontSize })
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

  return <canvas ref={ref} className="ascii-caterpillar" aria-hidden="true" />
}
