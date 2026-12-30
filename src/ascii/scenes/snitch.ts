// THE GOLDEN SNITCH — tiny, golden, very fast: darts in, hangs in the air for blinks of an eye,
// darts on, and is gone after a few seconds. Drawn small like the other animals (letter size 5,
// letters by shape), but gold, with a light trail and sparkles.
// Its whole way is worked out from the seed, so everybody sees it at the same place at the same time.
// Settings: SNITCH (final values from the studio: src/ascii/final.json).

import { applyFinal } from '../tune'
import { LETTER_SETS, ShapeAscii } from '../shapeAscii'
import { seededRandom } from '../../seagull/random'
import { Sparkles, sprite } from './swallowtail'

type P2 = [number, number]
export const SNITCH = {
  size: 0.075, // with its wings, part of the screen height
  stops: [6, 8] as P2, // how often it hangs in the air
  hang: [0.18, 0.5] as P2, // how long (s)
  dart: [0.16, 0.3] as P2, // from one place to the next (s)
  buzz: 0.007, // trembling, part of the screen height
  every: 60, // about one in so many minutes (by chance)
  hit: 34, // click this close (px)
  // look
  gold: '#f2c94c',
  wing: '#efe6cf',
  flapHz: 21,
  glow: 7, // px
  trail: 0.16, // how long the trail stays (s)
  fontSize: 5,
}
applyFinal(SNITCH, 'snitch')
export const SNITCH_POINTS = 150

const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const smooth = (k: number) => k * k * (3 - 2 * k)

export class Snitch {
  id: string
  /** which of its two sounds it has (from the seed: the same for everyone) */
  sound: 'snitch' | 'snitch-2'
  /** how long it has been here (s) */
  t = 0
  /** how long it stays (s) */
  life = 0
  /** legs: from here to there, `dart` s, then it hangs for `hang` s */
  private legs: { from: P2; to: P2; bend: number; at: number; dart: number; hang: number }[] = []
  private ph: number

  constructor(id: string, seed: number, age = 0) {
    this.id = id
    this.t = age
    this.sound = seed % 2 ? 'snitch-2' : 'snitch'
    const rnd = seededRandom(seed), S = SNITCH, r = ([a, b]: P2) => a + rnd() * (b - a)
    const side = rnd() < 0.5 ? 0 : 1
    let here: P2 = [side ? 1.06 : -0.06, 0.15 + rnd() * 0.6]
    const n = Math.round(r(S.stops))
    for (let i = 0; i <= n; i++) {
      const out = i === n
      let to: P2 = [0, 0]
      if (out) to = [rnd() < 0.5 ? -0.08 : 1.08, 0.05 + rnd() * 0.6]
      // a new place well away from the last one
      else for (let k = 0; k < 20; k++) {
        to = [0.08 + rnd() * 0.84, 0.1 + rnd() * 0.75]
        if (Math.hypot(to[0] - here[0], (to[1] - here[1]) * 0.6) > 0.22) break
      }
      const leg = { from: here, to, bend: (rnd() - 0.5) * 0.35, at: this.life, dart: r(S.dart), hang: out ? 0 : r(S.hang) }
      this.legs.push(leg)
      this.life += leg.dart + leg.hang
      here = to
    }
    this.ph = rnd() * 6
  }

  get done() {
    return this.t >= this.life
  }

  /** where it is at time t (0..1 of the screen), and how fast it goes right now (0..1) */
  at(t: number): { x: number; y: number; fast: number; dir: number } {
    let l = this.legs[0]
    for (const q of this.legs) if (q.at <= t) l = q
    const k = Math.min(1, Math.max(0, (t - l.at) / l.dart)), e = smooth(k)
    const dx = l.to[0] - l.from[0], dy = l.to[1] - l.from[1], arc = Math.sin(Math.PI * e) * l.bend
    const still = 1 - Math.sin(Math.PI * k), b = SNITCH.buzz * (k >= 1 ? 1 : still)
    return {
      x: lerp(l.from[0], l.to[0], e) - dy * arc + Math.sin(t * 31 + this.ph) * b * 0.6 + Math.sin(t * 5.3 + this.ph) * b,
      y: lerp(l.from[1], l.to[1], e) + dx * arc + Math.cos(t * 27 + this.ph) * b + Math.sin(t * 7.1) * b * 1.4,
      fast: k < 1 ? Math.sin(Math.PI * k) : 0,
      dir: dx >= 0 ? 1 : -1,
    }
  }
}

