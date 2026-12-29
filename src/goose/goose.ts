// THE GOLDEN GOOSE: the rules only (no drawing, no network). Same idea as the tree (tree/tree.ts):
// shared by everyone, everything follows from its AGE. It appears by itself, very rarely.
// Time goes in steps of STEP_S: in each step it walks to its next place and waits there. An egg is
// laid exactly at the end of a step, where it stands then. So the walk never depends on who picked
// which egg, and every screen shows the goose at the same place.
import { seededRandom } from '../seagull/random'
import { CUT, type Tree } from '../tree/tree'

/** the next goose comes this long after the last one was cut: never earlier, never later (s) */
export const WAIT_S = [3600, 8 * 3600]
export const EGG_POINTS = 2
export const CUT_POINTS = 50
/** at most this many eggs lie around (then it waits until one is taken) */
export const EGGS = 5
export const STEP_S = 24
/** steps between two eggs: 2-4 minutes */
const GAP_STEPS = [5, 10]
const SLACK_S = 5
/** it stands up this long before it walks on (s) */
export const REST_S = 1.5
const MAX_WALK_S = 17
/** walking speed (parts of the middle per second) */
const SPEED = 0.03

const gap = (rnd: () => number) => GAP_STEPS[0] + Math.floor(rnd() * (GAP_STEPS[1] - GAP_STEPS[0] + 1))

/** How long until the next goose. After a cut the dead goose's id decides: the same for everyone. */
export function waitS(id: string): number {
  let h = 7
  for (const c of id) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0
  return Math.round(WAIT_S[0] + seededRandom(h)() * (WAIT_S[1] - WAIT_S[0]))
}

/** the countdown: n = geese cut so far on this server, at = local clock (ms) when the next one comes */
export type Next = { n: number; at: number }
/** What to believe when someone tells theirs: more geese cut = newer; the same = the earlier one
 *  (somebody who just came started a fresh countdown). */
export const mergeNext = (mine: Next | null, theirs: Next): Next =>
  !mine || theirs.n > mine.n || (theirs.n === mine.n && theirs.at < mine.at) ? theirs : mine

export function newGoose(id: string, seed: number, now: number): Tree {
  const rnd = seededRandom(seed ^ 0xe66)
  let step = 0
  return { id, seed, x: 0.5, born: now, ready: Array.from({ length: EGGS }, () => (step += gap(rnd)) * STEP_S) }
}

/** the egg at place k is taken: when the next one is laid (only the deciding screen asks) */
export function nextEgg(t: Tree, k: number, age: number, rnd: () => number = Math.random): number {
  const last = Math.max(age, ...t.ready.filter((_, i) => i !== k))
  return (Math.ceil(last / STEP_S) + gap(rnd)) * STEP_S
}

/** the goose may be cut at any time, an egg once it is laid */
export const canTake = (t: Tree, k: number, f: number, age: number) => k === CUT || (t.ready[k] === f && age >= f - SLACK_S)

/** where it goes in step i (0..1 of the middle; it comes in from the nearer side) */
export function placeOf(seed: number, i: number): number {
  if (i < 0) return placeOf(seed, 0) < 0.5 ? -0.12 : 1.12
  const a = (seed % 628) / 100, b = (Math.floor(seed / 628) % 628) / 100
  return 0.5 + 0.28 * Math.sin(i * 0.8 + a) + 0.14 * Math.sin(i * 1.7 + b)
}

/** where the egg with this ready age lies */
export const eggAt = (seed: number, ready: number, k: number) => placeOf(seed, Math.round(ready / STEP_S) - 1) + (k - 2) * 0.008

export type Pose = { x: number; dir: 1 | -1; walking: boolean; /** seconds it stands still by now */ still: number; step: number }
export function poseAt(seed: number, age: number): Pose {
  const step = Math.floor(age / STEP_S)
  const from = placeOf(seed, step - 1), to = placeOf(seed, step)
  const len = Math.abs(to - from)
  const rest = step ? REST_S : 0
  const T = Math.min(MAX_WALK_S, Math.max(1, len / SPEED))
  const q = Math.min(1, Math.max(0, (age - step * STEP_S - rest) / T))
  const before = placeOf(seed, step - 2)
  // it turns when it starts to walk
  const dir = q > 0 ? to - from : from - before
  return { x: from + (to - from) * q, dir: dir >= 0 ? 1 : -1, walking: q > 0 && q < 1, still: q >= 1 ? age - step * STEP_S - rest - T : 0, step }
}

/** 0..1: how much it sits (it lays an egg) */
export function sitting(t: Tree, age: number): number {
  let s = 0
  for (const at of t.ready) {
    const d = at - age
    if (d > 0 && d < 6) s = Math.max(s, Math.min(1, (6 - d) / 1.2))
    else if (d <= 0 && d > -REST_S) s = Math.max(s, 1 + d / REST_S)
  }
  return s * s * (3 - 2 * s)
}
