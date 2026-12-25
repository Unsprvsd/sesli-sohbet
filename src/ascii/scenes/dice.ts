// DICE — 3D dice in the look of the playing cards (deck.ts): pitch black body, thin clean
// lines, small letters on the sides, soft glow. Every side is painted once (pips + letters)
// and then laid onto the turning cube, so the letters are "printed" on it and move with it.
// How they fly: src/dice/physics.ts.

import { applyFinal } from '../tune'
import { DiceSound } from '../../dice/sound'
import { HAND_Y, MAX_DICE, PHYS, SIDES, TRAY, clampHand, handSpot, mixQuat, poseAt, qmul, randomQuat, rng, rollValues, rotate, throwTrack, type Pose, type Quat, type Throw, type Track, type V3 } from '../../dice/physics'

export const DICE = {
  count: 2,
  // colours
  line: '#f2f2ff',
  pip: '#ff2b2b',
  fade: 0.1, // mix towards black, like the thin card lines
  // the die
  size: 1, // 1 = as big as fits the tray
  round: 0.16, // round corners of a side
  lineWidth: 1.25,
  pipStyle: 'both', // 'outline' | 'letters' | 'both'
  pipSize: 0.21, // width of a pip, part of the side
  // letters on the sides
  fill: ':;=+*-~oe',
  fontSize: 5,
  fillBright: 0.5,
  fillGaps: 0.15,
  // light
  shade: 0.6, // how dark the sides away from the light are
  glow: 1.2,
  glowSize: 5,
  // table
  tilt: 56, // 90 = straight from above
  tray: true,
  floor: 0.9,
  sparks: 1,
  // throw (must be the same for everyone: it changes the flight, never the numbers)
  gravity: 50,
  bounce: 0.42,
  friction: 0.38,
  speed: 1.2,
  // shaking
  shakeMove: 0.16,
  shakeSpin: 9,
  // sound (src/dice/sound.ts)
  volume: 0.8,
  pitch: 1,
  body: 1, // how deep / woody (1 = as recorded)
  rattle: 1, // clicks while shaking
}
applyFinal(DICE, 'dice')

type Ctx = CanvasRenderingContext2D
const hash = (x: number, y: number, k = 0) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0)
/** the colour, k times as bright (above 1 = towards white), as css */
const tone = (hex: string, k: number, alpha = 1) =>
  `rgba(${rgb(hex).map((v) => Math.round(k <= 1 ? v * k : v + (255 - v) * Math.min(1, k - 1))).join(',')},${alpha})`

const PIPS: Record<number, [number, number][]> = (() => {
  const a = -0.25, b = 0.25
  const two: [number, number][] = [[a, a], [b, b]], four: [number, number][] = [...two, [a, b], [b, a]]
  return { 1: [[0, 0]], 2: two, 3: [...two, [0, 0]], 4: four, 5: [...four, [0, 0]], 6: [...four, [a, 0], [b, 0]] }
})()

/** the two directions along a side: u = right, v = down (u x v points into the cube) */
const axesOf = (d: V3): [V3, V3] => {
  const u: V3 = d[1] ? [1, 0, 0] : [d[2], 0, -d[0]]
  // v = d x u turned so the picture is not mirrored
  const v: V3 = [-(d[1] * u[2] - d[2] * u[1]), -(d[2] * u[0] - d[0] * u[2]), -(d[0] * u[1] - d[1] * u[0])]
  return [u, v]
}
const AXES = SIDES.map((s) => axesOf(s.dir))
/** where the light comes from: above, a bit from the left and the front */
const LIGHT: V3 = [-0.32, 0.83, 0.46]

