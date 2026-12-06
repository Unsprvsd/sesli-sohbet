// FEED + SCARE reel scene: the REAL aquarium (startAquarium + the tank in 2 workers) with
// 3 fish (2 clownfish, 1 angelfish). A scripted pointer drops food twice (the fish race to it, the first mouth there
// eats it: bubble puff), then double-clicks between the fish: the wave scares them away.
// Every real call is written into the trace (trace.ts), so the panel below can show the
// functions running as a call graph (vizPanels.ts).

import { startAquarium } from '../src/ascii/scenes/aquarium'
import { FISH2, Fish2 } from '../src/ascii/scenes/fish2'
import { tankBoxAt } from '../src/ascii/scenes/tankview'
import { waveRadius } from '../src/ascii/scenes/decor'
import { startTankReel } from './tankReel'
import { patternVariety, reelView, type ReelScene } from './reelScenes'
import { emit, resetTrace, trace } from './trace'

/** who swims in the tank (fixed ids = the same patterns every time) */
export const CAST = [
  { id: 'reel-clown-1', kind: 'clown-video' },
  { id: 'reel-clown-2', kind: 'clown-video' },
  { id: 'reel-angel-1', kind: 'angel-video' },
] // no rainbowfish (user)
export const kindName = (k: string | null) => (k ?? 'fish').replace('-video', '')

/** one round of the script (seconds); u / v = place in the camera view (0..1) */
const CYCLE = 15
type Step = { at: number; what: 'food' | 'wave'; u?: number; v?: number }
const SCRIPT: Step[] = [
  { at: 1.2, what: 'food', u: 0.3, v: 0.24 },
  { at: 5.2, what: 'food', u: 0.7, v: 0.2 },
  { at: 10, what: 'wave' },
]

type Priv = { flee: { left: number }; speedNow: number }

