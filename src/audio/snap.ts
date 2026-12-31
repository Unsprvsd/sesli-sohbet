// Finds a finger snap. Nothing to teach: a tiny neural net, trained once on open
// recordings (tools/snap/README.md), comes with the site (snapNet.json, a few KB).
//
// 1. a sudden jump in loudness = a "knock" (snap, key press, "t", ...)
// 2. its picture: how loud 18 pitch bands are in 10 moments around it (volume does not matter)
// 3. the net says how much the picture looks like a snap, 0..1
// 4. a snap with a short silence before and after it = the command. (Typing and talking go on, so the
//    silence keeps them out.) Two quick snaps count as one command; a longer row is no command.
// The training uses this same file for steps 1 + 2.

const HOP = 128 // 2.7 ms at 48 kHz
const SIZE = 256
const RING = 32768
const BANDS = 18
const LOW = 300
const HIGH = 16000
const PARTS = [-6, 0, 1, 2, 4, 7, 11, 16, 23, 32, 42] // moments, in hops from the start of the knock
const AFTER = (PARTS[PARTS.length - 1] + 2) * HOP // sound needed after the start (117 ms)
const DEEP = 50 // dB below the loudest spot that still count

const REST = 0.1 // one knock per 100 ms

/** when a snap is a command; measured with tools/snap/exam.mjs */
export const RULES = {
  /** silence needed before and after (s) */
  calm: 0.35,
  /** the same when it would OPEN the mic: a wrong opening is worse than a wrong silence */
  calmStrict: 0.5,
  /** other sounds this much fainter (power) than the snap do not disturb: fingers sliding, a chair */
  faint: 0.1,
  /** ... and it must be this much surer */
  strictMore: 1,
  /** after a command: deaf for this long (s) */
  rest: 0.6,
}

export const PICTURE_SIZE = BANDS * (PARTS.length - 1)
export type Picture = Float32Array
export type Net = { a: number[][]; b: number[]; c: number[]; d: number }
export type Knock = { at: number; picture: Picture; score: number; mine: boolean; /** '' = a command if silence follows, else what is wrong */ why: string }

/** picture → 0..1: one hidden layer */
export function scoreOf(net: Net, p: Picture) {
  let out = net.d
  for (let h = 0; h < net.b.length; h++) {
    let v = net.b[h]
    const w = net.a[h]
    for (let i = 0; i < p.length; i++) v += w[i] * p[i]
    if (v > 0) out += net.c[h] * v
  }
  return 1 / (1 + Math.exp(-out))
}

/** the right `need` for this person and mic, from the scores of about ten of their snaps:
 *  as strict as possible while four of five snaps can still open the mic */
export function needFor(scores: number[]): number | null {
  const good = scores.filter((s) => s >= 0.5).map((s) => Math.log(s / Math.max(1 - s, 1e-6))).sort((a, b) => a - b)
  if (good.length < 5) return null
  const need = good[Math.floor(good.length * 0.2)] - RULES.strictMore
  return Math.min(4, Math.max(0.5, Math.floor(need * 2) / 2))
}

export class SnapFinder {
  /** picture → how sure it is a snap, 0..1 (null = nothing is ever a snap) */
  score: ((p: Picture) => number) | null
  /** how sure it must be (log-odds: 0 = 50 %, 2 = 88 %, 3 = 95 %). Higher = fewer false ones, more misses */
  need = 1
  /** harder to trigger: used while a trigger would OPEN the mic */
  strict = false
  onKnock: (k: Knock) => void = () => {}
  onSnap: () => void = () => {}

  private rate: number
  private ring = new Float32Array(RING)
  private n = 0 // samples so far
  private hopSum = 0
  private last = 0 // high-pass
  private noise = 1e-6
  private recent = [0, 0, 0, 0]
  private startAt = -1 // a knock waits for the rest of its sound
  private loud = 0
  private restUntil = 0
  private before: { at: number; loud: number }[] = [] // the sounds before
  private waitAt = -1 // a snap waits for silence after it
  private waitLoud = 0
  private waitCount = 0
  private deafUntil = 0

