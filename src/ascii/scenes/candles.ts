// CANDLES — a coin's candle chart in the look of the game tables: thin lines, the faded colours and
// line width of the playing cards, small letters inside the bodies, quiet grey grid.
// New candles grow live: the price runs open -> low / high -> close.
// Prices + pieces: src/games/coins.ts, the game: src/games/updown.ts.

import { applyFinal } from '../tune'
import { CARDS, fadeHex } from './cards'
import { NEXT, PAST, pickPiece, showPrice, type Candle, type Piece } from '../../games/coins'

export const CANDLES = {
  up: '#22e05a',
  down: '#ff2b2b',
  body: 0.62, // width of a candle, part of its place
  lines: 1, // brightness of the outlines
  letters: 'o0e*+=~:;x%#',
  fontSize: 5,
  field: 0.75, // letters inside the bodies
  grid: 0.07, // price lines
  start: 0.5, // the line of the price the bet is about
  number: 0.13, // the big number, part of the height
}
applyFinal(CANDLES, 'candles')

type Ctx = CanvasRenderingContext2D
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const bright = (hex: string, k: number) => {
  const c = fadeHex(hex), v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) || 0)
  return `rgb(${v.map((x) => Math.round(k <= 1 ? x * k : x + (255 - x) * Math.min(1, k - 1))).join()})`
}

/** a candle that is only `p` (0..1) done */
export function partOf([o, h, l, c]: Candle, p: number): Candle {
  if (p >= 1) return [o, h, l, c]
  const stops = c >= o ? [o, l, h, c] : [o, h, l, c]
  const at = clamp(p) * 3, i = Math.min(2, Math.floor(at)), f = at - i, k = f * f * (3 - 2 * f)
  const now = stops[i] + (stops[i + 1] - stops[i]) * k, seen = [...stops.slice(0, i + 1), now]
  return [o, Math.max(...seen), Math.min(...seen), now]
}

/** height of the big number; the chart starts below it */
const numberSize = (w: number, h: number) => Math.min(h * CANDLES.number, w * 0.1)

export type ChartState = {
  piece: Pick<Piece, 'past' | 'next'>
  /** how many of the new candles are done (2.5 = the third one is half done) */
  done: number
  /** the lines people drew (price), all of them stay visible */
  lines?: { price: number; dir: 'up' | 'down'; text: string; /** mine / somebody else's / only looking */ kind: 'me' | 'other' | 'look' }[]
  /** prices that must fit in the picture */
  room?: number[]
  /** a line is being pulled: the picture may only get wider */
  hold?: boolean
  /** a new number = another chart (no gliding from the old prices) */
  key: number | string
}

export class CandleChart {
  private range: { lo: number; hi: number; key: number | string } | null = null
  private tiles = new Map<string, HTMLCanvasElement>()
  private font: string
  private place = { top: 0, H: 1 }

  constructor(font: string) {
    this.font = font
  }

  /** the price at this height of the picture (also a bit outside of it) */
  priceAtY(y: number): number {
    const r = this.range
    return r ? r.hi - ((y - this.place.top) / this.place.H) * (r.hi - r.lo) : 0
  }