// right wing seen from the front; the ball has the radius 1, the wing goes out to 5
const WING = new Path2D('M.7 -.3 C1.6 -1.9 3.4 -2.3 5 -1.9 C4.4 -1.5 4.3 -1.3 4.5 -1 C3.8 -1 3.6 -.8 3.6 -.5 C2.9 -.6 2.6 -.4 2.5 -.1 C1.9 -.3 1.3 -.1 .8 .2 Z')

type Letter = { ch: string; x: number; y: number; gold: boolean; v: number }

export class SnitchLayer {
  list: Snitch[] = []
  readonly font: string
  W = 0
  H = 0
  cellW = 3
  lineH = 5
  cols = 0
  rows = 0
  readonly fontSize = SNITCH.fontSize
  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private hctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  private shape: ShapeAscii | null = null
  private key = ''
  private sparks = new Sparkles()

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.font = getComputedStyle(canvas).fontFamily || 'monospace'
    this.resize()
  }

  resize() {
    const { canvas, ctx } = this, f = SNITCH.fontSize, dpr = window.devicePixelRatio || 1
    this.W = canvas.clientWidth
    this.H = canvas.clientHeight
    canvas.width = this.W * dpr
    canvas.height = this.H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.textBaseline = 'top'
    ctx.font = `${f}px ${this.font}`
    this.cellW = ctx.measureText('M').width || 3
    this.lineH = f
    this.cols = Math.ceil(this.W / this.cellW)
    this.rows = Math.ceil(this.H / this.lineH)
    this.shape = new ShapeAscii(this.font, f, this.cellW, this.lineH, { chars: LETTER_SETS.mixed, sub: [6, 9], contrast: 1.4, minInk: 0.14 })
    this.key = `${f}|${document.fonts?.status}`
  }

  hitTest(x: number, y: number): Snitch | null {
    // it is so fast: where it was a moment ago (what the eye saw) counts too
    return this.list.find((s) => [0, 0.05, 0.1].some((back) => {
      const p = s.at(Math.max(0, s.t - back))
      return Math.hypot(x - p.x * this.W, y - p.y * this.H) <= SNITCH.hit
    })) ?? null
  }

  update(dt: number) {
    for (const s of this.list) s.t += dt
    this.list = this.list.filter((s) => !s.done)
    const s = this.list[0], p = s?.at(s.t)
    this.sparks.update(dt, !!s, (p?.x ?? 0) * this.W, (p?.y ?? 0) * this.H, SNITCH.size * this.H * 0.3, this.H)
  }

  /** the letters of ball + wings around (0, 0); u = px of the ball's radius */
  private letters(u: number, t: number, lean: number): Letter[] {
    const S = SNITCH, h = this.hctx, m = this.shape!, cw = this.cellW, lh = this.lineH
    const cols = Math.ceil((u * 11) / cw), rows = Math.ceil((u * 9) / lh)
    if (h.canvas.width !== cols * m.sx || h.canvas.height !== rows * m.sy) {
      h.canvas.width = cols * m.sx
      h.canvas.height = rows * m.sy
    }
    h.setTransform(1, 0, 0, 1, 0, 0)
    h.fillStyle = '#000'
    h.fillRect(0, 0, h.canvas.width, h.canvas.height)
    h.setTransform((u * m.sx) / cw, 0, 0, (u * m.sy) / lh, (cols * m.sx) / 2, (rows * m.sy) / 2)
    h.rotate(lean)
    // the wings beat too fast for the eye: two places at once, the older one weaker
    for (const [back, ink] of [[0.012, 95], [0, 215]] as const) {
      const beat = Math.sin((t - back) * Math.PI * 2 * S.flapHz)
      for (const side of [-1, 1]) {
        h.save()
        h.scale(side, 1)
        h.rotate(beat * 0.5 - 0.12)
        h.fillStyle = `rgb(${ink},${ink},${ink})`
        h.fill(WING)
        h.restore()
      }
    }
    h.fillStyle = '#000'
    h.beginPath()
    h.arc(0, 0, 1.35, 0, 7)
    h.fill()
    h.fillStyle = '#fff'
    h.beginPath()
    h.arc(0, 0, 1.12, 0, 7)
    h.fill()
    const d = h.getImageData(0, 0, h.canvas.width, h.canvas.height).data
    const out: Letter[] = []
    m.convert(d, cols, rows).forEach((line, r) => {
      for (let c = 0; c < line.length; c++) {
        if (line[c] === ' ') continue
        const x = (c + 0.5 - cols / 2) * cw, y = (r + 0.5 - rows / 2) * lh, away = Math.hypot(x, y) / u
        out.push({ ch: line[c], x, y, gold: away < 1.6, v: away < 1.6 ? 1.25 - 0.45 * ((x + y) / (u * 1.8)) : 0.95 - away * 0.09 })
      }
    })
    return out
  }

  /** clears the canvas and draws it */
  draw() {
    const S = SNITCH, { ctx } = this
    if (this.key !== `${S.fontSize}|${document.fonts?.status}`) this.resize()
    ctx.clearRect(0, 0, this.W, this.H)
    const u = (S.size * this.H) / 10
    for (const s of this.list) {
      const p = s.at(s.t), x = p.x * this.W, y = p.y * this.H
      // the trail: small letters along the way it just came
      for (let k = 14; k >= 1; k--) {
        const q = s.at(Math.max(0, s.t - (S.trail * k) / 14)), d = Math.hypot(q.x * this.W - x, q.y * this.H - y)
        if (d < u * 2) continue
        const l = sprite(k < 5 ? '*' : k < 10 ? '+' : '.', S.fontSize + 1, this.font, S.gold, 4)
        ctx.globalAlpha = 0.75 * (1 - k / 15)
        ctx.drawImage(l.cv, q.x * this.W - l.half, q.y * this.H - l.half, l.half * 2, l.half * 2)
      }
      ctx.globalAlpha = 1
      // soft gold light behind it
      const light = ctx.createRadialGradient(x, y, 0, x, y, u * 4)
      light.addColorStop(0, 'rgba(242,201,76,0.28)')
      light.addColorStop(1, 'rgba(242,201,76,0)')
      ctx.fillStyle = light
      ctx.fillRect(x - u * 4, y - u * 4, u * 8, u * 8)
      for (const l of this.letters(u, s.t, p.fast * p.dir * 0.35)) {
        const pic = sprite(l.ch, S.fontSize, this.font, l.gold ? S.gold : S.wing, l.gold ? S.glow : 2, l.gold ? 700 : 400)
        ctx.globalAlpha = Math.min(1, Math.max(0.2, l.v))
        ctx.drawImage(pic.cv, x + l.x - pic.half, y + l.y - pic.half, pic.half * 2, pic.half * 2)
      }
      ctx.globalAlpha = 1
    }
    this.sparks.draw(ctx, this.font, S.gold)
  }
}

