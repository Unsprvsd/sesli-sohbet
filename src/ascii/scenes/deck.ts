// PLAYING CARD DECK — a normal 52-card deck (+ 2 jokers + back) in the same neon look as
// the UFO cards (src/ascii/scenes/cards.ts): pitch black body, sharp corners, thin pale
// lines, clean thin corner signs. Card size, body colour, fade and line width are READ from
// CARDS.neon so both decks always match.
//
//  - number cards: suit signs (pips) in the classic layout, filled with noisy letters
//  - J / Q / K: a letter-art portrait (mirrored top / bottom like real cards)
//  - joker: a jester, one big portrait
//  - back: neon diamond lattice of / \ X letters + a medallion with the four suits
// Settings: DECK below (final values: src/ascii/final.json "deck").

import { applyFinal } from '../tune'
import { CARDS, cardCell, fadeHex } from './cards'

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs'
export const DECK_SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades']
export const DECK_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const
export type Rank = (typeof DECK_RANKS)[number]
/** joker: suit hearts = red joker, spades = white joker. back: suit is ignored */
export type DeckFace = { suit: Suit; rank: Rank | 'joker' | 'back' }

export const DECK = {
  // colours (classic: hearts + diamonds red, clubs + spades white)
  red: '#ff2b2b',
  white: '#f2f2ff',
  accent: '#ffd21a', // crowns, emblems, joker bells
  // number cards
  field: true, // the card is filled with small letters, like the UFO cards (their field settings are used)
  courtStyle: 'both', // J Q K big letter: 'outline' = thin empty outline, 'letters' = only letters, 'both' = outline + letters inside
  pipStyle: 'outline', // 'outline' = thin empty outline signs (like the UFO cards), 'letters' = filled with letters
  pip: 0.17, // suit sign height, part of the card height
  aceSize: 2.2, // the ace sign is this many times bigger
  fill: '@%#&*+=$0123456789ABCDEFGHKLMNPRSTUVXYZ', // letters inside the signs
  fillBright: 0.78,
  clubHole: 0.11, // clubs: size of the hole in every leaf (part of the sign height)
  clubOpen: 0.12, // clubs: part of the letters left out, so the inside is airy
  minInk: 0.4, // a cell needs this much cover to get a letter
  // corner signs
  index: 0.075, // rank letter height, part of the card height
  cornerSuit: 0.05, // small suit sign under it
  // J Q K + joker portraits
  inside: ':;=+*', // letters inside a part, dark -> bright
  faceBright: 0.7,
  frame: true, // thin frame around the portraits
  // back
  backA: '#1e9bff',
  backB: '#ff2bd6',
  backStep: 10, // lattice size (letters, even number)
  backBright: 0.85,
  medallion: 0.26, // medallion half width, part of the card width
  // light
  glow: 0.45,
  glowSize: 1.5,
  glowFrom: 0.62,
  // glow on the lines of the suit signs (number cards) only
  lineGlow: 1.2, // strength (0 = off, above 1 = stronger)
  lineGlowSize: 3, // blur (px)
  // studio only
  labels: true,
  show: 'some',
}
applyFinal(DECK, 'deck')

// ---------------------------------------------------------------- colours + helpers

