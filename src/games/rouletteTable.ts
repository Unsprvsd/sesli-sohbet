// ROULETTE — the game table for up to 6 people against the house (no network, no screen).
// Bets + payouts: roulette.ts, the ball: roulette/physics.ts. The table's HOST browser keeps the
// state and picks the number (useTable.ts). Everybody bets at the same time: the first chip
// starts the clock, when it runs out (or everybody is ready) the wheel turns. Bets are gull
// points (taken when the wheel starts, paid when the ball lies); "for fun" = play chips.

import { spinTrack, type Spin } from '../roulette/physics'
import { keyOf, nameOf, returnOf, spinNumber, type Bet } from './roulette'

export const RL_MAX_PLAYERS = 6
export const FUN_CHIPS = 200
export const BET_MS = 25000
/** the result stays this long before new bets */
export const END_MS = 5500
/** the most on one field / on the whole table, per player (an "all in" may be more) */
export const MAX_BET = 500
export const MAX_TOTAL = 1000
/** the most an "all in" can be */
export const MAX_ALL_IN = 1_000_000
const MAX_FIELDS = 40

export type Player = {
  pid: string
  name: string
  away: boolean
  /** no more bets from me, the wheel may turn */
  ready: boolean
  bets: Bet[]
  /** the bets of the round before ("same again") */
  last: Bet[]
  /** play chips (only used "for fun") */
  chips: number
  /** what came back in the round that just ended */
  back: number
}
export type Phase = 'bet' | 'spin' | 'end'
export type Done = { round: string; puts: Record<string, number>; won: Record<string, number> }
export type RouletteState = {
  phase: Phase
  round: string
  fun: boolean
  players: Player[]
  spin: Spin | null
  spinNo: number
  /** the last numbers, newest first (the running one is not in it) */
  came: number[]
  history: Done[]
  since: number
}
export type Action =
  | { a: 'bet'; nums: number[]; amount: number }
  /** everything I have left on one field: the table's limits do not count */
  | { a: 'allin'; nums: number[]; amount: number }
  | { a: 'unbet'; nums: number[] }
  | { a: 'clear' }
  | { a: 'again' }
  | { a: 'ready'; value: boolean }
  | { a: 'fun'; value: boolean }
  | { a: 'cap'; max: number }

export const emptyState = (): RouletteState => ({ phase: 'bet', round: '', fun: false, players: [], spin: null, spinNo: 0, came: [], history: [], since: 0 })
/** chips lie on the table and the wheel turns */
export const running = (p: string) => p === 'spin'
export const totalOf = (bets: Bet[]) => bets.reduce((n, b) => n + b.amount, 0)
export const spinMs = (s: Spin) => { const t = spinTrack(s.seed); return Math.round(t.frames * t.dt * 1000) }

const newId = () => Math.floor(Math.random() * 1e12).toString(36) + Math.floor(Math.random() * 1e12).toString(36)
const newPlayer = (pid: string, name: string): Player => ({ pid, name, away: false, ready: false, bets: [], last: [], chips: FUN_CHIPS, back: 0 })
const anyBet = (s: RouletteState) => s.players.some((p) => p.bets.length)

export function setSeats(s: RouletteState, people: { pid: string; name: string }[], now: number): boolean {
  let changed = false
  for (const p of [...s.players]) {
    const here = people.find((x) => x.pid === p.pid)
    if (here) {
      if (here.name !== p.name || p.away) {
        p.name = here.name
        p.away = false
        changed = true
      }
    } else if (s.phase === 'spin' && p.bets.length) {
      // (the chips stay on the table until the ball lies)
      if (!p.away) changed = true
      p.away = true
    } else {
      s.players = s.players.filter((x) => x !== p)
      changed = true
    }
  }
  for (const p of people) {
    if (s.players.length >= RL_MAX_PLAYERS) break
    if (s.players.some((x) => x.pid === p.pid)) continue
    s.players.push(newPlayer(p.pid, p.name))
    changed = true
  }
  if (changed && s.phase === 'bet' && !anyBet(s)) s.since = now
  return changed
}

function start(s: RouletteState, now: number, pick: () => number) {
  for (const p of s.players) {
    if (s.fun) p.chips -= totalOf(p.bets)
    if (p.bets.length) p.last = p.bets.map((b) => ({ ...b }))
    Object.assign(p, { ready: false, back: 0 })
  }
  s.spin = { seed: Math.floor(Math.random() * 2 ** 32), number: pick() }
  Object.assign(s, { phase: 'spin', round: newId(), spinNo: s.spinNo + 1, since: now })
}

