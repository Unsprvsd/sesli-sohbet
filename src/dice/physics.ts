// DICE — how they fly, bounce and stop (no screen, no network).
// The numbers are chosen BEFORE the throw (rollValues). The throw is simulated once with real
// cube physics, then the numbers are "printed" on each cube so that the chosen one is on top
// when it stops. So everyone who gets the same Throw sees the same numbers, and the way you
// shake or throw can never change the result.
// Units: a die is 1 wide; y = up, z = towards the viewer. The tray is TRAY.w x TRAY.d, its middle = 0.

export type V3 = [number, number, number]
export type Quat = [number, number, number, number]

// (a bigger tray = smaller dice on the screen: the tray always fills its place. The user wanted
// the dice 25 % smaller than in the first 10 x 6 tray)
export const TRAY = { w: 13.33, d: 8 }
export const MAX_DICE = 6

/** everything needed to show the same throw anywhere */
export type Throw = {
  seed: number
  values: number[]
  /** 0..1 how hard */
  power: number
  /** where the hand is, and the direction of the throw (x, z) */
  x: number
  z: number
  dx: number
  dz: number
}

export type Pose = { p: V3; q: Quat }
/** poses[die][frame]; hits = knocks on the table (for sparks / sound) */
export type Track = { dt: number; frames: number; poses: Pose[][]; hits: { t: number; x: number; z: number; force: number; on: 'table' | 'wall' | 'die' }[]; tries: number }

export const PHYS = { gravity: 42, bounce: 0.42, friction: 0.38, speed: 1 }

/** fair numbers 1..6 from the browser's secure random source */
export function rollValues(count: number): number[] {
  const out: number[] = []
  const b = new Uint8Array(1)
  while (out.length < count) {
    crypto.getRandomValues(b)
    if (b[0] < 252) out.push((b[0] % 6) + 1) // 252 = 42 x 6: every number equally likely
  }
  return out
}

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------------------------------------------------------------- small vector helpers

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const qmul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
const qnorm = (q: Quat): Quat => {
  const l = Math.hypot(...q) || 1
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}
export function rotate(q: Quat, v: V3): V3 {
  const u: V3 = [q[0], q[1], q[2]]
  const a = cross(u, v)
  const b = cross(u, a)
  return [v[0] + 2 * (q[3] * a[0] + b[0]), v[1] + 2 * (q[3] * a[1] + b[1]), v[2] + 2 * (q[3] * a[2] + b[2])]
}
export function mixQuat(a: Quat, b: Quat, t: number): Quat {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1
  return qnorm([0, 1, 2, 3].map((i) => a[i] * (1 - t) + b[i] * s * t) as Quat)
}
export function randomQuat(r: () => number): Quat {
  const a = Math.sqrt(1 - r()), b = r() * 2 * Math.PI, c = r() * 2 * Math.PI, d = Math.sqrt(1 - a * a)
  return [a * Math.sin(b), a * Math.cos(b), d * Math.sin(c), d * Math.cos(c)]
}

/** which side each number is printed on (opposite sides make 7) */
export const SIDES: { n: number; dir: V3 }[] = [
  { n: 1, dir: [0, 1, 0] }, { n: 6, dir: [0, -1, 0] }, { n: 2, dir: [0, 0, 1] },
  { n: 5, dir: [0, 0, -1] }, { n: 3, dir: [1, 0, 0] }, { n: 4, dir: [-1, 0, 0] },
]
export const topNumber = (q: Quat) => SIDES.reduce((a, b) => (rotate(q, b.dir)[1] > rotate(q, a.dir)[1] ? b : a)).n

/** the 24 ways to turn a cube onto itself */
const TURNS: Quat[] = (() => {
  const h = Math.SQRT1_2
  const list: Quat[] = [[0, 0, 0, 1]]
  for (let i = 0; i < list.length; i++) {
    for (const g of [[h, 0, 0, h], [0, h, 0, h]] as Quat[]) {
      const q = qnorm(qmul(g, list[i]))
      if (!list.some((o) => Math.abs(o[0] * q[0] + o[1] * q[1] + o[2] * q[2] + o[3] * q[3]) > 0.999)) list.push(q)
    }
  }
  return list
})()

const CORNERS: V3[] = [-0.5, 0.5].flatMap((x) => [-0.5, 0.5].flatMap((y) => [-0.5, 0.5].map((z) => [x, y, z] as V3)))
/** closest distance of two dice middles: two cubes can never cut into each other */
const APART = Math.SQRT2
const STEP = 1 / 240
const KEEP = 2 // every 2nd step becomes a frame (120 per second)

/** rest = steps in a row almost still; from SLEEP on the die lies still until another die hits it */
type Body = { p: V3; v: V3; w: V3; q: Quat; rest: number }
const SLEEP = 14

