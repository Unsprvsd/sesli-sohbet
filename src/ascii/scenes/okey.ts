// OKEY TILES — 4 colours x 1..13, the false joker, the back, and the rack (ıstaka), in the look
// of the cards and the ludo board: pitch black, thin clean lines, small noisy letters inside,
// little glow. The "black" tiles are white here (the table is black, like spades + clubs).
// Every tile is painted once onto a picture (OkeyPainter), so a full rack costs nothing.

import { applyFinal } from '../tune'

export type OkeyColor = 'red' | 'blue' | 'yellow' | 'black'
export type OkeyFace = { color: OkeyColor; n: number } | 'joker' | 'back'
export const OKEY_COLORS: OkeyColor[] = ['red', 'blue', 'yellow', 'black']

export const OKEY = {
  design: 'neat', // a key of DESIGNS
  // the card colours (CARDS.neon)
  red: '#ff2b2b',
  blue: '#1e9bff',
  yellow: '#ffd21a',
  black: '#f2f2ff',
  joker: '#22e05a',
  line: '#f2f2ff', // the tile itself, its back and the rack
  // the tile
  size: 54, // width (px)
  tall: 1.42, // height / width
  thick: 0.13, // how thick, part of the width
  cut: 0.16, // cut corners, part of the width
  // the number + the sign under it
  number: 0.66, // height, part of the width
  numberBright: 1.15,
  sign: 'ring', // 'ring' = the classic circle, 'shapes' = every colour its own sign
  signSize: 0.15,
  // lines
  lineWidth: 1,
  edgeBright: 0.7,
  tint: 0.35, // how much of its colour the tile's edge takes (0 = all edges white)
  glow: 0.3,
  numberGlow: 0.08, // (two lines close together: their glow adds up quickly)
  glowSize: 4,
  // letters
  letters: '@%#&*+=$0123456789ABCDEFGHKLMNPRSTUVXYZ',
  fontSize: 4,
  field: 0.32, // letters on the tile
  fill: 0.85, // letters inside the number (design "solid")
  // design "neat": flat, one quiet line, a plain number and a dot
  neatPale: 0.45, // softer colours: 0 = pure, 1 = grey (the user: clean, a little pale, like the playing cards)
  neatBright: 0.92, // brightness of the number
  neatNumber: 0.52, // height of the number, part of the width
  neatEdge: 0.3, // the tile's line (0.23 = the lines of the menu)
  neatDot: 0.05, // the dot under the number, part of the width (0 = none)
  // the rack
  rack: 0.22, // letters on the rack
}
applyFinal(OKEY, 'okey')

/** what a design is made of */
type Design = { thick: boolean; cut: boolean; field: boolean; solid: boolean; neat?: boolean }
export const DESIGNS: Record<string, Design> = {
  neat: { thick: false, cut: false, field: false, solid: false, neat: true }, // flat and plain (the user, 2026-12-26: no depth, few details)
  slab: { thick: true, cut: false, field: true, solid: false }, // a thick tile full of letters, empty outline number
  card: { thick: false, cut: false, field: true, solid: false }, // flat, like a playing card
  solid: { thick: true, cut: false, field: false, solid: true }, // black tile, the number is made of letters
  cut: { thick: true, cut: true, field: true, solid: false }, // cut corners, like the ludo squares
}

type Ctx = CanvasRenderingContext2D
type P = [number, number]
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0)
const tone = (hex: string, k: number, alpha = 1) =>
  `rgba(${rgb(hex).map((v) => Math.round(k <= 1 ? v * k : v + (255 - v) * Math.min(1, k - 1))).join()},${alpha})`
const blend = (a: string, b: string, t: number) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')
const hash = (a: number, b: number) => {
  const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return h - Math.floor(h)
}
const trace = (g: Ctx, pts: P[], close = true) => {
  g.beginPath()
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
  if (close) g.closePath()
}
/** a colour as it is printed on a plain tile */
const inkOf = (hex: string) => tone(blend(hex, '#b4b4b8', OKEY.neatPale), OKEY.neatBright)
/** the colour of a tile's number, also for words in the game ("okey: blue 8") */
export const okeyInk = (c: OkeyColor) => (DESIGNS[OKEY.design]?.neat ? inkOf(OKEY[c]) : OKEY[c])
export const faceKey = (f: OkeyFace) => (typeof f === 'string' ? f : `${f.color}${f.n}`)

