// BATAK (ihaleli: with bidding) — the rules + the bots (no network, no screen).
// The table's HOST browser keeps the state and calls these functions; everyone else only
// gets their own view (viewFor).
//
// 4 seats, everyone for themselves, 52 cards, 13 each, 5 hands. Free seats = bots.
// Bidding: in turn, higher than the last bid (5..13) or pass (a pass is final). Nobody
// bids = the dealer has to take it for 5. The highest bidder picks the trump and leads.
// Playing: follow the suit, and beat the highest card of that suit if you can (not needed
// once the trick was trumped). No card of the suit = play a trump, a higher one if you can.
// Trump cannot be led before it was played once (unless you hold nothing else).
// Score: bidder reaches the bid = + tricks taken, else - bid. The others: + tricks taken,
// no trick at all = - bid.
// Points: every person pays the stake at the start. Bots pay nothing and win nothing: the
// best PERSON gets the pot (a tie shares it).

import type { Card, Rank, Suit } from './blackjack'
export type { Card, Suit } from './blackjack'

export const SEATS = 4
export const HANDS = 5
export const MIN_BID = 5
export const MAX_BID = 13
/** a person who does nothing this long: the computer plays that one move for them */
export const TURN_MS = 45000
const BOT_MS = 900
/** a full trick stays on the table this long */
export const TRICK_MS = 1700
/** the result of a hand stays this long */
export const SCORE_MS = 9000

export const SUITS: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds']
const RANKS: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
/** 0 (two) .. 12 (ace) */
export const power = (c: Card) => RANKS.indexOf(c.rank)

export type Seat = {
  pid: string
  name: string
  bot: boolean
  /** a person who left during the game: the computer plays for them until they are back */
  away: boolean
  inn: boolean
  hand: Card[]
  /** null = not yet, 0 = pass */
  bid: number | null
  tricks: number
  total: number
}

export type Phase = 'lobby' | 'bid' | 'trump' | 'play' | 'trick' | 'score' | 'end'

export type BatakState = {
  phase: Phase
  /** id of this game (for the point bookkeeping) */
  round: string
  stake: number
  fun: boolean
  pot: number
  seats: Seat[]
  /** 1..HANDS */
  handNo: number
  dealer: number
  turn: number
  /** the highest bid so far / the bid being played, and whose it is (-1 = nobody) */
  high: number
  bidder: number
  trump: Suit | null
  /** a trump was already played: trump may be led */
  broken: boolean
  trick: { seat: number; card: Card }[]
  /** seat that took the last trick (while phase = 'trick') */
  took: number
  /** every card played in this hand (the bots remember them) */
  played: Card[]
  /** points per seat, one row per finished hand */
  sheet: number[][]
  /** pid -> points out of the pot */
  payouts: Record<string, number>
  /** when the current step started (ms) */
  since: number
}

export type Action =
  | { a: 'in'; value: boolean }
  | { a: 'stake'; stake: number; fun: boolean }
  | { a: 'bid'; n: number }
  | { a: 'trump'; suit: Suit }
  | { a: 'play'; uid: number }
  | { a: 'again' }

export type Rand = () => number

export const emptyState = (): BatakState => ({
  phase: 'lobby', round: '', stake: 5, fun: false, pot: 0, seats: [], handNo: 0, dealer: 0, turn: 0, high: 0, bidder: -1,
  trump: null, broken: false, trick: [], took: -1, played: [], sheet: [], payouts: {}, since: 0,
})

export const running = (p: Phase) => p !== 'lobby' && p !== 'end'

const newSeat = (pid: string, name: string, bot = false): Seat => ({ pid, name, bot, away: false, inn: false, hand: [], bid: null, tricks: 0, total: 0 })

/** keep the seats in step with the people at the table (join / leave / come back) */
export function setSeats(s: BatakState, people: { pid: string; name: string }[], now: number, rand: Rand = Math.random): boolean {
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
    if (changed) maybeStart(s, now, rand)
  }
  return changed
}