/** paint one side, `s` px wide, with `pad` px around it for the glow */
function paintSide(n: number, s: number, pad: number, dpr: number, font: string): HTMLCanvasElement {
  const D = DICE
  const c = document.createElement('canvas')
  c.width = c.height = Math.ceil((s + pad * 2) * dpr)
  const g = c.getContext('2d')!
  g.setTransform(dpr, 0, 0, dpr, (pad + s / 2) * dpr, (pad + s / 2) * dpr)
  const bright = 1 - D.fade
  const r = Math.max(0, D.round) * s
  const inset = D.lineWidth / 2 + 0.5
  const pr = (D.pipSize * s * (n === 1 ? 1.5 : 1)) / 2
  const pips = PIPS[n].map(([x, y]) => [x * s, y * s])
  const letter = (ch: string, x: number, y: number) => g.fillText(ch, x, y)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `${D.fontSize}px ${font}`
  // letters on the side, around the pips and inside them
  const cw = D.fontSize * 0.62, lh = D.fontSize * 0.98
  const nx = Math.floor((s / 2 - inset - cw * 0.4) / cw), ny = Math.floor((s / 2 - inset - lh * 0.4) / lh)
  const inside = [...D.fill]
  for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) {
    const x = i * cw, y = j * lh
    // round corners
    const ex = Math.abs(x) - (s / 2 - r), ey = Math.abs(y) - (s / 2 - r)
    if (ex > 0 && ey > 0 && Math.hypot(ex, ey) > r - inset - cw * 0.5) continue
    const near = Math.min(...pips.map((p) => Math.hypot(x - p[0], y - p[1])))
    const k = hash(i + 50, j + 50, n)
    if (near < pr - lh * 0.25) {
      if (D.pipStyle === 'outline') continue
      g.fillStyle = tone(D.pip, bright * (0.8 + 0.5 * hash(i, j, n + 9)))
      letter('oe*o'[Math.floor(k * 4)], x, y)
    } else if (near > pr + lh * 0.75 && inside.length && k > D.fillGaps && D.fillBright > 0) {
      g.fillStyle = tone(D.line, bright * D.fillBright * (0.55 + 0.9 * hash(i, j, n + 5)))
      letter(inside[Math.floor(hash(i, j, n + 3) * inside.length)], x, y)
    }
  }
  // thin lines (frame + pips); drawn twice: a soft glow under a clean line
  const lines = () => {
    g.lineWidth = D.lineWidth
    g.strokeStyle = tone(D.line, bright)
    g.beginPath()
    g.roundRect(-s / 2 + inset, -s / 2 + inset, s - inset * 2, s - inset * 2, Math.max(0, r - inset))
    g.stroke()
    if (D.pipStyle !== 'letters') {
      g.strokeStyle = tone(D.pip, bright * 1.15)
      for (const p of pips) {
        g.beginPath()
        g.arc(p[0], p[1], pr, 0, Math.PI * 2)
        g.stroke()
      }
    }
  }
  if (D.glow > 0 && D.glowSize > 0) {
    // the blurred copy only: the lines themselves are drawn far outside the picture
    const glowOf = (hex: string, path: () => void) => {
      g.save()
      g.shadowColor = tone(hex, 1, Math.min(1, D.glow * 0.55))
      g.shadowBlur = D.glowSize * dpr
      g.shadowOffsetX = 5000 * dpr
      g.translate(-5000, 0)
      g.strokeStyle = '#fff'
      g.lineWidth = D.lineWidth + Math.max(0, D.glow - 1)
      path()
      g.restore()
    }
    glowOf(D.line, () => {
      g.beginPath()
      g.roundRect(-s / 2 + inset, -s / 2 + inset, s - inset * 2, s - inset * 2, Math.max(0, r - inset))
      g.stroke()
    })
    glowOf(D.pip, () => {
      for (const p of pips) {
        g.beginPath()
        g.arc(p[0], p[1], pr, 0, Math.PI * 2)
        g.stroke()
      }
    })
  }
  lines()
  return c
}

type Spark = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; ch: string }

