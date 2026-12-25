// LUDO BOARD — the board and the pawns of Kızma Birader in the "living letters" style:
// small light letters, every letter its own colour by the light, soft glow, dark solid bodies.
// The squares are painted once onto a picture, every pawn colour is one picture too; only
// the moving things are drawn each frame. Rules: src/games/kizma.ts.

import { applyFinal } from '../tune'
import { FLY_MS, HOME, PAWNS, RING, STEP_MS, act, emptyState, running, setSeats, tick } from '../../games/kizma'

export const LUDO = {
  colorA: '#ff4b45',
  colorB: '#3f97ff',
  colorC: '#ffc928',
  colorD: '#46d966',
  line: '#b9c4d6', // normal squares
  fontSize: 5,
  square: 0.4, // radius, part of a cell
  squareBright: 0.75,
  fill: '.:-~=', // inside the squares
  fillBright: 0.4,
  pawnSize: 1,
  pawnLetters: ':;=+*oe',
  shade: 0.75, // how dark the side away from the light is
  glow: 1,
  glowSize: 5,
  hop: 0.35, // how high a pawn hops, part of a cell
  twinkle: 1,
}
applyFinal(LUDO, 'ludo')

type Ctx = CanvasRenderingContext2D
type P = [number, number]
const CELLS = 11.6
const EDGE = 0.8

const mixTo = (hex: string, k: number, alpha = 1) => {
  // k 0..1 = black -> the colour, 1..2 = the colour -> white
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0)
  return `rgba(${c.map((v) => Math.round(k <= 1 ? v * k : v + (255 - v) * Math.min(1, k - 1))).join()},${alpha})`
}
const hash = (a: number, b: number) => {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return h - Math.floor(h)
}
export const colorOf = (c: number) => [LUDO.colorA, LUDO.colorB, LUDO.colorC, LUDO.colorD][c]

// ---------------------------------------------------------------- places (cells 0..10)
const turnRight = ([x, y]: P, times: number): P => (times % 4 ? turnRight([10 - y, x], (times % 4) - 1) : [x, y])
const ARM: P[] = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 3], [4, 2], [4, 1], [4, 0], [5, 0]]
const ringPlace = (i: number): P => turnRight(ARM[i % 10], Math.floor(i / 10))
const HOMES: P[] = [[0.35, 0.35], [1.65, 0.35], [0.35, 1.65], [1.65, 1.65]]
/** where pawn i of a colour stands (before the board is turned to the viewer) */
function placeOf(color: number, i: number, pos: number): P {
  if (pos === HOME) return turnRight(HOMES[i], color)
  if (pos >= RING) return turnRight([pos - RING + 1, 5], color)
  return ringPlace((pos + color * 10) % RING)
}

type Side = { color: number; pawns: number[] }
type Pawn = { color: number; i: number; pos: number; path: P[]; t0: number; fly: boolean }

