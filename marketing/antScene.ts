// ANT FARM v1 reel: the real nest (startAntNest, dig mode). The FULL nest in the overview
// (it does not grow or change: user), then the camera slowly zooms in and travels through the
// real tunnels (the ants' own path finder): entrance -> eggs -> queen.
//
// Zoom: the nest draws letters of one size at any zoom. Drawing it anew for every camera position
// makes the letters flicker, so it is drawn at a few fixed zoom LEVELS, on a grid that sits still in
// the soil; the reel camera zooms and pans over that picture, and a new level fades in over the old one.
// The ants are a layer of their own: during a fade they are drawn LIVE for both levels, at the same spot
// (a frozen old picture of them looked like ants vanishing and appearing somewhere else).

import { applyFinal } from '../src/ascii/tune'
import { ANTNEST, startAntNest } from '../src/ascii/scenes/antnest'
import { antV2Font, antV2Length } from '../src/ascii/scenes/antv2'
import type { ReelScene } from './reelScenes'

/** page size of this scene: the shape of the reel's scene area, so the nest fills it */
export const ANT_PAGE = '760x811'
const [W, H] = ANT_PAGE.split('x').map(Number)
const OUT_W = 1080
const K = OUT_W / W // reel px per page px

export const SECONDS = 30
const FULL = 1.06 // growth: every room + every loop
const TRAVEL = [7.5, 26] // seconds: entrance -> queen
const MAX_TRIP = 900 // nest px: a longer way would be too fast to watch
const PRESIM = 40 // seconds the colony lives before the video starts (ants spread over the nest)
const QUEEN = 1.7 // x her standard size
const EGG_PX = 1.6
const EGGS = 5 // the clutch next to her
/** drawing levels: nest zoom z, used from total zoom `from` on */
const LEVELS = [{ z: 1, from: 0 }, { z: 1.5, from: 1.65 }, { z: 2.2, from: 2.75 }, { z: 3.1, from: 4.3 }, { z: 4.2, from: 6.4 }]
const FADE = 0.6

/** the clock of the scene: the code panel (antPanel.ts) runs on it too */
export const antReel = { t: 0 }

const ss = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
const zoomAt = (t: number) => Math.exp(Math.log(3.7) * ss(1.2, 11, t) + Math.log(2.1) * ss(9, SECONDS, t))
/** x kept inside -lim .. lim, softly */
const soft = (x: number, lim: number) => (lim <= 0 ? 0 : x / Math.pow(1 + Math.pow(Math.abs(x / lim), 10), 0.1))
type P = [number, number]

