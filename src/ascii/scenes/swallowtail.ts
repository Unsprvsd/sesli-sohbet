// SWALLOWTAIL — the butterfly that comes out of the caterpillar's cocoon: pointed fore wings and
// two tails. Drawn as simply as the other animals (one grey-white, letters by shape), and it
// shines exactly like the spider on its finished web: colour, soft light and sparkles are read
// from SPIDER (spider.ts), so the two always match. It flies like the normal butterfly.
// Settings: SWALLOWTAIL (final values from the studio: src/ascii/final.json).

import { applyFinal } from '../tune'
import type { Butterfly } from './butterfly'
import { SPIDER } from './spider'

export const SWALLOWTAIL = {
  size: 0.072, // wingspan, part of the screen height
  wingInk: 0.55, // fore wing brightness 0..1
  hindInk: 0.4, // hind wing brightness 0..1
  edge: 0.07, // sharp outline (part of half the wingspan)
  antennae: 0.045, // antenna thickness (same unit)
}
applyFinal(SWALLOWTAIL, 'swallowtail')

// right side; unit = half the wingspan, body at x = 0, y down
const FORE = new Path2D('M.05 -.14 C.25 -.5 .55 -.86 1 -.92 C.98 -.62 .92 -.4 .8 -.14 C.55 -.08 .3 -.04 .05 .02 Z')
const HIND = new Path2D('M.05 .04 C.3 -.04 .6 -.04 .74 .14 C.82 .34 .74 .52 .62 .66 L.68 1.12 L.54 1.12 L.44 .74 C.3 .74 .16 .5 .05 .26 Z')

type Spark = { x: number; y: number; vx: number; vy: number; sway: number; ph: number; age: number; life: number; ch: string; tw: number }

/** White picture on a hidden canvas (letters are picked from it). Origin = its middle; s = px of half the wingspan. */
export function drawSwallowtail(h: CanvasRenderingContext2D, b: Butterfly, s: number) {
  const S = SWALLOWTAIL
  const ink = (v: number) => `rgb(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)})`
  h.save()
  h.rotate(b.tiltNow)
  h.scale(s, s)
  h.lineJoin = 'miter'
  h.lineCap = 'round'
  for (const side of [-1, 1]) {
    h.save()
    h.scale(side * Math.max(0.04, b.open), 1)
    for (const [wing, v] of [[HIND, S.hindInk], [FORE, S.wingInk]] as const) {
      // a dark line keeps the two wings apart
      h.strokeStyle = '#000'
      h.lineWidth = S.edge * 2.6
      h.stroke(wing)
      h.fillStyle = ink(v)
      h.fill(wing)
      h.strokeStyle = '#fff'
      h.lineWidth = S.edge
      h.stroke(wing)
    }
    h.restore()
  }
  h.fillStyle = h.strokeStyle = '#fff'
  h.beginPath()
  h.ellipse(0, 0.06, 0.07, 0.36, 0, 0, Math.PI * 2)
  h.fill()
  h.beginPath()
  h.arc(0, -0.32, 0.08, 0, Math.PI * 2)
  h.fill()
  if (S.antennae > 0) {
    h.lineWidth = S.antennae
    for (const side of [-1, 1]) {
      h.beginPath()
      h.moveTo(side * 0.02, -0.38)
      h.quadraticCurveTo(side * 0.08, -0.65, side * 0.26, -0.8)
      h.stroke()
    }
  }
  h.restore()
}

type Sprite = { cv: HTMLCanvasElement; half: number }
const sprites = new Map<string, Sprite>()
/** One glowing letter as a small ready picture (its middle = the middle of the letter). Drawing a
 *  picture is nearly free; a soft light worked out for every letter on every frame is not. */
export function sprite(ch: string, size: number, font: string, color: string, glow: number, weight = 400): Sprite {
  const dpr = window.devicePixelRatio || 1
  const key = [ch, size, font, color, glow, weight, dpr, document.fonts?.status].join('|')
  let s = sprites.get(key)
  if (!s) {
    if (sprites.size > 100) sprites.clear()
    const half = Math.ceil(size + glow * 1.5)
    const cv = document.createElement('canvas')
    cv.width = cv.height = Math.ceil(half * 2 * dpr)
    const g = cv.getContext('2d')!
    g.scale(dpr, dpr)
    g.font = `${weight} ${size}px ${font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = g.shadowColor = color
    g.shadowBlur = glow
    g.fillText(ch, half, half)
    sprites.set(key, (s = { cv, half }))
  }
  return s
}

/** Sparkles that float off it, the same as at the spider's web. Places in px of my screen. */
export class Sparkles {
  private list: Spark[] = []
  private wait = 0

  update(dt: number, on: boolean, x: number, y: number, r: number, H: number) {
    const S = SPIDER
    for (const p of this.list) {
      p.age += dt
      p.x += (p.vx + Math.sin(p.age * 2 + p.ph) * p.sway) * dt
      p.y += p.vy * dt
    }
    this.list = this.list.filter((p) => p.age < p.life)
    if (!on || S.sparkRate <= 0) return
    this.wait -= dt
    while (this.wait <= 0 && this.list.length < 60) {
      this.wait += (1 / S.sparkRate) * (0.4 + Math.random() * 1.2)
      const a = Math.random() * Math.PI * 2, d = r * (0.3 + Math.random() * 0.7), v = S.sparkSpeed * H * (0.4 + Math.random() * 0.8)
      const L = S.sparkLetters
      this.list.push({
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        sway: v * 0.4, ph: Math.random() * 6, age: 0,
        life: S.sparkLife[0] + Math.random() * (S.sparkLife[1] - S.sparkLife[0]),
        ch: L[Math.floor(Math.random() * L.length)] ?? '*', tw: 5 + Math.random() * 7,
      })
    }
  }

  draw(ctx: CanvasRenderingContext2D, font: string, color = SPIDER.sparkColor) {
    const S = SPIDER
    if (!this.list.length) return
    ctx.save()
    for (const p of this.list) {
      const t = p.age / p.life
      const a = Math.min(1, t * 6) * (1 - t) * (0.55 + 0.45 * Math.sin(p.age * p.tw))
      if (a <= 0.02) continue
      ctx.globalAlpha = a
      const l = sprite(p.ch, S.sparkSize, font, color, S.sparkGlow)
      ctx.drawImage(l.cv, p.x - l.half, p.y - l.half, l.half * 2, l.half * 2)
    }
    ctx.restore()
  }
}