function maybeStart(s: BatakState, now: number, rand: Rand) {
  if (s.phase !== 'lobby' || !s.seats.length || !s.seats.every((p) => p.inn)) return
  s.pot = s.fun ? 0 : s.stake * s.seats.length
  for (let k = 1; s.seats.length < SEATS; k++) s.seats.push(newSeat(`bot-${k}`, `bot ${k}`, true))
  // two people + two bots sit across from each other, not next to each other
  if (s.seats.filter((x) => x.bot).length === 2) s.seats = [s.seats[0], s.seats[2], s.seats[1], s.seats[3]]
  s.round = Math.floor(rand() * 1e12).toString(36) + Math.floor(rand() * 1e12).toString(36)
  s.sheet = []
  s.payouts = {}
  s.handNo = 0
  s.dealer = Math.floor(rand() * SEATS)
  deal(s, now, rand)
}

function deal(s: BatakState, now: number, rand: Rand) {
  const deck: Card[] = []
  for (const suit of SUITS) for (const rank of RANKS) deck.push({ suit, rank, uid: deck.length + 1 })
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  s.handNo++
  s.dealer = (s.dealer + 1) % SEATS
  for (const p of s.seats) {
    p.hand = deck.splice(0, 13)
    p.bid = null
    p.tricks = 0
  }
  Object.assign(s, { phase: 'bid', turn: (s.dealer + 1) % SEATS, high: 0, bidder: -1, trump: null, broken: false, trick: [], took: -1, played: [], since: now })
}

const beats = (a: Card, b: Card, trump: Suit | null) => (a.suit === b.suit ? power(a) > power(b) : a.suit === trump)

/** index in the trick of the card that is winning */
export function winning(trick: { card: Card }[], trump: Suit | null): number {
  let w = 0
  for (let i = 1; i < trick.length; i++) if (beats(trick[i].card, trick[w].card, trump)) w = i
  return w
}

/** the cards of this hand that may be played now */
export function legalCards(hand: Card[], trick: { card: Card }[], trump: Suit | null, broken: boolean): Card[] {
  if (!trick.length) {
    const side = hand.filter((c) => c.suit !== trump)
    return broken || !side.length ? hand : side
  }
  const led = trick[0].card.suit
  const best = trick[winning(trick, trump)].card
  const higher = (list: Card[]) => {
    const up = list.filter((c) => power(c) > power(best))
    return up.length ? up : list
  }
  const follow = hand.filter((c) => c.suit === led)
  if (follow.length) return best.suit === led ? higher(follow) : follow
  const trumps = hand.filter((c) => c.suit === trump)
  if (trumps.length) return best.suit === trump ? higher(trumps) : trumps
  return hand
}

function doBid(s: BatakState, i: number, n: number, now: number): boolean {
  const p = s.seats[i]
  if (n !== 0 && (!Number.isInteger(n) || n < Math.max(MIN_BID, s.high + 1) || n > MAX_BID)) return false
  p.bid = n
  if (n) {
    s.high = n
    s.bidder = i
  }
  let next = -1
  for (let k = 1; k < SEATS && next < 0; k++) {
    const j = (i + k) % SEATS
    if (s.seats[j].bid !== 0 && j !== s.bidder) next = j
  }
  s.since = now
  if (n === MAX_BID || next < 0) {
    if (s.bidder < 0) {
      // everybody passed: the dealer has to take it
      s.bidder = s.dealer
      s.high = MIN_BID
      s.seats[s.dealer].bid = MIN_BID
    }
    s.turn = s.bidder
    s.phase = 'trump'
  } else s.turn = next
  return true
}

function doPlay(s: BatakState, i: number, uid: number, now: number): boolean {
  const p = s.seats[i]
  const card = legalCards(p.hand, s.trick, s.trump, s.broken).find((c) => c.uid === uid)
  if (!card) return false
  p.hand = p.hand.filter((c) => c.uid !== uid)
  s.trick.push({ seat: i, card })
  s.played.push(card)
  if (card.suit === s.trump) s.broken = true
  s.since = now
  if (s.trick.length < SEATS) {
    s.turn = (i + 1) % SEATS
    return true
  }
  s.took = s.trick[winning(s.trick, s.trump)].seat
  s.seats[s.took].tricks++
  s.turn = s.took
  s.phase = 'trick'
  return true
}

function endHand(s: BatakState) {
  const row = s.seats.map((p, i) => (i === s.bidder ? (p.tricks >= s.high ? p.tricks : -s.high) : p.tricks || -s.high))
  s.sheet.push(row)
  row.forEach((n, i) => (s.seats[i].total += n))
}

