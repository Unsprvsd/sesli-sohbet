// ROULETTE — wheel + betting table in the look of the app itself: the quiet dark grey lines of the
// menu (--line, --line-2 in style.css) and the playing cards (their faded colours, line width and
// noisy letters; the ground stays black, only the letters have a colour; thin numbers like their corner signs). Nothing shines but the winning number.
// "Black" is white here.
// The bowl and the turning part are painted once from straight above and laid down (squeezed)
// when drawn, so the letters are printed on the wheel and turn with it. How the ball runs:
// src/roulette/physics.ts, the rules: src/games/roulette.ts.

import { applyFinal } from '../tune'
import { CARDS, fadeHex } from './cards'
import { DiceSound } from '../../dice/sound'
import { COLUMNS, FIELDS, WHEEL, keyOf, nameOf, paysOf, returnOf, shadeOf, spinNumber, type Bet, type Shade } from '../../games/roulette'
import { DIAMONDS, PITCH, POCKETS, R, ballAt, extraTurn, spinTrack, wheelAngle, wheelSpeed, type Spin, type Track } from '../../roulette/physics'

export const ROULETTE = {
  look: 'neat', // 'neat' = flat and plain (the user, 2026-12-26: no depth, few details), 'detail' = bowl, rays, letters
  // the card colours (CARDS.neon)
  red: '#ff2b2b',
  black: '#f2f2ff',
  green: '#22e05a',
  line: '#f2f2ff',
  win: '#f2c94c', // the gold line of poker + batak
  // the wheel
  tilt: 58, // 90 = straight from above
  idle: 0.22, // how fast it turns when nothing happens (rad / s)
  ball: 0.026, // size of the ball, part of the wheel
  trail: 0.5, // how much light the ball pulls behind it
  // lines
  bright: 0.3, // the main lines (0.23 = the menu's lines)
  dim: 0.15, // the less important ones (0.15 = the quiet lines of the menu)
  numbers: 0.95, // the numbers (their colours are faded like on the cards)
  glow: 0, // glow of the lines
  winGlow: 0.35, // ... of the winning number
  glowSize: 4,
  // letters
  letters: '@%#&*+=$0123456789ABCDEFGHKLMNPRSTUVXYZ',
  fontSize: 4,
  field: 0.62, // in the pockets + number fields
  fieldDim: 0.1, // in the bowl + the big fields
  // rules
  partage: false, // on zero half of an even-money bet comes back
  // sound (the dice knocks)
  volume: 0.7,
  pitch: 1.5,
  body: 0.8,
}
applyFinal(ROULETTE, 'roulette')
const isNeat = () => ROULETTE.look === 'neat'

type Ctx = CanvasRenderingContext2D
type P = [number, number]
const TAU = Math.PI * 2
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0)
/** the colour, k times as bright (above 1 = towards white) */
const tone = (hex: string, k: number, alpha = 1) => `rgba(${rgb(hex).map((v) => Math.round(k <= 1 ? v * k : v + (255 - v) * Math.min(1, k - 1))).join()},${alpha})`
const hash = (a: number, b: number) => {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return h - Math.floor(h)
}
/** the colour of a number, faded exactly like the cards */
export const shadeColor = (s: Shade) => fadeHex(ROULETTE[s])
/** the colour of a number written on the table / wheel: as clear as the corner signs of the cards */
const inkOf = (s: Shade) => tone(ROULETTE[s], ROULETTE.numbers * (s === 'black' ? 0.78 : 0.86))
/** the line width of the cards */
const thin = () => CARDS.neon.lineWidth
const dprNow = () => window.devicePixelRatio || 1
const trace = (g: Ctx, pts: P[], close = true) => {
  g.beginPath()
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  if (close) g.closePath()
}
/** a tile full of noisy letters in one colour */
function letterField(g: Ctx, font: string, color: string, seed: number, scale: number): CanvasPattern {
  const f = ROULETTE.fontSize, cols = 60, rows = 40, c = document.createElement('canvas'), set = [...ROULETTE.letters]
  c.width = Math.round(cols * f * 0.64 * scale)
  c.height = Math.round(rows * f * scale)
  const q = c.getContext('2d')!
  q.font = `${f * scale}px ${font}`
  q.textAlign = 'center'
  q.textBaseline = 'middle'
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      q.fillStyle = tone(color, 0.6 + 0.6 * hash(x + seed * 13, y + 7))
      q.fillText(set[Math.floor(hash(x, y + seed * 31) * set.length)] ?? '', ((x + 0.5) / cols) * c.width, ((y + 0.5) / rows) * c.height)
    }
  const p = g.createPattern(c, 'repeat')!
  p.setTransform(new DOMMatrix().scale(1 / scale))
  return p
}
/** draw a line path with a soft glow under it */
function lit(g: Ctx, color: string, bright: number, width: number, path: () => void, glow = ROULETTE.glow, scale = dprNow()) {
  g.save()
  g.strokeStyle = tone(color, bright)
  g.lineWidth = width
  if (glow > 0) {
    g.shadowColor = tone(color, 1, Math.min(1, glow))
    g.shadowBlur = ROULETTE.glowSize * scale
  }
  path()
  g.stroke()
  g.restore()
}