/** the dice lie in a ring around the hand, just not touching */
export const handRing = (n: number) => (n < 2 ? 0 : 1.44 / (2 * Math.sin(Math.PI / n)))
export const handSpot = (i: number, n: number): V3 => [Math.cos((i / n) * 2 * Math.PI) * handRing(n), 0, Math.sin((i / n) * 2 * Math.PI) * handRing(n)]
/** the hand stays inside the tray */
export function clampHand(x: number, z: number, n: number): [number, number] {
  const m = handRing(n) + 0.9
  const lim = (v: number, half: number) => Math.max(-half + m, Math.min(half - m, v))
  return [lim(x, TRAY.w / 2), lim(z, TRAY.d / 2)]
}

export const HAND_Y = 2.6

function simulate(t: Throw, seed: number): Omit<Track, 'tries'> | null {
  const r = rng(seed)
  const n = Math.min(MAX_DICE, t.values.length)
  const len = Math.hypot(t.dx, t.dz) || 1
  const speed = (7 + 11 * Math.max(0, Math.min(1, t.power))) * PHYS.speed
  const [hx, hz] = clampHand(t.x, t.z, n)
  const B: Body[] = Array.from({ length: n }, (_, i) => {
    const s = handSpot(i, n)
    const k = speed * (0.85 + 0.3 * r())
    return {
      p: [hx + s[0], HAND_Y + s[1], hz + s[2]],
      v: [(t.dx / len) * k + (r() - 0.5) * 4, -2 + r() * 3, (t.dz / len) * k + (r() - 0.5) * 4],
      w: [(r() - 0.5) * 14 + (t.dz / len) * k, (r() - 0.5) * 16, (r() - 0.5) * 14 - (t.dx / len) * k],
      q: randomQuat(r),
      rest: 0,
    }
  })
  const planes: { n: V3; d: number }[] = [
    { n: [0, 1, 0], d: 0 }, { n: [1, 0, 0], d: -TRAY.w / 2 }, { n: [-1, 0, 0], d: -TRAY.w / 2 }, { n: [0, 0, 1], d: -TRAY.d / 2 }, { n: [0, 0, -1], d: -TRAY.d / 2 },
  ]
  const poses: Pose[][] = B.map(() => [])
  const hits: Track['hits'] = []
  for (let step = 0; step < 240 * 6; step++) {
    if (step % KEEP === 0) B.forEach((b, i) => poses[i].push({ p: [...b.p], q: [...b.q] }))
    for (const b of B) {
      if (b.rest >= SLEEP) continue
      b.v[1] -= PHYS.gravity * STEP
      const air = 1 - 0.25 * STEP
      for (let k = 0; k < 3; k++) {
        b.v[k] *= air
        b.w[k] *= 1 - 0.6 * STEP
      }
    }
    // die against die: round contact, so they push each other away and never lie on top
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = B[i], b = B[j]
      const d: V3 = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]]
      const l = Math.hypot(...d) || 1e-6
      if (l >= APART) continue
      const m: V3 = [d[0] / l, d[1] / l, d[2] / l]
      const vn = (b.v[0] - a.v[0]) * m[0] + (b.v[1] - a.v[1]) * m[1] + (b.v[2] - a.v[2]) * m[2]
      if (vn < -0.2) {
        a.rest = b.rest = 0
        if (vn < -1.5) hits.push({ t: step * STEP, x: (a.p[0] + b.p[0]) / 2, z: (a.p[2] + b.p[2]) / 2, force: -vn, on: 'die' })
        const imp = -(1 + 0.5) * vn * 0.5
        for (let k = 0; k < 3; k++) {
          a.v[k] -= m[k] * imp
          b.v[k] += m[k] * imp
          a.w[k] += (r() - 0.5) * imp * 1.5
          b.w[k] += (r() - 0.5) * imp * 1.5
        }
      }
      for (let k = 0; k < 3; k++) {
        a.p[k] -= m[k] * (APART - l) * 0.3
        b.p[k] += m[k] * (APART - l) * 0.3
      }
    }
    for (const b of B) {
      if (b.rest >= SLEEP) continue
      let knock = 0
      let on: 'table' | 'wall' = 'table'
      let kx = 0, kz = 0
      const arms = CORNERS.map((c) => rotate(b.q, c))
      for (const pl of planes) {
        const wall = pl.n[1] === 0
        let deep = 0
        for (let it = 0; it < 3; it++) for (const a of arms) {
          const pen = pl.d - (dot(b.p, pl.n) + dot(a, pl.n))
          if (pen <= 0) continue
          deep = Math.max(deep, pen)
          const wa = cross(b.w, a)
          const v: V3 = [b.v[0] + wa[0], b.v[1] + wa[1], b.v[2] + wa[2]]
          const vn = dot(v, pl.n)
          if (vn >= 0) continue
          const push = (dir: V3, amount: number) => {
            const tq = cross(a, dir)
            for (let k = 0; k < 3; k++) {
              b.v[k] += dir[k] * amount
              b.w[k] += tq[k] * amount * 6 // cube of mass 1, side 1: inertia 1/6 on every axis
            }
          }
          const soft = (dir: V3) => {
            const tq = cross(a, dir)
            return 1 + 6 * dot(tq, tq)
          }
          const j = (-(1 + (vn < -1.6 ? PHYS.bounce : 0)) * vn) / soft(pl.n)
          push(pl.n, j)
          if (!it && -vn > knock) {
            knock = -vn
            on = wall ? 'wall' : 'table'
            kx = b.p[0] + a[0]
            kz = b.p[2] + a[2]
          }
          const tv: V3 = [v[0] - vn * pl.n[0], v[1] - vn * pl.n[1], v[2] - vn * pl.n[2]]
          const tl = Math.hypot(...tv)
          if (tl > 1e-6) {
            const dir: V3 = [-tv[0] / tl, -tv[1] / tl, -tv[2] / tl]
            push(dir, Math.min((wall ? 0.05 : PHYS.friction) * j, tl / soft(dir)))
          }
        }
        for (let k = 0; k < 3; k++) b.p[k] += pl.n[k] * deep * 0.5
      }
      if (knock > 1.2) hits.push({ t: step * STEP, x: kx, z: kz, force: knock, on })
    }
    for (const b of B) {
      if (b.rest >= SLEEP) continue
      const flat = Math.max(...SIDES.map((s) => rotate(b.q, s.dir)[1]))
      const slow = Math.hypot(...b.v) + Math.hypot(...b.w)
      // almost at rest: the last wobble dies out
      if (slow < 1.2 && b.p[1] < 0.75) for (let k = 0; k < 3; k++) {
        b.v[k] *= 0.97
        b.w[k] *= flat > 0.995 ? 0.94 : 0.995
      }
      b.rest = slow < 0.7 && flat > 0.9985 && b.p[1] < 0.53 ? b.rest + 1 : 0
      if (b.rest >= SLEEP) {
        b.v = [0, 0, 0]
        b.w = [0, 0, 0]
        continue
      }
      for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * STEP
      const dq = qmul([b.w[0], b.w[1], b.w[2], 0], b.q)
      b.q = qnorm([0, 1, 2, 3].map((k) => b.q[k] + dq[k] * 0.5 * STEP) as Quat)
    }
    if (step % KEEP === 0 && B.every((b) => b.rest >= SLEEP)) return { dt: STEP * KEEP, frames: poses[0].length, poses, hits }
  }
  return null // still moving after 6 s (stuck on an edge): another try
}

