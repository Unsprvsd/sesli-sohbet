// BLACKJACK — the rules (no network, no screen). Players against the house (dealer).
// The table's HOST browser keeps the state and calls these functions; everyone else only
// gets a view (the dealer's second card stays hidden until the dealer plays).
//
// Rules (basic): one deck, shuffled every hand. Everyone bets, two cards each, the dealer
// gets two (one hidden). Players play one after the other: hit or stand. 21 stands by
// itself, over 21 = bust. Then the dealer turns the hidden card and hits until 17 or more
// (stands on every 17). Win = 1:1, blackjack (an ace + a 10 card on the first two cards)
// = 3:2, tie = bet back, lose = bet gone. If the dealer has blackjack the hand ends at once.

export const BJ_MAX_PLAYERS = 6
export const MIN_BET = 1
export const MAX_BET = 200
/** after the first "ready", the others have this long to bet, then the hand starts without them */
export const BET_WAIT_MS = 20000
/** a player who does nothing on their turn stands after this long */
export const TURN_MS = 30000
/** the result stays on the table this long, then the next bets begin */
export const END_MS = 10000

export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs'
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K'
export const SUIT_LIST: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades']
export const RANK_LIST: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']

export type Card = { suit: Suit; rank: Rank; uid: number }

export type Result = '' | 'blackjack' | 'win' | 'push' | 'lose' | 'bust'

export type Player = {
  pid: string
  name: string
  bet: number
  ready: boolean
  /** dealt into this hand (the others only watch) */
  inRound: boolean
  hand: Card[]
  stood: boolean
  result: Result
  /** points paid back at the end (bet + win), 0 = the bet is lost */
  payout: number
}

export type Phase = 'bet' | 'play' | 'end'

export type BjState = {
  phase: Phase
  /** id of this hand (for the point bookkeeping) */
  round: string
  players: Player[]
  dealer: Card[]
  /** the dealer's second card is face down */
  hidden: boolean
  deck: Card[]
  /** pid whose turn it is */
  turn: string | null
  /** when the current turn / result started (ms) */
  since: number
  /** when the first player got ready (ms), 0 = nobody */
  firstReady: number
}

export type Action =
  | { a: 'bet'; amount: number }
  | { a: 'ready'; value: boolean }
  | { a: 'hit' }
  | { a: 'stand' }
  | { a: 'again' }

export type Rand = () => number

export const emptyState = (): BjState => ({
  phase: 'bet', round: '', players: [], dealer: [], hidden: false, deck: [], turn: null, since: 0, firstReady: 0,
})

// ---------------------------------------------------------------- cards

export function newDeck(): Card[] {
  const out: Card[] = []
  for (const suit of SUIT_LIST) for (const rank of RANK_LIST) out.push({ suit, rank, uid: out.length + 1 })
  return out
}

function shuffle<T>(list: T[], rand: Rand): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const rankValue = (r: Rank) => (r === 'A' ? 11 : r === 'K' || r === 'Q' || r === 'J' ? 10 : Number(r))

/** best total of a hand: aces count 11 until that would bust, then 1 */
export function total(hand: { rank: Rank }[]): number {
  let sum = 0
  let aces = 0
  for (const c of hand) {
    sum += rankValue(c.rank)
    if (c.rank === 'A') aces++
  }
  while (sum > 21 && aces > 0) {
    sum -= 10
    aces--
  }
  return sum
}

export const isBlackjack = (hand: { rank: Rank }[]) => hand.length === 2 && total(hand) === 21

function draw(s: BjState, rand: Rand): Card {
  if (!s.deck.length) {
    // (practically never: a hand needs far fewer than 52 cards) start a fresh deck
    s.deck = shuffle(newDeck(), rand)
  }
  return s.deck.pop()!
}

// ---------------------------------------------------------------- seats

