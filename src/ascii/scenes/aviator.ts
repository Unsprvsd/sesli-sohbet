// AVIATOR — the plane, its line and the big number, in the quiet look of the game tables.
// The plane is drawn EXACTLY like our seagulls (user, 2026-12-30; a big red detailed one was
// rejected): a small white silhouette from the side on a hidden canvas -> letters by brightness, one grey.
// Letters, letter size and grey are read from the seagull settings, so they always match.
// AviatorSky.draw() only needs the phase and its age, so somebody who comes later sees the same.
// Rules: src/games/aviator.ts.

import { applyFinal } from '../tune'
import { SETTINGS as GULL } from '../../seagull/settings'
import { toAscii } from '../../seagull/engine'
import { CARDS, fadeHex } from './cards'
import { MAX_X, multAt, payOf, pickEnd, showX, timeOf } from '../../games/aviator'

export const AVIATOR = {
  // the plane (colour, letters and letter size = the seagulls)
  size: 0.085, // length, part of the picture's width (a gull: 0.059 of the screen)
  tilt: 0.25, // how much it follows the slope of the line
  bob: 0.02, // floating up and down, part of the height
  prop: 17, // propeller speed
  // the line
  line: '#5c5c5c',
  climb: 1.7, // 1 = straight, more = starts flat
  field: 0.16, // letters under the line
  wind: 60, // how fast they pass (px / s)
  // the number
  gone: '#ff2b2b', // flew away
  gold: '#f2c94c', // my win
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

// ---- the plane exactly from the side (user), nose to the right; unit = half its length, y down
const BODY = new Path2D('M.88 -.15 C.6 -.23 .2 -.25 -.1 -.2 C-.5 -.14 -.8 -.1 -1 -.07 L-1 .03 C-.6 .15 -.1 .23 .3 .22 C.6 .21 .8 .18 .88 .13 Z')
const SPIN = new Path2D('M.87 -.1 Q1.04 -.01 .87 .08 Z')
const GLASS = new Path2D('M-.12 -.18 C-.04 -.44 .28 -.45 .44 -.2 Z')
const FIN = new Path2D('M-.6 -.1 C-.76 -.2 -.84 -.46 -.9 -.54 L-1.1 -.54 L-1 0 Z')
const WING = new Path2D('M.44 .06 C.46 .1 .42 .14 .36 .14 L-.2 .14 C-.26 .12 -.24 .07 -.16 .06 Z')
const TAIL = new Path2D('M-.74 -.07 L-1.14 -.07 L-1.14 .01 L-.78 .01 Z')

/** the silhouette at the current transform (origin = its middle) */
function paintPlane(g: Ctx, turn: number) {
  const white = (p: Path2D, v = 255) => {
    g.fillStyle = `rgb(${v},${v},${v})`
    g.fill(p)
  }
  /** a dark gap around a part that lies on the body */
  const over = (p: Path2D) => {
    g.strokeStyle = '#000'
    g.lineWidth = 0.09
    g.stroke(p)
    white(p)
  }
  // wheel
  g.strokeStyle = g.fillStyle = '#fff'
  g.lineWidth = 0.06
  g.beginPath()
  g.moveTo(0.4, 0.15)
  g.lineTo(0.46, 0.4)
  g.stroke()
  g.beginPath()
  g.arc(0.47, 0.42, 0.09, 0, 7)
  g.fill()
  white(FIN)
  white(GLASS, 170)
  white(BODY)
  white(SPIN)
  over(WING)
  over(TAIL)
  // the propeller from the side: one blade that gets long and short
  const len = 0.1 + 0.34 * Math.abs(Math.cos(turn))
  g.fillRect(0.95, -0.01 - len, 0.06, len * 2)
}

export class AviatorSky {
  private hidden = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  private tile: HTMLCanvasElement | null = null
  private tileKey = ''
  private time = 0
  private font: string

  constructor(font: string) {
    this.font = font
  }

  /** letters that fill the space under the line */
  private field(): HTMLCanvasElement {
    const A = AVIATOR, dpr = dprNow(), R = GULL.render, key = [R.ramp, R.fontSize, A.line, dpr, document.fonts?.status].join('|')
    if (this.tile && this.tileKey === key) return this.tile
    this.tileKey = key
    const f = R.fontSize, cw = f * 0.62 * 1.5, lh = f * 1.5, cols = 64, rows = 40, c = document.createElement('canvas'), set = [...R.ramp.trim()]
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

  private drawPlane(g: Ctx, x: number, y: number, pitch: number, span: number, speed: number) {
    const A = AVIATOR, R = GULL.render
    g.save()
    g.font = `${R.fontSize}px ${this.font}`
    g.textAlign = 'left'
    g.textBaseline = 'top'
    const cw = g.measureText('M').width || 3, lh = Math.round(R.fontSize * R.lineHeight)
    const s = span / 2, c0 = Math.floor((x - span * 0.62) / cw), r0 = Math.floor((y - span * 0.62) / lh)
    const cols = Math.ceil((span * 1.24) / cw) + 1, rows = Math.ceil((span * 1.24) / lh) + 1
    // one hidden pixel = one letter, on a letter grid that stands still (as the gulls)
    const o = this.hidden
    if (o.canvas.width !== cols || o.canvas.height !== rows) {
      o.canvas.width = cols
      o.canvas.height = rows
    }
    o.setTransform(1, 0, 0, 1, 0, 0)
    o.fillStyle = '#000'
    o.fillRect(0, 0, cols, rows)
    o.setTransform(s / cw, 0, 0, s / lh, x / cw - c0, y / lh - r0)
    o.rotate(-pitch)
    paintPlane(o, this.time * A.prop * speed)
    const lines = toAscii(o, 0, 0, cols, rows)
    // black behind it, so that the letters under the line do not show through
    g.fillStyle = '#000'
    lines.forEach((l, i) => {
      const a = l.length - l.trimStart().length, b = l.trimEnd().length
      if (b > a) g.fillRect((c0 + a) * cw, (r0 + i) * lh, (b - a) * cw, lh)
    })
    g.fillStyle = R.color
    lines.forEach((l, i) => l.trim() && g.fillText(l, c0 * cw, (r0 + i) * lh))
    g.restore()
  }

  draw(g: Ctx, w: number, h: number, st: SkyState, dt: number) {
    const A = AVIATOR
    this.time += dt
    const flying = st.phase === 'fly', gone = st.phase === 'gone'
    const T = flying ? st.t : gone ? timeOf(st.end) : 0
    const span = Math.max(56, w * A.size), s = span / 2
    const x0 = 14, y0 = h - 18
    // it leaves the ground, climbs to its place on the right and then stays there, floating
    const go = 1 - Math.exp(-T / 3.2)
    const reach = Math.max(80, w - x0 - s * 1.5), rise = Math.max(40, y0 - s * 0.9 - h * 0.08)
    const ex = x0 + s * 1.3 + (reach - s * 1.3) * go
    const ey = y0 - s * 0.5 * (1 - go) - rise * Math.pow(go, 1.35) + Math.sin(T * 1.3) * A.bob * h * go

    const slope = Math.atan2((A.climb * (y0 - ey)) / Math.max(1, ex - x0), 1) * A.tilt * clamp(T / 1.5)
    // the line comes out of the tail
    const tx = ex - s * 1.08, ty = ey + Math.sin(slope) * s * 1.08
    const at = (u: number): [number, number] => [x0 + (tx - x0) * u, y0 + (ty - y0) * Math.pow(u, A.climb)]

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
      under.lineTo(tx, y0)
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
      g.strokeStyle = A.line
      g.lineWidth = CARDS.neon.lineWidth
      g.stroke(path)
      g.globalAlpha = 1
    }

    // the plane
    if (gone) {
      const q = st.t, far = w * (0.5 * q + 1.6 * q * q)
      if (far < w * 1.3) this.drawPlane(g, ex + far, ey - far * 0.42, slope + Math.min(0.2, q * 0.5), span, 1.4)
    } else this.drawPlane(g, ex, ey, slope, span, flying ? 1 : 0.35)

    // (in front of the plane: who just left is right behind it)
    if (st.phase !== 'bet' && fade > 0) {
      g.globalAlpha = fade
      // who is out already
      g.font = `400 11px ${this.font}`
      g.textAlign = 'center'
      g.textBaseline = 'alphabetic'
      let lastX = 1e9, lastY = 1e9
      for (const m of [...st.marks].sort((a, b) => b.x - a.x)) {
        const [mx, my] = at(clamp(T > 0 ? timeOf(m.x) / T : 0))
        // names close to each other go on top of each other
        lastY = lastX - mx < 90 ? Math.min(my - 9, lastY - 13) : my - 9
        lastX = mx
        g.fillStyle = m.me ? A.gold : '#ededed'
        g.beginPath()
        g.arc(mx, my, 2.5, 0, 7)
        g.fill()
        g.fillText(`${m.name} ${showX(m.x)}`, Math.max(mx, x0 + 50), lastY)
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
      write(showX(x), cy, big, top ? A.gold : gone ? fadeHex(A.gone) : '#ffffff', 300)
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