/** the whole flight of a throw */
export function throwTrack(t: Throw): Track {
  for (let tries = 0; tries < 30; tries++) {
    const seed = (t.seed + tries * 7919) >>> 0
    const s = simulate(t, seed)
    if (!s) continue
    const r = rng(seed ^ 0x5bd1e995)
    s.poses.forEach((list, i) => {
      const end = list[list.length - 1]
      // the side of the bare cube that ended on top gets the chosen number
      const up = SIDES.reduce((a, b) => (rotate(end.q, b.dir)[1] > rotate(end.q, a.dir)[1] ? b : a)).dir
      const from = SIDES.find((x) => x.n === t.values[i])!.dir
      const fit = TURNS.filter((q) => dot(rotate(q, from), up) > 0.99)
      const turn = fit[Math.floor(r() * fit.length)]
      // the last hair of tilt / height goes away softly during the last 0.25 s
      const y = rotate(end.q, up)
      const fix = qnorm([-y[2], 0, y[0], 1 + y[1]])
      const n = Math.min(list.length - 1, Math.round(0.25 / s.dt))
      list.forEach((pose, k) => {
        const a = Math.max(0, (k - (list.length - 1 - n)) / n)
        const e = a * a * (3 - 2 * a)
        if (e > 0) {
          pose.q = qnorm(qmul(mixQuat([0, 0, 0, 1], fix, e), pose.q))
          pose.p[1] += (0.5 - pose.p[1]) * e
        }
        pose.q = qnorm(qmul(pose.q, turn))
      })
    })
    return { ...s, tries }
  }
  throw new Error('dice: no throw came to rest')
}

export function poseAt(track: Track, die: number, time: number): Pose {
  const list = track.poses[die]
  const f = Math.max(0, Math.min(list.length - 1, time / track.dt))
  const i = Math.floor(f), a = list[i], b = list[Math.min(list.length - 1, i + 1)], k = f - i
  return { p: [0, 1, 2].map((m) => a.p[m] + (b.p[m] - a.p[m]) * k) as V3, q: mixQuat(a.q, b.q, k) }
}
