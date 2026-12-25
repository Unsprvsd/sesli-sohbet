// ROULETTE — how the ball runs, drops, jumps and comes to rest (no screen, no network).
// The number is chosen BEFORE the spin (games/roulette.ts). The run of the ball is simulated once
// from a seed. All pockets have the same shape, so the wheel may be a whole number of pockets
// further without changing anything the ball does: while the ball is still up on its track the
// wheel turns a little faster or slower, until the chosen number is the one the ball falls into.
// So everybody who gets the same Spin sees the same number, whatever their wheel showed before.
// Units: the wheel's outer edge = 1. Angles in radians, clockwise on the screen.

import { WHEEL } from '../games/roulette'

export const POCKETS = WHEEL.length
export const PITCH = (Math.PI * 2) / POCKETS
/** radii: the ball's track, the diamonds, the edge of the turning part, the pockets (outer / inner / where the ball lies) */
export const R = { track: 0.93, diamond: 0.795, rotor: 0.7, pocketOut: 0.565, pocketIn: 0.42, rest: 0.485 }
export const DIAMONDS = 8

/** everything needed to show the same spin anywhere */
export type Spin = { seed: number; number: number }
export type Hit = { t: number; kind: 'diamond' | 'fret' | 'floor'; force: number }
export type Track = {
  dt: number
  frames: number
  /** the ball: angle on the table, radius, height */
  a: Float32Array
  r: Float32Array
  z: Float32Array
  /** when it leaves the track / lies in a pocket (s) */
  drop: number
  rest: number
  /** the pocket it lies in, counted from the wheel's zero mark */
  pocket: number
  hits: Hit[]
}

/** everything (wheel + ball) is shown this much faster than it is worked out (user, 2026-12-26: 25 % faster) */
const RATE = 1.25
const DT = 1 / 120
/** the wheel's own turn during a spin, from standing still to full speed (time as it is worked out) */
const SPEED = 1.5
const turnAt = (t: number) => SPEED * (t - 0.7 * (1 - Math.exp(-t / 0.7)))
/** ... in seconds on the screen */
export const wheelAt = (t: number) => turnAt(t * RATE)
export const wheelSpeed = SPEED * RATE

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
export { wrap }

