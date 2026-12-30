// UP / DOWN — the game table: a piece of a real coin's past, will the price be higher or lower
// after the next candles? (no network, no screen). Prices: coins.ts. The table's HOST browser
// keeps the state (useTable.ts); the coming candles are only sent when the bets are closed.
// Bets are gull points (taken when the candles start, paid when they are done).
// Only the direction = 2x. With a LINE the price must end behind it: the further, the more it pays
// (up to 100x, the maths: LEVELS in coins.ts). Right direction but not behind the line = lost.

import { payOf } from './aviator'
import { LEVELS, NEXT, PAST, payFor, pickPiece, type Candle, type Piece } from './coins'

export const UD_MAX_PLAYERS = 6
export const BET_MS = 8000
/** one new candle */
export const CANDLE_MS = 600
export const RUN_MS = NEXT * CANDLE_MS
/** the points come this much later, so that every screen is done */
export const GRACE_MS = 500
export const END_MS = 3500
export const MAX_BET = 500

export type Dir = 'up' | 'down'
/** line = how far from the price of the bet (0.02 = 2 %, 0 = only the direction), x = what it pays */
export type Bet = { amount: number; dir: Dir; line: number; x: number }
export type Player = { pid: string; name: string; away: boolean; bet: Bet | null }
export type Phase = 'bet' | 'run' | 'end'
export type Done = { round: string; puts: Record<string, number>; won: Record<string, number> }
export type UpDownState = {
  phase: Phase
  round: string
  players: Player[]
  /** the piece of this round (null = the prices are still loading) */
  piece: Piece | null
  no: number
  /** how the last rounds ended, newest first */
  came: Dir[]
  history: Done[]
  since: number
}
export type Action =
  /** my bet (amount 0 = none) */
  | { a: 'bet'; amount: number; dir: Dir; line: number }
  | { a: 'cap'; max: number }

export const emptyState = (): UpDownState => ({ phase: 'bet', round: '', players: [], piece: null, no: 0, came: [], history: [], since: 0 })
export const running = (p: string) => p === 'run'
/** the price the bets are about */
export const priceOf = (p: { past: Candle[] }) => p.past[p.past.length - 1][3]
export const wayOf = (p: { past: Candle[]; next: Candle[] }): Dir => (p.next[p.next.length - 1][3] > priceOf(p) ? 'up' : 'down')

export const lineOf = (line: number) => Math.round(line * 1e4) / 1e4
/** did the price end behind the line? */
export function isRight(b: Bet, p: { past: Candle[]; next: Candle[] }): boolean {
  const from = priceOf(p), move = ((p.next[p.next.length - 1][3] - from) / from) * (b.dir === 'up' ? 1 : -1)
  return move > 0 && move >= b.line - 1e-9
}
/** the line's price */
export const linePrice = (from: number, b: { dir: Dir; line: number }) => from * (1 + (b.dir === 'up' ? b.line : -b.line))

const newId = () => Math.floor(Math.random() * 1e12).toString(36) + Math.floor(Math.random() * 1e12).toString(36)

export function setSeats(s: UpDownState, people: { pid: string; name: string }[], _now: number): boolean {
  let changed = false
  for (const p of [...s.players]) {
    const here = people.find((x) => x.pid === p.pid)
    if (here) {
      if (here.name !== p.name || p.away) {
        p.name = here.name
        p.away = false
        changed = true
      }
    } else if (s.phase === 'run' && p.bet) {
      if (!p.away) changed = true
      p.away = true // the bet stays
    } else {
      s.players = s.players.filter((x) => x !== p)
      changed = true
    }
  }
  for (const p of people) {
    if (s.players.length >= UD_MAX_PLAYERS) break
    if (s.players.some((x) => x.pid === p.pid)) continue
    s.players.push({ pid: p.pid, name: p.name, away: false, bet: null })
    changed = true
  }
  return changed
}