type RGB = [number, number, number]
const hexRgb = (h: string): RGB => {
  const n = parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const rgbHex = ([r, g, b]: RGB) =>
  '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** dark -> the colour -> almost white (same as the UFO cards) */
function neonGrad(hex: string) {
  const mid = hexRgb(hex)
  const dark = mix(mid, [0, 0, 0], 0.6)
  const light = mix(mid, [255, 255, 255], 0.35)
  return (t: number) => {
    t = Math.max(0, Math.min(1, t))
    return rgbHex(t < 0.6 ? mix(dark, mid, t / 0.6) : mix(mid, light, (t - 0.6) / 0.4))
  }
}

const hash = (x: number, y: number, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const isRed = (s: Suit) => s === 'hearts' || s === 'diamonds'
const suitHex = (s: Suit) => (isRed(s) ? DECK.red : DECK.white)

// ---------------------------------------------------------------- suit signs

/** build the path of a suit sign centred on (cx, cy), `s` = its height (fill it afterwards) */
function suitPath(g: CanvasRenderingContext2D, suit: Suit, cx: number, cy: number, s: number) {
  g.beginPath()
  if (suit === 'hearts') {
    g.moveTo(cx, cy - 0.22 * s)
    g.bezierCurveTo(cx + 0.05 * s, cy - 0.5 * s, cx + 0.5 * s, cy - 0.5 * s, cx + 0.5 * s, cy - 0.15 * s)
    g.bezierCurveTo(cx + 0.5 * s, cy + 0.12 * s, cx + 0.2 * s, cy + 0.3 * s, cx, cy + 0.5 * s)
    g.bezierCurveTo(cx - 0.2 * s, cy + 0.3 * s, cx - 0.5 * s, cy + 0.12 * s, cx - 0.5 * s, cy - 0.15 * s)
    g.bezierCurveTo(cx - 0.5 * s, cy - 0.5 * s, cx - 0.05 * s, cy - 0.5 * s, cx, cy - 0.22 * s)
  } else if (suit === 'diamonds') {
    g.moveTo(cx, cy - 0.5 * s)
    g.lineTo(cx + 0.32 * s, cy)
    g.lineTo(cx, cy + 0.5 * s)
    g.lineTo(cx - 0.32 * s, cy)
  } else if (suit === 'spades') {
    // spade: narrow, sharp tip on top, thin curved stem (a heart upside down, but pointed)
    g.moveTo(cx, cy - 0.5 * s)
    g.bezierCurveTo(cx + 0.04 * s, cy - 0.3 * s, cx + 0.4 * s, cy - 0.04 * s, cx + 0.4 * s, cy + 0.14 * s)
    g.bezierCurveTo(cx + 0.4 * s, cy + 0.36 * s, cx + 0.12 * s, cy + 0.36 * s, cx + 0.05 * s, cy + 0.2 * s)
    g.quadraticCurveTo(cx + 0.05 * s, cy + 0.4 * s, cx + 0.15 * s, cy + 0.5 * s)
    g.lineTo(cx - 0.15 * s, cy + 0.5 * s)
    g.quadraticCurveTo(cx - 0.05 * s, cy + 0.4 * s, cx - 0.05 * s, cy + 0.2 * s)
    g.bezierCurveTo(cx - 0.12 * s, cy + 0.36 * s, cx - 0.4 * s, cy + 0.36 * s, cx - 0.4 * s, cy + 0.14 * s)
    g.bezierCurveTo(cx - 0.4 * s, cy - 0.04 * s, cx - 0.04 * s, cy - 0.3 * s, cx, cy - 0.5 * s)
  } else {
    // clubs: three clearly separate round leaves joined in the middle, thick stem that flares out
    const r = 0.23 * s
    for (const [x, y] of [[0, -0.26], [-0.27, 0.06], [0.27, 0.06]]) {
      g.moveTo(cx + x * s + r, cy + y * s)
      g.arc(cx + x * s, cy + y * s, r, 0, Math.PI * 2)
    }
    g.moveTo(cx + 0.11 * s, cy - 0.04 * s)
    g.arc(cx, cy - 0.04 * s, 0.11 * s, 0, Math.PI * 2)
    // same turning direction as the round leaves, or the overlap would cut a hole
    g.moveTo(cx + 0.06 * s, cy)
    g.quadraticCurveTo(cx + 0.05 * s, cy + 0.36 * s, cx + 0.22 * s, cy + 0.5 * s)
    g.lineTo(cx - 0.22 * s, cy + 0.5 * s)
    g.quadraticCurveTo(cx - 0.05 * s, cy + 0.36 * s, cx - 0.06 * s, cy)
  }
  g.closePath()
}

/** a club sign on the cards gets a round hole in every leaf (call after filling it) */
function clubHoles(g: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  g.save()
  g.globalCompositeOperation = 'destination-out'
  for (const [x, y] of [[0, -0.26], [-0.27, 0.06], [0.27, 0.06]]) {
    g.beginPath()
    g.arc(cx + x * s, cy + y * s, DECK.clubHole * s, 0, Math.PI * 2)
    g.fill()
  }
  g.restore()
}

/** classic pip places: [column -1/0/1, row 0..1 from top to bottom] */
function pipLayout(rank: string): [number, number][] {
  const t = 1 / 3
  switch (rank) {
    case '2': return [[0, 0], [0, 1]]
    case '3': return [[0, 0], [0, 0.5], [0, 1]]
    case '4': return [[-1, 0], [1, 0], [-1, 1], [1, 1]]
    case '5': return [[-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]]
    case '6': return [[-1, 0], [1, 0], [-1, 0.5], [1, 0.5], [-1, 1], [1, 1]]
    case '7': return [[-1, 0], [1, 0], [0, 0.25], [-1, 0.5], [1, 0.5], [-1, 1], [1, 1]]
    case '8': return [[-1, 0], [1, 0], [0, 0.25], [-1, 0.5], [1, 0.5], [0, 0.75], [-1, 1], [1, 1]]
    case '9': return [[-1, 0], [1, 0], [-1, t], [1, t], [0, 0.5], [-1, 2 * t], [1, 2 * t], [-1, 1], [1, 1]]
    case '10': return [[-1, 0], [1, 0], [0, 1 / 6], [-1, t], [1, t], [-1, 2 * t], [1, 2 * t], [0, 5 / 6], [-1, 1], [1, 1]]
    default: return [[0, 0.5]] // ace
  }
}

// ---------------------------------------------------------------- portraits

type Ctx = CanvasRenderingContext2D
/** one part of a portrait, drawn in unit coordinates (x -0.5..0.5, y -0.5..0.5 for J Q K) */
type PPart = { hex: string; bright?: number; draw: (g: Ctx) => void }

const poly = (g: Ctx, pts: [number, number][]) => {
  g.beginPath()
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  g.closePath()
  g.fill()
}
const ell = (g: Ctx, x: number, y: number, rx: number, ry: number) => {
  g.beginPath()
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
  g.fill()
}
/** punch the eyes + mouth out of the face (they stay dark) */
const faceHoles = (g: Ctx, y: number, smile = false) => {
  g.save()
  g.globalCompositeOperation = 'destination-out'
  ell(g, -0.07, y, 0.035, 0.022)
  ell(g, 0.07, y, 0.035, 0.022)
  if (smile) {
    g.lineWidth = 0.03
    g.beginPath()
    g.arc(0, y + 0.07, 0.08, 0.15 * Math.PI, 0.85 * Math.PI)
    g.stroke()
  } else {
    g.fillRect(-0.05, y + 0.12, 0.1, 0.02)
  }
  g.restore()
}

function courtParts(rank: 'J' | 'Q' | 'K', suit: Suit): PPart[] {
  const main = suitHex(suit), skin = DECK.white, gold = DECK.accent
  const clothes: PPart = {
    hex: main, bright: -0.08,
    draw: (g) => {
      g.beginPath()
      g.moveTo(-0.5, 0.5)
      g.lineTo(-0.5, 0.3)
      g.quadraticCurveTo(-0.42, 0.16, -0.17, 0.14)
      g.lineTo(0.17, 0.14)
      g.quadraticCurveTo(0.42, 0.16, 0.5, 0.3)
      g.lineTo(0.5, 0.5)
      g.closePath()
      g.fill()
    },
  }
  const neck: PPart = { hex: skin, bright: -0.1, draw: (g) => g.fillRect(-0.07, 0.05, 0.14, 0.12) }
  const face: PPart = {
    hex: skin, bright: 0.12,
    draw: (g) => {
      ell(g, 0, -0.1, 0.2, 0.26)
      faceHoles(g, -0.13)
    },
  }
  const emblem: PPart = { hex: gold, bright: 0.05, draw: (g) => { suitPath(g, suit, 0, 0.33, 0.15); g.fill() } }
  if (rank === 'K')
    return [
      clothes,
      { hex: skin, bright: -0.35, draw: (g) => ell(g, 0, -0.14, 0.24, 0.31) }, // hair
      neck,
      face,
      { // beard + moustache
        hex: skin, bright: -0.12,
        draw: (g) => {
          g.beginPath()
          g.moveTo(-0.19, -0.08)
          g.bezierCurveTo(-0.24, 0.12, -0.06, 0.22, 0, 0.22)
          g.bezierCurveTo(0.06, 0.22, 0.24, 0.12, 0.19, -0.08)
          g.quadraticCurveTo(0, 0.0, -0.19, -0.08)
          g.closePath()
          g.fill()
        },
      },
      { hex: gold, bright: 0.1, draw: (g) => poly(g, [[-0.23, -0.3], [-0.24, -0.5], [-0.11, -0.4], [0, -0.52], [0.11, -0.4], [0.24, -0.5], [0.23, -0.3]]) },
      emblem,
    ]
  if (rank === 'Q')
    return [
      {
        hex: skin, bright: -0.35, // long hair
        draw: (g) => {
          g.beginPath()
          g.moveTo(-0.26, 0.2)
          g.bezierCurveTo(-0.36, -0.1, -0.26, -0.46, 0, -0.46)
          g.bezierCurveTo(0.26, -0.46, 0.36, -0.1, 0.26, 0.2)
          g.closePath()
          g.fill()
        },
      },
      clothes,
      neck,
      face,
      { hex: gold, bright: 0.1, draw: (g) => poly(g, [[-0.2, -0.32], [-0.2, -0.44], [-0.1, -0.37], [0, -0.5], [0.1, -0.37], [0.2, -0.44], [0.2, -0.32]]) },
      emblem,
    ]
  // J: young, with a cap and a feather
  return [
    clothes,
    { hex: skin, bright: -0.35, draw: (g) => ell(g, 0, -0.14, 0.23, 0.3) },
    neck,
    face,
    { hex: main, bright: 0.05, draw: (g) => ell(g, 0, -0.36, 0.26, 0.09) },
    {
      hex: gold, bright: 0.1,
      draw: (g) => {
        g.lineWidth = 0.045
        g.beginPath()
        g.moveTo(0.12, -0.36)
        g.quadraticCurveTo(0.3, -0.5, 0.42, -0.2)
        g.stroke()
      },
    },
    emblem,
  ]
}

/** the jester: unit coordinates x -0.5..0.5, y -1..1 (the whole frame) */
function jokerParts(suit: Suit): PPart[] {
  const main = suitHex(suit), other = isRed(suit) ? DECK.white : DECK.red, skin = DECK.white, gold = DECK.accent
  const lobe = (x2: number, y2: number, bx: number, hex: string): PPart => ({
    hex, bright: 0,
    draw: (g) => {
      g.lineWidth = 0.17
      g.beginPath()
      g.moveTo(bx * 0.25, -0.28)
      g.quadraticCurveTo(x2 * 0.7, -0.55, x2, y2)
      g.stroke()
    },
  })
  const bell = (x: number, y: number, hex: string): PPart => ({ hex, bright: 0.1, draw: (g) => ell(g, x, y, 0.075, 0.075) })
  return [
    lobe(-0.4, -0.8, -1, main),
    lobe(0, -0.86, 0, gold),
    lobe(0.4, -0.8, 1, other),
    bell(-0.4, -0.86, gold),
    bell(0, -0.93, other),
    bell(0.4, -0.86, gold),
    {
      hex: skin, bright: 0.12,
      draw: (g) => {
        ell(g, 0, -0.05, 0.22, 0.25)
        faceHoles(g, -0.1, true)
      },
    },
    { hex: gold, bright: 0.05, draw: (g) => { // zigzag collar
        g.beginPath()
        g.moveTo(-0.45, 0.17)
        for (let i = 0; i <= 8; i++) g.lineTo(-0.45 + i * 0.1125, i % 2 ? 0.17 : 0.4)
        g.lineTo(0.45, 0.17)
        g.closePath()
        g.fill()
      } },
    { hex: main, bright: -0.05, draw: (g) => poly(g, [[-0.5, 1], [-0.45, 0.4], [0.45, 0.4], [0.5, 1]]) },
    { hex: other, bright: 0.05, draw: (g) => { poly(g, [[0, 0.47], [0.12, 0.62], [0, 0.77], [-0.12, 0.62]]); poly(g, [[0, 0.8], [0.12, 0.93], [0, 1], [-0.12, 0.93]]) } },
  ]
}

// ---------------------------------------------------------------- one card

type Cell = { x: number; y: number; ch: string; col: string; a: number; b: number }
export type DeckPicture = {
  letters: HTMLCanvasElement
  glow: HTMLCanvasElement
  pad: number
  glowA: number
  w: number
  h: number
  /** the blurred glow of the suit sign lines (lpad px bigger on each side) */
  lineGlow: HTMLCanvasElement | null
  lpad: number
}

export function paintDeckCard(face: DeckFace, font: string, dpr: number): DeckPicture {
  const N = CARDS.neon, D = DECK
  const { cw, ch } = cardCell(font)
  const C = Math.max(10, Math.round(N.cols)), R = Math.max(10, Math.round(N.rows))
  const w = C * cw, h = R * ch
  const back = face.rank === 'back', joker = face.rank === 'joker'
  const suit = face.suit
  const F = fadeHex
  const mainHex = back ? D.backA : suitHex(suit)
  const grad = neonGrad(back ? D.backA : F(mainHex))

  // ---- mask: how much of every letter cell a drawing covers
  const SY = 10, SX = Math.max(2, Math.round((SY * cw) / ch))
  const MW = C * SX, MH = R * SY
  const mask = document.createElement('canvas')
  mask.width = MW
  mask.height = MH
  const mg = mask.getContext('2d', { willReadFrequently: true })!
  const cover = (draw: (g: Ctx) => void) => {
    mg.setTransform(1, 0, 0, 1, 0, 0)
    mg.clearRect(0, 0, MW, MH)
    mg.setTransform(MW / w, 0, 0, MH / h, 0, 0)
    mg.fillStyle = mg.strokeStyle = '#fff'
    mg.lineCap = mg.lineJoin = 'round'
    draw(mg)
    const data = mg.getImageData(0, 0, MW, MH).data
    const cov = new Float32Array(C * R)
    for (let y = 0; y < R; y++)
      for (let x = 0; x < C; x++) {
        let sum = 0
        for (let j = 0; j < SY; j++) {
          const row = ((y * SY + j) * MW + x * SX) * 4 + 3
          for (let i = 0; i < SX; i++) sum += data[row + i * 4]
        }
        cov[y * C + x] = sum / (SX * SY * 255)
      }
    return cov
  }

  const cells = new Map<number, Cell>()
  /** the letters of the J Q K / joker portraits (they get the line glow too) */
  const portraitCells: Cell[] = []
  const put = (c: Cell) => cells.set(c.y * C + c.x, c)
  const ink = D.minInk

  /** fill the cells a drawing covers: 'noise' = noisy letters (suit signs), 'ramp' = letters by light (portraits) */
  const fillShape = (cov: Float32Array, hex: string, kind: 'noise' | 'ramp', bright = 0, seed = 1, open = 0) => {
    const g = neonGrad(F(hex))
    for (let y = 0; y < R; y++)
      for (let x = 0; x < C; x++) {
        const c = cov[y * C + x]
        if (c < ink) continue
        if (open > 0 && hash(x, y, seed + 13) < open) continue // left out: airy inside
        // no special outline letters: the edge looks like the inside
        const r = hash(x, y, seed), r2 = hash(x, y, seed + 7)
        if (kind === 'noise') {
          const set = D.fill || '#'
          const t = D.fillBright * (0.85 + 0.15 * r)
          put({ x, y, ch: set[Math.floor(r2 * set.length)], col: g(t), a: 1, b: t })
        } else {
          let t = D.faceBright + bright + (r - 0.5) * 0.2 - 0.12 * (x / C - 0.5)
          t = Math.max(0.05, Math.min(0.99, t))
          const ramp = D.inside || '+'
          const cell: Cell = { x, y, ch: ramp[Math.floor(t * ramp.length)], col: g(t), a: 1, b: t }
          put(cell)
          portraitCells.push(cell)
        }
      }
  }

  /** draw a portrait (unit coordinates) at card pixel (cx, cy), `u` px per unit, optionally turned round the card centre */
  const placed = (parts: PPart[], cx: number, cy: number, u: number, mirror: boolean) => {
    parts.forEach((p, i) => {
      const cov = cover((g) => {
        for (const rot of mirror ? [false, true] : [false]) {
          g.save()
          if (rot) {
            g.translate(w, h)
            g.rotate(Math.PI)
          }
          g.translate(cx, cy)
          g.scale(u, u)
          p.draw(g)
          g.restore()
        }
      })
      fillShape(cov, p.hex, 'ramp', p.bright ?? 0, 3 + i)
    })
  }

  /** number cards in 'outline' style: the suit signs are thin empty outlines, drawn after the letters */
  let pipOutline: ((g: Ctx, op: 'fill' | 'stroke') => void) | null = null
  /** where the suit signs are (the letter field keeps a gap around them) */
  let blockCov: Float32Array | null = null
  /** draw shapes as a thin empty outline (works for overlapping parts too): stroke them twice as thick on a
   *  spare canvas, then cut the shapes out again -> only the outer half of the line stays */
  const outlined = (c: Ctx, shapes: (g: Ctx, op: 'fill' | 'stroke') => void, color: string, width: number) => {
    const tmp = document.createElement('canvas')
    tmp.width = c.canvas.width
    tmp.height = c.canvas.height
    const t = tmp.getContext('2d')!
    t.setTransform(c.getTransform())
    t.strokeStyle = t.fillStyle = color
    t.lineWidth = width * 2
    t.lineJoin = 'round'
    shapes(t, 'stroke')
    t.globalCompositeOperation = 'destination-out'
    shapes(t, 'fill')
    c.save()
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(tmp, 0, 0)
    c.restore()
  }

  // ---- the middle of the card
  const frameRect = { x: w * 0.22, y: h * 0.13, w: w * 0.56, h: h * 0.74 }
  if (back) {
    // band of letters, gap, then a diamond lattice of / \ X
    const A = hexRgb(D.backA), B = hexRgb(D.backB)
    const P = Math.max(4, Math.round(D.backStep / 2) * 2)
    const mw = w * D.medallion, mh = mw * 1.35
    for (let y = 0; y < R; y++)
      for (let x = 0; x < C; x++) {
        const px = (x + 0.5) * cw, py = (y + 0.5) * ch
        const g01 = Math.max(0, Math.min(1, (px / w + py / h) / 2))
        const col = (t: number) => neonGrad(rgbHex(mix(A, B, g01)))(t)
        const r = hash(x, y, 5)
        const band = Math.min(x, y, C - 1 - x, R - 1 - y)
        if (band < 2) {
          const t = D.backBright * (0.75 + 0.25 * r)
          put({ x, y, ch: band === 0 ? '#' : '=', col: col(t), a: 1, b: t })
          continue
        }
        if (band < 4) continue
        const ex = (px - w / 2) / (mw * 1.18), ey = (py - h / 2) / (mh * 1.18)
        if (ex * ex + ey * ey < 1) continue // medallion + gap
        const s1 = (x + y) % P, s2 = (((x - y) % P) + P) % P
        const on1 = s1 === 0, on2 = s2 === 0
        const centre = s1 === P / 2 && s2 === P / 2
        if (!on1 && !on2 && !centre) continue
        const t = D.backBright * (0.7 + 0.3 * r)
        put({ x, y, ch: on1 && on2 ? 'X' : on1 ? '/' : on2 ? '\\' : 'o', col: col(centre ? 0.95 : t), a: 1, b: centre ? 0.95 : t })
      }
  } else if (joker) {
    placed(jokerParts(suit), w / 2, h / 2, h * 0.37, false)
  } else if (face.rank === 'J' || face.rank === 'Q' || face.rank === 'K') {
    // for now: ONE big letter (J / Q / K) instead of the small bust pictures (they were unreadable from afar)
    const big = face.rank
    const letterPart: PPart = {
      hex: mainHex, bright: 0.1,
      draw: (g) => {
        g.font = `800 1px ${font}`
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        g.lineWidth = 0.05
        g.strokeText(big, 0, 0.04)
        g.fillText(big, 0, 0.04)
      },
    }
    if (D.courtStyle !== 'letters') {
      // thin empty outline of the big letter, like the suit signs
      pipOutline = (g, op) => {
        g.font = `800 ${h * 0.62}px ${font}`
        g.textAlign = 'center'
        g.textBaseline = 'middle'
        const x = w / 2, y = h / 2 + h * 0.62 * 0.04
        if (op === 'fill') g.fillText(big, x, y)
        else g.strokeText(big, x, y)
      }
    }
    // letters inside the big letter (also under the thin outline in 'both')
    if (D.courtStyle !== 'outline') placed([letterPart], w / 2, h / 2, h * 0.62, false)
  } else {
    const s = h * D.pip * (face.rank === 'A' ? D.aceSize : 1)
    const paintPips = (g: Ctx, op: 'fill' | 'stroke') => {
      for (const [col, row] of pipLayout(face.rank)) {
        const x = w / 2 + col * w * 0.2, y = h * (0.21 + 0.58 * row)
        g.save()
        g.translate(x, y)
        if (row > 0.5) g.rotate(Math.PI)
        suitPath(g, suit, 0, 0, s)
        g[op]()
        if (op === 'fill' && suit === 'clubs' && D.pipStyle === 'letters') clubHoles(g, 0, 0, s)
        g.restore()
      }
    }
    blockCov = cover((g) => paintPips(g, 'fill'))
    if (D.pipStyle === 'letters') fillShape(blockCov, mainHex, 'noise', 0, 11, suit === 'clubs' ? D.clubOpen : 0)
    else pipOutline = (g, op) => paintPips(g, op)
  }

  // ---- the letter field behind everything (same letters, density and brightness as the UFO cards):
  // empty around the border, the corner signs, the suit signs, and inside the portrait frame
  if (D.field && !back) {
    const isCourt = joker || face.rank === 'J' || face.rank === 'Q' || face.rank === 'K'
    const gapPx = N.lineWidth + ch * 0.9
    const fg = neonGrad(F(mainHex))
    const set = N.field || '#'
    const seed = 1 + Math.floor(hash(suit.charCodeAt(0), String(face.rank).charCodeAt(0), 7) * 997)
    const near = (cov: Float32Array | null, x: number, y: number) => {
      if (!cov) return false
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy
          if (xx >= 0 && yy >= 0 && xx < C && yy < R && cov[yy * C + xx] > 0.05) return true
        }
      return false
    }
    const idxH = h * (joker ? 0.33 : 0.2), idxW = w * 0.22
    for (let y = 0; y < R; y++)
      for (let x = 0; x < C; x++) {
        const px = (x + 0.5) * cw, py = (y + 0.5) * ch
        if (Math.min(px, py, w - px, h - py) < gapPx) continue // border + its gap
        if ((px < idxW && py < idxH) || (w - px < idxW && h - py < idxH)) continue // corner signs
        if (isCourt && px > frameRect.x - gapPx && px < frameRect.x + frameRect.w + gapPx && py > frameRect.y - gapPx && py < frameRect.y + frameRect.h + gapPx) continue
        if (near(blockCov, x, y)) continue
        if (hash(x, y, seed) > N.fieldDensity) continue
        const patch = 1 - N.patches + N.patches * 1
        const t = N.fieldBright * patch * (0.7 + 0.3 * hash(x, y, seed + 8))
        if (t < 0.03) continue
        put({ x, y, ch: set[Math.floor(hash(x, y, seed + 9) * set.length)], col: fg(0.6), a: Math.min(1, t), b: 0 })
      }
  }

  // ---- paint: body, letters
  const letters = document.createElement('canvas')
  letters.width = Math.ceil(w * dpr)
  letters.height = Math.ceil(h * dpr)
  const lc = letters.getContext('2d')!
  lc.scale(dpr, dpr)
  lc.fillStyle = N.body
  lc.fillRect(0, 0, w, h)
  lc.font = `${N.thin ? '' : 'bold '}${CARDS.fontSize}px ${font}`
  lc.textAlign = 'center'
  lc.textBaseline = 'middle'
  for (const c of cells.values()) {
    lc.globalAlpha = c.a
    lc.fillStyle = c.col
    lc.fillText(c.ch, (c.x + 0.5) * cw, (c.y + 0.5) * ch)
  }
  lc.globalAlpha = 1

  // ---- thin lines + clean glyphs
  const lw = N.lineWidth
  let lineGlow: HTMLCanvasElement | null = null
  const lpad = Math.ceil(D.lineGlowSize * 3) + 2
  if (pipOutline) outlined(lc, pipOutline, grad(0.7), lw)
  /** corner signs (rank + small suit, top-left and turned round bottom-right) on any context: the card and the glow layer */
  const drawCorners = (c: Ctx) => {
    const size = h * D.index
    const label = joker ? '' : face.rank
    for (const rot of [false, true]) {
      c.save()
      if (rot) {
        c.translate(w, h)
        c.rotate(Math.PI)
      }
      const x = w * 0.115, y = h * 0.04 + size * 0.5
      c.fillStyle = grad(0.7)
      if (joker) {
        c.font = `${N.thin ? 400 : 800} ${size * 0.62}px ${font}`
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        'JOKER'.split('').forEach((ch2, i) => c.fillText(ch2, x, h * 0.05 + i * size * 0.7))
      } else {
        c.font = `${N.thin ? 400 : 800} ${size}px ${font}`
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        const fit = Math.min(1, (w * 0.17) / Math.max(1, c.measureText(label).width))
        c.save()
        c.translate(x, y)
        c.scale(fit, 1)
        c.fillText(label, 0, size * 0.04)
        c.restore()
        const sy = y + size * 0.5 + h * D.cornerSuit * 0.75
        if (D.pipStyle === 'letters') {
          suitPath(c, suit, x, sy, h * D.cornerSuit)
          c.fill()
        } else outlined(c, (g, op) => { suitPath(g, suit, x, sy, h * D.cornerSuit); g[op]() }, grad(0.7), lw)
      }
      c.restore()
    }
  }
  lc.lineWidth = lw
  lc.strokeStyle = back ? neonGrad(D.backA)(0.66) : grad(0.66)
  lc.strokeRect(lw / 2, lw / 2, w - lw, h - lw)
  if (back) {
    // medallion: two thin ellipses, empty inside
    const mw = w * D.medallion, mh = mw * 1.35
    for (const [k, hex] of [[1, D.backA], [0.82, D.backB]] as const) {
      lc.strokeStyle = neonGrad(hex)(0.7)
      lc.beginPath()
      lc.ellipse(w / 2, h / 2, mw * k, mh * k, 0, 0, Math.PI * 2)
      lc.stroke()
    }
  } else {
    if (face.rank === 'J' || face.rank === 'Q' || face.rank === 'K' || joker) {
      if (D.frame) {
        lc.strokeStyle = grad(0.5)
        lc.strokeRect(frameRect.x, frameRect.y, frameRect.w, frameRect.h)
      }
    }
    drawCorners(lc)
  }

  // ---- glow on the thin lines: the suit sign lines + the corner numbers alone on a spare canvas, blurred
  if (pipOutline || !back) {
    const sl = document.createElement('canvas')
    sl.width = Math.ceil(w * dpr)
    sl.height = Math.ceil(h * dpr)
    const sg = sl.getContext('2d')!
    sg.scale(dpr, dpr)
    if (pipOutline) outlined(sg, pipOutline, grad(0.7), lw)
    if (portraitCells.length) {
      sg.font = `${N.thin ? '' : 'bold '}${CARDS.fontSize}px ${font}`
      sg.textAlign = 'center'
      sg.textBaseline = 'middle'
      for (const c of portraitCells) {
        sg.fillStyle = c.col
        sg.fillText(c.ch, (c.x + 0.5) * cw, (c.y + 0.5) * ch)
      }
    }
    if (!back) drawCorners(sg)
    const padded = document.createElement('canvas')
    padded.width = Math.ceil((w + lpad * 2) * dpr)
    padded.height = Math.ceil((h + lpad * 2) * dpr)
    const pg = padded.getContext('2d')!
    pg.filter = `blur(${D.lineGlowSize * dpr}px)`
    pg.drawImage(sl, lpad * dpr, lpad * dpr)
    lineGlow = padded
  }

  // ---- glow: the bright letters only, blurred
  const pad = Math.ceil(D.glowSize * 3)
  const src = document.createElement('canvas')
  src.width = Math.ceil((w + pad * 2) * dpr)
  src.height = Math.ceil((h + pad * 2) * dpr)
  const sc = src.getContext('2d')!
  sc.scale(dpr, dpr)
  sc.font = lc.font
  sc.textAlign = 'center'
  sc.textBaseline = 'middle'
  for (const c of cells.values()) {
    if (c.b < D.glowFrom) continue
    sc.fillStyle = c.col
    sc.fillText(c.ch, pad + (c.x + 0.5) * cw, pad + (c.y + 0.5) * ch)
  }
  const glow = document.createElement('canvas')
  glow.width = src.width
  glow.height = src.height
  const gc = glow.getContext('2d')!
  gc.filter = `blur(${D.glowSize * dpr}px)`
  gc.drawImage(src, 0, 0)

  return { letters, glow, pad, glowA: D.glow, w, h, lineGlow, lpad }
}

// ---------------------------------------------------------------- drawing cards

export const deckLabel = (f: DeckFace) =>
  f.rank === 'back' ? 'BACK' : f.rank === 'joker' ? (isRed(f.suit) ? 'RED JOKER' : 'WHITE JOKER') : `${f.rank} ${f.suit.toUpperCase()}`

export const deckColor = (f: DeckFace) => (f.rank === 'back' ? DECK.backA : fadeHex(suitHex(f.suit)))

/** A SMALL face-up card (e.g. an opponent's cards at the poker table), drawn straight at its real
 *  size so it stays sharp, in the same look as the big cards: the same thin frame in the suit's
 *  colour, black body, and only the number (top left) + ONE minimal suit sign as a thin empty
 *  outline (lower right), with the same soft line glow. */
export function paintSmallDeckCard(g: CanvasRenderingContext2D, face: DeckFace, x: number, y: number, w: number, h: number, font: string) {
  const N = CARDS.neon
  const grad = neonGrad(fadeHex(suitHex(face.suit)))
  const glow = DECK.lineGlow > 0
  g.save()
  g.fillStyle = N.body
  g.fillRect(x, y, w, h)
  g.lineWidth = 1
  g.strokeStyle = grad(0.66)
  g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
  if (glow) {
    g.shadowColor = grad(0.7)
    g.shadowBlur = Math.min(4, DECK.lineGlowSize)
  }
  if (face.rank !== 'back' && face.rank !== 'joker') {
    g.fillStyle = grad(0.7)
    g.textAlign = 'left'
    g.textBaseline = 'top'
    const size = Math.round(h * 0.3)
    g.font = `${N.thin ? 400 : 800} ${size}px ${font}`
    const fit = Math.min(1, (w * 0.62) / Math.max(1, g.measureText(face.rank).width))
    g.save()
    g.translate(x + w * 0.14, y + h * 0.1)
    g.scale(fit, 1)
    g.fillText(face.rank, 0, 0)
    g.restore()
    // a thin EMPTY outline, like the big cards: stroke twice as thick, then fill the inside with the
    // body colour (hides the inner lines where the parts of ♣ / ♠ / ♥ overlap)
    suitPath(g, face.suit, x + w * 0.64, y + h * 0.7, h * 0.3)
    g.strokeStyle = grad(0.7)
    g.lineWidth = 2
    g.lineJoin = 'round'
    g.stroke()
    g.shadowBlur = 0
    g.fillStyle = N.body
    g.fill()
  }
  g.restore()
}

/** Paints card pictures on demand and keeps them until the settings change. */
export class DeckPainter {
  private cache = new Map<string, DeckPicture>()
  private key = ''
  constructor(private font: string, private dpr = window.devicePixelRatio || 1) {}

  /** call once per frame: forget the pictures when a setting changed */
  sync() {
    const { show: _s, labels: _l, ...look } = DECK
    const key = JSON.stringify(look) + JSON.stringify(CARDS.neon) + CARDS.fontSize + this.dpr
    if (key !== this.key) {
      this.cache.clear()
      this.key = key
    }
  }

  picture(face: DeckFace): DeckPicture {
    const id = face.rank === 'back' ? 'back' : face.rank === 'joker' ? `joker:${face.suit}` : `${face.rank}:${face.suit}`
    let p = this.cache.get(id)
    if (!p) this.cache.set(id, (p = paintDeckCard(face, this.font, this.dpr)))
    return p
  }

  draw(ctx: CanvasRenderingContext2D, face: DeckFace, x: number, y: number, k: number) {
    const p = this.picture(face)
    ctx.drawImage(p.letters, x, y, p.w * k, p.h * k)
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    if (p.glowA > 0) {
      ctx.globalAlpha = Math.min(1, p.glowA)
      ctx.drawImage(p.glow, x - p.pad * k, y - p.pad * k, (p.w + p.pad * 2) * k, (p.h + p.pad * 2) * k)
    }
    // glow on the suit sign lines only
    if (p.lineGlow && DECK.lineGlow > 0)
      for (let a = DECK.lineGlow; a > 0; a -= 1) {
        ctx.globalAlpha = Math.min(1, a)
        ctx.drawImage(p.lineGlow, x - p.lpad * k, y - p.lpad * k, (p.w + p.lpad * 2) * k, (p.h + p.lpad * 2) * k)
      }
    ctx.restore()
  }
}

// ---------------------------------------------------------------- studio scene

export function allDeckFaces(): DeckFace[] {
  const out: DeckFace[] = []
  for (const s of DECK_SUITS) for (const r of DECK_RANKS) out.push({ suit: s, rank: r })
  out.push({ suit: 'hearts', rank: 'joker' }, { suit: 'spades', rank: 'joker' }, { suit: 'spades', rank: 'back' })
  return out
}

const SOME: DeckFace[] = [
  { suit: 'hearts', rank: 'A' },
  { suit: 'spades', rank: '7' },
  { suit: 'diamonds', rank: '10' },
  { suit: 'clubs', rank: '5' },
  { suit: 'hearts', rank: 'K' },
  { suit: 'spades', rank: 'Q' },
  { suit: 'diamonds', rank: 'J' },
  { suit: 'hearts', rank: 'joker' },
  { suit: 'spades', rank: 'back' },
]

/** Studio: shows the deck; the card under the mouse lifts a little. Returns stop(). */
export function startDeck(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const font = getComputedStyle(canvas).fontFamily || 'monospace'
  const painter = new DeckPainter(font)
  type Spot = { face: DeckFace; x: number; y: number; lift: number }
  let spots: Spot[] = []
  let k = 1
  let layoutKey = ''
  let mx = -1, my = -1, W = 0, H = 0

  const layout = () => {
    painter.sync()
    const faces = DECK.show === 'all' ? allDeckFaces() : SOME
    const p = painter.picture(faces[0])
    const gap = DECK.labels ? 22 : 14
    let perRow = Math.max(1, Math.floor((W - gap) / (p.w + gap)))
    k = 1
    if (DECK.show === 'all') {
      perRow = 13
      k = Math.min(1, (W - gap * (perRow + 1)) / (perRow * p.w), (H - gap * 6) / (5 * (p.h + (DECK.labels ? 18 : 4))))
    }
    const rows = Math.ceil(faces.length / perRow)
    const rowH = p.h * k + gap + (DECK.labels ? 16 : 0)
    const top = Math.max(gap + 12, (H - rows * rowH) / 2)
    spots = faces.map((f, i) => {
      const col = i % perRow, row = Math.floor(i / perRow)
      const inRow = Math.min(perRow, faces.length - row * perRow)
      const left = (W - inRow * (p.w * k + gap) + gap) / 2
      return { face: f, x: left + col * (p.w * k + gap), y: top + row * rowH, lift: 0 }
    })
  }

  const resize = () => {
    W = canvas.clientWidth
    H = canvas.clientHeight
    const dpr = window.devicePixelRatio || 1
    canvas.width = W * dpr
    canvas.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    layoutKey = ''
  }
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    mx = e.clientX - r.left
    my = e.clientY - r.top
  }
  const onLeave = () => (mx = my = -1)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerleave', onLeave)
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()

  let last = performance.now()
  let raf = 0
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    painter.sync()
    const key = `${W}x${H}|${DECK.show}|${CARDS.neon.cols}|${CARDS.neon.rows}|${CARDS.fontSize}|${DECK.labels}|${JSON.stringify(CARDS.neon)}|${JSON.stringify(DECK)}`
    if (key !== layoutKey) {
      layoutKey = key
      layout()
    }
    ctx.clearRect(0, 0, W, H)
    spots.forEach((s) => {
      const p = painter.picture(s.face)
      const over = mx >= s.x && mx <= s.x + p.w * k && my >= s.y - s.lift && my <= s.y + p.h * k
      s.lift += ((over ? 10 : 0) - s.lift) * Math.min(1, dt * 14)
      painter.draw(ctx, s.face, s.x, s.y - s.lift, k)
      if (DECK.labels) {
        ctx.font = `${Math.max(9, 12 * k)}px ${font}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.fillStyle = deckColor(s.face)
        ctx.fillText(deckLabel(s.face), s.x + (p.w * k) / 2, s.y + p.h * k + 8 * k)
      }
    })
  }
  raf = requestAnimationFrame(frame)

  return () => {
    cancelAnimationFrame(raf)
    ro.disconnect()
    canvas.removeEventListener('pointermove', onMove)
    canvas.removeEventListener('pointerleave', onLeave)
  }
}
