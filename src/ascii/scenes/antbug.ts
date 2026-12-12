// BUG V2 — the beetle of the nest (a hostile visitor), built ON the ant body: it IS an AntV2 (so the nest's walking,
// wall line, routes and drawing machinery treat it like an ant), only bigger and drawn as a beetle: two wing cases
// with a seam, a neck plate, a head with two snapping pincers, club antennae and six thick legs (the legs' feet come
// from the ant's tripod stepping). Works in the side view of the nest (`proj`) and from above (no proj).
// The arena in antfight.ts has its own flat-floor beetle; this one lives on the wall line.

import { ANTV2, AntV2, type Leg, type Proj } from './antv2'

type P2 = [number, number]
const TAU = Math.PI * 2

export class BugV2 extends AntV2 {
  /** body size x an ant's, speed x an ant's, leg length (set by whoever makes it, from the studio settings) */
  scale = 1.7
  speedMul = 0.45
  legMul = 1
  /** 0..1: the pincers snap shut (set from the fight) */
  chomp = 0
  /** 0..1: the body lunges forward when it bites (set from the fight, fades) */
  lunge = 0
  /** each leg has its own step threshold and step time (new numbers at every step): no two legs keep the same rhythm */
  private rnd = new WeakMap<Leg, { limit: number; time: number }>()

  /** An irregular gait, like a real insect's: every leg steps on its own when it is far enough from its rest place
   *  (the threshold and the step time are random per leg and per step), at most 3 legs are in the air, and a leg never
   *  lifts while its neighbour on the same side or its partner on the other side is in the air. */
  protected override stepLegs(dt: number, H: number, speedPx: number) {
    const S = ANTV2
    const L = this.L(H)
    const info = (l: Leg) => {
      let r = this.rnd.get(l)
      if (!r) { r = { limit: S.stepAt * (0.7 + 0.7 * Math.random()), time: S.stepTime * 1.8 * (0.75 + 0.6 * Math.random()) }; this.rnd.set(l, r) }
      return r
    }
    for (const leg of this.legs) {
      if (leg.t < 0) continue
      leg.t += dt / Math.max(0.05, info(leg).time)
      if (leg.t >= 1) { leg.t = -1; leg.foot = leg.to; this.rnd.delete(leg) } else {
        const k = leg.t * leg.t * (3 - 2 * leg.t)
        leg.foot = [leg.from[0] + (leg.to[0] - leg.from[0]) * k, leg.from[1] + (leg.to[1] - leg.from[1]) * k]
      }
    }
    let air = this.legs.filter((l) => l.t >= 0).length
    if (air >= 3) return
    const far = (l: Leg) => { const r = this.restFoot(l, H); return Math.hypot(l.foot[0] - r[0], l.foot[1] - r[1]) }
    const ready = this.legs.filter((l) => l.t < 0 && far(l) > info(l).limit * L).sort((p, q) => far(q) - far(p))
    for (const l of ready) {
      if (air >= 3) break
      const blocked = this.legs.some((o) => o.t >= 0 && o !== l && ((o.side === l.side && Math.abs(o.i - l.i) === 1) || (o.i === l.i && o.side !== l.side)))
      if (blocked) continue
      const r = this.restFoot(l, H)
      const ahead = speedPx * info(l).time * 0.8
      l.from = l.foot
      l.to = [r[0] + Math.cos(this.heading) * ahead + (Math.random() - 0.5) * L * 0.12, r[1] + Math.sin(this.heading) * ahead + (Math.random() - 0.5) * L * 0.12]
      l.t = 0
      air++
    }
  }

  // (the ant's size / speed multipliers: a beetle is a big slow ant for the walking code)
  override get m() {
    return { size: this.scale, gaster: 1, thorax: 1, thoraxH: 1, legs: this.legMul, speed: this.speedMul, wings: false }
  }

