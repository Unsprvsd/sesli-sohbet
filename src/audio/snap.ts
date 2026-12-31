// Finds MY short sound (finger snap, tongue click, ...) twice in a row. No ready-made model: I teach it
// with a few examples of my sound, and with sounds that must NOT count (typing, mouse, talking).
//
// 1. a sudden jump in loudness = a "knock" (snap, key press, "t", ...)
// 2. its picture: how loud 12 pitch bands are in 6 moments of the next 80 ms (volume does not matter)
// 3. it is my sound if it is close to one of my examples, and clearly closer than to any "other" sound
// 4. two of them 0.12–0.7 s apart, with nothing in between = the command

const HOP = 128 // 2.7 ms at 48 kHz
const SIZE = 256
const AFTER = 31 * HOP // sound needed after the start of a knock (83 ms)
const BEFORE = HOP
const RING = 16384
const BANDS = 12
const PARTS = [0, 2, 4, 8, 14, 22, 30] // moments, in hops
const DEEP = 45 // dB below the loudest spot that still count

const GAP_MIN = 0.12
const GAP_MAX = 0.7
const REST = 0.1 // one knock per 100 ms
const CALM = 0.35 // strict: silence needed before and after the pair

export type Picture = number[]
export type Taught = { mine: Picture[]; other: Picture[] }
export type Knock = { at: number; picture: Picture; mine: boolean; far: number; farOther: number; limit: number }

export class SnapFinder {
  taught: Taught = { mine: [], other: [] }
  /** harder to trigger: used while a trigger would OPEN the mic */
  strict = false
  onKnock: (k: Knock) => void = () => {}
  onDouble: () => void = () => {}

  private rate: number
  private ring = new Float32Array(RING)
  private n = 0 // samples so far
  private hopSum = 0
  private last = 0 // high-pass
  private noise = 1e-6
  private recent = [0, 0, 0, 0]
  private startAt = -1 // a knock waits for the rest of its sound
  private restUntil = 0
  private knocks: { at: number; mine: boolean }[] = []
  private pairAt = -1 // strict: a pair waits for silence after it

  constructor(rate = 48000) {
    this.rate = rate
  }

  /** forget what was heard, keep what was taught */
  clear() {
    this.startAt = this.pairAt = -1
    this.knocks = []
  }

  feed(block: Float32Array) {
    for (const v of block) {
      this.ring[this.n & (RING - 1)] = v
      const high = v - this.last // steps count, hum does not
      this.last = v
      this.hopSum += high * high
      if (++this.n % HOP === 0) this.hop()
    }
  }

  private hop() {
    const e = this.hopSum / HOP
    this.hopSum = 0
    const before = Math.max(...this.recent)
    const jump = e > 2e-7 && e > this.noise * 16 && e > before * 5
    this.recent.shift()
    this.recent.push(e)
    // the noise level goes down fast and up slowly
    this.noise += (e - this.noise) * (e < this.noise ? 0.1 : 0.003)
    if (this.noise < 1e-9) this.noise = 1e-9
    if (jump && this.startAt < 0 && this.n >= this.restUntil && this.n > SIZE * 2) {
      this.startAt = this.n - HOP
      this.restUntil = this.n + REST * this.rate
    }
    if (this.startAt >= 0 && this.n >= this.startAt + AFTER) {
      const at = this.startAt
      this.startAt = -1
      this.judge(at)
    }
    if (this.pairAt >= 0 && this.startAt < 0 && this.n - this.pairAt > CALM * this.rate) {
      this.pairAt = -1
      this.fire()
    }
  }

  private fire() {
    this.knocks = []
    this.onDouble()
  }

  private judge(at: number) {
    const picture = this.picture(at - BEFORE)
    const { far, farOther, limit, mine } = compare(picture, this.taught, this.strict)
    this.onKnock({ at: at / this.rate, picture, mine, far, farOther, limit })
    this.pairAt = -1 // something came after the pair: typing or talking, not a command
    const [older, prev] = this.knocks.slice(-2).length === 2 ? this.knocks.slice(-2) : [undefined, this.knocks.at(-1)]
    this.knocks.push({ at, mine })
    if (this.knocks.length > 4) this.knocks.shift()
    if (!mine || !prev?.mine) return
    const gap = (at - prev.at) / this.rate
    if (gap < GAP_MIN || gap > GAP_MAX) return
    if (!this.strict) return this.fire()
    if (older && (prev.at - older.at) / this.rate < CALM) return
    this.pairAt = at
  }

  private picture(from: number): Picture {
    const p: Picture = []
    const re = new Float64Array(SIZE)
    const im = new Float64Array(SIZE)
    const lo = 400
    const hi = 14000
    for (let k = 0; k + 1 < PARTS.length; k++) {
      const sum = new Float64Array(BANDS)
      for (let h = PARTS[k]; h < PARTS[k + 1]; h++) {
        for (let i = 0; i < SIZE; i++) {
          re[i] = this.ring[(from + h * HOP + i) & (RING - 1)] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE))
          im[i] = 0
        }
        fft(re, im)
        for (let b = 1; b < SIZE / 2; b++) {
          const hz = (b * this.rate) / SIZE
          const band = Math.floor((Math.log(hz / lo) / Math.log(hi / lo)) * BANDS)
          if (band >= 0 && band < BANDS) sum[band] += re[b] * re[b] + im[b] * im[b]
        }
      }
      for (const s of sum) p.push(10 * Math.log10(s / (PARTS[k + 1] - PARTS[k]) + 1e-12))
    }
    const top = Math.max(...p)
    return p.map((v) => Math.round(Math.max(-DEEP, v - top) * 10) / 10)
  }
}

export function distance(a: Picture, b: Picture) {
  let s = 0
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2
  return Math.sqrt(s / a.length)
}

const nearest = (p: Picture, list: Picture[]) => list.reduce((m, q) => (q === p ? m : Math.min(m, distance(p, q))), Infinity)

/** how far from my examples still counts: as far as my examples are from each other, and a bit */
export function limitOf(mine: Picture[]) {
  if (mine.length < 3) return 0
  const d = mine.map((p) => nearest(p, mine)).sort((a, b) => a - b)
  return Math.min(11, Math.max(5, d[Math.floor(d.length * 0.75)] * 1.35))
}

export function compare(p: Picture, taught: Taught, strict: boolean) {
  const far = nearest(p, taught.mine)
  const farOther = nearest(p, taught.other)
  const limit = limitOf(taught.mine) * (strict ? 0.92 : 1)
  return { far, farOther, limit, mine: far < limit && far < farOther * (strict ? 0.85 : 0.95) }
}

function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) [re[i], re[j]] = [re[j], re[i]]
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len / 2
    for (let k = 0; k < half; k++) {
      const c = Math.cos((-2 * Math.PI * k) / len)
      const s = Math.sin((-2 * Math.PI * k) / len)
      for (let i = k; i < n; i += len) {
        const x = re[i + half] * c - im[i + half] * s
        const y = re[i + half] * s + im[i + half] * c
        re[i + half] = re[i] - x
        im[i + half] = im[i] - y
        re[i] += x
        im[i] += y
      }
    }
  }
}
