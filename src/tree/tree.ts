// THE TREE on the main screen: the rules only (no drawing, no network).
// One tree per server. Everything follows from its AGE (seconds since it was planted), so all
// screens show the same tree and it also grows while nobody is online.
// Ages are sent instead of clock times: a PC with a wrong clock changes nothing.
//
// Fruit: the tree has SLOTS places for fruit; a new place opens every few minutes while it grows.
// ready[k] = the age at which the fruit at place k is ripe. A picked fruit comes back at a later
// full minute, at most rateAt() fruits per minute. ready[k] only ever goes UP, so two copies of a
// tree are merged by taking the bigger number at each place.

/** price of a seed */
export const SEED_COST = 2
/** what one fruit is worth */
export const FRUIT_POINTS = 1
/** what cutting the shining tree is worth */
export const CUT_POINTS = 25
/** seconds until it is fully grown: then it shines and can be cut */
export const GROW_S = 3600
/** seconds until the first fruit */
export const FIRST_FRUIT_S = 300
/** a new fruit comes at every full minute */
export const TICK_S = 60
/** places for fruit on the grown tree */
export const SLOTS = 12
/** a fruit needs at least this long to grow back */
export const REGROW_S = 45
/** `k` of a hit / caught message that means: the tree was cut */
export const CUT = -1
/** screens may be a few seconds apart */
const SLACK_S = 5

export type Tree = {
  id: string
  /** its shape */
  seed: number
  /** where it stands, 0..1 of the middle column */
  x: number
  /** local clock (ms) when it was planted */
  born: number
  ready: number[]
  /** I planted it */
  mine?: boolean
}

/** the age at which place k gets its first fruit */
export const opensAt = (k: number) => Math.round((FIRST_FRUIT_S + ((GROW_S - FIRST_FRUIT_S) * k) / SLOTS) / TICK_S) * TICK_S

/** fruits per minute at this age: 1, later 2, then 3 */
export const rateAt = (age: number) => 1 + Math.min(2, Math.floor((age / GROW_S) * 3))

export const newTree = (id: string, seed: number, x: number, now: number): Tree => ({
  id, seed, x, born: now, ready: Array.from({ length: SLOTS }, (_, k) => opensAt(k)), mine: true,
})

export const ageOf = (t: Tree, now: number) => Math.max(0, (now - t.born) / 1000)
export const isGrown = (age: number) => age >= GROW_S
export const isRipe = (t: Tree, k: number, age: number) => age >= t.ready[k]

/** the fruit at place k is picked at `age`: when the next one is ripe there */
export function nextReady(t: Tree, k: number, age: number): number {
  let at = Math.ceil((age + REGROW_S) / TICK_S) * TICK_S
  while (t.ready.filter((r, i) => i !== k && r === at).length >= rateAt(at)) at += TICK_S
  return at
}

/** may this hit count? f = the ready age of the fruit that was clicked (so one fruit is paid once) */
export function canTake(t: Tree, k: number, f: number, age: number): boolean {
  if (k === CUT) return age >= GROW_S - SLACK_S
  return t.ready[k] === f && age >= f - SLACK_S
}

/** two copies of the same tree */
export const mergeReady = (a: number[], b: number[]) => a.map((v, k) => Math.max(v, b[k] ?? v))

/** two different trees (planted at the same moment / while apart): the older one stays */
export function keepsFirst(a: { id: string; age: number }, b: { id: string; age: number }): boolean {
  return Math.abs(a.age - b.age) > 10 ? a.age > b.age : a.id < b.id
}

/** a ready list from outside (network, storage) */
export const isReady = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length === SLOTS && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 1e9)
