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
import { patternVariety, reelOpts, reelView, type ReelScene } from './reelScenes'
import { emit, resetTrace, trace } from './trace'

/** who swims in the tank (fixed ids = the same patterns every time) */
export const CAST = [
  { id: 'reel-clown-1', kind: 'clown-video' },
  { id: 'reel-clown-2', kind: 'clown-video' },
  { id: 'reel-angel-1', kind: 'angel-video' },
] // no rainbowfish (user)
export const kindName = (k: string | null) => (k ?? 'fish').replace('-video', '')

/** "side by side": every fish's mouth this close to its meeting place (part of the page height) */
const TOGETHER = 0.09
/** open water: seconds after the wave until a fish that left the picture swims back */
const COME_BACK = 2.6
/** seconds after the wave until the scared fish turn back */
const BACK_AFTER = 1.5
/** one round of the script (seconds); u / v = place in the camera view (0..1) */
const CYCLE = 15
/** together: the wave comes as soon as the fish are side by side (`at` = the latest time) */
type Step = { at: number; what: 'food' | 'wave'; u?: number; v?: number; together?: boolean }
const SCRIPT: Step[] = [
  { at: 1.2, what: 'food', u: 0.3, v: 0.24 },
  { at: 5.2, what: 'food', u: 0.7, v: 0.2 },
  { at: 10, what: 'wave' },
]

type Plan = {
  id: string
  name: string
  note: string
  cast: { id: string; kind: string }[]
  script: Step[]
  /** where the fish start (u / v = place in the 1.5 views wide area, z = depth) */
  spots: { u: number; v: number; z: number }[]
  /** the tank fades in from black (reelOpts.fade), fish on top */
  fade?: boolean
  /** dark start: the tank stays black, fades in from `at` over `dur` seconds (instead of reelOpts.fade) */
  dark?: { at: number; dur: number }
  /** each fish waits at its spot (outside the picture) until this second, then swims in */
  arrive?: number[]
  /** a "together" wave never comes before this second */
  waveMin?: number
  /** water width in camera views: 1 = the fish never leave the picture, the camera stands still;
   *  1.5 = the camera follows the food / wave around */
  views: number
  /** no walls: fish swim out of the picture (and off the page) and are gone; the camera follows */
  open?: boolean
  /** after the food is eaten: each fish's place next to the food spot (x, y = part of the
   *  camera view); they swim there side by side, then the "together" wave comes */
  meet?: { x: number; y: number }[]
  /** after the scare: where each fish swims to, across the picture (part of the view) */
  home?: { x: number; y: number }[]
}

/** fish far apart: left / right / middle of the area, at different heights and depths */
const SPOTS = [{ u: 0.22, v: 0.42, z: 0.15 }, { u: 0.78, v: 0.6, z: 0.35 }, { u: 0.5, v: 0.78, z: 0.6 }]

/** angelfish, blue tang, clownfish: one food far from all, one wave when they meet */
const TRIO: Plan = {
  id: 'reel-feed-trio',
  name: 'feed + scare · angel, tang, clown · 15 s',
  note: 'angelfish, blue tang and clownfish start far apart; food is dropped, they meet at it, one double-click scares them; panel = functions running',
  cast: [
    { id: 'reel-angel-1', kind: 'angel-video' },
    { id: 'reel-tang-1', kind: 'tang-video' },
    { id: 'reel-clown-1', kind: 'clown-video' },
  ],
  script: [
    { at: 1.4, what: 'food', u: 0.5, v: 0.4 },
    { at: 11, what: 'wave', together: true },
  ],
  spots: [{ u: 0.2, v: 0.3, z: 0.15 }, { u: 0.82, v: 0.3, z: 0.25 }, { u: 0.42, v: 0.72, z: 0.15 }],
  meet: [{ x: -0.23, y: -0.05 }, { x: 0.21, y: -0.01 }, { x: -0.01, y: 0.1 }], // angel, tang, clown
  fade: true,
  views: 1,
  open: true,
}

/** the trio again, but in the dark: food sinks from the top, the fish come, then the tank shows */
const TRIO_DARK: Plan = {
  ...TRIO,
  id: 'reel-feed-dark',
  name: 'feed + scare · dark start, then the tank · 15 s',
  note: 'black; food sinks from the top, angelfish, blue tang and clownfish swim in, then the aquarium slowly appears, one double-click',
  script: [
    { at: 1.0, what: 'food', u: 0.5, v: 0.1 },
    { at: 12, what: 'wave', together: true },
  ],
  spots: [{ u: -0.28, v: 0.3, z: 0.15 }, { u: 1.28, v: 0.36, z: 0.25 }, { u: -0.28, v: 0.68, z: 0.15 }],
  meet: [{ x: -0.23, y: -0.01 }, { x: 0.21, y: 0.03 }, { x: -0.01, y: 0.12 }],
  arrive: [2.6, 3.2, 3.8],
  dark: { at: 5.5, dur: 5 },
  waveMin: 11,
}

