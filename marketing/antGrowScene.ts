// ANT FARM growth reel (15 s): close on one small room right under the ground, where the workers are
// digging; then the camera pulls out, a little faster all the time, while the nest grows to its final
// size (time-lapse: more rooms, more ants, quicker).
// Same drawing trick as antScene.ts: the nest is drawn at a few fixed zoom LEVELS on a grid that
// sits still in the soil, the reel camera zooms over that picture; ants are their own layer.

import { applyFinal } from '../src/ascii/tune'
import { ANTNEST, startAntNest } from '../src/ascii/scenes/antnest'
import { antV2Font, antV2Length } from '../src/ascii/scenes/antv2'
import { ANT_PAGE } from './antScene'
import type { ReelScene } from './reelScenes'

const [W, H] = ANT_PAGE.split('x').map(Number)
const OUT_W = 1080
const K = OUT_W / W // reel px per page px

const SECONDS = 15
const FULL = 1.06 // growth: every room + every loop
const GROW = [2.5, 13.8] // seconds: the time-lapse
const Z0 = 4.6 // zoom at the start (ground line + the small room)
const TOP_SPEED = 900 // x real time at the end of the time-lapse
const MAX_STEP = 20 // sim seconds in one video frame at most
const ANTS = [6, 45] // workers at the start / at the end
const LEVELS = [{ z: 1, from: 0 }, { z: 1.5, from: 1.65 }, { z: 2.2, from: 2.75 }, { z: 3.1, from: 4.0 }, { z: 4.2, from: 5.1 }]
const FADE = 0.35

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const ss = (k: number) => k * k * (3 - 2 * k)
/** how fast the colony's clock runs: real time at first, then a little faster all the time */
const speedAt = (t: number) => {
  const k = clamp((t - GROW[0]) / (GROW[1] - GROW[0]))
  return Math.exp(Math.log(TOP_SPEED) * k)
}
/** x kept inside -lim .. lim, softly */
const soft = (x: number, lim: number) => (lim <= 0 ? 0 : x / Math.pow(1 + Math.pow(Math.abs(x / lim), 10), 0.1))

