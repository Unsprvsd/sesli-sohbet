// FAST PIXELS for the fish v3 layer. Drawing a fish used to be: picture on a big hidden canvas ->
// read it back -> thousands of fillText calls. Reading back and fillText were most of the time.
//  - SheetPixels: the small sheet pictures as plain numbers, looked up directly per letter cell
//  - LetterBlit: ready-made letter masks copied into ONE picture, put on the screen in one go

type Meta = { w: number; h: number; frames: number }

/** one sheet: its small pictures (angle row x swim frame) as numbers, read once, kept for a while */
export class SheetPixels {
  private tiles = new Map<number, Uint8ClampedArray>()
  private static cv: HTMLCanvasElement | null = null
  constructor(private img: HTMLImageElement, readonly meta: Meta) {}

  /** RGBA of one picture, colours already multiplied by the transparency */
  private tile(row: number, col: number) {
    const key = row * this.meta.frames + col
    let t = this.tiles.get(key)
    if (t) {
      this.tiles.delete(key) // to the end: the oldest UNUSED one goes out first
      this.tiles.set(key, t)
      return t
    }
    const { w, h } = this.meta
    const cv = (SheetPixels.cv ??= document.createElement('canvas'))
    if (cv.width < w || cv.height < h) {
      cv.width = Math.max(cv.width, w)
      cv.height = Math.max(cv.height, h)
    }
    const g = cv.getContext('2d', { willReadFrequently: true })!
    g.clearRect(0, 0, w, h)
    g.drawImage(this.img, col * w, row * h, w, h, 0, 0, w, h)
    t = g.getImageData(0, 0, w, h).data
    for (let i = 0; i < t.length; i += 4) {
      const a = t[i + 3] / 255
      t[i] *= a
      t[i + 1] *= a
      t[i + 2] *= a
    }
    if (this.tiles.size >= 120) this.tiles.delete(this.tiles.keys().next().value!) // oldest out
    this.tiles.set(key, t)
    return t
  }

  /** the two neighbour angles mixed (wB = part of r1) into `out` (made when needed) */
  mix(r0: number, r1: number, wB: number, col: number, out: Float32Array | null) {
    const n = this.meta.w * this.meta.h * 4
    const o = out && out.length === n ? out : new Float32Array(n)
    const a = this.tile(r0, col)
    if (r1 === r0 || wB <= 0.002) {
      o.set(a)
      return o
    }
    const b = this.tile(r1, col), wA = 1 - wB
    for (let i = 0; i < n; i++) o[i] = a[i] * wA + b[i] * wB
    return o
  }
}

const rgbCache = new Map<string, number>()
/** '#rrggbb' or 'rgb(r,g,b)' -> one number */
function rgbOf(c: string) {
  let v = rgbCache.get(c)
  if (v === undefined) {
    if (c[0] === '#') v = parseInt(c.length === 4 ? c[1] + c[1] + c[2] + c[2] + c[3] + c[3] : c.slice(1, 7), 16) || 0
    else {
      const p = c.match(/\d+/g) ?? ['0', '0', '0']
      v = (+p[0] << 16) | (+p[1] << 8) | +p[2]
    }
    if (rgbCache.size > 5000) rgbCache.clear()
    rgbCache.set(c, v)
  }
  return v
}

type Mask = { w: number; h: number; a: Float32Array; ink: number /* how much it adds to the glow picture (sum over its pixels) */ }
const PHASES = 4 // letters can sit on quarter pixels sideways (like the browser's own text)
const PAD = 2
const LUMS = 6 // the browser draws dark letters thinner than light ones: masks per brightness
const lumCache = new Map<number, number>()
/** brightness step (0 .. LUMS - 1) of a colour, the way the eye sees it */
function lumOf(c: number) {
  let v = lumCache.get(c)
  if (v === undefined) {
    const lin = (x: number) => Math.pow(x / 255, 2.2)
    v = Math.round(Math.pow(0.2126 * lin(c >> 16) + 0.7152 * lin((c >> 8) & 255) + 0.0722 * lin(c & 255), 1 / 2.2) * (LUMS - 1))
    if (lumCache.size > 5000) lumCache.clear()
    lumCache.set(c, v)
  }
  return v
}

