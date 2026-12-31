// TOMBALA — the rules (no network, no screen). The table's HOST browser keeps the state and
// draws the numbers (useTable.ts).
//
// 1..90 in a bag. A card = 3 rows x 9 columns, 5 numbers in every row (column 1 = 1-9,
// column 2 = 10-19 ... column 9 = 80-90). Everybody buys 1-3 cards; the opener sets the price.
// A number is drawn every few seconds, or earlier: as soon as everybody pressed "check".
// Every card costs the entry fee (it goes to the house). The house pays 10 x the fee of one card,
// however many people play: 2 x for the first full row (1st çinko), 3 x for two full rows on one
// card (2nd çinko), 5 x for a full card (tombala, the end). A prize stays open until the next number is drawn, so
// everybody who has it by then shares it: a quick finger or "auto" is no advantage.
// Every player chooses before the game (fixed while it runs): mark by hand, or "auto" (the
// computer marks, and calls what the player did not call before the next number).

export const TM_MAX_PLAYERS = 6
export const MAX_CARDS = 3
export const PRICE_MAX = 500
export const NUMBERS = 90
export const ROWS = 3
export const COLS = 9
/** a new number after this long ... */
export const DRAW_MS = 5000
/** ... or, when everybody pressed "check", at least this long after the last one */
export const MIN_MS = 1200
/** time to look at the cards before the first number */
export const START_MS = 5000
/** somebody called a prize: the others have at least this long to call it too */
export const CALL_MS = 3500
/** the house pays this many times the price of ONE card */
export const PRIZE_TIMES = 10
/** parts of it (%); the last one gets what is left */
export const PRIZES = [20, 30, 50]

/** 27 fields, row by row; 0 = empty */
export type Card = number[]
export type Seat = {
  pid: string
  name: string
  /** left during the game: the computer marks for them */
  away: boolean
  inn: boolean
  /** how many cards they buy */
  want: number
  auto: boolean
  /** pressed "check": the next number may come */
  ready: boolean
  cards: Card[]
  /** marked numbers of each card */
  marks: number[][]
}
export type Prize = { by: string[]; closed: boolean }
export type Phase = 'lobby' | 'play' | 'end'
export type Done = { round: string; puts: Record<string, number>; won: Record<string, number> }
export type TombalaState = {
  phase: Phase
  round: string
  price: number
  fun: boolean
  /** all prizes together (0 = for fun) */
  pot: number
  seats: Seat[]
  /** still in the bag, in the order they will come (never sent to anybody) */
  bag: number[]
  drawn: number[]
  prizes: Prize[]
  payouts: Record<string, number>
  history: Done[]
  /** when the last number (or call) came / when the next one comes */
  since: number
  due: number
}
export type Action =
  | { a: 'in'; value: boolean }
  | { a: 'want'; cards: number }
  | { a: 'price'; price: number; fun: boolean }
  | { a: 'auto'; value: boolean }
  | { a: 'mark'; card: number; n: number }
  | { a: 'call' }
  /** `at` = how many numbers were out when it was pressed (a late one must not count for the next) */
  | { a: 'check'; at: number }
  | { a: 'again' }

const noPrizes = (): Prize[] => PRIZES.map(() => ({ by: [], closed: false }))
export const emptyState = (): TombalaState => ({
  phase: 'lobby', round: '', price: 5, fun: false, pot: 0, seats: [], bag: [], drawn: [], prizes: noPrizes(), payouts: {}, history: [], since: 0, due: 0,
})
export const running = (p: string) => p === 'play'

/** a whole number 0 .. n-1, every one equally likely */
function pick(n: number): number {
  const b = new Uint32Array(1), top = Math.floor(2 ** 32 / n) * n
  do crypto.getRandomValues(b)
  while (b[0] >= top)
  return b[0] % n
}
function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = pick(i + 1)
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
/** the numbers that belong in a column */
export const columnOf = (c: number) => range(c ? c * 10 : 1, c === COLS - 1 ? NUMBERS : c * 10 + 9)

/** a new card: 5 numbers in every row, 1-3 in every column, growing downwards */
export function makeCard(): Card {
  const count = Array(COLS).fill(1)
  for (let more = ROWS * 5 - COLS; more; ) {
    const c = pick(COLS)
    if (count[c] < ROWS) {
      count[c]++
      more--
    }
  }
  const card: Card = Array(ROWS * COLS).fill(0), room = Array(ROWS).fill(5)
  // full columns first, always into the rows with the most room: this always works out
  for (const c of shuffle(range(0, COLS - 1)).sort((a, b) => count[b] - count[a])) {
    const rows = shuffle(range(0, ROWS - 1)).sort((a, b) => room[b] - room[a]).slice(0, count[c]).sort()
    const nums = shuffle(columnOf(c)).slice(0, count[c]).sort((a, b) => a - b)
    rows.forEach((r, i) => {
      room[r]--
      card[r * COLS + c] = nums[i]
    })
  }
  return card
}

