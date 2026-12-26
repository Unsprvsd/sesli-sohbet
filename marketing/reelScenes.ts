// Reel-only scenes: ONE kind of asset on black, drawn by the same code as in the aquarium
// (same letters, colours, glow, motion, normal letter size), so it looks like in the app.
// - fish: several fish v3 of one kind, each with its own pattern (seed); they swim inside the
//   part of the page the camera shows (`reelView`), so all of them stay in the reel
// - plant + fish: the tank's plants layer (worker) with a one-item decor list, no water / floor,
//   and fish swimming around it with the SAME interactions as the aquarium: plants bend away
//   from the fish, fish behind the plant are hidden by it (depth map). The sway is turned up
//   for reels (`reelOpts.sway`, the app keeps its own values)

import type { Mounted, Scene } from '../src/studio/scenes'
import type { DecorItem } from '../src/ascii/scenes/decor'
import { FISH3_BETTA, FISH3_BY_VIDEO, fish3Size, startFish3 } from '../src/ascii/scenes/fish3'
import { FISH2, Fish2 } from '../src/ascii/scenes/fish2'
import { tankBoxAt, tankGeo, tankSurfaceY } from '../src/ascii/scenes/tankview'
import { currentDecor } from '../src/ascii/scenes/decorSeed'
import { fishNearOf } from '../src/ascii/scenes/aquarium'
import { startTankReel } from './tankReel'

export type Cam = { screen: string; zoom: number; x: number; x2: number; y: number; follow: boolean }

/** reel options set by the reel page before a scene starts */
export const reelOpts = { fish: 3, sway: 3, variety: 0.3, fade: 6, glow: 2 }

/** pattern settings scaled by the "pattern variety" slider (0 = every fish the standard look,
 *  1 = as varied as in the app); each fish's pattern is rebuilt when they change */
const VARY_KEYS = ['patternAmount', 'markWarp', 'sideDiffer', 'shadeVary', 'satVary', 'hueVary', 'tailVary', 'sizeVary', 'tailLenVary'] as const

/** apply() every frame while a fish scene runs; restore() puts the app values back */
export function patternVariety() {
  const saved = Object.values(FISH3_BY_VIDEO).map(({ S }) => ({ S, was: Object.fromEntries(VARY_KEYS.map((k) => [k, S[k]])) as Record<string, number> }))
  return {
    apply: () => {
      for (const { S, was } of saved) for (const k of VARY_KEYS) (S as Record<string, unknown>)[k] = was[k] * reelOpts.variety
    },
    restore: () => {
      for (const { S, was } of saved) for (const k of VARY_KEYS) (S as Record<string, unknown>)[k] = was[k]
    },
  }
}

/** the part of the page the camera shows (page CSS px); kept up to date by the reel page */
export const reelView = { left: 0, top: 0, w: 0, h: 0 }

export type ReelMounted = Mounted & {
  /** the point the camera follows (page CSS px), if the scene has one */
  focus?: () => { x: number; y: number } | null
  /** is any fish touching an edge of its water box now? (the recorder skips those parts) */
  wallHit?: () => boolean
  /** the scene moves the camera itself: left-right place 0..1 (instead of start -> end) */
  camX?: () => number
  /** live numbers for the corner text (used when the stats line is empty) */
  stats?: () => string
  /** recording starts: the scene starts its script from the beginning */
  onRecord?: () => void
  /** the code panel's own clock (seconds), e.g. it moves only while an animal walks */
  codeT?: () => number
}

export type ReelScene = Scene & {
  /** code file shown below (path under src/) */
  code: string
  /** the code panel starts at the first line matching this (e.g. the drawing function) */
  codeStart?: RegExp
  /** camera to start with when this scene is picked */
  cam: Partial<Cam>
  /** instead of the scrolling code: a panel that shows the functions running (vizPanels.ts) */
  viz?: 'graph' | 'seedmap' | 'cgraph' | 'antflow'
  /** video length this scene is written for */
  seconds?: number
  /** x the brightness slider (the reel default 1.4 is too much for some scenes) */
  bright?: number
  /** contrast of the scene picture (x the contrast slider) */
  contrast?: number
  mount: (canvas: HTMLCanvasElement, stage: HTMLElement) => ReelMounted
}

const base = { where: 'reel only', settings: {}, knobs: [] }

type FishRun = ReturnType<typeof startFish3>

/** water box = the part of the page the camera shows (small margin), so every fish stays in
 *  the reel; before the reel page knows the view: the normal tank box */
