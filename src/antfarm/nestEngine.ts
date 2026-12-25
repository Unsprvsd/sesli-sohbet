// THE NEST OF THIS PAGE (one, outside React). `lead` = it really runs here (the admin's browser):
// it digs, eats, is saved, also while the farm is not on screen. Not `lead` = a mirror: it only
// shows what the admin's browser sends, and rests when nothing comes.

import { ANTNEST, startAntNest } from '../ascii/scenes/antnest'
import type { Farm } from './farm'
import { loadProgress, storeProgress, type FarmProgress, type NestDelta, type NestSave } from './nestSave'

/** the progress is saved this often, and when the page is hidden or closed */
const SAVE_MS = 5000
/** food older than the nest by this much is not put on the ground */
const FOOD_FRESH_MS = 5 * 60_000
/** size of a nest that is born while nobody looks at it */
const SIZE = { w: 1012, h: 504 }

type Run = ReturnType<typeof startAntNest>
type Nest = { key: string; lead: boolean; canvas: HTMLCanvasElement; run: Run; w: number; h: number; stretch: number; born: number; eggDone: boolean; eggDone2: boolean; fed: Set<string> }

let nest: Nest | null = null
let host: HTMLElement | null = null
let farm: Farm | null = null
let timers: number[] = []
/** may this page write the saved nest? (not a 2nd tab of the admin: the tab that runs the nest does it) */
let mayStore = true

/** the nest keeps its size for ever; the canvas is stretched to fill the room */
function fit() {
  if (!nest) return
  const W = host?.clientWidth ?? 0, H = host?.clientHeight ?? 0
  if (host && (!W || !H)) return
  nest.stretch = host ? Math.min(W / nest.w, H / nest.h) : 1
  Object.assign(nest.canvas.style, {
    inset: 'auto', left: host ? `${(W - nest.w * nest.stretch) / 2}px` : '-20000px', top: host ? `${(H - nest.h * nest.stretch) / 2}px` : '0',
    position: host ? 'absolute' : 'fixed', visibility: host ? 'visible' : 'hidden',
    width: `${nest.w}px`, height: `${nest.h}px`, transformOrigin: '0 0', transform: `scale(${nest.stretch})`,
  })
}
const place = () => {
  if (!nest) return
  fit()
  ;(host ?? document.body).appendChild(nest.canvas) // (off screen it stays in the page: a canvas needs a size to be built)
  nest.run.setIdle(!host)
}

function store() {
  if (!nest || !(nest.lead || mayStore)) return
  const s = nest.run.save()
  if (s) storeProgress(nest.key, { nest: s, born: nest.born, eggDone: nest.eggDone, eggDone2: nest.eggDone2, fed: [...nest.fed].slice(-200) })
}
const onHide = () => {
  if (document.hidden) store()
}

/** what was bought: the queen, her first egg (free), food at its spots, the boost */
function buyings() {
  if (!nest?.lead || !farm) return
  const { run } = nest
  run.setSpeed(farm.boostUntil > Date.now() ? 2 : 1)
  if (!farm.queenAt) return
  run.callQueen()
  if (!nest.eggDone && run.eggAtQueen()) nest.eggDone = true
  // a second queen: the red colony
  if (farm.rivalAt) {
    run.callRival()
    if (!nest.eggDone2 && run.eggAtQueen(true)) nest.eggDone2 = true
  }
  for (const f of farm.foods) {
    if (nest.fed.has(f.id) || f.at < nest.born - FOOD_FRESH_MS) continue
    if (!run.dropFoodFrac(f.x, 1)) break // not ready yet: again next round
    nest.fed.add(f.id)
  }
}

function start(key: string, lead: boolean, from: FarmProgress | null) {
  close(false)
  const canvas = document.createElement('canvas')
  canvas.className = 'env-canvas'
  Object.assign(ANTNEST, {
    showLabel: false,
    surfaceStart: true, // the queen walks in from the surface, workers come out and dig
    ants: 2, // only 2 workers at the start (they do every job in turn); all the others are born from the queen's eggs
    flexWorkers: true,
    pileLook: 8, // 1 bought food = 1 unit, drawn as a small pile
  })
  const w = from?.nest.w ?? (host ? Math.max(640, host.clientWidth) : SIZE.w), h = from?.nest.h ?? (host ? Math.max(360, host.clientHeight) : SIZE.h)
  const n: Nest = { key, lead, canvas, w, h, stretch: 1, born: from?.born ?? Date.now(), eggDone: from?.eggDone ?? false, eggDone2: from?.eggDone2 ?? false, fed: new Set(from?.fed ?? []), run: null as unknown as Run }
  nest = n
  fit()
  ;(host ?? document.body).appendChild(canvas)
  n.run = startAntNest(canvas, undefined, { save: from?.nest, stretch: () => n.stretch, mirror: !lead })
  n.run.digFromStart()
  n.run.live(0.05) // builds it now
  n.run.setIdle(!host)
  buyings()
  let last = performance.now()
  timers = [
    window.setInterval(store, SAVE_MS),
    window.setInterval(buyings, 700),
    // a hidden tab gets no animation frames: the admin's colony must live on for the others
    window.setInterval(() => {
      const now = performance.now(), dt = Math.min(5, (now - last) / 1000)
      last = now
      if (document.hidden && n.lead) n.run.live(dt)
    }, 500),
  ]
  window.addEventListener('pagehide', store)
  document.addEventListener('visibilitychange', onHide)
  if (import.meta.env.DEV) (window as unknown as { __antRun?: Run }).__antRun = n.run
}

function close(save = true) {
  if (!nest) return
  if (save) store()
  for (const t of timers) window.clearInterval(t)
  timers = []
  window.removeEventListener('pagehide', store)
  document.removeEventListener('visibilitychange', onHide)
  nest.run.stop()
  nest.canvas.remove()
  nest = null
}

export const nestEngine = {
  /** the nest of this server is needed here (starts it, or changes who runs it) */
  open(key: string, lead: boolean, admin: boolean) {
    if (nest && nest.key === key && nest.lead === lead) return
    store()
    mayStore = lead || !admin
    start(key, lead, loadProgress(key))
  },
  close,
  setFarm(f: Farm) {
    farm = f
    buyings()
  },
  /** the room of the farm opened / closed */
  show(el: HTMLElement) {
    host = el
    place()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => {
      ro.disconnect()
      if (host !== el) return
      host = null
      place()
    }
  },
  save: (): NestSave | null => nest?.run.save() ?? null,
  delta: (): NestDelta | null => nest?.run.takeDelta() ?? null,
  /** a mirror: the whole nest came from the admin */
  replace(key: string, s: NestSave) {
    if (nest?.lead) return
    start(key, false, { nest: s, born: nest?.born ?? Date.now(), eggDone: true, fed: [] })
    store()
  },
  apply: (d: NestDelta) => !!nest && !nest.lead && nest.run.applyDelta(d),
}
