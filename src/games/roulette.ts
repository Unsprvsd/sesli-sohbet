// ROULETTE — the rules: the wheel, the bets and what they pay (no network, no screen).
// European wheel: 37 pockets, one zero. A bet is a set of numbers; it pays 36 / (how many
// numbers) - 1 to 1, and the stake comes back. On zero everything that does not cover the zero
// loses. (Option "la partage": red / black, even / odd, low / high get half of the stake back.)

/** the numbers in the order they stand on the wheel, clockwise */
export const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36])
export type Shade = 'red' | 'black' | 'green'
export const shadeOf = (n: number): Shade => (n === 0 ? 'green' : RED.has(n) ? 'red' : 'black')

export type Bet = { nums: number[]; amount: number }
export const keyOf = (nums: number[]) => [...nums].sort((a, b) => a - b).join('-')

const all = Array.from({ length: 36 }, (_, i) => i + 1)
/** the big fields around the numbers */
export const FIELDS: { label: string; nums: number[]; half?: boolean }[] = [
  { label: '1st 12', nums: all.slice(0, 12) }, { label: '2nd 12', nums: all.slice(12, 24) }, { label: '3rd 12', nums: all.slice(24) },
  { label: '1-18', nums: all.slice(0, 18), half: true }, { label: 'even', nums: all.filter((n) => n % 2 === 0), half: true },
  { label: 'red', nums: all.filter((n) => RED.has(n)), half: true }, { label: 'black', nums: all.filter((n) => !RED.has(n)), half: true },
  { label: 'odd', nums: all.filter((n) => n % 2 === 1), half: true }, { label: '19-36', nums: all.slice(18), half: true },
]
/** the three columns: 3, 6 .. 36 / 2, 5 .. 35 / 1, 4 .. 34 */
export const COLUMNS = [0, 2, 1].map((m) => all.filter((n) => n % 3 === m))

const row = (n: number) => Math.ceil(n / 3)
const sameRow = (a: number[]) => a.every((n) => n > 0 && row(n) === row(a[0]))
/** the name of a bet, or null = these numbers cannot be bet together */
export function nameOf(nums: number[]): string | null {
  const s = [...nums].sort((a, b) => a - b), k = keyOf(s)
  if (new Set(s).size !== s.length || s.some((n) => !Number.isInteger(n) || n < 0 || n > 36)) return null
  if (s.length === 1) return 'straight'
  if (s[0] === 0) return ['0-1', '0-2', '0-3'].includes(k) ? 'split' : ['0-1-2', '0-2-3'].includes(k) ? 'street' : k === '0-1-2-3' ? 'corner' : null
  if (s.length === 2) return (s[1] - s[0] === 3) || (s[1] - s[0] === 1 && sameRow(s)) ? 'split' : null
  if (s.length === 3) return sameRow(s) && s[2] - s[0] === 2 ? 'street' : null
  if (s.length === 4) return s[1] === s[0] + 1 && s[2] === s[0] + 3 && s[3] === s[0] + 4 && sameRow(s.slice(0, 2)) ? 'corner' : null
  if (s.length === 6) return sameRow(s.slice(0, 3)) && s.every((n, i) => n === s[0] + i) ? 'six line' : null
  const field = FIELDS.find((f) => keyOf(f.nums) === k)
  if (field) return field.label
  return COLUMNS.some((c) => keyOf(c) === k) ? 'column' : null
}
/** x to 1 */
export const paysOf = (nums: number[]) => 36 / nums.length - 1
/** what comes back for a bet (the stake included) */
export function returnOf(bet: Bet, result: number, partage = false): number {
  if (bet.nums.includes(result)) return bet.amount * (paysOf(bet.nums) + 1)
  return partage && result === 0 && bet.nums.length === 18 ? Math.floor(bet.amount / 2) : 0
}

/** a fair number 0..36 from the browser's secure random source */
export function spinNumber(): number {
  const b = new Uint8Array(1)
  do crypto.getRandomValues(b)
  while (b[0] >= 222) // 222 = 6 x 37: every number equally likely
  return b[0] % 37
}
