// OKEY 101 — the rules + the bots (no network, no screen). Tiles, indicator and okey as in
// okey.ts. Rules after pagat.com/rummy/okey101.html (one difference: see "pile empty").
// The table's HOST browser keeps the state (useTable.ts); a view has only the player's own tiles.
//
// 21 tiles each, the starter 22. Melds: a set = 3-4 of one number in different colours, a row =
// 3+ in one colour (the 1 is only low: no 12-13-1). They are laid on the table, face up.
// Opening: melds worth 101 or more in one turn, or 5 pairs, or all tiles at once. Afterwards:
// more melds (after pairs: more pairs only), and single tiles onto any set or row on the table.
// A turn: take from the pile, or the tile thrown by the player before — but that one has to be
// used at once (or goes back). Then lay, then throw one tile. No tile left after the throw = won.
// Penalty 101: throwing an okey, or a tile that fits on the table (not with the last tile).
// End of a hand: the winner gets -101, an open hand counts its tiles (an okey 101), after pairs
// twice, a hand that never opened 202. All doubled when the winner opened with pairs, threw an
// okey last, or laid everything at once before anybody was open.
// Pile empty: nobody won; the hands are counted the same way (nobody open = no points).
// After the agreed hands the LOWEST score wins; the best PERSON takes the pot.

import { SEATS, STAKE_MAX, isOkey, kindOf, okeyOf, prev, secure, type Done, type Tile } from './okey'

export const OPEN_AT = 101
export const OPEN_PAIRS = 5
export const FINE = 101
export const HANDS = [3, 5, 7, 11]
export const DRAW_MS = 30000
export const DROP_MS = 90000
const BOT_DRAW_MS = 700
const BOT_LAY_MS = 800
export const SCORE_MS = 14000

export type Meld = {
  id: number
  /** seat that laid it */
  by: number
  type: 'set' | 'run' | 'pair'
  /** colour (a row) */
  c: number
  /** the number (a row: of its first tile) */
  n: number
  tiles: Tile[]
}
export type Seat = {
  pid: string
  name: string
  bot: boolean
  away: boolean
  inn: boolean
  hand: Tile[]
  thrown: Tile[]
  opened: '' | 'sets' | 'pairs'
  /** penalties of this hand (already in `score`) */
  fine: number
  /** all hands together; low is good */
  score: number
}
export type Phase = 'lobby' | 'draw' | 'drop' | 'score' | 'end'
export type Result = {
  /** -1 = nobody finished */
  seat: number
  why: 'won' | 'empty' | 'pairs'
  pairs: boolean
  okey: boolean
  /** laid everything at once */
  direct: boolean
}
export type State101 = {
  phase: Phase
  round: string
  stake: number
  fun: boolean
  hands: number
  pot: number
  seats: Seat[]
  handNo: number
  first: number
  turn: number
  pile: Tile[]
  sign: Tile | null
  melds: Meld[]
  nextId: number
  /** the tile taken in this turn */
  fresh: number
  /** ... from the left and not used yet (-1 = nothing owed) */
  due: number
  /** gave a tile back in this turn: the computer does not try it again */
  tried: boolean
  /** open before this turn began? (for "everything at once") */
  before: boolean
  /** points of every finished hand, a row per hand */
  sheet: number[][]
  result: Result | null
  /** the last penalty, for the message on the table */
  fined: { seat: number; why: 'okey' | 'fits'; tile: Tile } | null
  payouts: Record<string, number>
  history: Done[]
  since: number
}
export type Action =
  | { a: 'in'; value: boolean }
  | { a: 'stake'; stake: number; fun: boolean }
  | { a: 'hands'; value: number }
  | { a: 'draw'; from: 'pile' | 'left' }
  | { a: 'back' }
  | { a: 'lay'; groups: number[][] }
  | { a: 'add'; u: number; meld: number; low?: boolean }
  | { a: 'drop'; u: number }
  | { a: 'again' }

