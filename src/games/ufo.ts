// UFO — the rules of the card game (no network, no screen). The table's HOST browser
// keeps the state and calls these functions; everyone else only gets their own view.

import { SUITS, type CardFace, type CardKind } from '../ascii/scenes/cards'
import { tableOrder } from './seats'

export const MAX_PLAYERS = 6
export const HAND_SIZE = 7
/** cards drawn when you are caught with 1 card without calling "final card" */
export const FINAL_PENALTY = 2

export type Suit = (typeof SUITS)[number]
export type Card = CardFace & { uid: number }

export type Player = { pid: string; name: string; hand: Card[]; inn: boolean; final: boolean }

export type Phase = 'lobby' | 'play' | 'end'

export type UfoState = {
  phase: Phase
  /** id of this game (for the point bookkeeping) */
  round: string
  stake: number
  fun: boolean
  pot: number
  players: Player[]
  /** index of the player whose turn it is */
  turn: number
  /** 1 = the shared seat order, -1 = the other way */
  dir: 1 | -1
  top: Card | null
  color: Suit
  deck: Card[]
  pile: Card[]
  /** the card just drawn (it may be played before the turn passes) */
  drawn: number | null
  winner: string | null
  winnerName: string
  note: { id: number; pid: string; text: string } | null
}

export type Action =
  | { a: 'in'; value: boolean }
  | { a: 'stake'; stake: number; fun: boolean }
  | { a: 'play'; uid: number; color?: Suit }
  | { a: 'draw' }
  | { a: 'final' }
  | { a: 'again' }

export type Rand = () => number

export const emptyState = (): UfoState => ({
  phase: 'lobby', round: '', stake: 5, fun: false, pot: 0, players: [], turn: 0, dir: 1,
  top: null, color: 'red', deck: [], pile: [], drawn: null, winner: null, winnerName: '', note: null,
})