/** the wheel with its ball. Sizes in px; everything round is painted flat and squeezed by the tilt. */
export class RouletteWheel {
  readonly sound = new DiceSound(() => ROULETTE)
  /** the ball lies in its pocket */
  onRest: ((n: number) => void) | null = null
  /** the last number (shown in the middle), -1 = none yet */
  number = -1
  private key = ''
  private bowl: HTMLCanvasElement | null = null
  private rotor: HTMLCanvasElement | null = null
  private angle = 0
  private speed = ROULETTE.idle
  private run: { spin: Spin; track: Track; start: number; extra: number; t: number; hit: number; done: boolean } | null = null
  private since = 0

  constructor(private font: string) {}

  get spinning() {
    return !!this.run && !this.run.done
  }

  /** `from` = seconds already gone (somebody comes to the table while the ball runs) */
  spin(s: Spin, from = 0) {
    const track = spinTrack(s.seed)
    this.run = { spin: s, track, start: this.angle, extra: extraTurn(track, s.number, this.angle), t: from, hit: from > 0.3 ? track.hits.filter((h) => h.t < from).length : 0, done: false }
    this.number = -1
  }

  step(dt: number) {
    const run = this.run
    this.since += dt
    if (!run || run.done) {
      // slower and slower until it only turns quietly; the ball lies in its pocket and turns with it
      this.speed += (ROULETTE.idle - this.speed) * (1 - Math.exp(-dt * 0.8))
      this.angle += this.speed * dt
      return
    }
    run.t += dt
    this.angle = wheelAngle(run.track, run.start, run.extra, run.t)
    while (run.hit < run.track.hits.length && run.track.hits[run.hit].t <= run.t) {
      const h = run.track.hits[run.hit++]
      this.sound.play(h.kind === 'diamond' ? 'wall' : 'die', h.force * (h.kind === 'floor' ? 0.5 : 0.9), Math.cos(ballAt(run.track, run.t).a) * 0.4)
    }
    if (run.t >= run.track.frames * run.track.dt) {
      run.done = true
      this.speed = wheelSpeed
      this.since = 0
      this.number = run.spin.number
      this.onRest?.(run.spin.number)
    }
  }