export function tick(s: UpDownState, now: number, pick: () => Piece | null = pickPiece): boolean {
  const age = now - s.since
  if (s.phase === 'bet') {
    if (!s.piece) {
      s.piece = pick()
      if (!s.piece) return false
      s.no++
      s.since = now
      return true
    }
    if (age < BET_MS) return false
    Object.assign(s, { phase: 'run', round: newId(), since: now })
    return true
  }
  if (s.phase === 'run') {
    if (age < RUN_MS + GRACE_MS) return false
    const way = wayOf(s.piece!), bettors = s.players.filter((p) => p.bet)
    if (bettors.length)
      s.history = [...s.history, { round: s.round, puts: Object.fromEntries(bettors.map((p) => [p.pid, p.bet!.amount])), won: Object.fromEntries(bettors.filter((p) => isRight(p.bet!, s.piece!)).map((p) => [p.pid, payOf(p.bet!.amount, p.bet!.x)])) }].slice(-8)
    s.came = [way, ...s.came].slice(0, 20)
    Object.assign(s, { phase: 'end', since: now })
    return true
  }
  if (age < END_MS) return false
  s.players = s.players.filter((p) => !p.away)
  for (const p of s.players) p.bet = null
  Object.assign(s, { phase: 'bet', round: '', piece: null, since: now })
  tick(s, now, pick)
  return true
}

export function act(s: UpDownState, pid: string, action: Action, _hostPid: string, _now: number): boolean {
  const p = s.players.find((x) => x.pid === pid)
  if (!p || s.phase !== 'bet') return false
  if (action.a === 'bet') {
    const amount = Number(action.amount)
    if (amount === 0) {
      if (!p.bet) return false
      p.bet = null
      return true
    }
    if (!s.piece || !Number.isInteger(amount) || amount < 1 || amount > MAX_BET || (action.dir !== 'up' && action.dir !== 'down')) return false
    const far = s.piece.far[action.dir], max = far[far.length - 1]
    let line = Number(action.line)
    if (!(line >= 0 && line < 10)) return false
    line = line <= far[0] ? 0 : Math.min(lineOf(line), max)
    p.bet = { amount, dir: action.dir, line, x: payFor(far, line) }
    return true
  }
  if (action.a === 'cap') {
    // fewer points than the bet (spent meanwhile): the bet gets smaller
    const max = Math.max(0, Math.floor(Number(action.max) || 0))
    if (!p.bet || p.bet.amount <= max) return false
    p.bet = max ? { ...p.bet, amount: max } : null
    return true
  }
  return false
}

/** while the bets are open: no coming candles, no date */
export type UpDownView = Omit<UpDownState, 'since'> & { age: number; me: number }
export function viewFor(s: UpDownState, pid: string, now: number): UpDownView {
  const { since, ...rest } = s
  return { ...rest, piece: s.piece && s.phase === 'bet' ? { ...s.piece, next: [], at: 0 } : s.piece, age: Math.max(0, now - since), me: s.players.findIndex((p) => p.pid === pid) }
}
const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
const isCandles = (v: any, n: number) => Array.isArray(v) && v.length === n && v.every((c: any) => Array.isArray(c) && c.length === 4 && c.every((x: unknown) => typeof x === 'number' && x > 0 && x < 1e9) && c[1] >= Math.max(c[0], c[3]) && c[2] <= Math.min(c[0], c[3]))
const isBet = (b: any) => b === null || (!!b && int(b.amount, 1, MAX_BET) && (b.dir === 'up' || b.dir === 'down') && typeof b.line === 'number' && b.line >= 0 && b.line < 10 && typeof b.x === 'number' && b.x >= 2 && b.x <= 100)
const isFar = (v: any) => Array.isArray(v) && v.length === LEVELS.length && v.every((x: unknown, i: number) => typeof x === 'number' && x > (i ? v[i - 1] : 0) && x < 10)
export function isView(v: any): v is UpDownView {
  return (
    !!v && typeof v === 'object' && ['bet', 'run', 'end'].includes(v.phase) && typeof v.round === 'string' && Array.isArray(v.players) && v.players.length <= UD_MAX_PLAYERS &&
    v.players.every((p: any) => p && typeof p.pid === 'string' && typeof p.name === 'string' && isBet(p.bet)) &&
    int(v.me, -1, v.players.length - 1) && int(v.no, 0, 1e9) && typeof v.age === 'number' && v.age >= 0 &&
    (v.piece === null ? v.phase === 'bet' : !!v.piece && typeof v.piece.coin === 'string' && v.piece.coin.length <= 10 && !!v.piece.far && isFar(v.piece.far.up) && isFar(v.piece.far.down) && int(v.piece.at, 0, 1e14) && isCandles(v.piece.past, PAST) && isCandles(v.piece.next, v.phase === 'bet' ? 0 : NEXT)) &&
    Array.isArray(v.came) && v.came.length <= 20 && v.came.every((d: unknown) => d === 'up' || d === 'down') &&
    Array.isArray(v.history) && v.history.length <= 8 && v.history.every((h: any) => h && typeof h.round === 'string' && h.puts && h.won)
  )
}