  private tile(color: string): HTMLCanvasElement {
    const A = CANDLES, dpr = window.devicePixelRatio || 1, key = [color, A.letters, A.fontSize, dpr, document.fonts?.status].join('|')
    let c = this.tiles.get(key)
    if (c) return c
    if (this.tiles.size > 8) this.tiles.clear()
    const f = A.fontSize, cw = f * 0.64, cols = 40, rows = 40, set = [...A.letters]
    c = document.createElement('canvas')
    c.width = Math.round(cols * cw * dpr)
    c.height = Math.round(rows * f * dpr)
    const g = c.getContext('2d')!
    g.scale(c.width / (cols * cw), c.height / (rows * f))
    g.font = `400 ${f}px ${this.font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        g.fillStyle = bright(color, 0.55 + Math.random() * 0.6)
        g.fillText(set[Math.floor(Math.random() * set.length)] ?? 'o', (x + 0.5) * cw, (y + 0.5) * f)
      }
    this.tiles.set(key, c)
    return c
  }

  draw(g: Ctx, w: number, h: number, st: ChartState, dt: number) {
    const A = CANDLES, { past, next } = st.piece
    const count = clamp(st.done, 0, next.length), full = Math.floor(count)
    const shown = [...past, ...next.slice(0, full)]
    if (count > full) shown.push(partOf(next[full], count - full))
    const start = past[past.length - 1][3], price = shown[shown.length - 1][3]

    // the price range glides, it never jumps
    const more = [...(st.room ?? []), ...(st.lines ?? []).map((l) => l.price)]
    const lo0 = Math.min(...shown.map((c) => c[2]), ...more), hi0 = Math.max(...shown.map((c) => c[1]), ...more), pad = (hi0 - lo0) * 0.08 || start * 0.001
    const old = this.range, wide = st.hold && old?.key === st.key
    const lo1 = wide ? Math.min(old!.lo, lo0 - pad) : lo0 - pad, hi1 = wide ? Math.max(old!.hi, hi0 + pad) : hi0 + pad
    if (!this.range || this.range.key !== st.key) this.range = { lo: lo1, hi: hi1, key: st.key }
    const r = this.range, k = 1 - Math.exp(-dt * 7)
    r.lo += (lo1 - r.lo) * k
    r.hi += (hi1 - r.hi) * k

    const right = w < 480 ? 46 : 62, W = w - right, top = numberSize(w, h) * 1.45 + 14, H = h - top - 8, step = W / (PAST + NEXT)
    this.place = { top, H }
    const X = (i: number) => (i + 0.5) * step, Y = (p: number) => top + ((r.hi - p) / (r.hi - r.lo)) * H
    g.font = `400 11px ${this.font}`
    g.textBaseline = 'middle'
    g.textAlign = 'left'

    // grid: round prices
    const rough = (r.hi - r.lo) / 5, ten = 10 ** Math.floor(Math.log10(rough)), gap = [1, 2, 5, 10].map((q) => q * ten).find((q) => q >= rough)!
    for (let p = Math.ceil(r.lo / gap) * gap; p < r.hi; p += gap) {
      const y = Math.round(Y(p)) + 0.5
      g.fillStyle = `rgba(237,237,237,${A.grid})`
      g.fillRect(0, y, W, 1)
      if (Math.abs(y - Y(price)) < 13 || Math.abs(y - Y(start)) < 13) continue
      g.fillStyle = '#5c5c5c'
      g.fillText(showPrice(p), W + 8, y)
    }
    // the part that is still to come
    g.fillStyle = 'rgba(237,237,237,0.025)'
    g.fillRect(PAST * step, top, W - PAST * step, H)

    for (let i = 0; i < shown.length; i++) {
      const [o, hi, l, c] = shown[i], up = c >= o, color = up ? A.up : A.down, x = X(i)
      const bw = Math.max(3, Math.round(step * A.body)), y0 = Y(Math.max(o, c)), bh = Math.max(1.5, Y(Math.min(o, c)) - y0), x0 = Math.round(x - bw / 2) + 0.5
      const lit = i < past.length ? 0.95 : 1.2
      g.strokeStyle = bright(color, A.lines * lit)
      g.lineWidth = CARDS.neon.lineWidth
      g.beginPath()
      g.moveTo(x0 + bw / 2, Y(hi))
      g.lineTo(x0 + bw / 2, y0)
      g.moveTo(x0 + bw / 2, y0 + bh)
      g.lineTo(x0 + bw / 2, Y(l))
      g.stroke()
      const tile = this.tile(color), pat = g.createPattern(tile, 'repeat')
      if (pat && bh > 3) {
        pat.setTransform(new DOMMatrix().translate(x0, y0).scale(1 / (window.devicePixelRatio || 1)))
        g.globalAlpha = A.field * lit * 0.85
        g.fillStyle = pat
        g.fillRect(x0, y0, bw, bh)
        g.globalAlpha = 1
      }
      g.strokeRect(x0, y0, bw, bh)
    }

    // the lines people drew; behind mine the winning side has a breath of its colour
    const from = PAST * step
    for (const l of [...(st.lines ?? [])].sort((a, b) => Number(a.kind === 'me') - Number(b.kind === 'me'))) {
      const y = Math.round(Y(l.price)) + 0.5, col = bright(l.dir === 'up' ? A.up : A.down, 1.3), mine = l.kind === 'me'
      g.globalAlpha = mine ? 1 : l.kind === 'look' ? 0.75 : 0.5
      if (mine) {
        g.globalAlpha = 0.1
        g.fillStyle = col
        if (l.dir === 'up') g.fillRect(from, top, W - from, Math.max(0, y - top))
        else g.fillRect(from, y, W - from, Math.max(0, top + H - y))
        g.globalAlpha = 1
      }
      g.strokeStyle = g.fillStyle = col
      g.lineWidth = mine ? 1.5 : 1
      g.setLineDash(mine ? [] : [3, 4])
      g.beginPath()
      g.moveTo(mine ? X(PAST - 1) : from, y)
      g.lineTo(W, y)
      g.stroke()
      g.setLineDash([])
      // the text stands on the far side, away from the candles; other people's at the left
      g.font = `400 ${mine || l.kind === 'look' ? 13 : 11}px ${this.font}`
      g.textAlign = l.kind === 'other' ? 'left' : 'right'
      g.fillText(l.text, l.kind === 'other' ? from + 4 : W - 4, y + (l.dir === 'up' ? -10 : 11))
      g.globalAlpha = 1
    }
    g.font = `400 11px ${this.font}`
    g.textAlign = 'left'

    // the price of the bet, and the price now
    const ys = Math.round(Y(start)) + 0.5
    g.strokeStyle = `rgba(237,237,237,${A.start})`
    g.lineWidth = 1
    g.setLineDash([4, 4])
    g.beginPath()
    g.moveTo(X(PAST - 1), ys)
    g.lineTo(W, ys)
    g.stroke()
    g.setLineDash([])
    g.fillStyle = '#ededed'
    if (count > 0) {
      const up = price >= start, y = Y(price), col = bright(up ? A.up : A.down, 1.3)
      if (Math.abs(y - ys) > 13) g.fillText(showPrice(start), W + 8, ys)
      g.fillStyle = col
      g.fillRect(W + 2, y - 0.5, 4, 1)
      g.fillText(showPrice(price), W + 8, y)
    } else g.fillText(showPrice(start), W + 8, ys)
  }

  /** the big number over the chart: seconds left, or how far the price moved */
  number(g: Ctx, w: number, h: number, text: string, color: string, small = '') {
    const size = numberSize(w, h), x = (w - 62) / 2, y = 2 + size / 2
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    g.strokeStyle = '#000'
    for (const [t, s, yy, c] of [[text, size, y, color], [small, Math.max(11, size * 0.24), y + size * 0.78, '#9a9a9a']] as const) {
      if (!t) continue
      g.font = `300 ${s}px ${this.font}`
      g.lineWidth = s * 0.18
      g.strokeText(t, x, yy)
      g.fillStyle = c
      g.fillText(t, x, yy)
    }
  }
}

/** "+1.24%" and its colour */
export function moveOf(start: number, price: number): { text: string; color: string } {
  const m = ((price - start) / start) * 100
  return { text: `${m >= 0 ? '+' : ''}${m.toFixed(2)}%`, color: bright(m >= 0 ? CANDLES.up : CANDLES.down, 1.25) }
}
export const dirColor = (d: 'up' | 'down') => bright(CANDLES[d], 1.25)
/** the price when `done` new candles are there */
export function priceAt(piece: Pick<Piece, 'past' | 'next'>, done: number): number {
  const i = Math.floor(done)
  return done <= 0 ? piece.past[piece.past.length - 1][3] : i >= piece.next.length ? piece.next[piece.next.length - 1][3] : partOf(piece.next[i], done - i)[3]
}

/** studio: one piece after the other */
export function startCandles(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!, chart = new CandleChart(getComputedStyle(canvas).fontFamily || 'monospace')
  let raf = 0, last = performance.now(), since = last, piece = pickPiece(), no = 0
  const again = () => {
    piece = pickPiece()
    no++
    since = performance.now()
  }
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight, dt = Math.min(0.05, (now - last) / 1000), t = (now - since) / 1000
    last = now
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    if (!piece || t > 13) return again()
    const done = clamp((t - 3) / 0.6, 0, NEXT)
    g.save()
    g.translate(w * 0.05, h * 0.06)
    chart.draw(g, w * 0.9, h * 0.88, { piece, done, key: no }, dt)
    const m = moveOf(piece.past[PAST - 1][3], priceAt(piece, done))
    chart.number(g, w * 0.9, h * 0.88, done > 0 ? m.text : String(Math.max(1, Math.ceil(3 - t))), done > 0 ? m.color : '#ededed', done >= NEXT ? `${piece.coin} · ${new Date(piece.at).toLocaleDateString()}` : piece.coin)
    g.restore()
  }
  raf = requestAnimationFrame(frame)
  return { stop: () => cancelAnimationFrame(raf), again }
}
