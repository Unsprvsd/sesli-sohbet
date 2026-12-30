// Downloads old hourly prices once (public market data, no account) -> src/games/coins.json for the
// game "Up / Down". Run: node tools/get_coins.mjs
// Per coin: t0 = time of the first candle, unit = the smallest price step, p0 = first open price,
// d = for each candle [close - open, high above the body, low below the body] in units.
// A candle opens where the one before closed.
import { writeFileSync } from 'node:fs'
const H = 3600e3, WANT = 3000
const COINS = [['BTC', '2024-01-10'], ['ETH', '2024-04-01'], ['SOL', '2024-08-01'], ['DOGE', '2024-10-15'], ['XRP', '2024-11-01'], ['AVAX', '2025-02-01']]
const get = async ([name, day]) => {
  let from = Date.parse(day), rows = []
  while (rows.length < WANT) {
    const r = await fetch(`https://data-api.binance.vision/api/v3/klines?symbol=${name}USDT&interval=1h&limit=1000&startTime=${from}`)
    if (!r.ok) throw new Error(name + ' ' + r.status)
    const part = await r.json()
    if (!part.length) break
    rows.push(...part)
    from = part.at(-1)[0] + H
  }
  rows.forEach((r, i) => { if (i && r[0] - rows[i - 1][0] !== H) throw new Error(name + ' has a gap') })
  const unit = Number((Number(rows[0][1]) / 20000).toPrecision(1)), u = (x) => Math.round(Number(x) / unit)
  let open = u(rows[0][1])
  const p0 = open, d = []
  for (const r of rows) {
    const c = u(r[4])
    d.push(c - open, Math.max(0, u(r[2]) - Math.max(open, c)), Math.max(0, Math.min(open, c) - u(r[3])))
    open = c
  }
  return { name, t0: rows[0][0], unit, p0, d }
}
const all = await Promise.all(COINS.map(get))
writeFileSync('src/games/coins.json', JSON.stringify(all))
for (const c of all) console.log(c.name, c.d.length / 3, 'candles, step', c.unit)
