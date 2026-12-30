// UP / DOWN — old hourly prices of real coins (coins.json, made once by tools/get_coins.mjs) and
// the pick of a random piece of them. No network, no screen.
// Fair: the direction is chosen FIRST (half / half), then a piece that goes that way. So "always up"
// wins no more often than anything else, whatever the coins did in those months.

/** open, high, low, close */
export type Candle = [number, number, number, number]
export type CoinFile = { name: string; t0: number; unit: number; p0: number; d: number[] }[]
/** THE ODDS of a line: how far (part of the price) the price must go for each number in LEVELS.
 *  What a line pays = 1 / the chance to win it, so every line gives back the same in the long run.
 *  The chance = 1/2 (the right direction) x how many of the coin's OLD pieces that were about as
 *  wild as this chart went that far. Example: 200 of 1000 falls reached -2 % -> 1/2 x 1/5 -> 10x. */
export type Far = { up: number[]; down: number[] }
export const LEVELS = [2, 2.25, 2.5, 3, 3.5, 4, 5, 6, 8, 10, 13, 17, 22, 30, 40, 55, 75, 100]
/** what a line pays (two digits); 0 = only the direction */
export function payFor(far: number[], line: number): number {
  if (line <= far[0]) return LEVELS[0]
  for (let i = 1; i < far.length; i++)
    if (line <= far[i]) {
      const k = far[i] > far[i - 1] ? (line - far[i - 1]) / (far[i] - far[i - 1]) : 1
      return Math.floor(LEVELS[i - 1] * (LEVELS[i] / LEVELS[i - 1]) ** k * 100 + 1e-6) / 100
    }
  return LEVELS[LEVELS.length - 1]
}
export type Piece = { far: Far;  coin: string; /** time of the first new candle */ at: number; past: Candle[]; next: Candle[] }

/** candles you see before the bet / that come after it */
export const PAST = 40
export const NEXT = 12
/** a piece must move at least this much (part of the price), so the winner can be seen */
const MOVE = 0.002
/** so many old pieces, the most similar ones, tell the odds */
const ALIKE = 1400
/** measured (tools/test-updown.mjs): without it lines gave back a few percent too much */
const FURTHER = 1.02

/** `moves` / `wild`: for the piece whose new candles start at PAST + i */
type Coin = { name: string; t0: number; candles: Candle[]; moves: number[]; wild: number[] }
let coins: Coin[] | null = null

export function setCoins(file: CoinFile) {
  coins = file.map((c) => {
    const digits = Math.max(0, Math.ceil(-Math.log10(c.unit))), real = (u: number) => Number((u * c.unit).toFixed(digits))
    const candles: Candle[] = []
    let o = c.p0
    for (let i = 0; i < c.d.length; i += 3) {
      const e = o + c.d[i]
      candles.push([real(o), real(Math.max(o, e) + c.d[i + 1]), real(Math.min(o, e) - c.d[i + 2]), real(e)])
      o = e
    }
    const moves: number[] = [], wild: number[] = []
    for (let i = PAST; i + NEXT <= candles.length; i++) {
      moves.push(candles[i + NEXT - 1][3] / candles[i - 1][3] - 1)
      let sum = 0
      for (let k = i - PAST; k < i; k++) sum += (candles[k][1] - candles[k][2]) / candles[k][0]
      wild.push(Math.sqrt(sum / PAST)) // the root: calm charts wake up, wild ones calm down
    }
    return { name: c.name, t0: c.t0, candles, moves, wild }
  })
}
let loading: Promise<void> | null = null
/** only the table's host needs them */
export function loadCoins() {
  loading ??= import('./coins.json').then(
    (m) => setCoins(m.default as CoinFile),
    () => void (loading = null), // no internet right now: the next call tries again
  )
}

function farOf(c: Coin, i: number): Far {
  const w = c.wild[i], near = c.moves.map((m, k) => ({ z: (m * w) / c.wild[k], m, off: Math.abs(Math.log(c.wild[k] / w)) })).filter((q) => Math.abs(q.m) >= MOVE).sort((a, b) => a.off - b.off).slice(0, ALIKE)
  const side = (s: number) => {
    const far = near.filter((q) => q.m * s > 0).map((q) => Math.abs(q.z)).sort((a, b) => a - b)
    let last = MOVE
    return LEVELS.map((x, k) => (last = k ? Math.max(last + 0.0001, Math.round((far[Math.min(far.length - 1, Math.floor(far.length * (1 - 2 / x)))] ?? 0) * FURTHER * 1e5) / 1e5) : MOVE))
  }
  return { up: side(1), down: side(-1) }
}

export function pickPiece(rnd: () => number = Math.random): Piece | null {
  if (!coins) {
    loadCoins()
    return null
  }
  const up = rnd() < 0.5
  for (let k = 0; k < 500; k++) {
    const c = coins[Math.floor(rnd() * coins.length)], i = PAST + Math.floor(rnd() * (c.candles.length - PAST - NEXT + 1))
    const from = c.candles[i - 1][3], move = (c.candles[i + NEXT - 1][3] - from) / from
    if (Math.abs(move) >= MOVE && move > 0 === up) return { far: farOf(c, i - PAST), coin: c.name, at: c.t0 + i * 3600e3, past: c.candles.slice(i - PAST, i), next: c.candles.slice(i, i + NEXT) }
  }
  return null
}

export const showPrice = (p: number) => (p >= 1000 ? p.toFixed(0) : p >= 10 ? p.toFixed(2) : p.toFixed(4))
