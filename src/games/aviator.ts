// AVIATOR — the rules: how the number climbs and when the plane flies away (no network, no screen).
// The number starts at 1.00 and grows faster and faster. The end is chosen BEFORE the flight:
// the chance to reach x is 0.97 / x (2x: about half, 10x: one in ten), so whatever number you
// take, 97 % comes back in the long run. At 100x the flight ends and everybody still in is paid.

export const MAX_X = 100
/** what comes back in the long run */
export const BACK = 0.97
/** growth per second: 2x after 7 s, 10x after 23 s, 100x after 46 s */
export const GROWTH = 0.1

/** the number after `t` seconds in the air (two digits, rounded down) */
export const multAt = (t: number) => Math.min(MAX_X, Math.max(1, Math.floor(Math.exp(GROWTH * Math.max(0, t)) * 100 + 1e-6) / 100))
/** after how many seconds the number is reached */
export const timeOf = (x: number) => Math.log(Math.max(1, x)) / GROWTH
/** where the plane flies away; `r` = 0..1 by chance */
export const pickEnd = (r = Math.random()) => Math.min(MAX_X, Math.max(1, Math.floor((BACK * 100) / Math.max(1e-9, 1 - r) + 1e-6) / 100))
/** what a bet pays when it is taken out at x (whole points, rounded down) */
export const payOf = (bet: number, x: number) => Math.floor((bet * Math.round(x * 100)) / 100)
export const showX = (x: number) => `${x.toFixed(2)}x`
