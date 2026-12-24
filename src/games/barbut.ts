// BARBUT — the rules (no network, no screen). Everyone sits in with chips (= gull points).
// Every hand: whoever has the dice says the bet, the others call (put the same) or pass. The
// bets lie in the middle, then two dice are thrown in turns:
// 3-3, 5-5, 6-6 or 6-5 = the thrower takes the pot. 1-1, 2-2, 4-4 or 1-2 = the thrower is
// out. Everything else: the dice go to the next player in this hand. The last one left takes
// the pot. (Winning and losing throws are equally likely: 5 in 36 each.) The next hand starts
// with the next player.
// The table's HOST browser keeps the state and picks the numbers, not the thrower.
// "For fun": 100 play chips for everyone, no points; alone at the table a bot plays along.

import { rollValues, throwTrack, type Throw } from '../dice/physics'

export const BB_MAX_PLAYERS = 6
export const BUY_MIN = 5
export const BUY_MAX = 500
export const FUN_CHIPS = 100
/** time to say the bet / to call or pass / to throw */
export const BET_MS = 25000
export const CALL_MS = 20000
export const TURN_MS = 30000
/** the result of a hand stays this long */
export const END_MS = 4500
const BOT_THINK_MS = 1300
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

export type Player = {
  pid: string
  name: string
  bot: boolean
  /** chips at the table (not counting what lies in the pot) */
  stack: number
  /** plays from the next hand on */
  sitting: boolean
  /** this hand: '' = has not said anything yet */
  said: '' | 'bet' | 'call' | 'pass'
  /** chips in the pot of this hand */
  put: number
  /** threw a losing pair (or left) in this hand */
  out: boolean
}
export type Phase = 'wait' | 'bet' | 'call' | 'throw' | 'roll' | 'end'
/** how the hand let go (the numbers are not in it) */
export type Hand = Pick<Throw, 'power' | 'x' | 'z' | 'dx' | 'dz'>
/** a finished hand: who put in and who got how much */
export type Done = { round: string; puts: Record<string, number>; won: Record<string, number> }

export type BarbutState = {
  phase: Phase
  /** id of this hand (for the point bookkeeping) */
  round: string
  /** the bet of this hand */
  stake: number
  fun: boolean
  pot: number
  players: Player[]
  /** pid of whoever started this hand */
  starter: string
  /** pid whose turn it is */
  turn: string
  /** the thrower has the dice in the hand (the others see them shake) */
  holding: boolean
  /** the last throw and its number (counts on over all hands) */
  last: Throw | null
  throwNo: number
  /** how long that throw is shown (ms) */
  showMs: number
  winner: string | null
  /** the last few finished hands, newest last */
  history: Done[]
  since: number
}

export type Action =
  | { a: 'sit'; value: boolean; buyIn?: number }
  | { a: 'cap'; max: number }
  | { a: 'fun'; value: boolean }
  | { a: 'bet'; amount: number }
  | { a: 'call'; value: boolean }
  | { a: 'hold'; value: boolean }
  | ({ a: 'throw' } & Hand)

export const emptyState = (): BarbutState => ({
  phase: 'wait', round: '', stake: 0, fun: false, pot: 0, players: [], starter: '', turn: '', holding: false, last: null, throwNo: 0, showMs: 0, winner: null, history: [], since: 0,
})
/** chips are in the middle */
export const running = (p: string) => p === 'throw' || p === 'roll'

const newId = () => Math.floor(Math.random() * 1e12).toString(36) + Math.floor(Math.random() * 1e12).toString(36)
const newPlayer = (pid: string, name: string, bot = false): Player => ({ pid, name, bot, stack: 0, sitting: false, said: '', put: 0, out: false })
export const canPlay = (p: Player) => p.sitting && p.stack > 0
const inHand = (p: Player) => p.put > 0 && !p.out
const get = (s: BarbutState, pid: string) => s.players.find((p) => p.pid === pid)

/** the first player after `pid` around the table that fits */
function after(s: BarbutState, pid: string, fits: (p: Player) => boolean): Player | undefined {
  const i = s.players.findIndex((p) => p.pid === pid)
  for (let k = 1; k <= s.players.length; k++) {
    const p = s.players[(i + k + s.players.length) % s.players.length]
    if (fits(p)) return p
  }
}

/** the most that can be bet: my chips, and at least one other must be able to call */
export function maxBet(players: Player[], pid: string): number {
  const me = players.find((p) => p.pid === pid)
  return Math.max(0, Math.min(me?.stack ?? 0, Math.max(0, ...players.filter((p) => p.pid !== pid && canPlay(p)).map((p) => p.stack))))
}

