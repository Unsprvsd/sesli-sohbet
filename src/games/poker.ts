// POKER (Texas Hold'em, no limit) — the rules (no network, no screen).
// The table's HOST browser keeps the state and calls these functions; every player gets
// their own view: their own two cards, the others' cards face down until the showdown.
//
// Rules: everyone at the table buys in with chips (= gull points, see usePoker.ts). Each
// hand: the dealer button moves one seat, the two players after it pay the small / big
// blind, everyone gets two hidden cards. Four betting rounds: before the flop, the flop
// (3 shared cards), the turn (1), the river (1). On your turn: fold, check (nothing to
// pay), call (pay up to the highest bet), raise (at least the last raise), or all-in.
// Two players: the button pays the small blind and speaks first before the flop.
// Last one standing wins the pot; otherwise the best 5 of 7 cards win (side pots for
// all-in players, a tie splits the pot).

import { newDeck, type Card, type Rank } from './blackjack'

export type { Card } from './blackjack'

export const PK_MAX_PLAYERS = 6
export const SMALL_BLIND = 1
export const BIG_BLIND = 2
export const BUY_MIN = 5
export const BUY_MAX = 500
/** a hand starts this long after two players are ready */
export const START_MS = 3000
/** a player who does nothing on their turn checks (or folds) after this long, and sits out */
export const TURN_MS = 30000
/** the result stays on the table this long, then the next hand is dealt */
export const END_MS = 8000
/** everyone is all-in: the cards are turned over, then flop, turn, river come one by one this far apart */
export const RUN_MS = 2200
/** a betting round is over: a short break before the next card(s) open (or the showdown) */
export const PAUSE_MS = 1200

export type Street = 0 | 1 | 2 | 3 // preflop, flop, turn, river
export const STREET_NAMES = ['pre-flop', 'flop', 'turn', 'river'] as const

export type Player = {
  pid: string
  name: string
  /** chips in front of the player (not in the pot) */
  stack: number
  /** bought in and wants to be dealt in */
  sitting: boolean
  /** dealt into this hand */
  inHand: boolean
  folded: boolean
  allIn: boolean
  /** left the table during a hand (removed when the hand ends) */
  gone: boolean
  hole: Card[]
  /** chips put in during this betting round */
  bet: number
  /** chips put in during this whole hand */
  total: number
  /** has spoken since the last full raise */
  acted: boolean
  /** what the player did last ('check', 'call 4', 'raise to 10', …) */
  last: string
  /** chips won this hand (at the end) */
  won: number
  /** name of the best hand at the showdown */
  best: string
  /** the 5 cards of the best hand (uids), at the showdown */
  bestCards: number[]
  /** cards shown at the showdown */
  shown: boolean
}

export type Phase = 'wait' | 'play' | 'end'

export type PkState = {
  phase: Phase
  /** id of this hand (for the point bookkeeping) */
  hand: string
  players: Player[]
  board: Card[]
  deck: Card[]
  street: Street
  /** pid with the dealer button */
  button: string | null
  sb: string | null
  bb: string | null
  turn: string | null
  /** the highest bet in this round */
  toCall: number
  /** the smallest raise allowed (size of the last full raise) */
  minRaise: number
  /** when the current turn / result / wait started (ms) */
  since: number
  /** the hand ended at a showdown (cards shown) */
  showdown: boolean
  /** no more betting (all-in): the rest of the board comes one street at a time */
  runout?: boolean
  /** a betting round just ended: the next street opens after PAUSE_MS (tick) */
  pause?: boolean
}

export type Action =
  | { a: 'sit'; value: boolean; buyIn?: number }
  | { a: 'cap'; max: number }
  | { a: 'fold' }
  | { a: 'check' }
  | { a: 'call' }
  | { a: 'raise'; to: number }
  | { a: 'allin' }

export type Rand = () => number

export const emptyState = (): PkState => ({
  phase: 'wait', hand: '', players: [], board: [], deck: [], street: 0, button: null, sb: null, bb: null,
  turn: null, toCall: 0, minRaise: BIG_BLIND, since: 0, showdown: false,
})

function shuffle<T>(list: T[], rand: Rand): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ---------------------------------------------------------------- hand ranking