/** paints tiles + the rack; pictures are kept until a setting or the screen changes */
export class OkeyPainter {
  private pictures = new Map<string, { c: HTMLCanvasElement; pad: number }>()
  private key = ''
  constructor(private font: string) {}

  /** width, height and thickness of a tile */
  static size(w = OKEY.size) {
    return { w, h: w * OKEY.tall, d: (DESIGNS[OKEY.design] ?? DESIGNS.slab).thick ? w * OKEY.thick : 0 }
  }

  /** draw a tile; (x, y) = the top left corner of its face */
  draw(g: Ctx, face: OkeyFace, x: number, y: number, w = OKEY.size, design = OKEY.design) {
    const dpr = window.devicePixelRatio || 1, key = `${dpr}|${JSON.stringify(OKEY)}`
    if (key !== this.key) {
      this.key = key
      this.pictures.clear()
    }
    const id = `${faceKey(face)}|${w.toFixed(1)}|${design}`
    let p = this.pictures.get(id)
    if (!p) this.pictures.set(id, (p = this.paint(face, w, DESIGNS[design] ?? DESIGNS.slab, dpr)))
    g.drawImage(p.c, x - p.pad, y - p.pad, p.c.width / dpr, p.c.height / dpr)
  }

  private letters(g: Ctx, x0: number, y0: number, w: number, h: number, color: string, bright: number, seed: number) {
    const f = OKEY.fontSize, set = [...OKEY.letters], cw = f * 0.64
    if (!set.length || bright <= 0) return
    g.font = `${f}px ${this.font}`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.shadowBlur = 0
    for (let j = 0; j * f < h; j++)
      for (let i = 0; i * cw < w; i++) {
        g.fillStyle = tone(color, bright * (0.65 + 0.6 * hash(i + seed * 17, j + 3)))
        g.fillText(set[Math.floor(hash(i + seed * 5, j + seed * 31) * set.length)], x0 + (i + 0.5) * cw, y0 + (j + 0.5) * f)
      }
  }
  /** a thin line with a soft glow; `path` draws it with g.stroke / g.strokeText */
  private glow(g: Ctx, color: string, bright: number, width: number, path: () => void, strength = OKEY.glow) {
    g.save()
    g.lineWidth = width
    g.strokeStyle = tone(color, bright)
    if (strength > 0) {
      g.shadowColor = tone(color, Math.min(1, bright), Math.min(1, strength))
      g.shadowBlur = OKEY.glowSize * (window.devicePixelRatio || 1)
    }
    path()
    g.restore()
  }

  private outline(w: number, h: number, cut: number): P[] {
    return cut ? [[cut, 0], [w, 0], [w, h - cut], [w - cut, h], [0, h], [0, cut]] : [[0, 0], [w, 0], [w, h], [0, h]]
  }

