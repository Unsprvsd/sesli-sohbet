// BARBUT — the rules (no network, no screen). Two dice, thrown in turns.
// 3-3, 5-5, 6-6 or 6-5 = the thrower takes the pot. 1-1, 2-2, 4-4 or 1-2 = the thrower is
// out. Everything else: the dice go to the next player. The last one left takes the pot.
// (Winning and losing throws are equally likely: 5 in 36 each.)
// The table's HOST browser keeps the state and picks the numbers, not the thrower.
// Alone at the table: a bot plays along, but only for fun.

import { rollValues, throwTrack, type Throw } from '../dice/physics'

export const BB_MAX_PLAYERS = 6
/** a player who does not throw this long: the dice are thrown for them */
export const TURN_MS = 30000
const BOT_HOLD_MS = 900
const BOT_THROW_MS = 2100
/** after the dice stopped, the result stays this long */
const REST_MS = 1500

export const WIN = ['3-3', '5-5', '6-6', '6-5']
export const LOSE = ['1-1', '2-2', '4-4', '2-1']
export type Outcome = 'win' | 'lose' | 'pass'
/** the higher number first */
export const pairOf = (v: number[]) => [...v].sort((a, b) => b - a).join('-')
export const outcomeOf = (v: number[]): Outcome => (WIN.includes(pairOf(v)) ? 'win' : LOSE.includes(pairOf(v)) ? 'lose' : 'pass')

export type Player = { pid: string; name: string; bot: boolean; inn: boolean; out: boolean }
export type Phase = 'lobby' | 'throw' | 'roll' | 'end'
/** how the hand let go (the numbers are not in it) */
export type Hand = Pick<Throw, 'power' | 'x' | 'z' | 'dx' | 'dz'>

export type BarbutState = {
  phase: Phase
  /** id of this game (for the point bookkeeping) */
  round: string
  stake: number
  fun: boolean
  pot: number
  players: Player[]
  turn: number
  /** the thrower has the dice in the hand (the others see them shake) */
  holding: boolean
  /** the last throw and its number (1, 2, 3 ... in this game) */
  last: Throw | null
  throwNo: number
  /** how long that throw is shown (ms) */
  showMs: number
  winner: string | null
  payouts: Record<string, number>
  since: number
}

export type Action =
  | { a: 'in'; value: boolean }
  | { a: 'stake'; stake: number; fun: boolean }
  | { a: 'hold'; value: boolean }
  | ({ a: 'throw' } & Hand)
  | { a: 'again' }

export const emptyState = (): BarbutState => ({
  phase: 'lobby', round: '', stake: 5, fun: false, pot: 0, players: [], turn: 0, holding: false, last: null, throwNo: 0, showMs: 0, winner: null, payouts: {}, since: 0,
})
export const running = (p: string) => p === 'throw' || p === 'roll'

const newId = () => Math.floor(Math.random() * 1e12).toString(36) + Math.floor(Math.random() * 1e12).toString(36)
const newPlayer = (pid: string, name: string, bot = false): Player => ({ pid, name, bot, inn: false, out: false })

/** keep the players in step with the people at the table (join / leave) */
export function setSeats(s: BarbutState, people: { pid: string; name: string }[], now: number): boolean {
  let changed = false
  for (const p of [...s.players]) {
    if (p.bot) continue
    const here = people.find((x) => x.pid === p.pid)
    if (here && here.name !== p.name) {
      p.name = here.name
      changed = true
    }
    if (here) continue
    if (s.phase === 'lobby') {
      s.players = s.players.filter((x) => x !== p)
      changed = true
    } else if (running(s.phase) && !p.out) {
      // gone in the middle of a game: out, the stake stays in the pot
      const wasTurn = s.players[s.turn] === p
      p.out = true
      changed = true
      if (!checkEnd(s, now) && wasTurn && s.phase === 'throw') next(s, now)
    }
  }
  if (s.phase === 'lobby') {
    for (const p of people) {
      if (s.players.length >= BB_MAX_PLAYERS || s.players.some((x) => x.pid === p.pid)) continue
      s.players.push(newPlayer(p.pid, p.name))
      changed = true
    }
    if (changed) maybeStart(s, now)
  }
  return changed
}

function maybeStart(s: BarbutState, now: number) {
  if (s.phase !== 'lobby' || !s.players.length || !s.players.every((p) => p.inn)) return
  if (s.players.length === 1) {
    if (!s.fun) return
    s.players.push({ ...newPlayer('bot-1', 'bot', true), inn: true })
  }
  s.pot = s.fun ? 0 : s.stake * s.players.length
  Object.assign(s, { phase: 'throw', round: newId(), turn: Math.floor(Math.random() * s.players.length), holding: false, last: null, throwNo: 0, winner: null, payouts: {}, since: now })
}