export function tick(s: RouletteState, now: number, pick = spinNumber): boolean {
  const age = now - s.since
  if (s.phase === 'bet') {
    if (!anyBet(s) || (age < BET_MS && !s.players.every((p) => p.ready))) return false
    start(s, now, pick)
    return true
  }
  if (s.phase === 'spin') {
    if (age < spinMs(s.spin!) + 300) return false
    const n = s.spin!.number
    for (const p of s.players) {
      p.back = p.bets.reduce((sum, b) => sum + returnOf(b, n), 0)
      if (s.fun) p.chips += p.back
    }
    if (!s.fun) {
      const bettors = s.players.filter((p) => p.bets.length)
      s.history = [...s.history, { round: s.round, puts: Object.fromEntries(bettors.map((p) => [p.pid, totalOf(p.bets)])), won: Object.fromEntries(bettors.filter((p) => p.back).map((p) => [p.pid, p.back])) }].slice(-8)
    }
    s.came = [n, ...s.came].slice(0, 14)
    Object.assign(s, { phase: 'end', since: now })
    return true
  }
  if (age < END_MS) return false
  s.players = s.players.filter((p) => !p.away)
  for (const p of s.players) Object.assign(p, { bets: [], back: 0, ready: false, chips: s.fun && p.chips <= 0 ? FUN_CHIPS : p.chips })
  Object.assign(s, { phase: 'bet', round: '', since: now })
  return true
}

export function act(s: RouletteState, pid: string, action: Action, hostPid: string, now: number): boolean {
  const p = s.players.find((x) => x.pid === pid)
  if (!p || s.phase !== 'bet') return false
  const empty = !anyBet(s)
  /** put chips down, as far as the limits allow (`all` = an all in, now or in the round before) */
  const put = (nums: unknown, amount: unknown, all = false): boolean => {
    const most = all ? MAX_ALL_IN : MAX_TOTAL
    if (!Array.isArray(nums) || nums.length > 18 || !nameOf(nums as number[])) return false
    const n = Math.floor(Number(amount)), k = keyOf(nums as number[]), old = p.bets.find((b) => keyOf(b.nums) === k), total = totalOf(p.bets)
    if (!(n >= 1) || (old?.amount ?? 0) + n > (all ? most : MAX_BET) || total + n > (s.fun ? Math.min(most, p.chips) : most)) return false
    if (old) old.amount += n
    else if (p.bets.length >= MAX_FIELDS) return false
    else p.bets.push({ nums: [...(nums as number[])], amount: n })
    p.ready = false
    if (empty) s.since = now // the first chip starts the clock
    return true
  }
  switch (action.a) {
    case 'bet':
      return put(action.nums, action.amount)
    case 'allin':
      return put(action.nums, action.amount, true)
    case 'unbet': {
      const k = Array.isArray(action.nums) ? keyOf(action.nums) : '', i = p.bets.findIndex((b) => keyOf(b.nums) === k)
      if (i < 0) return false
      p.bets.splice(i, 1)
      p.ready = false
      return true
    }
    case 'clear':
      if (!p.bets.length) return false
      p.bets = []
      p.ready = false
      return true
    case 'again': {
      if (!p.last.length) return false
      p.bets = []
      return p.last.map((b) => put(b.nums, b.amount, true)).some(Boolean)
    }
    case 'ready':
      if (p.ready === !!action.value) return false
      p.ready = !!action.value
      return true
    case 'cap': {
      // fewer points than chips on the table (spent in the shop meanwhile): the last chips go back,
      // only as many as needed (else an all in would vanish for one point)
      const max = Math.max(0, Math.floor(Number(action.max) || 0))
      if (s.fun || totalOf(p.bets) <= max) return false
      while (p.bets.length && totalOf(p.bets) > max) {
        const b = p.bets[p.bets.length - 1], over = totalOf(p.bets) - max
        if (b.amount > over) b.amount -= over
        else p.bets.pop()
      }
      return true
    }
    case 'fun':
      if (pid !== hostPid || s.fun === !!action.value) return false
      s.fun = !!action.value
      for (const x of s.players) Object.assign(x, { bets: [], last: [], ready: false, chips: FUN_CHIPS })
      return true
  }
  return false
}

/** nothing is secret (the number is only sent when no bets are possible any more) */
export type RouletteView = Omit<RouletteState, 'since'> & { age: number; me: number }
export function viewFor(s: RouletteState, pid: string, now: number): RouletteView {
  const { since, ...rest } = s
  return { ...rest, age: Math.max(0, now - since), me: s.players.findIndex((p) => p.pid === pid) }
}
const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
const isBets = (v: any) => Array.isArray(v) && v.length <= MAX_FIELDS && v.every((b: any) => b && Array.isArray(b.nums) && b.nums.length <= 18 && nameOf(b.nums) !== null && int(b.amount, 1, MAX_ALL_IN))
export function isView(v: any): v is RouletteView {
  return (
    !!v && typeof v === 'object' && ['bet', 'spin', 'end'].includes(v.phase) && typeof v.round === 'string' && Array.isArray(v.players) && v.players.length <= RL_MAX_PLAYERS &&
    v.players.every((p: any) => p && typeof p.pid === 'string' && typeof p.name === 'string' && isBets(p.bets) && isBets(p.last) && int(p.chips, 0, 1e9) && int(p.back, 0, 36 * MAX_ALL_IN)) &&
    int(v.me, -1, v.players.length - 1) && int(v.spinNo, 0, 1e9) && (v.spin === null ? v.phase === 'bet' : !!v.spin && int(v.spin.seed, 0, 2 ** 32) && int(v.spin.number, 0, 36)) &&
    Array.isArray(v.came) && v.came.length <= 14 && v.came.every((n: unknown) => int(n, 0, 36)) &&
    Array.isArray(v.history) && v.history.length <= 8 && v.history.every((h: any) => h && typeof h.round === 'string' && h.puts && h.won)
  )
}