/** keep the player list in step with the people sitting at the table (join / leave) */
export function setSeats(s: BjState, seats: { pid: string; name: string }[], now: number, rand: Rand = Math.random): boolean {
  let changed = false
  for (const p of [...s.players]) {
    if (!seats.some((x) => x.pid === p.pid)) {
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
    } else if (s.players.length < BJ_MAX_PLAYERS) {
      // a newcomer bets for the next hand; while one runs they watch
      s.players.push({ pid: seat.pid, name: seat.name, bet: 5, ready: false, inRound: false, hand: [], stood: false, result: '', payout: 0 })
      changed = true
    }
  }
  return changed
}

function removePlayer(s: BjState, pid: string, now: number, rand: Rand) {
  const i = s.players.findIndex((p) => p.pid === pid)
  if (i < 0) return
  const wasTurn = s.turn === pid
  s.players.splice(i, 1) // a running bet stays lost (it was taken when the hand started)
  if (s.phase === 'bet') {
    if (!s.players.some((p) => p.ready)) s.firstReady = 0
    maybeStart(s, now, rand)
  } else if (s.phase === 'play') {
    if (!s.players.some((p) => p.inRound)) toBet(s) // nobody left in the hand
    else if (wasTurn) next(s, now, rand)
    else if (!s.players.some((p) => p.inRound && !p.stood)) dealerPlay(s, now, rand)
  }
}

// ---------------------------------------------------------------- the hand

function maybeStart(s: BjState, now: number, rand: Rand) {
  if (s.phase !== 'bet') return
  const ready = s.players.filter((p) => p.ready)
  if (!ready.length) return
  if (ready.length === s.players.length) start(s, now, rand)
}

function start(s: BjState, now: number, rand: Rand) {
  s.deck = shuffle(newDeck(), rand)
  s.round = 'b' + Math.floor(rand() * 1e9).toString(36) + now.toString(36)
  s.dealer = []
  s.hidden = true
  for (const p of s.players) {
    p.inRound = p.ready
    p.hand = []
    p.stood = false
    p.result = ''
    p.payout = 0
  }
  const dealt = s.players.filter((p) => p.inRound)
  for (let k = 0; k < 2; k++) {
    for (const p of dealt) p.hand.push(draw(s, rand))
    s.dealer.push(draw(s, rand))
  }
  s.phase = 'play'
  s.since = now
  s.firstReady = 0
  // the dealer has blackjack: the hand is over at once
  if (isBlackjack(s.dealer)) {
    s.hidden = false
    for (const p of dealt) {
      if (isBlackjack(p.hand)) setResult(p, 'push')
      else setResult(p, 'lose')
    }
    finishHand(s, now)
    return
  }
  for (const p of dealt) {
    if (isBlackjack(p.hand)) {
      p.stood = true
      setResult(p, 'blackjack')
    }
  }
  s.turn = null
  next(s, now, rand)
}

function setResult(p: Player, r: Result) {
  p.result = r
  p.payout = r === 'blackjack' ? p.bet + Math.floor(p.bet * 1.5) : r === 'win' ? p.bet * 2 : r === 'push' ? p.bet : 0
}

/** the next player who still has to play, or the dealer */
function next(s: BjState, now: number, rand: Rand) {
  const p = s.players.find((x) => x.inRound && !x.stood)
  if (p) {
    s.turn = p.pid
    s.since = now
  } else dealerPlay(s, now, rand)
}

function dealerPlay(s: BjState, now: number, rand: Rand) {
  s.turn = null
  s.hidden = false
  const live = s.players.filter((p) => p.inRound && p.result === '')
  if (live.length) {
    while (total(s.dealer) < 17) s.dealer.push(draw(s, rand))
    const d = total(s.dealer)
    for (const p of live) {
      const t = total(p.hand)
      setResult(p, d > 21 || t > d ? 'win' : t === d ? 'push' : 'lose')
    }
  }
  finishHand(s, now)
}

function finishHand(s: BjState, now: number) {
  s.turn = null
  s.phase = 'end'
  s.since = now
}

/** back to betting: same bets, nobody ready */
function toBet(s: BjState) {
  s.phase = 'bet'
  s.turn = null
  s.hidden = false
  s.dealer = []
  s.firstReady = 0
  for (const p of s.players) {
    p.ready = false
    p.inRound = false
    p.hand = []
    p.stood = false
    p.result = ''
    p.payout = 0
  }
}