const FIRST: Plan = {
  id: 'reel-feed-graph',
  name: 'feed + scare · function graph',
  note: 'the real aquarium: food dropped twice, fish eat it, a double-click wave scares them; panel = functions running',
  cast: CAST,
  script: SCRIPT,
  spots: SPOTS,
  views: 1.5,
}

type Priv = { flee: { left: number }; speedNow: number }

function feedScene(viz: 'graph', plan: Plan): ReelScene {
  return {
    where: 'reel only',
    settings: {},
    knobs: [],
    id: plan.id,
    name: plan.name,
    note: plan.note,
    code: 'ascii/scenes/aquarium.ts',
    viz,
    seconds: CYCLE,
    cam: { zoom: 2.4, x: 0.5, x2: 0.5, y: 0.6, follow: plan.views > 1 || !!plan.open }, // camera glides to the food / wave
    mount: (canvas, stage) => {
      const vary = patternVariety() // near-standard patterns (user)
      vary.apply()
      resetTrace()
      trace.on = true
      let script = plan.script.map((x) => ({ ...x })) // a "together" step moves its own time
      let aq: ReturnType<typeof startAquarium> | null = null
      // dark plans: no hiding behind plants that cannot be seen yet
      let depth: Parameters<ReturnType<typeof startAquarium>['setOcclusion']>[0] | null = null
      let shown = !plan.dark
      const stopTank = startTankReel(
        canvas,
        undefined,
        (m) => { depth = m; if (shown) aq?.setOcclusion(m) },
        () => (aq ? aq.fishNear() : []),
      )
      const tankCvs = [...stage.querySelectorAll('canvas')].filter((c) => c !== canvas)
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
      const cast = plan.cast.map((c) => ({ ...c, lastFedAt: t - 30 * 60e3, bornAt: t - 30 * 864e5, feeds: 99 }))
      aq.setFish(cast)
      const layer = aq.layer
      /** the part of the tank where it all happens: plan.views camera views wide */
      const area = () => {
        const w = reelView.w * plan.views
        const cx = reelView.left + reelView.w / 2
        return { left: cx - w / 2, w, top: reelView.top, h: reelView.h }
      }
      // the water box = the tank box cut to that area
      layer.boxAt = (z) => {
        const b = tankBoxAt(layer.W, layer.H, z)
        if (plan.open) return { top: b.top, floor: b.floor, left: -0.4 * layer.W, right: 1.4 * layer.W }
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

      // the meeting: food eaten, wave not yet there -> each fish swims to its place beside the spot
      // (the same chase as for food, set just before the fish move)
      let meetAt: { x: number; y: number } | null = null
      const meetSpot = (i: number) => {
        const m = plan.meet![i % plan.meet!.length]
        return { x: meetAt!.x + m.x * reelView.w, y: meetAt!.y + m.y * reelView.h }
      }
      const moveFish = layer.update.bind(layer)
      // after the scare: they turn back towards the middle (a goal turns twice as fast)
      let back = false
      let waved = false
      const home = new Map<Fish2, number>() // fish coming back in: which way it swims
      const turnWas = FISH2.turnRate
      layer.update = (dt: number) => {
        // wrong way round: chase the place (turns twice as fast); then just swim there, side on
        if (back) layer.fish.forEach((f, i) => {
          const h = plan.home![i % plan.home!.length]
          const st = f as unknown as Priv & { tx: number; ty: number; tz: number; restLeft: number }
          const x = reelView.left + reelView.w * h.x, y = reelView.top + reelView.h * h.y
          st.flee.left = 0
          if (Math.cos(f.yaw) * Math.sign(x - f.x) < 0.6 && Math.abs(x - f.x) > reelView.w * 0.12) {
            f.goal = { x, y }
            f.boost = 1.3
          } else {
            f.goal = null
            st.tx = x + Math.sign(Math.cos(f.yaw)) * reelView.w * 0.08 // never "arrived": stays side on
            st.ty = y
            st.tz = f.zPos
            st.restLeft = 0
          }
        })
        // after the scare: straight on until out of the picture (gone); later it swims back in
        // from outside (it turns where nobody sees it)
        if (plan.open && waved) {
          const mid = reelView.left + reelView.w / 2
          for (const f of layer.fish) {
            const out = Math.abs(f.x - mid) > reelView.w * 0.5 + 130
            if (out && !home.has(f) && performance.now() - waveAt > COME_BACK * 1000) {
              home.set(f, f.x < mid ? 1 : -1)
              f.yaw = f.x < mid ? 0 : Math.PI
            }
            const way = home.get(f)
            if (way) {
              f.goal = { x: f.x + way * reelView.w, y: f.y }
              f.boost = 2
            } else {
              const st = f as unknown as { tx: number; ty: number; restLeft: number }
              st.tx = f.x + Math.sign(Math.cos(f.yaw)) * layer.W * 0.3
              st.ty = f.y
              st.restLeft = 0
            }
          }
        }
        if (meetAt) layer.fish.forEach((f, i) => {
          if (f.goal) return
          f.goal = meetSpot(i)
          f.boost = 1.8
        })
        FISH2.turnRate = turnWas * (back ? 1.8 : 1) // a quicker turn home
        // not their time yet: wait outside the picture
        const waits = (i: number) => !!plan.arrive && (performance.now() - start) / 1000 < plan.arrive[i]
        layer.fish.forEach((f, i) => { if (waits(i)) f.goal = null })
        moveFish(dt)
        layer.fish.forEach((f, i) => {
          if (!waits(i)) return
          const p = plan.spots[i], A = area()
          f.x = A.left + p.u * A.w
          f.y = A.top + p.v * A.h
          f.yaw = p.u < 0.5 ? 0 : Math.PI
        })
      }

      // the pointer: glides to the next spot, clicks (one ring) or double-clicks (two rings)
      const cur = { x: 0, y: 0, ok: false }
      const clicks: { x: number; y: number; at: number }[] = []
      let start = performance.now()
      const fired = new Set<number>()
      const placed = new WeakSet<Fish2>()
      let last = performance.now()
      let raf = 0
      /** each fish first swims a little on from its own spot: outwards (not to the others);
       *  with a still camera inwards, so nobody starts towards the edge of the picture */
      const spread = () => {
        const A = area()
        const D = FISH2.tankDepth * layer.H
        layer.fish.forEach((f, i) => {
          placed.add(f)
          const p = plan.spots[i % plan.spots.length]
          f.x = A.left + p.u * A.w
          f.y = A.top + p.v * A.h
          f.zPos = p.z * D
          const way = (p.u < 0.5 ? -1 : 1) * (plan.views > 1 ? 1 : -0.5)
          f.yaw = way < 0 ? Math.PI : 0 // yaw 0 = facing right
          const st = f as unknown as { tx: number; ty: number; tz: number }
          st.tx = f.x + way * A.w * 0.06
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
        if (s > CYCLE + 0.3) { /* +0.3: the last recorded frame is not the next round, still black */ start += CYCLE * 1000; fired.clear(); s -= CYCLE; script = plan.script.map((x) => ({ ...x })) }
        if (plan.fade) {
          const t = (now - start) / 1000
          const x = Math.min(1, Math.max(0, plan.dark ? (t - plan.dark.at) / plan.dark.dur : t / Math.max(0.5, reelOpts.fade)))
          if (plan.dark && x > 0.35 !== shown) {
            shown = x > 0.35
            if (shown && depth) aq!.setOcclusion(depth)
            else layer.occlusion = null
          }
          for (const c of tankCvs) c.style.opacity = String(x * x * (3 - 2 * x))
        }
        // side by side (all close to their middle): the wave comes now (the pointer needs 0.9 s)
        script.forEach((st, i) => {
          if (!st.together || fired.has(i) || st.at - s <= 0.9 || s < (plan.waveMin ?? 3.5) || layer.fish.length < 2) return
          if (!meetAt) return
          const near = (f: Fish2, i: number) => {
            const m = f.mouth(layer.H), p = meetSpot(i)
            return Math.hypot(m.x - p.x, m.y - p.y) < layer.H * TOGETHER
          }
          if (layer.fish.every(near)) st.at = s + 0.9
        })
        const eaten = foodN > 0 && !food.size
        waved = script.some((st, i) => st.what === 'wave' && fired.has(i))
        const spotFood = script.find((st) => st.what === 'food')!
        meetAt = plan.meet && eaten && !waved ? spot(spotFood) : null
        back = !!plan.home && waved && now - waveAt > BACK_AFTER * 1000
        script.forEach((st, i) => {
          if (fired.has(i) || s < st.at) return
          fired.add(i)
          const p = spot(st)
          lastSpot = st.what === 'food' ? p : null
          if (st.what === 'food') { dropFood(p.x, p.y); clicks.push({ x: p.x, y: p.y, at: now }) }
          else { makeWave(p.x, p.y); clicks.push({ x: p.x, y: p.y, at: now - 180 }, { x: p.x, y: p.y, at: now }) }
        })
        // pointer target: the next step's spot from 1.4 s before it; else rest at the side
        const next = script.find((st, i) => !fired.has(i) && st.at - s < 1.4)
        const rest = { x: reelView.left + reelView.w * 0.86, y: reelView.top + reelView.h * 0.82 }
        const lastAt = fired.size ? Math.max(...[...fired].map((i) => script[i].at)) : -Infinity
        if (!cur.ok) { cur.x = rest.x; cur.y = rest.y; cur.ok = true }
        // after a click the pointer stays a moment, then goes back to the side
        const aim = next ? spot(next) : s - lastAt > 1 ? rest : null
        if (aim) {
          const k = 1 - Math.exp(-dt * 4.5)
          cur.x += (aim.x - cur.x) * k
          cur.y += (aim.y - cur.y) * k
        }
        drawPointer(now)

        // still camera: a fish near the edge of the picture turns back early (never hugs it)
        if (plan.views === 1 && !plan.open && !back) {
          for (const f of layer.fish) {
            if (f.goal || (f as unknown as Priv).flee.left > 0.6) continue
            const mx = reelView.w * 0.2, my = reelView.h * 0.16
            if (f.x > reelView.left + mx && f.x < reelView.left + reelView.w - mx && f.y > reelView.top + my && f.y < reelView.top + reelView.h - my) continue
            const st = f as unknown as { tx: number; ty: number; restLeft: number }
            st.tx = reelView.left + reelView.w / 2
            st.ty = reelView.top + reelView.h / 2
            st.restLeft = 0
          }
        }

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
      // dev checks: where the fish are and when the clicks come
      ;(window as unknown as Record<string, unknown>).__reelFeed = () => ({
        s: (performance.now() - start) / 1000,
        fish: layer.fish.map((f) => [Math.round(((f.x - reelView.left) / reelView.w) * 100), Math.round(((f.y - reelView.top) / reelView.h) * 100)]),
        food: food.size,
        wave: script.find((x) => x.what === 'wave')!.at,
      })

      return {
        stop: () => {
          cancelAnimationFrame(raf)
          P.scare = scareWas
          P.puff = puffWas
          FISH2.turnRate = turnWas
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
          'restart script': () => { start = performance.now(); fired.clear(); script = plan.script.map((x) => ({ ...x })) },
        },
        /** where the camera looks: the next click spot (as the pointer goes there), then that
         *  food while it is in the water, else the middle of the fish */
        focus: () => {
          if (reelView.w <= 0) return null
          // open water: behind the fish (x only); after the scare behind the second one (the tang)
          // dark start: the camera stands still until the food is eaten
          if (plan.dark && (!foodN || food.size)) return { x: reelView.left + reelView.w / 2, y: reelView.top + reelView.h / 2 }
          if (plan.open && layer.fish.length > 1) {
            // only a gentle pan: never as far as the tank's glass, so the edges never look like walls
            const mid = reelView.left + reelView.w / 2
            const x = Math.min(mid + reelView.w * 0.22, Math.max(mid - reelView.w * 0.22, waved ? layer.fish[1].x : fishMiddle().x))
            return { x, y: reelView.top + reelView.h / 2 }
          }
          const s = (performance.now() - start) / 1000
          const next = script.find((st, i) => !fired.has(i) && st.at - s < 1.6)
          if (next) return spot(next)
          if (lastSpot && food.size) return lastSpot
          return fishMiddle()
        },
        onRecord: () => {
          // nothing left over from the preview: no old food, no fish still fleeing
          food.forEach((id) => aq!.removePellet(id))
          food.clear()
          clicks.length = 0
          waveAt = NaN
          aq!.setFish([]) // brand new fish: no old speed, heading or fright
          aq!.setFish(cast)
          foodN = 0
          meetAt = null
          back = false
          waved = false
          home.clear()
          spread()
          lastSpot = null
          start = performance.now()
          fired.clear()
          script = plan.script.map((x) => ({ ...x }))
          if (plan.fade) for (const c of tankCvs) c.style.opacity = '0'
          if (plan.dark) { shown = false; layer.occlusion = null }
          resetTrace()
        },
      }
    },
  }
}

export const FEED_SCENES: ReelScene[] = [feedScene('graph', TRIO), feedScene('graph', TRIO_DARK), feedScene('graph', FIRST)]
