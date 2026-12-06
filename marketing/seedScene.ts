// PROCEDURAL GENERATION reel scene: the REAL aquarium; every 4 s a new tank seed, so
// decorFor(seed) builds a new layout. Same 3 fish swim on (2 clownfish, 1 angelfish).
// During each tank the camera flies from one end of the tank to the other. Between tanks:
// fade to black, the seed changes while it is black, and it stays black until the tank
// workers show the NEW tank (no flash of the old one), then it fades in. The panel below (seedPanel.ts) shows the seed as a black-and-white,
// blurred noise map: its random numbers + the placed objects.
//
// PICKING (user): "new random tank" shows a fresh seed (it loops, with the flyover);
// "keep it" adds it to the kept list (saved in the browser); "play kept" / recording plays
// the kept tanks in order (up to 5 = 20 s).

import { startAquarium } from '../src/ascii/scenes/aquarium'
import { DECOR } from '../src/ascii/scenes/decor'
import { startTankReel } from './tankReel'
import { patternVariety, type ReelScene } from './reelScenes'
import { CAST } from './feedScene'

export const SEED_TIME = 4 // 5 tanks = 20 s (user)
export const MAX_KEPT = 5
const KEY = 'reel-maker:seeds'
const DEFAULT_SEEDS = [7341, 52906, 18877, 90412, 26655]

const loadKept = (): number[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return Array.isArray(v) ? v.filter((n) => Number.isFinite(n)).slice(0, MAX_KEPT) : []
  } catch { return [] }
}
const saveKept = (v: number[]) => { try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* fine */ } }

/** what the panel reads: which seed now, since when (page clock, seconds), place in the list */
export const seedNow = { seed: DEFAULT_SEEDS[0], index: 0, total: 1, at: 0, preview: false }

const ease = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }

function seedScene(): ReelScene {
  return {
    where: 'reel only',
    settings: {},
    knobs: [],
    id: 'reel-seeds',
    name: 'procedural generation: kept tanks, 4 s each, camera flyover + noise map',
    note: 'the real aquarium; pick tanks with "new random tank" / "keep it"; each tank 4 s with a camera flyover; panel = the seed as a blurred noise map',
    code: 'ascii/scenes/decorSeed.ts',
    viz: 'seedmap',
    cam: { zoom: 2.2, x: 0, x2: 1, y: 0.55, follow: false },
    mount: (canvas, stage) => {
      const vary = patternVariety()
      vary.apply()
      const seedWas = DECOR.layoutSeed
      let kept = loadKept()
      // preview = one seed looping (while picking); else the kept list (or the defaults)
      let preview: number | null = null
      const list = () => (preview !== null ? [preview] : kept.length ? kept : DEFAULT_SEEDS)
      DECOR.layoutSeed = list()[0] // the tank workers rebuild when this changes
      let aq: ReturnType<typeof startAquarium> | null = null
      const stopTank = startTankReel(canvas, undefined, (m) => aq?.setOcclusion(m), () => (aq ? aq.fishNear() : []))
      const fishCv = document.createElement('canvas')
      stage.appendChild(fishCv)
      const fadeCv = document.createElement('canvas') // black between two tanks
      stage.appendChild(fadeCv)
      aq = startAquarium(fishCv) // fish swim in the whole tank (the camera flies past them)
      aq.setSeed(list()[0])
      const t = Date.now()
      aq.setFish(CAST.map((c) => ({ ...c, lastFedAt: t - 10 * 60e3, bornAt: t - 30 * 864e5, feeds: 99 })))

      /** the kept list in the reel page's status line */
      const tell = (extra = '') => {
        const el = document.getElementById('status')
        if (el) el.textContent = `kept tanks (${kept.length}/${MAX_KEPT}): ${kept.join(', ') || '-'}` + (preview !== null ? `\nshowing new seed ${preview}` : kept.length ? '\nplaying the kept tanks' : '\nplaying the default tanks') + (extra ? `\n${extra}` : '')
      }

      let start = performance.now()
      let shown = ''
      let into = 0 // seconds into the current tank
      let readyAt = NaN // when the new tank was first ready (page clock, s); NaN = still black
      let raf = 0
      const frame = () => {
        raf = requestAnimationFrame(frame)
        const now = performance.now()
        const L = list()
        const total = L.length * SEED_TIME
        const el = (now - start) / 1000
        const s = el % total
        const i = Math.min(L.length - 1, Math.floor(s / SEED_TIME))
        into = s - i * SEED_TIME
        const at = start / 1000 + Math.floor(el / total) * total + i * SEED_TIME
        const key = `${L[i]}@${at}`
        if (key !== shown) {
          shown = key
          DECOR.layoutSeed = L[i]
          aq!.setSeed(L[i])
          Object.assign(seedNow, { seed: L[i], index: i, total: L.length, at, preview: preview !== null })
          readyAt = NaN
        }
        // black until the workers show the new tank, then fade in (0.35 s); out in the last 0.3 s
        if (Number.isNaN(readyAt) && stopTank.ready(L[i])) readyAt = now / 1000
        const inA = Number.isNaN(readyAt) ? 1 : Math.max(0, 1 - (now / 1000 - readyAt) / 0.35)
        const outA = into > SEED_TIME - 0.3 ? (into - (SEED_TIME - 0.3)) / 0.3 : 0
        const a = Math.max(inA, outA)
        const W = stage.clientWidth, H = stage.clientHeight
        if (fadeCv.width !== W || fadeCv.height !== H) { fadeCv.width = W; fadeCv.height = H }
        const g = fadeCv.getContext('2d')!
        g.clearRect(0, 0, W, H)
        if (a > 0) {
          g.fillStyle = `rgba(0,0,0,${Math.min(1, a)})`
          g.fillRect(0, 0, W, H)
        }
      }
      raf = requestAnimationFrame(frame)
      const restart = () => { start = performance.now(); shown = '' }
      tell()
      return {
        stop: () => {
          cancelAnimationFrame(raf)
          aq?.stop()
          stopTank()
          fishCv.remove()
          fadeCv.remove()
          DECOR.layoutSeed = seedWas
          vary.restore()
        },
        /** flyover: left end -> right end of the tank during each tank's 3 s */
        camX: () => ease(into / SEED_TIME),
        actions: {
          'new random tank': () => { preview = 1 + Math.floor(Math.random() * 99998); restart(); tell() },
          'keep it': () => {
            if (preview === null) { tell('press "new random tank" first'); return }
            if (kept.length >= MAX_KEPT) { tell(`already ${MAX_KEPT} kept: "remove last" or "clear list" first`); return }
            if (!kept.includes(preview)) kept = [...kept, preview]
            saveKept(kept)
            tell(`kept ${preview}`)
          },
          'remove last': () => { kept = kept.slice(0, -1); saveKept(kept); tell() },
          'clear list': () => { kept = []; saveKept(kept); tell() },
          'play kept': () => { preview = null; restart(); tell() },
        },
        // a video always plays the kept tanks from the first one
        onRecord: () => { preview = null; restart() },
      }
    },
  }
}

export const SEED_SCENES: ReelScene[] = [seedScene()]