  private paint(face: OkeyFace, w: number, D: Design, dpr: number) {
    const h = w * OKEY.tall, d = D.thick ? w * OKEY.thick : 0, pad = Math.ceil(OKEY.glowSize * 2 + 2)
    const c = document.createElement('canvas')
    c.width = Math.ceil((w + d + pad * 2) * dpr)
    c.height = Math.ceil((h + d + pad * 2) * dpr)
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    g.translate(pad, pad)
    g.lineJoin = 'miter'
    const color = face === 'back' ? OKEY.line : face === 'joker' ? OKEY.joker : OKEY[face.color]
    const edge = blend(OKEY.line, color, OKEY.tint), seed = typeof face === 'string' ? (face === 'back' ? 77 : 78) : face.n + 14 * OKEY_COLORS.indexOf(face.color)
    if (D.neat) {
      this.neat(g, face, w, h, color)
      return { c, pad }
    }
    const cut = D.cut ? w * OKEY.cut : 0, front = this.outline(w, h, cut), lw = OKEY.lineWidth

    // the thickness: the right side and the bottom, a bit darker than the face
    if (d) {
      const right: P[] = [[w, 0], [w + d, d], [w + d, h - cut + d], [w, h - cut]]
      const low: P[] = [[0, h], [d, h + d], [w - cut + d, h + d], [w - cut, h]]
      const corner: P[] = [[w, h - cut], [w + d, h - cut + d], [w - cut + d, h + d], [w - cut, h]]
      for (const [side, k] of [[right, 0.16], [low, 0.1], ...(cut ? [[corner, 0.13]] : [])] as [P[], number][]) {
        trace(g, side)
        g.fillStyle = tone(edge, k)
        g.fill()
        g.lineWidth = lw
        g.strokeStyle = tone(edge, OKEY.edgeBright * 0.6)
        g.stroke()
      }
    }

    // the face
    trace(g, front)
    g.fillStyle = '#000'
    g.fill()
    g.save()
    g.clip()
    if (D.field || face === 'back') this.letters(g, 2, 2, w - 4, h - 4, face === 'back' ? OKEY.line : edge, OKEY.field, seed)
    g.restore()
    this.glow(g, edge, OKEY.edgeBright, lw, () => {
      trace(g, front)
      g.stroke()
    })

    if (face === 'back') {
      // a frame and a tall diamond, empty inside
      const m = w * 0.12, x = w / 2, y = h / 2
      this.glow(g, edge, OKEY.edgeBright * 0.45, lw, () => g.strokeRect(m, m, w - m * 2, h - m * 2))
      const dia = (k: number): P[] => [[x, y - w * k * 1.35], [x + w * k, y], [x, y + w * k * 1.35], [x - w * k, y]]
      trace(g, dia(0.24))
      g.fillStyle = '#000'
      g.fill()
      for (const k of [0.24, 0.13])
        this.glow(g, edge, OKEY.edgeBright, lw, () => {
          trace(g, dia(k))
          g.stroke()
        })
      return { c, pad }
    }
    if (face === 'joker') this.star(g, w / 2, h / 2, w * 0.34, color, D)
    else {
      this.number(g, String(face.n).replace('0', 'O'), // (the zero of this font has a dot inside)
        w / 2, h * 0.38, w, color, D, seed)
      this.sign(g, face.color, w / 2, h * 0.79, w * OKEY.signSize, color)
    }
    return { c, pad }
  }

  /** flat and plain: one thin line, a plain number, a dot */
  private neat(g: Ctx, face: OkeyFace, w: number, h: number, hex: string) {
    const x = w / 2, ink = inkOf(hex)
    g.fillStyle = '#000'
    g.fillRect(0, 0, w, h)
    g.lineWidth = OKEY.lineWidth
    g.strokeStyle = tone(OKEY.line, OKEY.neatEdge)
    g.strokeRect(0.5, 0.5, w - 1, h - 1)
    const diamond = (r: number) => trace(g, [[x, h / 2 - r * 1.35], [x + r, h / 2], [x, h / 2 + r * 1.35], [x - r, h / 2]])
    if (face === 'back') {
      diamond(w * 0.13)
      g.stroke()
      return
    }
    if (face === 'joker') {
      // a plain four-pointed star
      const r = w * 0.27, k = 0.3
      trace(g, Array.from({ length: 8 }, (_, i): P => {
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * k : r
        return [x + Math.cos(a) * q, h / 2 + Math.sin(a) * q]
      }))
      g.fillStyle = ink
      g.fill()
      return
    }
    const size = (w * OKEY.neatNumber) / 0.73, text = String(face.n).replace('0', 'O')
    g.font = `400 ${size}px ${this.font}`
    g.textAlign = 'center'
    g.textBaseline = 'alphabetic'
    g.fillStyle = ink
    const m = g.measureText('8'), dot = OKEY.neatDot * w
    const by = h * (dot > 0 ? 0.43 : 0.5) + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    if (text.length === 1) g.fillText(text, x, by)
    else [...text].forEach((ch, i) => g.fillText(ch, x + (i ? 1 : -1) * size * 0.27, by))
    if (dot > 0) {
      g.beginPath()
      g.arc(x, h * 0.8, dot, 0, 7)
      g.fill()
    }
  }

