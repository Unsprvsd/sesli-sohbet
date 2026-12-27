// ULYSSES — the butterfly that comes out of the caterpillar's cocoon: a blue swallowtail
// (like Papilio ulysses): pointed fore wings, a jagged blue field inside dark borders, two tails.
// It flies like the normal butterfly (butterfly.ts); only the picture is made here.
// Sharp look: letters by SHAPE from an ink picture, every letter its own colour from a second,
// tiny colour picture (1 pixel = 1 letter). Light like the spider on its finished web: a soft
// glow + little sparkles that float off. The blue lights up when the wings open (as in nature).
// Settings: ULYSSES (final values from the studio: src/ascii/final.json).

import { applyFinal } from '../tune'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'
import { BUTTERFLY, type Butterfly } from './butterfly'
import { REF_H } from './spider'

type P2 = [number, number]

export const ULYSSES = {
  size: 0.14, // wingspan, part of the screen height
  fontSize: 5,
  lineHeight: 1.15,
  letters: LETTER_SETS.symbols,
  contrast: 2.2,
  minInk: 0.05,
  // ---- colours ----
  light: '#c8f6ff', // blue near the body
  blue: '#3dbcff',
  deep: '#1a7dff', // blue at the jagged edge
  border: '#2c3c8c', // dark wing borders
  edge: '#a6dcff', // thin outline
  body: '#4fe0b0',
  // ---- drawing ----
  edgeWidth: 0.045, // outline (part of half the wingspan)
  edgeInk: 0.9,
  borderInk: 0.16, // letters in the dark borders (low = thin letters)
  blueInk: 1,
  veins: 0.012, // dark lines in the blue (0 = none)
  // ---- light ----
  shimmer: 0.5, // the blue gets lighter when the wings open
  glow: 1.6, // soft light around it 0..3
  twinkle: 0.05, // part of the letters that flash now and then
  sparkRate: 5, // sparkles per second
  sparkLife: [1.2, 2.8] as P2,
  sparkSpeed: 0.02, // screen heights per second
  sparkSize: 8,
  sparkColor: '#dff6ff',
  sparkGlow: 6,
}
applyFinal(ULYSSES, 'ulysses')

// right side; unit = half the wingspan, body at x = 0, y down
const FORE = new Path2D('M.05 -.16 C.2 -.5 .5 -.9 .97 -.95 C1.02 -.82 .93 -.66 .9 -.5 C.88 -.36 .86 -.26 .82 -.17 C.6 -.12 .3 -.08 .05 -.02 Z')
const HIND = new Path2D(
  'M.05 0 C.25 -.09 .5 -.1 .62 .02 C.76 .16 .84 .34 .8 .52 L.72 .56 L.7 .68 L.6 .69 L.56 .8 C.54 .92 .6 1 .64 1.1 C.65 1.2 .54 1.2 .54 1.1 C.53 1 .5 .92 .46 .84 L.38 .86 L.33 .76 L.25 .8 L.21 .64 C.18 .45 .12 .25 .05 .12 Z',
)
const FORE_BLUE = new Path2D('M.08 -.08 L.16 -.27 L.3 -.5 L.46 -.71 L.45 -.6 L.62 -.62 L.52 -.51 L.71 -.47 L.55 -.4 L.71 -.35 L.55 -.3 L.68 -.24 L.55 -.21 L.7 -.16 L.3 -.1 Z')
const HIND_BLUE = new Path2D('M.09 .02 L.3 .02 L.46 .08 L.68 .22 L.59 .27 L.73 .38 L.6 .4 L.63 .54 L.5 .5 L.48 .64 L.4 .55 L.36 .71 L.29 .57 L.23 .6 L.16 .34 Z')
const VEINS = new Path2D(
  'M.1 -.1 L.42 -.58 M.1 -.1 L.58 -.52 M.1 -.09 L.62 -.41 M.1 -.08 L.62 -.31 M.1 -.07 L.6 -.2 M.1 .05 L.58 .2 M.1 .06 L.62 .36 M.1 .07 L.52 .5 M.1 .08 L.38 .56 M.1 .1 L.25 .56',
)

type Spark = { x: number; y: number; vx: number; vy: number; ph: number; age: number; life: number; ch: string; tw: number }
const SPARKS = "*+.'`"

const canvas2d = (read = false) => document.createElement('canvas').getContext('2d', { willReadFrequently: read })!
/** at least this big (never shrinks) */
const fit = (c: HTMLCanvasElement, w: number, h: number) => {
  if (c.width < w) c.width = w
  if (c.height < h) c.height = h
}

export class UlyssesPainter {
  private ink = canvas2d(true)
  private tint = canvas2d(true)
  private sprite = canvas2d()
  private small = canvas2d()
  private matcher: ShapeAscii | null = null
  private key = ''
  private cellW = 3
  private lineH = 6
  private sparks: Spark[] = []
  private wait = 0
  private time = 0

  constructor(private font: string) {}