/** keep the players in step with the people at the table (join / leave) */
export function setSeats(s: BarbutState, people: { pid: string; name: string }[], now: number): boolean {
  let changed = false
  for (const p of [...s.players]) {
    if (p.bot) continue
    const here = people.find((x) => x.pid === p.pid)
    if (here) {
      if (here.name !== p.name) {
        p.name = here.name
        changed = true
      }
      continue
    }
    if (running(s.phase) && p.put > 0) {
      // gone in the middle of a hand: out, the bet stays in the pot; the seat is cleared after the hand
      if (p.out && !p.sitting) continue
      p.out = true
      p.sitting = false
      p.stack = 0
      changed = true
      if (!lastOne(s, now) && s.phase === 'throw' && s.turn === p.pid) pass(s, now)
    } else {
      const next = after(s, p.pid, (x) => x !== p)
      s.players = s.players.filter((x) => x !== p)
      changed = true
      if ((s.phase === 'bet' || s.phase === 'call') && s.starter === p.pid) {
        // (the hand starts again with the player after the one who left)
        if (next) startHand(s, now, next.pid)
        else toWait(s, now)
      } else if (s.phase === 'call') allSaid(s, now)
      if (s.starter === p.pid && next) s.starter = next.pid
    }
  }
  for (const p of people) {
    if (get(s, p.pid)) continue
    if (s.players.filter((x) => !x.bot).length >= BB_MAX_PLAYERS) break
    s.players.push(newPlayer(p.pid, p.name))
    changed = true
  }
  if (changed) wake(s, now)
  return changed
}

function toWait(s: BarbutState, now: number) {
  for (const p of s.players) Object.assign(p, { said: '', put: 0, out: false })
  Object.assign(s, { phase: 'wait', round: '', stake: 0, pot: 0, turn: '', holding: false, winner: null, since: now })
}

/** nobody plays: start as soon as two can */
function wake(s: BarbutState, now: number) {
  if (s.phase === 'wait') startHand(s, now)
}

/** a new hand; `first` = who gets the dice (left out: the next player after the last starter) */
function startHand(s: BarbutState, now: number, first?: string) {
  // the bot only fills in when one person plays for fun
  const people = s.players.filter((p) => !p.bot && canPlay(p))
  const bot = s.players.find((p) => p.bot)
  if (s.fun && people.length === 1) {
    if (!bot) s.players.push({ ...newPlayer('bot-1', 'bot', true), stack: FUN_CHIPS, sitting: true })
    else if (!bot.stack) bot.stack = FUN_CHIPS
  } else if (bot) s.players = s.players.filter((p) => !p.bot)
  toWait(s, now)
  if (s.players.filter(canPlay).length < 2) return
  const p = first && canPlay(get(s, first) ?? newPlayer('', '')) ? get(s, first)! : after(s, first ?? s.starter, canPlay)!
  Object.assign(s, { phase: 'bet', round: newId(), starter: p.pid, turn: p.pid })
}

/** everybody answered the bet? Then the chips go to the middle and the dice fly */
function allSaid(s: BarbutState, now: number) {
  if (s.players.some((p) => canPlay(p) && !p.said)) return
  const inn = s.players.filter((p) => p.said === 'bet' || p.said === 'call')
  if (inn.length < 2) {
    // nobody called: no chips move, the dice go on
    startHand(s, now)
    return
  }
  for (const p of inn) {
    p.stack -= s.stake
    p.put = s.stake
  }
  Object.assign(s, { phase: 'throw', pot: s.stake * inn.length, turn: s.starter, holding: false, since: now })
}

function doBet(s: BarbutState, p: Player, amount: number, now: number): boolean {
  const n = Math.floor(amount)
  if (!(n >= 1) || n > maxBet(s.players, p.pid)) return false
  p.said = 'bet'
  Object.assign(s, { stake: n, phase: 'call', since: now })
  for (const x of s.players) if (x !== p && canPlay(x) && x.stack < n) x.said = 'pass' // not enough chips
  allSaid(s, now)
  return true
}

function doCall(s: BarbutState, p: Player, value: boolean, now: number) {
  p.said = value ? 'call' : 'pass'
  allSaid(s, now)
}

function finish(s: BarbutState, p: Player | undefined, now: number) {
  if (p) p.stack += s.pot
  if (!s.fun) {
    const puts = Object.fromEntries(s.players.filter((x) => x.put > 0).map((x) => [x.pid, x.put]))
    s.history = [...s.history, { round: s.round, puts, won: p ? { [p.pid]: s.pot } : {} }].slice(-8)
  }
  Object.assign(s, { phase: 'end', holding: false, winner: p?.pid ?? null, since: now })
}

function lastOne(s: BarbutState, now: number): boolean {
  const left = s.players.filter(inHand)
  if (left.length > 1) return false
  finish(s, left[0], now)
  return true
}