function endGame(s: BatakState) {
  s.phase = 'end'
  s.payouts = {}
  const people = s.seats.filter((p) => !p.bot && !p.away)
  if (!s.pot || !people.length) return
  const top = Math.max(...people.map((p) => p.total))
  const best = people.filter((p) => p.total === top)
  const share = Math.floor(s.pot / best.length)
  best.forEach((p, k) => (s.payouts[p.pid] = share + (k < s.pot - share * best.length ? 1 : 0)))
}

/** the game clock: bots, people who take too long, clearing the table, next hand */
export function tick(s: BatakState, now: number, rand: Rand = Math.random): boolean {
  const age = now - s.since
  switch (s.phase) {
    case 'bid':
    case 'trump':
    case 'play': {
      const p = s.seats[s.turn]
      if (age < (p.bot || p.away ? BOT_MS : TURN_MS)) return false
      if (s.phase === 'bid') return doBid(s, s.turn, botBid(s, s.turn), now)
      if (s.phase === 'trump') return pickTrump(s, bestTrump(p.hand).suit, now)
      return doPlay(s, s.turn, botCard(s, s.turn).uid, now)
    }
    case 'trick':
      if (age < TRICK_MS) return false
      s.trick = []
      s.took = -1
      s.since = now
      if (s.seats[s.turn].hand.length) s.phase = 'play'
      else {
        endHand(s)
        s.phase = 'score'
      }
      return true
    case 'score':
      if (age < SCORE_MS) return false
      if (s.handNo >= HANDS) endGame(s)
      else deal(s, now, rand)
      return true
  }
  return false
}

function pickTrump(s: BatakState, suit: Suit, now: number) {
  s.trump = suit
  s.phase = 'play'
  s.since = now
  return true
}

/** apply what a person did. Returns true when the state changed (false = not allowed). */
export function act(s: BatakState, pid: string, action: Action, hostPid: string, now: number, rand: Rand = Math.random): boolean {
  const i = s.seats.findIndex((p) => p.pid === pid && !p.bot)
  const p = s.seats[i]
  if (action.a === 'stake') {
    if (s.phase !== 'lobby' || pid !== hostPid) return false
    const stake = Math.max(1, Math.min(9999, Math.floor(action.stake) || 1))
    if (stake === s.stake && !!action.fun === s.fun) return false
    s.stake = stake
    s.fun = !!action.fun
    for (const x of s.seats) x.inn = false // new terms: everyone says yes again
    return true
  }
  if (!p) return false
  switch (action.a) {
    case 'in':
      if (s.phase !== 'lobby' || p.inn === !!action.value) return false
      p.inn = !!action.value
      maybeStart(s, now, rand)
      return true
    case 'bid':
      return s.phase === 'bid' && s.turn === i && doBid(s, i, action.n, now)
    case 'trump':
      return s.phase === 'trump' && s.turn === i && SUITS.includes(action.suit) && pickTrump(s, action.suit, now)
    case 'play':
      return s.phase === 'play' && s.turn === i && doPlay(s, i, action.uid, now)
    case 'again': {
      if (s.phase !== 'end') return false
      const keep = s.seats.filter((x) => !x.bot && !x.away).map((x) => newSeat(x.pid, x.name))
      Object.assign(s, emptyState(), { stake: s.stake, fun: s.fun, seats: keep })
      return true
    }
  }
  return false
}

// ---------------------------------------------------------------- the bots
// They only use what a person in that seat could know: their own cards + the played cards.

/** about how many tricks this hand takes with that trump */
export function estimate(hand: Card[], trump: Suit): number {
  let sum = 0
  const nTrump = hand.filter((c) => c.suit === trump).length
  let ruffs = Math.max(0, nTrump - 3)
  for (const suit of SUITS) {
    const cards = hand.filter((c) => c.suit === suit)
    const n = cards.length
    const has = (r: Rank) => cards.some((c) => c.rank === r)
    if (suit === trump) {
      sum += (has('A') ? 1 : 0) + (has('K') ? 0.9 : 0) + (has('Q') ? 0.7 : 0) + (has('J') ? 0.45 : 0)
      sum += Math.max(0, n - 4) * 0.85 // long trump: the small ones win at the end
    } else {
      sum += (has('A') ? 0.9 : 0) + (has('K') ? (n > 1 ? 0.65 : 0.3) : 0) + (has('Q') && n > 2 ? 0.3 : 0)
      const r = Math.min(ruffs, n === 0 ? 1.5 : n === 1 ? 0.8 : n === 2 ? 0.3 : 0)
      sum += r
      ruffs -= r
    }
  }
  return sum
}