/** the picture's colours (x transparency) at pixel (px, py), mixed from the 4 pixels around */
export function tap(t: Float32Array, w: number, h: number, px: number, py: number, P: Float64Array) {
  const x0 = Math.floor(px), y0 = Math.floor(py)
  if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) {
    P[0] = P[1] = P[2] = P[3] = 0
    return
  }
  const ux = px - x0, uy = py - y0
  const o = (y0 * w + x0) * 4, e = o + w * 4
  const a = (1 - ux) * (1 - uy), b = ux * (1 - uy), c = (1 - ux) * uy, d = ux * uy
  P[3] = t[o + 3] * a + t[o + 7] * b + t[e + 3] * c + t[e + 7] * d
  if (P[3] === 0) {
    P[0] = P[1] = P[2] = 0
    return
  }
  P[0] = t[o] * a + t[o + 4] * b + t[e] * c + t[e + 4] * d
  P[1] = t[o + 1] * a + t[o + 5] * b + t[e + 1] * c + t[e + 5] * d
  P[2] = t[o + 2] * a + t[o + 6] * b + t[e + 2] * c + t[e + 6] * d
}

/** letter masks, shared by all fish (font + size + screen scale -> letter -> masks) */
const allMasks = new Map<string, Map<string, Mask[]>>()

/** Draws the letters of one fish into one picture. All positions in canvas (CSS) px. The picture
 *  is kept: `show` can put it on the screen again at a new place without drawing it again. */
export class LetterBlit {
  private masks: Map<string, Mask[]>
  /** the sheets of this fish mixed for its angle (kept while the angle and swim frame stay) */
  mixes: (Float32Array | null)[] = [null, null, null, null]
  mixKey = ''
  /** when it was drawn last (0 = never) and where the fish was then */
  at = 0
  private fx = 0
  private fy = 0
  private cv = document.createElement('canvas')
  private g = this.cv.getContext('2d')!
  private img: ImageData | null = null
  private d = new Uint8ClampedArray(0)
  private w = 0
  private h = 0
  private X = 0
  private Y = 0
  // the glow: a very small picture (1/4 size) of the bright letters
  private gcv = document.createElement('canvas')
  private gg = this.gcv.getContext('2d')!
  private gimg: ImageData | null = null
  private ga = new Float32Array(0)
  private gX = 0
  private gY = 0
  private glows = false

  constructor(private font: string, private size: number, private dpr: number) {
    const key = `${font}|${size}|${dpr}`
    this.masks = allMasks.get(key) ?? new Map()
    allMasks.set(key, this.masks)
  }

  private mask(ch: string, lum: number): Mask[] {
    let m = this.masks.get(ch + lum)
    if (m) return m
    m = []
    const w = Math.ceil(this.size * this.dpr) + PAD * 2 + 1, h = Math.ceil(this.size * this.dpr * 1.4) + PAD * 2
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const g = cv.getContext('2d', { willReadFrequently: true })!
    g.textBaseline = 'top'
    const v = Math.round((lum / (LUMS - 1)) * 255)
    g.fillStyle = `rgb(${v},${v},${v})`
    // the glow picture is 1/4 size: the letter drawn that small, all its light together
    g.font = `${this.size / 4}px ${this.font}`
    let ink = 0
    for (let q = 0; q < 4; q++) {
      g.clearRect(0, 0, w, h)
      g.fillText(ch, PAD + q / 4, PAD)
      const d = g.getImageData(0, 0, w, h).data
      for (let i = 3; i < d.length; i += 4) ink += d[i] / 255 / 4
    }
    g.font = `${this.size * this.dpr}px ${this.font}`
    for (let p = 0; p < PHASES; p++) {
      g.clearRect(0, 0, w, h)
      g.fillText(ch, PAD + p / PHASES, PAD)
      const d = g.getImageData(0, 0, w, h).data
      const a = new Float32Array(w * h)
      // the screen's own text comes out a little thinner in colour than this measured one
      const thin = lum >= LUMS - 1 ? 1 : 0.9
      for (let i = 0; i < a.length; i++) a[i] = (d[i * 4 + 3] / 255) * thin
      m.push({ w, h, a, ink })
    }
    this.masks.set(ch + lum, m)
    return m
  }

  /** start a picture that covers this box */
  begin(x0: number, y0: number, x1: number, y1: number, fx: number, fy: number) {
    this.fx = fx
    this.fy = fy
    const k = this.dpr
    this.X = Math.floor(x0 * k) - 4
    this.Y = Math.floor(y0 * k) - 4
    const w = Math.ceil((Math.ceil(x1 * k) + 6 - this.X) / 64) * 64, h = Math.ceil((Math.ceil(y1 * k) + 10 - this.Y) / 64) * 64
    if (!this.img || this.w !== w || this.h !== h) {
      this.w = this.cv.width = w
      this.h = this.cv.height = h
      this.img = this.g.createImageData(w, h)
      this.d = this.img.data
    } else this.d.fill(0)
    this.gX = Math.floor(x0 / 4) - 2
    this.gY = Math.floor(y0 / 4) - 2
    const gw = Math.ceil((x1 / 4 + 4 - this.gX) / 16) * 16, gh = Math.ceil((y1 / 4 + 4 - this.gY) / 16) * 16
    if (!this.gimg || this.gcv.width !== gw || this.gcv.height !== gh) {
      this.gcv.width = gw
      this.gcv.height = gh
      this.gimg = this.gg.createImageData(gw, gh)
      this.ga = new Float32Array(gw * gh * 4)
    } else this.ga.fill(0)
    this.glows = false
  }

