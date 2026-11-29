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

export type CardColor = 'red' | 'blue' | 'yellow' | 'green' | 'wild'
export type CardKind =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'skip' | 'reverse' | 'draw2' | 'wild' | 'draw4' | 'back'
export type CardFace = { color: CardColor; kind: CardKind }

export const SUITS = ['red', 'blue', 'yellow', 'green'] as const

export const CARDS = {
  style: 'neon', // 'neon' = glowing CRT cards full of letters, 'soft' = the first pastel cards
  fontSize: 5, // letter size (px), same as the aquarium
  cols: 40, // card width in letters
  rows: 36, // card height in letters (40 x 36 letters = 2 : 3 card)
  radius: 3, // round corners (letters)
  body: '#08080b', // solid dark card body
  // colours (soft pastels, like the app's tint colours)
  red: '#f0caca',
  blue: '#c9d7f0',
  yellow: '#f0e6c0',
  green: '#c9e6cd',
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
  weight: 0.08, // extra stroke around numbers + lines (thicker = more inside letters)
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
  flashRate: 0, // flashing letters per card per second (0 = off)
  // ---- 'neon' style (own size + colours; fontSize, weight, minInk and flashRate are shared)
  neon: {
    cols: 46, // card width in letters
    rows: 41, // card height in letters (46 x 41 = 2 : 3)
    radius: 0, // round corners (letters), 0 = sharp corners like the app
    body: '#000000', // pitch black like the app background
    // sharp, saturated colours (like the reference picture)
    red: '#ff2b2b',
    blue: '#1e9bff',
    yellow: '#ffd21a',
    green: '#22e05a',
    white: '#f2f2ff',
    lines: true, // border + porthole as thin clean lines (like the app), false = made of letters
    lineWidth: 1, // thin line width (px)
    fade: 0.45, // mix every colour toward the card body (0 = full colour, higher = paler, like the app lines)
    thin: true, // thin (normal weight) letters instead of bold
    border: 1.6, // letter border thickness (letter heights), when lines is off
    borderLetters: '#@',
    ring: 0.35, // porthole in the middle: half width, part of the card width (0 = off)
    ringTall: 1.35, // porthole height / width (1 = circle, more = upright ellipse)
    glyph: true, // big symbol = one clean thin glyph (false = made of letters)
    ringWidth: 1.7, // porthole line thickness (letter heights)
    symbolSize: 0.3, // big symbol, part of the card height
    heavy: '@#', // solid inside of the symbol
    soft: '@#', // its edge (same as solid = clean)
    solidFrom: 0.5, // a symbol cell needs this much cover (higher = clean edge, no thin outline)
    box: 0.19, // corner signs: height, part of the card height (0 = off)
    boxFrame: false, // a frame around the corner signs
    field: '@%#&*+=$0123456789ABCDEFGHKLMNPRSTUVXYZ', // letters that fill the card
    fieldDensity: 0, // part of the empty cells with a background letter (0 = clean, empty card)
    fieldBright: 0.42, // field brightness
    fieldInside: 0, // field inside the porthole (x field brightness)
    patches: 0, // brighter / darker patches in the field (0 = even)
    wheel: 0.55, // card back: colour wheel radius (x symbol size)
    fillBright: 1, // shapes filled with noisy letters (back wheel, colour squares): brightness
    backField: false, // card back: fill with letters too (false = only the colour wheel)
    dots: 0, // wild cards: coloured lights around the saucer
    scan: 0, // dark scan lines over the card (0 = off)
    glow: 0, // neon glow (0 = off, clean)
    glowSize: 1.5,
    glowFrom: 0.6,
  },
  // studio only
  labels: true, // names under the cards ("RED 5")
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

/** true while a symbol is drawn straight on the card as a clean thin glyph (not made of letters) */
let THIN = false
/** fill a shape, or only its outline in THIN mode */
const paint = (g: CanvasRenderingContext2D) => (THIN ? g.stroke() : g.fill())

const text = (t: string, widen = 1): Draw => (g, cx, cy, s, font) => {
  g.font = `${THIN ? 400 : 800} ${s}px ${font}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.save()
  g.translate(cx, cy)
  g.scale(widen, 1)
  g.fillText(t, 0, s * 0.04)
  if (!THIN) {
    g.lineWidth = s * CARDS.weight
    g.lineJoin = 'round'
    g.strokeText(t, 0, s * 0.04)
  }
  g.restore()
}

/** 6 and 9 get a short bar under them so they can't be mixed up */
const digit = (d: string): Draw => (g, cx, cy, s, font) => {
  text(d)(g, cx, cy, s, font)
  if (d === '6' || d === '9') g.fillRect(cx - s * 0.22, cy + s * 0.47, s * 0.44, s * (THIN ? 0.05 : 0.1))
}

const skip: Draw = (g, cx, cy, s) => {
  const r = s * 0.4
  g.lineWidth = THIN ? s * 0.07 : s * (0.12 + CARDS.weight)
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
  const len = s * 0.78, th = THIN ? s * 0.07 : s * (0.1 + CARDS.weight), head = THIN ? s * 0.15 : s * 0.2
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
  paint(g)
  g.beginPath()
  g.ellipse(cx, cy + s * 0.04, s * 0.48, s * 0.14, 0, 0, Math.PI * 2) // disc
  paint(g)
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
  /** glow strength for this style */
  glowA: number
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

function paintSoft(face: CardFace, font: string, dpr: number): CardPicture {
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

  return { letters, glow, pad, glowA: S.glow, w, h, flashable }
}

// ---------------------------------------------------------------- neon style
// Like an old CRT screen: the card is full of random letters in its colour (patchy),
// a bright glowing border, a round porthole in the middle with a solid symbol,
// small framed boxes in two corners, and thin dark scan lines.

export function paintCard(face: CardFace, font: string, dpr: number): CardPicture {
  return CARDS.style === 'soft' ? paintSoft(face, font, dpr) : paintNeon(face, font, dpr)
}

/** label for the corner boxes */
const cornerLabel = (k: CardKind) =>
  /^[0-9]$/.test(k) ? k : k === 'skip' ? 'S' : k === 'reverse' ? 'R' : k === 'draw2' ? '+2' : k === 'wild' ? 'W' : k === 'draw4' ? '+4' : ''

/** card name for the studio labels: "RED 5", "BLUE SKIP" */
export function faceLabel(f: CardFace) {
  const k = f.kind === 'draw2' ? '+2' : f.kind === 'draw4' ? 'WILD +4' : f.kind === 'wild' ? 'WILD' : f.kind === 'back' ? 'BACK' : f.kind.toUpperCase()
  return f.color === 'wild' ? k : `${f.color.toUpperCase()} ${k}`
}

/** main colour of a card in the current style */
export function faceColor(f: CardFace) {
  const pal = CARDS.style === 'soft' ? CARDS : CARDS.neon
  const hex = f.color === 'wild' ? pal.white : pal[f.color]
  return CARDS.style === 'soft' ? hex : rgbHex(mix(hexRgb(hex), hexRgb(CARDS.neon.body), Math.max(0, Math.min(1, CARDS.neon.fade))))
}

function neonGrad(hex: string) {
  const mid = hexRgb(hex)
  const dark = mix(mid, [0, 0, 0], 0.6)
  const light = mix(mid, [255, 255, 255], 0.35)
  return (t: number) => {
    t = Math.max(0, Math.min(1, t))
    return rgbHex(t < 0.6 ? mix(dark, mid, t / 0.6) : mix(mid, light, (t - 0.6) / 0.4))
  }
}

/** a card colour faded toward the card body, exactly like on the cards */
export const fadeHex = (hex: string) =>
  rgbHex(mix(hexRgb(hex), hexRgb(CARDS.neon.body), Math.max(0, Math.min(1, CARDS.neon.fade))))

/** one letter of a "filled with noisy letters" shape (card back wheel, colour squares): same look everywhere */
function noiseLetter(hex: string, x: number, y: number, seed: number) {
  const N = CARDS.neon
  const set = N.field || '#'
  const r = hash(x + seed * 131, y + seed * 71, 21)
  return {
    ch: set[Math.floor(hash(x + seed * 131, y + seed * 71, 22) * set.length)],
    col: neonGrad(fadeHex(hex))(0.72 + 0.12 * r), // as bright as the corner signs
    a: Math.min(1, N.fillBright * (0.85 + 0.15 * r)),
  }
}

/** A box full of small noisy letters in one colour, with a thin sharp frame
 *  (the colour pick squares). Same letters, colours and line as the cards. */
export function paintLetterBox(canvas: HTMLCanvasElement, hex: string, w: number, h: number, font: string, seed = 1, size = 3) {
  const N = CARDS.neon
  const dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  const g = canvas.getContext('2d')!
  g.setTransform(dpr, 0, 0, dpr, 0, 0)
  g.fillStyle = N.body
  g.fillRect(0, 0, w, h)
  // small letters (size px) filling the whole inside evenly up to the frame (cut at the edge, no empty strip)
  g.font = `${N.thin ? '' : 'bold '}${size}px ${font}`
  const cw = g.measureText('M').width || size * 0.6
  const ch = size
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const pad = N.lineWidth + 0.5
  g.save()
  g.beginPath()
  g.rect(pad, pad, w - pad * 2, h - pad * 2)
  g.clip()
  const cols = Math.ceil((w - pad * 2) / cw), rows = Math.ceil((h - pad * 2) / ch)
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const l = noiseLetter(hex, x, y, seed)
      g.globalAlpha = l.a
      g.fillStyle = l.col
      g.fillText(l.ch, pad + (x + 0.5) * cw, pad + (y + 0.5) * ch)
    }
  g.restore()
  g.globalAlpha = 1
  g.lineWidth = N.lineWidth
  g.strokeStyle = neonGrad(fadeHex(hex))(0.66)
  g.strokeRect(N.lineWidth / 2, N.lineWidth / 2, w - N.lineWidth, h - N.lineWidth)
}

/** smooth value noise 0..1 (for the bright / dark patches of the field) */
function patchNoise(x: number, y: number, seed: number) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const a = hash(xi, yi, seed), b = hash(xi + 1, yi, seed), c = hash(xi, yi + 1, seed), d = hash(xi + 1, yi + 1, seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

function paintNeon(face: CardFace, font: string, dpr: number): CardPicture {
  const N = CARDS.neon
  const { cw, ch } = cardCell(font)
  const C = Math.max(10, Math.round(N.cols)), R = Math.max(10, Math.round(N.rows))
  const w = C * cw, h = R * ch
  const SY = 10, SX = Math.max(2, Math.round((SY * cw) / ch))
  const MW = C * SX, MH = R * SY
  const kx = MW / w, ky = MH / h // css px -> mask px
  const wild = face.color === 'wild'
  const back = face.kind === 'back'
  /** a colour faded toward the card body (thin + pale, like the app's lines) */
  const F = (hex: string) => rgbHex(mix(hexRgb(hex), hexRgb(N.body), Math.max(0, Math.min(1, N.fade))))
  const main = F(wild ? N.white : N[face.color as (typeof SUITS)[number]])
  const grad = neonGrad(main)
  const suitG = SUITS.map((c) => neonGrad(F(N[c])))
  const seed = 1 + Math.floor(hash(face.color.charCodeAt(0) * 31 + face.color.length, face.kind.charCodeAt(0) * 17 + face.kind.length, 7) * 997)
  /** random 0..1 per cell, different on every card */
  const rnd = (x: number, y: number, k: number) => hash(x + seed * 101, y + seed * 59, k)

  // --- shapes in css px
  const rad = N.radius * ch
  /** signed distance to the card edge (negative = inside) */
  const sdCard = (px: number, py: number) => {
    const qx = Math.abs(px - w / 2) - (w / 2 - rad), qy = Math.abs(py - h / 2) - (h / 2 - rad)
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad
  }
  const bT = N.lines ? N.lineWidth : N.border * ch
  const ringR = back ? 0 : N.ring * w, ringY = ringR * Math.max(0.3, N.ringTall), ringT = N.lines ? N.lineWidth / 2 : (N.ringWidth * ch) / 2
  // corner boxes (top-left + bottom-right, both upright)
  const bh = N.box * h, bw = bh * 0.8
  const m0 = bT + ch * 1.3
  const boxes = back || N.box <= 0 ? [] : [{ x: m0, y: m0 }, { x: w - m0 - bw, y: h - m0 - bh }]
  const inBox = (px: number, py: number, grow = 0) =>
    boxes.findIndex((b) => px >= b.x - grow && px <= b.x + bw + grow && py >= b.y - grow && py <= b.y + bh + grow)

  // --- parts on the mask: the big symbol (+ wild lights), then the corner labels
  /** fill = the part is filled with noisy letters + a thin outline (back wheel) */
  type NPart = { draw: Draw; hex: string; rainbow?: boolean; fill?: boolean }
  const big = MH * N.symbolSize
  /** css px -> drawing units (mask while measuring, 1 when drawn straight on the card) */
  let ux = kx, uy = ky
  const parts: NPart[] = []
  const k = face.kind
  /** coloured lights in a circle (radius r in css px) around the middle */
  const dotsAround = (r: number) => {
    const n = Math.max(0, Math.round(N.dots))
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / n
      const dot: Draw = (g, cx, cy, s) => {
        g.beginPath()
        g.arc(cx + Math.cos(a) * r * ux, cy + Math.sin(a) * r * (ringY / Math.max(1e-6, ringR)) * uy, s * 0.065, 0, Math.PI * 2)
        g.fill()
      }
      parts.push({ draw: dot, hex: N[SUITS[i % 4]] })
    }
  }
  if (/^[0-9]$/.test(k)) parts.push({ draw: digit(k), hex: main })
  else if (k === 'skip') parts.push({ draw: skip, hex: main })
  else if (k === 'reverse') parts.push({ draw: reverse, hex: main })
  else if (k === 'draw2') parts.push({ draw: text('+2', 0.9), hex: main })
  else if (k === 'wild') {
    parts.push({ draw: at(saucerBody, 0, 0.02, 0.85), hex: N.white })
    dotsAround(ringR * 0.66)
  } else if (k === 'draw4') {
    parts.push({ draw: text('+4', 0.72), hex: N.white })
    dotsAround(ringR * 0.68)
  } else {
    // back: only a 4-colour wheel (four quarters with a thin black gap between them)
    SUITS.forEach((c, i) => {
      const a0 = -Math.PI * 0.75 + (i * Math.PI) / 2, a1 = a0 + Math.PI / 2, mid = (a0 + a1) / 2
      const wedge: Draw = (g, cx, cy, s) => {
        const r = s * N.wheel, gap = s * 0.025
        const ox = cx + Math.cos(mid) * gap, oy = cy + Math.sin(mid) * gap
        g.beginPath()
        g.moveTo(ox, oy)
        g.arc(ox, oy, r, a0, a1)
        g.closePath()
        paint(g) // letters inside come from the cells; here only the outline
      }
      parts.push({ draw: wedge, hex: N[c], fill: true })
    })
  }
  const label = cornerLabel(k)
  const labelParts: NPart[] = []

  const mask = document.createElement('canvas')
  mask.width = MW
  mask.height = MH
  const g = mask.getContext('2d', { willReadFrequently: true })!
  const cover = (p: NPart) => {
    g.clearRect(0, 0, MW, MH)
    g.fillStyle = g.strokeStyle = '#fff'
    g.lineCap = 'round'
    p.draw(g, MW / 2, MH / 2, big, font)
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
  }
  const all = [...parts, ...labelParts]
  const covers = all.map(cover)
  const ink = CARDS.minInk
  /** cover of the big symbol only (not the corner labels) */
  const symbolAt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= C || y >= R) return 0
    let m = 0
    for (let i = 0; i < parts.length; i++) m = Math.max(m, covers[i][y * C + x])
    return m
  }

  // --- letters
  type Cell = { x: number; y: number; ch: string; col: string; a: number; b: number }
  const cells: Cell[] = []
  const flashable: Lit[] = []
  const pick = (set: string, r: number) => (set || '#')[Math.floor(r * (set || '#').length)]
  const lit = (x: number, y: number, c2: string, col: string) => flashable.push({ x: (x + 0.5) * cw, y: (y + 0.5) * ch, ch: c2, col })
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      const px = (x + 0.5) * cw, py = (y + 0.5) * ch
      const sd = sdCard(px, py)
      if (sd > 0) continue
      const r = rnd(x, y, seed)
      /** frame colour: the suit colour, or the four suits around the card (wild / back) */
      const ringCol = (t: number) =>
        wild || back ? suitG[Math.floor(((Math.atan2(py - h / 2, px - w / 2) / (Math.PI * 2) + 1.125) % 1) * 4) % 4](t) : grad(t)
      // 1. bright border
      if (-sd < bT) {
        if (N.lines) continue // drawn as a clean line later
        const t = 0.64 + 0.1 * r
        cells.push({ x, y, ch: pick(N.borderLetters, rnd(x, y, 1)), col: wild ? grad(t) : ringCol(t), a: 1, b: t })
        continue
      }
      if (-sd < bT + ch * 0.9) continue // dark gap inside the border
      // 2. corner boxes: frame + label
      const bi = inBox(px, py)
      if (bi >= 0) {
        const b = boxes[bi]
        const edge = px - b.x < cw * 1.2 || b.x + bw - px < cw * 1.2 || py - b.y < ch || b.y + bh - py < ch
        if (edge && N.boxFrame) {
          const t = 0.64 + 0.1 * r
          cells.push({ x, y, ch: pick(N.borderLetters, rnd(x, y, 2)), col: grad(t), a: 1, b: t })
          continue
        }
        continue // inside: the label glyph is drawn after the letters
      }
      if (inBox(px, py, ch * 0.9) >= 0) continue // dark gap around the boxes
      // 3. the big symbol
      let best = -1, bc = 0
      for (let i = 0; i < parts.length; i++) {
        const c = covers[i][y * C + x]
        if (c > bc) (bc = c), (best = i)
      }
      if (best >= 0 && parts[best].fill && bc >= ink) {
        // filled with noisy letters; cells on the edge stay dark (thin gap to the outline)
        if (bc >= 0.92) {
          const l = noiseLetter(parts[best].hex, x, y, seed)
          cells.push({ x, y, ch: l.ch, col: l.col, a: l.a, b: 0 })
        }
        continue
      }
      if (N.glyph && bc >= ink) continue // drawn as a clean glyph later
      if (best >= 0 && bc >= Math.max(ink, N.solidFrom)) {
        const t = 0.62 + 0.16 * r
        const col = neonGrad(F(parts[best].hex))(t)
        const c2 = pick(bc > 0.55 ? N.heavy : N.soft, rnd(x, y, 4))
        cells.push({ x, y, ch: c2, col, a: 1, b: t })
        lit(x, y, c2, col)
        continue
      }
      let near = false
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) if (symbolAt(x + dx, y + dy) >= ink) near = true
      if (near) continue // dark gap around the symbol
      // 4. the porthole ring
      // distance in 'ring units': the ellipse is a circle of radius ringR after squashing y
      const dist = Math.hypot(px - w / 2, (py - h / 2) * (ringR / Math.max(1e-6, ringY)))
      if (ringR > 0) {
        const dr = Math.abs(dist - ringR)
        if (dr < ringT) {
          if (N.lines) continue // drawn as a clean line later
          const t = 0.64 + 0.1 * r
          cells.push({ x, y, ch: pick(N.borderLetters, rnd(x, y, 5)), col: ringCol(t), a: 1, b: t })
          continue
        }
        if (dr < ringT + ch * 0.8) continue // dark gap on both sides of the ring
      }
      // 5. the letter field (patchy), dimmer inside the porthole; the back stays empty (unless backField)
      if (back && !N.backField) continue
      if (rnd(x, y, 6) > N.fieldDensity) continue
      const patch = 1 - N.patches + N.patches * patchNoise(x / 6, y / 3.5, seed) * 1.4
      let t = N.fieldBright * patch * (0.7 + 0.3 * rnd(x, y, 8))
      if (ringR > 0 && dist < ringR) t *= N.fieldInside
      if (t < 0.03) continue
      const c2 = pick(N.field, rnd(x, y, 9))
      const col = wild || back ? suitG[Math.floor(rnd(x, y, 10) * 4)](0.6) : grad(0.6)
      cells.push({ x, y, ch: c2, col, a: Math.min(1, t), b: 0 })
      if (rnd(x, y, 11) < 0.12) lit(x, y, c2, col)
    }

  // --- paint: body, letters, scan lines, glow
  const letters = document.createElement('canvas')
  letters.width = Math.ceil(w * dpr)
  letters.height = Math.ceil(h * dpr)
  const lc = letters.getContext('2d')!
  lc.scale(dpr, dpr)
  lc.fillStyle = N.body
  lc.beginPath()
  lc.roundRect(0, 0, w, h, rad)
  lc.fill()
  lc.font = `${N.thin ? '' : 'bold '}${CARDS.fontSize}px ${font}`
  lc.textAlign = 'center'
  lc.textBaseline = 'middle'
  for (const c of cells) {
    lc.globalAlpha = c.a
    lc.fillStyle = c.col
    lc.fillText(c.ch, (c.x + 0.5) * cw, (c.y + 0.5) * ch)
  }
  lc.globalAlpha = 1
  /** corner labels as real bold glyphs; wild = four colour bands top to bottom */
  const drawLabels = (c: CanvasRenderingContext2D, ox: number, oy: number) => {
    if (!label) return
    for (const b of boxes) {
      const size = bh * 0.62
      c.save()
      c.font = `${N.thin ? 400 : 800} ${size}px ${font}`
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const cx = ox + b.x + bw / 2, cy = oy + b.y + bh / 2 + size * 0.04
      const fit = Math.min(1, (bw - cw * 3.2) / Math.max(1, c.measureText(label).width))
      c.translate(cx, cy)
      c.scale(fit, 1)
      if (wild) {
        const gr = c.createLinearGradient(0, -size / 2, 0, size / 2)
        SUITS.forEach((s2, i) => {
          gr.addColorStop(i / 4, F(N[s2]))
          gr.addColorStop((i + 1) / 4 - 0.001, F(N[s2]))
        })
        c.fillStyle = gr
      } else c.fillStyle = grad(0.7)
      c.fillText(label, 0, 0)
      c.restore()
    }
  }
  drawLabels(lc, 0, 0)
  // the big symbol as one clean thin glyph (same thin font as the corner signs)
  if (N.glyph) {
    THIN = true
    ux = uy = 1
    lc.save()
    lc.lineCap = 'round'
    lc.lineJoin = 'round'
    for (const p of parts) {
      lc.fillStyle = lc.strokeStyle = neonGrad(F(p.hex))(0.7) // same brightness as the corner signs
      lc.lineWidth = p.fill ? N.lineWidth : Math.max(1, N.lineWidth)
      p.draw(lc, w / 2, h / 2, h * N.symbolSize, font)
    }
    lc.restore()
    THIN = false
  }
  // clean thin lines: the card border + the porthole (four colours on wild cards)
  if (N.lines) {
    lc.lineWidth = N.lineWidth
    lc.strokeStyle = grad(0.66)
    lc.beginPath()
    lc.roundRect(N.lineWidth / 2, N.lineWidth / 2, w - N.lineWidth, h - N.lineWidth, Math.max(0, rad - N.lineWidth / 2))
    lc.stroke()
    if (ringR > 0) {
      if (wild) {
        // a quarter per suit, same order as the corner "W"
        SUITS.forEach((c, i) => {
          lc.strokeStyle = F(N[c])
          lc.beginPath()
          lc.ellipse(w / 2, h / 2, ringR, ringY, 0, -Math.PI * 0.75 + (i * Math.PI) / 2, -Math.PI * 0.25 + (i * Math.PI) / 2)
          lc.stroke()
        })
      } else {
        lc.beginPath()
        lc.ellipse(w / 2, h / 2, ringR, ringY, 0, 0, Math.PI * 2)
        lc.stroke()
      }
    }
  }
  // CRT scan lines: a thin dark line every 2 px (only over what is already drawn)
  if (N.scan > 0) {
    lc.globalCompositeOperation = 'source-atop'
    lc.fillStyle = `rgba(0,0,0,${Math.min(1, N.scan)})`
    for (let y = 0; y < h; y += 2) lc.fillRect(0, y, w, 0.7)
    lc.globalCompositeOperation = 'source-over'
  }

  const pad = Math.ceil(N.glowSize * 3)
  const src = document.createElement('canvas')
  src.width = Math.ceil((w + pad * 2) * dpr)
  src.height = Math.ceil((h + pad * 2) * dpr)
  const sc = src.getContext('2d')!
  sc.scale(dpr, dpr)
  sc.font = lc.font
  sc.textAlign = 'center'
  sc.textBaseline = 'middle'
  for (const c of cells) {
    if (c.b < N.glowFrom) continue
    sc.fillStyle = c.col
    sc.fillText(c.ch, pad + (c.x + 0.5) * cw, pad + (c.y + 0.5) * ch)
  }
  drawLabels(sc, pad, pad)
  const glow = document.createElement('canvas')
  glow.width = src.width
  glow.height = src.height
  const gc = glow.getContext('2d')!
  gc.filter = `blur(${N.glowSize * dpr}px)`
  gc.drawImage(src, 0, 0)

  return { letters, glow, pad, glowA: N.glow, w, h, flashable }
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
    const { show: _show, flashRate: _f, labels: _l, ...look } = CARDS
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
    if (p.glowA > 0) {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = Math.min(1, p.glowA)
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
  { color: 'yellow', kind: 'draw2' },
  { color: 'wild', kind: 'wild' },
  { color: 'wild', kind: 'draw4' },
  { color: 'wild', kind: 'back' },
  { color: 'blue', kind: '0' },
  { color: 'yellow', kind: '6' },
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
    const gap = CARDS.labels ? 22 : 14
    // 'some' = real size; 'all' = shrink until every card fits
    let k = 1
    let perRow = Math.max(1, Math.floor((W - gap) / (p.w + gap)))
    if (CARDS.show === 'all') {
      perRow = 13
      k = Math.min(1, (W - gap * (perRow + 1)) / (perRow * p.w), (H - gap * 6) / (5 * (p.h + (CARDS.labels ? 18 : 4))))
    }
    const rows = Math.ceil(faces.length / perRow)
    const top = Math.max(gap + 12, (H - rows * (p.h * k + gap + (CARDS.labels ? 16 : 0))) / 2)
    sprites = faces.map((f, i) => {
      const col = i % perRow, row = Math.floor(i / perRow)
      const inRow = Math.min(perRow, faces.length - row * perRow)
      const left = (W - inRow * (p.w * k + gap) + gap) / 2
      return newSprite(f, left + col * (p.w * k + gap), top + row * (p.h * k + gap + (CARDS.labels ? 16 * k : 0)), k)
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
    const key = `${W}x${H}|${CARDS.show}|${CARDS.style}|${CARDS.cols}|${CARDS.rows}|${CARDS.neon.cols}|${CARDS.neon.rows}|${CARDS.fontSize}|${CARDS.labels}`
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
      if (CARDS.labels) {
        ctx.font = `${Math.max(9, 12 * s.scale)}px ${font}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.fillStyle = faceColor(s.face)
        ctx.fillText(faceLabel(s.face), s.x + (p.w * s.scale) / 2, s.y + p.h * s.scale + 8 * s.scale)
      }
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
