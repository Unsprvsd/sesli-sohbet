// OKEY (the classic one, not 101) — the rules + the bots (no network, no screen).
// The table's HOST browser keeps the state (useTable.ts); everybody else gets only their own
// view: nobody is sent the tiles of the others or the order of the pile.
//
// 106 tiles: 4 colours x 1-13, twice, + 2 false jokers. One tile is turned over: the INDICATOR.
// The tile one higher in the same colour (13 -> 1) is the OKEY: it stands for any tile. The
// false jokers stand for the okey's own number + colour.
// 4 seats (free ones are bots), 14 tiles each, the starter 15. A turn: take one tile (from the
// pile, or the last tile the player before you threw), then throw one.
// Finish: 14 tiles in groups — 3-4 of one number in different colours, or 3+ in a row in one
// colour (12-13-1 is fine, 13-1-2 is not) — or 7 pairs; the 15th tile closes the hand.
// Score: everybody starts with 20 (or 10). A finish costs the others 2, with 7 pairs or by
// throwing the okey 4, both 8. Holding the indicator's twin and showing it in your first turn
// costs the others 1. Pile empty = nobody scores. Somebody at 0 = the game is over.
// Points: every person pays the stake; the best PERSON takes the pot (a tie shares it).

export const SEATS = 4
export const STAKE_MAX = 500
/** a person who does nothing this long: the computer does that one step */
export const DRAW_MS = 25000
export const DROP_MS = 45000
const BOT_DRAW_MS = 700
const BOT_DROP_MS = 900
/** the result of a hand stays this long */
export const SCORE_MS = 12000

/** u = its own number (0..105); c = 0..3 (OKEY_COLORS), 4 = false joker (n = 0) */
export type Tile = { u: number; c: number; n: number }
export type Seat = {
  pid: string
  name: string
  bot: boolean
  /** a person who left during the game: the computer plays until they are back */
  away: boolean
  inn: boolean
  points: number
  hand: Tile[]
  /** what this player threw, the newest last */
  thrown: Tile[]
  /** threw a tile in this hand already (the indicator can only be shown before that) */
  begun: boolean
  shown: boolean
}
export type Phase = 'lobby' | 'draw' | 'drop' | 'score' | 'end'
export type Result = {
  /** -1 = the pile was empty */
  seat: number
  pairs: boolean
  okey: boolean
  /** what the others lost */
  cost: number
  /** the winning tiles in their groups */
  groups: Tile[][]
  last: Tile | null
}
export type Done = { round: string; puts: Record<string, number>; won: Record<string, number> }

export type OkeyState = {
  phase: Phase
  round: string
  stake: number
  fun: boolean
  /** points everybody starts with */
  from: number
  pot: number
  seats: Seat[]
  handNo: number
  /** who began this hand */
  first: number
  turn: number
  pile: Tile[]
  sign: Tile | null
  /** the tile taken in this turn, and from where */
  took: { u: number; from: 'pile' | 'left' } | null
  result: Result | null
  payouts: Record<string, number>
  history: Done[]
  since: number
}

export type Action =
  | { a: 'in'; value: boolean }
  | { a: 'stake'; stake: number; fun: boolean }
  | { a: 'from'; value: number }
  | { a: 'draw'; from: 'pile' | 'left' }
  | { a: 'drop'; u: number }
  | { a: 'finish'; u: number }
  | { a: 'show' }
  | { a: 'again' }

export type Rand = () => number
export const emptyState = (): OkeyState => ({
  phase: 'lobby', round: '', stake: 5, fun: false, from: 20, pot: 0, seats: [], handNo: 0, first: 0, turn: 0, pile: [], sign: null, took: null, result: null, payouts: {}, history: [], since: 0,
})
export const running = (p: string) => p !== 'lobby' && p !== 'end'
const auto = (p: Seat) => p.bot || p.away
export const prev = (i: number) => (i + SEATS - 1) % SEATS

// ---------------------------------------------------------------- the tiles

