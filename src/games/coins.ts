// UP / DOWN — old hourly prices of real coins (coins.json, made once by tools/get_coins.mjs) and
// the pick of a random piece of them. No network, no screen.
// Fair: the direction is chosen FIRST (half / half), then a piece that goes that way. So "always up"
// wins no more often than anything else, whatever the coins did in those months.

/** open, high, low, close */
export type Candle = [number, number, number, number]
export type CoinFile = { name: string; t0: number; unit: number; p0: number; d: number[] }[]
export type Piece = { coin: string; /** time of the first new candle */ at: number; past: Candle[]; next: Candle[] }

/** candles you see before the bet / that come after it */
export const PAST = 40
export const NEXT = 12
/** a piece must move at least this much (part of the price), so the winner can be seen */
const MOVE = 0.002

type Coin = { name: string; t0: number; candles: Candle[] }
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
    return { name: c.name, t0: c.t0, candles }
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

export function pickPiece(rnd: () => number = Math.random): Piece | null {
  if (!coins) {
    loadCoins()
    return null
  }
  const up = rnd() < 0.5
  for (let k = 0; k < 500; k++) {
    const c = coins[Math.floor(rnd() * coins.length)], i = PAST + Math.floor(rnd() * (c.candles.length - PAST - NEXT + 1))
    const from = c.candles[i - 1][3], move = (c.candles[i + NEXT - 1][3] - from) / from
    if (Math.abs(move) >= MOVE && move > 0 === up) return { coin: c.name, at: c.t0 + i * 3600e3, past: c.candles.slice(i - PAST, i), next: c.candles.slice(i, i + NEXT) }
  }
  return null
}

export const showPrice = (p: number) => (p >= 1000 ? p.toFixed(0) : p >= 10 ? p.toFixed(2) : p.toFixed(4))
