// AVIATOR — the plane, its line and the big number, in the quiet look of the game tables
// (thin grey lines, the faded card colours); the plane itself is a "living letters" picture.
// The plane is turned into letters ONCE and then moved and tilted as a whole, so its letters
// never jump; only the propeller and a few flashing letters change.
// AviatorSky.draw() only needs the phase and its age, so somebody who comes later sees the same.
// Rules: src/games/aviator.ts.

import { applyFinal } from '../tune'
import { ShapeAscii } from '../shapeAscii'
import { CARDS, fadeHex } from './cards'
import { MAX_X, multAt, payOf, pickEnd, showX, timeOf } from '../../games/aviator'

export const AVIATOR = {
  // colours
  plane: '#ff2b2b',
  band: '#f2f2ff',
  glass: '#8fd0ff',
  line: '#ff2b2b',
  gold: '#f2c94c',
  // the plane
  size: 0.27, // length, part of the picture's width
  tilt: 0.5, // how much it follows the slope of the line
  bob: 0.02, // floating up and down, part of the height
  prop: 26, // propeller speed
  flash: 5, // flashing letters at the same time
  glow: 5, // px
  // the line
  climb: 1.7, // 1 = straight, more = starts flat
  lineBright: 0.9,
  field: 0.45, // letters under the line
  wind: 60, // how fast they pass (px / s)
  // letters
  letters: ' .:;-~=+*oe/\\|()<>^_',
  fontSize: 5,
  contrast: 1.4,
  mix: 0.55, // how different the letters inside the plane are (0 = all the same)
  // the number
  number: 0.17, // part of the height
  dots: 0.35, // the passing dots at the edges
}
applyFinal(AVIATOR, 'aviator')

type Ctx = CanvasRenderingContext2D
export type SkyState = {
  phase: 'bet' | 'fly' | 'gone'
  /** seconds since the phase started */
  t: number
  /** where it flew away (only known in 'gone') */
  end: number
  /** who took the money at which number */
  marks: { name: string; x: number; me?: boolean }[]
  /** how long the betting phase takes (s) */
  wait: number
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0)
/** the colour k times as bright (above 1 = towards white) */
const tone = (hex: string, k: number, a = 1) => `rgba(${rgb(hex).map((v) => Math.round(k <= 1 ? v * k : v + (255 - v) * Math.min(1, k - 1))).join()},${a})`
const dprNow = () => window.devicePixelRatio || 1
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

// ---- the plane: nose to the right, unit = half its length, y down
const BODY = new Path2D('M.84 -.17 C.55 -.24 .2 -.25 -.1 -.2 C-.5 -.14 -.8 -.09 -1 -.05 L-1 .03 C-.6 .15 -.1 .23 .3 .22 C.6 .21 .76 .18 .84 .14 Z')
const NOSE = new Path2D('M.84 -.17 C.74 -.2 .66 -.215 .58 -.225 L.58 .205 C.68 .195 .78 .17 .84 .14 Z')
const SPIN = new Path2D('M.86 -.1 Q1.03 -.02 .86 .07 Z')
const GLASS = new Path2D('M-.1 -.2 C-.02 -.42 .28 -.43 .42 -.235 C.25 -.25 .1 -.235 -.1 -.2 Z')
const FIN = new Path2D('M-.62 -.11 C-.76 -.2 -.84 -.44 -.92 -.5 L-1.08 -.5 L-1 -.04 Z')
const TAIL = new Path2D('M-.7 -.02 L-1.02 .1 L-1.18 .1 L-.98 -.03 Z')
const WING = new Path2D('M.4 .08 L-.02 .09 L-.5 .46 L-.24 .48 Z')
const PROP_X = 0.9
/** the picture reaches this far (units) */
const LEFT = 1.3, RIGHT = 1.15, UP = 0.6, DOWN = 0.62

type Cell = { x: number; y: number; ch: string; color: string }
type Plane = { cv: HTMLCanvasElement; cells: Cell[]; s: number; k: number }