/** a kind of tile as one number: colour * 13 + number - 1 */
const kind = (c: number, n: number) => c * 13 + n - 1
/** the okey of this hand */
export const okeyOf = (sign: Tile) => ({ c: sign.c, n: (sign.n % 13) + 1 })
export const isOkey = (t: Tile, sign: Tile) => t.c === sign.c && t.n === (sign.n % 13) + 1
/** what a tile counts as (the false joker = the okey's own number); -1 = the okey, any tile */
export function kindOf(t: Tile, sign: Tile): number {
  if (isOkey(t, sign)) return -1
  const o = okeyOf(sign)
  return t.c === 4 ? kind(o.c, o.n) : kind(t.c, t.n)
}

/** every possible group (longer rows = these next to each other), and by the tiles in them */
const GROUPS: number[][] = []
for (let c = 0; c < 4; c++)
  for (const len of [3, 4, 5]) for (let s = 1; s + len - 1 <= 14; s++) GROUPS.push(Array.from({ length: len }, (_, i) => kind(c, ((s + i - 1) % 13) + 1)))
for (let n = 1; n <= 13; n++) for (const cs of [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3], [0, 1, 2, 3]]) GROUPS.push(cs.map((c) => kind(c, n)))
const WITH: number[][][] = Array.from({ length: 52 }, (_, k) => GROUPS.filter((g) => g.includes(k)))
/** two tiles that wait for a third, and how good that is */
const HALVES: [number, number][][] = Array.from({ length: 52 }, (_, k) => {
  const c = Math.floor(k / 13), n = (k % 13) + 1, out: [number, number][] = []
  const at = (m: number) => kind(c, ((m - 1) % 13) + 1)
  // (12-13 waits for 11 and 1, 1-2 only for 3)
  if (n <= 13) out.push([at(n + 1), n === 1 ? 2 : 3])
  if (n <= 12) out.push([at(n + 2), 2])
  if (n >= 2) out.push([at(n - 1), n === 2 ? 2 : 3])
  if (n >= 3) out.push([at(n - 2), 2])
  if (n === 1) out.push([at(13), 2], [at(12), 2])
  for (let q = 0; q < 4; q++) if (q !== c) out.push([kind(q, n), 2.6])
  return out
})

const count = (tiles: Tile[], sign: Tile) => {
  const left = new Int8Array(52)
  let wild = 0
  for (const t of tiles) {
    const k = kindOf(t, sign)
    if (k < 0) wild++
    else left[k]++
  }
  return { left, wild }
}

/** can all these tiles stand in groups of 3+? */
export function isGroups(tiles: Tile[], sign: Tile): boolean {
  const { left, wild } = count(tiles, sign)
  const go = (from: number, w: number): boolean => {
    while (from < 52 && !left[from]) from++
    // (okeys that are left join any group)
    if (from === 52) return true
    for (const g of WITH[from]) {
      let need = 0
      for (const k of g) if (!left[k]) need++
      if (need > w) continue
      const real = g.filter((k) => left[k] > 0)
      for (const k of real) left[k]--
      const ok = go(from, w - need)
      for (const k of real) left[k]++
      if (ok) return true
    }
    return false
  }
  return go(0, wild)
}
export function isPairs(tiles: Tile[], sign: Tile): boolean {
  const { left, wild } = count(tiles, sign)
  return tiles.length === 14 && left.reduce((n, x) => n + (x % 2), 0) <= wild
}
export const isFinished = (tiles: Tile[], sign: Tile) => tiles.length === 14 && (isPairs(tiles, sign) || isGroups(tiles, sign))

