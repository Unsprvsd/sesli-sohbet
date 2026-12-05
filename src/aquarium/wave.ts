// WAVE — double-click in the aquarium: a ring runs out from that spot.
// When the ring reaches a fish, the fish darts to the other side of the tank (closer = faster
// and longer); the plants sway as the ring passes. Everything fades with time and distance.
// For now only on my own screen (not sent to the others). Settings: DECOR.wave* / flee*
// (studio "aquarium decor" → folder "wave (double-click)"). Used by the app + the studio.

import { DECOR, waveAmp, waveRadius, type FishNear } from '../ascii/scenes/decor'
import { FISH2, type Fish2 } from '../ascii/scenes/fish2'
import { tankBoxAt } from '../ascii/scenes/tankview'

type Wave = { x: number; y: number; at: number; hit: Set<Fish2>; seed: number }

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
/** the letter that follows the ring's line at angle th (canvas: y points down) */
const ringLetter = (c: number, s: number) =>
  Math.abs(c) > 0.92 ? (c > 0 ? ')' : '(') : Math.abs(s) > 0.92 ? '~' : c * s > 0 ? '/' : '\\'

export function makeWaves() {
  let waves: Wave[] = []
  const age = (w: Wave, now: number) => (now - w.at) / 1000
  /** waves this old are too weak to see */
  const maxAge = () => Math.max(1, DECOR.waveLife * 4)

  return {
    /** start a wave at x, y (canvas px of the fish layer) */
    add(x: number, y: number) {
      waves.push({ x, y, at: performance.now(), hit: new Set(), seed: Math.random() * 100 })
      if (waves.length > 8) waves.shift()
    },
    /** every frame: the ring reaches fish -> they flee (each fish once per wave) */
    tick(fish: Fish2[], W: number, H: number) {
      if (!waves.length) return
      const now = performance.now()
      waves = waves.filter((w) => age(w, now) < maxAge())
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
          const amp = waveAmp(a, d, Ht)
          if (amp < 0.12) continue // too weak by now: the fish does not care
          // fish are jumpy: half the wave strength already gives a full dart
          const k = Math.min(1, amp * 2.5)
          f.scare(w.x, w.y, DECOR.fleeSpeed * k, DECOR.fleeTime * (0.4 + 0.6 * k), W)
        }
      }
    },
    /** Draw the rings in letters (on the fish canvas, canvas px): the front ring and smaller
     *  ones behind it, brighter at the top (light from above), a few flashing letters, soft
     *  glow; only inside the water; they fade with time and distance like the push. */
    draw(ctx: CanvasRenderingContext2D, W: number, H: number, font: string) {
      const S = DECOR
      if (!waves.length || S.waveShow <= 0) return
      const now = performance.now()
      const box = tankBoxAt(W, H, 0)
      const Ht = Math.max(1, box.floor - box.top)
      const L = Math.max(2, S.waveLength * Ht)
      const dim = hex(S.waveColor), lit = hex(S.waveLight), flash = S.waveFlash
      const t = now / 1000
      ctx.font = `${S.waveFont}px ${font}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.globalCompositeOperation = 'lighter'
      // only inside the water (the glow too)
      ctx.beginPath()
      ctx.rect(box.left, box.top, box.right - box.left, box.floor - box.top)
      ctx.clip()
      ctx.shadowBlur = 0
      for (const w of waves) {
        const a = age(w, now)
        const R0 = waveRadius(a, Ht)
        // a short splash at the spot right after the double-click
        if (a < 0.35) {
          const k = 1 - a / 0.35
          ctx.shadowColor = S.waveLight
          for (let i = 0; i < 10; i++) {
            const th = w.seed + i * 0.63, r = (0.2 + hash(i, w.seed)) * a * Ht * 0.25
            ctx.globalAlpha = Math.min(1, k * S.waveShow)
            ctx.fillStyle = i % 3 ? S.waveLight : flash
            ctx.fillText(i % 2 ? '*' : '+', w.x + Math.cos(th) * r, w.y + Math.sin(th) * r)
          }
        }
        for (let k = 0; k < S.waveRings; k++) {
          // the crests of the plants' swing: s = 0, 2, 4 ring widths behind the front
          const R = R0 - 2 * k * L
          if (R < S.waveFont) continue
          const strength = waveAmp(a, R, Ht) * Math.exp(-0.9 * k) * S.waveShow * 1.6
          if (strength < 0.03) continue
          const step = Math.max(S.waveFont * 0.9, (2 * Math.PI * R) / 320)
          const n = Math.ceil((2 * Math.PI * R) / step)
          // glow: ONE soft blurred line under the letters (a blur per letter is too slow)
          if (S.waveGlow > 0) {
            ctx.beginPath()
            ctx.arc(w.x, w.y, R, 0, 2 * Math.PI)
            ctx.lineWidth = S.waveFont * (k === 0 ? 2.5 : 1.5)
            ctx.strokeStyle = S.waveColor
            ctx.shadowColor = S.waveColor
            ctx.shadowBlur = S.waveGlow * 2
            ctx.globalAlpha = Math.min(1, strength * 0.18)
            ctx.stroke()
            ctx.shadowBlur = 0
          }
          for (let i = 0; i < n; i++) {
            const th = (i / n) * 2 * Math.PI
            const c = Math.cos(th), s = Math.sin(th)
            // the line is not a perfect circle: a slow wobble along it
            const r = R + Math.sin(th * 7 + w.seed + a * 3) * Math.min(L * S.waveWobble, R * 0.03)
            const x = w.x + c * r, y = w.y + s * r
            if (x < box.left || x > box.right || y < box.top || y > box.floor) continue
            // light from above: the top of the ring is brighter
            let b = strength * (0.7 - 0.3 * s)
            const h = hash(i + k * 1000, w.seed)
            const blink = h < 0.06 && Math.sin(t * 9 + h * 300) > 0.4
            if (blink) b *= 1.6
            if (b < 0.02) continue
            ctx.globalAlpha = Math.min(1, b)
            ctx.fillStyle = blink ? flash : mix(dim, lit, Math.min(1, b))
            ctx.fillText(ringLetter(c, s), x, y)
            // the front ring is thicker: two soft lines just inside it (water behind the crest)
            if (k === 0) {
              const r1 = r - S.waveFont * 1.1
              ctx.globalAlpha = Math.min(1, b * 0.6)
              ctx.fillText(ringLetter(c, s), w.x + c * r1, w.y + s * r1)
              if (i % 2 === 0) {
                const r2 = r - S.waveFont * 2.4
                ctx.globalAlpha = Math.min(1, b * 0.3)
                ctx.fillText(h < 0.5 ? '.' : ':', w.x + c * r2, w.y + s * r2)
              }
            }
          }
        }
      }
    },
    /** the waves as the plants see them (front-glass px; age in `w`) */
    near(): FishNear[] {
      const now = performance.now()
      return waves.map((w) => ({ X: w.x, Y: w.y, t: 0, r: 0, w: age(w, now) }))
    },
  }
}