  constructor(score: ((p: Picture) => number) | null = null, rate = 48000) {
    this.score = score
    this.rate = rate
  }

  /** forget what was heard */
  clear() {
    this.startAt = this.waitAt = -1
    this.before = []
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
    const here = this.n - HOP
    if (this.startAt >= 0) {
      // the fingers slide before they snap: the loud part is the real start
      if (e > this.loud * 4) this.startAt = here
      this.loud = Math.max(this.loud, e)
    } else if (jump && this.n >= this.restUntil && this.n > SIZE * 8) {
      this.startAt = here
      this.loud = e
    }
    if (this.startAt >= 0 && this.n >= this.startAt + AFTER) {
      const at = this.startAt
      this.startAt = -1
      this.restUntil = at + REST * this.rate
      this.judge(at, this.loud)
    }
    if (this.waitAt >= 0 && this.startAt < 0 && this.n - this.waitAt > this.calm() * this.rate) {
      this.waitAt = -1
      this.deafUntil = this.n + RULES.rest * this.rate
      this.onSnap()
    }
  }

  private judge(at: number, loud: number) {
    const picture = this.picture(at)
    const score = this.score ? this.score(picture) : 0
    const sure = Math.log(Math.max(score, 1e-6) / Math.max(1 - score, 1e-6))
    const mine = score > 0 && sure >= this.need + (this.strict ? RULES.strictMore : 0)
    const why = this.check(at, loud, mine)
    this.onKnock({ at: at / this.rate, picture, score, mine, why })
  }

  private calm() {
    return this.strict ? RULES.calmStrict : RULES.calm
  }

  private check(at: number, loud: number, mine: boolean): string {
    const past = this.before
    this.before = [...past.slice(-2), { at, loud }]
    if (this.waitAt >= 0) {
      if (mine && ++this.waitCount <= 2) {
        this.waitAt = at // the second of two quick snaps
        return ''
      }
      if (mine || loud > this.waitLoud * RULES.faint) this.waitAt = -1
      return mine ? 'a row' : 'no snap'
    }
    if (!mine) return 'no snap'
    if (at < this.deafUntil) return 'just switched'
    if (past.some((k) => k.loud > loud * RULES.faint && at - k.at < this.calm() * this.rate)) return 'sound before'
    this.waitAt = at
    this.waitLoud = loud
    this.waitCount = 1
    return ''
  }

  private picture(at: number): Picture {
    const p = new Float32Array(PICTURE_SIZE)
    const re = new Float64Array(SIZE)
    const im = new Float64Array(SIZE)
    const bin = (b: number) => Math.round((LOW * (HIGH / LOW) ** (b / BANDS) * SIZE) / this.rate)
    let top = -200
    for (let k = 0; k + 1 < PARTS.length; k++) {
      const sum = new Float64Array(BANDS)
      for (let h = PARTS[k]; h < PARTS[k + 1]; h++) {
        for (let i = 0; i < SIZE; i++) {
          re[i] = this.ring[(at + (h - 1) * HOP + i) & (RING - 1)] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE))
          im[i] = 0
        }
        fft(re, im)
        for (let b = 0; b < BANDS; b++) {
          const from = bin(b)
          const to = Math.max(from + 1, bin(b + 1))
          let s = 0
          for (let i = from; i < to; i++) s += re[i] * re[i] + im[i] * im[i]
          sum[b] += s
        }
      }
      for (let b = 0; b < BANDS; b++) {
        const v = 10 * Math.log10(sum[b] / (PARTS[k + 1] - PARTS[k]) + 1e-12)
        p[k * BANDS + b] = v
        if (v > top) top = v
      }
    }
    // loudest spot = 1, 50 dB below it and less = 0
    for (let i = 0; i < p.length; i++) p[i] = Math.max(0, 1 + (p[i] - top) / DEEP)
    return p
  }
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