export function bestTrump(hand: Card[]): { suit: Suit; tricks: number } {
  return SUITS.map((suit) => ({ suit, tricks: estimate(hand, suit) + hand.filter((c) => c.suit === suit).length * 0.01 })).sort((a, b) => b.tricks - a.tricks)[0]
}

export function botBid(s: BatakState, i: number): number {
  const max = Math.min(MAX_BID, Math.floor(bestTrump(s.seats[i].hand).tricks + 0.35))
  const next = Math.max(MIN_BID, s.high + 1)
  return max >= next ? next : 0
}

export function botCard(s: BatakState, i: number): Card {
  const hand = s.seats[i].hand
  const legal = legalCards(hand, s.trick, s.trump, s.broken)
  if (legal.length === 1) return legal[0]
  const count = (suit: Suit) => hand.filter((c) => c.suit === suit).length
  const low = (list: Card[]) => [...list].sort((a, b) => Number(a.suit === s.trump) - Number(b.suit === s.trump) || power(a) - power(b) || count(a.suit) - count(b.suit))[0]
  const high = (list: Card[]) => [...list].sort((a, b) => power(b) - power(a))[0]
  /** cards of a suit that somebody else still holds */
  const out = (suit: Suit) => RANKS.map((rank, k) => ({ rank, k })).filter(({ rank }) => ![...s.played, ...hand].some((c) => c.suit === suit && c.rank === rank))
  const isTop = (c: Card) => out(c.suit).every((o) => o.k < power(c))
  if (!s.trick.length) {
    const trumps = legal.filter((c) => c.suit === s.trump)
    const tops = legal.filter((c) => c.suit !== s.trump && isTop(c))
    // the bidder pulls the others' trumps first, then the sure cards
    if (i === s.bidder && s.trump && out(s.trump).length && trumps.length && isTop(high(trumps))) return high(trumps)
    if (tops.length) return tops.sort((a, b) => count(a.suit) - count(b.suit))[0]
    const side = legal.filter((c) => c.suit !== s.trump)
    // a short suit with low cards: a chance to trump it later
    if (side.length) return side.sort((a, b) => count(a.suit) - count(b.suit) || power(a) - power(b))[0]
    return low(legal)
  }
  const best = s.trick[winning(s.trick, s.trump)].card
  const winners = legal.filter((c) => beats(c, best, s.trump))
  if (!winners.length) return low(legal)
  if (s.trick.length === SEATS - 1) return low(winners)
  const top = winners.filter((c) => c.suit !== s.trump || best.suit === s.trump).filter(isTop)
  return top.length ? high(top) : low(winners)
}

// ---------------------------------------------------------------- what one person may see

export type BatakView = {
  phase: Phase
  round: string
  stake: number
  fun: boolean
  pot: number
  seats: { pid: string; name: string; bot: boolean; away: boolean; inn: boolean; cards: number; bid: number | null; tricks: number; total: number }[]
  /** my seat (-1 = I only watch) */
  me: number
  hand: Card[]
  /** uids of my cards that I may play now */
  legal: number[]
  handNo: number
  dealer: number
  turn: number
  high: number
  bidder: number
  trump: Suit | null
  trick: { seat: number; card: Card }[]
  took: number
  sheet: number[][]
  payouts: Record<string, number>
  /** ms since the current step started, when this view was made */
  age: number
}

export function viewFor(s: BatakState, pid: string, now: number): BatakView {
  const me = s.seats.findIndex((p) => p.pid === pid && !p.bot)
  const hand = s.seats[me]?.hand ?? []
  return {
    phase: s.phase, round: s.round, stake: s.stake, fun: s.fun, pot: s.pot,
    seats: s.seats.map((p) => ({ pid: p.pid, name: p.name, bot: p.bot, away: p.away, inn: p.inn, cards: p.hand.length, bid: p.bid, tricks: p.tricks, total: p.total })),
    me, hand,
    legal: s.phase === 'play' && s.turn === me ? legalCards(hand, s.trick, s.trump, s.broken).map((c) => c.uid) : [],
    handNo: s.handNo, dealer: s.dealer, turn: s.turn, high: s.high, bidder: s.bidder, trump: s.trump,
    trick: s.trick, took: s.took, sheet: s.sheet, payouts: s.payouts, age: Math.max(0, now - s.since),
  }
}