export const emptyState = (): State101 => ({
  phase: 'lobby', round: '', stake: 5, fun: false, hands: 5, pot: 0, seats: [], handNo: 0, first: 0, turn: 0, pile: [], sign: null, melds: [], nextId: 1, fresh: -1, due: -1, tried: false, before: false,
  sheet: [], result: null, fined: null, payouts: {}, history: [], since: 0,
})
export const running = (p: string) => p !== 'lobby' && p !== 'end'
const auto = (p: Seat) => p.bot || p.away

// ---------------------------------------------------------------- melds

const colorOf = (k: number) => Math.floor(k / 13)
const numberOf = (k: number) => (k % 13) + 1
/** what a tile costs when it stays on the rack */
export const costOf = (t: Tile, sign: Tile) => (isOkey(t, sign) ? 101 : t.c === 4 ? okeyOf(sign).n : t.n)

export type Shape = Pick<Meld, 'type' | 'c' | 'n' | 'tiles'> & { value: number }
/** are these tiles a set or a row? The order counts only for where an okey stands. */
export function readMeld(tiles: Tile[], sign: Tile): Shape | null {
  const len = tiles.length, kinds = tiles.map((t) => kindOf(t, sign)), real = kinds.filter((k) => k >= 0), wild = len - real.length
  if (len < 3 || !real.length) return null
  let best: Shape | null = null
  const n = numberOf(real[0]), c = colorOf(real[0])
  if (len <= 4 && real.every((k) => numberOf(k) === n) && new Set(real).size === real.length) best = { type: 'set', c, n, tiles, value: n * len }
  if (real.every((k) => colorOf(k) === c) && new Set(real).size === real.length && len <= 13) {
    const row = (from: number, list: Tile[]) => {
      const value = ((from + from + len - 1) * len) / 2
      if (from >= 1 && from + len - 1 <= 13 && (!best || value > best.value)) best = { type: 'run', c, n: from, tiles: list, value }
    }
    const i = kinds.findIndex((k) => k >= 0), from = numberOf(kinds[i]) - i
    if (from >= 1 && from + len - 1 <= 13 && kinds.every((k, j) => k < 0 || numberOf(k) === from + j)) row(from, tiles)
    else {
      // not in order: sort them, okeys fill the gaps, then stand above, then below
      const sorted = tiles.filter((_, j) => kinds[j] >= 0).sort((a, b) => numberOf(kindOf(a, sign)) - numberOf(kindOf(b, sign))), okeys = tiles.filter((_, j) => kinds[j] < 0)
      const low = numberOf(kindOf(sorted[0], sign)), high = numberOf(kindOf(sorted[sorted.length - 1], sign)), gaps = high - low + 1 - sorted.length
      if (gaps <= wild) {
        const up = Math.min(wild - gaps, 13 - high), start = low - (wild - gaps - up), list: Tile[] = []
        for (let v = start; v < start + len; v++) list.push(sorted.find((t) => numberOf(kindOf(t, sign)) === v) ?? okeys.pop()!)
        row(start, list)
      }
    }
  }
  return best
}
export function isPair(tiles: Tile[], sign: Tile): boolean {
  const [a, b] = tiles.map((t) => kindOf(t, sign))
  return tiles.length === 2 && (a < 0 || b < 0 || a === b)
}
/** the meld with this tile added, or null (low = an okey goes to the low end of a row) */
export function addTo(m: Meld, t: Tile, sign: Tile, low = false): Meld | null {
  const k = kindOf(t, sign), len = m.tiles.length
  if (m.type === 'pair') return null
  if (m.type === 'set') {
    if (len >= 4) return null
    if (k >= 0 && (numberOf(k) !== m.n || m.tiles.some((x) => kindOf(x, sign) === k))) return null
    return { ...m, tiles: [...m.tiles, t] }
  }
  const below = m.n > 1, above = m.n + len <= 13
  const down = { ...m, n: m.n - 1, tiles: [t, ...m.tiles] }, up = { ...m, tiles: [...m.tiles, t] }
  if (k < 0) return below && (low || !above) ? down : above ? up : null
  if (colorOf(k) !== m.c) return null
  return below && numberOf(k) === m.n - 1 ? down : above && numberOf(k) === m.n + len ? up : null
}
export const fits = (melds: Meld[], t: Tile, sign: Tile) => melds.some((m) => addTo(m, t, sign))