export class LudoBoard {
  S = 0
  /** pawns I may move now (of my colour) and where they would land */
  choices = new Map<number, number>()
  myColor = -1
  hover = -1
  /** the number in the middle */
  number = 0
  numberColor = 0
  private ctx: Ctx
  private font: string
  private pawns: Pawn[] = []
  private rot = 0
  private key = ''
  private back: HTMLCanvasElement | null = null
  private sprites: HTMLCanvasElement[] = []
  private pad = 0

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    this.font = getComputedStyle(canvas).fontFamily || 'monospace'
  }

  resize() {
    this.S = Math.min(this.canvas.clientWidth, this.canvas.clientHeight)
    const dpr = window.devicePixelRatio || 1
    this.canvas.width = this.canvas.height = Math.round(this.S * dpr)
    this.key = ''
  }

  /** the colour that sits bottom left on this screen */
  face(color: number) {
    const rot = (3 - color + 4) % 4
    if (rot !== this.rot) this.key = ''
    this.rot = rot
  }

  /** the newest places; what changed walks there (`jump` = just put them down) */
  set(sides: Side[], now: number, jump = false) {
    const next: Pawn[] = []
    let walk = 0
    const sent: Pawn[] = []
    for (const s of sides) {
      s.pawns.forEach((pos, i) => {
        const old = this.pawns.find((p) => p.color === s.color && p.i === i)
        if (old && old.pos === pos) return void next.push(old)
        const p: Pawn = { color: s.color, i, pos, path: [placeOf(s.color, i, pos)], t0: now, fly: false }
        next.push(p)
        if (!old || jump) return
        if (pos === HOME || old.pos === HOME || pos < old.pos) {
          p.path = [placeOf(s.color, i, old.pos), p.path[0]]
          p.fly = true
          if (pos === HOME) sent.push(p)
          else walk = Math.max(walk, FLY_MS)
        } else {
          p.path = Array.from({ length: pos - old.pos + 1 }, (_, k) => placeOf(s.color, i, old.pos + k))
          walk = Math.max(walk, (pos - old.pos) * STEP_MS)
        }
      })
    }
    // the pawn that was hit waits until the other one arrives
    for (const p of sent) p.t0 = now + walk
    this.pawns = next
  }

  private get u() {
    return this.S / CELLS
  }
  private px(p: P): P {
    const [x, y] = turnRight(p, this.rot)
    return [(x + EDGE) * this.u, (y + EDGE) * this.u]
  }
  private spot(p: Pawn, now: number): { at: P; up: number } {
    const end = this.px(p.path[p.path.length - 1])
    const n = p.path.length - 1
    const t = (now - p.t0) / (p.fly ? FLY_MS : STEP_MS)
    if (n < 1 || t >= n) return { at: end, up: 0 }
    const k = Math.max(0, Math.floor(t)), f = Math.max(0, t - k), e = f * f * (3 - 2 * f)
    const a = this.px(p.path[k]), b = this.px(p.path[k + 1])
    return { at: [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e], up: Math.sin(Math.PI * f) * (p.fly ? 1.4 : LUDO.hop) * this.u }
  }

  /** the pawn of mine under the pointer that may move (-1 = none) */
  pick(x: number, y: number): number {
    let best = -1, near = this.u * 0.62
    for (const p of this.pawns) {
      if (p.color !== this.myColor || !this.choices.has(p.i)) continue
      const [cx, cy] = this.px(p.path[p.path.length - 1])
      const d = Math.hypot(x - cx, y - (cy - this.u * 0.2))
      if (d < near) [near, best] = [d, p.i]
    }
    return best
  }

  // -------------------------------------------------------------- the pictures
  private paper(w: number, h: number): [HTMLCanvasElement, Ctx] {
    const c = document.createElement('canvas'), dpr = window.devicePixelRatio || 1
    c.width = Math.ceil(w * dpr)
    c.height = Math.ceil(h * dpr)
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    this.type(g)
    return [c, g]
  }
  private type(g: Ctx, size = LUDO.fontSize, weight = 400) {
    g.font = `${weight} ${size}px ${this.font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
  }

  /** a ring of letters, brighter towards the light (top left) */
  private ring(g: Ctx, x: number, y: number, r: number, color: string, bright: number, letter = 'o') {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / (LUDO.fontSize * 0.72)))
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2
      const light = 0.5 + 0.5 * Math.cos(a + Math.PI * 0.75)
      g.fillStyle = mixTo(color, bright * (1 - LUDO.shade * 0.6 * (1 - light)) + light * 0.25 * bright)
      g.fillText(letter, x + Math.cos(a) * r, y + Math.sin(a) * r)
    }
  }
  private square(g: Ctx, p: P, color: string | null) {
    const [x, y] = this.px(p), r = this.u * LUDO.square, f = LUDO.fontSize
    const c = color ?? LUDO.line
    g.shadowBlur = 0
    g.fillStyle = mixTo(c, color ? 0.13 : 0.06)
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
    const set = [...LUDO.fill]
    for (let j = -r + f; j <= r - f * 0.8; j += f * 0.95)
      for (let i = -r + f; i <= r - f * 0.8; i += f * 0.68) {
        const d = Math.hypot(i, j) / (r - f * 0.7)
        if (d > 1 || !set.length) continue
        // a shallow bowl: lit on the side away from the light
        const l = 0.5 + ((i + j) / r) * 0.45 + (hash(x + i, y + j) - 0.5) * 0.35
        g.fillStyle = mixTo(c, LUDO.fillBright * (color ? 1.5 : 0.8) * (0.35 + 0.65 * Math.max(0, l)))
        g.fillText(set[Math.max(0, Math.min(set.length - 1, Math.floor(l * set.length)))], x + i, y + j)
      }
    if (color) {
      g.shadowColor = color
      g.shadowBlur = LUDO.glowSize * LUDO.glow * (window.devicePixelRatio || 1)
    }
    this.ring(g, x, y, r, c, color ? 1.1 : LUDO.squareBright)
    g.shadowBlur = 0
  }

  private paintBack() {
    const [c, g] = this.paper(this.S, this.S), f = LUDO.fontSize
    // the way: small letters between the squares
    for (let i = 0; i < RING; i++) {
      const a = this.px(ringPlace(i)), b = this.px(ringPlace((i + 1) % RING))
      g.fillStyle = mixTo(LUDO.line, 0.5)
      for (const t of [0.44, 0.5, 0.56]) g.fillText(a[1] === b[1] ? '-' : ':', a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    }
    for (let i = 0; i < RING; i++) this.square(g, ringPlace(i), i % 10 ? null : colorOf(i / 10))
    for (let k = 0; k < 4; k++) {
      const color = colorOf(k)
      for (let i = 0; i < PAWNS; i++) {
        this.square(g, placeOf(k, i, RING + i), color)
        this.square(g, placeOf(k, i, HOME), color)
      }
      // a thin frame of letters round the home
      const [mx, my] = this.px(turnRight([1, 1], k)), h = this.u * 1.35
      for (let t = -h; t <= h; t += f * 0.75) {
        g.fillStyle = mixTo(color, 0.45 + 0.3 * hash(t, k))
        g.fillText('-', mx + t, my - h)
        g.fillText('-', mx + t, my + h)
      }
      for (let t = -h + f; t < h; t += f * 0.95) {
        g.fillStyle = mixTo(color, 0.45 + 0.3 * hash(t, k + 9))
        g.fillText('|', mx - h, my + t)
        g.fillText('|', mx + h, my + t)
      }
    }
    this.back = c
  }

  /** half width of a pawn at height t (0 = foot, 1 = top), in parts of its height */
  private static wide(t: number): number {
    if (t < 0 || t > 1) return 0
    const head = 0.19 ** 2 - (t - 0.8) ** 2
    const body = t < 0.1 ? 0.28 : t < 0.66 ? 0.09 + 0.17 * (1 - (t - 0.1) / 0.56) ** 1.7 : 0
    const collar = Math.abs(t - 0.6) < 0.035 ? 0.155 : 0
    return Math.max(body, collar, head > 0 ? Math.sqrt(head) : 0)
  }
  private paintPawn(color: string): HTMLCanvasElement {
    const h = this.u * 0.96 * LUDO.pawnSize, f = LUDO.fontSize
    this.pad = Math.ceil(LUDO.glowSize * 2 + 4)
    const w = h * 0.62 + this.pad * 2
    const [c, g] = this.paper(w, h + this.pad * 2)
    const mid = w / 2, foot = this.pad + h
    // solid dark body, so nothing shines through
    g.fillStyle = mixTo(color, 0.2)
    g.beginPath()
    for (let y = 0; y <= h; y++) g.rect(mid - LudoBoard.wide(y / h) * h, foot - y, LudoBoard.wide(y / h) * h * 2, 1.2)
    g.fill()
    g.shadowColor = color
    g.shadowBlur = LUDO.glowSize * LUDO.glow * (window.devicePixelRatio || 1)
    const set = [...LUDO.pawnLetters]
    for (let y = f * 0.4; y < h; y += f * 0.82) {
      const t = y / h, half = LudoBoard.wide(t) * h
      const slope = (LudoBoard.wide(t + 0.03) - LudoBoard.wide(t - 0.03)) / 0.06 // + = wider above = faces down
      const n = Math.max(1, Math.round(half / (f * 0.56)))
      for (let k = -n; k <= n; k++) {
        const x = k / n, nz = Math.sqrt(Math.max(0, 1 - x * x))
        const light = Math.max(0, -x * 0.5 - Math.max(-1, Math.min(1, slope)) * 0.45 + nz * 0.7)
        const l = Math.min(1, light + (hash(k, y) - 0.5) * 0.12)
        const edge = Math.abs(k) === n
        g.fillStyle = mixTo(color, 1 - LUDO.shade + LUDO.shade * 1.1 * l + (l > 0.8 ? (l - 0.8) * 3.2 : 0) + (edge ? 0.18 : 0))
        g.fillText(edge ? 'o' : set[Math.min(set.length - 1, Math.floor(l * set.length))] ?? 'o', mid + x * half * 0.94, foot - y)
      }
    }
    return c
  }

  draw(now: number) {
    const g = this.ctx, dpr = window.devicePixelRatio || 1
    if (!this.S) return
    const key = `${this.S}|${dpr}|${this.rot}|${JSON.stringify(LUDO)}`
    if (key !== this.key) {
      this.key = key
      this.paintBack()
      this.sprites = [0, 1, 2, 3].map((k) => this.paintPawn(colorOf(k)))
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, this.S, this.S)
    g.drawImage(this.back!, 0, 0, this.back!.width / dpr, this.back!.height / dpr)
    this.type(g)
    const u = this.u
    // a few letters flash now and then
    for (let k = 0; k < 14 * LUDO.twinkle; k++) {
      const beat = now / 1400 + hash(k, 3) * 9, n = Math.floor(beat), t = beat - n
      const color = Math.floor(hash(k, n) * 4), spots = [0, RING, RING + 1, RING + 2, RING + 3]
      const [x, y] = this.px(placeOf(color, 0, spots[Math.floor(hash(n, k) * 5)])), a = hash(k + 5, n) * 7
      g.fillStyle = mixTo(colorOf(color), 1.8, Math.sin(Math.PI * t) ** 4)
      g.fillText('o', x + Math.cos(a) * u * LUDO.square, y + Math.sin(a) * u * LUDO.square)
    }
    if (this.number) {
      const [x, y] = this.px([5, 5])
      g.fillStyle = colorOf(this.numberColor)
      g.shadowColor = colorOf(this.numberColor)
      g.shadowBlur = 8 * LUDO.glow * dpr
      this.type(g, u * 0.8, 700)
      g.fillText(String(this.number), x, y + u * 0.04)
      this.type(g)
      g.shadowBlur = 0
    }
    // where the pawn under the pointer would land
    const to = this.choices.get(this.hover)
    if (to !== undefined) {
      const [x, y] = this.px(placeOf(this.myColor, this.hover, to))
      this.ring(g, x, y, u * (LUDO.square + 0.07), '#ffffff', 1, '*')
    }
    const list = this.pawns.map((p) => ({ p, ...this.spot(p, now) }))
    // back to front; the ones in the air last
    list.sort((a, b) => Number(a.up > 0) - Number(b.up > 0) || a.at[1] - b.at[1])
    for (const { p, at, up } of list) {
      const can = p.color === this.myColor && this.choices.has(p.i)
      const wave = can ? 0.5 + 0.5 * Math.sin(now / 190) : 0
      if (can) this.ring(g, at[0], at[1], u * (LUDO.square + 0.02 + wave * 0.05), p.i === this.hover ? '#ffffff' : colorOf(p.color), 1.1 + wave * 0.5)
      const s = this.sprites[p.color], w = s.width / dpr, h = s.height / dpr
      const lift = up + (can ? wave * u * 0.08 : 0)
      g.fillStyle = `rgba(0,0,0,${0.55 - Math.min(0.35, lift / u / 3)})`
      g.beginPath()
      g.ellipse(at[0], at[1] + u * 0.2, u * 0.3, u * 0.11, 0, 0, 7)
      g.fill()
      g.drawImage(s, at[0] - w / 2, at[1] + u * 0.28 - lift - h + this.pad, w, h)
    }
  }
}

/** studio: four bots play on the board (the die is only a number here) */
export function startLudo(canvas: HTMLCanvasElement) {
  canvas.style.objectFit = 'contain' // the stage is wide, the board is square
  const board = new LudoBoard(canvas)
  let game = emptyState()
  const fresh = () => {
    game = emptyState()
    setSeats(game, [{ pid: 'x', name: 'x' }], Date.now())
    act(game, 'x', { a: 'stake', stake: 1, fun: true }, 'x', Date.now())
    act(game, 'x', { a: 'in', value: true }, 'x', Date.now())
    setSeats(game, [], Date.now()) // the person leaves: only the computer plays
    // start in the middle of a game, so there is something to see
    game.seats.forEach((p, i) => (p.pawns = [[41, 12, 3, HOME], [24, 0, HOME, HOME], [42, 43, 7, HOME], [31, 5, HOME, HOME]][i]))
    board.set(game.seats, performance.now(), true)
  }
  fresh()
  const ro = new ResizeObserver(() => board.resize())
  ro.observe(canvas)
  board.resize()
  let raf = 0
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    if (!running(game.phase)) fresh()
    if (tick(game, Date.now())) {
      board.set(game.seats, now)
      board.number = game.phase === 'roll' ? 0 : (game.last?.values[0] ?? 0)
      if (game.phase === 'pick' || game.phase === 'move') board.numberColor = game.seats[game.turn].color
    }
    board.draw(now)
  }
  raf = requestAnimationFrame(frame)
  return {
    stop() {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.style.objectFit = ''
    },
    fresh,
  }
}
