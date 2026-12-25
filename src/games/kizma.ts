// KIZMA BİRADER (Ludo) — the rules + the bots (no network, no screen).
// The table's HOST browser keeps the state and picks the numbers (useTable.ts).
//
// 2-4 seats, 4 pawns each, one die, 40 squares round the board + 4 goal squares per colour.
// A 6 brings a pawn from home to the start square; a 6 also throws again (even when nothing
// can move). Only a 6 could help (no pawn can walk) = up to 3 throws. Landing on another
// colour sends that pawn home. Never onto your own pawn. The goal needs the exact number and
// pawns do not jump over each other in there. All 4 in the goal = won.
// Free seats are bots (the opener can switch them off when two or more people play).
// Points: every person pays the stake at the start. Bots pay and win nothing: if a bot is
// first, the PERSON who is furthest takes the pot (a tie shares it).

import { rollValues, throwTrack, type Throw } from '../dice/physics'
import type { Hand } from './barbut'

export const SEATS = 4
export const PAWNS = 4
/** squares round the board */
export const RING = 40
export const HOME = -1
/** the last goal square: positions 0..39 = walked from my start, 40..43 = goal */
export const LAST = RING + PAWNS - 1
export const STAKE_MAX = 500
/** a person who does nothing this long: the computer does that one step for them */
export const THROW_MS = 25000
export const PICK_MS = 25000
const BOT_THROW_MS = 600
const BOT_PICK_MS = 350
/** after the die stopped, the number stays this long before something happens */
const REST_MS = 550
/** how the pawns walk (the screen uses the same numbers) */
export const STEP_MS = 170
export const FLY_MS = 520

export type Seat = {
  pid: string
  name: string
  bot: boolean
  /** a person who left during the game: the computer plays for them until they are back */
  away: boolean
  inn: boolean
  /** 0..3 = place round the board */
  color: number
  /** HOME, 0..39 or 40..43 */
  pawns: number[]
}
export type Phase = 'lobby' | 'throw' | 'roll' | 'pick' | 'move' | 'end'
export type Move = { seat: number; pawn: number; from: number; to: number; hit: { seat: number; pawn: number } | null }
export type Done = { round: string; puts: Record<string, number>; won: Record<string, number> }

export type KizmaState = {
  phase: Phase
  /** id of this game (for the point bookkeeping) */
  round: string
  stake: number
  fun: boolean
  /** bots take the free seats */
  fill: boolean
  pot: number
  seats: Seat[]
  turn: number
  /** throws left in this turn while nothing can move */
  tries: number
  holding: boolean
  last: Throw | null
  throwNo: number
  /** how long the running step (roll / move) is shown */
  showMs: number
  move: Move | null
  /** seat that brought all pawns in (-1 = nobody yet) */
  winner: number
  payouts: Record<string, number>
  history: Done[]
  since: number
}

export type Action =
  | { a: 'in'; value: boolean }
  | { a: 'stake'; stake: number; fun: boolean }
  | { a: 'fill'; value: boolean }
  | { a: 'hold'; value: boolean }
  | ({ a: 'throw' } & Hand)
  | { a: 'pick'; pawn: number }
  | { a: 'again' }

export const emptyState = (): KizmaState => ({
  phase: 'lobby', round: '', stake: 5, fun: false, fill: true, pot: 0, seats: [], turn: 0, tries: 1, holding: false, last: null, throwNo: 0, showMs: 0, move: null, winner: -1, payouts: {}, history: [], since: 0,
})
export const running = (p: string) => p !== 'lobby' && p !== 'end'

const newSeat = (pid: string, name: string, bot = false): Seat => ({ pid, name, bot, away: false, inn: false, color: 0, pawns: Array(PAWNS).fill(HOME) })
/** the computer decides for this seat */
const auto = (p: Seat) => p.bot || p.away
/** the square on the ring (0..39, the same for everyone) of a pawn, or -1 = home / goal */
export const ringOf = (color: number, pos: number) => (pos >= 0 && pos < RING ? (pos + color * (RING / SEATS)) % RING : -1)
/** squares walked by all pawns together (who is ahead?) */
export const progress = (p: Seat) => p.pawns.reduce((n, x) => n + x + 1, 0)
export const inGoal = (p: Seat) => p.pawns.filter((x) => x >= RING).length