/** the dice go to the next player in this hand */
function pass(s: BarbutState, now: number) {
  Object.assign(s, { phase: 'throw', turn: after(s, s.turn, inHand)?.pid ?? '', holding: false, since: now })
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

/** the game clock: the bot, players who take too long, what a throw means, the next hand */
export function tick(s: BarbutState, now: number, roll = rollValues): boolean {
  const age = now - s.since
  const p = get(s, s.turn)
  switch (s.phase) {
    case 'bet':
      if (!p) return false
      if (p.bot) return age >= BOT_THINK_MS && doBet(s, p, Math.min(maxBet(s.players, p.pid), [2, 5, 5, 10, 20][Math.floor(Math.random() * 5)]), now)
      if (age < BET_MS) return false
      // not there: sits out (keeps the chips), the dice go on
      p.sitting = false
      startHand(s, now)
      return true
    case 'call': {
      const late = s.players.filter((x) => canPlay(x) && !x.said && age >= (x.bot ? BOT_THINK_MS : CALL_MS))
      for (const x of late) if (s.phase === 'call' && !x.said) doCall(s, x, x.bot && Math.random() < 0.85, now)
      return late.length > 0
    }
    case 'throw':
      if (!p) return false
      if (p.bot && !s.holding && age >= BOT_HOLD_MS && age < BOT_THROW_MS) {
        s.holding = true
        return true
      }
      if (age < (p.bot ? BOT_THROW_MS : TURN_MS)) return false
      doThrow(s, anyHand(), now, roll)
      return true
    case 'roll': {
      if (age < s.showMs) return false
      const o = outcomeOf(s.last!.values)
      if (o === 'win' && p && !p.out) finish(s, p, now)
      else {
        if (o === 'lose' && p) p.out = true
        if (!lastOne(s, now)) pass(s, now)
      }
      return true
    }
    case 'end':
      if (age < END_MS) return false
      for (const x of s.players) if (!x.stack) x.sitting = false
      startHand(s, now)
      return true
  }
  return false
}

/** apply what a person did. Returns true when the state changed (false = not allowed). */
export function act(s: BarbutState, pid: string, action: Action, hostPid: string, now: number, roll = rollValues): boolean {
  if (action.a === 'fun') {
    if (pid !== hostPid || running(s.phase) || s.fun === !!action.value) return false
    s.fun = !!action.value
    s.players = s.players.filter((p) => !p.bot)
    for (const p of s.players) Object.assign(p, { stack: 0, sitting: false }) // other chips: everyone sits in again
    toWait(s, now)
    return true
  }
  const p = s.players.find((x) => x.pid === pid && !x.bot)
  if (!p) return false
  /** in this hand with chips in the middle */
  const busy = running(s.phase) && p.put > 0
  switch (action.a) {
    case 'sit':
      if (action.value) {
        if (p.sitting) return false
        if (p.stack <= 0) {
          const buy = s.fun ? FUN_CHIPS : Math.floor(Number(action.buyIn) || 0)
          if (!s.fun && (buy < BUY_MIN || buy > BUY_MAX)) return false
          p.stack = buy
        }
        p.sitting = true
        // sat in while the others already answer a bet: from the next hand on
        if (s.phase === 'call') p.said = 'pass'
        wake(s, now)
        return true
      }
      if (busy || (!p.sitting && !p.stack)) return false
      p.sitting = false
      p.stack = 0
      if (s.phase === 'bet' || s.phase === 'call') {
        if (s.starter === pid) startHand(s, now)
        else if (s.phase === 'call') allSaid(s, now)
        else if (s.players.filter(canPlay).length < 2) toWait(s, now)
      }
      return true
    case 'cap': {
      // the points went down meanwhile (shop): the chips follow them
      const max = Math.max(0, Math.floor(Number(action.max) || 0))
      if (s.fun || busy || p.stack <= max || (s.phase !== 'wait' && s.phase !== 'end' && p.said)) return false
      p.stack = max
      if (!max) p.sitting = false
      if (s.phase === 'bet' && (s.starter === pid || s.players.filter(canPlay).length < 2)) startHand(s, now, pid)
      else if (s.phase === 'call') {
        if (p.stack < s.stake) p.said = 'pass'
        allSaid(s, now)
      }
      return true
    }
    case 'bet':
      return s.phase === 'bet' && s.turn === pid && doBet(s, p, action.amount, now)
    case 'call':
      if (s.phase !== 'call' || p.said || !canPlay(p)) return false
      doCall(s, p, !!action.value, now)
      return true
    case 'hold':
      if (s.phase !== 'throw' || s.turn !== pid || s.holding === !!action.value) return false
      s.holding = !!action.value
      return true
    case 'throw':
      if (s.phase !== 'throw' || s.turn !== pid) return false
      doThrow(s, action, now, roll)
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
    !!v && typeof v === 'object' && Array.isArray(v.players) && v.players.length <= BB_MAX_PLAYERS + 1 &&
    Array.isArray(v.history) && v.history.length <= 8 && v.history.every((h: any) => h && typeof h.round === 'string' && h.puts && h.won) &&
    (t === null || (!!t && Array.isArray(t.values) && t.values.length === 2 && t.values.every((n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 6) &&
      [t.seed, t.power, t.x, t.z, t.dx, t.dz].every(Number.isFinite)))
  )
}