  private setup(ctx: CanvasRenderingContext2D) {
    const S = ULYSSES
    const key = [S.fontSize, S.lineHeight, S.letters, S.minInk, document.fonts?.status].join('|')
    if (key !== this.key) {
      this.key = key
      ctx.font = `${S.fontSize}px ${this.font}`
      this.cellW = ctx.measureText('M').width || 3
      this.lineH = Math.round(S.fontSize * S.lineHeight)
      this.matcher = new ShapeAscii(this.font, S.fontSize, this.cellW, this.lineH, { chars: S.letters, sub: [6, 9], contrast: S.contrast, minInk: S.minInk })
    }
    this.matcher!.setContrast(S.contrast)
  }

  /** sparkles float off it while `on` (x, y = its place on my screen, r = half wingspan in px) */
  update(dt: number, on: boolean, x: number, y: number, r: number, H: number) {
    const S = ULYSSES
    this.time += dt
    for (const p of this.sparks) {
      p.age += dt
      p.x += (p.vx + Math.sin(p.age * 2 + p.ph) * 4) * dt
      p.y += p.vy * dt
    }
    this.sparks = this.sparks.filter((p) => p.age < p.life)
    if (!on || S.sparkRate <= 0) return
    this.wait = Math.max(this.wait - dt, -0.5)
    while (this.wait <= 0 && this.sparks.length < 40) {
      this.wait += (0.4 + Math.random() * 1.2) / S.sparkRate
      const a = Math.random() * Math.PI * 2, d = r * (0.3 + Math.random() * 0.7), v = S.sparkSpeed * H
      this.sparks.push({
        x: x + Math.cos(a) * d, y: y + Math.sin(a) * d,
        vx: Math.cos(a) * v * 0.5, vy: v * (0.2 + Math.random() * 0.6),
        ph: Math.random() * 6, age: 0, life: S.sparkLife[0] + Math.random() * (S.sparkLife[1] - S.sparkLife[0]),
        ch: SPARKS[Math.floor(Math.random() * SPARKS.length)], tw: 5 + Math.random() * 7,
      })
    }
  }

  /** both wings + body; `ink` = white picture for the letter shapes, else the colours */
  private paint(h: CanvasRenderingContext2D, open: number, ink: boolean) {
    const S = ULYSSES
    const grey = (v: number) => `rgb(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)})`
    let blue: string | CanvasGradient = grey(S.blueInk)
    if (!ink) {
      const g = h.createRadialGradient(0.05, 0, 0.05, 0.05, 0, 0.85)
      g.addColorStop(0, S.light)
      g.addColorStop(0.4, S.blue)
      g.addColorStop(1, S.deep)
      blue = g
    }
    h.lineJoin = 'round'
    h.lineCap = 'round'
    for (const side of [-1, 1]) {
      h.save()
      h.scale(side * Math.max(0.05, open), 1)
      for (const [wing, field] of [[HIND, HIND_BLUE], [FORE, FORE_BLUE]] as const) {
        h.fillStyle = ink ? '#000' : S.border
        h.fill(wing) // the fore wing covers the hind wing
        if (ink) {
          h.fillStyle = grey(S.borderInk)
          h.fill(wing)
          // a dark gap around the blue keeps its teeth sharp
          h.strokeStyle = '#000'
          h.lineWidth = 0.04
          h.stroke(field)
        }
        h.fillStyle = blue
        h.fill(field)
        if (S.veins > 0) {
          h.save()
          h.clip(field)
          h.strokeStyle = ink ? '#000' : S.deep
          h.lineWidth = S.veins
          h.stroke(VEINS)
          h.restore()
        }
        h.strokeStyle = ink ? grey(S.edgeInk) : S.edge
        h.lineWidth = S.edgeWidth
        h.stroke(wing)
      }
      h.restore()
    }
    // body, head, long antennae
    h.fillStyle = h.strokeStyle = ink ? '#fff' : S.body
    h.beginPath()
    h.ellipse(0, -0.04, 0.065, 0.15, 0, 0, Math.PI * 2)
    h.ellipse(0, 0.24, 0.045, 0.22, 0, 0, Math.PI * 2)
    h.fill()
    h.beginPath()
    h.arc(0, -0.24, 0.06, 0, Math.PI * 2)
    h.fill()
    h.lineWidth = 0.025
    for (const side of [-1, 1]) {
      h.beginPath()
      h.moveTo(side * 0.02, -0.28)
      h.quadraticCurveTo(side * 0.06, -0.55, side * 0.2, -0.72)
      h.stroke()
      h.beginPath()
      h.arc(side * 0.2, -0.72, 0.03, 0, Math.PI * 2)
      h.fill()
    }
  }