/** the full deck: per colour one 0, two of 1-9 / skip / reverse / +2; four wild, four +4 */
export function newDeck(): Card[] {
  const faces: CardFace[] = []
  const twice: CardKind[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2']
  for (const color of SUITS) {
    faces.push({ color, kind: '0' })
    for (const kind of twice) faces.push({ color, kind }, { color, kind })
  }
  for (let i = 0; i < 4; i++) faces.push({ color: 'wild', kind: 'wild' }, { color: 'wild', kind: 'draw4' })
  return faces.map((f, i) => ({ ...f, uid: i + 1 }))
}

function shuffle<T>(list: T[], rand: Rand): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const canPlay = (c: CardFace, top: CardFace | null, color: string) =>
  c.color === 'wild' || c.color === color || (!!top && c.kind === top.kind)

/** keep the player list in step with the people sitting at the table (join / leave) */
export function setSeats(s: UfoState, seats: { pid: string; name: string }[], rand: Rand = Math.random): boolean {
  let changed = false
  for (const p of [...s.players]) {
    if (!seats.some((x) => x.pid === p.pid)) {
      removePlayer(s, p.pid, rand)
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
    } else if (s.phase === 'lobby' && s.players.length < MAX_PLAYERS) {
      // newcomers join the next game; while one runs they only watch
      s.players.push({ pid: seat.pid, name: seat.name, hand: [], inn: false, final: false })
      changed = true
    }
  }
  if (changed) maybeStart(s, rand)
  return changed
}

function removePlayer(s: UfoState, pid: string, rand: Rand) {
  const i = s.players.findIndex((p) => p.pid === pid)
  if (i < 0) return
  const [gone] = s.players.splice(i, 1)
  if (s.phase !== 'play') return
  s.pile.unshift(...gone.hand) // their cards go back under the pile
  if (s.players.length < 2) {
    finish(s, s.players[0])
    return
  }
  const wasTurn = i === s.turn
  if (i < s.turn) s.turn--
  if (wasTurn) {
    s.turn = s.dir === 1 ? i % s.players.length : (i - 1 + s.players.length) % s.players.length
    startTurn(s, rand)
  }
}

function maybeStart(s: UfoState, rand: Rand) {
  if (s.phase !== 'lobby' || s.players.length < 2 || !s.players.every((p) => p.inn)) return
  const order = tableOrder(s.players.map((p) => ({ id: p.pid, name: p.name }))).map((x) => x.id)
  s.players.sort((a, b) => order.indexOf(a.pid) - order.indexOf(b.pid))
  s.deck = shuffle(newDeck(), rand)
  s.pile = []
  for (const p of s.players) {
    p.hand = s.deck.splice(0, HAND_SIZE)
    p.final = false
  }
  // the first card on the table is a number card
  const first = s.deck.findIndex((c) => /^[0-9]$/.test(c.kind))
  s.top = s.deck.splice(first, 1)[0]
  s.color = s.top.color as Suit
  s.dir = 1
  s.turn = Math.floor(rand() * s.players.length)
  s.round = Math.floor(rand() * 1e12).toString(36) + Math.floor(rand() * 1e12).toString(36)
  s.pot = s.fun ? 0 : s.stake * s.players.length
  s.drawn = null
  s.winner = null
  s.winnerName = ''
  s.note = null
  s.phase = 'play'
}

function finish(s: UfoState, winner: Player | undefined) {
  s.phase = 'end'
  s.winner = winner?.pid ?? null
  s.winnerName = winner?.name ?? ''
  s.drawn = null
}

/** take one card from the draw pile (when it is empty, the played cards are shuffled back) */
function take(s: UfoState, p: Player, rand: Rand): Card | null {
  if (!s.deck.length) {
    s.deck = shuffle(s.pile, rand)
    s.pile = []
  }
  const c = s.deck.shift()
  if (!c) return null
  p.hand.push(c)
  if (p.hand.length !== 1) p.final = false
  return c
}

/** a turn begins: with 1 card and no "final card" call you are caught and draw.
 *  `justPlayed` = who played the card before: if the turn comes straight back to them
 *  (skip / reverse / +2 / +4 with two players) they had no chance to call it yet. */
function startTurn(s: UfoState, rand: Rand, justPlayed?: string) {
  s.drawn = null
  const p = s.players[s.turn]
  if (p && p.pid !== justPlayed && p.hand.length === 1 && !p.final) {
    for (let k = 0; k < FINAL_PENALTY; k++) take(s, p, rand)
    s.note = { id: (s.note?.id ?? 0) + 1, pid: p.pid, text: `caught without "final card": +${FINAL_PENALTY}` }
  }
}

function advance(s: UfoState, steps: number, rand: Rand, justPlayed?: string) {
  const n = s.players.length
  s.turn = (((s.turn + s.dir * steps) % n) + n) % n
  startTurn(s, rand, justPlayed)
}

/** apply what a player did. Returns true when the state changed (false = not allowed). */
export function act(s: UfoState, pid: string, action: Action, hostPid: string, rand: Rand = Math.random): boolean {
  const i = s.players.findIndex((p) => p.pid === pid)
  const p = s.players[i]
  if (!p) return false
  switch (action.a) {
    case 'in':
      if (s.phase !== 'lobby' || p.inn === action.value) return false
      p.inn = action.value
      maybeStart(s, rand)
      return true
    case 'stake': {
      if (s.phase !== 'lobby' || pid !== hostPid) return false
      const stake = Math.max(1, Math.min(9999, Math.floor(action.stake) || 1))
      if (stake === s.stake && action.fun === s.fun) return false
      s.stake = stake
      s.fun = !!action.fun
      for (const x of s.players) x.inn = false // new terms: everyone says yes again
      return true
    }
    case 'final':
      if (s.phase !== 'play' || p.hand.length !== 1 || p.final) return false
      p.final = true
      return true
    case 'draw': {
      if (s.phase !== 'play' || i !== s.turn || s.drawn !== null) return false
      if (p.hand.some((c) => canPlay(c, s.top, s.color))) return false
      const c = take(s, p, rand)
      if (c && canPlay(c, s.top, s.color)) s.drawn = c.uid // may play it now
      else advance(s, 1, rand)
      return true
    }
    case 'play': {
      if (s.phase !== 'play' || i !== s.turn) return false
      const k = p.hand.findIndex((c) => c.uid === action.uid)
      const c = p.hand[k]
      if (!c || !canPlay(c, s.top, s.color)) return false
      if (c.color === 'wild' && !SUITS.includes(action.color as Suit)) return false
      p.hand.splice(k, 1)
      if (s.top) s.pile.push(s.top)
      s.top = c
      s.color = c.color === 'wild' ? (action.color as Suit) : c.color
      const called = p.final
      if (p.hand.length !== 1) p.final = false
      if (!p.hand.length) {
        if (called) {
          finish(s, p)
          return true
        }
        // the last card without calling "final card": no win; the card counts, +penalty, play on
        for (let k = 0; k < FINAL_PENALTY; k++) take(s, p, rand)
        s.note = { id: (s.note?.id ?? 0) + 1, pid: p.pid, text: `last card without "final card": +${FINAL_PENALTY}` }
        if (!p.hand.length) {
          // no cards left to draw anywhere: the win stands
          finish(s, p)
          return true
        }
      }
      const n = s.players.length
      let steps = 1
      if (c.kind === 'reverse') {
        s.dir = s.dir === 1 ? -1 : 1
        if (n === 2) steps = 2 // with two players a reverse works like a skip
      } else if (c.kind === 'skip') steps = 2
      else if (c.kind === 'draw2' || c.kind === 'draw4') {
        const victim = s.players[(((s.turn + s.dir) % n) + n) % n]
        for (let j = 0; j < (c.kind === 'draw2' ? 2 : 4); j++) take(s, victim, rand)
        steps = 2
      }
      advance(s, steps, rand, p.pid)
      return true
    }
    case 'again':
      if (s.phase !== 'end') return false
      s.phase = 'lobby'
      for (const x of s.players) {
        x.hand = []
        x.inn = false
        x.final = false
      }
      s.top = null
      s.deck = []
      s.pile = []
      s.winner = null
      s.winnerName = ''
      s.note = null
      return true
  }
  return false
}

/** what one person may see: their own cards, only the card COUNT of the others */
export type UfoView = {
  phase: Phase
  round: string
  stake: number
  fun: boolean
  pot: number
  players: { pid: string; name: string; count: number; inn: boolean; final: boolean }[]
  hand: Card[]
  turn: string | null
  dir: 1 | -1
  top: Card | null
  color: Suit
  drawLeft: number
  drawn: number | null
  winner: string | null
  winnerName: string
  note: UfoState['note']
}

export function viewFor(s: UfoState, pid: string): UfoView {
  const me = s.players.find((p) => p.pid === pid)
  const turn = s.phase === 'play' ? (s.players[s.turn]?.pid ?? null) : null
  return {
    phase: s.phase, round: s.round, stake: s.stake, fun: s.fun, pot: s.pot,
    players: s.players.map((p) => ({ pid: p.pid, name: p.name, count: p.hand.length, inn: p.inn, final: p.final })),
    hand: me?.hand ?? [],
    turn, dir: s.dir, top: s.top, color: s.color,
    drawLeft: s.deck.length + s.pile.length,
    drawn: turn === pid ? s.drawn : null,
    winner: s.winner, winnerName: s.winnerName, note: s.note,
  }
}