  private number(g: Ctx, text: string, x: number, y: number, w: number, color: string, D: Design, seed: number) {
    const size = (w * OKEY.number) / 0.73 // (0.73 = height of a digit in this font)
    g.font = `700 ${size}px ${this.font}`
    g.textAlign = 'center'
    g.textBaseline = 'alphabetic'
    const m = g.measureText('8'), by = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    // two digits stand closer together, and never touch the edge
    const draw = (how: 'strokeText' | 'fillText', c: Ctx = g) => {
      if (text.length === 1) return c[how](text, x, by)
      const step = size * 0.27, squeeze = Math.min(1, (w * 0.84) / (step * 2 + size * 0.56))
      c.save()
      c.translate(x, 0)
      c.scale(squeeze, 1)
      ;[...text].forEach((ch, i) => c[how](ch, (i ? 1 : -1) * step, by))
      c.restore()
    }
    g.save()
    g.lineJoin = 'round'
    // (keeps the letters of the tile away from the number)
    g.strokeStyle = g.fillStyle = '#000'
    g.lineWidth = w * 0.11
    draw('strokeText')
    draw('fillText')
    if (D.solid) {
      // the number is a window: letters are only seen inside it
      const dpr = window.devicePixelRatio || 1, c = document.createElement('canvas')
      c.width = Math.ceil(w * dpr)
      c.height = Math.ceil(w * OKEY.tall * dpr)
      const t = c.getContext('2d')!
      t.scale(dpr, dpr)
      this.letters(t, 0, 0, w, w * OKEY.tall, color, OKEY.fill, seed)
      t.globalCompositeOperation = 'destination-in'
      t.font = g.font
      t.textAlign = 'center'
      t.textBaseline = 'alphabetic'
      draw('fillText', t)
      g.drawImage(c, 0, 0, c.width / dpr, c.height / dpr)
    }
    g.restore()
    g.lineJoin = 'round'
    this.glow(g, color, OKEY.numberBright, OKEY.lineWidth, () => draw('strokeText'), OKEY.numberGlow)
    g.lineJoin = 'miter'
  }

  private sign(g: Ctx, color: OkeyColor, x: number, y: number, r: number, hex: string) {
    const kind = OKEY.sign === 'shapes' ? color : 'ring'
    const path = (k: number) => {
      const s = r * k
      g.beginPath()
      if (kind === 'red') [[0, -1.25], [1, 0], [0, 1.25], [-1, 0]].forEach(([a, b], i) => (i ? g.lineTo(x + a * s, y + b * s) : g.moveTo(x + a * s, y + b * s)))
      else if (kind === 'yellow') [[0, -1.1], [1.1, 0.85], [-1.1, 0.85]].forEach(([a, b], i) => (i ? g.lineTo(x + a * s, y + b * s) : g.moveTo(x + a * s, y + b * s)))
      else if (kind === 'black') g.rect(x - s * 0.9, y - s * 0.9, s * 1.8, s * 1.8)
      else g.arc(x, y, s, 0, 7)
      g.closePath()
    }
    path(1.45)
    g.fillStyle = '#000'
    g.fill()
    for (const k of [1, 0.45])
      this.glow(g, hex, OKEY.numberBright * (k === 1 ? 1 : 0.8), OKEY.lineWidth, () => {
        path(k)
        g.stroke()
      })
  }