/** where pawn i lands with v, or null = not allowed */
export function target(p: Seat, i: number, v: number): number | null {
  const from = p.pawns[i]
  if (from === undefined) return null
  const to = from === HOME ? (v === 6 ? 0 : -9) : from + v
  if (to < 0 || to > LAST || p.pawns.includes(to)) return null
  // no jumping over my own pawns inside the goal
  if (to > RING && p.pawns.some((x) => x >= RING && x > from && x < to)) return null
  return to
}
export const legal = (p: Seat, v: number): number[] => p.pawns.map((_, i) => i).filter((i) => target(p, i, v) !== null)

/** nothing but a 6 could move a pawn: three throws */
const triesFor = (p: Seat) => ([1, 2, 3, 4, 5].some((v) => legal(p, v).length) ? 1 : 3)

/** keep the seats in step with the people at the table (join / leave / come back) */
export function setSeats(s: KizmaState, people: { pid: string; name: string }[], now: number): boolean {
  let changed = false
  if (s.phase === 'lobby') {
    const stay = s.seats.filter((x) => people.some((p) => p.pid === x.pid))
    if (stay.length !== s.seats.length) {
      s.seats = stay
      changed = true
    }
  }
  for (const seat of s.seats) {
    if (seat.bot) continue
    const p = people.find((x) => x.pid === seat.pid)
    if (seat.away !== !p) {
      seat.away = !p
      changed = true
    }
    if (p && p.name !== seat.name) {
      seat.name = p.name
      changed = true
    }
  }
  if (s.phase === 'lobby') {
    for (const p of people) {
      if (s.seats.length >= SEATS || s.seats.some((x) => x.pid === p.pid)) continue
      s.seats.push(newSeat(p.pid, p.name))
      changed = true
    }
    if (changed) maybeStart(s, now)
  }
  return changed
}

const newId = () => Math.floor(Math.random() * 1e12).toString(36) + Math.floor(Math.random() * 1e12).toString(36)

function maybeStart(s: KizmaState, now: number) {
  if (s.phase !== 'lobby' || !s.seats.length || !s.seats.every((p) => p.inn)) return
  if (!s.fill && s.seats.length < 2) return
  s.pot = s.fun ? 0 : s.stake * s.seats.length
  if (s.fill) for (let k = 1; s.seats.length < SEATS; k++) s.seats.push(newSeat(`bot-${k}`, `bot ${k}`, true))
  // two people sit across from each other
  if (s.seats.filter((x) => !x.bot).length === 2 && s.seats.length === SEATS) s.seats = [s.seats[0], s.seats[2], s.seats[1], s.seats[3]]
  s.seats.forEach((p, i) => Object.assign(p, { color: s.seats.length === 2 ? i * 2 : i, pawns: Array(PAWNS).fill(HOME) }))
  Object.assign(s, { round: newId(), turn: Math.floor(Math.random() * s.seats.length), winner: -1, payouts: {}, move: null })
  beginTurn(s, now)
}

const throwNow = (s: KizmaState, now: number) => Object.assign(s, { phase: 'throw', holding: false, since: now })
function beginTurn(s: KizmaState, now: number) {
  s.tries = triesFor(s.seats[s.turn])
  throwNow(s, now)
}
function nextTurn(s: KizmaState, now: number) {
  s.turn = (s.turn + 1) % s.seats.length
  beginTurn(s, now)
}

const num = (v: unknown, lo: number, hi: number) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v as number)) : (lo + hi) / 2)
const anyHand = (): Hand => ({ power: 0.25 + Math.random() * 0.4, x: (Math.random() - 0.5) * 4, z: 1, dx: Math.random() - 0.5, dz: -0.4 - Math.random() * 0.4 })

function doThrow(s: KizmaState, hand: Hand, now: number, roll: (n: number) => number[]) {
  s.last = {
    seed: Math.floor(Math.random() * 2 ** 32), values: roll(1),
    power: num(hand.power, 0, 1), x: num(hand.x, -9, 9), z: num(hand.z, -9, 9), dx: num(hand.dx, -99, 99), dz: num(hand.dz, -99, 99),
  }
  const t = throwTrack(s.last)
  Object.assign(s, { phase: 'roll', holding: false, throwNo: s.throwNo + 1, showMs: Math.round(t.frames * t.dt * 1000) + REST_MS, since: now })
}