  /** Draw it at (x, y) on my screen; k = my screen / reference screen, g = 0..1 still unfolding. */
  draw(ctx: CanvasRenderingContext2D, b: Butterfly, x: number, y: number, k: number, g: number) {
    const S = ULYSSES
    this.setup(ctx)
    const m = this.matcher!, { cellW, lineH } = this
    const r = (b.span(REF_H) / 2) * k // px of one unit
    const cl = Math.ceil((r * 1.25) / cellW), up = Math.ceil((r * 1.2) / lineH), down = Math.ceil((r * 1.4) / lineH)
    const bw = cl * 2, bh = up + down
    const pose = (h: CanvasRenderingContext2D, px: number, py: number) => {
      h.setTransform((px / cellW) * r * g, 0, 0, (py / lineH) * r * g, cl * px, up * py)
      h.rotate(b.tiltNow)
    }
    // 1) ink picture -> letters
    const pw = bw * m.sx, ph = bh * m.sy
    fit(this.ink.canvas, pw, ph)
    this.ink.setTransform(1, 0, 0, 1, 0, 0)
    this.ink.fillStyle = '#000'
    this.ink.fillRect(0, 0, pw, ph)
    pose(this.ink, m.sx, m.sy)
    this.paint(this.ink, b.open, true)
    const rows = m.convert(this.ink.getImageData(0, 0, pw, ph).data, bw, bh)
    // 2) colour picture: one pixel per letter
    fit(this.tint.canvas, bw, bh)
    this.tint.setTransform(1, 0, 0, 1, 0, 0)
    this.tint.clearRect(0, 0, this.tint.canvas.width, this.tint.canvas.height)
    pose(this.tint, 1, 1)
    this.paint(this.tint, b.open, false)
    const col = this.tint.getImageData(0, 0, bw, bh).data
    // 3) the coloured letters on their own canvas
    const dpr = window.devicePixelRatio || 1
    const w = bw * cellW, hh = bh * lineH
    const sp = this.sprite
    fit(sp.canvas, Math.ceil(w * dpr), Math.ceil(hh * dpr))
    sp.setTransform(1, 0, 0, 1, 0, 0)
    sp.clearRect(0, 0, sp.canvas.width, sp.canvas.height)
    sp.setTransform(dpr, 0, 0, dpr, 0, 0)
    // a solid dark body behind the letters: nothing shines through the wings
    sp.save()
    sp.translate(cl * cellW, up * lineH)
    sp.rotate(b.tiltNow)
    sp.scale(r * g, r * g)
    sp.fillStyle = 'rgba(0,0,0,.9)'
    for (const side of [-1, 1]) {
      sp.save()
      sp.scale(side * Math.max(0.05, b.open), 1)
      sp.fill(HIND)
      sp.fill(FORE)
      sp.restore()
    }
    sp.restore()
    sp.font = `${S.fontSize}px ${this.font}`
    sp.textBaseline = 'top'
    const shine = S.shimmer * b.open * b.open
    for (let j = 0; j < bh; j++)
      for (let i = 0; i < bw; i++) {
        const ch = rows[j][i]
        const at = (j * bw + i) * 4
        if (ch === ' ' || !col[at + 3]) continue
        // some letters flash now and then, each at its own time
        const n = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5) % 1
        const flash = n < S.twinkle ? Math.max(0, Math.sin(this.time * (1.5 + n * 40) + n * 900)) ** 8 : 0
        const blueish = col[at + 2] > 200 ? shine * 0.45 : 0
        const q = Math.min(1, blueish + flash)
        const c = (o: number) => Math.round(col[at + o] + (255 - col[at + o]) * q)
        sp.fillStyle = `rgb(${c(0)},${c(1)},${c(2)})`
        sp.fillText(ch, i * cellW, j * lineH)
      }
    // 4) light: a small copy, stretched back, is a soft glow (much cheaper than a blur per letter)
    const x0 = x - cl * cellW, y0 = y - up * lineH
    const W = Math.ceil(w * dpr), HH = Math.ceil(hh * dpr)
    ctx.drawImage(sp.canvas, 0, 0, W, HH, x0, y0, W / dpr, HH / dpr)
    if (S.glow > 0) {
      const f = 6 * dpr
      const sw = Math.ceil(W / f), sh = Math.ceil(HH / f)
      fit(this.small.canvas, sw, sh)
      this.small.clearRect(0, 0, this.small.canvas.width, this.small.canvas.height)
      this.small.imageSmoothingQuality = 'high'
      this.small.drawImage(sp.canvas, 0, 0, W, HH, 0, 0, sw, sh)
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.imageSmoothingQuality = 'high'
      for (let left = S.glow; left > 0.01; left--) {
        ctx.globalAlpha = Math.min(1, left)
        ctx.drawImage(this.small.canvas, 0, 0, sw, sh, x0, y0, w, hh)
      }
      ctx.restore()
    }
  }

  drawSparks(ctx: CanvasRenderingContext2D) {
    const S = ULYSSES
    if (!this.sparks.length) return
    ctx.save()
    ctx.font = `${S.sparkSize}px ${this.font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = ctx.shadowColor = S.sparkColor
    ctx.shadowBlur = S.sparkGlow
    for (const p of this.sparks) {
      const t = p.age / p.life
      const a = Math.min(1, t * 6) * (1 - t) * (0.55 + 0.45 * Math.sin(p.age * p.tw))
      if (a <= 0.02) continue
      ctx.globalAlpha = a
      ctx.fillText(p.ch, p.x, p.y)
    }
    ctx.restore()
  }
}

/** how much bigger than the normal butterfly (its flight code uses this) */
export const ulyssesScale = () => ULYSSES.size / BUTTERFLY.size
