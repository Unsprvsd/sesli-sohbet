// AVIATOR — the game table: everybody sits in the same plane (no network, no screen).
// The rules of the number: aviator.ts. The table's HOST browser keeps the state (useTable.ts).
// 4 s for the bets, then the plane flies by itself, bets or not; a bet made during a flight waits
// for the next one. Bets are gull points (taken at the start, paid after the flight).
//
// Fair with slow connections: every screen shows the flight DELAY_MS later than the host's clock,
// and a "take" carries the number that person SAW. It counts if the plane was still there at that
// number; the host waits GRACE_MS after the end for the last ones.
// Only the host knows the end before the plane is gone (viewFor leaves it out).

import { MAX_X, multAt, payOf, pickEnd, timeOf } from './aviator'

export const AV_MAX_PLAYERS = 6
export const FUN_CHIPS = 200
export const BET_MS = 4000
export const DELAY_MS = 500
export const GRACE_MS = 1200
/** the result stays this long before new bets */
export const END_MS = 2300
export const MAX_BET = 500
/** the smallest number to take the money at */
export const MIN_X = 1.01

/** auto = take it out by itself at this number (0 = I do it) */
export type Bet = { amount: number; auto: number }
export type Player = {
  pid: string
  name: string
  away: boolean
  bet: Bet | null
  /** the bet for the flight after this one */
  next: Bet | null
  /** the number I took it out at (0 = still in / lost) */
  out: number
  /** play chips (only used "for fun") */
  chips: number
}
export type Phase = 'bet' | 'fly' | 'end'
export type Done = { round: string; puts: Record<string, number>; won: Record<string, number> }
export type AviatorState = {
  phase: Phase
  round: string
  fun: boolean
  /** the opener switched: counts from the next bets on */
  nextFun: boolean
  players: Player[]
  /** where it flies away (secret until `known`) */
  end: number
  known: boolean
  flight: number
  /** the last ends, newest first */
  came: number[]
  history: Done[]
  since: number
}
export type Action =
  /** my bet (amount 0 = none): for this flight, or for the next one if the plane is in the air */
  | { a: 'bet'; amount: number; auto: number }
  /** take my money, at the number I saw */
  | { a: 'take'; x: number }
  | { a: 'fun'; value: boolean }
  | { a: 'cap'; max: number }

export const emptyState = (): AviatorState => ({ phase: 'bet', round: '', fun: false, nextFun: false, players: [], end: 1, known: false, flight: 0, came: [], history: [], since: 0 })
export const running = (p: string) => p === 'fly'
/** what a player gets back after a flight */
export const wonOf = (p: Player) => (p.bet && p.out ? payOf(p.bet.amount, p.out) : 0)

const newId = () => Math.floor(Math.random() * 1e12).toString(36) + Math.floor(Math.random() * 1e12).toString(36)
const two = (x: number) => Math.round(x * 100) / 100

export function setSeats(s: AviatorState, people: { pid: string; name: string }[], now: number): boolean {
  let changed = false
  if (!s.since) {
    s.since = now
    changed = true
  }
  for (const p of [...s.players]) {
    const here = people.find((x) => x.pid === p.pid)
    if (here) {
      if (here.name !== p.name || p.away) {
        p.name = here.name
        p.away = false
        changed = true
      }
    } else if (s.phase === 'fly' && p.bet) {
      // (the bet stays in the plane; an "auto" still works)
      if (!p.away) changed = true
      p.away = true
    } else {
      s.players = s.players.filter((x) => x !== p)
      changed = true
    }
  }
  for (const p of people) {
    if (s.players.length >= AV_MAX_PLAYERS) break
    if (s.players.some((x) => x.pid === p.pid)) continue
    s.players.push({ pid: p.pid, name: p.name, away: false, bet: null, next: null, out: 0, chips: FUN_CHIPS })
    changed = true
  }
  return changed
}

/** everybody whose "auto" number was reached; at the top everybody who is still in */
function takeAutos(s: AviatorState, x: number): boolean {
  let changed = false
  for (const p of s.players) {
    if (!p.bet || p.out) continue
    if (p.bet.auto && p.bet.auto <= x && p.bet.auto <= s.end) p.out = p.bet.auto
    else if (x >= MAX_X && s.end >= MAX_X) p.out = MAX_X
    else continue
    changed = true
  }
  return changed
}