function finish(s: BarbutState, p: Player | undefined, now: number) {
  Object.assign(s, { phase: 'end', holding: false, winner: p?.pid ?? null, payouts: p && s.pot ? { [p.pid]: s.pot } : {}, since: now })
}

function checkEnd(s: BarbutState, now: number): boolean {
  const left = s.players.filter((p) => !p.out)
  if (left.length > 1) return false
  finish(s, left[0], now)
  return true
}

function next(s: BarbutState, now: number) {
  for (let k = 1; k <= s.players.length; k++) {
    const i = (s.turn + k) % s.players.length
    if (s.players[i].out) continue
    s.turn = i
    break
  }
  Object.assign(s, { phase: 'throw', holding: false, since: now })
}

const num = (v: unknown, lo: number, hi: number) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v as number)) : (lo + hi) / 2)

function doThrow(s: BarbutState, hand: Hand, now: number, roll: (n: number) => number[]) {
  s.last = {
    seed: Math.floor(Math.random() * 2 ** 32), values: roll(2),
    power: num(hand.power, 0, 1), x: num(hand.x, -9, 9), z: num(hand.z, -9, 9), dx: num(hand.dx, -99, 99), dz: num(hand.dz, -99, 99),
  }
  const t = throwTrack(s.last)
  Object.assign(s, { phase: 'roll', holding: false, throwNo: s.throwNo + 1, showMs: Math.round(t.frames * t.dt * 1000) + REST_MS, since: now })
}

const anyHand = (): Hand => ({ power: 0.3 + Math.random() * 0.5, x: (Math.random() - 0.5) * 4, z: 1, dx: Math.random() - 0.5, dz: -0.4 - Math.random() * 0.4 })

/** the game clock: the bot, a player who takes too long, what a throw means */
export function tick(s: BarbutState, now: number, roll = rollValues): boolean {
  const age = now - s.since
  const p = s.players[s.turn]
  if (s.phase === 'throw') {
    if (p.bot && !s.holding && age >= BOT_HOLD_MS && age < BOT_THROW_MS) {
      s.holding = true
      return true
    }
    if (age < (p.bot ? BOT_THROW_MS : TURN_MS)) return false
    doThrow(s, anyHand(), now, roll)
    return true
  }
  if (s.phase === 'roll' && age >= s.showMs) {
    const o = outcomeOf(s.last!.values)
    if (o === 'win' && !p.out) finish(s, p, now)
    else {
      if (o === 'lose') p.out = true
      if (!checkEnd(s, now)) next(s, now)
    }
    return true
  }
  return false
}

/** apply what a person did. Returns true when the state changed (false = not allowed). */
export function act(s: BarbutState, pid: string, action: Action, hostPid: string, now: number, roll = rollValues): boolean {
  if (action.a === 'stake') {
    if (s.phase !== 'lobby' || pid !== hostPid) return false
    const stake = Math.max(1, Math.min(9999, Math.floor(action.stake) || 1))
    if (stake === s.stake && !!action.fun === s.fun) return false
    s.stake = stake
    s.fun = !!action.fun
    for (const x of s.players) x.inn = false // new terms: everyone says yes again
    return true
  }
  const p = s.players.find((x) => x.pid === pid && !x.bot)
  if (!p) return false
  const mine = s.phase === 'throw' && s.players[s.turn] === p
  switch (action.a) {
    case 'in':
      if (s.phase !== 'lobby' || p.inn === !!action.value) return false
      p.inn = !!action.value
      maybeStart(s, now)
      return true
    case 'hold':
      if (!mine || s.holding === !!action.value) return false
      s.holding = !!action.value
      return true
    case 'throw':
      if (!mine) return false
      doThrow(s, action, now, roll)
      return true
    case 'again':
      if (s.phase !== 'end') return false
      Object.assign(s, emptyState(), { stake: s.stake, fun: s.fun, players: s.players.filter((x) => !x.bot).map((x) => newPlayer(x.pid, x.name)) })
      return true
  }
  return false
}

/** nothing is secret in this game: everyone sees the same (+ how old the current step is) */
export type BarbutView = Omit<BarbutState, 'since' | 'showMs'> & { age: number; me: number }
export function viewFor(s: BarbutState, pid: string, now: number): BarbutView {
  const { since, showMs: _showMs, ...rest } = s
  return { ...rest, age: Math.max(0, now - since), me: s.players.findIndex((p) => p.pid === pid && !p.bot) }
}

export function isView(v: any): v is BarbutView {
  const t = v?.last
  return (
    !!v && typeof v === 'object' && Array.isArray(v.players) && v.players.length <= BB_MAX_PLAYERS && !!v.payouts && typeof v.payouts === 'object' &&
    (t === null || (!!t && Array.isArray(t.values) && t.values.length === 2 && t.values.every((n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 6) &&
      [t.seed, t.power, t.x, t.z, t.dx, t.dz].every(Number.isFinite)))
  )
}
