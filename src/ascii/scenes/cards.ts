// UFO CARDS — the playing cards of the card game "UFO", drawn in the "living letters"
// style (vault/Design.md): small light letters, every letter its own gradient colour by
// the light, soft glow on the bright letters, a few letters flash now and then, a solid
// dark body and thin dark frames between the parts.
//
// How a card is made (once, then cached as a picture):
//  1. Every part of the card (number, ring, saucer, its lights …) is drawn with normal
//     canvas paths/text on a hidden "mask" canvas (6 x 10 mask pixels per letter cell).
//  2. Per letter cell we measure how much of each part covers it -> the cell belongs to
//     the part that covers it most.
//  3. Edge cells get round letters (o e), inside cells get letters by the light (: ; = + *),
//     cells next to a part stay empty (thin dark frame), the rest is a faint halo + stars.
// Settings: CARDS below (final values: src/ascii/final.json "cards").

import { applyFinal } from '../tune'

export type CardColor = 'red' | 'blue' | 'green' | 'pink' | 'wild'
export type CardKind =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'skip' | 'reverse' | 'draw2' | 'wild' | 'draw4' | 'back'
export type CardFace = { color: CardColor; kind: CardKind }

export const SUITS = ['red', 'blue', 'green', 'pink'] as const

export const CARDS = {
  fontSize: 5, // letter size (px), same as the aquarium
  cols: 40, // card width in letters
  rows: 36, // card height in letters (40 x 36 letters = 2 : 3 card)
  radius: 3, // round corners (letters)
  body: '#08080b', // solid dark card body
  // colours (soft pastels, like the app's tint colours)
  red: '#f0caca',
  blue: '#c9d7f0',
  green: '#c9e6cd',
  pink: '#f0c9e3',
  white: '#e8e8f2', // card back + saucer body
  shadow: 0.5, // how dark + vivid the shadow end of each gradient is
  light: 0.35, // how close to white the light end is
  // letters
  inside: ':;=+*', // inside a part, dark -> bright
  edge: 'oe', // outline letters
  frame: 'oe', // card border letters
  frameBright: 0.7,
  // the big symbol
  symbolSize: 0.46, // part of the card height
  cornerSize: 0.16, // small symbol in two corners (0 = off)
  weight: 0.05, // extra stroke around numbers + lines (thicker = more inside letters)
  minInk: 0.2, // a cell needs this much cover to belong to a part
  // behind the symbol
  halo: 0.62, // halo size (part of the card width)
  haloBright: 0.16,
  haloLetters: '-~',
  stars: 0.035, // part of the empty cells with a star
  // light
  glow: 0.55, // strength of the soft glow on bright letters
  glowSize: 3, // glow blur (px)
  glowFrom: 0.62, // letters brighter than this glow
  flashRate: 1.2, // flashing letters per card per second
  // studio only
  show: 'some', // 'some' = a few cards at real size, 'all' = every card (made smaller)
}
applyFinal(CARDS, 'cards')

// ---------------------------------------------------------------- colours