function antGrowScene(): ReelScene {
  return {
    where: 'reel only', settings: {}, knobs: [],
    id: 'reel-ant-grow',
    name: 'ant farm · one room -> full nest (15 s time-lapse)',
    note: 'workers dig one small room under the ground, then zoom out, a bit faster all the time, while it grows',
    code: 'ascii/scenes/antnest.ts',
    codeStart: /^export function genNest/,
    seconds: SECONDS,
    bright: 1.45, // x the reel's 1.4: brighter than the app, the video looked dark on a phone (user)
    contrast: 1.15,
    cam: { screen: ANT_PAGE, zoom: 1, x: 0.5, x2: 0.5, y: 0.5, follow: false },
    mount: (canvas) => {
      const S = ANTNEST
      const was = { ...S }
      applyFinal(S, 'antnest')
      Object.assign(S, { v2: false, digOn: true, surfaceStart: false, showLabel: false, follow: false, view: 'zoom', zoom: 1, camX: 0.5, camY: 0.5, ants: ANTS[0], maxAnts: 60, breed: false, diggers: 1, foragers: 0, nurses: 0, digTime: 1.2, cellsPerBite: 14, hatchTime: 1e6, cellsPerAnt: 0, waterFlows: false, queenGrowFrom: 1, queenGrowTo: 1, idleMin: 0.3, idleMax: 2.5, seed: seedNow })

      // the nest draws on its own hidden canvas; `canvas` gets the camera picture
      const host = document.createElement('div')
      host.style.cssText = `position:fixed;left:-9000px;top:0;width:${W}px;height:${H}px`
      const nestCv = document.createElement('canvas')
      nestCv.style.cssText = 'width:100%;height:100%;display:block'
      host.appendChild(nestCv)
      document.body.appendChild(host)
      canvas.width = OUT_W
      canvas.height = Math.round(H * K)
      const g = canvas.getContext('2d')!
      const old = document.createElement('canvas') // the last picture of the level before (fades out)
      const og = old.getContext('2d')!
      const layer = () => document.createElement('canvas').getContext('2d')!
      const antsNew = layer()
      const oldView = { x: 0, y: 0, z: 1, at: -9 }
      const nest = startAntNest(nestCv, { dpr: 3, oneRoom: true })
      const R = nest.reel

      // the same "random" in every take
      const randomWas = Math.random
      const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296 }

      let start = performance.now()
      let level = 0
      let room = { x: W / 2, y: H * 0.3 } // where the camera starts: a bit above the small room, so the ground shows

      const setView = (z: number, left: number, top: number) => {
        // whole letters only: the letter grid stays still in the soil
        const a = R.anim(), cw = (a?.cw ?? 2.4) / z, lh = (a?.lh ?? 4) / z
        const snap = (v: number, c: number, max: number) => Math.max(0, Math.min(Math.floor(max / c + 1e-6), Math.round(v / c))) * c
        S.zoom = z
        S.foodLetters = (1.6 * z) / antV2Font((S.antSize * Math.min(W, H)) / 100 / antV2Length(), z)
        S.camX = (snap(left, cw, W - W / z) + W / (2 * z)) / W
        S.camY = (snap(top, lh, H - H / z) + H / (2 * z)) / H
      }
      let zoom = Z0, behind = 0
      const camera = (t: number) => {
        const Z = zoom * (1 + 0.07 * (1 - clamp(t / GROW[0])))
        const x = W / 2 + soft(room.x - W / 2, (W / 2) * (1 - 1 / Z)), y = H / 2 + soft(room.y - H / 2, (H / 2) * (1 - 1 / Z))
        return { Z, left: x - W / (2 * Z), top: y - H / (2 * Z) }
      }
      const levelFor = (Z: number) => LEVELS.reduce((best, l, i) => (Z >= l.from ? i : best), 0)
      /** draw level `i` around the camera view c */
      const place = (i: number, c: { Z: number; left: number; top: number }) => {
        const z = LEVELS[i].z
        setView(z, c.left + (W / c.Z - W / z) / 2, c.top + (H / c.Z - H / z) / 2)
      }

      const restart = () => {
        Math.random = seeded(7)
        oldView.at = -9
        zoom = Z0
        behind = 0
        setView(1, 0, 0)
        R.restart()
        R.sim(0.05) // makes the world (the one room, the queen)
        S.queenDeeper = 999 // she stays in her first room
        R.digPlan(FULL)
        S.ants = ANTS[0]
        R.sim(6) // the workers are at the dig front when the video starts
        const s = R.startRoom(), a = R.anim()
        if (s && a) room = { x: s.x, y: s.y - a.u * 1.5 }
        level = levelFor(Z0)
        place(level, camera(0))
        start = performance.now()
      }

      let raf = 0, last = performance.now()
      const frame = () => {
        raf = requestAnimationFrame(frame)
        const now = performance.now()
        const dt = Math.min(0.1, (now - last) / 1000)
        last = now
        if ((now - start) / 1000 > SECONDS + 1) restart()
        const t = Math.max(0, (now - start) / 1000)
        const a = R.anim()
        if (!a) return
        // time-lapse of the real work: the nest only opens where an ant bites; the clock just runs faster and faster
        behind += dt * (speedAt(t) - 1) // (the nest's own loop already lives 1 x)
        const run = Math.min(MAX_STEP, Math.floor(behind / 0.05) * 0.05)
        if (run > 0) { behind -= run; R.sim(run) }
        const d = R.dug()
        const p = d?.p ?? 0
        S.ants = Math.round(ANTS[0] + (ANTS[1] - ANTS[0]) * Math.min(1, p * 2.2)) // new workers walk in from outside
        // the camera pulls out as far as the dug nest needs (never closer again)
        if (d && t > GROW[0]) {
          const need = Math.max(1, Math.min(Z0, W / ((d.x1 - d.x0) * 1.35), H / ((d.y1 - d.y0) * 1.35)))
          const last = ss(clamp((t - (GROW[1] - 2)) / 2)) // the end: the whole picture
          const want = need + (1 - need) * last
          const k = 1 - Math.exp(-dt * 1.6)
          if (want < zoom) zoom += (want - zoom) * k
          const tx = (d.x0 + d.x1) / 2, ty = (d.y0 + d.y1) / 2
          room.x += (tx - room.x) * k
          room.y += (ty - room.y) * k
        }

        const c = camera(t)
        g.fillStyle = '#000'
        g.fillRect(0, 0, canvas.width, canvas.height)
        const put = (pic: HTMLCanvasElement, v: { x: number; y: number; z: number }) =>
          g.drawImage(pic, (v.x - c.left) * c.Z * K, (v.y - c.top) * c.Z * K, (W / v.z) * c.Z * K, (H / v.z) * c.Z * K)
        const view = { x: a.vx, y: a.vy, z: a.z }
        put(nestCv, view)
        const f = 1 - (now / 1000 - oldView.at) / FADE
        if (f > 0) {
          g.globalAlpha = Math.min(1, ss(clamp(f)))
          put(old, oldView)
          g.globalAlpha = 1
        }
        if (antsNew.canvas.width !== nestCv.width || antsNew.canvas.height !== nestCv.height) { antsNew.canvas.width = nestCv.width; antsNew.canvas.height = nestCv.height }
        R.ants(antsNew, view, now / 1000, dt)
        put(antsNew.canvas, view)

        // the picture for the next frame: a wider level, or the same level moved on
        const n = camera(t + 0.15)
        const next = levelFor(n.Z)
        const z = LEVELS[level].z
        const inside = n.left >= a.vx - 0.5 && n.top >= a.vy - 0.5 && n.left + W / n.Z <= a.vx + W / z + 0.5 && n.top + H / n.Z <= a.vy + H / z + 0.5
        if (next !== level || (z > 1 && !inside)) {
          if (next !== level) {
            if (old.width !== nestCv.width || old.height !== nestCv.height) { old.width = nestCv.width; old.height = nestCv.height }
            og.clearRect(0, 0, old.width, old.height)
            og.drawImage(nestCv, 0, 0)
            Object.assign(oldView, { x: a.vx, y: a.vy, z: a.z, at: now / 1000 })
          }
          level = next
          place(level, n)
        }
      }
      restart()
      raf = requestAnimationFrame(frame)
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__antGrow = { R, S, zoom: () => zoom, jump: (t: number) => { start = performance.now() - t * 1000 } }

      return {
        stop: () => {
          cancelAnimationFrame(raf)
          nest.stop()
          Math.random = randomWas
          host.remove()
          Object.assign(S, was)
        },
        actions: {
          'restart video': restart,
          'other nest': () => { S.seed = seedNow = 1 + Math.floor(randomWas() * 9999); restart() },
          'standard nest': () => { S.seed = seedNow = 83; restart() },
        },
        stats: () => {
          const a = R.anim()
          return a ? `ants ${a.ants.length}` : ''
        },
        onRecord: restart,
      }
    },
  }
}
/** which nest (kept when the scene restarts) */
let seedNow = 83

export const ANT_GROW_SCENES: ReelScene[] = [antGrowScene()]