/** The best way to sort a hand: finished groups count most, then two that wait for a third. */
type Plan = { v: number; use: number[] | null; rest: Plan | null }
function plan(tiles: Tile[], sign: Tile): Plan {
  const { left, wild } = count(tiles, sign)
  const known = new Map<string, Plan>()
  const go = (from: number, w: number): Plan => {
    while (from < 52 && !left[from]) from++
    if (from === 52) return { v: w * 9, use: null, rest: null }
    let key = String.fromCharCode(from, w)
    for (let k = from; k < 52; k += 6) key += String.fromCharCode(((((left[k] * 3 + (left[k + 1] | 0)) * 3 + (left[k + 2] | 0)) * 3 + (left[k + 3] | 0)) * 3 + (left[k + 4] | 0)) * 3 + (left[k + 5] | 0))
    const old = known.get(key)
    if (old) return old
    let best: Plan | null = null
    const take = (use: number[], w2: number, gain: number) => {
      for (const k of use) left[k]--
      const rest = go(from, w2)
      for (const k of use) left[k]++
      if (!best || gain + rest.v > best.v) best = { v: gain + rest.v, use, rest }
    }
    for (const g of WITH[from]) {
      const real = g.filter((k) => left[k] > 0), need = g.length - real.length
      if (need <= w) take(real, w - need, g.length * 10)
    }
    for (const [k, gain] of HALVES[from]) if (left[k]) take([from, k], w, gain)
    const n = (from % 13) + 1
    take([from], w, n > 2 && n < 12 ? 0.3 : 0)
    known.set(key, best!)
    return best!
  }
  return go(0, wild)
}
function pairCount(tiles: Tile[], sign: Tile) {
  const { left, wild } = count(tiles, sign)
  return { pairs: left.reduce((n, x) => n + (x >> 1), 0), wild }
}
/** how good is this hand (the bots choose by it)? 14 tiles in groups = 140 */
export function worth(tiles: Tile[], sign: Tile): number {
  const p = pairCount(tiles, sign), all = p.pairs + p.wild
  return Math.max(plan(tiles, sign).v, all >= 5 ? all * 21 : 0)
}

/** sort a hand: groups first, then what waits, then the rest (for the "sort" buttons + the result) */
export function arrange(tiles: Tile[], sign: Tile, pairs = false): Tile[][] {
  const pool = [...tiles].sort((a, b) => a.c - b.c || a.n - b.n)
  const take = (k: number) => pool.splice(pool.findIndex((t) => kindOf(t, sign) === k), 1)[0]
  const wilds = () => pool.findIndex((t) => kindOf(t, sign) < 0)
  const out: Tile[][] = [], single: Tile[] = []
  if (pairs) {
    for (const t of [...pool]) {
      const k = kindOf(t, sign)
      if (k >= 0 && pool.filter((x) => kindOf(x, sign) === k).length > 1) out.push([take(k), take(k)])
    }
    while (wilds() >= 0) {
      const w = pool.splice(wilds(), 1)[0], o = pool.findIndex((t) => kindOf(t, sign) >= 0)
      out.push(o >= 0 ? [pool.splice(o, 1)[0], w] : [w])
    }
    return pool.length ? [...out, pool] : out
  }
  const half: Tile[][] = []
  for (let p: Plan | null = plan(tiles, sign); p?.use; p = p.rest) {
    const gain = p.v - (p.rest?.v ?? 0)
    if (gain < 1) single.push(take(p.use[0]))
    else if (gain < 10) half.push(p.use.map(take))
    else {
      // an okey stands where the missing tile would be
      const size = Math.round(gain / 10), use = p.use
      const g = WITH[use[0]].find((x) => x.length === size && use.every((k) => x.includes(k)) && x.filter((k) => use.includes(k)).length === use.length)!
      out.push(g.map((k) => (use.includes(k) ? take(k) : pool.splice(wilds(), 1)[0])))
    }
  }
  // okeys that are left stand at the end of a group that still has room
  while (wilds() >= 0) {
    const w = pool.splice(wilds(), 1)[0], g = out.find((x) => x.length === 3) ?? out[0]
    if (g) g.push(w)
    else half.push([w])
  }
  return [...out, ...half.map((h) => h.sort((a, b) => a.n - b.n)), ...(single.length ? [single] : [])]
}