  private paint(rad: number) {
    const S = ROULETTE, dpr = dprNow(), scale = dpr * 1.5 // (finer: it is turned and squeezed)
    const key = `${rad.toFixed(1)}|${dpr}|${JSON.stringify(S)}`
    if (key === this.key) return
    this.key = key
    const pad = 14, size = (rad + pad) * 2
    const paper = () => {
      const c = document.createElement('canvas')
      c.width = c.height = Math.ceil(size * scale)
      const g = c.getContext('2d')!
      g.scale(scale, scale)
      g.translate(size / 2, size / 2)
      return [c, g] as const
    }
    const ring = (g: Ctx, r: number, color: string, bright: number, w = thin(), glow = S.glow) => lit(g, color, bright, w, () => { g.beginPath(); g.arc(0, 0, r * rad, 0, TAU) }, glow, scale)
    if (isNeat()) {
      this.paintNeat(rad, paper, ring)
      return
    }
    // ---- the bowl (stands still)
    {
      const [c, g] = paper()
      g.fillStyle = '#000'
      g.beginPath()
      g.arc(0, 0, rad, 0, TAU)
      g.fill()
      const letters = letterField(g, this.font, S.line, 3, scale)
      const band = (r0: number, r1: number, a: number) => {
        g.beginPath()
        g.arc(0, 0, r1 * rad, 0, TAU)
        g.arc(0, 0, r0 * rad, 0, TAU, true)
        g.globalAlpha = a
        g.fillStyle = letters
        g.fill()
        g.globalAlpha = 1
      }
      band(0.965, 1, S.fieldDim * 1.6)
      band(R.rotor, 0.895, S.fieldDim)
      ring(g, 1, S.line, S.bright)
      ring(g, 0.965, S.line, S.dim)
      ring(g, 0.895, S.line, S.dim)
      ring(g, R.rotor + 0.012, S.line, S.dim)
      // thin lines down the slope + the diamonds, lying and standing in turns
      for (let k = 0; k < DIAMONDS; k++) {
        const a = (k / DIAMONDS) * TAU
        g.save()
        g.rotate(a)
        g.translate(R.diamond * rad, 0)
        const l = 0.045 * rad, w = 0.016 * rad, [p, q] = k % 2 ? [l, w] : [w, l]
        const dia: P[] = [[-p, 0], [0, -q], [p, 0], [0, q]]
        trace(g, dia)
        g.fillStyle = '#000'
        g.fill()
        lit(g, S.line, S.bright, thin(), () => trace(g, dia), S.glow, scale)
        g.restore()
        const m = a + TAU / DIAMONDS / 2
        lit(g, S.line, S.dim * 0.55, thin(), () => { g.beginPath(); g.moveTo(Math.cos(m) * R.rotor * rad * 1.03, Math.sin(m) * R.rotor * rad * 1.03); g.lineTo(Math.cos(m) * 0.895 * rad, Math.sin(m) * 0.895 * rad) }, 0, scale)
      }
      this.bowl = c
    }
    // ---- the turning part: numbers, pockets, the cone
    {
      const [c, g] = paper()
      g.fillStyle = '#000'
      g.beginPath()
      g.arc(0, 0, R.rotor * rad, 0, TAU)
      g.fill()
      const fields = { red: letterField(g, this.font, S.red, 5, scale), black: letterField(g, this.font, S.black, 6, scale), green: letterField(g, this.font, S.green, 7, scale) }
      const wedge = (r0: number, r1: number, a0: number, a1: number) => {
        g.beginPath()
        g.arc(0, 0, r1 * rad, a0, a1)
        g.arc(0, 0, r0 * rad, a1, a0, true)
        g.closePath()
      }
      for (let i = 0; i < POCKETS; i++) {
        const n = WHEEL[i], shade = shadeOf(n), col = shadeColor(shade), a0 = (i - 0.5) * PITCH, a1 = (i + 0.5) * PITCH
        // the number stands on its own field, the pocket under it is full of letters
        wedge(R.pocketOut, R.rotor, a0, a1)
        g.fillStyle = tone(col, shade === 'black' ? 0.04 : 0.1)
        g.fill()
        wedge(R.pocketIn, R.pocketOut, a0, a1)
        g.fillStyle = tone(col, shade === 'black' ? 0.02 : 0.05)
        g.fill()
        g.globalAlpha = S.field * (shade === 'black' ? 0.6 : 1)
        g.fillStyle = fields[shade]
        g.fill()
        g.globalAlpha = 1
        lit(g, S.line, S.bright * 0.8, thin(), () => { g.beginPath(); g.moveTo(Math.cos(a0) * R.pocketIn * rad, Math.sin(a0) * R.pocketIn * rad); g.lineTo(Math.cos(a0) * R.rotor * rad, Math.sin(a0) * R.rotor * rad) }, 0, scale)
        g.save()
        g.rotate(i * PITCH)
        g.translate(((R.pocketOut + R.rotor) / 2) * rad, 0)
        g.rotate(Math.PI / 2)
        g.font = `400 ${0.074 * rad}px ${this.font}`
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillStyle = inkOf(shade)
        g.fillText(String(n), 0, 0)
        g.restore()
      }
      ring(g, R.rotor, S.line, S.bright)
      ring(g, R.pocketOut, S.line, S.dim)
      ring(g, R.pocketIn, S.line, S.bright)
      // the cone: letters, long sharp rays
      g.beginPath()
      g.arc(0, 0, R.pocketIn * rad, 0, TAU)
      g.fillStyle = '#000'
      g.fill()
      g.globalAlpha = S.fieldDim
      g.fillStyle = letterField(g, this.font, S.line, 9, scale)
      g.fill()
      g.globalAlpha = 1
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU, long = k % 2 === 0, r1 = (long ? 0.39 : 0.29) * rad, b = (long ? 0.085 : 0.05) * TAU * 0.5, r0 = 0.13 * rad
        const ray: P[] = [[Math.cos(a - b) * r0, Math.sin(a - b) * r0], [Math.cos(a) * r1, Math.sin(a) * r1], [Math.cos(a + b) * r0, Math.sin(a + b) * r0]]
        trace(g, ray)
        g.fillStyle = '#000'
        g.fill()
        lit(g, S.line, long ? S.bright : S.dim, thin(), () => trace(g, ray), S.glow, scale)
      }
      ring(g, 0.165, S.line, S.bright)
      g.beginPath()
      g.arc(0, 0, 0.165 * rad, 0, TAU)
      g.fillStyle = '#000'
      g.fill()
      this.rotor = c
    }
  }

  /** flat and plain: two circles, a ring of coloured pockets, the numbers */
  private paintNeat(rad: number, paper: () => readonly [HTMLCanvasElement, Ctx], ring: (g: Ctx, r: number, color: string, bright: number) => void) {
    const S = ROULETTE
    {
      const [c, g] = paper()
      g.fillStyle = '#000'
      g.beginPath()
      g.arc(0, 0, rad, 0, TAU)
      g.fill()
      ring(g, 1, S.line, S.bright)
      // where the ball can bounce: small dots
      g.fillStyle = tone(S.line, S.bright)
      for (let k = 0; k < DIAMONDS; k++) {
        const a = (k / DIAMONDS) * TAU
        g.beginPath()
        g.arc(Math.cos(a) * R.diamond * rad, Math.sin(a) * R.diamond * rad, 0.006 * rad, 0, TAU)
        g.fill()
      }
      this.bowl = c
    }
    const [c, g] = paper()
    g.fillStyle = '#000'
    g.beginPath()
    g.arc(0, 0, R.rotor * rad, 0, TAU)
    g.fill()
    for (let i = 0; i < POCKETS; i++) {
      const shade = shadeOf(WHEEL[i]), a0 = (i - 0.5) * PITCH, a1 = (i + 0.5) * PITCH
      g.beginPath()
      g.arc(0, 0, R.pocketOut * rad, a0, a1)
      g.arc(0, 0, R.pocketIn * rad, a1, a0, true)
      g.closePath()
      g.fillStyle = tone(shadeColor(shade), shade === 'black' ? 0.2 : 0.55)
      g.fill()
      // black gaps between the pockets
      g.strokeStyle = '#000'
      g.lineWidth = 0.012 * rad
      g.stroke()
      g.save()
      g.rotate(i * PITCH)
      g.translate(((R.pocketOut + R.rotor) / 2) * rad, 0)
      g.rotate(Math.PI / 2)
      g.font = `400 ${0.07 * rad}px ${this.font}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = inkOf(shade)
      g.fillText(String(WHEEL[i]), 0, 0)
      g.restore()
    }
    ring(g, R.rotor, S.line, S.bright)
    this.rotor = c
  }

  /** cx, cy = the middle, rad = half the width */
  draw(g: Ctx, cx: number, cy: number, rad: number) {
    this.paint(rad)
    const S = ROULETTE, neat = isNeat(), tilt = neat ? 90 : S.tilt, flat = Math.sin((tilt * Math.PI) / 180), up = Math.cos((tilt * Math.PI) / 180), size = (rad + 14) * 2
    // the outside of the bowl: two edges under the top one
    for (const d of neat ? [] : [0.1, 0.05]) {
      const y = cy + d * up * rad * 1.6
      g.beginPath()
      g.ellipse(cx, y, rad * (1 - d * 0.35), rad * (1 - d * 0.35) * flat, 0, 0, TAU)
      g.fillStyle = '#000'
      g.fill()
      lit(g, S.line, S.dim, thin(), () => { g.beginPath(); g.ellipse(cx, y, rad * (1 - d * 0.35), rad * (1 - d * 0.35) * flat, 0, 0, TAU) })
    }
    const lay = (pic: HTMLCanvasElement, a: number, sink: number) => {
      g.save()
      g.translate(cx, cy + sink * up * rad)
      g.scale(1, flat)
      g.rotate(a)
      g.drawImage(pic, -size / 2, -size / 2, size, size)
      g.restore()
    }
    lay(this.bowl!, 0, 0)
    // the turning part lies a little deeper in the bowl
    const deep = 0.05
    lay(this.rotor!, this.angle - Math.PI / 2, deep)
    const at = (a: number, r: number, z: number): P => {
      const low = r > R.track ? 0 : r > R.rotor ? (deep * (R.track - r)) / (R.track - R.rotor) : deep
      return [cx + Math.cos(a - Math.PI / 2) * r * rad, cy + Math.sin(a - Math.PI / 2) * r * rad * flat + (low - z) * up * rad]
    }
    if (neat) {
      // the last number in the empty middle
      if (this.number >= 0) {
        g.font = `400 ${0.24 * rad}px ${this.font}`
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.fillStyle = inkOf(shadeOf(this.number))
        g.fillText(String(this.number), cx, cy + 0.015 * rad)
      }
      this.drawBall(g, at, rad)
      return
    }
    // the turret in the middle: a standing double pyramid that turns with the wheel
    const mid = cy + deep * up * rad, corner = (k: number, r: number, h: number): P => { const a = this.angle + (k / 4) * TAU; return [cx + Math.cos(a) * r * rad, mid + Math.sin(a) * r * rad * flat - h * up * rad] }
    const faces: P[][] = []
    for (let k = 0; k < 4; k++) {
      if (Math.sin(this.angle + ((k + 0.5) / 4) * TAU) < -0.05) continue // behind
      faces.push([corner(k, 0.115, 0.1), corner(k, 0.02, 0.34), corner(k + 1, 0.02, 0.34), corner(k + 1, 0.115, 0.1)])
      faces.push([corner(k, 0.06, 0), corner(k, 0.115, 0.1), corner(k + 1, 0.115, 0.1), corner(k + 1, 0.06, 0)])
    }
    for (const f of faces) {
      trace(g, f)
      g.fillStyle = '#000'
      g.fill()
      lit(g, S.line, S.bright, thin(), () => trace(g, f))
    }
    this.drawBall(g, at, rad)
  }

  private drawBall(g: Ctx, at: (a: number, r: number, z: number) => P, rad: number) {
    const S = ROULETTE, run = this.run
    if (!run) return
    // the ball's angles are counted from a wheel that starts at 0: `start` and `extra` only move the wheel under it
    const where = (t: number): P => {
      if (run.done) return at(this.angle + WHEEL.indexOf(run.spin.number) * PITCH, R.rest, S.ball * 0.6)
      const b = ballAt(run.track, Math.max(0, t))
      return at(b.a, b.r, b.z + S.ball * 0.6)
    }
    const r = S.ball * rad, [x, y] = where(run.t)
    if (!run.done && S.trail > 0) {
      for (let k = 14; k > 0; k--) {
        const [tx, ty] = where(run.t - k * 0.012)
        g.fillStyle = tone(S.line, 1, 0.07 * S.trail * (1 - k / 15) * 2)
        g.beginPath()
        g.arc(tx, ty, r * (1 - k / 22), 0, TAU)
        g.fill()
      }
    }
    if (run.done) {
      // its pocket lights up
      const i = WHEEL.indexOf(run.spin.number), a = this.angle + i * PITCH, pulse = 0.55 + 0.45 * Math.cos(this.since * 4), pts: P[] = []
      for (let k = -4; k <= 4; k++) pts.push(at(a + (k / 8) * PITCH, R.rotor, 0))
      for (let k = 4; k >= -4; k--) pts.push(at(a + (k / 8) * PITCH, R.pocketIn, 0))
      lit(g, S.win, 0.6 + 0.4 * pulse, 1, () => trace(g, pts), S.winGlow * pulse)
    }
    g.fillStyle = '#000'
    g.beginPath()
    g.arc(x, y, r + 1.5, 0, TAU)
    g.fill()
    g.fillStyle = '#ededed'
    g.beginPath()
    g.arc(x, y, r, 0, TAU)
    g.fill()
  }
}

// ---------------------------------------------------------------- the betting table

export type Area = { x: number; y: number; w: number; h: number }
type Cell = { nums: number[]; label: string; x: number; y: number; w: number; h: number; shade?: Shade }

/** the table: where every bet lies, what the pointer means, chips. (x, y) in px of the canvas. */
export class RouletteTable {
  cells: Cell[] = []
  private a: Area = { x: 0, y: 0, w: 0, h: 0 }
  private cw = 0
  private ch = 0
  private key = ''
  private pic: HTMLCanvasElement | null = null
  constructor(private font: string) {}

  place(a: Area) {
    this.a = a
    const cw = (this.cw = a.w / 14), ch = (this.ch = a.h / 5)
    this.cells = [{ nums: [0], label: '0', x: 0, y: 0, w: cw, h: ch * 3, shade: 'green' }]
    for (let c = 0; c < 12; c++) for (let r = 0; r < 3; r++) this.cells.push({ nums: [3 * c + 3 - r], label: String(3 * c + 3 - r), x: cw * (c + 1), y: ch * r, w: cw, h: ch, shade: shadeOf(3 * c + 3 - r) })
    COLUMNS.forEach((nums, r) => this.cells.push({ nums, label: '2:1', x: cw * 13, y: ch * r, w: cw, h: ch }))
    FIELDS.forEach((f, i) => this.cells.push(i < 3 ? { nums: f.nums, label: f.label, x: cw * (1 + i * 4), y: ch * 3, w: cw * 4, h: ch } : { nums: f.nums, label: f.label, x: cw * (1 + (i - 3) * 2), y: ch * 4, w: cw * 2, h: ch, shade: f.label === 'red' ? 'red' : f.label === 'black' ? 'black' : undefined }))
  }

  /** the numbers a chip put here covers: on a line = the fields on both sides of it */
  at(px: number, py: number): number[] | null {
    const x = (px - this.a.x) / this.cw, y = (py - this.a.y) / this.ch, near = 0.2
    if (x < 0 || x > 14 || y < -near || y > 5) return null
    if (x >= 1 - near && x < 13 && y < 3 + near && !(y >= 3 && x < 1)) {
      const c = Math.min(11, Math.max(0, Math.floor(x - 1))), fx = x - 1 - c, r = Math.min(2, Math.max(0, Math.floor(y))), fy = y - r
      const n = (cc: number, rr: number) => 3 * cc + 3 - rr
      const left = fx < near, right = fx > 1 - near && c < 11, edge = y < near || y > 3 - near
      const side = left ? c - 1 : right ? c + 1 : null // the neighbour column (-1 = the zero)
      const three = [n(c, 2), n(c, 1), n(c, 0)]
      if (edge && y > 1.5) return side === null ? three : side < 0 ? [0, 1, 2, 3] : [...three, n(side, 2), n(side, 1), n(side, 0)]
      const other = fy < near && r > 0 ? r - 1 : fy > 1 - near && r < 2 ? r + 1 : null
      if (side !== null && other !== null) return side < 0 ? [0, n(0, r), n(0, other)] : [n(c, r), n(c, other), n(side, r), n(side, other)]
      if (side !== null) return side < 0 ? [0, n(0, r)] : [n(c, r), n(side, r)]
      if (other !== null) return [n(c, r), n(c, other)]
      if (x >= 1 && y >= 0) return [n(c, r)]
    }
    const cell = this.cells.find((q) => px - this.a.x >= q.x && px - this.a.x < q.x + q.w && py - this.a.y >= q.y && py - this.a.y < q.y + q.h)
    return cell ? cell.nums : null
  }
  /** where the chips of a bet lie */
  spot(nums: number[]): P {
    const k = keyOf(nums), own = this.cells.find((c) => keyOf(c.nums) === k)
    // (on a big field beside the text, so it can still be read)
    if (own) return [this.a.x + own.x + (nums.length > 1 && own.w > this.cw * 1.5 ? own.w - this.cw * 0.36 : own.w / 2), this.a.y + own.y + own.h * (nums.length > 1 && own.w < this.cw * 1.5 ? 0.76 : 0.5)]
    const zero = nums.includes(0), mids = nums.filter((n) => n > 0).map((n) => { const c = Math.ceil(n / 3) - 1; return [c + 1.5, 3 * c + 3 - n + 0.5] })
    const x = zero ? 1 : mids.reduce((s, m) => s + m[0], 0) / mids.length
    const y = nums.length === 6 || (nums.length === 3 && !zero) || (nums.length === 4 && zero) ? 3 : mids.reduce((s, m) => s + m[1], 0) / mids.length
    return [this.a.x + x * this.cw, this.a.y + y * this.ch]
  }

  private paint() {
    const S = ROULETTE, dpr = dprNow(), key = `${this.a.w}|${this.a.h}|${dpr}|${JSON.stringify(S)}`
    if (key === this.key && this.pic) return
    this.key = key
    const pad = 12, c = document.createElement('canvas')
    c.width = Math.ceil((this.a.w + pad * 2) * dpr)
    c.height = Math.ceil((this.a.h + pad * 2) * dpr)
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    g.translate(pad, pad)
    const letters: Record<string, CanvasPattern> = { red: letterField(g, this.font, S.red, 11, dpr), black: letterField(g, this.font, S.black, 12, dpr), green: letterField(g, this.font, S.green, 13, dpr) }
    for (const q of this.cells) {
      const col = q.shade ? shadeColor(q.shade) : S.line, small = q.nums.length > 1
      const cut = Math.min(this.cw, this.ch) * 0.5
      // the zero field has two cut corners on its outer side
      const box: P[] = !isNeat() && q.nums.length === 1 && q.nums[0] === 0 ? [[q.x + cut, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.h], [q.x + cut, q.y + q.h], [q.x, q.y + q.h - cut], [q.x, q.y + cut]] : [[q.x, q.y], [q.x + q.w, q.y], [q.x + q.w, q.y + q.h], [q.x, q.y + q.h]]
      trace(g, box)
      g.fillStyle = q.shade && q.shade !== 'black' ? tone(col, 0.04) : '#000'
      g.fill()
      if (isNeat()) {
        // flat: a breath of colour, one quiet line, the text
        g.fillStyle = q.shade ? tone(col, q.shade === 'black' ? 0.05 : 0.16) : '#000'
        g.fill()
      }
      g.globalAlpha = isNeat() ? 0 : small && !q.shade ? S.fieldDim * 0.8 : S.field * (q.shade === 'black' ? 0.45 : 0.7)
      g.fillStyle = letters[q.shade ?? 'black']
      g.fill()
      g.globalAlpha = 1
      lit(g, S.line, S.bright * 0.8, thin(), () => trace(g, box))
      // the text on a quiet black patch, as a thin outline for the numbers
      const fs = small ? Math.min(this.ch * 0.26, this.cw * 0.26) : Math.min(this.ch * 0.42, this.cw * 0.46), mx = q.x + q.w / 2, my = q.y + q.h / 2
      g.font = `400 ${fs}px ${this.font}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.lineJoin = 'round'
      g.strokeStyle = '#000'
      g.lineWidth = fs * 0.35
      if (!isNeat()) g.strokeText(q.label, mx, my + 1)
      // big fields like the words in the menu, numbers like the corner signs of the cards
      g.fillStyle = q.shade ? inkOf(q.shade) : '#8a8a8a'
      g.fillText(q.label, mx, my + 1)
    }
    this.pic = c
  }

  /** `hover` = numbers under the pointer, `win` = the number that came, `others` = the chips of the other players */
  draw(g: Ctx, bets: Bet[], hover: number[] | null, win: number, blink: number, others: { bets: Bet[]; color: string }[] = []) {
    this.paint()
    const S = ROULETTE, { x, y } = this.a, dpr = dprNow()
    g.drawImage(this.pic!, x - 12, y - 12, this.pic!.width / dpr, this.pic!.height / dpr)
    const mark = (nums: number[], draw: (q: Cell) => void) => this.cells.filter((c) => c.nums.length === 1 && nums.includes(c.nums[0])).forEach(draw)
    if (hover) {
      mark(hover, (q) => {
        g.fillStyle = 'rgba(255,255,255,0.09)'
        g.fillRect(x + q.x + 1, y + q.y + 1, q.w - 2, q.h - 2)
      })
      const own = this.cells.find((c) => c.nums.length > 1 && c.nums === hover)
      if (own) {
        g.fillStyle = 'rgba(255,255,255,0.07)'
        g.fillRect(x + own.x + 1, y + own.y + 1, own.w - 2, own.h - 2)
      }
    }
    if (win >= 0)
      for (const q of this.cells) {
        if (!q.nums.includes(win)) continue
        lit(g, S.win, q.nums.length === 1 ? 0.6 + 0.4 * blink : 0.4, 1, () => { g.beginPath(); g.rect(x + q.x + 2, y + q.y + 2, q.w - 4, q.h - 4) }, q.nums.length === 1 ? S.winGlow * blink : 0)
      }
    // the others' chips lie around the spot, smaller, each player in their own colour
    others.forEach((o, i) => {
      for (const b of o.bets) {
        const [cx, cy] = this.spot(b.nums), a = Math.PI * 1.15 - (i / Math.max(3, others.length)) * TAU, d = Math.min(this.cw, this.ch) * 0.27
        drawChip(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d, d * 0.8, b.amount, this.font, win < 0 || b.nums.includes(win) ? 1 : 0.35, false, o.color)
      }
    })
    for (const b of bets) {
      const [cx, cy] = this.spot(b.nums)
      drawChip(g, cx, cy, Math.min(this.cw, this.ch) * 0.27, b.amount, this.font, win < 0 || b.nums.includes(win) ? 1 : 0.35)
    }
  }
}

