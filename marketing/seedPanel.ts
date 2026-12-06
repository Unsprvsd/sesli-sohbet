// NOISE MAP panel for the procedural generation reel: the tank seed in black and white,
// blurred, seen from above (back of the tank at the top, front glass at the bottom).
//  1 grain: the seed's REAL random numbers (rng(seed) from decorSeed.ts), one soft cell each,
//    read from left to right as the tank is built
//  2 objects: every item decorFor(seed) placed, as a blurry white spot (size = the room it
//    takes; stones / wood brightest, moss faintest), appearing one by one
//  3 a line of the random numbers themselves ticking by under the map

import { decorForCached, rng, room } from '../src/ascii/scenes/decorSeed'
import type { DecorItem } from '../src/ascii/scenes/decor'
import { C } from './codePanel'
import { SEED_TIME, seedNow } from './seedScene'

const FONT = `'JetBrains Mono', monospace`
const GW = 96 // grain cells across
const GH = 40 // and down

/** how bright an object is on the map */
const LIGHT: Record<string, number> = { stone: 1, wood: 0.92, anemone: 0.85, plant: 0.7, red: 0.62, navy: 0.6, moss: 0.42 }

const grainCv = document.createElement('canvas')
grainCv.width = GW
grainCv.height = GH
const blobCv = document.createElement('canvas')
let grainFor = -1
const grainVals: number[] = []

/** the seed's random numbers, as many as there are grain cells */
function grain(seed: number) {
  if (grainFor === seed) return
  grainFor = seed
  const r = rng(seed)
  grainVals.length = 0
  for (let i = 0; i < GW * GH; i++) grainVals.push(r())
}

const ease = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }

export function drawSeedMap(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, now: number) {
  const seed = seedNow.seed
  const age = Math.max(0, now - seedNow.at) // seconds since this tank came
  grain(seed)
  const items: DecorItem[] = decorForCached(seed)
  g.save()
  // frame + header (same look as the code panels, white only)
  const headH = 58
  g.fillStyle = '#050505'
  g.fillRect(x, y, w, h)
  g.strokeStyle = C.frame
  g.lineWidth = 2
  g.strokeRect(x + 1, y + 1, w - 2, h - 2)
  g.beginPath()
  g.moveTo(x, y + headH)
  g.lineTo(x + w, y + headH)
  g.stroke()
  g.font = `23px ${FONT}`
  g.textBaseline = 'middle'
  g.fillStyle = '#8a8a8a'
  g.fillText('decorFor(', x + 24, y + headH / 2)
  let cx = x + 24 + g.measureText('decorFor(').width
  // the seed number rolls in (digits settle one by one)
  const digits = String(seed)
  let shownSeed = ''
  for (let i = 0; i < digits.length; i++) {
    const settled = age > 0.12 + i * 0.09
    shownSeed += settled ? digits[i] : String(Math.floor((now * 37 + i * 7) % 10))
  }
  g.fillStyle = '#f2f2f2'
  g.fillText(shownSeed, cx, y + headH / 2)
  cx += g.measureText(shownSeed).width
  g.fillStyle = '#8a8a8a'
  g.fillText(')', cx, y + headH / 2)
  g.textAlign = 'right'
  g.fillText(`${seedNow.preview ? 'new seed' : `tank ${seedNow.index + 1} / ${seedNow.total}`}  ·  ${items.length} objects`, x + w - 24, y + headH / 2)
  g.textAlign = 'left'

  // the map area
  const footH = 64
  const mx = x + 24, my = y + headH + 22, mw = w - 48, mh = h - headH - footH - 34
  // 1 grain: revealed left -> right over the first 0.7 s
  const reveal = ease(age / 0.7) * GW
  const gctx = grainCv.getContext('2d')!
  const img = gctx.createImageData(GW, GH)
  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const v = grainVals[j * GW + i]
      const on = Math.max(0, Math.min(1, reveal - i)) // soft edge at the reading line
      const c = Math.round(v * 255 * 0.42 * on)
      const o = (j * GW + i) * 4
      img.data[o] = img.data[o + 1] = img.data[o + 2] = c
      img.data[o + 3] = 255
    }
  }
  gctx.putImageData(img, 0, 0)
  g.save()
  g.beginPath()
  g.rect(mx, my, mw, mh)
  g.clip()
  g.imageSmoothingEnabled = true
  g.filter = 'blur(3px)'
  g.drawImage(grainCv, mx, my, mw, mh)
  g.filter = 'none'
  // the reading line while the grain comes in
  if (reveal < GW) {
    const lx = mx + (reveal / GW) * mw
    g.fillStyle = 'rgba(255,255,255,0.5)'
    g.fillRect(lx - 1, my, 2, mh)
  }

  // 2 objects: blurry white spots, one by one (back to front, like the list) after the grain
  if (blobCv.width !== Math.round(mw) || blobCv.height !== Math.round(mh)) { blobCv.width = Math.round(mw); blobCv.height = Math.round(mh) }
  const bg = blobCv.getContext('2d')!
  bg.clearRect(0, 0, blobCv.width, blobCv.height)
  const n = items.length
  items.forEach((it, k) => {
    const appear = ease((age - 0.45 - (k / Math.max(1, n)) * 1.1) / 0.3)
    if (appear <= 0) return
    const px = it.u * mw
    const py = (1 - it.t) * mh // back (t = 1) at the top
    const r = Math.max(mw * 0.018, room(it) * mw * (it.kind === 'plant' || it.kind === 'red' || it.kind === 'navy' ? 1 + it.size * 2.2 : 1)) * (0.6 + 0.4 * appear)
    const l = (LIGHT[it.kind] ?? 0.6) * appear
    const gr = bg.createRadialGradient(px, py, 0, px, py, r)
    gr.addColorStop(0, `rgba(255,255,255,${l})`)
    gr.addColorStop(0.45, `rgba(255,255,255,${l * 0.55})`)
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    bg.fillStyle = gr
    bg.beginPath()
    bg.ellipse(px, py, r, r * 0.8, 0, 0, Math.PI * 2)
    bg.fill()
  })
  // sharp-ish while they arrive, then they melt into a soft map
  const blur = 4 + 10 * ease((age - 1.2) / 1)
  g.globalCompositeOperation = 'lighter'
  g.filter = `blur(${blur.toFixed(1)}px)`
  g.drawImage(blobCv, mx, my)
  g.filter = 'none'
  g.globalCompositeOperation = 'source-over'
  // fade to black at the change of tank (with the scene's fade)
  const into = age
  const a = into > SEED_TIME - 0.3 ? (into - (SEED_TIME - 0.3)) / 0.3 : 0
  if (a > 0) { g.fillStyle = `rgba(5,5,5,${Math.min(1, a)})`; g.fillRect(mx, my, mw, mh) }
  g.restore()
  g.strokeStyle = '#1e1e1e'
  g.lineWidth = 1.5
  g.strokeRect(mx, my, mw, mh)
  g.font = `17px ${FONT}`
  g.fillStyle = '#4a4a4a'
  g.fillText('back', mx + 8, my + 16)
  g.fillText('front glass', mx + 8, my + mh - 14)

  // 3 the random numbers ticking by (the ones being read now)
  const fy = y + h - footH / 2 - 6
  g.font = `20px ${FONT}`
  g.fillStyle = '#5a5a5a'
  const startAt = Math.floor(Math.min(GW * GH - 12, reveal * GH + age * 40))
  let tx = x + 24
  for (let k = 0; k < 12 && tx < x + w - 24; k++) {
    const v = grainVals[(startAt + k) % grainVals.length]
    const s = v.toFixed(4)
    g.fillStyle = k === 0 ? '#d8d8d8' : '#555555'
    g.fillText(s, tx, fy)
    tx += g.measureText(s + '  ').width
  }
  g.restore()
}