/** the bot's throw: the tile whose loss hurts least; finish = the hand is done with it */
export function bestDrop(hand: Tile[], sign: Tile): { u: number; finish: boolean; v: number } {
  let best = { u: hand[0].u, finish: false, v: -1 }
  const seen = new Set<number>()
  for (const t of hand) {
    const k = kindOf(t, sign)
    if (seen.has(k)) continue
    seen.add(k)
    const rest = hand.filter((x) => x !== t), done = isFinished(rest, sign)
    // (closing with the okey counts double)
    const v = done ? 1000 + (k < 0 ? 1 : 0) : worth(rest, sign) + Math.random() * 0.2
    if (v > best.v) best = { u: t.u, finish: done, v }
  }
  return best
}

// ---------------------------------------------------------------- the table

const newSeat = (pid: string, name: string, bot = false): Seat => ({ pid, name, bot, away: false, inn: false, points: 0, hand: [], thrown: [], begun: false, shown: false })
const newId = () => Math.floor(Math.random() * 1e12).toString(36) + Math.floor(Math.random() * 1e12).toString(36)

/** keep the seats in step with the people at the table (join / leave / come back) */
export function setSeats(s: OkeyState, people: { pid: string; name: string }[], now: number): boolean {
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

function maybeStart(s: OkeyState, now: number) {
  if (s.phase !== 'lobby' || !s.seats.length || !s.seats.every((p) => p.inn)) return
  s.pot = s.fun ? 0 : s.stake * s.seats.length
  for (let k = 1; s.seats.length < SEATS; k++) s.seats.push(newSeat(`bot-${k}`, `bot ${k}`, true))
  // two people sit across from each other
  if (s.seats.filter((x) => x.bot).length === 2) s.seats = [s.seats[0], s.seats[2], s.seats[1], s.seats[3]]
  for (const p of s.seats) p.points = s.from
  Object.assign(s, { round: newId(), payouts: {}, handNo: 0, first: Math.floor(Math.random() * SEATS) })
  deal(s, now)
}

/** a random whole number below n, from the browser's secure source */
export function secure(n: number): number {
  const b = new Uint32Array(1), top = Math.floor(2 ** 32 / n) * n
  do crypto.getRandomValues(b)
  while (b[0] >= top)
  return b[0] % n
}

export function deal(s: OkeyState, now: number, below = secure) {
  const all: Tile[] = []
  for (let twice = 0; twice < 2; twice++) {
    for (let c = 0; c < 4; c++) for (let n = 1; n <= 13; n++) all.push({ u: all.length, c, n })
    all.push({ u: all.length, c: 4, n: 0 })
  }
  for (let i = all.length - 1; i > 0; i--) {
    const j = below(i + 1)
    ;[all[i], all[j]] = [all[j], all[i]]
  }
  // the indicator is never a false joker
  s.sign = all.splice(all.findIndex((t) => t.c < 4), 1)[0]
  s.seats.forEach((p, i) => Object.assign(p, { hand: all.splice(0, i === s.first ? 15 : 14), thrown: [], begun: false, shown: false }))
  s.handNo++
  Object.assign(s, { pile: all, turn: s.first, took: null, result: null, phase: 'drop', since: now })
}

function doDraw(s: OkeyState, from: 'pile' | 'left', now: number): boolean {
  const p = s.seats[s.turn], t = from === 'pile' ? s.pile.pop() : s.seats[prev(s.turn)].thrown.pop()
  if (!t) return false
  p.hand.push(t)
  Object.assign(s, { phase: 'drop', took: { u: t.u, from }, since: now })
  return true
}

function doDrop(s: OkeyState, u: number, finish: boolean, now: number): boolean {
  const p = s.seats[s.turn], t = p.hand.find((x) => x.u === u)
  if (!t) return false
  const rest = p.hand.filter((x) => x !== t)
  if (finish) {
    if (!isFinished(rest, s.sign!)) return false
    const pairs = !isGroups(rest, s.sign!), okey = isOkey(t, s.sign!)
    p.hand = rest
    score(s, { seat: s.turn, pairs, okey, cost: 2 * (pairs ? 2 : 1) * (okey ? 2 : 1), groups: arrange(rest, s.sign!, pairs), last: t }, now)
    return true
  }
  p.hand = rest
  p.thrown.push(t)
  p.begun = true
  if (!s.pile.length) score(s, { seat: -1, pairs: false, okey: false, cost: 0, groups: [], last: null }, now)
  else Object.assign(s, { phase: 'draw', turn: (s.turn + 1) % SEATS, took: null, since: now })
  return true
}

function score(s: OkeyState, result: Result, now: number) {
  if (result.seat >= 0) s.seats.forEach((p, i) => i !== result.seat && (p.points -= result.cost))
  Object.assign(s, { phase: 'score', result, since: now })
}

/** the indicator's twin in the hand, before the first throw */
export const canShow = (p: { hand: Tile[]; begun: boolean; shown: boolean }, sign: Tile | null) => !!sign && !p.begun && !p.shown && p.hand.some((t) => t.c === sign.c && t.n === sign.n)
function doShow(s: OkeyState, i: number): boolean {
  const p = s.seats[i]
  if (s.turn !== i || (s.phase !== 'draw' && s.phase !== 'drop') || !canShow(p, s.sign)) return false
  p.shown = true
  s.seats.forEach((q) => q !== p && q.points--)
  return true
}

function finishGame(s: OkeyState, now: number) {
  const people = s.seats.filter((p) => !p.bot), here = people.filter((p) => !p.away)
  const top = Math.max(...here.map((p) => p.points)), takers = here.filter((p) => p.points === top)
  if (!s.fun) {
    if (takers.length) s.payouts = Object.fromEntries(takers.map((p, i) => [p.pid, Math.floor(s.pot / takers.length) + (i < s.pot % takers.length ? 1 : 0)]))
    s.history = [...s.history, { round: s.round, puts: Object.fromEntries(people.map((p) => [p.pid, s.stake])), won: s.payouts }].slice(-8)
  }
  Object.assign(s, { phase: 'end', since: now })
}

/** take the thrown tile? Only when it finishes the hand or completes something */
function wantsLeft(s: OkeyState): boolean {
  const p = s.seats[s.turn], t = s.seats[prev(s.turn)].thrown.at(-1)
  if (!t) return false
  const b = bestDrop([...p.hand, t], s.sign!)
  return b.finish || (b.u !== t.u && b.v - worth(p.hand, s.sign!) >= 7)
}

/** the game clock */
export function tick(s: OkeyState, now: number): boolean {
  const age = now - s.since, p = s.seats[s.turn]
  if (s.phase === 'draw') {
    if (age < (auto(p) ? BOT_DRAW_MS : DRAW_MS)) return false
    if (auto(p)) doShow(s, s.turn)
    return doDraw(s, auto(p) && wantsLeft(s) ? 'left' : 'pile', now)
  }
  if (s.phase === 'drop') {
    if (age < (auto(p) ? BOT_DROP_MS : DROP_MS)) return false
    if (auto(p)) doShow(s, s.turn)
    const b = bestDrop(p.hand, s.sign!)
    return doDrop(s, b.u, b.finish && auto(p), now)
  }
  if (s.phase === 'score') {
    if (age < SCORE_MS) return false
    if (s.seats.some((x) => x.points <= 0)) finishGame(s, now)
    else {
      s.first = (s.first + 1) % SEATS
      deal(s, now)
    }
    return true
  }
  return false
}

/** apply what a person did. Returns true when the state changed (false = not allowed). */
export function act(s: OkeyState, pid: string, action: Action, hostPid: string, now: number): boolean {
  const i = s.seats.findIndex((x) => x.pid === pid && !x.bot), p = s.seats[i]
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
      Object.assign(s, { stake, fun: !!action.fun })
      for (const x of s.seats) x.inn = false // something else: everyone says yes again
      return true
    }
    case 'from':
      if (s.phase !== 'lobby' || pid !== hostPid || ![10, 20].includes(action.value) || action.value === s.from) return false
      s.from = action.value
      for (const x of s.seats) x.inn = false
      return true
    case 'draw':
      return s.phase === 'draw' && mine && (action.from === 'pile' || action.from === 'left') && doDraw(s, action.from, now)
    case 'drop':
    case 'finish':
      return s.phase === 'drop' && mine && doDrop(s, action.u, action.a === 'finish', now)
    case 'show':
      return doShow(s, i)
    case 'again':
      if (s.phase !== 'end') return false
      s.seats = s.seats.filter((x) => !x.bot && !x.away).map((x) => newSeat(x.pid, x.name))
      Object.assign(s, { phase: 'lobby', round: '', pot: 0, payouts: {}, turn: 0, pile: [], sign: null, took: null, result: null, since: now })
      return true
  }
  return false
}

