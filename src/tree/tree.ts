// THE TREES on the main screen: the rules only (no drawing, no network).
// At most MAX_TREES at once per server, shared by everyone. Everything follows from its AGE (seconds since it was planted), so all
// screens show the same tree and it also grows while nobody is online.
// Ages are sent instead of clock times: a PC with a wrong clock changes nothing.
//
// Fruit: the tree has SLOTS places for fruit (so at most that many hang on it). One fruit after the
// other gets ripe, FRUIT_GAP_S (random) after the one before; a picked place joins the end of the row.
// ready[k] = the age at which the fruit at place k is ripe. ready[k] only ever goes UP, so two
// copies of a tree are merged by taking the bigger number at each place.

import { seededRandom } from '../seagull/random'

/** this many trees at once */
export const MAX_TREES = 3
/** price of a seed when 0, 1, 2 trees stand already */
const SEED_COSTS = [2, 5, 15]
export const seedCost = (trees: number) => SEED_COSTS[Math.min(trees, SEED_COSTS.length - 1)]
/** what one fruit is worth */
export const FRUIT_POINTS = 1
/** what cutting the shining tree is worth */
export const CUT_POINTS = 25
/** seconds until it is fully grown: then it shines and can be cut */
export const GROW_S = 600
/** a new fruit gets ripe this long after the one before (random, seconds) */
export const FRUIT_GAP_S = [60, 120]
/** places for fruit: at most this many on the tree */
export const SLOTS = 5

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
  /** I planted it and paid this much */
  paid?: number
}

const gap = (rnd: () => number) => FRUIT_GAP_S[0] + Math.round(rnd() * (FRUIT_GAP_S[1] - FRUIT_GAP_S[0]))

/** The ages at which the places get their first fruit (from the seed: the same for everyone).
 *  Counted back from the end: the last one is ripe exactly when the tree is grown (user). A fruit
 *  picked before that comes back after it, so a tree gives SLOTS fruits in total until then. */
export function firstReady(seed: number): number[] {
  const rnd = seededRandom(seed ^ 0x5eed)
  const ages = [GROW_S]
  while (ages.length < SLOTS) ages.unshift(ages[0] - gap(rnd))
  return ages
}

export const newTree = (id: string, seed: number, x: number, now: number, paid = 0): Tree => ({ id, seed, x, born: now, ready: firstReady(seed), paid })

export const ageOf = (t: Tree, now: number) => Math.max(0, (now - t.born) / 1000)
export const isGrown = (age: number) => age >= GROW_S
export const isRipe = (t: Tree, k: number, age: number) => age >= t.ready[k]

/** The fruit at place k is picked at `age`: when the next one is ripe there. Only the screen that
 *  decides the click calls this and sends the answer to everyone, so it may be random. */
export function nextReady(t: Tree, k: number, age: number, rnd: () => number = Math.random): number {
  const last = Math.max(age, ...t.ready.filter((_, i) => i !== k)) // the last one still on its way
  return Math.ceil(last) + gap(rnd)
}

/** may this hit count? f = the ready age of the fruit that was clicked (so one fruit is paid once) */
export function canTake(t: Tree, k: number, f: number, age: number): boolean {
  if (k === CUT) return age >= GROW_S - SLACK_S
  return t.ready[k] === f && age >= f - SLACK_S
}

/** two copies of the same tree */
export const mergeReady = (a: number[], b: number[]) => a.map((v, k) => Math.max(v, b[k] ?? v))

/** trees stand at least this far apart, and not at the very edge (0..1 of the middle) */
const APART = 0.17
const EDGE = 0.12
/** the free spot nearest to x. With MAX_TREES = 3 there always is one. */
export function freeX(x: number, others: number[]): number {
  const at = Math.max(EDGE, Math.min(1 - EDGE, x))
  const ok = (v: number) => v >= EDGE && v <= 1 - EDGE && others.every((o) => Math.abs(o - v) >= APART - 1e-6)
  const spots = [at, ...others.flatMap((o) => [o - APART, o + APART])].filter(ok)
  return spots.sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0] ?? at
}

/** too many trees (planted at the same moment / while apart): the youngest one has to go */
export function youngest<T extends { id: string; age: number }>(list: T[]): T {
  const beaten = (t: T) => list.filter((o) => o !== t && keepsFirst(o, t)).length
  return list.reduce((a, b) => (beaten(b) > beaten(a) ? b : a))
}

/** which of two trees stays: the older one (planted at about the same time: by id) */
export function keepsFirst(a: { id: string; age: number }, b: { id: string; age: number }): boolean {
  return Math.abs(a.age - b.age) > 10 ? a.age > b.age : a.id < b.id
}

/** a ready list from outside (network, storage) */
export const isReady = (v: unknown): v is number[] =>
  Array.isArray(v) && v.length === SLOTS && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 1e9)