const VALUE: Record<Rank, number> = { '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 }

export const HAND_NAMES = [
  'high card', 'pair', 'two pair', 'three of a kind', 'straight', 'flush', 'full house', 'four of a kind', 'straight flush',
] as const

/** score of exactly 5 cards: bigger = better */
function score5(cards: Card[]): number {
  const vals = cards.map((c) => VALUE[c.rank]).sort((a, b) => b - a)
  const flush = cards.every((c) => c.suit === cards[0].suit)
  const uniq = [...new Set(vals)]
  let straightHigh = 0
  if (uniq.length === 5) {
    if (vals[0] - vals[4] === 4) straightHigh = vals[0]
    else if (vals[0] === 14 && vals[1] === 5) straightHigh = 5 // A-2-3-4-5
  }
  // groups: (count, value), biggest count first, then the higher value
  const counts = new Map<number, number>()
  for (const v of vals) counts.set(v, (counts.get(v) ?? 0) + 1)
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  const shape = groups.map((g) => g[1]).join('')
  let cat: number
  let kick: number[]
  if (straightHigh && flush) (cat = 8), (kick = [straightHigh])
  else if (shape === '41') (cat = 7), (kick = groups.map((g) => g[0]))
  else if (shape === '32') (cat = 6), (kick = groups.map((g) => g[0]))
  else if (flush) (cat = 5), (kick = vals)
  else if (straightHigh) (cat = 4), (kick = [straightHigh])
  else if (shape === '311') (cat = 3), (kick = groups.map((g) => g[0]))
  else if (shape === '221') (cat = 2), (kick = groups.map((g) => g[0]))
  else if (shape === '2111') (cat = 1), (kick = groups.map((g) => g[0]))
  else (cat = 0), (kick = vals)
  let s = cat
  for (let i = 0; i < 5; i++) s = s * 15 + (kick[i] ?? 0)
  return s
}

export type Ranked = { score: number; name: string; cards: number[] }

/** the best 5 of up to 7 cards */
export function bestHand(cards: Card[]): Ranked {
  let best: Ranked = { score: -1, name: '', cards: [] }
  const pick: Card[] = []
  // every way to choose 5 of the cards (21 ways for 7)
  const walk = (from: number) => {
    if (pick.length === 5) {
      const s = score5(pick)
      if (s > best.score) {
        const cat = Math.floor(s / 15 ** 5)
        const royal = cat === 8 && s % 15 ** 5 === 14 * 15 ** 4
        best = { score: s, name: royal ? 'royal flush' : HAND_NAMES[cat], cards: pick.map((c) => c.uid) }
      }
      return
    }
    for (let i = from; i <= cards.length - (5 - pick.length); i++) {
      pick.push(cards[i])
      walk(i + 1)
      pick.pop()
    }
  }
  walk(0)
  return best
}

/** the cards that MAKE my hand right now, from my 2 cards + the board so far: the pair / two
 *  pair / trips / quads, or all five of a straight / flush / full house. Only groups that use
 *  at least one of MY cards count (a pair lying on the board belongs to everyone). Side cards
 *  (kickers) and a bare high card are left out. Works before the flop too (a pocket pair).
 *  `onBoard` = my best hand is only on the board (nothing of mine in it). */
export function madeCards(hole: Card[], board: Card[]): { name: string; uids: number[]; onBoard: boolean } {
  const cards = [...hole, ...board]
  const mine = new Set(hole.map((c) => c.uid))
  const pool = cards.length >= 5 ? bestHand(cards) : null
  const five = pool ? cards.filter((c) => pool.cards.includes(c.uid)) : cards
  const name = pool ? pool.name : ''
  if (pool && ['straight', 'flush', 'full house', 'straight flush', 'royal flush'].includes(name)) {
    const uses = pool.cards.some((u) => mine.has(u))
    return { name, uids: uses ? pool.cards : [], onBoard: !uses }
  }
  const groups = new Map<Rank, Card[]>()
  for (const c of five) groups.set(c.rank, [...(groups.get(c.rank) ?? []), c])
  const made = [...groups.values()].filter((g) => g.length >= 2)
  const minePart = made.filter((g) => g.some((c) => mine.has(c.uid)))
  const label = name || (made.length ? 'pair' : '')
  return { name: made.length ? label : '', uids: minePart.flat().map((c) => c.uid), onBoard: made.length > 0 && !minePart.length }
}

// ---------------------------------------------------------------- why a hand wins

const RANK_ONE: Record<number, string> = { 14: 'ace', 13: 'king', 12: 'queen', 11: 'jack', 10: 'ten', 9: 'nine', 8: 'eight', 7: 'seven', 6: 'six', 5: 'five', 4: 'four', 3: 'three', 2: 'two' }
const RANK_MANY: Record<number, string> = { 14: 'aces', 13: 'kings', 12: 'queens', 11: 'jacks', 10: 'tens', 9: 'nines', 8: 'eights', 7: 'sevens', 6: 'sixes', 5: 'fives', 4: 'fours', 3: 'threes', 2: 'twos' }
/** how many of the first numbers decide the hand's kind (the rest are side cards / kickers) */
const MAIN_COUNT = [0, 1, 2, 1, 1, 0, 2, 1, 1]

/** a score from bestHand split back into its kind (0 high card .. 8 straight flush) and tie-break numbers */
export function splitScore(score: number): { cat: number; kick: number[] } {
  const kick: number[] = []
  let s = score
  for (let i = 0; i < 5; i++) {
    kick.unshift(s % 15)
    s = Math.floor(s / 15)
  }
  return { cat: s, kick }
}

/** a hand in words: "pair of kings", "flush, ace high", "queens full of fives" */
export function describeScore(score: number): string {
  const { cat, kick: k } = splitScore(score)
  switch (cat) {
    case 0: return `${RANK_ONE[k[0]]} high`
    case 1: return `pair of ${RANK_MANY[k[0]]}`
    case 2: return `two pair, ${RANK_MANY[k[0]]} and ${RANK_MANY[k[1]]}`
    case 3: return `three ${RANK_MANY[k[0]]}`
    case 4: return `straight, ${RANK_ONE[k[0]]} high`
    case 5: return `flush, ${RANK_ONE[k[0]]} high`
    case 6: return `${RANK_MANY[k[0]]} full of ${RANK_MANY[k[1]]}`
    case 7: return `four ${RANK_MANY[k[0]]}`
    default: return k[0] === 14 ? 'royal flush' : `straight flush, ${RANK_ONE[k[0]]} high`
  }
}

/** 1 (high card) .. 9 (royal flush): how strong the kind of hand is */
export function handLevel(score: number): number {
  const { cat, kick } = splitScore(score)
  return cat === 8 && kick[0] === 14 ? 9 : cat + 1
}

/** why `win` beats `lose`, in one sentence */
export function whyWins(win: number, lose: number): string {
  const a = splitScore(win)
  const b = splitScore(lose)
  if (win === lose) return 'the same hand: the pot is split'
  if (a.cat !== b.cat) return `${HAND_NAMES[a.cat]} beats ${HAND_NAMES[b.cat]}`
  const main = MAIN_COUNT[a.cat]
  for (let i = 0; i < 5; i++) {
    if (a.kick[i] === b.kick[i]) continue
    if (i < main) return `same kind of hand, but higher: ${describeScore(win)} beats ${describeScore(lose)}`
    return `same ${HAND_NAMES[a.cat]}, better ${a.cat === 0 || a.cat === 5 ? 'card' : 'side card'}: ${RANK_ONE[a.kick[i]]} beats ${RANK_ONE[b.kick[i]]}`
  }
  return ''
}

// ---------------------------------------------------------------- seats

/** keep the player list in step with the people at the table (join / leave) */
export function setSeats(s: PkState, seats: { pid: string; name: string }[], now: number, rand: Rand = Math.random): boolean {
  let changed = false
  for (const p of [...s.players]) {
    if (!p.gone && !seats.some((x) => x.pid === p.pid)) {
      removePlayer(s, p.pid, now, rand)
      changed = true
    }
  }
  for (const seat of seats) {
    const p = s.players.find((x) => x.pid === seat.pid)
    if (p) {
      if (p.name !== seat.name) {
        p.name = seat.name
        changed = true
      }
      if (p.gone) {
        // came back during the same hand (reload): they stay folded, but keep the seat
        p.gone = false
        changed = true
      }
    } else if (s.players.length < PK_MAX_PLAYERS) {
      s.players.push(newPlayer(seat.pid, seat.name))
      changed = true
    }
  }
  return changed
}

const newPlayer = (pid: string, name: string): Player => ({
  pid, name, stack: 0, sitting: false, inHand: false, folded: false, allIn: false, gone: false, hole: [], bet: 0, total: 0,
  acted: false, last: '', won: 0, best: '', bestCards: [], shown: false,
})

function removePlayer(s: PkState, pid: string, now: number, rand: Rand) {
  const p = s.players.find((x) => x.pid === pid)
  if (!p) return
  if (s.phase === 'play' && p.inHand) {
    // their chips stay in the pot until the hand ends
    p.gone = true
    p.sitting = false
    if (!p.folded) {
      const wasTurn = s.turn === pid
      p.folded = true
      p.last = 'left'
      if (wasTurn || livePlayers(s).length < 2) advance(s, now, rand)
      else if (!needsToAct(s).length) advance(s, now, rand)
    }
    return
  }
  s.players = s.players.filter((x) => x.pid !== pid)
  if (s.button === pid) s.button = null
}

// ---------------------------------------------------------------- the hand

const livePlayers = (s: PkState) => s.players.filter((p) => p.inHand && !p.folded)
const canPlay = (p: Player) => p.sitting && p.stack > 0 && !p.gone
const needsToAct = (s: PkState) => livePlayers(s).filter((p) => !p.allIn && (!p.acted || p.bet < s.toCall))

/** the next player in seat order after `pid` (circular) for whom `ok` is true */
function nextAfter(s: PkState, pid: string | null, ok: (p: Player) => boolean): Player | null {
  const list = s.players
  if (!list.length) return null
  let i = pid ? list.findIndex((p) => p.pid === pid) : -1
  for (let k = 0; k < list.length; k++) {
    i = (i + 1) % list.length
    if (ok(list[i])) return list[i]
  }
  return null
}

function pay(p: Player, amount: number) {
  const n = Math.max(0, Math.min(p.stack, Math.floor(amount)))
  p.stack -= n
  p.bet += n
  p.total += n
  if (p.stack === 0) p.allIn = true
  return n
}

function start(s: PkState, now: number, rand: Rand) {
  const dealt = s.players.filter(canPlay)
  if (dealt.length < 2) return
  s.deck = shuffle(newDeck(), rand)
  s.hand = 'p' + Math.floor(rand() * 1e9).toString(36) + now.toString(36)
  s.board = []
  s.street = 0
  s.showdown = false
  s.runout = false
  s.pause = false
  for (const p of s.players) {
    p.inHand = canPlay(p)
    p.folded = false
    p.allIn = false
    p.hole = []
    p.bet = 0
    p.total = 0
    p.acted = false
    p.last = ''
    p.won = 0
    p.best = ''
    p.bestCards = []
    p.shown = false
  }
  const inHand = (p: Player) => p.inHand
  const button = nextAfter(s, s.button, inHand)!
  s.button = button.pid
  const heads = dealt.length === 2
  const sb = heads ? button : nextAfter(s, button.pid, inHand)!
  const bb = nextAfter(s, sb.pid, inHand)!
  s.sb = sb.pid
  s.bb = bb.pid
  pay(sb, SMALL_BLIND)
  sb.last = 'small blind'
  pay(bb, BIG_BLIND)
  bb.last = 'big blind'
  for (let k = 0; k < 2; k++) {
    let p: Player | null = sb
    for (let n = 0; n < dealt.length && p; n++) {
      p.hole.push(s.deck.pop()!)
      p = nextAfter(s, p.pid, inHand)
    }
  }
  s.toCall = BIG_BLIND
  s.minRaise = BIG_BLIND
  s.phase = 'play'
  s.turn = bb.pid // the first speaker is found from here
  s.since = now
  const first = nextAfter(s, bb.pid, (p) => p.inHand && !p.folded && !p.allIn && (!p.acted || p.bet < s.toCall))
  if (first) {
    s.turn = first.pid
    s.since = now
  } else advance(s, now, rand)
}

/** after an action: the next speaker, the next round, or the end of the hand */
function advance(s: PkState, now: number, rand: Rand) {
  const live = livePlayers(s)
  if (live.length <= 1) {
    finish(s, now, false)
    return
  }
  if (s.runout || s.pause) return // the clock deals the rest (tick)
  const needs = needsToAct(s)
  if (needs.length) {
    const nxt = nextAfter(s, s.turn, (p) => needs.includes(p))!
    s.turn = nxt.pid
    s.since = now
    return
  }
  // the betting round is over: the bets go into the pot
  for (const p of s.players) {
    p.bet = 0
    p.acted = false
  }
  s.toCall = 0
  s.minRaise = BIG_BLIND
  const canStillBet = live.filter((p) => !p.allIn).length
  if (s.street === 3 || canStillBet > 1) {
    // a short break: the next street (or the showdown after the river) comes from the clock
    s.pause = true
    s.turn = null
    s.since = now
    return
  }
  // everyone is all-in: the hands are turned over, then the board comes street by street (tick)
  s.runout = true
  s.turn = null
  s.since = now
  for (const p of live) {
    p.shown = true
    p.last = p.allIn ? 'all-in' : p.last
  }
}

/** the pause after a betting round is over: open the next street (or go to the showdown) */
function afterPause(s: PkState, now: number) {
  s.pause = false
  if (s.street === 3) {
    finish(s, now, true)
    return
  }
  nextStreet(s)
  for (const p of livePlayers(s)) p.last = p.allIn ? 'all-in' : ''
  const first = nextAfter(s, s.button, (p) => p.inHand && !p.folded && !p.allIn)
  s.turn = first?.pid ?? null
  s.since = now
}

function nextStreet(s: PkState) {
  s.street = (s.street + 1) as Street
  if (s.street === 1) s.board.push(s.deck.pop()!, s.deck.pop()!, s.deck.pop()!)
  else s.board.push(s.deck.pop()!)
}

/** the pots: main pot + side pots, each with the players who can win it */
export function pots(players: Pick<Player, 'pid' | 'total' | 'folded' | 'inHand'>[]): { amount: number; eligible: string[] }[] {
  const ins = players.filter((p) => p.inHand && p.total > 0)
  const levels = [...new Set(ins.filter((p) => !p.folded).map((p) => p.total))].sort((a, b) => a - b)
  const out: { amount: number; eligible: string[] }[] = []
  let prev = 0
  for (const level of levels) {
    let amount = 0
    for (const p of ins) amount += Math.max(0, Math.min(p.total, level) - prev)
    const eligible = ins.filter((p) => !p.folded && p.total >= level).map((p) => p.pid)
    if (amount > 0) out.push({ amount, eligible })
    prev = level
  }
  // chips above the biggest live bet (a folded player put in more): to the last pot
  let rest = 0
  for (const p of ins) rest += Math.max(0, p.total - prev)
  if (rest > 0) {
    if (out.length) out[out.length - 1].amount += rest
    else out.push({ amount: rest, eligible: ins.filter((p) => !p.folded).map((p) => p.pid) })
  }
  return out
}

function finish(s: PkState, now: number, showdown: boolean) {
  s.turn = null
  s.phase = 'end'
  s.since = now
  s.runout = false
  s.pause = false
  const live = livePlayers(s)
  for (const p of s.players) p.bet = 0
  s.showdown = showdown && live.length > 1
  if (!s.showdown) {
    const total = s.players.reduce((n, p) => n + p.total, 0)
    if (live[0]) {
      live[0].won = total
      live[0].stack += total
    }
    return
  }
  const rank = new Map<string, Ranked>()
  for (const p of live) {
    const r = bestHand([...p.hole, ...s.board])
    rank.set(p.pid, r)
    p.best = r.name
    p.bestCards = r.cards
    p.shown = true
  }
  for (const pot of pots(s.players)) {
    const top = Math.max(...pot.eligible.map((id) => rank.get(id)?.score ?? -1))
    const winners = pot.eligible.filter((id) => (rank.get(id)?.score ?? -1) === top)
    const share = Math.floor(pot.amount / winners.length)
    let odd = pot.amount - share * winners.length
    // the odd chip goes to the first winner after the button
    let p = nextAfter(s, s.button, (x) => winners.includes(x.pid))
    for (let k = 0; k < winners.length && p; k++) {
      const extra = odd > 0 ? 1 : 0
      odd -= extra
      p.won += share + extra
      p.stack += share + extra
      p = nextAfter(s, p.pid, (x) => winners.includes(x.pid))
    }
  }
}

/** back to waiting: players who left go, broke players stop sitting */
function toWait(s: PkState, now: number) {
  s.phase = 'wait'
  s.turn = null
  s.board = []
  s.street = 0
  s.toCall = 0
  s.since = now
  s.showdown = false
  s.runout = false
  s.pause = false
  s.players = s.players.filter((p) => !p.gone)
  if (s.button && !s.players.some((p) => p.pid === s.button)) s.button = null
  for (const p of s.players) {
    p.inHand = false
    p.folded = false
    p.allIn = false
    p.hole = []
    p.bet = 0
    p.total = 0
    p.acted = false
    p.last = ''
    p.won = 0
    p.best = ''
    p.bestCards = []
    p.shown = false
    if (p.stack <= 0) p.sitting = false
  }
}

// ---------------------------------------------------------------- actions + clock

/** nobody may raise to more than the poorest player still in the hand can match
 *  (their bet + their chips). Never below the current bet, so a call always stays possible. */
export function raiseCap(s: Pick<PkState, 'players' | 'toCall'>): number {
  let cap = Infinity
  for (const x of s.players) if (x.inHand && !x.folded) cap = Math.min(cap, x.bet + x.stack)
  return Math.max(cap === Infinity ? 0 : cap, s.toCall)
}

/** a player does something. Returns true when the state changed. */
export function act(s: PkState, pid: string, action: Action, now: number = Date.now(), rand: Rand = Math.random): boolean {
  const p = s.players.find((x) => x.pid === pid)
  if (!p || p.gone) return false
  switch (action.a) {
    case 'sit': {
      if (action.value) {
        if (!p.sitting && p.stack <= 0) {
          const buy = Math.floor(Number(action.buyIn) || 0)
          if (buy < BUY_MIN || buy > BUY_MAX) return false
          p.stack = buy
        }
        if (p.sitting) return false
        p.sitting = true
        if (s.phase === 'wait') s.since = now
        return true
      }
      if (!p.sitting) return false
      p.sitting = false // still plays the running hand, then sits out
      if (!(s.phase === 'play' && p.inHand)) p.stack = 0 // chips back = the player stands up
      return true
    }
    case 'cap': {
      // my points went down (spent elsewhere): my chips can't be more than my points
      const max = Math.max(0, Math.floor(Number(action.max) || 0))
      if (s.phase === 'play' && p.inHand) return false
      if (p.stack <= max) return false
      p.stack = max
      if (p.stack === 0) p.sitting = false
      return true
    }
  }
  if (s.phase !== 'play' || s.turn !== pid || p.folded || p.allIn) return false
  const owe = s.toCall - p.bet
  switch (action.a) {
    case 'fold':
      p.folded = true
      p.last = 'fold'
      break
    case 'check':
      if (owe > 0) return false
      p.last = 'check'
      break
    case 'call':
      if (owe <= 0) return false
      pay(p, owe)
      p.last = p.allIn ? 'all-in' : `call ${p.bet}`
      break
    case 'raise':
    case 'allin': {
      const most = Math.min(p.bet + p.stack, raiseCap(s))
      let to = action.a === 'allin' ? most : Math.floor(Number(action.to) || 0)
      if (to >= most) to = most
      else if (to < s.toCall + s.minRaise) {
        // too small: only allowed as an all-in, else it becomes the minimum raise
        to = Math.min(most, s.toCall + s.minRaise)
      }
      if (to <= s.toCall) {
        // all-in for less than (or equal to) a call
        if (owe <= 0 && p.stack === 0) return false
        pay(p, to - p.bet)
        p.last = p.allIn ? 'all-in' : `call ${p.bet}`
        break
      }
      const raise = to - s.toCall
      pay(p, to - p.bet)
      if (raise >= s.minRaise) {
        s.minRaise = raise
        for (const x of s.players) if (x !== p) x.acted = false // everyone speaks again
      }
      s.toCall = to
      p.last = p.allIn ? `all-in ${to}` : owe === 0 && s.street > 0 && raise === to ? `bet ${to}` : `raise to ${to}`
      break
    }
    default:
      return false
  }
  p.acted = true
  advance(s, now, rand)
  return true
}

/** the clock: start a hand, act for a sleeper, clear the table. True = changed. */
export function tick(s: PkState, now: number, rand: Rand = Math.random): boolean {
  if (s.phase === 'wait') {
    if (s.players.filter(canPlay).length >= 2 && now - s.since > START_MS) {
      start(s, now, rand)
      return true
    }
  } else if (s.phase === 'play') {
    if (s.pause) {
      if (now - s.since <= PAUSE_MS) return false
      if (livePlayers(s).length <= 1) finish(s, now, false)
      else afterPause(s, now)
      return true
    }
    if (s.runout) {
      if (now - s.since <= RUN_MS) return false
      if (livePlayers(s).length <= 1) finish(s, now, false)
      else if (s.street < 3) {
        nextStreet(s)
        s.since = now
      } else finish(s, now, true)
      return true
    }
    if (s.turn && now - s.since > TURN_MS) {
      const p = s.players.find((x) => x.pid === s.turn)
      if (!p) return false
      const free = s.toCall - p.bet <= 0
      p.sitting = false // asleep: sits out from the next hand
      return act(s, p.pid, { a: free ? 'check' : 'fold' }, now, rand)
    }
  } else if (s.phase === 'end') {
    if (now - s.since > END_MS) {
      toWait(s, now)
      return true
    }
  }
  return false
}

// ---------------------------------------------------------------- what a player sees

export type PlayerView = {
  pid: string
  name: string
  stack: number
  sitting: boolean
  inHand: boolean
  folded: boolean
  allIn: boolean
  /** my own cards; the others' are null (face down) until the showdown */
  cards: (Card | null)[]
  bet: number
  total: number
  last: string
  won: number
  best: string
  bestCards: number[]
}

export type PkView = {
  phase: Phase
  hand: string
  street: Street
  board: Card[]
  /** chips in the middle (earlier rounds); this round's bets are in front of the players */
  pot: number
  players: PlayerView[]
  button: string | null
  sb: string | null
  bb: string | null
  turn: string | null
  toCall: number
  minRaise: number
  /** the highest "raise to" allowed right now (the poorest player's bet + chips) */
  cap: number
  showdown: boolean
  /** everyone is all-in: the board is coming street by street */
  runout: boolean
  /** a betting round just ended: the next card(s) open in a moment */
  pause: boolean
  /** milliseconds left of the start wait / the turn / the result (counted from now) */
  waitMs: number
}

export function viewFor(s: PkState, me: string, now: number = Date.now()): PkView {
  let waitMs = 0
  if (s.phase === 'wait' && s.players.filter(canPlay).length >= 2) waitMs = START_MS - (now - s.since)
  else if (s.phase === 'play' && s.turn) waitMs = TURN_MS - (now - s.since)
  else if (s.phase === 'end') waitMs = END_MS - (now - s.since)
  return {
    phase: s.phase,
    hand: s.hand,
    street: s.street,
    board: s.board,
    pot: s.players.reduce((n, p) => n + p.total - p.bet, 0),
    players: s.players.map((p) => ({
      pid: p.pid,
      name: p.name,
      stack: p.stack,
      sitting: p.sitting,
      inHand: p.inHand,
      folded: p.folded,
      allIn: p.allIn,
      cards: !p.inHand ? [] : p.pid === me || p.shown ? p.hole : p.folded ? [] : p.hole.map(() => null),
      bet: p.bet,
      total: p.total,
      last: p.last,
      won: p.won,
      best: p.best,
      bestCards: p.bestCards,
    })),
    button: s.button,
    sb: s.sb,
    bb: s.bb,
    turn: s.turn,
    toCall: s.toCall,
    minRaise: s.minRaise,
    cap: raiseCap(s),
    showdown: s.showdown,
    runout: !!s.runout,
    pause: !!s.pause,
    waitMs: Math.max(0, waitMs),
  }
}