function paintPlane(g: Ctx) {
  const A = AVIATOR
  const part = (p: Path2D, hex: string, y0: number, y1: number, k = 1) => {
    // lit from above; a black frame keeps the parts apart, a thin bright edge draws them
    const light = g.createLinearGradient(0, y0, 0, y1)
    light.addColorStop(0, tone(hex, 1.35 * k))
    light.addColorStop(0.45, tone(hex, 0.85 * k))
    light.addColorStop(1, tone(hex, 0.42 * k))
    g.strokeStyle = '#000'
    g.lineWidth = 0.09
    g.stroke(p)
    g.fillStyle = light
    g.fill(p)
    g.strokeStyle = tone(hex, 1.3 * k)
    g.lineWidth = 0.022
    g.stroke(p)
  }
  g.lineJoin = 'round'
  // wheels
  for (const x of [0.46, -0.86]) {
    const big = x > 0, y = big ? 0.44 : 0.16, r = big ? 0.085 : 0.045
    g.strokeStyle = tone(A.band, 0.8)
    g.lineWidth = 0.035
    g.beginPath()
    g.moveTo(x - 0.05, big ? 0.18 : 0.04)
    g.lineTo(x, y)
    g.stroke()
    g.fillStyle = tone(A.band, 0.75)
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
  }
  part(FIN, A.plane, -0.5, -0.05)
  part(BODY, A.plane, -0.24, 0.22)
  part(NOSE, A.band, -0.22, 0.2, 0.9)
  part(SPIN, A.plane, -0.1, 0.07)
  part(GLASS, A.glass, -0.42, -0.2)
  part(TAIL, A.plane, -0.03, 0.1, 1.1)
  part(WING, A.plane, 0.05, 0.62, 1.15)
}