// ---------------------------------------------------------------- what one player may see

export type SeatView = Omit<Seat, 'hand' | 'thrown' | 'begun'> & { tiles: number; top: Tile | null }
export type OkeyView = Omit<OkeyState, 'since' | 'seats' | 'pile' | 'took'> & {
  seats: SeatView[]
  /** tiles left in the pile */
  left: number
  hand: Tile[]
  /** the tile I took in this turn (-1 = none) */
  fresh: number
  canShow: boolean
  age: number
  me: number
}
export function viewFor(s: OkeyState, pid: string, now: number): OkeyView {
  const { since, seats, pile, took, ...rest } = s
  const me = seats.findIndex((p) => p.pid === pid && !p.bot), mine = seats[me]
  return {
    ...rest,
    seats: seats.map(({ hand, thrown, begun: _b, ...p }) => ({ ...p, tiles: hand.length, top: thrown.at(-1) ?? null })),
    left: pile.length,
    hand: mine?.hand ?? [],
    fresh: me >= 0 && me === s.turn && took ? took.u : -1,
    canShow: me >= 0 && me === s.turn && (s.phase === 'draw' || s.phase === 'drop') && canShow(mine, s.sign),
    age: Math.max(0, now - since),
    me,
  }
}

const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
const isTile = (t: any): t is Tile => !!t && int(t.u, 0, 105) && int(t.c, 0, 4) && int(t.n, 0, 13) && (t.c === 4) === (t.n === 0)
export function isView(v: any): v is OkeyView {
  if (!v || typeof v !== 'object' || !Array.isArray(v.seats) || v.seats.length > SEATS) return false
  if (!['lobby', 'draw', 'drop', 'score', 'end'].includes(v.phase) || typeof v.round !== 'string') return false
  if (!v.seats.every((p: any) => p && typeof p.pid === 'string' && typeof p.name === 'string' && int(p.points, -99, 99) && int(p.tiles, 0, 15) && (p.top === null || isTile(p.top)))) return false
  if (!int(v.me, -1, v.seats.length - 1) || !int(v.stake, 1, STAKE_MAX) || !int(v.left, 0, 106) || !v.payouts || typeof v.payouts !== 'object') return false
  if (!Array.isArray(v.hand) || v.hand.length > 15 || !v.hand.every(isTile)) return false
  if (running(v.phase) && (!v.seats[v.turn] || !isTile(v.sign) || v.sign.c === 4)) return false
  const r = v.result
  if (v.phase === 'score' && !r) return false
  if (r && !(int(r.seat, -1, v.seats.length - 1) && Array.isArray(r.groups) && r.groups.length <= 15 && r.groups.every((g: any) => Array.isArray(g) && g.length <= 15 && g.every(isTile)) && (r.last === null || isTile(r.last)))) return false
  return Array.isArray(v.history) && v.history.length <= 8 && v.history.every((h: any) => h && typeof h.round === 'string' && h.puts && h.won)
}
