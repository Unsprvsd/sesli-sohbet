// COLLISION reel scene: one angelfish swims back and forth THROUGH a row of green plants
// (the tank in its 2 workers: water, light, pebble floor + the plants, like the aquarium). The plants bend
// away from it with the app's own logic (decor.ts fishPush + spring). The plants worker
// reports every stem's / leaf's real push + spring numbers (decorProbe -> tankProbe); the
// call graph below (collisionPanels.ts) shows them. The fish weaves through the row and
// turns around INSIDE it several times (user), then leaves and comes back.

import type { DecorItem } from '../src/ascii/scenes/decor'
import { FISH2 } from '../src/ascii/scenes/fish2'
import { startFish3 } from '../src/ascii/scenes/fish3'
import { tankBoxAt, tankGeo } from '../src/ascii/scenes/tankview'
import { fishNearOf } from '../src/ascii/scenes/aquarium'
import { startTankReel } from './tankReel'
import { patternVariety, type ReelScene } from './reelScenes'

/** the row of green plants, all at the same depth as the fish's path */
const DEPTH = 0.5
const ITEMS: DecorItem[] = [
  { kind: 'plant', u: 0.36, t: DEPTH, size: 0.55, seed: 12 },
  { kind: 'plant', u: 0.46, t: DEPTH, size: 0.62, seed: 23 },
  { kind: 'plant', u: 0.55, t: DEPTH, size: 0.58, seed: 37 },
  { kind: 'plant', u: 0.65, t: DEPTH, size: 0.52, seed: 44 },
]

/** what the panels read every frame (page CSS px / front-glass px) */
export const coll = {
  on: false,
  fishX: 0, fishY: 0, // fish, front-glass px (the probe's space)
  r: 0, // fish radius in the push maths (FishNear.r)
  dir: 1, // swimming right (1) / left (-1)
}

type Steer = { tx: number; ty: number; tz: number; restLeft: number }

function collisionScene(viz: 'cgraph', label: string): ReelScene {
  return {
    where: 'reel only',
    settings: {},
    knobs: [],
    id: `reel-collision-${viz}`,
    name: `angelfish through plants · ${label}`,
    note: 'one angelfish swims back and forth through 4 green plants; the plants bend away (fishPush + spring); panel = the collision logic',
    code: 'ascii/scenes/decor.ts',
    viz,
    cam: { zoom: 2.6, x: 0.5, x2: 0.5, y: 0.75, follow: true },
    mount: (canvas, stage) => {
      const vary = patternVariety()
      vary.apply()
      coll.on = true
      let run: ReturnType<typeof startFish3> | null = null
      const stopTank = startTankReel(
        canvas,
        undefined,
        (m) => { if (run) run.layer.occlusion = m },
        () => (run ? fishNearOf(run.layer) : []),
        { items: ITEMS, swayMul: 1.5, probe: true }, // water + floor + the plants; calmer sway: the bending shows
      )
      const fishCv = document.createElement('canvas')
      stage.appendChild(fishCv)
      run = startFish3(fishCv, 'angel')
      const fl = run.layer
      const geo = () => (fl.W > 0 && fl.H > 0 ? tankGeo(fl.W, fl.H, FISH2.tankDepth * fl.H, ITEMS) : null)
      fl.geoAt = geo

      // the path (u = place across the tank, h = height in the water): in from the left,
      // then back and forth BETWEEN the plants (turns inside the row), out on the right,
      // the same weave back, out on the left; then again
      // heights: the plants are 0.52-0.62 of the water tall and each stem is pushed from its
      // middle, so the path stays low (0.14-0.32) = right through the stems, not over the tops
      const PATH: { u: number; h: number }[] = [
        { u: 0.5, h: 0.24 }, { u: 0.4, h: 0.3 }, { u: 0.6, h: 0.17 }, { u: 0.44, h: 0.26 },
        { u: 0.78, h: 0.24 },
        { u: 0.52, h: 0.32 }, { u: 0.63, h: 0.2 }, { u: 0.41, h: 0.14 }, { u: 0.56, h: 0.28 },
        { u: 0.23, h: 0.24 },
      ]
      let leg = 0
      let placed = false
      let raf = 0
      const at = (u: number, h: number) => {
        const b = tankBoxAt(fl.W, fl.H, DEPTH)
        return { x: b.left + u * (b.right - b.left), y: b.floor - (b.floor - b.top) * h }
      }
      const target = () => { const p = PATH[leg % PATH.length]; return at(p.u, p.h) }
      const frame = () => {
        raf = requestAnimationFrame(frame)
        vary.apply()
        const f = fl.fish[0]
        if (!f || fl.W <= 0) return
        const D = FISH2.tankDepth * fl.H
        const st = f as unknown as Steer
        if (!placed) {
          placed = true
          const p = at(0.23, 0.24) // start left of the row, low
          f.x = p.x
          f.y = p.y
          f.zPos = DEPTH * D
          f.yaw = 0 // facing right
        }
        let T = target()
        if (Math.hypot(f.x - T.x, f.y - T.y) < FISH2.size * fl.H * 0.35) { leg++; T = target() }
        st.tx = T.x
        st.ty = T.y
        st.tz = DEPTH * D
        st.restLeft = 0
        f.speedMul = 1.1
        // numbers for the panels
        const n = fishNearOf(fl)[0]
        if (n) { coll.fishX = n.X; coll.fishY = n.Y; coll.r = n.r }
        coll.dir = Math.cos(f.yaw) >= 0 ? 1 : -1
      }
      raf = requestAnimationFrame(frame)
      const r = run
      return {
        stop: () => {
          cancelAnimationFrame(raf)
          r.stop()
          stopTank()
          fishCv.remove()
          vary.restore()
          coll.on = false
        },
        focus: () => {
          const f = fl.fish[0]
          return f ? { x: f.x, y: f.y } : null
        },
        actions: { 'new pattern': r.newPattern },
        onRecord: () => { placed = false; leg = 0 },
      }
    },
  }
}

export const COLLISION_SCENES: ReelScene[] = [collisionScene('cgraph', 'function graph')]