// ---------------------------------------------------------------- actions + clock

/** a player does something. Returns true when the state changed. */
export function act(s: BjState, pid: string, action: Action, now: number = Date.now(), rand: Rand = Math.random): boolean {
  const p = s.players.find((x) => x.pid === pid)
  if (!p) return false
  switch (action.a) {
    case 'bet': {
      if (s.phase !== 'bet' || p.ready) return false
      const amount = Math.max(MIN_BET, Math.min(MAX_BET, Math.floor(Number(action.amount) || 0)))
      if (amount === p.bet) return false
      p.bet = amount
      return true
    }
    case 'ready': {
      if (s.phase !== 'bet' || p.ready === !!action.value) return false
      p.ready = !!action.value
      if (p.ready && !s.firstReady) s.firstReady = now
      if (!s.players.some((x) => x.ready)) s.firstReady = 0
      maybeStart(s, now, rand)
      return true
    }
    case 'hit': {
      if (s.phase !== 'play' || s.turn !== pid) return false
      p.hand.push(draw(s, rand))
      const t = total(p.hand)
      if (t > 21) {
        p.stood = true
        setResult(p, 'bust')
        next(s, now, rand)
      } else if (t === 21) {
        p.stood = true
        next(s, now, rand)
      } else s.since = now
      return true
    }
    case 'stand': {
      if (s.phase !== 'play' || s.turn !== pid) return false
      p.stood = true
      next(s, now, rand)
      return true
    }
    case 'again': {
      if (s.phase !== 'end') return false
      toBet(s)
      return true
    }
  }
  return false
}

/** the clock: start a hand when the wait is over, stand for a sleeper, clear the table. True = changed. */
export function tick(s: BjState, now: number, rand: Rand = Math.random): boolean {
  if (s.phase === 'bet') {
    if (s.firstReady && now - s.firstReady > BET_WAIT_MS && s.players.some((p) => p.ready)) {
      start(s, now, rand)
      return true
    }
  } else if (s.phase === 'play') {
    if (s.turn && now - s.since > TURN_MS) return act(s, s.turn, { a: 'stand' }, now, rand)
  } else if (s.phase === 'end') {
    if (now - s.since > END_MS) {
      toBet(s)
      return true
    }
  }
  return false
}

// ---------------------------------------------------------------- what a player sees

export type PlayerView = {
  pid: string
  name: string
  bet: number
  ready: boolean
  inRound: boolean
  hand: Card[]
  total: number
  stood: boolean
  result: Result
  payout: number
}

export type BjView = {
  phase: Phase
  round: string
  players: PlayerView[]
  /** the dealer's cards; a face-down card is null */
  dealer: (Card | null)[]
  /** what the face-up dealer cards are worth */
  dealerTotal: number
  turn: string | null
  /** milliseconds left of the bet wait / the turn / the result (counted from now) */
  waitMs: number
}

export function viewOf(s: BjState, now: number = Date.now()): BjView {
  const shown = s.hidden ? s.dealer.slice(0, 1) : s.dealer
  let waitMs = 0
  if (s.phase === 'bet' && s.firstReady) waitMs = BET_WAIT_MS - (now - s.firstReady)
  else if (s.phase === 'play' && s.turn) waitMs = TURN_MS - (now - s.since)
  else if (s.phase === 'end') waitMs = END_MS - (now - s.since)
  return {
    phase: s.phase,
    round: s.round,
    players: s.players.map((p) => ({
      pid: p.pid, name: p.name, bet: p.bet, ready: p.ready, inRound: p.inRound, hand: p.hand,
      total: total(p.hand), stood: p.stood, result: p.result, payout: p.payout,
    })),
    dealer: s.hidden ? [...shown, ...s.dealer.slice(1).map(() => null)] : shown,
    dealerTotal: total(shown),
    turn: s.turn,
    waitMs: Math.max(0, waitMs),
  }
}