export const rowOf = (card: Card, r: number) => card.slice(r * COLS, (r + 1) * COLS).filter(Boolean)
/** full rows on one card */
export const fullRows = (card: Card, marks: number[]) => range(0, ROWS - 1).filter((r) => rowOf(card, r).every((n) => marks.includes(n))).length
/** the most full rows a player has on one card */
const bestRows = (p: Seat) => Math.max(0, ...p.cards.map((c, i) => fullRows(c, p.marks[i])))

const newId = () => Math.floor(Math.random() * 1e12).toString(36) + Math.floor(Math.random() * 1e12).toString(36)
const newSeat = (pid: string, name: string, want = 1, auto = false): Seat => ({ pid, name, away: false, inn: false, want, auto, ready: false, cards: [], marks: [] })
const byItself = (p: Seat) => p.auto || p.away

export function setSeats(s: TombalaState, people: { pid: string; name: string }[], now: number): boolean {
  let changed = false
  for (const p of [...s.seats]) {
    const here = people.find((x) => x.pid === p.pid)
    if (!here && s.phase === 'lobby') {
      s.seats = s.seats.filter((x) => x !== p)
      changed = true
    } else if (p.away !== !here || (here && here.name !== p.name)) {
      p.away = !here
      if (here) p.name = here.name
      changed = true
    }
  }
  if (s.phase !== 'lobby') return changed
  for (const p of people) {
    if (s.seats.length >= TM_MAX_PLAYERS) break
    if (s.seats.some((x) => x.pid === p.pid)) continue
    s.seats.push(newSeat(p.pid, p.name))
    changed = true
  }
  if (changed) maybeStart(s, now)
  return changed
}

function maybeStart(s: TombalaState, now: number) {
  // (alone only for fun: with points you would always win)
  if (s.phase !== 'lobby' || s.seats.length < (s.fun ? 1 : 2) || !s.seats.every((p) => p.inn)) return
  for (const p of s.seats) Object.assign(p, { ready: false, cards: range(1, p.want).map(makeCard), marks: range(1, p.want).map(() => []) })
  s.pot = s.fun ? 0 : s.price * PRIZE_TIMES
  Object.assign(s, { phase: 'play', round: newId(), bag: shuffle(range(1, NUMBERS)), drawn: [], prizes: noPrizes(), payouts: {}, since: now, due: now + START_MS })
}

/** mark everything that is out */
function markAll(s: TombalaState, p: Seat) {
  p.marks = p.cards.map((c) => c.filter((n) => n && s.drawn.includes(n)))
}
/** call every open prize this player has. False = nothing to call */
function call(s: TombalaState, p: Seat, now: number): boolean {
  const rows = bestRows(p)
  let any = false
  s.prizes.forEach((z, k) => {
    if (z.closed || rows <= k || z.by.includes(p.pid)) return
    z.by.push(p.pid)
    any = true
  })
  if (any) {
    p.ready = true
    s.since = now // (MIN_MS counts from here: the call is seen even when everybody is ready)
    s.due = Math.max(s.due, now + CALL_MS)
  }
  return any
}
function play(s: TombalaState, p: Seat, now: number) {
  markAll(s, p)
  call(s, p, now)
}

/** who the next number waits for: those who play by hand; if nobody does, everybody */
const waitedFor = (s: TombalaState) => {
  const hand = s.seats.filter((p) => !byItself(p))
  return hand.length ? hand : s.seats.filter((p) => !p.away)
}

function finish(s: TombalaState, now: number) {
  if (!s.fun) {
    let left = s.pot
    const pay: Record<string, number> = {}
    s.prizes.forEach((z, k) => {
      const part = k === PRIZES.length - 1 ? left : Math.floor((s.pot * PRIZES[k]) / 100)
      left -= part
      const share = Math.floor(part / z.by.length)
      z.by.forEach((pid, i) => (pay[pid] = (pay[pid] ?? 0) + share + (i < part % z.by.length ? 1 : 0)))
    })
    s.payouts = Object.fromEntries(Object.entries(pay).filter(([, v]) => v > 0))
    s.history = [...s.history, { round: s.round, puts: Object.fromEntries(s.seats.map((p) => [p.pid, p.cards.length * s.price])), won: s.payouts }].slice(-8)
  }
  Object.assign(s, { phase: 'end', since: now, due: now })
}

export function tick(s: TombalaState, now: number): boolean {
  if (s.phase !== 'play') return false
  const wait = waitedFor(s), early = wait.length > 0 && wait.every((p) => p.ready) && now - s.since >= MIN_MS
  if (now < s.due && !early) return false
  // auto: they had time to call it themselves, now the computer does (and everybody sees it)
  if (s.seats.filter((p) => byItself(p) && call(s, p, now)).length) return true
  // the bag is empty and somebody slept: the computer calls for everybody
  if (!s.bag.length) for (const p of s.seats) play(s, p, now)
  for (const z of s.prizes) if (z.by.length) z.closed = true
  if (s.prizes[PRIZES.length - 1].closed) {
    // (a prize nobody called goes to those who have the full card: they called it as well)
    finish(s, now)
    return true
  }
  s.drawn.push(s.bag.shift()!)
  Object.assign(s, { since: now, due: now + DRAW_MS })
  for (const p of s.seats) {
    p.ready = false
    if (byItself(p)) markAll(s, p)
  }
  return true
}