  /** the false joker: a sharp eight-pointed star */
  private star(g: Ctx, x: number, y: number, r: number, hex: string, D: Design) {
    const pts = (k: number, inner: number): P[] => Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2, q = r * k * (i % 2 ? inner : i % 4 ? 0.72 : 1.2)
      return [x + Math.cos(a) * q, y + Math.sin(a) * q]
    })
    trace(g, pts(1.22, 0.45))
    g.fillStyle = '#000'
    g.fill()
    if (D.solid) {
      g.save()
      trace(g, pts(1, 0.4))
      g.clip()
      this.letters(g, x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6, hex, OKEY.fill, 5)
      g.restore()
    }
    this.glow(g, hex, OKEY.numberBright, OKEY.lineWidth * 1.15, () => {
      trace(g, pts(1, 0.4))
      g.stroke()
    })
    this.glow(g, hex, OKEY.numberBright * 0.8, OKEY.lineWidth, () => {
      g.beginPath()
      g.arc(x, y, r * 0.2, 0, 7)
      g.stroke()
    })
  }

  /** the rack: two steps, the tiles stand on them. Returns where tile `slot` of a row stands. */
  rack(g: Ctx, x: number, y: number, slots: number, w = OKEY.size) {
    const T = OkeyPainter.size(w), step = w + T.d + 3, inner = slots * step, m = w * 0.35
    const rowH = T.h + T.d + w * 0.2, shelf = w * 0.24
    const W = inner + m * 2, line = OKEY.line
    const at = (row: number, slot: number): P => [x + m + slot * step, y + m * 0.6 + row * (rowH + shelf)]
    const dpr = window.devicePixelRatio || 1, id = `rack|${slots}|${w.toFixed(1)}`
    let p = this.pictures.get(id)
    if (!p) {
      const pad = Math.ceil(OKEY.glowSize * 2 + 2), H = m * 0.6 + 2 * (rowH + shelf), c = document.createElement('canvas')
      c.width = Math.ceil((W + pad * 2) * dpr)
      c.height = Math.ceil((H + pad * 2) * dpr)
      const q = c.getContext('2d')!
      q.scale(dpr, dpr)
      q.translate(pad, pad)
      const neat = (DESIGNS[OKEY.design] ?? DESIGNS.slab).neat
      if (neat) {
        // only the two lines the tiles stand on
        q.strokeStyle = tone(line, OKEY.neatEdge)
        q.lineWidth = OKEY.lineWidth
        for (const row of [0, 1]) {
          const low = Math.round(m * 0.6 + row * (rowH + shelf) + T.h + T.d + 4) + 0.5
          trace(q, [[m * 0.4, low], [W - m * 0.4, low]], false)
          q.stroke()
        }
      }
      for (const row of neat ? [] : [0, 1]) {
        // the wall behind the tiles is dark, the shelf they stand on is full of letters
        const top = m * 0.6 + row * (rowH + shelf) + T.h + T.d + 2, k = w * 0.14, out = row ? 0 : k
        const s: P[] = [[out, top], [W - out, top], [W - out + k * 0.7, top + shelf], [out - k * 0.7, top + shelf]]
        trace(q, s)
        q.fillStyle = '#000'
        q.fill()
        q.save()
        q.clip()
        this.letters(q, -pad, top, W + pad * 2, shelf, line, OKEY.rack * 1.4, 40 + row)
        q.restore()
        this.glow(q, line, OKEY.edgeBright * 0.8, OKEY.lineWidth, () => {
          trace(q, s)
          q.stroke()
        })
      }
      if (!neat) this.glow(q, line, OKEY.edgeBright * 0.4, OKEY.lineWidth, () => {
        const low = m * 0.6 + rowH + shelf, k = w * 0.14
        trace(q, [[k, m * 0.6 + T.h + T.d + 2], [k, 0], [W - k, 0], [W - k, m * 0.6 + T.h + T.d + 2]], false)
        q.stroke()
        trace(q, [[0, low], [0, low + T.h + T.d + 2]], false)
        q.stroke()
        trace(q, [[W, low], [W, low + T.h + T.d + 2]], false)
        q.stroke()
      })
      this.pictures.set(id, (p = { c, pad }))
    }
    g.drawImage(p.c, x - p.pad, y - p.pad, p.c.width / dpr, p.c.height / dpr)
    return { at, width: W, height: m * 0.6 + 2 * (rowH + shelf) }
  }
}

/** the 53 different faces (in the game every one is there twice) */
export const okeyFaces = (): OkeyFace[] => [...OKEY_COLORS.flatMap((color) => Array.from({ length: 13 }, (_, i) => ({ color, n: i + 1 }))), 'joker']