/** studio: one after the other; a click = catch. `sound` = as in the app: with it in the air */
export function startSnitch(canvas: HTMLCanvasElement, sound: { start: (name: Snitch['sound']) => void; stop: () => void }) {
  const layer = new SnitchLayer(canvas)
  let raf = 0, last = performance.now(), wait = 0.3
  /** which = only this sound (0 / 1) */
  const again = (which?: number) => {
    const seed = Math.floor(Math.random() * 2 ** 31) * 2 + (which ?? (Math.random() < 0.5 ? 0 : 1)), s = new Snitch('s', seed)
    layer.list = [s]
    sound.stop()
    sound.start(s.sound)
  }
  const down = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect(), hit = layer.hitTest(((e.clientX - r.left) * layer.W) / r.width, ((e.clientY - r.top) * layer.H) / r.height)
    if (!hit) return
    layer.list = []
    sound.stop()
  }
  canvas.addEventListener('pointerdown', down)
  const ro = new ResizeObserver(() => layer.resize())
  ro.observe(canvas)
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (!layer.list.length && (wait -= dt) <= 0) {
      again()
      wait = 2
    }
    const had = layer.list.length > 0
    layer.update(dt)
    if (had && !layer.list.length) sound.stop()
    layer.draw()
  }
  raf = requestAnimationFrame(frame)
  if (import.meta.env.DEV) (window as unknown as { __snitch?: unknown }).__snitch = { layer, again, Snitch }
  return {
    stop() {
      cancelAnimationFrame(raf)
      sound.stop()
      ro.disconnect()
      canvas.removeEventListener('pointerdown', down)
    },
    again,
  }
}