/** the die lies still: what can the player do with it? */
function resolve(s: KizmaState, now: number) {
  const p = s.seats[s.turn], v = s.last!.values[0]
  const can = legal(p, v)
  if (!can.length) {
    if (v === 6) beginTurn(s, now)
    else if (--s.tries > 0) throwNow(s, now)
    else nextTurn(s, now)
  } else if (new Set(can.map((i) => p.pawns[i])).size === 1) doMove(s, can[0], v, now) // only one choice
  else Object.assign(s, { phase: 'pick', since: now })
}

/** the pawn of another colour on that spot of mine */
function onSpot(s: KizmaState, seat: number, to: number): { seat: number; pawn: number } | null {
  const at = ringOf(s.seats[seat].color, to)
  if (at < 0) return null
  for (let k = 0; k < s.seats.length; k++) {
    if (k === seat) continue
    const pawn = s.seats[k].pawns.findIndex((x) => ringOf(s.seats[k].color, x) === at)
    if (pawn >= 0) return { seat: k, pawn }
  }
  return null
}

function doMove(s: KizmaState, pawn: number, v: number, now: number): boolean {
  const p = s.seats[s.turn]
  const to = target(p, pawn, v)
  if (to === null) return false
  const from = p.pawns[pawn]
  const hit = onSpot(s, s.turn, to)
  p.pawns[pawn] = to
  if (hit) s.seats[hit.seat].pawns[hit.pawn] = HOME
  const walk = from === HOME ? FLY_MS : (to - from) * STEP_MS
  Object.assign(s, { phase: 'move', move: { seat: s.turn, pawn, from, to, hit }, showMs: walk + (hit ? FLY_MS : 0) + 250, since: now })
  return true
}

/** how good is this move for the computer? */
function worth(s: KizmaState, pawn: number, v: number): number {
  const p = s.seats[s.turn], from = p.pawns[pawn], to = target(p, pawn, v)!
  /** other pawns that could hit this place with their next throw */
  const danger = (pos: number) => {
    const at = ringOf(p.color, pos)
    if (at < 0) return 0
    let n = 0
    for (const q of s.seats) {
      if (q === p) continue
      for (const x of q.pawns) {
        const r = ringOf(q.color, x)
        const d = (at - r + RING) % RING
        if (r >= 0 && d >= 1 && d <= 6 && x + d < RING) n++
      }
      if (at === ringOf(q.color, 0) && q.pawns.includes(HOME)) n++ // on their start square
    }
    return n
  }
  const hit = onSpot(s, s.turn, to)
  let w = Math.random() * 3 + to * 0.15
  if (hit) w += 30 + s.seats[hit.seat].pawns[hit.pawn]
  if (from === HOME) w += 28
  if (to >= RING && from < RING) w += 25
  // (the further a pawn has walked, the more there is to lose)
  w += danger(from) * (6 + Math.max(0, from) * 0.5) - danger(to) * (6 + to * 0.5)
  if (from === 0 && p.pawns.includes(HOME)) w += 10 // free the start square
  return w
}
export function best(s: KizmaState, v: number): number {
  const can = legal(s.seats[s.turn], v).map((i) => [worth(s, i, v), i])
  return can.sort((a, b) => b[0] - a[0])[0][1]
}

function finish(s: KizmaState, now: number) {
  const people = s.seats.filter((p) => !p.bot)
  const first = s.seats[s.turn]
  let takers = [first]
  if (auto(first)) {
    // the computer was first: the person at the table who is furthest
    const here = people.filter((p) => !p.away)
    const most = Math.max(0, ...here.map(progress))
    takers = here.filter((p) => progress(p) === most)
  }
  if (!s.fun && takers.length) {
    const share = Math.floor(s.pot / takers.length)
    s.payouts = Object.fromEntries(takers.map((p, i) => [p.pid, share + (i < s.pot % takers.length ? 1 : 0)]))
  }
  if (!s.fun) s.history = [...s.history, { round: s.round, puts: Object.fromEntries(people.map((p) => [p.pid, s.stake])), won: s.payouts }].slice(-8)
  Object.assign(s, { phase: 'end', winner: s.turn, since: now })
}