type RGB = [number, number, number]
const hexRgb = (h: string): RGB => {
  const n = parseInt(h.replace('#', '').padEnd(6, '0').slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const rgbHex = ([r, g, b]: RGB) =>
  '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

function rgbHsl([r, g, b]: RGB): RGB {
  r /= 255; g /= 255; b /= 255
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
  if (mx === mn) return [0, 0, l]
  const d = mx - mn
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h / 6, s, l]
}
function hslRgb([h, s, l]: RGB): RGB {
  if (s === 0) return [l * 255, l * 255, l * 255]
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q
  const f = (t: number) => {
    t = (t + 1) % 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]
}

/** 3-step gradient of a pastel: vivid shadow -> the pastel -> almost white */
function gradient(hex: string) {
  const mid = hexRgb(hex)
  const [h, s, l] = rgbHsl(mid)
  const shadow = hslRgb([h, Math.min(1, s + CARDS.shadow * 0.6), l * (1 - CARDS.shadow * 0.7)])
  const light = mix(mid, [255, 255, 255], CARDS.light)
  return (t: number) => {
    t = Math.max(0, Math.min(1, t))
    return rgbHex(t < 0.55 ? mix(shadow, mid, t / 0.55) : mix(mid, light, (t - 0.55) / 0.45))
  }
}

const suitHex = (c: (typeof SUITS)[number]) => CARDS[c]

// ---------------------------------------------------------------- symbols

/** a drawing in mask pixels, centred on (cx, cy), `s` = symbol height */
type Draw = (g: CanvasRenderingContext2D, cx: number, cy: number, s: number, font: string) => void
/** one part of a card: its drawing and its colour */
type Part = { draw: Draw; hex: string; bright?: number }

const text = (t: string, widen = 1): Draw => (g, cx, cy, s, font) => {
  g.font = `800 ${s}px ${font}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.save()
  g.translate(cx, cy)
  g.scale(widen, 1)
  g.fillText(t, 0, s * 0.04)
  g.lineWidth = s * CARDS.weight
  g.lineJoin = 'round'
  g.strokeText(t, 0, s * 0.04)
  g.restore()
}

/** 6 and 9 get a short bar under them so they can't be mixed up */
const digit = (d: string): Draw => (g, cx, cy, s, font) => {
  text(d)(g, cx, cy, s, font)
  if (d === '6' || d === '9') g.fillRect(cx - s * 0.22, cy + s * 0.47, s * 0.44, s * 0.1)
}

const skip: Draw = (g, cx, cy, s) => {
  const r = s * 0.4
  g.lineWidth = s * (0.12 + CARDS.weight)
  g.beginPath()
  g.arc(cx, cy, r, 0, Math.PI * 2)
  g.stroke()
  g.beginPath()
  g.moveTo(cx - r * 0.7, cy + r * 0.7)
  g.lineTo(cx + r * 0.7, cy - r * 0.7)
  g.stroke()
}

/** two arrows: the top one points right, the bottom one left */
const reverse: Draw = (g, cx, cy, s) => {
  const len = s * 0.78, th = s * (0.1 + CARDS.weight), head = s * 0.2
  for (const dir of [1, -1]) {
    const y = cy - dir * s * 0.2
    const tip = cx + (dir * len) / 2, tail = cx - (dir * len) / 2
    g.fillRect(Math.min(tail, tip - dir * head), y - th / 2, Math.abs(len - head), th)
    g.beginPath()
    g.moveTo(tip, y)
    g.lineTo(tip - dir * head * 1.3, y - head)
    g.lineTo(tip - dir * head * 1.3, y + head)
    g.closePath()
    g.fill()
  }
}

/** flying saucer: dome + disc (the body) */
const saucerBody: Draw = (g, cx, cy, s) => {
  g.beginPath()
  g.ellipse(cx, cy - s * 0.1, s * 0.2, s * 0.2, 0, Math.PI, 0) // dome
  g.fill()
  g.beginPath()
  g.ellipse(cx, cy + s * 0.04, s * 0.48, s * 0.14, 0, 0, Math.PI * 2) // disc
  g.fill()
}
/** one of the four lights on the disc (i = 0..3) */
const saucerLight = (i: number): Draw => (g, cx, cy, s) => {
  const x = cx + (i - 1.5) * s * 0.22
  g.beginPath()
  g.ellipse(x, cy + s * 0.2, s * 0.075, s * 0.075, 0, 0, Math.PI * 2)
  g.fill()
}
/** the light beam under the saucer (back of the card) */
const beam: Draw = (g, cx, cy, s) => {
  g.beginPath()
  g.moveTo(cx - s * 0.16, cy + s * 0.22)
  g.lineTo(cx + s * 0.16, cy + s * 0.22)
  g.lineTo(cx + s * 0.42, cy + s * 0.95)
  g.lineTo(cx - s * 0.42, cy + s * 0.95)
  g.closePath()
  g.fill()
}

/** a draw shifted / scaled inside the symbol box */
const at = (d: Draw, dx: number, dy: number, k = 1): Draw => (g, cx, cy, s, f) => d(g, cx + dx * s, cy + dy * s, s * k, f)

/** "+4": every letter column in one of the four suit colours (clip to a band) */
const band = (d: Draw, i: number, n: number, w: number): Draw => (g, cx, cy, s, f) => {
  g.save()
  g.beginPath()
  const x0 = cx - (w * s) / 2 + (i * w * s) / n
  g.rect(x0, cy - s, (w * s) / n, s * 2)
  g.clip()
  d(g, cx, cy, s, f)
  g.restore()
}

function partsOf(face: CardFace): Part[] {
  const hex = face.color === 'wild' ? CARDS.white : suitHex(face.color)
  const k = face.kind
  if (/^[0-9]$/.test(k)) return [{ draw: digit(k), hex }]
  if (k === 'skip') return [{ draw: skip, hex }]
  if (k === 'reverse') return [{ draw: reverse, hex }]
  if (k === 'draw2') return [{ draw: text('+2', 0.9), hex }]
  if (k === 'wild')
    return [
      { draw: at(saucerBody, 0, -0.05, 1.25), hex: CARDS.white },
      ...SUITS.map((c, i) => ({ draw: at(saucerLight(i), 0, -0.05, 1.25), hex: CARDS[c], bright: 0.15 })),
    ]
  if (k === 'draw4') return SUITS.map((c, i) => ({ draw: band(text('+4', 0.9), i, 4, 1.15), hex: CARDS[c] }))
  // back: saucer with its lights, a beam, and "UFO" under it
  return [
    { draw: at(saucerBody, 0, -0.55, 0.9), hex: CARDS.white },
    ...SUITS.map((c, i) => ({ draw: at(saucerLight(i), 0, -0.55, 0.9), hex: CARDS[c], bright: 0.15 })),
    { draw: at(beam, 0, -0.55, 0.9), hex: CARDS.white, bright: -0.45 },
    { draw: at(text('UFO', 0.95), 0, 0.62, 0.55), hex: CARDS.white },
  ]
}

// ---------------------------------------------------------------- one card

type Lit = { x: number; y: number; ch: string; col: string }
export type CardPicture = {
  /** letters on the solid body, size w x h css px (canvas has dpr pixels) */
  letters: HTMLCanvasElement
  /** blurred bright letters, drawn with 'lighter' on top; pad px bigger on each side */
  glow: HTMLCanvasElement
  pad: number
  w: number
  h: number
  /** letters that may flash (bright symbol letters + stars), positions in css px */
  flashable: Lit[]
}

const hash = (x: number, y: number, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** letter cell size for the current font size */
export function cardCell(font: string) {
  const c = document.createElement('canvas').getContext('2d')!
  c.font = `${CARDS.fontSize}px ${font}`
  return { cw: c.measureText('M').width || CARDS.fontSize * 0.6, ch: CARDS.fontSize }
}

export function paintCard(face: CardFace, font: string, dpr: number): CardPicture {
  const S = CARDS
  const { cw, ch } = cardCell(font)
  const C = Math.max(8, Math.round(S.cols)), R = Math.max(8, Math.round(S.rows))
  const w = C * cw, h = R * ch
  // mask: SX x SY mask pixels per cell (same shape as a letter cell)
  const SY = 10, SX = Math.max(2, Math.round((SY * cw) / ch))
  const MW = C * SX, MH = R * SY

  // --- 1. which cells are on the card, which are its border
  const rad = S.radius * ch
  const onCard = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= C || y >= R) return false
    const px = (x + 0.5) * cw, py = (y + 0.5) * ch
    const qx = Math.max(0, Math.abs(px - w / 2) - (w / 2 - rad)), qy = Math.max(0, Math.abs(py - h / 2) - (h / 2 - rad))
    return qx * qx + qy * qy <= rad * rad
  }
  const isFrame = (x: number, y: number) => {
    if (!onCard(x, y)) return false
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!onCard(x + dx, y + dy)) return true
    return false
  }

  // --- 2. cover of every part per cell
  const parts = partsOf(face)
  const mask = document.createElement('canvas')
  mask.width = MW
  mask.height = MH
  const g = mask.getContext('2d', { willReadFrequently: true })!
  const covers = parts.map((p) => {
    g.clearRect(0, 0, MW, MH)
    g.fillStyle = g.strokeStyle = '#fff'
    g.lineCap = 'round'
    const big = MH * S.symbolSize
    p.draw(g, MW / 2, MH / 2, big, font)
    if (S.cornerSize > 0 && face.kind !== 'back') {
      // small symbol top-left, and turned round bottom-right
      const s = MH * S.cornerSize
      const ox = s * 0.5 + SX * 2.5, oy = s * 0.55 + SY * 2
      p.draw(g, ox, oy, s, font)
      g.save()
      g.translate(MW, MH)
      g.rotate(Math.PI)
      p.draw(g, ox, oy, s, font)
      g.restore()
    }
    const data = g.getImageData(0, 0, MW, MH).data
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
  })
  const coverAt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= C || y >= R) return 0
    let m = 0
    for (const c of covers) m = Math.max(m, c[y * C + x])
    return m
  }

  // --- 3. pick a letter + colour for every cell
  const grads = parts.map((p) => gradient(p.hex))
  const suitGrad = SUITS.map((c) => gradient(CARDS[c]))
  const cardGrad = face.color === 'wild' || face.kind === 'back' ? gradient(CARDS.white) : gradient(suitHex(face.color))
  /** colour of the border / halo at a cell: wild + back cards cycle the four suits */
  const ringGrad = (x: number, y: number) => {
    if (face.kind === 'back') return cardGrad
    if (face.color !== 'wild') return cardGrad
    const a = Math.atan2((y + 0.5) * ch - h / 2, (x + 0.5) * cw - w / 2)
    return suitGrad[Math.floor(((a / (Math.PI * 2) + 1.125) % 1) * 4) % 4]
  }

  type Cell = { x: number; y: number; ch: string; col: string; a: number; b: number }
  const cells: Cell[] = []
  const flashable: Lit[] = []
  const ink = S.minInk
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      if (!onCard(x, y)) continue
      const r = hash(x, y)
      if (isFrame(x, y)) {
        const fl = S.frame || 'o'
        const t = S.frameBright * (0.85 + 0.15 * r)
        cells.push({ x, y, ch: fl[Math.floor(r * fl.length)], col: ringGrad(x, y)(t), a: 1, b: t * 0.8 })
        continue
      }
      // the part that covers this cell most
      let best = -1, bc = 0
      covers.forEach((c, i) => {
        if (c[y * C + x] > bc) (bc = c[y * C + x]), (best = i)
      })
      if (best >= 0 && bc >= ink) {
        const edge = bc < 0.5 || coverAt(x - 1, y) < ink || coverAt(x + 1, y) < ink || coverAt(x, y - 1) < ink || coverAt(x, y + 1) < ink
        // light from the top-left, a bit brighter where the part is solid
        let t = 0.88 - 0.6 * ((x / C) * 0.35 + (y / R) * 0.65) + (bc - 0.7) * 0.2 + (parts[best].bright ?? 0)
        if (edge) t += 0.1
        t = Math.max(0.05, Math.min(1, t + (r - 0.5) * 0.12))
        const ramp = S.inside || '+'
        const el = S.edge || 'o'
        const letter = edge ? el[Math.floor(hash(x, y, 1) * el.length)] : ramp[Math.min(ramp.length - 1, Math.floor(t * ramp.length))]
        const col = grads[best](t)
        cells.push({ x, y, ch: letter, col, a: 1, b: t })
        if (t > S.glowFrom) flashable.push({ x: (x + 0.5) * cw, y: (y + 0.5) * ch, ch: letter, col })
        continue
      }
      // thin dark frame around every part
      let near = false
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (coverAt(x + dx, y + dy) >= ink) near = true
      if (near) continue
      // faint halo behind the symbol, stars elsewhere
      const nx = ((x + 0.5) * cw - w / 2) / ((w * S.halo) / 2)
      const ny = ((y + 0.5) * ch - h / 2) / ((w * S.halo) / 2)
      const d = Math.sqrt(nx * nx + ny * ny)
      if (d < 1 && face.kind !== 'back') {
        const t = Math.pow(1 - d, 1.5)
        const hl = S.haloLetters || '-'
        if (t * S.haloBright > 0.02)
          cells.push({ x, y, ch: hl[Math.floor(r * hl.length)], col: ringGrad(x, y)(0.35 + 0.4 * t), a: Math.min(1, t * S.haloBright * 2.2), b: 0 })
        continue
      }
      if (hash(x, y, 2) < S.stars) {
        const star = hash(x, y, 3) < 0.15 ? '*' : hash(x, y, 4) < 0.5 ? '.' : "'"
        const col = ringGrad(x, y)(0.7)
        cells.push({ x, y, ch: star, col, a: 0.35 + 0.3 * r, b: 0 })
        flashable.push({ x: (x + 0.5) * cw, y: (y + 0.5) * ch, ch: star, col })
      }
    }

  // --- 4. paint: body, letters, glow
  const letters = document.createElement('canvas')
  letters.width = Math.ceil(w * dpr)
  letters.height = Math.ceil(h * dpr)
  const lc = letters.getContext('2d')!
  lc.scale(dpr, dpr)
  lc.fillStyle = S.body
  lc.beginPath()
  lc.roundRect(0, 0, w, h, rad)
  lc.fill()
  lc.font = `${S.fontSize}px ${font}`
  lc.textAlign = 'center'
  lc.textBaseline = 'middle'
  for (const c of cells) {
    lc.globalAlpha = c.a
    lc.fillStyle = c.col
    lc.fillText(c.ch, (c.x + 0.5) * cw, (c.y + 0.5) * ch)
  }
  lc.globalAlpha = 1

  // glow = the bright letters only, blurred
  const pad = Math.ceil(S.glowSize * 3)
  const src = document.createElement('canvas')
  src.width = Math.ceil((w + pad * 2) * dpr)
  src.height = Math.ceil((h + pad * 2) * dpr)
  const sc = src.getContext('2d')!
  sc.scale(dpr, dpr)
  sc.font = lc.font
  sc.textAlign = 'center'
  sc.textBaseline = 'middle'
  for (const c of cells) {
    if (c.b < S.glowFrom) continue
    sc.fillStyle = c.col
    sc.fillText(c.ch, pad + (c.x + 0.5) * cw, pad + (c.y + 0.5) * ch)
  }
  const glow = document.createElement('canvas')
  glow.width = src.width
  glow.height = src.height
  const gc = glow.getContext('2d')!
  gc.filter = `blur(${S.glowSize * dpr}px)`
  gc.drawImage(src, 0, 0)

  return { letters, glow, pad, w, h, flashable }
}

// ---------------------------------------------------------------- drawing cards

type Flash = { lit: Lit; t: number; dur: number }
/** a card on a table: where it is + its own flashing letters */
export type CardSprite = { face: CardFace; x: number; y: number; scale: number; lift: number; flashes: Flash[]; nextFlash: number }

export const newSprite = (face: CardFace, x = 0, y = 0, scale = 1): CardSprite => ({
  face, x, y, scale, lift: 0, flashes: [], nextFlash: Math.random(),
})

/** Paints card pictures on demand and keeps them until the settings change. */
export class CardPainter {
  private cache = new Map<string, CardPicture>()
  private key = ''
  constructor(private font: string, private dpr = window.devicePixelRatio || 1) {}

  picture(face: CardFace): CardPicture {
    const { show: _show, flashRate: _f, glow: _g, ...look } = CARDS
    const key = JSON.stringify(look) + this.dpr
    if (key !== this.key) {
      this.cache.clear()
      this.key = key
    }
    const id = face.color + ':' + face.kind
    let p = this.cache.get(id)
    if (!p) this.cache.set(id, (p = paintCard(face, this.font, this.dpr)))
    return p
  }

  /** draw one card (x, y = its top-left in css px), with glow and flashing letters */
  draw(ctx: CanvasRenderingContext2D, s: CardSprite, dt: number) {
    const p = this.picture(s.face)
    const k = s.scale
    const x = s.x, y = s.y - s.lift
    ctx.drawImage(p.letters, x, y, p.w * k, p.h * k)
    if (CARDS.glow > 0) {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = Math.min(1, CARDS.glow)
      ctx.drawImage(p.glow, x - p.pad * k, y - p.pad * k, (p.w + p.pad * 2) * k, (p.h + p.pad * 2) * k)
      ctx.restore()
    }
    // a few letters flash now and then (fixed on the card)
    s.nextFlash -= dt
    if (s.nextFlash <= 0 && p.flashable.length) {
      s.flashes.push({ lit: p.flashable[Math.floor(Math.random() * p.flashable.length)], t: 0, dur: 0.25 + Math.random() * 0.45 })
      s.nextFlash = (0.3 + Math.random() * 1.4) / Math.max(0.05, CARDS.flashRate)
    }
    if (!s.flashes.length) return
    ctx.save()
    ctx.font = `${CARDS.fontSize * k}px ${this.font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.globalCompositeOperation = 'lighter'
    s.flashes = s.flashes.filter((f) => {
      f.t += dt
      if (f.t >= f.dur) return false
      const a = Math.sin((Math.PI * f.t) / f.dur)
      ctx.globalAlpha = a
      ctx.shadowColor = f.lit.col
      ctx.shadowBlur = 6 * k
      ctx.fillStyle = '#ffffff'
      ctx.fillText(f.lit.ch, x + f.lit.x * k, y + f.lit.y * k)
      return true
    })
    ctx.restore()
  }
}

// ---------------------------------------------------------------- studio scene

/** every kind of card once per colour (+ wild, +4, back) */
export function allFaces(): CardFace[] {
  const out: CardFace[] = []
  const kinds: CardKind[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2']
  for (const c of SUITS) for (const k of kinds) out.push({ color: c, kind: k })
  out.push({ color: 'wild', kind: 'wild' }, { color: 'wild', kind: 'draw4' }, { color: 'wild', kind: 'back' })
  return out
}

const SOME: CardFace[] = [
  { color: 'red', kind: '7' },
  { color: 'blue', kind: 'skip' },
  { color: 'green', kind: 'reverse' },
  { color: 'pink', kind: 'draw2' },
  { color: 'wild', kind: 'wild' },
  { color: 'wild', kind: 'draw4' },
  { color: 'wild', kind: 'back' },
  { color: 'blue', kind: '0' },
  { color: 'pink', kind: '6' },
  { color: 'green', kind: '9' },
]

/** Studio: shows the cards; the card under the mouse lifts a little. Returns stop(). */
export function startCards(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const font = getComputedStyle(canvas).fontFamily || 'monospace'
  const painter = new CardPainter(font)
  let sprites: CardSprite[] = []
  let layoutKey = ''
  let mx = -1, my = -1
  let W = 0, H = 0

  const layout = () => {
    const faces = CARDS.show === 'all' ? allFaces() : SOME
    const p = painter.picture(faces[0])
    const gap = 14
    // 'some' = real size; 'all' = shrink until every card fits
    let k = 1
    let perRow = Math.max(1, Math.floor((W - gap) / (p.w + gap)))
    if (CARDS.show === 'all') {
      perRow = 13
      k = Math.min(1, (W - gap * (perRow + 1)) / (perRow * p.w), (H - gap * 6) / (5 * (p.h + 4)))
    }
    const rows = Math.ceil(faces.length / perRow)
    const top = Math.max(gap + 12, (H - rows * (p.h * k + gap)) / 2)
    sprites = faces.map((f, i) => {
      const col = i % perRow, row = Math.floor(i / perRow)
      const inRow = Math.min(perRow, faces.length - row * perRow)
      const left = (W - inRow * (p.w * k + gap) + gap) / 2
      return newSprite(f, left + col * (p.w * k + gap), top + row * (p.h * k + gap), k)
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
    const key = `${W}x${H}|${CARDS.show}|${CARDS.cols}|${CARDS.rows}|${CARDS.fontSize}`
    if (key !== layoutKey) {
      layoutKey = key
      layout()
    }
    ctx.clearRect(0, 0, W, H)
    for (const s of sprites) {
      const p = painter.picture(s.face)
      const over = mx >= s.x && mx <= s.x + p.w * s.scale && my >= s.y - s.lift && my <= s.y + p.h * s.scale
      // smooth lift towards the goal
      s.lift += ((over ? 10 : 0) - s.lift) * Math.min(1, dt * 14)
      painter.draw(ctx, s, dt)
    }
  }
  raf = requestAnimationFrame(frame)

  return () => {
    cancelAnimationFrame(raf)
    ro.disconnect()
    canvas.removeEventListener('pointermove', onMove)
    canvas.removeEventListener('pointerleave', onLeave)
  }
}