/** what a player may lay with these groups: null = not allowed */
export function checkLay(p: { hand: Tile[]; opened: Seat['opened'] }, groups: Tile[][], due: number, sign: Tile): { as: 'sets' | 'pairs'; shapes: Shape[] } | null {
  const all = groups.flat()
  // (one tile has to stay for the throw)
  if (!groups.length || all.length >= p.hand.length || new Set(all.map((t) => t.u)).size !== all.length) return null
  if (!p.opened && due >= 0 && !all.some((t) => t.u === due)) return null
  if (groups.every((g) => isPair(g, sign))) {
    if (p.opened === 'sets' || (!p.opened && groups.length < OPEN_PAIRS)) return null
    return { as: 'pairs', shapes: groups.map((g) => ({ type: 'pair', c: 0, n: 0, tiles: g, value: 0 })) }
  }
  if (p.opened === 'pairs') return null
  const shapes = groups.map((g) => readMeld(g, sign))
  if (shapes.some((x) => !x)) return null
  const value = shapes.reduce((n, x) => n + x!.value, 0)
  if (!p.opened && value < OPEN_AT && all.length !== p.hand.length - 1) return null
  return { as: 'sets', shapes: shapes as Shape[] }
}

// ---------------------------------------------------------------- the best melds of a hand

const GROUPS: number[][] = []
for (let c = 0; c < 4; c++) for (const len of [3, 4, 5]) for (let s = 0; s + len <= 13; s++) GROUPS.push(Array.from({ length: len }, (_, i) => c * 13 + s + i))
for (let n = 0; n < 13; n++) for (const cs of [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3], [0, 1, 2, 3]]) GROUPS.push(cs.map((c) => c * 13 + n))
const WITH = Array.from({ length: 52 }, (_, k) => GROUPS.filter((g) => g.includes(k)))
const HALVES = Array.from({ length: 52 }, (_, k) => {
  const out: number[] = [], n = k % 13
  for (const d of [1, 2]) if (n + d < 13) out.push(k + d)
  for (let c = Math.floor(k / 13) + 1; c < 4; c++) out.push(c * 13 + n)
  return out
})
const sum = (g: number[]) => g.reduce((n, k) => n + numberOf(k), 0)
/** open = most points · keep = what is worth keeping before the opening · out = most tiles */
type Aim = 'open' | 'keep' | 'out'
type Plan = { v: number; g: number[] | null; use: number[]; rest: Plan | null }
/** `known` = results that can be shared between hands (same okey, same aim) */
function plan(tiles: Tile[], sign: Tile, aim: Aim, known = new Map<string, Plan>()): Plan {
  const left = new Int8Array(52)
  let wild = 0
  for (const t of tiles) {
    const k = kindOf(t, sign)
    if (k < 0) wild++
    else left[k]++
  }
  const go = (from: number, w: number): Plan => {
    while (from < 52 && !left[from]) from++
    if (from === 52) return { v: aim === 'keep' ? w * 25 : 0, g: null, use: [], rest: null }
    let key = String.fromCharCode(from, w)
    for (let k = from; k < 52; k += 6) {
      let q = 0
      for (let j = k; j < k + 6; j++) q = q * 3 + (left[j] | 0)
      key += String.fromCharCode(q)
    }
    const old = known.get(key)
    if (old) return old
    let best: Plan | null = null
    const take = (g: number[] | null, use: number[], w2: number, gain: number) => {
      for (const k of use) left[k]--
      const rest = go(from, w2)
      for (const k of use) left[k]++
      if (!best || gain + rest.v > best.v) best = { v: gain + rest.v, g, use, rest }
    }
    for (const g of WITH[from]) {
      let need = 0
      for (const k of g) if (!left[k]) need++
      if (need > w || need >= g.length) continue
      take(g, g.filter((k) => left[k] > 0), w - need, aim === 'open' ? sum(g) : aim === 'keep' ? sum(g) + g.length * 3 : g.length * 100 + sum(g))
    }
    if (aim === 'keep') for (const k of HALVES[from]) if (left[k]) take(null, [from, k], w, (numberOf(from) + numberOf(k)) * 0.25 + 2)
    take(null, [from], w, 0)
    known.set(key, best!)
    return best!
  }
  return go(0, wild)
}
/** the melds of the best plan as tiles + what is left; `first` = use this tile rather than its twin */
export function bestMelds(tiles: Tile[], sign: Tile, aim: Aim, first = -1): { groups: Tile[][]; rest: Tile[]; value: number } {
  const pool = [...tiles].sort((a, b) => Number(b.u === first) - Number(a.u === first) || a.c - b.c || a.n - b.n), groups: Tile[][] = []
  const pull = (k: number) => {
    const i = pool.findIndex((t) => kindOf(t, sign) === k)
    return i < 0 ? null : pool.splice(i, 1)[0]
  }
  let value = 0
  for (let p: Plan | null = plan(tiles, sign, aim); p?.use.length; p = p.rest) {
    if (!p.g) continue
    const use = p.use
    value += sum(p.g)
    groups.push(p.g.map((k) => (use.includes(k) ? pull(k)! : pull(-1)!)))
  }
  return { groups, rest: pool, value }
}
export function pairsIn(tiles: Tile[], sign: Tile): { groups: Tile[][]; rest: Tile[] } {
  const pool = [...tiles].sort((a, b) => b.n - a.n || a.c - b.c), groups: Tile[][] = []
  for (const t of [...pool]) {
    const twin = kindOf(t, sign) >= 0 && pool.includes(t) ? pool.find((x) => x !== t && kindOf(x, sign) === kindOf(t, sign)) : undefined
    if (twin) for (const x of [t, twin]) pool.splice(pool.indexOf(x), 1)
    if (twin) groups.push([t, twin])
  }
  for (const w of pool.filter((t) => isOkey(t, sign))) {
    const o = pool.find((t) => !isOkey(t, sign))
    if (!o) break
    for (const x of [o, w]) pool.splice(pool.indexOf(x), 1)
    groups.push([o, w])
  }
  return { groups, rest: pool }
}