/** the plane as letters, `s` = px of half its length */
function makePlane(s: number, font: string): Plane {
  const A = AVIATOR, f = A.fontSize, cw = f * 0.62, lh = f, sx = 4, sy = 6
  const cols = Math.ceil(((LEFT + RIGHT) * s) / cw), rows = Math.ceil(((UP + DOWN) * s) / lh)
  const h = document.createElement('canvas')
  h.width = cols * sx
  h.height = rows * sy
  const hg = h.getContext('2d', { willReadFrequently: true })!
  hg.setTransform((sx / cw) * s, 0, 0, (sy / lh) * s, (LEFT * s * sx) / cw, (UP * s * sy) / lh)
  paintPlane(hg)
  const d = hg.getImageData(0, 0, h.width, h.height).data
  const shape = new ShapeAscii(font, f, cw, lh, { chars: A.letters, sub: [sx, sy], contrast: A.contrast, minInk: 0.12 })
  const cells: Cell[] = [], v = new Float32Array(6)
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      v.fill(0)
      let R = 0, G = 0, B = 0, sum = 0
      for (let y = 0; y < sy; y++)
        for (let x = 0; x < sx; x++) {
          const i = ((r * sy + y) * h.width + c * sx + x) * 4, a = d[i + 3] / 255
          const ink = (Math.max(d[i], d[i + 1], d[i + 2]) / 255) * a
          v[Math.floor(y / 2) * 2 + (x < 2 ? 0 : 1)] += ink / 4
          R += d[i] * ink
          G += d[i + 1] * ink
          B += d[i + 2] * ink
          sum += ink
        }
      if (sum < 1) continue
      // inside a part all cells are the same: a little chance makes them different letters
      const lo = Math.min(...v), k = 1 - A.mix * Math.random()
      if (lo > 0.25) for (let q = 0; q < 6; q++) v[q] *= k
      const ch = shape.letter(v)
      if (ch === ' ') continue
      // small letters are thin: a bit more light, so that the colour stays strong
      const col = [R, G, B].map((q) => Math.round(Math.min(255, (q / sum) * 1.12 + 10)))
      cells.push({ x: (c + 0.5) * cw - LEFT * s, y: (r + 0.5) * lh - UP * s, ch, color: `rgb(${col.join()})` })
    }
  // one ready picture (twice as fine, because it gets tilted)
  const k = dprNow() * 2, cv = document.createElement('canvas')
  cv.width = Math.ceil((LEFT + RIGHT) * s * k)
  cv.height = Math.ceil((UP + DOWN) * s * k)
  const g = cv.getContext('2d')!
  g.setTransform(k, 0, 0, k, LEFT * s * k, UP * s * k)
  // the solid dark body: nothing shines through
  g.save()
  g.scale(s, s)
  g.fillStyle = g.strokeStyle = '#000'
  g.lineWidth = 0.05
  for (const p of [FIN, BODY, SPIN, GLASS, TAIL, WING]) {
    g.fill(p)
    g.stroke(p)
  }
  g.restore()
  g.font = `400 ${f}px ${font}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const c of cells) {
    g.fillStyle = c.color
    g.fillText(c.ch, c.x, c.y)
  }
  return { cv, cells, s, k }
}

export class AviatorSky {
  private plane: Plane | null = null
  private planeKey = ''
  private tile: HTMLCanvasElement | null = null
  private tileKey = ''
  private time = 0
  private flashes: { i: number; age: number; life: number }[] = []
  private font: string

  constructor(font: string) {
    this.font = font
  }

  /** letters that fill the space under the line */
  private field(): HTMLCanvasElement {
    const A = AVIATOR, dpr = dprNow(), key = [A.letters, A.fontSize, A.line, dpr, document.fonts?.status].join('|')
    if (this.tile && this.tileKey === key) return this.tile
    this.tileKey = key
    const f = A.fontSize, cw = f * 0.62 * 1.5, lh = f * 1.5, cols = 64, rows = 40, c = document.createElement('canvas'), set = [...A.letters.trim()]
    c.width = Math.round(cols * cw * dpr)
    c.height = Math.round(rows * lh * dpr)
    const g = c.getContext('2d')!
    g.scale(c.width / (cols * cw), c.height / (rows * lh))
    g.font = `400 ${f}px ${this.font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        g.fillStyle = tone(A.line, 0.35 + Math.random() * 0.75)
        g.fillText(set[Math.floor(Math.random() * set.length)], (x + 0.5) * cw, (y + 0.5) * lh)
      }
    return (this.tile = c)
  }

  private drawPlane(g: Ctx, x: number, y: number, tilt: number, s: number, dt: number, speed: number) {
    const A = AVIATOR
    const key = [Math.round(s), A.plane, A.band, A.glass, A.letters, A.fontSize, A.contrast, A.mix, dprNow(), document.fonts?.status].join('|')
    if (!this.plane || this.planeKey !== key) {
      this.plane = makePlane(Math.round(s), this.font)
      this.planeKey = key
      this.flashes = []
    }
    const p = this.plane, w = p.cv.width / p.k, h = p.cv.height / p.k
    g.save()
    g.translate(x, y)
    g.rotate(tilt)
    g.shadowColor = tone(A.plane, 1, 0.8)
    g.shadowBlur = A.glow * dprNow()
    g.drawImage(p.cv, -LEFT * p.s, -UP * p.s, w, h)
    g.shadowBlur = 0
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    // a few letters flash now and then
    while (this.flashes.length < A.flash && p.cells.length) this.flashes.push({ i: Math.floor(Math.random() * p.cells.length), age: -Math.random(), life: 0.5 + Math.random() * 0.7 })
    g.font = `700 ${A.fontSize + 0.5}px ${this.font}`
    g.fillStyle = '#fff'
    for (const q of this.flashes) {
      q.age += dt
      const c = p.cells[q.i]
      if (q.age <= 0 || !c) continue
      g.globalAlpha = Math.sin(Math.PI * clamp(q.age / q.life))
      g.fillText(c.ch, c.x, c.y)
    }
    this.flashes = this.flashes.filter((q) => q.age < q.life && q.i < p.cells.length).slice(0, A.flash)
    // the propeller: two blades seen from the side, they get long and short as they turn
    g.font = `400 ${A.fontSize}px ${this.font}`
    const R = p.s * 0.36, lh = A.fontSize * 0.9
    for (let blade = 0; blade < 3; blade++) {
      const a = this.time * A.prop * speed + (blade * Math.PI) / 3, len = Math.cos(a) * R, near = Math.sin(a)
      g.fillStyle = tone(A.band, 1)
      g.globalAlpha = 0.35 + 0.35 * Math.abs(near)
      const n = Math.max(1, Math.round(Math.abs(len) / lh))
      for (let i = -n; i <= n; i++) g.fillText(Math.abs(i) === n ? "'" : '|', PROP_X * p.s + near * 1.6, (i / n) * len - 0.015 * p.s)
    }
    g.restore()
  }

  draw(g: Ctx, w: number, h: number, st: SkyState, dt: number) {
    const A = AVIATOR
    this.time += dt
    const flying = st.phase === 'fly', gone = st.phase === 'gone'
    const T = flying ? st.t : gone ? timeOf(st.end) : 0
    const s = (Math.min(w, h * 2.2) * A.size) / 2
    const x0 = 14, y0 = h - 18
    // it leaves the ground, climbs to its place on the right and then stays there, floating
    const go = 1 - Math.exp(-T / 3.2)
    const reach = Math.max(80, w - x0 - s * 1.5), rise = Math.max(40, y0 - s * 0.9 - h * 0.08)
    const ex = x0 + s * 1.3 + (reach - s * 1.3) * go
    const ey = y0 - s * 0.5 * (1 - go) - rise * Math.pow(go, 1.35) + Math.sin(T * 1.3) * A.bob * h * go
    const at = (u: number): [number, number] => [x0 + (ex - x0) * u, y0 + (ey - y0) * Math.pow(u, A.climb)]

    // edges: thin grey lines, dots pass by (time below, height at the left)
    g.strokeStyle = '#262626'
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(x0 + 0.5, 4)
    g.lineTo(x0 + 0.5, y0 + 0.5)
    g.lineTo(w - 4, y0 + 0.5)
    g.stroke()
    g.fillStyle = `rgba(237,237,237,${A.dots})`
    const step = 64, off = (T * 34) % step
    for (let x = x0 + step - off; x < w - 4; x += step) if (x > x0 + 4) g.fillRect(x, y0 + 8, 2, 2)
    for (let y = y0 - step + off; y > 4; y -= step) if (y < y0 - 4) g.fillRect(x0 - 8, y, 2, 2)

    // the line and the letters under it; when the plane is gone they fade
    const fade = gone ? clamp(1 - st.t / 0.9) : 1
    if (st.phase !== 'bet' && fade > 0 && T + st.t > 0) {
      const path = new Path2D()
      for (let i = 0; i <= 48; i++) path.lineTo(...at(i / 48))
      const under = new Path2D(path)
      under.lineTo(ex, y0)
      under.lineTo(x0, y0)
      under.closePath()
      const tile = this.field(), pat = g.createPattern(tile, 'repeat')
      if (pat && A.field > 0) {
        const dpr = dprNow()
        pat.setTransform(new DOMMatrix().translate(-((T * A.wind) % (tile.width / dpr)), y0).scale(1 / dpr))
        g.globalAlpha = A.field * fade
        g.fillStyle = pat
        g.fill(under)
      }
      g.globalAlpha = fade
      g.strokeStyle = tone(fadeHex(A.line), A.lineBright)
      g.lineWidth = CARDS.neon.lineWidth
      g.stroke(path)
      g.globalAlpha = 1
    }

    // the plane
    const slope = Math.atan2((A.climb * (y0 - ey)) / Math.max(1, ex - x0), 1) * A.tilt * clamp(T / 1.5)
    if (gone) {
      const q = st.t, far = w * (0.5 * q + 1.6 * q * q)
      if (far < w * 1.3) this.drawPlane(g, ex + far, ey - far * 0.42, -slope - Math.min(0.2, q * 0.5), s, dt, 1.4)
    } else this.drawPlane(g, ex, ey, -slope, s, dt, flying ? 1 : 0.35)

    // (in front of the plane: who just left is right behind it)
    if (st.phase !== 'bet' && fade > 0) {
      g.globalAlpha = fade
      // who is out already
      g.font = `400 11px ${this.font}`
      g.textAlign = 'center'
      g.textBaseline = 'alphabetic'
      let lastX = 1e9, up = 0
      for (const m of [...st.marks].sort((a, b) => b.x - a.x)) {
        const [mx, my] = at(clamp(T > 0 ? timeOf(m.x) / T : 0))
        up = lastX - mx < 84 ? up + 1 : 0
        lastX = mx
        g.fillStyle = m.me ? A.gold : '#ededed'
        g.beginPath()
        g.arc(mx, my, 2.5, 0, 7)
        g.fill()
        g.fillText(`${m.name} ${showX(m.x)}`, Math.max(mx, x0 + 50), my - 9 - up * 14)
      }
      g.globalAlpha = 1
    }

    // the number
    const cx = w * 0.44, cy = h * 0.36, big = Math.min(h * A.number, w * 0.14)
    const write = (text: string, y: number, size: number, color: string, weight = 400) => {
      g.font = `${weight} ${size}px ${this.font}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.lineJoin = 'round'
      g.strokeStyle = '#000'
      g.lineWidth = size * 0.14
      g.strokeText(text, cx, y)
      g.fillStyle = color
      g.fillText(text, cx, y)
    }
    if (st.phase === 'bet') {
      const left = clamp(1 - st.t / st.wait), bw = Math.min(220, w * 0.4)
      write(String(Math.ceil(left * st.wait)), cy, big * 0.7, '#ededed', 300)
      g.fillStyle = '#262626'
      g.fillRect(cx - bw / 2, cy + big * 0.62, bw, 2)
      g.fillStyle = '#ededed'
      g.fillRect(cx - (bw / 2) * left, cy + big * 0.62, bw * left, 2)
    } else {
      const x = gone ? st.end : multAt(T), top = x >= MAX_X
      write(showX(x), cy, big, top ? A.gold : gone ? fadeHex(A.line) : '#ffffff', 300)
      if (gone) write(top ? 'the top!' : 'flew away', cy + big * 0.78, Math.max(12, big * 0.17), '#9a9a9a')
    }
  }
}

/** the colour of an old number in the list */
export const cameColor = (x: number) => (x >= 10 ? AVIATOR.gold : x >= 2 ? '#ededed' : '#7c7c7c')

const WAIT = 5, GONE = 3
/** studio: play alone with play chips, three pretend friends take their money now and then */
export function startAviator(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!, font = getComputedStyle(canvas).fontFamily || 'monospace', sky = new AviatorSky(font)
  let W = 0, H = 0, raf = 0, last = performance.now()
  let phase: SkyState['phase'] = 'bet', since = performance.now(), end = pickEnd()
  let bank = 200, bet = 0, out = 0, came: number[] = []
  let friends: { name: string; at: number }[] = []
  const BET = 10
  const deal = () => (friends = ['ada', 'can', 'ece'].map((name) => ({ name, at: 1.1 + Math.pow(Math.random(), 2) * 5 })))
  deal()
  const go = (p: SkyState['phase'], now: number) => {
    phase = p
    since = now
  }
  const press = () => {
    if (phase === 'bet') {
      if (bank < BET && !bet) bank = 200
      bank += bet ? BET : -BET
      bet = bet ? 0 : BET
    } else if (phase === 'fly' && bet && !out) {
      const x = multAt((performance.now() - since) / 1000)
      if (x >= end) return
      out = x
      bank += payOf(bet, x)
    }
  }
  const button = () => ({ x: W / 2 - 110, y: H - 62, w: 220, h: 42 })
  const over = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect(), x = ((e.clientX - r.left) * W) / r.width, y = ((e.clientY - r.top) * H) / r.height, b = button()
    return x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h
  }
  const down = (e: PointerEvent) => over(e) && press()
  const move = (e: PointerEvent) => (canvas.style.cursor = over(e) ? 'pointer' : '')
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, (now - last) / 1000), dpr = dprNow()
    last = now
    W = canvas.clientWidth
    H = canvas.clientHeight
    if (!W || !H) return
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr)
      canvas.height = Math.round(H * dpr)
    }
    const age = (now - since) / 1000
    if (phase === 'bet' && age >= WAIT) go('fly', now)
    else if (phase === 'fly' && age >= timeOf(end)) {
      if (end >= MAX_X && bet && !out) bank += payOf(bet, (out = MAX_X))
      came = [end, ...came].slice(0, 14)
      go('gone', now)
    } else if (phase === 'gone' && age >= GONE) {
      bet = out = 0
      end = pickEnd()
      deal()
      go('bet', now)
    }
    const t = Math.max(0, (now - since) / 1000), x = phase === 'fly' ? multAt(t) : end
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    const marks: SkyState['marks'] = phase === 'bet' ? [] : friends.filter((f) => f.at <= x && f.at < end).map((f) => ({ name: f.name, x: f.at }))
    if (out && phase !== 'bet') marks.push({ name: 'you', x: out, me: true })
    // the picture has its own frame: the plane disappears at its edge
    const box = { x: W * 0.04, y: 52, w: W * 0.92, h: H - 52 - 84 }
    g.save()
    g.beginPath()
    g.rect(box.x, box.y, box.w, box.h)
    g.clip()
    g.translate(box.x, box.y)
    sky.draw(g, box.w, box.h, { phase, t, end, marks, wait: WAIT }, dt)
    g.restore()
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.font = `400 13px ${font}`
    came.forEach((n, i) => {
      g.fillStyle = cameColor(n)
      g.fillText(showX(n), box.x + 14 + i * 66, 28)
    })
    g.textAlign = 'right'
    g.fillStyle = '#7c7c7c'
    g.fillText(`${bank} play chips`, box.x + box.w, 28)
    const b = button(), take = phase === 'fly' && bet > 0 && !out
    const label = phase === 'bet' ? (bet ? `bet ${bet} · take back` : `bet ${BET}`) : take ? `take ${payOf(bet, x)}` : out ? `+${payOf(bet, out) - bet}` : bet ? `-${bet}` : 'wait'
    const main = take || (phase === 'bet' && !bet)
    g.fillStyle = take ? AVIATOR.gold : main ? '#ededed' : '#000'
    g.fillRect(b.x, b.y, b.w, b.h)
    g.strokeStyle = '#3a3a3a'
    g.lineWidth = 1
    g.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1)
    g.fillStyle = main ? '#000' : out ? AVIATOR.gold : '#9a9a9a'
    g.textAlign = 'center'
    g.font = `400 15px ${font}`
    g.fillText(label, b.x + b.w / 2, b.y + b.h / 2 + 1)
  }
  raf = requestAnimationFrame(frame)
  /** start a flight now that ends at `x` (to look at it) */
  const fly = (x: number) => {
    end = x
    go('fly', performance.now())
  }
  if (import.meta.env.DEV) (window as unknown as { __aviator?: unknown }).__aviator = { press, fly, jump: (s: number) => (since -= s * 1000), state: () => ({ phase, end, bet, out, bank }) }
  return {
    stop() {
      cancelAnimationFrame(raf)
      canvas.style.cursor = ''
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
    },
    long: () => fly(MAX_X),
  }
}