function feedScene(viz: 'graph', label: string): ReelScene {
  return {
    where: 'reel only',
    settings: {},
    knobs: [],
    id: `reel-feed-${viz}`,
    name: `feed + scare · ${label}`,
    note: 'the real aquarium: food dropped twice, fish eat it, a double-click wave scares them; panel = functions running',
    code: 'ascii/scenes/aquarium.ts',
    viz,
    cam: { zoom: 2.4, x: 0.5, x2: 0.5, y: 0.6, follow: true }, // camera glides to the food / wave
    mount: (canvas, stage) => {
      const vary = patternVariety() // near-standard patterns (user)
      vary.apply()
      resetTrace()
      trace.on = true
      let aq: ReturnType<typeof startAquarium> | null = null
      const stopTank = startTankReel(
        canvas,
        undefined,
        (m) => aq?.setOcclusion(m),
        () => (aq ? aq.fishNear() : []),
      )
      const fishCv = document.createElement('canvas')
      stage.appendChild(fishCv) // over the tank
      const curCv = document.createElement('canvas')
      stage.appendChild(curCv) // the pointer, on top of everything

      // listen to the real calls (put back on stop)
      const P = Fish2.prototype as unknown as Record<string, (...a: unknown[]) => unknown>
      const scareWas = P.scare
      const puffWas = P.puff
      P.scare = function (this: Fish2, ...a: unknown[]) {
        emit('scare', { fish: kindName(this.kind), extra: `×${(a[2] as number).toFixed(1)}`, time: `${(a[3] as number).toFixed(1)}s` })
        return scareWas.apply(this, a)
      }
      P.puff = function (this: Fish2, ...a: unknown[]) {
        emit('puff', { fish: kindName(this.kind), bubbles: '+3' })
        return puffWas.apply(this, a)
      }

      const food = new Set<string>()
      aq = startAquarium(fishCv, (pelletId, fishId) => {
        food.delete(pelletId)
        emit('onAte', { pellet: pelletId, fish: fishId.replace('reel-', '') })
      })
      const t = Date.now()
      // half full (they want food, not sad), grown up
      aq.setFish(CAST.map((c) => ({ ...c, lastFedAt: t - 30 * 60e3, bornAt: t - 30 * 864e5, feeds: 99 })))
      const layer = aq.layer
      /** the part of the tank where it all happens: 1.5 camera views wide (the camera pans in it) */
      const area = () => {
        const w = reelView.w * 1.5
        const cx = reelView.left + reelView.w / 2
        return { left: cx - w / 2, w, top: reelView.top, h: reelView.h }
      }
      // the water box = the tank box cut to that area
      layer.boxAt = (z) => {
        const b = tankBoxAt(layer.W, layer.H, z)
        if (reelView.w <= 0) return b
        const A = area()
        const m = reelView.w * 0.06
        return {
          top: Math.max(b.top, A.top + m), floor: Math.min(b.floor, A.top + A.h - m),
          left: Math.max(b.left, A.left + m), right: Math.min(b.right, A.left + A.w - m),
        }
      }

      // the real calls, written into the trace on the way
      let foodN = 0
      const dropFood = (x: number, y: number) => {
        const id = `p${++foodN}`
        food.add(id)
        emit('addPellet', { id, x: x.toFixed(0), y: y.toFixed(0) })
        aq!.addPellet({ id, x: x / layer.W, y: y / layer.H, mine: true })
      }
      let waveAt = NaN
      const makeWave = (x: number, y: number) => {
        emit('addWave', { x: x.toFixed(0), y: y.toFixed(0) })
        waveAt = performance.now()
        aq!.addWave(x, y)
      }

      /** the middle of the fish (the wave goes there, so they flee both ways) */
      const fishMiddle = () => {
        const f = layer.fish
        if (!f.length) return { x: layer.W / 2, y: layer.H / 2 }
        return { x: f.reduce((s, a) => s + a.x, 0) / f.length, y: f.reduce((s, a) => s + a.y, 0) / f.length }
      }
      const spot = (s: Step) =>
        s.what === 'wave' ? fishMiddle() : { x: area().left + (s.u ?? 0.5) * area().w, y: area().top + (s.v ?? 0.3) * area().h }

      // the pointer: glides to the next spot, clicks (one ring) or double-clicks (two rings)
      const cur = { x: 0, y: 0, ok: false }
      const clicks: { x: number; y: number; at: number }[] = []
      let start = performance.now()
      const fired = new Set<number>()
      const placed = new WeakSet<Fish2>()
      let last = performance.now()
      let raf = 0
      /** fish far apart: left / right / middle of the area, at different heights and depths;
       *  each first swims a little on from its own spot (outwards, not to the others) */
      const SPOTS = [{ u: 0.22, v: 0.42, z: 0.15 }, { u: 0.78, v: 0.6, z: 0.35 }, { u: 0.5, v: 0.78, z: 0.6 }]
      const spread = () => {
        const A = area()
        const D = FISH2.tankDepth * layer.H
        layer.fish.forEach((f, i) => {
          placed.add(f)
          const p = SPOTS[i % SPOTS.length]
          f.x = A.left + p.u * A.w
          f.y = A.top + p.v * A.h
          f.zPos = p.z * D
          f.yaw = p.u < 0.5 ? Math.PI : 0 // facing outwards
          const st = f as unknown as { tx: number; ty: number; tz: number }
          st.tx = f.x + (p.u < 0.5 ? -1 : 1) * A.w * 0.06
          st.ty = f.y
          st.tz = f.zPos
        })
      }
      /** the last food spot: the camera looks there while that food is in the water */
      let lastSpot: { x: number; y: number } | null = null

      const frame = () => {
        raf = requestAnimationFrame(frame)
        const now = performance.now()
        const dt = Math.min(0.1, (now - last) / 1000)
        last = now
        if (layer.W <= 0 || reelView.w <= 0) return
        // the fish start spread out in the camera view (else they overlap at the start)
        if (layer.fish.length && layer.fish.some((f) => !placed.has(f))) spread()
        // the script
        let s = (now - start) / 1000
        if (s > CYCLE) { start += CYCLE * 1000; fired.clear(); s -= CYCLE }
        SCRIPT.forEach((st, i) => {
          if (fired.has(i) || s < st.at) return
          fired.add(i)
          const p = spot(st)
          lastSpot = st.what === 'food' ? p : null
          if (st.what === 'food') { dropFood(p.x, p.y); clicks.push({ x: p.x, y: p.y, at: now }) }
          else { makeWave(p.x, p.y); clicks.push({ x: p.x, y: p.y, at: now - 180 }, { x: p.x, y: p.y, at: now }) }
        })
        // pointer target: the next step's spot from 1.4 s before it; else rest at the side
        const next = SCRIPT.find((st, i) => !fired.has(i) && st.at - s < 1.4)
        const rest = { x: reelView.left + reelView.w * 0.86, y: reelView.top + reelView.h * 0.82 }
        const lastAt = fired.size ? Math.max(...[...fired].map((i) => SCRIPT[i].at)) : -Infinity
        if (!cur.ok) { cur.x = rest.x; cur.y = rest.y; cur.ok = true }
        // after a click the pointer stays a moment, then goes back to the side
        const aim = next ? spot(next) : s - lastAt > 1 ? rest : null
        if (aim) {
          const k = 1 - Math.exp(-dt * 4.5)
          cur.x += (aim.x - cur.x) * k
          cur.y += (aim.y - cur.y) * k
        }
        drawPointer(now)

        // live numbers for the panel
        const H = layer.H
        const len = FISH2.size * H
        let best: Fish2 | null = null
        let bd = Infinity
        for (const f of layer.fish) {
          if (!f.goal) continue
          const m = f.mouth(H)
          const d = Math.hypot(m.x - f.goal.x, m.y - f.goal.y)
          if (d < bd) { bd = d; best = f }
        }
        const box = tankBoxAt(layer.W, H, 0)
        const age = Number.isNaN(waveAt) ? null : (now - waveAt) / 1000
        const L = trace.live
        L.frame++
        L.fish = layer.fish.length
        L.food = food.size
        L.chasing = layer.fish.filter((f) => f.goal).length
        L.fleeing = layer.fish.filter((f) => (f as unknown as Priv).flee.left > 0).length
        L.d = best ? bd : null
        L.reach = len * 0.25
        L.speed = best ? (best as unknown as Priv).speedNow : layer.fish.length ? Math.max(...layer.fish.map((f) => (f as unknown as Priv).speedNow)) : 0
        L.who = best ? kindName(best.kind) : ''
        L.goal = best?.goal ? `${best.goal.x.toFixed(0)}, ${best.goal.y.toFixed(0)}` : ''
        L.waveAge = age !== null && age < 6 ? age : null
        L.waveR = age !== null ? waveRadius(age, box.floor - box.top) : 0
        if (age !== null && age < 0.05) L.hit = 0
      }
      // count the fish each wave reached
      const scareCount = () => { trace.live.hit++ }
      const scareWrap = P.scare
      P.scare = function (this: Fish2, ...a: unknown[]) { scareCount(); return scareWrap.apply(this, a) }

      function drawPointer(now: number) {
        const W = stage.clientWidth, H = stage.clientHeight
        const dpr = window.devicePixelRatio || 1
        if (curCv.width !== Math.round(W * dpr) || curCv.height !== Math.round(H * dpr)) {
          curCv.width = Math.round(W * dpr)
          curCv.height = Math.round(H * dpr)
        }
        const g = curCv.getContext('2d')!
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        g.clearRect(0, 0, W, H)
        // click rings
        while (clicks.length && now - clicks[0].at > 700) clicks.shift()
        for (const c of clicks) {
          const a = (now - c.at) / 1000
          if (a < 0) continue
          g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - a / 0.7)})`
          g.lineWidth = 1
          g.beginPath()
          g.arc(c.x, c.y, 3 + a * 26, 0, Math.PI * 2)
          g.stroke()
        }
        // the arrow (tip at the spot)
        const s = 1.1
        g.save()
        g.translate(cur.x, cur.y)
        g.scale(s, s)
        g.beginPath()
        g.moveTo(0, 0); g.lineTo(0, 15); g.lineTo(3.8, 11.4); g.lineTo(6.6, 17.6); g.lineTo(9, 16.6); g.lineTo(6.3, 10.6); g.lineTo(11, 10.6)
        g.closePath()
        g.fillStyle = '#f2f2f2'
        g.strokeStyle = '#000'
        g.lineWidth = 1.2
        g.fill()
        g.stroke()
        g.restore()
      }
      raf = requestAnimationFrame(frame)

      return {
        stop: () => {
          cancelAnimationFrame(raf)
          P.scare = scareWas
          P.puff = puffWas
          aq?.stop()
          stopTank()
          fishCv.remove()
          curCv.remove()
          vary.restore()
          trace.on = false
        },
        actions: {
          'drop food': () => { const p = fishMiddle(); dropFood(p.x, reelView.top + reelView.h * 0.2) },
          wave: () => { const p = fishMiddle(); makeWave(p.x, p.y) },
          'restart script': () => { start = performance.now(); fired.clear() },
        },
        /** where the camera looks: the next click spot (as the pointer goes there), then that
         *  food while it is in the water, else the middle of the fish */
        focus: () => {
          if (reelView.w <= 0) return null
          const s = (performance.now() - start) / 1000
          const next = SCRIPT.find((st, i) => !fired.has(i) && st.at - s < 1.6)
          if (next) return spot(next)
          if (lastSpot && food.size) return lastSpot
          return fishMiddle()
        },
        onRecord: () => {
          spread()
          lastSpot = null
          start = performance.now()
          fired.clear()
          resetTrace()
        },
      }
    },
  }
}

export const FEED_SCENES: ReelScene[] = [feedScene('graph', 'function graph')]