export function act(s: TombalaState, pid: string, action: Action, hostPid: string, now: number): boolean {
  const p = s.seats.find((x) => x.pid === pid)
  if (!p) return false
  const lobby = s.phase === 'lobby', playing = s.phase === 'play'
  switch (action.a) {
    case 'in':
      if (!lobby || p.inn === !!action.value) return false
      p.inn = !!action.value
      maybeStart(s, now)
      return true
    case 'want': {
      const n = Math.max(1, Math.min(MAX_CARDS, Math.floor(Number(action.cards) || 1)))
      if (!lobby || p.want === n) return false
      p.want = n
      p.inn = false // another price for me: say yes again
      return true
    }
    case 'price': {
      const price = Math.max(1, Math.min(PRICE_MAX, Math.floor(Number(action.price) || 1)))
      if (!lobby || pid !== hostPid || (price === s.price && s.fun === !!action.fun)) return false
      s.price = price
      s.fun = !!action.fun
      for (const x of s.seats) x.inn = false
      return true
    }
    case 'auto':
      // chosen before the game, fixed once it runs
      if (!lobby || p.auto === !!action.value) return false
      p.auto = !!action.value
      return true
    case 'mark': {
      const marks = p.marks[action.card]
      if (!playing || !marks || !p.cards[action.card].includes(action.n) || !s.drawn.includes(action.n) || marks.includes(action.n)) return false
      marks.push(action.n)
      return true
    }
    case 'call':
      return playing && call(s, p, now)
    case 'check':
      if (!playing || p.ready || action.at !== s.drawn.length) return false
      p.ready = true
      return true
    case 'again':
      if (s.phase !== 'end') return false
      s.seats = s.seats.filter((x) => !x.away).map((x) => newSeat(x.pid, x.name, x.want, x.auto))
      Object.assign(s, { phase: 'lobby', round: '', pot: 0, bag: [], drawn: [], prizes: noPrizes(), payouts: {}, since: now, due: now })
      return true
  }
  return false
}

/** another player as everybody sees them (their cards stay in the host's browser) */
export type Person = Omit<Seat, 'cards' | 'marks'> & {
  cards: number
  /** the most full rows on one card */
  rows: number
  /** numbers missing on their best card */
  left: number
}
export type TombalaView = Omit<TombalaState, 'seats' | 'bag' | 'since' | 'due'> & {
  people: Person[]
  me: number
  cards: Card[]
  marks: number[][]
  /** time since the last number / until the next one (ms) */
  age: number
  next: number
}
export function viewFor(s: TombalaState, pid: string, now: number): TombalaView {
  const { seats, bag: _bag, since, due, ...rest } = s
  const me = seats.findIndex((p) => p.pid === pid)
  return {
    ...rest,
    people: seats.map(({ cards, marks, ...p }) => ({ ...p, cards: cards.length, rows: bestRows({ ...p, cards, marks }), left: Math.min(ROWS * 5, ...marks.map((m) => ROWS * 5 - m.length)) })),
    me,
    cards: seats[me]?.cards ?? [],
    marks: seats[me]?.marks ?? [],
    age: Math.max(0, now - since),
    next: Math.max(0, due - now),
  }
}

const int = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
const nums = (v: unknown, most: number, lo = 1) => Array.isArray(v) && v.length <= most && v.every((n) => int(n, lo, NUMBERS))
export function isView(v: any): v is TombalaView {
  return (
    !!v && typeof v === 'object' && ['lobby', 'play', 'end'].includes(v.phase) && typeof v.round === 'string' && int(v.price, 1, PRICE_MAX) && int(v.pot, 0, PRICE_MAX * PRIZE_TIMES) &&
    Array.isArray(v.people) && v.people.length <= TM_MAX_PLAYERS &&
    v.people.every((p: any) => p && typeof p.pid === 'string' && typeof p.name === 'string' && int(p.want, 1, MAX_CARDS) && int(p.cards, 0, MAX_CARDS) && int(p.rows, 0, ROWS) && int(p.left, 0, ROWS * 5)) &&
    int(v.me, -1, v.people.length - 1) && nums(v.drawn, NUMBERS) &&
    Array.isArray(v.cards) && v.cards.length <= MAX_CARDS && v.cards.every((c: unknown) => nums(c, ROWS * COLS, 0) && (c as Card).length === ROWS * COLS) &&
    Array.isArray(v.marks) && v.marks.length === v.cards.length && v.marks.every((m: unknown) => nums(m, ROWS * 5)) &&
    Array.isArray(v.prizes) && v.prizes.length === PRIZES.length && v.prizes.every((z: any) => z && Array.isArray(z.by) && z.by.every((x: unknown) => typeof x === 'string')) &&
    !!v.payouts && typeof v.payouts === 'object' && Number.isFinite(v.age) && Number.isFinite(v.next) &&
    Array.isArray(v.history) && v.history.length <= 8 && v.history.every((h: any) => h && typeof h.round === 'string' && h.puts && h.won)
  )
}
