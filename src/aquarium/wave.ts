// WAVE — double-click in the aquarium: a ring runs out from that spot.
// When the ring reaches a fish, the fish darts to the other side of the tank (closer = faster
// and longer); the plants sway as the ring passes. Everything fades with time and distance.
// For now only on my own screen (not sent to the others). Settings: DECOR.wave* / flee*
// (studio "aquarium decor" → folder "wave (double-click)"). Used by the app + the studio.

import { DECOR, waveAmp, waveRadius, type FishNear } from '../ascii/scenes/decor'
import { FISH2, type Fish2 } from '../ascii/scenes/fish2'
import { tankBoxAt } from '../ascii/scenes/tankview'

/** p = strength (1 = a double-click; loud voice waves 0.6..1.5), g = range (x reach + life) */
type Wave = { x: number; y: number; at: number; hit: Set<Fish2>; seed: number; p: number; g: number }

const hex = (c: string) => {
  const n = parseInt(c.replace('#', ''), 16) || 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
/** colour between a (b = 0) and c (b = 1) */
const mix = (a: number[], c: number[], b: number) =>
  `rgb(${Math.round(a[0] + (c[0] - a[0]) * b)},${Math.round(a[1] + (c[1] - a[1]) * b)},${Math.round(a[2] + (c[2] - a[2]) * b)})`
const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return s - Math.floor(s)
}
/** the letters that follow the ring's line: left side, right side, top / bottom, two slants */
const RING_LETTERS = ['(', ')', '~', '/', '\\']
/** brightness steps of the ready-made letters (+ 1 row for the glints) */
const LEVELS = 6
let spriteCache: { key: string; cv: HTMLCanvasElement; cw: number; ch: number; w: number; h: number } | null = null
/** every ring letter in every brightness step, drawn ONCE into one small picture */
function sprites(font: string, dpr: number) {
  const S = DECOR
  const key = [font, dpr, S.waveFont, S.waveColor, S.waveLight, S.waveFlash].join('|')
  if (spriteCache?.key === key) return spriteCache
  const w = Math.ceil(S.waveFont * 1.2), h = Math.ceil(S.waveFont * 1.5)
  const cw = Math.ceil(w * dpr), ch = Math.ceil(h * dpr)
  const cv = document.createElement('canvas')
  cv.width = cw * RING_LETTERS.length
  cv.height = ch * (LEVELS + 1)
  const g = cv.getContext('2d')!
  g.font = `${S.waveFont * dpr}px ${font}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const dim = hex(S.waveColor), lit = hex(S.waveLight)
  for (let lv = 0; lv <= LEVELS; lv++) {
    g.fillStyle = lv === LEVELS ? S.waveFlash : mix(dim, lit, (lv + 0.5) / LEVELS)
    RING_LETTERS.forEach((letter, li) => g.fillText(letter, li * cw + cw / 2, lv * ch + ch / 2))
  }
  spriteCache = { key, cv, cw, ch, w, h }
  return spriteCache
}

export function makeWaves() {
  let waves: Wave[] = []
  const age = (w: Wave, now: number) => (now - w.at) / 1000
  /** waves this old are too weak to see */
  const maxAge = (w: Wave) => Math.max(1, DECOR.waveLife * w.g * 4)

  return {
    /** start a wave at x, y (canvas px of the fish layer) */
    add(x: number, y: number, p = 1, g = 1) {
      waves.push({ x, y, at: performance.now(), hit: new Set(), seed: Math.random() * 100, p, g })
      if (waves.length > 8) waves.shift()
    },
    /** a wave from the LEFT edge of the tank (a loud voice): y = height in the water 0..1 */
    addLeft(y: number, p: number, W: number, H: number) {
      const box = tankBoxAt(W, H, 0)
      this.add(box.left, box.top + Math.max(0, Math.min(1, y)) * (box.floor - box.top), p, DECOR.loudRange)
    },
    /** a wave from the LEFT edge at height y (canvas px), e.g. level with a voice room row in the
     *  sidebar; kept near the water (just above it at most, so the ring still comes in) */
    addLeftAt(y: number, p: number, W: number, H: number) {
      const box = tankBoxAt(W, H, 0)
      const Ht = box.floor - box.top
      this.add(box.left, Math.max(box.top - 0.15 * Ht, Math.min(box.floor, y)), p, DECOR.loudRange)
    },
    /** every frame: the ring reaches fish -> they flee (each fish once per wave) */
    tick(fish: Fish2[], W: number, H: number) {
      if (!waves.length) return
      const now = performance.now()
      waves = waves.filter((w) => age(w, now) < maxAge(w))
      const box = tankBoxAt(W, H, 0)
      const Ht = Math.max(1, box.floor - box.top)
      for (const w of waves) {
        const a = age(w, now)
        const R = waveRadius(a, Ht)
        for (const f of fish) {
          if (w.hit.has(f)) continue
          // a fish deep in the tank is farther from the glass where the wave starts
          const d = Math.hypot(f.x - w.x, f.y - w.y, f.zn * FISH2.tankDepth * H * 0.6)
          if (R < d) continue
          w.hit.add(f)
          const amp = waveAmp(a, d, Ht, w.g) * w.p
          if (amp < 0.12) continue // too weak by now: the fish does not care
          // fish are jumpy: half the wave strength already gives a full dart
          const k = Math.min(1, amp * 2.5)
          f.scare(w.x, w.y, DECOR.fleeSpeed * k, DECOR.fleeTime * (0.4 + 0.6 * k), W)
        }
      }
    },
    /** Draw the rings in letters (on the fish canvas, canvas px): like a sound wave, a few thin
     *  rings close together, the front one the clearest, brighter at the top (light from above),
     *  a few soft glints; only inside the water; they fade with time and distance like the push.
     *  FAST: no blur, no text drawing per frame — every letter is a ready-made little picture
     *  (made once per setting), copied with drawImage. */
    draw(ctx: CanvasRenderingContext2D, W: number, H: number, font: string) {
      const S = DECOR
      if (!waves.length || S.waveShow <= 0) return
      const now = performance.now()
      const box = tankBoxAt(W, H, 0)
      const Ht = Math.max(1, box.floor - box.top)
      const L = Math.max(2, S.waveLength * Ht)
      const sp = sprites(font, ctx.getTransform().a || 1)
      const t = now / 1000
      const half = sp.w / 2, halfH = sp.h / 2
      for (const w of waves) {
        const a = age(w, now)
        const R0 = waveRadius(a, Ht)
        for (let k = 0; k < S.waveRings; k++) {
          const R = R0 - k * S.waveGap * S.waveFont
          if (R < S.waveFont) continue
          const strength = waveAmp(a, R, Ht, w.g) * w.p * (1 - (0.55 * k) / Math.max(1, S.waveRings - 1)) * S.waveShow
          if (strength < 0.02) continue
          // the ring is far outside the water: nothing to draw
          if (w.x - R > box.right && w.x + R < box.left) continue
          // glow: two very faint plain lines (wide + narrow), no blur
          if (S.waveGlow > 0) {
            ctx.strokeStyle = S.waveColor
            ctx.beginPath()
            ctx.arc(w.x, w.y, R, 0, 2 * Math.PI)
            ctx.lineWidth = S.waveFont * (0.6 + S.waveGlow * 0.3)
            ctx.globalAlpha = Math.min(1, strength * 0.05)
            ctx.stroke()
            ctx.lineWidth = S.waveFont * 0.8
            ctx.globalAlpha = Math.min(1, strength * 0.08)
            ctx.stroke()
          }
          const step = Math.max(S.waveFont * 1.05, (2 * Math.PI * R) / 220)
          const n = Math.ceil((2 * Math.PI * R) / step)
          const wob = Math.min(L * S.waveWobble, R * 0.03)
          for (let i = 0; i < n; i++) {
            const th = (i / n) * 2 * Math.PI
            const c = Math.cos(th), s = Math.sin(th)
            // the line is not a perfect circle: a slow wobble along it
            const r = R + Math.sin(th * 7 + w.seed + a * 3) * wob
            const x = w.x + c * r, y = w.y + s * r
            if (x < box.left || x > box.right || y < box.top || y > box.floor) continue
            // light from above: the top of the ring is a little brighter
            let b = strength * (0.75 - 0.25 * s)
            const h = hash(i + k * 1000, w.seed)
            const blink = h < 0.05 && Math.sin(t * 7 + h * 300) > 0.5
            if (blink) b *= 1.5
            if (b < 0.015) continue
            const li = Math.abs(c) > 0.92 ? (c > 0 ? 1 : 0) : Math.abs(s) > 0.92 ? 2 : c * s > 0 ? 3 : 4
            const lv = blink ? LEVELS : Math.min(LEVELS - 1, Math.floor(Math.min(1, b * 1.5) * LEVELS))
            ctx.globalAlpha = Math.min(1, b)
            ctx.drawImage(sp.cv, li * sp.cw, lv * sp.ch, sp.cw, sp.ch, x - half, y - halfH, sp.w, sp.h)
          }
        }
      }
    },
    /** the waves as the plants see them (front-glass px; age in `w`) */
    near(): FishNear[] {
      const now = performance.now()
      return waves.map((w) => ({ X: w.x, Y: w.y, t: 0, r: 0, w: age(w, now), p: w.p, g: w.g }))
    },
  }
}