function viewBox(run: FishRun) {
  const fl = run.layer
  const box = (z: number) => {
    if (reelView.w <= 0) return tankBoxAt(fl.W, fl.H, z)
    const m = Math.min(reelView.w, reelView.h) * 0.04
    return { top: reelView.top + m, floor: reelView.top + reelView.h - m, left: reelView.left + m, right: reelView.left + reelView.w - m }
  }
  fl.boxAt = box
  fl.surfaceAt = (z) => (reelView.w > 0 ? box(z).top : tankSurfaceY(fl.H, z))
  /** same limits as Fish2.update: a fish is stopped there = looks like hitting a wall */
  return () => {
    const len = FISH2.size * fl.H
    return fl.fish.some((f) => {
      const b = box(f.zn), sc = f.scale(), e = 2
      return f.x <= b.left + len * 0.5 * sc + e || f.x >= b.right - len * 0.5 * sc - e
        || f.y <= b.top + len * 0.3 * sc + e || f.y >= b.floor - len * 0.2 * sc - e
    })
  }
}

/** keeps reelOpts.fish fish in the layer (the scene makes the first one); kinds are used in
 *  turn; each new Fish2 = its own random pattern. Returns "stop". */
function keepFish(run: FishRun, kinds: string[], everyFrame?: () => void) {
  const fl = run.layer
  let raf = 0
  const fill = () => {
    raf = requestAnimationFrame(fill)
    everyFrame?.()
    const want = Math.max(1, Math.round(reelOpts.fish))
    if (fl.fish.length < 1 || fl.W <= 0) return
    while (fl.fish.length < want) {
      const kind = kinds[fl.fish.length % kinds.length]
      const f = new Fish2(fl.W, fl.H, kind)
      f.sizeMul = fish3Size(kind)
      if (reelView.w > 0) {
        f.x = reelView.left + (0.15 + 0.7 * Math.random()) * reelView.w
        f.y = reelView.top + (0.15 + 0.7 * Math.random()) * reelView.h
      }
      fl.fish.push(f)
    }
    if (fl.fish.length > want) fl.fish.length = want
  }
  raf = requestAnimationFrame(fill)
  return () => cancelAnimationFrame(raf)
}