// ---------------------------------------------------------------- the table

const newSeat = (pid: string, name: string, bot = false): Seat => ({ pid, name, bot, away: false, inn: false, hand: [], thrown: [], opened: '', fine: 0, score: 0 })
const newId = () => Math.floor(Math.random() * 1e12).toString(36) + Math.floor(Math.random() * 1e12).toString(36)

/** keep the seats in step with the people at the table (join / leave / come back) */
export function setSeats(s: State101, people: { pid: string; name: string }[], now: number): boolean {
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

function maybeStart(s: State101, now: number) {
  if (s.phase !== 'lobby' || !s.seats.length || !s.seats.every((p) => p.inn)) return
  s.pot = s.fun ? 0 : s.stake * s.seats.length
  for (let k = 1; s.seats.length < SEATS; k++) s.seats.push(newSeat(`bot-${k}`, `bot ${k}`, true))
  // two people sit across from each other
  if (s.seats.filter((x) => x.bot).length === 2) s.seats = [s.seats[0], s.seats[2], s.seats[1], s.seats[3]]
  Object.assign(s, { round: newId(), payouts: {}, handNo: 0, sheet: [], first: Math.floor(Math.random() * SEATS) })
  deal(s, now)
}

export function deal(s: State101, now: number, below = secure) {
  const all: Tile[] = []
  for (let twice = 0; twice < 2; twice++) {
    for (let c = 0; c < 4; c++) for (let n = 1; n <= 13; n++) all.push({ u: all.length, c, n })
    all.push({ u: all.length, c: 4, n: 0 })
  }
  for (let i = all.length - 1; i > 0; i--) {
    const j = below(i + 1)
    ;[all[i], all[j]] = [all[j], all[i]]
  }
  s.sign = all.splice(all.findIndex((t) => t.c < 4), 1)[0]
  s.seats.forEach((p, i) => Object.assign(p, { hand: all.splice(0, i === s.first ? 22 : 21), thrown: [], opened: '', fine: 0 }))
  s.handNo++
  Object.assign(s, { pile: all, melds: [], nextId: 1, turn: s.first, result: null, fined: null, phase: 'drop', since: now })
  newTurn(s)
}
const newTurn = (s: State101) => Object.assign(s, { fresh: -1, due: -1, tried: false, before: s.seats.some((p) => p.opened) })

function doDraw(s: State101, from: 'pile' | 'left', now: number): boolean {
  const p = s.seats[s.turn], t = from === 'pile' ? s.pile.pop() : s.seats[prev(s.turn)].thrown.pop()
  if (!t) return false
  p.hand.push(t)
  Object.assign(s, { phase: 'drop', fresh: t.u, due: from === 'left' ? t.u : -1, since: now })
  return true
}
/** the tile from the left does not help after all */
function doBack(s: State101, now: number): boolean {
  if (s.due < 0) return false
  const p = s.seats[s.turn], t = p.hand.find((x) => x.u === s.due)!
  p.hand = p.hand.filter((x) => x !== t)
  s.seats[prev(s.turn)].thrown.push(t)
  Object.assign(s, { phase: 'draw', fresh: -1, due: -1, tried: true, since: now })
  return true
}
function doLay(s: State101, groups: Tile[][], now: number): boolean {
  const p = s.seats[s.turn], ok = checkLay(p, groups, s.due, s.sign!)
  if (!ok) return false
  const gone = new Set(groups.flat().map((t) => t.u))
  p.hand = p.hand.filter((t) => !gone.has(t.u))
  p.opened ||= ok.as
  for (const { value: _v, ...m } of ok.shapes) s.melds.push({ ...m, id: s.nextId++, by: s.turn })
  if (gone.has(s.due)) s.due = -1
  // everybody opened with pairs: nobody can get rid of the last tile
  if (s.seats.every((x) => x.opened === 'pairs')) score(s, { seat: -1, why: 'pairs', pairs: false, okey: false, direct: false }, now)
  // (a person keeps their time, the computer goes on step by step)
  else if (auto(p)) s.since = now
  return true
}
function doAdd(s: State101, u: number, id: number, low: boolean, now: number): boolean {
  const p = s.seats[s.turn], t = p.hand.find((x) => x.u === u), i = s.melds.findIndex((m) => m.id === id)
  if (!t || i < 0 || !p.opened || p.hand.length < 2) return false
  const m = addTo(s.melds[i], t, s.sign!, low)
  if (!m) return false
  s.melds[i] = m
  p.hand = p.hand.filter((x) => x !== t)
  if (s.due === u) s.due = -1
  if (auto(p)) s.since = now
  return true
}
function doDrop(s: State101, u: number, now: number): boolean {
  const p = s.seats[s.turn], t = p.hand.find((x) => x.u === u), sign = s.sign!
  if (!t || s.due >= 0) return false
  p.hand = p.hand.filter((x) => x !== t)
  p.thrown.push(t)
  s.fined = null
  if (!p.hand.length) {
    const direct = !s.before && s.seats.every((x) => x === p || !x.opened)
    score(s, { seat: s.turn, why: 'won', pairs: p.opened === 'pairs', okey: isOkey(t, sign), direct }, now)
    return true
  }
  const why = isOkey(t, sign) ? 'okey' : fits(s.melds, t, sign) ? 'fits' : null
  if (why) {
    p.fine += FINE
    s.fined = { seat: s.turn, why, tile: t }
  }
  if (!s.pile.length) score(s, { seat: -1, why: 'empty', pairs: false, okey: false, direct: false }, now)
  else {
    Object.assign(s, { phase: 'draw', turn: (s.turn + 1) % SEATS, since: now })
    newTurn(s)
  }
  return true
}

/** the points of a finished hand, per seat (penalties included) */
export function pointsOf(s: Pick<State101, 'seats' | 'sign'>, r: Result): number[] {
  const f = (r.pairs ? 2 : 1) * (r.okey ? 2 : 1) * (r.direct ? 2 : 1), anyOpen = s.seats.some((p) => p.opened)
  return s.seats.map((p, i) => {
    if (i === r.seat) return p.fine - 101 * f
    if (r.why === 'pairs' || !anyOpen) return p.fine
    // (pairs + okey: the ones who never opened pay 404, not 808)
    if (!p.opened) return p.fine + 202 * (r.pairs && r.okey ? 2 : f)
    return p.fine + p.hand.reduce((n, t) => n + costOf(t, s.sign!), 0) * (p.opened === 'pairs' ? 2 : 1) * f
  })
}
function score(s: State101, result: Result, now: number) {
  const row = pointsOf(s, result)
  s.seats.forEach((p, i) => (p.score += row[i]))
  s.sheet.push(row)
  Object.assign(s, { phase: 'score', result, due: -1, since: now })
}

function finishGame(s: State101, now: number) {
  const people = s.seats.filter((p) => !p.bot), here = people.filter((p) => !p.away)
  const low = Math.min(...here.map((p) => p.score)), takers = here.filter((p) => p.score === low)
  if (!s.fun) {
    if (takers.length) s.payouts = Object.fromEntries(takers.map((p, i) => [p.pid, Math.floor(s.pot / takers.length) + (i < s.pot % takers.length ? 1 : 0)]))
    s.history = [...s.history, { round: s.round, puts: Object.fromEntries(people.map((p) => [p.pid, s.stake])), won: s.payouts }].slice(-8)
  }
  Object.assign(s, { phase: 'end', since: now })
}

// ---------------------------------------------------------------- the bots

/** keep one tile for the throw */
function leaveOne(groups: Tile[][], hand: number): Tile[][] {
  if (groups.flat().length < hand) return groups
  const i = groups.findIndex((g) => g.length > 3)
  return i >= 0 ? groups.map((g, k) => (k === i ? g.slice(0, -1) : g)) : groups.slice(1)
}
/** what the computer would lay now (null = nothing) */
export function botLay(p: { hand: Tile[]; opened: Seat['opened'] }, sign: Tile, due: number, pileLeft: number): Tile[][] | null {
  const n = p.hand.length, ok = (g: Tile[][]) => (checkLay(p, g, due, sign) ? g : null)
  if (p.opened === 'pairs') {
    const g = leaveOne(pairsIn(p.hand, sign).groups, n)
    return g.length ? ok(g) : null
  }
  const out = leaveOne(bestMelds(p.hand, sign, 'out', due).groups, n)
  if (p.opened) return out.length ? ok(out) : null
  if (out.flat().length === n - 1) return ok(out)
  const open = bestMelds(p.hand, sign, 'open', due)
  if (open.value >= OPEN_AT) return ok(leaveOne(open.groups, n))
  const pairs = pairsIn(p.hand, sign).groups
  // pairs pay double later: only with many, or when time runs out
  return pairs.length >= OPEN_PAIRS && (pairs.length > OPEN_PAIRS || pileLeft < 9) ? ok(leaveOne(pairs, n)) : null
}
function botAdd(s: State101): boolean {
  const p = s.seats[s.turn], sign = s.sign!
  if (!p.opened || p.hand.length < 2) return false
  // the tile it owes first, the okeys last
  for (const t of [...p.hand].sort((a, b) => Number(b.u === s.due) - Number(a.u === s.due) || Number(isOkey(a, sign)) - Number(isOkey(b, sign)))) {
    const m = s.melds.find((x) => addTo(x, t, sign))
    if (m) return doAdd(s, t.u, m.id, false, s.since)
  }
  return false
}
export function botDrop(p: { hand: Tile[]; opened: Seat['opened'] }, melds: Meld[], sign: Tile): number {
  if (p.hand.length === 1) return p.hand[0].u
  let best = { u: p.hand[0].u, v: -1e9 }
  const seen = new Set<number>(), known = new Map<string, Plan>()
  for (const t of p.hand) {
    const k = kindOf(t, sign)
    if (seen.has(k)) continue
    seen.add(k)
    const rest = p.hand.filter((x) => x !== t)
    const v = (k < 0 ? -2000 : 0) - (fits(melds, t, sign) ? 1000 : 0) + (p.opened ? costOf(t, sign) : plan(rest, sign, 'keep', known).v + pairsIn(rest, sign).groups.length ** 2 * 0.6) + Math.random() * 0.1
    if (v > best.v) best = { u: t.u, v }
  }
  return best.u
}
function wantsLeft(s: State101): boolean {
  const p = s.seats[s.turn], t = s.seats[prev(s.turn)].thrown.at(-1), sign = s.sign!
  if (!t || s.tried) return false
  if (p.opened && fits(s.melds, t, sign)) return true
  return !!botLay({ hand: [...p.hand, t], opened: p.opened }, sign, t.u, s.pile.length)?.flat().some((x) => x.u === t.u)
}

/** the game clock */
export function tick(s: State101, now: number): boolean {
  const age = now - s.since, p = s.seats[s.turn]
  if (s.phase === 'draw') {
    if (age < (auto(p) ? BOT_DRAW_MS : DRAW_MS)) return false
    return doDraw(s, auto(p) && wantsLeft(s) ? 'left' : 'pile', now)
  }
  if (s.phase === 'drop') {
    if (age < (auto(p) ? BOT_LAY_MS : DROP_MS)) return false
    if (auto(p)) {
      const g = botLay(p, s.sign!, s.due, s.pile.length)
      if (g && doLay(s, g, now)) return true
      if (botAdd(s)) {
        s.since = now
        return true
      }
    }
    // owes the tile from the left but cannot use it
    if (s.due >= 0) {
      doBack(s, now)
      if (!auto(p)) doDraw(s, 'pile', now)
      if (!auto(p)) s.since = now - DROP_MS + 5000
      return true
    }
    return doDrop(s, botDrop(p, s.melds, s.sign!), now)
  }
  if (s.phase === 'score') {
    if (age < SCORE_MS) return false
    if (s.handNo >= s.hands) finishGame(s, now)
    else {
      s.first = (s.first + 1) % SEATS
      deal(s, now)
    }
    return true
  }
  return false
}

/** apply what a person did. Returns true when the state changed (false = not allowed). */
export function act(s: State101, pid: string, action: Action, hostPid: string, now: number): boolean {
  const i = s.seats.findIndex((x) => x.pid === pid && !x.bot), p = s.seats[i]
  if (!p) return false
  const drop = s.phase === 'drop' && s.turn === i, host = s.phase === 'lobby' && pid === hostPid
  switch (action.a) {
    case 'in':
      if (s.phase !== 'lobby' || p.inn === !!action.value) return false
      p.inn = !!action.value
      maybeStart(s, now)
      return true
    case 'stake': {
      const stake = Math.max(1, Math.min(STAKE_MAX, Math.floor(Number(action.stake) || 1)))
      if (!host || (stake === s.stake && s.fun === !!action.fun)) return false
      Object.assign(s, { stake, fun: !!action.fun })
      for (const x of s.seats) x.inn = false // something else: everyone says yes again
      return true
    }
    case 'hands':
      if (!host || !HANDS.includes(action.value) || action.value === s.hands) return false
      s.hands = action.value
      for (const x of s.seats) x.inn = false
      return true
    case 'draw':
      return s.phase === 'draw' && s.turn === i && (action.from === 'pile' || action.from === 'left') && doDraw(s, action.from, now)
    case 'back':
      return drop && doBack(s, now)
    case 'lay': {
      if (!drop || !Array.isArray(action.groups) || action.groups.length > 11) return false
      const groups = action.groups.map((g) => (Array.isArray(g) ? g.map((u) => p.hand.find((t) => t.u === u)) : [undefined]))
      return groups.every((g) => g.length > 0 && g.every(Boolean)) && doLay(s, groups as Tile[][], now)
    }
    case 'add':
      return drop && doAdd(s, action.u, action.meld, !!action.low, now)
    case 'drop':
      return drop && doDrop(s, action.u, now)
    case 'again':
      if (s.phase !== 'end') return false
      s.seats = s.seats.filter((x) => !x.bot && !x.away).map((x) => newSeat(x.pid, x.name))
      Object.assign(s, { phase: 'lobby', round: '', pot: 0, payouts: {}, turn: 0, pile: [], sign: null, melds: [], sheet: [], result: null, fined: null, handNo: 0, since: now })
      return true
  }
  return false
}

// ---------------------------------------------------------------- what one player may see

export type SeatView = Omit<Seat, 'hand' | 'thrown'> & { tiles: number; top: Tile | null }
export type View101 = Omit<State101, 'since' | 'seats' | 'pile' | 'fresh' | 'nextId' | 'tried' | 'before'> & { seats: SeatView[]; left: number; hand: Tile[]; fresh: number; age: number; me: number }
export function viewFor(s: State101, pid: string, now: number): View101 {
  const { since, seats, pile, fresh, nextId: _n, tried: _t, before: _b, due, ...rest } = s
  const me = seats.findIndex((p) => p.pid === pid && !p.bot), mine = me >= 0 && me === s.turn
  return {
    ...rest,
    seats: seats.map(({ hand, thrown, ...p }) => ({ ...p, tiles: hand.length, top: thrown.at(-1) ?? null })),
    left: pile.length,
    hand: seats[me]?.hand ?? [],
    fresh: mine ? fresh : -1,
    due: mine ? due : -1,
    age: Math.max(0, now - since),
    me,
  }
}

const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
const isTile = (t: any): t is Tile => !!t && int(t.u, 0, 105) && int(t.c, 0, 4) && int(t.n, 0, 13) && (t.c === 4) === (t.n === 0)
export function isView(v: any): v is View101 {
  if (!v || typeof v !== 'object' || !Array.isArray(v.seats) || v.seats.length > SEATS) return false
  if (!['lobby', 'draw', 'drop', 'score', 'end'].includes(v.phase) || typeof v.round !== 'string') return false
  if (!v.seats.every((p: any) => p && typeof p.pid === 'string' && typeof p.name === 'string' && int(p.score, -99999, 99999) && int(p.fine, 0, 9999) && int(p.tiles, 0, 22) && ['', 'sets', 'pairs'].includes(p.opened) && (p.top === null || isTile(p.top)))) return false
  if (!int(v.me, -1, v.seats.length - 1) || !int(v.stake, 1, STAKE_MAX) || !int(v.left, 0, 106) || !int(v.hands, 1, 11) || !int(v.handNo, 0, 11) || !v.payouts || typeof v.payouts !== 'object') return false
  if (!Array.isArray(v.hand) || v.hand.length > 22 || !v.hand.every(isTile) || !int(v.due, -1, 105)) return false
  if (!Array.isArray(v.melds) || v.melds.length > 40 || !v.melds.every((m: any) => m && int(m.id, 1, 99) && int(m.by, 0, SEATS - 1) && ['set', 'run', 'pair'].includes(m.type) && Array.isArray(m.tiles) && m.tiles.length <= 13 && m.tiles.every(isTile))) return false
  if (!Array.isArray(v.sheet) || v.sheet.length > 11 || !v.sheet.every((r: any) => Array.isArray(r) && r.length <= SEATS && r.every(Number.isFinite))) return false
  if (running(v.phase) && (!v.seats[v.turn] || !isTile(v.sign) || v.sign.c === 4)) return false
  if (v.phase === 'score' && !(v.result && int(v.result.seat, -1, v.seats.length - 1))) return false
  if (v.fined && !(int(v.fined.seat, 0, v.seats.length - 1) && isTile(v.fined.tile))) return false
  return Array.isArray(v.history) && v.history.length <= 8 && v.history.every((h: any) => h && typeof h.round === 'string' && h.puts && h.won)
}