const SUB = 4
const kept = new Map<number, Track>()
/** the whole run of the ball for this seed (the same on every screen) */
export function spinTrack(seed: number): Track {
  const old = kept.get(seed)
  if (old) return old
  const rand = rng(seed), h = DT / SUB
  const A: number[] = [], Rr: number[] = [], Z: number[] = [], hits: Hit[] = []
  // the ball runs against the wheel
  let a = rand() * Math.PI * 2, w = -(9.6 + rand() * 1.8), r = R.track, vr = 0, z = 0, vz = 0
  let drop = -1, rest = -1, pocket = 0, lastDiamond = -1, t = 0, calm = 0
  const gravity = 5.5, slope = 1.5, out = 0.26 // out = how strongly its speed holds it up on the slope
  const push = () => {
    A.push(a)
    Rr.push(r)
    Z.push(z)
  }
  push()
  while (t < 30 && rest < 0) {
    for (let k = 0; k < SUB && rest < 0; k++) {
      t += h
      if (drop < 0) {
        // up on the track: it rolls slower and slower, until it cannot stay up any more
        w += (0.17 + 0.034 * w * w) * h
        a += w * h
        if (w * w * R.track * out < slope * 0.98) drop = t
        continue
      }
      const wheel = (turnAt(t) - turnAt(t - h)) / h
      if (r > R.pocketOut) {
        // down the slope: gravity pulls it in, its speed holds it out
        w += (0.17 + 0.034 * w * w) * h * -Math.sign(w)
        vr += (r * w * w * out - slope) * h
        vr *= 1 - 0.5 * h
        r += vr * h
        if (r > R.track) {
          r = R.track
          vr = 0
        }
        a += w * h
        z = Math.max(0, z + vz * h)
        vz = z > 0 ? vz - gravity * h : 0
        // the diamonds throw it off its way
        if (Math.abs(r - R.diamond) < 0.022 && z < 0.05) {
          const d = Math.round((a / (Math.PI * 2)) * DIAMONDS), off = Math.abs(wrap(a - (d / DIAMONDS) * Math.PI * 2))
          if (off < 0.05 && d !== lastDiamond) {
            lastDiamond = d
            hits.push({ t, kind: 'diamond', force: Math.min(1, 0.35 + Math.abs(w) * 0.12) })
            w *= 0.45 + 0.5 * rand()
            vr = (rand() - 0.62) * 0.5
            vz = 0.35 + 0.5 * rand()
          }
        }
        // on the turning part the wheel takes it along
        if (r < R.rotor && z <= 0) w += (wheel - w) * 1.1 * h
        if (r <= R.pocketOut) {
          vz = Math.max(vz, 0.35 + rand() * 0.35)
          vr = Math.max(-0.45, Math.min(-0.15, vr))
        }
        continue
      }
      // over the pockets: seen from the turning wheel
      const before = a - turnAt(t - h)
      let v = w - wheel
      r += vr * h
      if (r < R.pocketIn + 0.025) {
        r = R.pocketIn + 0.025
        vr = Math.abs(vr) * 0.45
      }
      if (r > R.pocketOut - 0.02 && vr > 0) vr *= -0.45
      vr += (R.rest - r) * 9 * h
      vr *= 1 - 2.2 * h
      vz -= gravity * h
      z += vz * h
      if (z < 0) {
        // the floor of a pocket
        z = 0
        const f = -vz
        if (f > 0.12) hits.push({ t, kind: 'floor', force: Math.min(1, f * 0.7) })
        vz = f > 0.12 ? f * 0.42 : 0
        v *= f > 0.12 ? 0.72 : 1 - 3.5 * h
      }
      let now = before + v * h
      // the walls between the pockets (half way between two numbers)
      const from = Math.floor(before / PITCH + 0.5), to = Math.floor(now / PITCH + 0.5)
      if (from !== to && z < 0.085) {
        const speed = Math.abs(v)
        hits.push({ t, kind: 'fret', force: Math.min(1, 0.15 + speed * 0.28) })
        now = before
        if (speed > 0.9) {
          // fast enough: it jumps up, over one or more walls, or back
          vz = Math.min(1.15, 0.45 + speed * (0.14 + 0.2 * rand()))
          v *= rand() < 0.34 ? -(0.25 + 0.35 * rand()) : 0.45 + 0.35 * rand()
          z = Math.max(z, 0.086) // (over this wall)
          if (Math.sign(v) !== Math.sign(w - wheel)) z = Math.max(0.02, z - 0.06)
        } else v *= -0.45
      }
      w = wheel + v
      a = turnAt(t) + now
      // it lies: roll to the middle of the pocket
      calm = z === 0 && vz === 0 && Math.abs(v) < 0.55 ? calm + h : 0
      if (calm > 0.12) {
        pocket = Math.round((a - turnAt(t)) / PITCH)
        rest = t
      }
    }
    push()
  }
  if (rest < 0) {
    rest = t
    pocket = Math.round((a - turnAt(t)) / PITCH)
  }
  // the last bit: softly to the middle of the pocket
  const n0 = A.length, a0 = a - turnAt(t) - pocket * PITCH, r0 = r, soft = 40
  for (let k = 1; k <= soft; k++) {
    const e = (1 - k / soft) ** 2, tt = t + k * DT
    A.push(turnAt(tt) + pocket * PITCH + a0 * e)
    Rr.push(R.rest + (r0 - R.rest) * e)
    Z.push(0)
  }
  const track: Track = { dt: DT / RATE, frames: n0 + soft, a: Float32Array.from(A), r: Float32Array.from(Rr), z: Float32Array.from(Z), drop: drop / RATE, rest: rest / RATE, pocket: ((pocket % POCKETS) + POCKETS) % POCKETS, hits: hits.map((h) => ({ ...h, t: h.t / RATE })) }
  if (kept.size > 20) kept.clear()
  kept.set(seed, track)
  return track
}

/** how far the wheel has to turn extra (from the angle `now` it has at the start), so that the
 *  chosen number lies under the ball. Done while the ball is on its track. */
export function extraTurn(track: Track, number: number, now: number): number {
  return wrap((track.pocket - WHEEL.indexOf(number)) * PITCH - now)
}
/** the wheel's angle at t seconds of a spin */
export function wheelAngle(track: Track, start: number, extra: number, t: number): number {
  const k = Math.min(1, Math.max(0, t / (track.drop * 0.95)))
  return start + wheelAt(t) + extra * k * k * (3 - 2 * k)
}
/** the ball at t seconds of a spin; after the end it lies in its pocket and turns with the wheel */
export function ballAt(track: Track, t: number): { a: number; r: number; z: number } {
  const f = t / track.dt, last = track.frames - 1
  if (f >= last) return { a: wheelAt(t) + track.pocket * PITCH, r: R.rest, z: 0 }
  const i = Math.max(0, Math.floor(f)), k = f - i
  const mix = (v: Float32Array) => v[i] + (v[i + 1] - v[i]) * k
  return { a: mix(track.a), r: mix(track.r), z: mix(track.z) }
}