export function tick(s: AviatorState, now: number, pick: () => number = pickEnd): boolean {
  const age = now - s.since
  if (s.phase === 'bet') {
    if (age < BET_MS || !s.players.length) return false
    if (s.fun) for (const p of s.players) p.chips -= p.bet?.amount ?? 0
    Object.assign(s, { phase: 'fly', round: newId(), flight: s.flight + 1, end: pick(), known: false, since: now })
    return true
  }
  if (s.phase === 'fly') {
    const T = timeOf(s.end) * 1000
    let changed = takeAutos(s, age >= T ? s.end : multAt(age / 1000))
    if (age >= T && !s.known) changed = s.known = true
    if (age < T + GRACE_MS) return changed
    const bettors = s.players.filter((p) => p.bet)
    if (s.fun) for (const p of bettors) p.chips += wonOf(p)
    else if (bettors.length)
      s.history = [...s.history, { round: s.round, puts: Object.fromEntries(bettors.map((p) => [p.pid, p.bet!.amount])), won: Object.fromEntries(bettors.filter((p) => p.out).map((p) => [p.pid, wonOf(p)])) }].slice(-8)
    s.came = [s.end, ...s.came].slice(0, 14)
    Object.assign(s, { phase: 'end', since: now })
    return true
  }
  if (age < END_MS) return false
  s.players = s.players.filter((p) => !p.away)
  const other = s.fun !== s.nextFun
  s.fun = s.nextFun
  for (const p of s.players) {
    if (other || p.chips < 1) p.chips = FUN_CHIPS
    const next = other || (s.fun && (p.next?.amount ?? 0) > p.chips) ? null : p.next
    Object.assign(p, { bet: next, next: null, out: 0 })
  }
  Object.assign(s, { phase: 'bet', round: '', known: false, since: now })
  return true
}

export function act(s: AviatorState, pid: string, action: Action, hostPid: string, now: number): boolean {
  const p = s.players.find((x) => x.pid === pid)
  if (!p) return false
  switch (action.a) {
    case 'bet': {
      const amount = Number(action.amount), auto = two(Number(action.auto))
      const key = s.phase === 'bet' ? 'bet' : 'next'
      if (amount === 0) {
        if (!p[key]) return false
        p[key] = null
        return true
      }
      if (!Number.isInteger(amount) || amount < 1 || amount > MAX_BET) return false
      if (!(auto === 0 || (auto >= MIN_X && auto <= MAX_X))) return false
      if (key === 'bet' && s.fun && amount > p.chips) return false
      p[key] = { amount, auto }
      return true
    }
    case 'take': {
      const x = two(Number(action.x)), age = (now - s.since) / 1000
      if (s.phase !== 'fly' || !p.bet || p.out) return false
      // not from the future, not from long ago, and the plane was still there
      if (!(x >= MIN_X && x <= s.end && x <= multAt(age) && x >= multAt(age - 3))) return false
      p.out = x
      return true
    }
    case 'cap': {
      // fewer points than the bet (spent meanwhile): the bet gets smaller
      const max = Math.max(0, Math.floor(Number(action.max) || 0))
      if (s.fun || s.phase === 'fly') return false
      const key = s.phase === 'bet' ? 'bet' : 'next', b = p[key]
      if (!b || b.amount <= max) return false
      p[key] = max ? { ...b, amount: max } : null
      return true
    }
    case 'fun':
      if (pid !== hostPid || s.nextFun === !!action.value) return false
      s.nextFun = !!action.value
      return true
  }
  return false
}

/** `end` = 0 as long as the plane is in the air */
export type AviatorView = Omit<AviatorState, 'since' | 'known'> & { age: number; me: number }
export function viewFor(s: AviatorState, pid: string, now: number): AviatorView {
  const { since, known, ...rest } = s
  return { ...rest, end: known ? s.end : 0, age: Math.max(0, now - since), me: s.players.findIndex((p) => p.pid === pid) }
}
const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
const isX = (v: unknown) => typeof v === 'number' && v >= 1 && v <= MAX_X
const isBet = (b: any) => b === null || (!!b && int(b.amount, 1, MAX_BET) && (b.auto === 0 || isX(b.auto)))
export function isView(v: any): v is AviatorView {
  return (
    !!v && typeof v === 'object' && ['bet', 'fly', 'end'].includes(v.phase) && typeof v.round === 'string' && Array.isArray(v.players) && v.players.length <= AV_MAX_PLAYERS &&
    v.players.every((p: any) => p && typeof p.pid === 'string' && typeof p.name === 'string' && isBet(p.bet) && isBet(p.next) && (p.out === 0 || isX(p.out)) && int(p.chips, 0, 1e9)) &&
    int(v.me, -1, v.players.length - 1) && int(v.flight, 0, 1e9) && (v.end === 0 ? v.phase !== 'end' : isX(v.end)) && typeof v.age === 'number' && v.age >= 0 &&
    Array.isArray(v.came) && v.came.length <= 14 && v.came.every(isX) &&
    Array.isArray(v.history) && v.history.length <= 8 && v.history.every((h: any) => h && typeof h.round === 'string' && h.puts && h.won)
  )
}