/** the game clock */
export function tick(s: KizmaState, now: number, roll = rollValues): boolean {
  if (!running(s.phase)) return false
  const age = now - s.since
  const p = s.seats[s.turn]
  switch (s.phase) {
    case 'throw':
      if (age < (auto(p) ? BOT_THROW_MS : THROW_MS)) return false
      doThrow(s, anyHand(), now, roll)
      return true
    case 'roll':
      if (age < s.showMs) return false
      resolve(s, now)
      return true
    case 'pick':
      if (age < (auto(p) ? BOT_PICK_MS : PICK_MS)) return false
      return doMove(s, best(s, s.last!.values[0]), s.last!.values[0], now)
    case 'move':
      if (age < s.showMs) return false
      if (inGoal(p) === PAWNS) finish(s, now)
      else if (s.last!.values[0] === 6) beginTurn(s, now)
      else nextTurn(s, now)
      return true
  }
  return false
}

/** apply what a person did. Returns true when the state changed (false = not allowed). */
export function act(s: KizmaState, pid: string, action: Action, hostPid: string, now: number, roll = rollValues): boolean {
  const i = s.seats.findIndex((x) => x.pid === pid && !x.bot)
  const p = s.seats[i]
  if (!p) return false
  const mine = s.turn === i
  switch (action.a) {
    case 'in':
      if (s.phase !== 'lobby' || p.inn === !!action.value) return false
      p.inn = !!action.value
      maybeStart(s, now)
      return true
    case 'stake': {
      const stake = Math.max(1, Math.min(STAKE_MAX, Math.floor(Number(action.stake) || 1)))
      if (s.phase !== 'lobby' || pid !== hostPid || (stake === s.stake && s.fun === !!action.fun)) return false
      s.stake = stake
      s.fun = !!action.fun
      for (const x of s.seats) x.inn = false // another stake: everyone says yes again
      return true
    }
    case 'fill':
      if (s.phase !== 'lobby' || pid !== hostPid || s.fill === !!action.value) return false
      s.fill = !!action.value
      for (const x of s.seats) x.inn = false
      return true
    case 'hold':
      if (s.phase !== 'throw' || !mine || s.holding === !!action.value) return false
      s.holding = !!action.value
      return true
    case 'throw':
      if (s.phase !== 'throw' || !mine) return false
      doThrow(s, action, now, roll)
      return true
    case 'pick':
      return s.phase === 'pick' && mine && Number.isInteger(action.pawn) && doMove(s, action.pawn, s.last!.values[0], now)
    case 'again':
      if (s.phase !== 'end') return false
      s.seats = s.seats.filter((x) => !x.bot && !x.away).map((x) => newSeat(x.pid, x.name))
      Object.assign(s, { phase: 'lobby', round: '', pot: 0, move: null, winner: -1, payouts: {}, turn: 0, since: now })
      return true
  }
  return false
}

/** nothing is secret in this game: everyone sees the same (+ how old the current step is) */
export type KizmaView = Omit<KizmaState, 'since' | 'showMs'> & { age: number; me: number }
export function viewFor(s: KizmaState, pid: string, now: number): KizmaView {
  const { since, showMs: _showMs, ...rest } = s
  return { ...rest, age: Math.max(0, now - since), me: s.seats.findIndex((p) => p.pid === pid && !p.bot) }
}

const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
export function isView(v: any): v is KizmaView {
  if (!v || typeof v !== 'object' || !Array.isArray(v.seats) || v.seats.length > SEATS) return false
  if (!['lobby', 'throw', 'roll', 'pick', 'move', 'end'].includes(v.phase) || typeof v.round !== 'string') return false
  if (!v.seats.every((p: any) => p && typeof p.pid === 'string' && typeof p.name === 'string' && int(p.color, 0, SEATS - 1) && Array.isArray(p.pawns) && p.pawns.length === PAWNS && p.pawns.every((x: unknown) => int(x, HOME, LAST)))) return false
  if (!int(v.me, -1, v.seats.length - 1) || !int(v.stake, 1, STAKE_MAX) || !v.payouts || typeof v.payouts !== 'object') return false
  if (running(v.phase) && !v.seats[v.turn]) return false
  if (v.phase === 'end' && !v.seats[v.winner]) return false
  if (!Array.isArray(v.history) || v.history.length > 8 || !v.history.every((h: any) => h && typeof h.round === 'string' && h.puts && h.won)) return false
  const m = v.move
  if (m !== null && !(m && v.seats[m.seat] && (m.hit === null || v.seats[m.hit?.seat]))) return false
  const t = v.last
  return t === null || (!!t && Array.isArray(t.values) && t.values.length === 1 && int(t.values[0], 1, 6) && [t.seed, t.power, t.x, t.z, t.dx, t.dz].every(Number.isFinite))
}