  rect(x: number, y: number, w: number, h: number, color: string, alpha: number) {
    const k = this.dpr, c = rgbOf(color)
    const x0 = Math.max(0, Math.round(x * k) - this.X), x1 = Math.min(this.w, Math.round((x + w) * k) - this.X)
    const y0 = Math.max(0, Math.round(y * k) - this.Y), y1 = Math.min(this.h, Math.round((y + h) * k) - this.Y)
    for (let j = y0; j < y1; j++) for (let i = x0, o = (j * this.w + x0) * 4; i < x1; i++, o += 4) this.put(o, c >> 16, (c >> 8) & 255, c & 255, alpha)
  }

  private put(o: number, r: number, g: number, b: number, a: number) {
    const d = this.d
    if (d[o + 3] === 255) {
      d[o] += (r - d[o]) * a
      d[o + 1] += (g - d[o + 1]) * a
      d[o + 2] += (b - d[o + 2]) * a
      return
    }
    const da = (d[o + 3] / 255) * (1 - a), oa = a + da
    if (oa <= 0) return
    d[o] = (r * a + d[o] * da) / oa
    d[o + 1] = (g * a + d[o + 1] * da) / oa
    d[o + 2] = (b * a + d[o + 2] * da) / oa
    d[o + 3] = oa * 255
  }

  letter(ch: string, x: number, y: number, color: string, alpha: number, glow: boolean) {
    if (ch === ' ') return
    const k = this.dpr, c = rgbOf(color)
    const r = c >> 16, g = (c >> 8) & 255, b = c & 255
    const px = Math.round(x * k * PHASES) / PHASES, ix = Math.floor(px)
    const m = this.mask(ch, lumOf(c))[Math.round((px - ix) * PHASES) % PHASES]
    const X = ix - PAD - this.X, Y = Math.round(y * k) - PAD - this.Y
    for (let j = 0, i = 0; j < m.h; j++) {
      const yy = Y + j
      if (yy < 0 || yy >= this.h) {
        i += m.w
        continue
      }
      for (let q = 0, o = (yy * this.w + X) * 4; q < m.w; q++, i++, o += 4) {
        const v = m.a[i]
        if (v > 0.004 && X + q >= 0 && X + q < this.w) this.put(o, r, g, b, v * alpha)
      }
    }
    if (!glow) return
    // the letter as a soft dot in the small glow picture (spread over 4 pixels)
    this.glows = true
    const w = this.gcv.width, h = this.gcv.height
    const gx = x / 4 - this.gX - 0.25, gy = y / 4 - this.gY - 0.1
    const i0 = Math.floor(gx), j0 = Math.floor(gy), u = gx - i0, v = gy - j0
    const a = alpha * m.ink
    for (let n = 0; n < 4; n++) {
      const xx = i0 + (n & 1), yy = j0 + (n >> 1)
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
      const t = a * (n & 1 ? u : 1 - u) * (n >> 1 ? v : 1 - v), o = (yy * w + xx) * 4
      this.ga[o] += r * t
      this.ga[o + 1] += g * t
      this.ga[o + 2] += b * t
      this.ga[o + 3] += t
    }
  }

  /** all letters are in: finish the picture */
  end(at: number) {
    this.at = at
    this.g.putImageData(this.img!, 0, 0)
    if (!this.glows) return
    const d = this.gimg!.data, a = this.ga
    for (let o = 0; o < a.length; o += 4) {
      const al = a[o + 3]
      if (al > 0) {
        d[o] = a[o] / al
        d[o + 1] = a[o + 1] / al
        d[o + 2] = a[o + 2] / al
      }
      d[o + 3] = Math.min(1, al) * 255
    }
    this.gg.putImageData(this.gimg!, 0, 0)
  }

  /** put the picture on the screen canvas (+ its glow on the glow canvas, 1/4 size), moved along
   *  with the fish since it was drawn */
  show(ctx: CanvasRenderingContext2D, gx: CanvasRenderingContext2D, x: number, y: number) {
    if (!this.at) return
    const mx = Math.round((x - this.fx) * this.dpr), my = Math.round((y - this.fy) * this.dpr)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.drawImage(this.cv, this.X + mx, this.Y + my)
    ctx.restore()
    if (!this.glows) return
    gx.save()
    gx.setTransform(1, 0, 0, 1, 0, 0)
    gx.globalAlpha = 1
    gx.drawImage(this.gcv, this.gX + (x - this.fx) / 4, this.gY + (y - this.fy) / 4)
    gx.restore()
  }
}