/** studio: all tiles + a rack with a hand (tiles lift under the mouse), or the designs side by side */
export function startOkey(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!, font = getComputedStyle(canvas).fontFamily || 'monospace', painter = new OkeyPainter(font)
  const t = (color: OkeyColor, ...ns: number[]): OkeyFace[] => ns.map((n) => ({ color, n }))
  // sets and runs, as somebody would sort them (null = a free place)
  const hand: (OkeyFace | null)[][] = [
    [...t('red', 4, 5, 6, 7), null, { color: 'red', n: 11 }, { color: 'blue', n: 11 }, { color: 'black', n: 11 }, null, null, null, null, null, null],
    [...t('blue', 1, 2, 3), null, ...t('yellow', 8, 9, 10), 'joker', null, null, null, null, 'back', null],
  ]
  let W = 0, H = 0, raf = 0, compare = false, mx = -1, my = -1
  const lift = new Map<string, number>()
  const resize = () => {
    const dpr = window.devicePixelRatio || 1
    W = canvas.clientWidth
    H = canvas.clientHeight
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
  }
  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    mx = ((e.clientX - r.left) / r.width) * W
    my = ((e.clientY - r.top) / r.height) * H
  }
  const leave = () => (mx = my = -1)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerleave', leave)
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  resize()
  const frame = () => {
    raf = requestAnimationFrame(frame)
    const dpr = window.devicePixelRatio || 1
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.fillStyle = '#000'
    g.fillRect(0, 0, W, H)
    if (compare) {
      const names = Object.keys(DESIGNS), lines = Math.ceil(names.length / 2), col = W / 2, row = H / lines, big = Math.min(118, W / 14, (row * 0.9 - 40) / (OKEY.tall * 1.5))
      const faces: OkeyFace[] = [{ color: 'red', n: 7 }, { color: 'blue', n: 12 }, { color: 'yellow', n: 3 }, 'joker']
      names.forEach((name, i) => {
        const x = (i % 2) * col + (col - faces.length * big * 1.24) / 2, y = Math.floor(i / 2) * row + row * 0.05
        faces.forEach((f, k) => painter.draw(g, f, x + k * big * 1.24, y, big, name))
        ;[...t('black', 1, 2, 3), 'back' as const].forEach((f, k) => painter.draw(g, f, x + k * big * 0.62, y + big * OKEY.tall + 24, big * 0.5, name))
        g.font = `14px ${font}`
        g.textAlign = 'left'
        g.textBaseline = 'middle'
        g.fillStyle = name === OKEY.design ? '#fff' : '#7c7c7c'
        g.fillText(name, x + big * 2.7, y + big * OKEY.tall + 24 + big * 0.35)
      })
      return
    }
    const T = OkeyPainter.size(), sx = T.w + T.d + 9, sy = T.h + T.d + 7
    const rackH = T.w * 0.21 + 2 * (T.h + T.d + T.w * 0.44)
    const x0 = (W - sx * 14 - 8) / 2, y0 = Math.max(10, (H - sy * 4 - rackH - 26) / 2)
    OKEY_COLORS.forEach((color, r) => {
      for (let n = 1; n <= 13; n++) painter.draw(g, { color, n }, x0 + (n - 1) * sx, y0 + r * sy)
    })
    painter.draw(g, 'joker', x0 + 13 * sx + 8, y0)
    painter.draw(g, 'back', x0 + 13 * sx + 8, y0 + sy)
    const slots = 14, rackW = slots * (T.w + T.d + 3) + T.w * 0.7
    const R = painter.rack(g, (W - rackW) / 2, y0 + sy * 4 + 22, slots)
    hand.forEach((row, r) => row.forEach((f, i) => {
      if (!f) return
      const [x, y] = R.at(r, i), id = `${r}:${i}`
      const over = mx >= x && mx <= x + T.w && my >= y - 8 && my <= y + T.h
      const l = (lift.get(id) ?? 0) + ((over ? 1 : 0) - (lift.get(id) ?? 0)) * 0.25
      lift.set(id, l)
      painter.draw(g, f, x, y - l * 9)
    }))
  }
  raf = requestAnimationFrame(frame)
  return {
    stop() {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerleave', leave)
    },
    compare: () => void (compare = !compare),
  }
}