  override draw(h: CanvasRenderingContext2D, H: number, proj?: Proj) {
    const S = ANTV2
    const M = this.m
    const len = S.legLength * H * M.size * M.legs
    const br = S.bodySize * H * M.size
    const stepping = this.legs.some((l) => l.t >= 0)
    const bob = stepping ? S.bob * Math.sin(Math.PI * Math.max(0, ...this.legs.map((l) => l.t))) : 0
    const bz = len * (S.bodyHeight + bob)
    const tilt = S.tilt
    const pr: Proj = proj ?? { pt: (x, y, z) => [x, y - z * tilt], ang: () => this.heading, side: false }
    const K = pr.k ?? 1
    const wk = Math.max(0.5, Math.min(3, (len * K) / 80))
    const fx = Math.cos(this.heading), fy = Math.sin(this.heading)
    const world = (f: number, s: number): P2 => [this.x + fx * f - fy * s, this.y + fy * f + fx * s]
    const at = (f: number, s: number, z: number): P2 => { const w = world(f, s); return pr.pt(w[0], w[1], z) }
    const rot = (f: number) => (pr.side ? pr.ang(this.x + fx * f) : this.heading)
    const ink = Math.round(Math.max(0, Math.min(1, S.legInk)) * 255)
    const stroke = `rgb(${ink},${ink},${ink})`
    const c = 0.38 * br // the middle of the thorax: the legs' hips sit around it
    const cb = c + this.lunge * 0.7 * br // the body (not the hips) leaps forward on a bite
    h.lineCap = 'round'
    h.lineJoin = 'round'

    // legs: thick; the knee bends up; hips on the beetle's body, feet from the ant stepping
    h.strokeStyle = stroke
    h.lineWidth = S.legWidth * wk * 1.5
    const hipF = [0.95, 0.0, -0.9]
    for (const l of this.legs) {
      const hw = world(c + hipF[l.i] * br, l.side * 0.85 * br)
      const lift = l.t >= 0 ? Math.sin(Math.PI * l.t) * S.stepLift * len : 0
      const P0 = pr.pt(hw[0], hw[1], bz * 0.8)
      const Kn = pr.pt((hw[0] + l.foot[0]) / 2, (hw[1] + l.foot[1]) / 2, bz * 0.8 + len * 0.42)
      const F = pr.pt(l.foot[0], l.foot[1], lift)
      h.beginPath(); h.moveTo(P0[0], P0[1]); h.lineTo(Kn[0], Kn[1]); h.lineTo(F[0], F[1]); h.stroke()
    }

    const bi = Math.round(Math.max(0, Math.min(1, S.bodyInk)) * 255)
    const fill = `rgb(${bi},${bi},${bi})`
    const ell = (f: number, s: number, z: number, rx: number, ry: number, r = 0) => {
      const [cx, cy] = at(f, s, z)
      h.beginPath()
      h.ellipse(cx, cy, rx * K, ry * K, rot(f) + r, 0, TAU)
      h.fillStyle = fill
      h.fill()
      if (S.seams > 0) { h.strokeStyle = '#000'; h.lineWidth = S.seams * wk; h.stroke() }
    }
    for (const s of [-1, 1]) ell(cb - 0.5 * br, s * 0.56 * br, bz * 1.1, 1.75 * br, 0.64 * br, s * -0.05) // wing cases with a seam between them
    ell(cb + 1.2 * br, 0, bz * 1.15, 0.7 * br, 0.95 * br) // neck plate
    ell(cb + 2.1 * br, 0, bz * 1.15, 0.46 * br, 0.52 * br) // head

    // pincers: open, snapping shut (chomp 1 = shut)
    h.strokeStyle = stroke
    h.lineWidth = S.legWidth * wk * 1.3
    const open = 0.2 + 0.38 * (1 - this.chomp)
    for (const s of [-1, 1]) {
      const b = at(cb + 2.45 * br, s * 0.25 * br, bz * 1.1)
      const m1 = at(cb + 3.0 * br, s * (0.25 + open) * br, bz * 1.05)
      const e = at(cb + 3.55 * br, s * (0.2 + open * 0.25) * br, bz)
      h.beginPath(); h.moveTo(b[0], b[1]); h.lineTo(m1[0], m1[1]); h.lineTo(e[0], e[1]); h.stroke()
    }
    // short antennae with a club at the end
    h.lineWidth = Math.max(1, S.legWidth * wk * 0.8)
    for (const s of [-1, 1]) {
      const b = at(cb + 2.3 * br, s * 0.3 * br, bz * 1.25)
      const e = at(cb + 3.1 * br, s * 0.95 * br, bz * 1.3)
      h.beginPath(); h.moveTo(b[0], b[1]); h.lineTo(e[0], e[1]); h.stroke()
      h.beginPath(); h.arc(e[0], e[1], br * 0.18 * K, 0, TAU); h.fillStyle = fill; h.fill()
    }
  }
}