const CHIP_COLORS: [number, string][] = [[100, '#4a6fd8'], [25, '#3fa56b'], [5, '#e0584f'], [1, '#e8e8e8']]
/** a poker chip with its amount (colours as in ChipStack.tsx) */
export function drawChip(g: Ctx, x: number, y: number, r: number, amount: number, font: string, alpha = 1, on = false, color?: string) {
  const col = color ?? CHIP_COLORS.find(([v]) => amount >= v)?.[1] ?? '#e8e8e8'
  g.save()
  // (plain look: nothing shines through a chip, also not through a lost, dim one)
  g.globalAlpha = isNeat() ? 1 : alpha * 0.85
  g.fillStyle = '#000'
  g.beginPath()
  g.arc(x, y, r + (isNeat() ? 2.5 : 1.5), 0, TAU)
  g.fill()
  g.globalAlpha = alpha * 0.85
  g.strokeStyle = col
  g.lineWidth = 1
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.stroke()
  if (isNeat()) {
    // a flat chip: one circle with a breath of its colour
    g.globalAlpha = alpha * 0.22
    g.fillStyle = col
    g.fill()
    g.globalAlpha = alpha * 0.9
  } else {
    g.lineWidth = Math.max(1.5, r * 0.2)
    g.setLineDash([(TAU * r * 0.82) / 16, (TAU * r * 0.82) / 16])
    g.beginPath()
    g.arc(x, y, r * 0.82, 0, TAU)
    g.stroke()
  }
  g.setLineDash([])
  g.font = `400 ${Math.max(7, r * (amount >= 1000 ? 0.58 : amount >= 100 ? 0.7 : 0.85))}px ${font}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#ededed'
  g.fillText(amount < 1000 ? String(amount) : amount < 1e6 ? `${+(Math.floor(amount / 100) / 10).toFixed(amount < 1e5 ? 1 : 0)}k` : '1M', x, y + 0.5)
  if (on) {
    g.strokeStyle = '#fff'
    g.lineWidth = 1
    g.beginPath()
    g.arc(x, y, r + 4, 0, TAU)
    g.stroke()
  }
  g.restore()
}

// ---------------------------------------------------------------- studio

const CHIPS = [1, 5, 10, 25, 100]
type Button = Area & { id: string; label: string; off?: boolean }

/** studio: a whole round alone — play chips, nothing is saved */
export function startRoulette(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!, font = getComputedStyle(canvas).fontFamily || 'monospace'
  const wheel = new RouletteWheel(font), table = new RouletteTable(font)
  let W = 0, H = 0, raf = 0, last = performance.now(), chip = 5, bank = 200, bets: Bet[] = [], before: Bet[] = [], result = -1, back = 0, staked = 0, over: number[] | null = null, point: P = [-1, -1], time = 0
  const came: number[] = []
  let buttons: Button[] = [], chips: { v: number; x: number; y: number; r: number }[] = []
  const total = () => bets.reduce((s, b) => s + b.amount, 0)

  const resize = () => {
    const dpr = dprNow()
    W = canvas.clientWidth
    H = canvas.clientHeight
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    const tw = W * 0.55, x = W * 0.43, h = Math.min(H * 0.5, (tw / 14) * 5 * 1.2), y = H * 0.24
    table.place({ x, y, w: tw, h })
    const by = y + h + H * 0.11, r = Math.min(21, W * 0.016)
    chips = CHIPS.map((v, i) => ({ v, x: x + tw / 14 + r + i * r * 2.9, y: by, r }))
    const bw = Math.max(66, W * 0.062), bh = Math.max(26, H * 0.045)
    buttons = [['clear', 'clear'], ['again', 'same again'], ['spin', 'spin']].map(([id, label], i) => ({ id, label, w: i === 1 ? bw * 1.35 : bw, h: bh, y: by - bh / 2, x: x + tw - (i === 0 ? bw * 3.35 + 20 : i === 1 ? bw * 2.35 + 10 : bw) }))
  }
  const clear = () => {
    if (wheel.spinning || result >= 0) return
    bank += total()
    bets = []
  }
  /** the last round is over: the table is empty again */
  const fresh = () => {
    if (result < 0) return
    result = -1
    bets = []
  }
  const put = (nums: number[], amount: number) => {
    if (wheel.spinning || amount > bank || !nameOf(nums)) return
    fresh()
    const k = keyOf(nums), old = bets.find((b) => keyOf(b.nums) === k)
    if (old) old.amount += amount
    else bets.push({ nums, amount })
    bank -= amount
  }
  const again = () => {
    if (wheel.spinning || !before.length) return
    const list = before
    fresh()
    clear()
    for (const b of list) put(b.nums, b.amount)
  }
  const spin = () => {
    if (wheel.spinning) return
    fresh()
    over = null
    before = bets.map((b) => ({ ...b }))
    staked = total()
    wheel.spin({ seed: crypto.getRandomValues(new Uint32Array(1))[0], number: spinNumber() })
  }
  wheel.onRest = (n) => {
    result = n
    back = bets.reduce((s, b) => s + returnOf(b, n, ROULETTE.partage), 0)
    bank += back
    if (!bank && !back) bank = 200 // broke: new play chips
    came.unshift(n)
    came.length = Math.min(came.length, 14)
  }

  const at = (e: PointerEvent): P => {
    const r = canvas.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]
  }
  const inBox = (b: Area, [x, y]: P) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h
  const move = (e: PointerEvent) => {
    point = at(e)
    over = wheel.spinning ? null : table.at(...point)
    canvas.style.cursor = over || buttons.some((b) => inBox(b, point)) || chips.some((c) => Math.hypot(c.x - point[0], c.y - point[1]) < c.r + 4) ? 'pointer' : ''
  }
  const leave = () => {
    over = null
    point = [-1, -1]
  }
  const down = (e: PointerEvent) => {
    const p = at(e)
    const c = chips.find((q) => Math.hypot(q.x - p[0], q.y - p[1]) < q.r + 4), b = buttons.find((q) => inBox(q, p))
    if (c) chip = c.v
    else if (b) ({ clear, again, spin })[b.id as 'clear']()
    else {
      const nums = table.at(...p)
      if (!nums) return
      if (e.button === 2 || e.shiftKey) {
        // take a bet back
        const i = bets.findIndex((q) => keyOf(q.nums) === keyOf(nums))
        if (i >= 0 && !wheel.spinning && result < 0) bank += bets.splice(i, 1)[0].amount
      } else put(nums, chip)
    }
  }
  const menu = (e: Event) => e.preventDefault()
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerleave', leave)
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('contextmenu', menu)
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  const text = (s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', weight = 400) => {
    g.font = `${weight} ${size}px ${font}`
    g.textAlign = align
    g.textBaseline = 'middle'
    g.fillStyle = color
    g.fillText(s, x, y)
  }
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, (now - last) / 1000), dpr = dprNow()
    last = now
    time += dt
    wheel.step(dt)
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    wheel.draw(g, W * 0.212, H * 0.5, Math.min(W * 0.196, H * 0.44))
    table.draw(g, bets, over, result, 0.5 + 0.5 * Math.cos(time * 4))
    const x = W * 0.43 + (W * 0.55) / 14, right = W * 0.98, fs = Math.max(11, Math.min(14, W * 0.0095))
    // what came before, newest first
    came.forEach((n, i) => text(String(n), x + i * fs * 2.3 + fs, H * 0.09, i ? fs : fs * 1.5, i ? tone(shadeColor(shadeOf(n)), 1) : inkOf(shadeOf(n)), 'center', 400))
    // the line above the table
    const cover = over ? `${nameOf(over)} · pays ${paysOf(over)} to 1` : ''
    const line = wheel.spinning ? 'no more bets…' : result >= 0 ? `${result} ${shadeOf(result) === 'green' ? '' : shadeOf(result)} · ${staked ? (back ? `you get ${back}` : 'nothing this time') : 'no bets'}` : cover || 'put chips on the table (on a line = both fields), then spin'
    text(line, x, H * 0.17, fs * 1.15, result >= 0 && back > staked ? ROULETTE.win : '#ededed', 'left', 400)
    text(`${bank} play chips${total() && result < 0 ? ` · ${total()} on the table` : ''}`, right, H * 0.17, fs, '#7c7c7c', 'right')
    for (const c of chips) drawChip(g, c.x, c.y, c.r, c.v, font, c.v > bank ? 0.3 : 1, c.v === chip)
    for (const b of buttons) {
      const off = wheel.spinning || (b.id === 'clear' && (!bets.length || result >= 0)) || (b.id === 'again' && !before.length), main = b.id === 'spin' && !off, hot = !off && inBox(b, point)
      g.fillStyle = main ? '#ededed' : hot ? '#1c1c1c' : '#000'
      g.fillRect(b.x, b.y, b.w, b.h)
      g.strokeStyle = off ? '#262626' : '#3a3a3a'
      g.lineWidth = 1
      g.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1)
      text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, fs, main ? '#000' : off ? '#4a4a4a' : '#ededed', 'center', 400)
    }
  }
  raf = requestAnimationFrame(frame)
  if (import.meta.env.DEV) (window as unknown as { __roulette?: unknown }).__roulette = { wheel, table, put, state: () => ({ bank, bets, result, back, staked, spinning: wheel.spinning }), spinTo: (number: number, seed = 1) => { fresh(); over = null; before = bets.map((b) => ({ ...b })); staked = total(); wheel.spin({ seed, number }) } }
  return {
    stop() {
      cancelAnimationFrame(raf)
      ro.disconnect()
      wheel.sound.close()
      canvas.style.cursor = ''
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerleave', leave)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('contextmenu', menu)
    },
    spin,
  }
}