function antFarmScene(): ReelScene {
  return {
    where: 'reel only', settings: {}, knobs: [],
    id: 'reel-ant-farm',
    name: 'ant farm v1 · overview, zoom in, travel to the queen',
    note: 'the full nest, slow zoom through the real tunnels to the queen; panel = code jumping from function to function',
    code: 'ascii/scenes/antnest.ts',
    viz: 'antflow',
    seconds: SECONDS,
    bright: 1 / 1.4, // as in the app: the walls are white already, the reel's 1.4 only made the soil dots too bright (user)
    cam: { screen: ANT_PAGE, zoom: 1, x: 0.5, x2: 0.5, y: 0.5, follow: false },
    mount: (canvas) => {
      const S = ANTNEST
      const was = { ...S }
      applyFinal(S, 'antnest') // the user's v1 values
      Object.assign(S, { v2: false, digOn: true, surfaceStart: false, showLabel: false, follow: false, view: 'zoom', zoom: 1, camX: 0.5, camY: 0.5, ants: 30, maxAnts: 44, diggers: 0, foragers: 0, nurses: 0.2, hatchTime: 1e6, cellsPerAnt: 0, queenGrowFrom: QUEEN, idleMin: 1, idleMax: 8, seed: seedNow })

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
      const layer = () => { const c = document.createElement('canvas'); return c.getContext('2d')! }
      const antsNew = layer(), antsOld = layer()
      const oldView = { x: 0, y: 0, z: 1, at: -9 }
      const nest = startAntNest(nestCv, { dpr: 3, digStart: FULL })
      const R = nest.reel

      // the same "random" in every take
      const randomWas = Math.random
      const seeded = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296 }

      let start = performance.now()
      let way: P[] = [] // the smoothed camera way, 1 nest px per point
      let level = 0
      let wide = 0 // floor of the queen's room (cells)
      const setView = (z: number, left: number, top: number) => {
        // whole letters only: the letter grid stays still in the soil
        const a = R.anim(), cw = (a?.cw ?? 2.4) / z, lh = (a?.lh ?? 4) / z
        const snap = (v: number, c: number, max: number) => Math.max(0, Math.min(Math.floor(max / c + 1e-6), Math.round(v / c))) * c
        S.zoom = z
        // eggs: bigger than in the app, and growing evenly with the zoom (EGG_PX nest px per letter)
        S.foodLetters = (EGG_PX * z) / antV2Font((S.antSize * Math.min(W, H)) / 100 / antV2Length(), z)
        S.camX = (snap(left, cw, W - W / z) + W / (2 * z)) / W
        S.camY = (snap(top, lh, H - H / z) + H / (2 * z)) / H
      }
      const restart = () => {
        Math.random = seeded(7)
        way = []
        level = 0
        oldView.at = -9
        setView(1, 0, 0)
        R.restart()
        R.sim(0.05) // makes the world
        S.queenDeeper = was.queenDeeper
        // no food in the picture (user): the eggs lie next to the queen
        R.sim(PRESIM)
        clutch()
        planWay()
        S.queenDeeper = 999 // during the video the queen stays in her room (the camera travels to her)
        start = performance.now()
      }

      const queenAt = (): P | null => {
        const q = R.anim()?.ants.find((n) => n.ant.queen)
        if (!q) return null
        const p = q.surf.at(q.ant.x)
        return [p.x, p.y]
      }
      /** her eggs: a clutch on the same floor, right beside the queen; she stays near it */
      const clutch = () => {
        const a = R.anim(), tw = a?.tw, q = a?.ants.find((n) => n.ant.queen)
        if (!a || !tw || !q) return
        const T = tw.tiles, p = q.surf.at(q.ant.x)
        const qc = Math.floor(p.x / T.cw), qr = Math.floor(p.y / T.lh)
        const body = (S.antSize * a.u * q.ant.m.size) / T.cw // her length in cells
        const floor = (c: number, r: number) => T.open[r * T.cols + c] && !T.water[r * T.cols + c] && !T.open[(r + 1) * T.cols + c]
        // the floor of her room: column by column to both sides, as long as it goes on (a few rows up / down)
        const rows = new Map<number, number>()
        for (const dir of [-1, 1]) {
          let r = qr
          for (let c = qc; c > 2 && c < T.cols - 3 && Math.abs(c - qc) < 45; c += dir) {
            const k = [0, 1, -1, 2, -2, 3, -3].find((d) => floor(c, r + d))
            if (k === undefined) break
            rows.set(c, (r += k))
          }
        }
        const gap = body * 0.8 + 6 // eggs this far from her middle: beside her, not under her
        let best: { col: number; row: number; off: number } | null = null
        for (const [c, r] of rows) {
          if (![-2, -1, 1, 2].every((k) => rows.get(c + k) === r)) continue // a flat spot
          const dir = c >= qc ? 1 : -1
          const her = c - dir * gap // then she sits here
          const room = [...rows.keys()].some((k) => (k - her) * -dir >= body * 0.6) // with floor under all of her
          if (room && (!best || Math.abs(her - qc) < Math.abs(best.off))) best = { col: c, row: r, off: her - qc }
        }
        wide = rows.size
        if (!best) { tw.nursery = null; return }
        tw.nursery = { col: best.col, row: best.row, eggs: Array.from({ length: EGGS }, () => ({ hatchAt: 1e9 })), rev: tw.rev, wrev: tw.wrev, t: tw.clock, bad: false }
        // she is put beside them and stays there
        const goal = p.x + best.off * T.cw
        q.surf.extend(q.ant.x - 60 * T.cw, q.ant.x + 60 * T.cw)
        for (let i = 0; i < 6; i++) {
          const here = q.surf.at(q.ant.x), sign = here.tx >= 0 ? 1 : -1
          q.ant.shiftX(sign * (goal - here.x) * 0.9)
        }
        q.home = [q.ant.x - T.cw, q.ant.x + T.cw]
        q.target = q.ant.x
        q.anchor = q.ant.x
        R.sim(5)
      }
      /** the way through the tunnels, entrance -> queen */
      const planWay = () => {
        const a = R.anim(), w = a?.world, tw = a?.tw, q = queenAt()
        if (!a || !w || !tw || !q) return
        const len = (l: P[]) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0)
        const fit = w.path(w.entrance(), q)
        if (!fit || fit.length < 2) return
        // a short way: first through other rooms (the longest detour that still fits)
        if (len(fit) < MAX_TRIP * 0.75) {
          let best = len(fit)
          const direct = fit.slice()
          for (let k = 0; k < 40; k++) {
            const s = w.idleSpot()
            const p1 = s && w.path(w.entrance(), s), p2 = s && w.path(s, q)
            if (!p1 || !p2) continue
            const both = [...p1, ...p2], n = len(both)
            // no turning back on the same corridor: the way out must not run over the way in
            const back = p2.slice(6, 30).some((p) => p1.slice(0, -30).some((o) => Math.hypot(o[0] - p[0], o[1] - p[1]) < 5))
            if (n > best && n <= MAX_TRIP && !back) { best = n; fit.splice(0, fit.length, ...both) }
          }
          if (!fit.length) fit.push(...direct)
        }
        // even steps, then smooth (the camera glides, it does not hug the walls)
        const even: P[] = []
        for (let i = 1; i < fit.length; i++) {
          const [ax, ay] = fit[i - 1], [bx, by] = fit[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay)))
          for (let k = 0; k < n; k++) even.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n])
        }
        const smooth = (l: P[], r: number): P[] => l.map((_, i) => {
          const m = Math.min(r, i, l.length - 1 - i) // the ends stay where they are
          let x = 0, y = 0
          for (let k = i - m; k <= i + m; k++) { x += l[k][0]; y += l[k][1] }
          return [x / (2 * m + 1), y / (2 * m + 1)]
        })
        way = smooth(smooth(smooth(even, 30), 30), 20)
      }
      /** where the camera looks at time t: centre + total zoom */
      const queenEye = { x: 0, y: 0, ok: false }
      const camera = (t: number) => {
        const Z = zoomAt(t)
        let p: P = way[0] ?? [R.anim()?.tw?.entX ?? W / 2, H * S.surface]
        if (way.length) {
          const u = Math.min(1, Math.max(0, (t - TRAVEL[0]) / (TRAVEL[1] - TRAVEL[0])))
          const e = u < 0.2 ? (u * u) / 0.4 : u > 0.8 ? 0.8 - ((1 - u) * (1 - u)) / 0.4 : u - 0.1 // soft start + stop, even speed between
          p = way[Math.round((e / 0.8) * (way.length - 1))]
          const i = (e / 0.8) * (way.length - 1), f = Math.floor(i), n = way[Math.min(way.length - 1, f + 1)]
          p = [way[f][0] + (n[0] - way[f][0]) * (i - f), way[f][1] + (n[1] - way[f][1]) * (i - f)]
          const k = ss(TRAVEL[1] - 2, TRAVEL[1] + 2, t) // at the end: with the living queen
          if (k > 0 && queenEye.ok) p = [p[0] + (queenEye.x - p[0]) * k, p[1] + (queenEye.y - p[1]) * k]
        }
        const x = W / 2 + soft(p[0] - W / 2, (W / 2) * (1 - 1 / Z)), y = H / 2 + soft(p[1] - H / 2, (H / 2) * (1 - 1 / Z))
        return { Z, left: x - W / (2 * Z), top: y - H / (2 * Z) }
      }

      let raf = 0, last = performance.now()
      const frame = () => {
        raf = requestAnimationFrame(frame)
        const now = performance.now()
        const dt = Math.min(0.1, (now - last) / 1000)
        last = now
        if ((now - start) / 1000 > SECONDS + 1) restart()
        const t = (antReel.t = Math.max(0, (now - start) / 1000))
        const a = R.anim()
        if (!a) return
        const q = queenAt()
        if (q) {
          const k = queenEye.ok ? 1 - Math.exp(-dt * 1.5) : 1
          queenEye.x += (q[0] - queenEye.x) * k
          queenEye.y += (q[1] - a.u * 1.5 - queenEye.y) * k
          queenEye.ok = true
        }
        // the camera over the picture the nest just drew
        const c = camera(t)
        g.fillStyle = '#000'
        g.fillRect(0, 0, canvas.width, canvas.height)
        const put = (pic: HTMLCanvasElement, v: { x: number; y: number; z: number }) =>
          g.drawImage(pic, (v.x - c.left) * c.Z * K, (v.y - c.top) * c.Z * K, (W / v.z) * c.Z * K, (H / v.z) * c.Z * K)
        const view = { x: a.vx, y: a.vy, z: a.z }
        put(nestCv, view)
        const f = 1 - (now / 1000 - oldView.at) / FADE
        if (f > 0) {
          g.globalAlpha = Math.min(1, f * f * (3 - 2 * f))
          put(old, oldView)
          g.globalAlpha = 1
        }
        for (const l of [antsNew, antsOld]) if (l.canvas.width !== nestCv.width || l.canvas.height !== nestCv.height) { l.canvas.width = nestCv.width; l.canvas.height = nestCv.height }
        R.ants(antsNew, view, now / 1000, dt)
        const fs = f > 0 ? f * f * (3 - 2 * f) : 0
        g.globalAlpha = Math.min(1, 2 * (1 - fs))
        put(antsNew.canvas, view)
        if (fs > 0) {
          R.ants(antsOld, oldView, now / 1000, 0)
          g.globalAlpha = Math.min(1, 2 * fs)
          put(antsOld.canvas, oldView)
        }
        g.globalAlpha = 1
        // the picture for the next frame: a new level, or the same level moved on
        const n = camera(t + 0.1)
        let want = 0
        LEVELS.forEach((l, i) => { if (n.Z >= l.from) want = i })
        const z = LEVELS[want].z, vw = W / z, vh = H / z
        if (want !== level) {
          if (old.width !== nestCv.width || old.height !== nestCv.height) { old.width = nestCv.width; old.height = nestCv.height }
          og.drawImage(nestCv, 0, 0)
          Object.assign(oldView, { x: a.vx, y: a.vy, z: a.z, at: now / 1000 })
        }
        const inside = [c, n].every((v) => v.left >= a.vx && v.top >= a.vy && v.left + W / v.Z <= a.vx + vw && v.top + H / v.Z <= a.vy + vh)
        if (want !== level || (z > 1 && !inside)) {
          const m = camera(t + 0.35) // a little ahead, so it lasts longer
          setView(z, m.left + (W / m.Z - vw) / 2, m.top + (H / m.Z - vh) / 2)
        }
        level = want
      }
      restart()
      raf = requestAnimationFrame(frame)
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__antReel = { R, S, seed: (n: number) => { S.seed = seedNow = n; restart() }, queenAt, wide: () => wide, jump: (t: number) => { start = performance.now() - t * 1000 }, way: () => way, camera }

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
          'standard nest': () => { S.seed = seedNow = 1; restart() },
        },
        stats: () => {
          const a = R.anim(), tw = a?.tw
          return tw ? `ants ${a.ants.length} · eggs ${tw.queen.eggs + tw.carriedEggs + (tw.nursery?.eggs.length ?? 0)}` : ''
        },
        onRecord: restart,
      }
    },
  }
}
/** which nest (kept when the scene restarts) */
let seedNow = 83

export const ANT_SCENES: ReelScene[] = [antFarmScene()]