/** a tray with dice: hold + shake + throw, or show someone else's Throw */
export class DiceTable {
  /** the last throw came to rest */
  onRest: ((values: number[]) => void) | null = null
  /** I let go: the throw to show here (and to send to the others) */
  onThrow: ((t: Throw) => void) | null = null
  /** the tray's frame shines in this colour (it is my turn to throw) */
  lit: string | null = null
  readonly sound = new DiceSound(() => DICE)
  W = 0
  H = 0
  private ctx: Ctx
  private font: string
  private sides: HTMLCanvasElement[] = []
  private key = ''
  private s = 60 // px per unit
  private pad = 12
  private oy = 0
  private poses: Pose[] = []
  private track: Track | null = null
  private time = 0
  private hit = 0
  private from: Pose[] = []
  private values: number[] = []
  private sparks: Spark[] = []
  private hand: { x: number; z: number; tx: number; tz: number; vx: number; vz: number; shake: number; age: number } | null = null
  private spin: V3[] = []

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    this.font = getComputedStyle(canvas).fontFamily || 'monospace'
    this.lay(DICE.count)
  }

  get rolling() {
    return !!this.track
  }

  /** put n dice on the table without a throw */
  lay(n: number) {
    n = Math.max(1, Math.min(MAX_DICE, Math.round(n)))
    this.values = Array.from({ length: n }, (_, i) => ((i * 4) % 6) + 1)
    // the flight ends flat: use the end of a throw as the resting place
    const t = throwTrack({ seed: 11 + n, values: this.values, power: 0.3, x: 0, z: 0.5, dx: 0.3, dz: -1 })
    this.poses = this.values.map((_, i) => t.poses[i][t.frames - 1])
    this.track = null
  }

  resize() {
    this.W = this.canvas.clientWidth
    this.H = this.canvas.clientHeight
    const dpr = window.devicePixelRatio || 1
    this.canvas.width = Math.round(this.W * dpr)
    this.canvas.height = Math.round(this.H * dpr)
    this.key = ''
  }

  private sync() {
    const D = DICE
    Object.assign(PHYS, { gravity: D.gravity, bounce: D.bounce, friction: D.friction, speed: D.speed })
    const { sin, cos } = this.cam()
    const fit = Math.min(this.W / (TRAY.w * 1.04), this.H / (TRAY.d * (1.05 * sin + 0.32 * cos)))
    this.s = Math.max(8, fit * D.size)
    this.oy = this.H / 2 + TRAY.d * 0.133 * cos * this.s
    const key = `${this.s.toFixed(2)}|${window.devicePixelRatio}|${JSON.stringify(D)}`
    if (key === this.key || !this.W) return
    this.key = key
    this.pad = Math.ceil(D.glowSize * 2 + 2)
    const dpr = (window.devicePixelRatio || 1) * 1.5 // a bit finer: the sides are turned and squeezed
    this.sides = SIDES.map((x) => paintSide(x.n, this.s, this.pad, dpr, this.font))
  }

  private cam() {
    const a = (DICE.tilt * Math.PI) / 180
    return { sin: Math.sin(a), cos: Math.cos(a) }
  }
  /** tray units -> px */
  private at(p: V3): [number, number] {
    const { sin, cos } = this.cam()
    return [this.W / 2 + p[0] * this.s, this.oy + (p[2] * sin - p[1] * cos) * this.s]
  }
  /** px -> the spot at hand height */
  private toTray(px: number, py: number): [number, number] {
    const { sin, cos } = this.cam()
    return [(px - this.W / 2) / this.s, ((py - this.oy) / this.s + HAND_Y * cos) / sin]
  }

  /** take the dice in the hand (px in the canvas) */
  grab(px: number, py: number, count = DICE.count) {
    if (this.track) return
    if (this.values.length !== count) this.lay(count)
    const [x, z] = clampHand(...this.toTray(px, py), this.values.length)
    this.hand = { x, z, tx: x, tz: z, vx: 0, vz: 0, shake: 0, age: 0 }
    this.from = this.poses
    this.spin = this.values.map((_, i) => [hash(i, 1) - 0.5, hash(i, 2) - 0.5, hash(i, 3) - 0.5])
  }
  move(px: number, py: number) {
    if (!this.hand) return
    ;[this.hand.tx, this.hand.tz] = clampHand(...this.toTray(px, py), this.values.length)
  }
  /** let go: how the hand threw. The dice keep rattling until play() (in a game the numbers come from the table's host) */
  letGo(seed = crypto.getRandomValues(new Uint32Array(1))[0]): Omit<Throw, 'seed' | 'values'> | null {
    const h = this.hand
    if (!h) return null
    const v = Math.hypot(h.vx, h.vz)
    const r = rng(seed)
    // hand almost still: throw towards the middle / the back of the tray
    const dx = v > 2 ? h.vx : -h.x * 0.4 + (r() - 0.5) * 3, dz = v > 2 ? h.vz : -h.z * 0.4 - 2
    return { power: Math.min(1, 0.25 + h.shake * 0.5 + v / 40), x: h.x, z: h.z, dx, dz }
  }
  /** let go and throw at once. `values` = the numbers (left out: fair random ones) */
  release(values = rollValues(this.values.length)) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]
    const how = this.letGo(seed)
    if (!how) return
    const t: Throw = { seed, values, ...how }
    this.play(t)
    this.onThrow?.(t)
  }
  /** put the dice back without a throw */
  drop() {
    if (this.hand) this.poses = this.from
    this.hand = null
  }

  /** show a throw (mine or someone else's) */
  play(t: Throw) {
    this.sync()
    if (t.values.length !== this.poses.length) this.poses = t.values.map((_, i) => ({ p: [t.x + handSpot(i, t.values.length)[0], HAND_Y, t.z], q: randomQuat(rng(t.seed + i)) }))
    this.hand = null
    this.from = this.poses.map((p) => ({ p: [...p.p], q: [...p.q] }))
    this.values = [...t.values]
    this.track = throwTrack(t)
    this.time = 0
    this.hit = 0
  }

  /** lay the dice where this throw ended, without the flight (for someone who comes later) */
  settle(t: Throw) {
    this.sync()
    const track = throwTrack(t)
    this.hand = null
    this.track = null
    this.values = [...t.values]
    this.poses = track.poses.map((l) => l[l.length - 1])
  }

  step(dt: number) {
    this.sync()
    const D = DICE
    if (this.hand) {
      const h = this.hand
      h.age += dt
      const ox = h.x, oz = h.z, k = Math.min(1, dt * 18)
      h.x += (h.tx - h.x) * k
      h.z += (h.tz - h.z) * k
      const b = Math.min(1, dt * 12)
      h.vx += ((h.x - ox) / Math.max(dt, 1e-3) - h.vx) * b
      h.vz += ((h.z - oz) / Math.max(dt, 1e-3) - h.vz) * b
      // fast hand moves "charge" the shake; it calms down by itself
      const goal = Math.min(1, Math.hypot(h.vx, h.vz) / 16)
      h.shake += (goal - h.shake) * Math.min(1, dt * (goal > h.shake ? 8 : 1.6))
      // the dice click against each other in the hand: faster shaking = more and louder clicks
      if (h.age > 0.12 && Math.random() < dt * D.rattle * (5 + 24 * h.shake) * (this.values.length > 1 ? 1 : 0.5)) {
        this.sound.play(Math.random() < 0.8 ? 'shake' : 'shakeLow', 0.1 + (0.12 + 0.3 * h.shake) * Math.random(), (h.x / TRAY.w) * 1.2)
      }
      const lift = Math.min(1, h.age / 0.16), e = lift * lift * (3 - 2 * lift)
      const n = this.values.length, S = 0.35 + h.shake
      this.poses = this.poses.map((old, i) => {
        const spot = handSpot(i, n)
        const f = (a: number, q: number) => Math.sin(h.age * (17 + a * 5 + i * 2.3) + i * 2.1 + q)
        const to: V3 = [h.x + spot[0] + f(0, 0) * D.shakeMove * S, HAND_Y + spot[1] + f(1, 1) * D.shakeMove * S * 1.4, h.z + spot[2] + f(2, 2) * D.shakeMove * S]
        // the turning axis wanders, so it looks like rattling in a hand
        const w = this.spin[i].map((s, m) => (s * 2 + 0.7 * f(m, m + 3)) * D.shakeSpin * S) as V3
        const half = 0.5 * dt, l = Math.hypot(...w) * half
        const dq: Quat = l > 1e-6 ? [...(w.map((x) => ((x * half) / l) * Math.sin(l)) as V3), Math.cos(l)] : [0, 0, 0, 1]
        return { p: to.map((v, m) => this.from[i].p[m] + (v - this.from[i].p[m]) * e) as V3, q: mixQuat(qmul(dq, old.q), qmul(dq, old.q), 0) }
      })
    } else if (this.track) {
      const T = this.track
      this.time += dt
      const e = Math.min(1, this.time / 0.12)
      this.poses = this.values.map((_, i) => {
        const p = poseAt(T, i, this.time)
        if (e >= 1) return p
        const a = this.from[i]
        return { p: [0, 1, 2].map((m) => a.p[m] + (p.p[m] - a.p[m]) * e) as V3, q: mixQuat(a.q, p.q, e) }
      })
      for (; this.hit < T.hits.length && T.hits[this.hit].t <= this.time; this.hit++) this.burst(T.hits[this.hit])
      if (this.time >= (T.frames - 1) * T.dt) {
        this.track = null
        this.onRest?.([...this.values])
      }
    }
    for (const s of this.sparks) {
      s.age += dt
      s.vy -= 14 * dt
      s.x += s.vx * dt
      s.y = Math.max(0, s.y + s.vy * dt)
      s.z += s.vz * dt
    }
    this.sparks = this.sparks.filter((s) => s.age < 0.45)
  }

  private burst(h: Track['hits'][number]) {
    this.sound.play(h.on, h.force / (h.on === 'die' ? 14 : 17), (h.x / TRAY.w) * 1.2)
    if (h.on === 'die' || h.force < 3) return
    const n = Math.round(Math.min(7, h.force * 0.45) * DICE.sparks)
    for (let i = 0; i < n && this.sparks.length < 80; i++) {
      const a = Math.random() * 2 * Math.PI, v = (0.8 + Math.random()) * Math.min(5, h.force * 0.3)
      this.sparks.push({ x: h.x, y: 0.05, z: h.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 1 + Math.random() * 2.5, age: Math.random() * 0.12, ch: ".'*+:"[Math.floor(Math.random() * 5)] })
    }
  }

  draw() {
    const g = this.ctx, D = DICE, dpr = window.devicePixelRatio || 1
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, this.W, this.H)
    if (!this.W || !this.sides.length) return
    const { sin, cos } = this.cam()
    const hw = TRAY.w / 2, hd = TRAY.d / 2
    if (D.tray) {
      // a flat tray: the floor line and the low edge above it
      const quad = (y: number, o: number) => {
        g.beginPath()
        for (const [x, z] of [[-hw - o, -hd - o], [hw + o, -hd - o], [hw + o, hd + o], [-hw - o, hd + o]]) g.lineTo(...this.at([x, y, z]))
        g.closePath()
        g.stroke()
      }
      g.lineWidth = 1
      g.strokeStyle = tone(D.line, 0.24)
      quad(0, 0)
      g.strokeStyle = tone(D.line, 0.42)
      quad(0, 0.22)
      if (this.lit) {
        // slowly brighter and darker: a soft glow under the thin line
        const k = 0.5 + 0.5 * Math.sin(performance.now() / 330)
        g.save()
        g.shadowColor = tone(this.lit, 1)
        g.shadowBlur = (5 + 9 * k) * (window.devicePixelRatio || 1)
        g.lineWidth = 1.5
        g.strokeStyle = tone(this.lit, 1.15, 0.55 + 0.45 * k)
        quad(0, 0.22)
        g.restore()
      }
    }
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    if (D.floor > 0) this.floor(g)
    // far dice first
    const order = this.poses.map((p, i) => ({ p, i })).sort((a, b) => a.p.p[2] * cos + a.p.p[1] * sin - (b.p.p[2] * cos + b.p.p[1] * sin))
    for (const { p } of order) this.die(g, p, sin, cos)
    g.font = `${Math.max(9, this.s * 0.17)}px ${this.font}`
    for (const s of this.sparks) {
      g.fillStyle = tone(D.line, 1, 1 - s.age / 0.45)
      g.fillText(s.ch, ...this.at([s.x, s.y, s.z]))
    }
  }

  /** letters on the table light up around a die: near = strong, high up = wide and weak */
  private floor(g: Ctx) {
    const D = DICE
    const step = Math.max(6, D.fontSize * 1.5) / this.s
    g.font = `${D.fontSize + 1}px ${this.font}`
    const lit = new Map<number, number>()
    const nx = Math.floor(TRAY.w / 2 / step), nz = Math.floor(TRAY.d / 2 / step)
    for (const { p } of this.poses) {
      const high = Math.max(0, p[1] - 0.5), R = 1.25 + high * 0.25, k = 1 / (1 + high * 0.9)
      for (let j = Math.max(-nz, Math.ceil((p[2] - R) / step)); j <= Math.min(nz, (p[2] + R) / step); j++) {
        for (let i = Math.max(-nx, Math.ceil((p[0] - R) / step)); i <= Math.min(nx, (p[0] + R) / step); i++) {
          const d = Math.hypot(i * step - p[0], j * step - p[2]) / R
          if (d >= 1) continue
          const id = (j + 500) * 1000 + i + 500
          lit.set(id, Math.max(lit.get(id) ?? 0, (1 - d) * (1 - d) * k))
        }
      }
    }
    for (const [id, v] of lit) {
      const i = (id % 1000) - 500, j = Math.floor(id / 1000) - 500
      const b = Math.round(v * D.floor * (0.7 + 0.6 * hash(i, j)) * 16) / 16
      if (b <= 0) continue
      g.fillStyle = tone(D.line, Math.min(1, b))
      g.fillText('.:-~'[Math.floor(hash(i, j, 4) * 4)], ...this.at([i * step, 0, j * step]))
    }
  }

  private die(g: Ctx, { p, q }: Pose, sin: number, cos: number) {
    const D = DICE, s = this.s, dpr = window.devicePixelRatio || 1
    const [cx, cy] = this.at(p)
    /** a direction of the cube -> px on the screen */
    const flat = (v: V3): [number, number] => [v[0] * s, (v[2] * sin - v[1] * cos) * s]
    const seen = SIDES.map((x, k) => ({ k, d: rotate(q, x.dir) })).filter((x) => x.d[1] * sin + x.d[2] * cos > 0.001)
    const sides = seen.map(({ k, d }) => ({ k, d, u: flat(rotate(q, AXES[k][0])), v: flat(rotate(q, AXES[k][1])), m: flat(d) }))
    // solid black body first: nothing shines through
    g.fillStyle = '#000'
    for (const f of sides) {
      g.setTransform(f.u[0] * dpr / s, f.u[1] * dpr / s, f.v[0] * dpr / s, f.v[1] * dpr / s, (cx + f.m[0] / 2) * dpr, (cy + f.m[1] / 2) * dpr)
      g.beginPath()
      g.roundRect(-s / 2 - 0.5, -s / 2 - 0.5, s + 1, s + 1, D.round * s * 0.6)
      g.fill()
    }
    const size = s + this.pad * 2
    for (const f of sides) {
      const l = Math.max(0, f.d[0] * LIGHT[0] + f.d[1] * LIGHT[1] + f.d[2] * LIGHT[2])
      g.globalAlpha = 1 - D.shade * (1 - Math.min(1, 0.12 + l * 1.05))
      g.setTransform(f.u[0] * dpr / s, f.u[1] * dpr / s, f.v[0] * dpr / s, f.v[1] * dpr / s, (cx + f.m[0] / 2) * dpr, (cy + f.m[1] / 2) * dpr)
      g.drawImage(this.sides[f.k], -size / 2, -size / 2, size, size)
    }
    g.globalAlpha = 1
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
}