function fishScene(which: 'clown' | 'angel' | 'rainbow' | 'tang', name: string): ReelScene {
  return {
    ...base,
    id: `reel-fish-${which}`,
    name: `fish: ${name}`,
    note: 'several fish v3 of one kind, each its own pattern, swimming inside the camera view (no tank drawn)',
    code: 'ascii/scenes/fish3.ts',
    codeStart: /^ {6}for \(let y = 0; y < bh; y\+\+\) \{/, // the per-letter loop: letter, colour, eye, fin, sparkle
    cam: { zoom: 3.5, x: 0.5, x2: 0.5, y: 0.5, follow: false },
    mount: (canvas) => {
      const vary = patternVariety() // close to the standard look (user)
      vary.apply()
      const run = startFish3(canvas, which)
      const wallHit = viewBox(run)
      const stopFill = keepFish(run, [run.layer.kinds.video], vary.apply)
      return {
        stop: () => {
          stopFill()
          run.stop()
          vary.restore()
        },
        actions: { 'new fish': run.newFish, 'new pattern': run.newPattern, 'turn now': run.turnNow },
        wallHit,
        focus: () => {
          const f = run.layer.fish[0]
          return f ? { x: f.x, y: f.y } : null
        },
      }
    },
  }
}

function plantScene(id: string, name: string, item: DecorItem, cam: Partial<Cam>): ReelScene {
  const items = [item] // one fixed list (tankGeo caches by this array)
  return {
    ...base,
    id: `reel-plant-${id}`,
    name: `plant + fish: ${name}`,
    note: 'one decor plant on black (tank plants layer, no water / floor) + fish; plants bend away from the fish, fish hide behind the plant',
    code: 'ascii/scenes/decor.ts',
    // drawing code: the anemone's tentacle loop / the plant's sway wave + leaves
    codeStart: item.kind === 'anemone' ? /^ {4}const steps = Math\.max\(4/ : /^ {2}const swayX = /,
    cam: { x: 0.5, x2: 0.5, follow: false, ...cam },
    mount: (canvas, stage) => {
      let run: FishRun | null = null
      // like the studio aquarium (mountTankV3): the plants worker gets the fish positions
      // (plants bend away) and gives back its depth map (fish behind the plant are hidden)
      const stopTank = startTankReel(
        canvas,
        undefined,
        (m) => { if (run) run.layer.occlusion = m },
        () => (run ? fishNearOf(run.layer) : []),
        { parts: ['plants'], items, swayMul: reelOpts.sway },
      )
      const fishCv = document.createElement('canvas')
      stage.appendChild(fishCv) // on top of the plant canvases
      run = startFish3(fishCv, 'clown')
      const fl = run.layer
      // the plant's geometry (no stones here = nothing hard to swim around)
      fl.geoAt = () => (fl.W > 0 && fl.H > 0 ? tankGeo(fl.W, fl.H, FISH2.tankDepth * fl.H, items) : null)
      const wallHit = viewBox(run)
      const stopFill = keepFish(run, ['clown-video', 'angel-video', 'rainbow-video'])
      const r = run
      return {
        stop: () => {
          stopFill()
          r.stop()
          fishCv.remove()
          stopTank()
        },
        actions: { 'new fish': r.newFish, 'new pattern': r.newPattern },
        wallHit,
      }
    },
  }
}

/** private steering fields of a fish (its target point and rest timer) */
type Steer = { tx: number; ty: number; tz: number; restLeft: number }

/** 3 clownfish: one near the front glass, two further back swimming round a flat ring
 *  (left-right + front-back, so we see them turn towards / away from us), on opposite sides */
function circlesScene(which: 'clown' | 'angel' | 'tang', name: string, tank = false): ReelScene {
  return {
    ...base,
    id: tank ? `reel-${which}-circles-tank` : which === 'clown' ? 'reel-clown-circles' : `reel-${which}-circles`, // clown id kept (saved settings)
    name: tank ? `3 ${name}: one in front, two circling behind · black fades into the aquarium` : `3 ${name}: one in front, two circling behind`,
    note: `one ${name.replace(/fish$/, 'fish')} at the front glass; two further back swim circles (flat ring, opposite sides)`,
    code: 'ascii/scenes/fish3.ts',
    codeStart: /^ {6}for \(let y = 0; y < bh; y\+\+\) \{/, // the per-letter loop: letter, colour, eye, fin, sparkle
    cam: { zoom: 3.5, x: 0.5, x2: 0.5, y: 0.5, follow: false },
    mount: (canvas, stage) => {
      const vary = patternVariety() // close to the standard clownfish (user)
      vary.apply()
      // tank version: the real aquarium (water, light, plants) under the fish, faded in from black
      let tankStop: (() => void) | null = null
      let tankCvs: HTMLCanvasElement[] = []
      let fishCv: HTMLCanvasElement | null = null
      let runRef: FishRun | null = null
      if (tank) {
        tankStop = startTankReel(
          canvas,
          undefined,
          (m) => { if (runRef) runRef.layer.occlusion = m },
          () => (runRef ? fishNearOf(runRef.layer) : []),
        )
        tankCvs = [...stage.querySelectorAll('canvas')].filter((c) => c !== canvas)
        fishCv = document.createElement('canvas')
        stage.appendChild(fishCv) // on top of the tank canvases
      }
      const run = startFish3(fishCv ?? canvas, which)
      runRef = run
      const wallHit = viewBox(run)
      // the tank's 3D shape: without it fishNearOf() is empty (plants never bend) and the fish
      // do not swim around stones / wood -> all aquarium laws on when the tank is shown
      if (tank) run.layer.geoAt = () => (run.layer.W > 0 && run.layer.H > 0 ? tankGeo(run.layer.W, run.layer.H, FISH2.tankDepth * run.layer.H) : null)
      let t0 = performance.now()
      const fade = () => {
        if (!tank) return
        const x = Math.min(1, Math.max(0, (performance.now() - t0) / 1000 / Math.max(0.5, reelOpts.fade)))
        const o = x * x * (3 - 2 * x) // smooth ease in / out
        for (const c of tankCvs) c.style.opacity = String(o)
      }
      const fl = run.layer
      // the circling fish must turn tighter + swim a bit faster (one round ~10 s); this
      // scene only, put back when it stops
      const turnWas = FISH2.turnRate
      FISH2.turnRate = 55
      const D = () => FISH2.tankDepth * fl.H // depth in px (0 front .. D back)
      const ring = () => ({
        cx: reelView.w > 0 ? reelView.left + reelView.w / 2 : fl.W / 2,
        cy: reelView.w > 0 ? reelView.top + reelView.h * 0.45 : fl.H / 2,
        rx: Math.max(90, (reelView.w > 0 ? reelView.w : fl.W) * 0.27),
        cz: 0.66 * D(),
        rz: 0.24 * D(),
      })
      let placed = false
      let raf = 0
      const direct = () => {
        raf = requestAnimationFrame(direct)
        vary.apply()
        if (fl.fish.length < 1 || fl.W <= 0 || reelView.w <= 0) return
        while (fl.fish.length < 3) {
          const f = new Fish2(fl.W, fl.H, `${which}-video`)
          f.sizeMul = fish3Size(`${which}-video`)
          fl.fish.push(f)
        }
        const R = ring()
        if (!placed) {
          // start: front fish in the middle at the glass, the other two on the ring
          placed = true
          const front = fl.fish[0]
          front.zPos = 0.03 * D()
          front.x = R.cx - reelView.w * 0.15
          front.y = reelView.top + reelView.h * 0.62
          fl.fish.slice(1).forEach((f, i) => {
            const a = i * Math.PI
            f.x = R.cx + R.rx * Math.cos(a)
            f.zPos = R.cz + R.rz * Math.sin(a)
            f.y = R.cy + (i ? 0.06 : -0.04) * reelView.h
            f.yaw = Math.PI / 2 + a // already swimming along the ring
            f.speedMul = 1.5
          })
        }
        // front fish: at the front glass, slowly left-right
        const fs = fl.fish[0] as unknown as Steer
        fs.tz = 0.03 * D()
        // slow left-right path across the view (it got stuck at the edge on its own)
        fs.tx = R.cx + Math.sin(performance.now() / 1000 * 0.35) * reelView.w * 0.3
        fs.ty = reelView.top + reelView.h * 0.62
        fs.restLeft = 0
        // back fish: target a bit ahead on the ring = they keep circling
        fl.fish.slice(1, 3).forEach((f, i) => {
          const st = f as unknown as Steer
          const a = Math.atan2((f.zPos - R.cz) / R.rz, (f.x - R.cx) / R.rx) + 0.7 // 0.7 rad ahead
          st.tx = R.cx + R.rx * Math.cos(a)
          st.tz = R.cz + R.rz * Math.sin(a)
          st.ty = R.cy + (i ? 0.06 : -0.04) * reelView.h
          st.restLeft = 0 // no resting while circling
          f.speedMul = 1.5
        })
        if (fl.fish.length > 3) fl.fish.length = 3
        // turn early: a fish that comes near an edge of the view gets a new goal on the inside,
        // so it makes a wide turn long before the edge (never touches / slides along it)
        const L = FISH2.size * fl.H
        if (which === 'tang') fl.fish.forEach((f) => {
          const st = f as unknown as Steer
          const sc = f.scale()
          const mx = L * 0.5 * sc + reelView.w * 0.1, my = L * 0.3 * sc + reelView.h * 0.12
          const l = reelView.left + mx, r = reelView.left + reelView.w - mx
          const t = reelView.top + my, b = reelView.top + reelView.h - my
          st.tx = Math.min(r - mx * 0.3, Math.max(l + mx * 0.3, st.tx))
          st.ty = Math.min(b, Math.max(t, st.ty))
          if (f.x < l || f.x > r || f.y < t || f.y > b) {
            st.tx = reelView.left + reelView.w / 2
            st.ty = reelView.top + reelView.h * 0.5
            st.restLeft = 0
          }
        })
      }
      raf = requestAnimationFrame(direct)
      let rafFade = 0
      const fadeLoop = () => { rafFade = requestAnimationFrame(fadeLoop); fade() }
      fade()
      rafFade = requestAnimationFrame(fadeLoop)
      return {
        onRecord: () => { t0 = performance.now(); fade() },
        stop: () => {
          cancelAnimationFrame(raf)
          cancelAnimationFrame(rafFade)
          fishCv?.remove()
          tankStop?.()
          run.stop()
          FISH2.turnRate = turnWas
          vary.restore()
        },
        actions: { 'new patterns': run.newPattern },
        // blue tang: no wallHit (fish turn early, "clean part only" is not needed and would cut the fade)
        ...(which === 'tang' ? {} : { wallHit }),
      }
    },
  }
}

/** blue tang: ONE swims calmly up top at the front, ANOTHER passes BEHIND through the navy plants
 *  (low, at the plants' depth: plant letters cover it, stems bend away). The real tank fades in
 *  from black (reelOpts.fade). Fish turn early (edge steering), different height bands. */
function tangPlantsScene(): ReelScene {
  const which = 'tang'
  return {
    ...base,
    id: 'reel-tang-plants-tank',
    name: 'blue tang: one up top, one through the blue plants · black fades into the aquarium',
    note: 'tang 1 wanders in the upper water at the front; tang 2 swims low and far back through the navy plants (depth map hides it, plants bend); black -> aquarium fade',
    code: 'ascii/scenes/fish3.ts',
    codeStart: /^ {6}for \(let y = 0; y < bh; y\+\+\) \{/,
    cam: { zoom: 3.5, x: 0.5, x2: 0.5, y: 0.9, follow: false },
    mount: (canvas, stage) => {
      const vary = patternVariety()
      vary.apply()
      let runRef: FishRun | null = null
      const stopTank = startTankReel(
        canvas,
        undefined,
        (m) => { if (runRef) runRef.layer.occlusion = m },
        () => (runRef ? fishNearOf(runRef.layer) : []),
        { swayMul: 2, glowMul: reelOpts.glow }, // reel copy only: plants sway a bit more + glow stronger
      )
      const tankCvs = [...stage.querySelectorAll('canvas')].filter((c) => c !== canvas)
      const fishCv = document.createElement('canvas')
      stage.appendChild(fishCv)
      const run = startFish3(fishCv, which)
      runRef = run
      viewBox(run)
      const fl = run.layer
      // the tank's 3D shape: plants bend away from the fish (fishNearOf), fish go around stones / wood
      fl.geoAt = () => (fl.W > 0 && fl.H > 0 ? tankGeo(fl.W, fl.H, FISH2.tankDepth * fl.H) : null)
      let t0 = performance.now()
      const fade = () => {
        const x = Math.min(1, Math.max(0, (performance.now() - t0) / 1000 / Math.max(0.5, reelOpts.fade)))
        const o = x * x * (3 - 2 * x)
        for (const c of tankCvs) c.style.opacity = String(o)
      }
      const D = () => FISH2.tankDepth * fl.H
      // the navy plants of the standard tank (seed 0): their middle across the tank + the back depth
      const navy = () => {
        const n = currentDecor().filter((it) => it.kind === 'navy')
        const t = n.length ? n.reduce((a, it) => a + it.t, 0) / n.length : 0.95
        const u = n.length ? n.reduce((a, it) => a + it.u, 0) / n.length : 0.5
        const b = tankBoxAt(fl.W, fl.H, t)
        return { x: b.left + u * (b.right - b.left), floor: b.floor, top: b.top, t }
      }
      /** depth (0 front .. 1 back) of the navy plant nearest to screen x (fallback: the average) */
      const navyDepthAt = (x: number, avg: number) => {
        let best = avg, bd = Infinity
        for (const it of currentDecor()) {
          if (it.kind !== 'navy') continue
          const bx = tankBoxAt(fl.W, fl.H, it.t)
          const d = Math.abs(bx.left + it.u * (bx.right - bx.left) - x)
          if (d < bd) { bd = d; best = it.t }
        }
        return best
      }
      let placed = false
      let raf = 0
      const direct = () => {
        raf = requestAnimationFrame(direct)
        vary.apply()
        if (fl.fish.length < 1 || fl.W <= 0 || reelView.w <= 0) return
        while (fl.fish.length < 2) {
          const f = new Fish2(fl.W, fl.H, `${which}-video`)
          f.sizeMul = fish3Size(`${which}-video`)
          fl.fish.push(f)
        }
        if (fl.fish.length > 2) fl.fish.length = 2
        const sec = (performance.now() - t0) / 1000
        const N = navy()
        const [a, b] = fl.fish
        const A = a as unknown as Steer, B = b as unknown as Steer
        const topY = reelView.top + reelView.h * (0.2 + 0.06 * Math.sin(sec * 0.23))
        if (!placed) {
          placed = true
          a.zPos = 0.12 * D()
          a.x = reelView.left + reelView.w * 0.72 // right side, its first goal is to the left
          a.y = topY
          a.yaw = Math.PI // facing left (yaw 0 = right, PI = left)
          b.zPos = N.t * D() * 0.985
          b.x = N.x - reelView.w * 0.3
          b.y = N.floor - (N.floor - N.top) * 0.2
          b.yaw = 0 // facing right
        }
        // fish 1: calm wander, upper water, front
        // own rhythm (two waves, uneven) and it starts going LEFT, while fish 2 starts going right:
        // the two must not swim the same way at the same time (user)
        const off = (s: number) => Math.cos(s * 0.4) * 0.75 + Math.sin(s * 0.95 + 1.3) * 0.25 // -1 .. 1
        const offA = off(sec)
        // fish 2 always heads for the END of the plant group OPPOSITE to where fish 1 is going,
        // told 1 s early (a mirrored path lagged 1.5-3 s and its goal sat beyond the edge limit:
        // measured) -> the two turn at about the same moment, opposite ways
        const goingRight = off(sec + 2.55) > off(sec + 2.5) // fish 1's goal moves right (2.5 s ahead: a turn takes time)
        A.tx = reelView.left + reelView.w / 2 + offA * reelView.w * 0.22
        A.ty = topY
        A.tz = (0.12 + 0.05 * Math.sin(sec * 0.17)) * D()
        A.restLeft = 0
        // fish 2: back and forth across the navy plants, low, at their depth, opposite to fish 1
        B.tx = N.x + (goingRight ? -1 : 1) * reelView.w * 0.2 + Math.sin(sec * 1.3 + 0.7) * reelView.w * 0.025
        B.ty = N.floor - (N.floor - N.top) * (0.25 + 0.07 * Math.sin(sec * 0.9))
        // depth of the navy plant it is passing (a plant only bends for a fish within +-0.12 depth)
        B.tz = navyDepthAt(b.x, N.t) * D()
        B.restLeft = 0
        // turn early near the view edges
        const L = FISH2.size * fl.H
        fl.fish.forEach((f) => {
          const st = f as unknown as Steer
          const sc = f.scale()
          const mx = L * 0.5 * sc + reelView.w * 0.1, my = L * 0.3 * sc + reelView.h * 0.08
          const l = reelView.left + mx, r = reelView.left + reelView.w - mx
          const t = reelView.top + my, bt = reelView.top + reelView.h - my
          st.tx = Math.min(r - mx * 0.3, Math.max(l + mx * 0.3, st.tx))
          st.ty = Math.min(bt, Math.max(t, st.ty))
          if (f.x < l || f.x > r || f.y < t || f.y > bt) {
            st.tx = reelView.left + reelView.w / 2
            st.ty = reelView.top + reelView.h * 0.5
          }
        })
      }
      raf = requestAnimationFrame(direct)
      let rafFade = 0
      const fadeLoop = () => { rafFade = requestAnimationFrame(fadeLoop); fade() }
      fade()
      rafFade = requestAnimationFrame(fadeLoop)
      return {
        onRecord: () => { t0 = performance.now(); fade() },
        stop: () => {
          cancelAnimationFrame(raf)
          cancelAnimationFrame(rafFade)
          fishCv.remove()
          stopTank()
          run.stop()
          vary.restore()
        },
        actions: { 'new patterns': run.newPattern },
      }
    },
  }
}

/** betta: ONE fish, the star. It swims a wide flat ring near the front (we see it from the side,
 *  towards us, the other side, away), so the cloth fins open and trail in every turn. Starts
 *  black, the real aquarium fades in. The code below = the cloth fins (finCloth.ts). */
function bettaScene(): ReelScene {
  // letter sizes for this reel (user: camera further away, letters bigger); the app keeps 3 / 5
  const FISH_LETTER = 4, TANK_LETTER = 7
  return {
    ...base,
    id: 'reel-betta-solo-tank',
    name: 'betta: one fish at the corals, cloth fins · black fades into the aquarium',
    note: 'one betta swims a wide ring around the corals at the left glass (in front of them, then behind); black -> aquarium fade; code = the live cloth fins',
    code: 'ascii/scenes/finCloth.ts',
    codeStart: /^ {4}const geo: Point\[\] = \[\]/,
    cam: { zoom: 2.8, x: 0, x2: 0.03, y: 0.88, follow: false },
    seconds: 15,
    mount: (canvas, stage) => {
      const vary = patternVariety()
      vary.apply()
      let runRef: FishRun | null = null
      const stopTank = startTankReel(
        canvas,
        undefined,
        (m) => { if (runRef) runRef.layer.occlusion = m },
        () => (runRef ? fishNearOf(runRef.layer) : []),
        { swayMul: 2, glowMul: reelOpts.glow, letter: TANK_LETTER }, // reel copy only
      )
      const tankCvs = [...stage.querySelectorAll('canvas')].filter((c) => c !== canvas)
      const fishCv = document.createElement('canvas')
      stage.appendChild(fishCv)
      const fishLetterWas = FISH3_BETTA.fontSize
      FISH3_BETTA.fontSize = FISH_LETTER
      const run = startFish3(fishCv, 'betta')
      runRef = run
      viewBox(run)
      const fl = run.layer
      fl.geoAt = () => (fl.W > 0 && fl.H > 0 ? tankGeo(fl.W, fl.H, FISH2.tankDepth * fl.H) : null)
      const turnWas = FISH2.turnRate
      FISH2.turnRate = 55 // the ring needs tighter turns; this scene only
      let t0 = performance.now()
      let placed = false
      let patternSet = false // clean white body (seed 5) instead of a random pattern; "new pattern" still works
      let raf = 0
      const direct = () => {
        raf = requestAnimationFrame(direct)
        vary.apply()
        const sec = (performance.now() - t0) / 1000
        const x = Math.min(1, Math.max(0, sec / Math.max(0.5, reelOpts.fade)))
        for (const c of tankCvs) c.style.opacity = String(x * x * (3 - 2 * x))
        const f = fl.fish[0]
        if (!f || fl.W <= 0 || reelView.w <= 0) return
        const D = FISH2.tankDepth * fl.H
        const cx = reelView.left + reelView.w * 0.54, cy = reelView.top + reelView.h * 0.46
        const rx = reelView.w * 0.25, cz = 0.18 * D, rz = 0.12 * D // the coral stands at 0.2: in front of it, then behind; wide and flat: long side views, short turns
        if (!placed) {
          placed = true
          if (!patternSet) f.seed = 5
          patternSet = true
          f.x = cx - rx * 0.8
          f.zPos = cz - rz * 0.6
          f.y = cy
          f.yaw = 0 // facing right
        }
        const st = f as unknown as Steer
        // a goal a bit ahead on the ring; it runs right at the front, back at the far side
        const a = Math.atan2((f.zPos - cz) / rz, (f.x - cx) / rx) + 0.8
        st.tx = cx + rx * Math.cos(a)
        st.tz = cz + rz * Math.sin(a)
        st.ty = cy + Math.sin(sec * 0.55) * reelView.h * 0.07
        st.restLeft = 0
        f.speedMul = 1.25
      }
      raf = requestAnimationFrame(direct)
      return {
        onRecord: () => { t0 = performance.now(); placed = false },
        stop: () => {
          cancelAnimationFrame(raf)
          FISH2.turnRate = turnWas
          FISH3_BETTA.fontSize = fishLetterWas
          fishCv.remove()
          stopTank()
          run.stop()
          vary.restore()
        },
        actions: { 'new pattern': run.newPattern },
      }
    },
  }
}

/** the whole aquarium (like the app: water, floor, stones, wood, plants) with 4 small clownfish,
 *  2 angelfish and 3 small rainbowfish; the camera glides from one end of the tank to the other.
 *  Same links as the studio aquarium: plants bend away from the fish, fish hide behind nearer
 *  decor (depth map), stones / wood are solid (tankGeo). */
function walkthroughScene(): ReelScene {
  // who swims in the tank: kind + size (× the kind's normal size; "small" = 0.75)
  const CAST: { kind: string; size: number }[] = [ // clownfish stay around the anemone
    { kind: 'clown-video', size: 0.75 },
    { kind: 'clown-video', size: 0.75 },
    { kind: 'clown-video', size: 0.75 },
    { kind: 'clown-video', size: 0.75 },
    { kind: 'angel-video', size: 1 },
    { kind: 'angel-video', size: 1 },
    { kind: 'rainbow-video', size: 0.75 },
    { kind: 'rainbow-video', size: 0.75 },
    { kind: 'rainbow-video', size: 0.75 },
  ]
  return {
    ...base,
    id: 'reel-aquarium-walk',
    name: 'aquarium walkthrough: 4 small clownfish (at the anemone), 2 angelfish, 3 small rainbowfish',
    note: 'the whole tank; the camera glides from one end to the other (camera start / end)',
    code: 'ascii/scenes/tankview.ts',
    codeStart: /^ {2}const bgFrame = /, // water, light, letter grid -> drawGrid -> plantFrame
    cam: { zoom: 2.2, x: 0, x2: 1, y: 0.55, follow: false },
    mount: (canvas, stage) => {
      const vary = patternVariety() // near-standard patterns (user)
      vary.apply()
      let run: FishRun | null = null
      const stopTank = startTankReel(
        canvas,
        undefined,
        (m) => { if (run) run.layer.occlusion = m },
        () => (run ? fishNearOf(run.layer) : []),
      )
      const fishCv = document.createElement('canvas')
      stage.appendChild(fishCv) // on top of the tank canvases
      run = startFish3(fishCv, 'clown')
      const fl = run.layer
      fl.surfaceAt = (z) => tankSurfaceY(fl.H, z)
      fl.boxAt = (z) => tankBoxAt(fl.W, fl.H, z)
      fl.geoAt = () => (fl.W > 0 && fl.H > 0 ? tankGeo(fl.W, fl.H, FISH2.tankDepth * fl.H) : null)
      /** around the anemone (screen x / y, depth px): a bit left / right, from just above the
       *  floor up to the tentacle tops, a bit in front of / behind it. null = no anemone */
      const anemoneZone = () => {
        const a = currentDecor().find((it) => it.kind === 'anemone')
        if (!a) return null
        const b = tankBoxAt(fl.W, fl.H, a.t)
        const D = FISH2.tankDepth * fl.H
        const x = b.left + a.u * (b.right - b.left)
        const tall = (b.floor - b.top) * Math.min(0.5, a.size * 1.1) // about the tentacle height
        const hw = fl.W * 0.045 // close around it (a wider / higher zone had them among the plants)
        return {
          x0: x - hw, x1: x + hw,
          y0: b.floor - tall * 0.85, y1: b.floor - tall * 0.1,
          z0: Math.max(0, a.t - 0.1) * D, z1: Math.min(1, a.t + 0.1) * D,
        }
      }
      const home = new WeakSet<Fish2>() // clownfish already placed at the anemone
      let raf = 0
      const cast = () => {
        raf = requestAnimationFrame(cast)
        vary.apply()
        if (fl.fish.length < 1 || fl.W <= 0) return
        while (fl.fish.length < CAST.length) fl.fish.push(new Fish2(fl.W, fl.H, CAST[fl.fish.length].kind))
        // the first fish was made by the scene as a clownfish = CAST[0]; sizes every frame
        fl.fish.forEach((f, i) => { f.sizeMul = fish3Size(CAST[i].kind) * CAST[i].size })
        // clownfish live in the anemone: a new swim target outside its zone -> a place near it
        const zone = anemoneZone()
        if (!zone) return
        fl.fish.forEach((f, i) => {
          if (CAST[i].kind !== 'clown-video') return
          const st = f as unknown as Steer
          if (!home.has(f)) {
            // start right at the anemone
            home.add(f)
            f.x = zone.x0 + Math.random() * (zone.x1 - zone.x0)
            f.y = zone.y0 + Math.random() * (zone.y1 - zone.y0)
            f.zPos = zone.z0 + Math.random() * (zone.z1 - zone.z0)
          }
          const inside = st.tx >= zone.x0 && st.tx <= zone.x1 && st.ty >= zone.y0 && st.ty <= zone.y1 && st.tz >= zone.z0 && st.tz <= zone.z1
          if (inside) return
          st.tx = zone.x0 + Math.random() * (zone.x1 - zone.x0)
          st.ty = zone.y0 + Math.random() * (zone.y1 - zone.y0)
          st.tz = zone.z0 + Math.random() * (zone.z1 - zone.z0)
        })
      }
      raf = requestAnimationFrame(cast)
      const r = run
      return {
        stop: () => {
          cancelAnimationFrame(raf)
          r.stop()
          fishCv.remove()
          stopTank()
          vary.restore()
        },
        actions: { 'new patterns': r.newPattern },
      }
    },
  }
}

// sizes / seeds as in the standard tank (DECOR_ITEMS), placed in the middle
export const REEL_SCENES: ReelScene[] = [
  bettaScene(),
  circlesScene('clown', 'clownfish'),
  circlesScene('angel', 'angelfish'),
  circlesScene('tang', 'blue tangs'),
  circlesScene('tang', 'blue tangs', true),
  tangPlantsScene(),
  walkthroughScene(),
  fishScene('clown', 'clownfish'),
  fishScene('angel', 'angelfish'),
  fishScene('tang', 'blue tang'),
  fishScene('rainbow', 'rainbowfish'),
  plantScene('green', 'green plant', { kind: 'plant', u: 0.5, t: 0.5, size: 0.62, seed: 12 }, { zoom: 3, y: 0.55 }),
  plantScene('red', 'red plant', { kind: 'red', u: 0.5, t: 0.5, size: 0.42, seed: 31 }, { zoom: 3.4, y: 0.7 }),
  plantScene('navy', 'navy plant', { kind: 'navy', u: 0.5, t: 0.5, size: 0.42, seed: 71 }, { zoom: 3.6, y: 0.75 }),
  plantScene('anemone', 'sea anemone', { kind: 'anemone', u: 0.5, t: 0.5, size: 0.32, seed: 81 }, { zoom: 5, y: 0.85 }),
]