/** Studio: the tray; hold + shake + let go. Shows the total after the throw. */
export function startDice(canvas: HTMLCanvasElement) {
  const table = new DiceTable(canvas)
  const ctx = canvas.getContext('2d')!
  const font = getComputedStyle(canvas).fontFamily || 'monospace'
  let result = ''
  let count = DICE.count
  table.onThrow = () => (result = '')
  table.onRest = (v) => (result = String(v.reduce((a, b) => a + b, 0)))
  const pos = (e: PointerEvent): [number, number] => {
    const r = canvas.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * table.W, ((e.clientY - r.top) / r.height) * table.H]
  }
  const down = (e: PointerEvent) => {
    if (e.button || table.rolling) return
    result = ''
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      /* not a real pointer */
    }
    table.grab(...pos(e))
  }
  const move = (e: PointerEvent) => table.move(...pos(e))
  const up = () => table.release()
  const cancel = () => table.drop()
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', cancel)
  const oldTouch = canvas.style.touchAction
  canvas.style.touchAction = 'none'
  const ro = new ResizeObserver(() => table.resize())
  ro.observe(canvas)
  table.resize()
  let raf = 0, last = performance.now()
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (count !== DICE.count) {
      count = DICE.count
      result = ''
      table.drop()
      table.lay(count)
    }
    table.step(dt)
    table.draw()
    ctx.font = `15px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillStyle = result ? '#fff' : '#7c7c7c'
    ctx.fillText(result ? result : table.rolling ? '' : 'hold + shake, let go to throw', table.W / 2, 14)
  }
  raf = requestAnimationFrame(frame)
  if (import.meta.env.DEV) (window as unknown as { __dice?: DiceTable }).__dice = table
  return {
    table,
    /** a throw without the mouse */
    roll: () => {
      if (table.rolling) return
      table.grab(table.W * (0.3 + Math.random() * 0.4), table.H * 0.6)
      table.release()
    },
    stop: () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      table.sound.close()
      canvas.style.touchAction = oldTouch
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', cancel)
    },
  }
}
