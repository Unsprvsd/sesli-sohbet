// ANT FIGHT — the studio arena for the combat system (step 1 of the plan in
// vault/Research/Ant farm/Combat brainstorm). Flat floor seen from above, like the "ant v2" study:
// a pile of food on the left, a few ants idling next to it, and a BEETLE that walks in from the right to eat
// the food. The rules are in antcombat.ts (pure), the walking / drawing here. Studio only for now.
// Settings: FIGHT below (and FIGHT.combat = COMBAT), final values: src/ascii/final.json "antfight".

import { applyFinal } from '../tune'
import { ANTV2, AntV2, AntV2Layer, antV2Length } from './antv2'
import { COMBAT, bugBusy, clinchSpot, fleeSpot, makeFighter, stepCombat, type Fighter } from './antcombat'

type P2 = [number, number]

export const FIGHT = {
  // ---- the fight ----
  ants: 6, // ants at the start
  food: 12, // units of food in the pile (the beetle eats one every `eatEvery` s)
  carcassFood: 8, // the dead beetle is worth this many units of food (ants carry pieces to the pile; 0 = it just lies there)
  runMul: 1.7, // alerted ants run this much faster than they stroll
  corpseTime: 25, // seconds a dead body lies there (0 = forever)
  autoRestart: true, // after the fight ends a new one starts by itself
  timeScale: 1, // time speed (0.25 = slow motion to watch a fight, 4 = fast to test the balance)
  // ---- the beetle ----
  bugScale: 2.3, // body size x an ant's
  bugSpeed: 0.45, // walking speed x an ant's
  eatEvery: 2.5, // seconds per unit of food
  bugLegs: 1.0, // leg length
  bugColor: '#e2b783',
  // ---- the look of a fight ----
  antColor: '#e6e6e6',
  hurtColor: '#ff5a4a', // flash after a bite
  hpDim: 0.4, // brightness of a nearly dead creature (1 = no dimming)
  deadColor: '#7a7a7a',
  biteColor: '#ffd9a0', // spark letters at a bite
  sparks: 4, // spark letters per bite
  alarmColor: '#ff6a5a', // the ring that spreads from the first ant that sees the bug
  alarmLetters: "·.:o",
  foodColor: '#ffb347',
  showText: true,
  combat: COMBAT,
}
applyFinal(FIGHT, 'antfight')

const TAU = Math.PI * 2
const wrap = (a: number) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a }
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const hash = (x: number, y: number) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n) }

function rgbOf(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const v = m ? parseInt(m[1], 16) : 0xffffff
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
const mix = (a: string, b: string, t: number, k = 1) => {
  const A = rgbOf(a), B = rgbOf(b)
  return `rgb(${Math.round(lerp(A[0], B[0], t) * k)},${Math.round(lerp(A[1], B[1], t) * k)},${Math.round(lerp(A[2], B[2], t) * k)})`
}

type Leg = { side: -1 | 1; i: number; angle: number; group: 0 | 1; foot: P2; from: P2; to: P2; t: number }

/** The beetle: a round armoured body (two wing cases with a seam), a small neck plate, a head with two pincers,
 *  short club antennae, six thick legs that walk like the ant's (tripod steps). Drawn in white strokes on the
 *  hidden canvas like the ants, so the same layer turns it into letters. */
export class Beetle {
  x = 0
  y = 0
  heading = 0
  queen = false
  /** 0..1: the pincers snap (set from the fight) */
  chomp = 0
  legs: Leg[] = []
  private lastGroup: 0 | 1 = 1
  private t = Math.random() * 10
  private placed = false

  br(H: number) { return ANTV2.bodySize * H * FIGHT.bugScale }
  private L(H: number) { return this.br(H) * 2.1 * FIGHT.bugLegs }
  private hip(l: Leg, H: number): P2 {
    const br = this.br(H), f = [1.0, 0.1, -0.9][l.i] * br
    const fx = Math.cos(this.heading), fy = Math.sin(this.heading)
    return [this.x + fx * f - fy * l.side * br * 0.85, this.y + fy * f + fx * l.side * br * 0.85]
  }
  private restFoot(l: Leg, H: number): P2 {
    const R = 0.95 * this.L(H)
    const a = this.heading + l.side * l.angle
    const [hx, hy] = this.hip(l, H)
    return [hx + Math.cos(a) * R, hy + Math.sin(a) * R]
  }
  private makeLegs(H: number) {
    this.legs = []
    for (let i = 0; i < 3; i++) {
      const angle = ([50, 92, 135][i]) * Math.PI / 180
      for (const side of [-1, 1] as const) {
        const group = ((i + (side > 0 ? 1 : 0)) % 2) as 0 | 1
        const leg: Leg = { side, i, angle, group, foot: [0, 0], from: [0, 0], to: [0, 0], t: -1 }
        leg.foot = this.restFoot(leg, H)
        this.legs.push(leg)
      }
    }
  }
  place(x: number, y: number, heading: number, H: number) {
    this.x = x; this.y = y; this.heading = heading
    this.makeLegs(H)
    this.placed = true
  }
  private stepLegs(dt: number, H: number, speedPx: number) {
    const S = ANTV2
    const stepping = this.legs.some((l) => l.t >= 0)
    for (const leg of this.legs) {
      if (leg.t < 0) continue
      leg.t += dt / Math.max(0.05, S.stepTime * 1.8)
      if (leg.t >= 1) { leg.t = -1; leg.foot = leg.to } else {
        const k = leg.t * leg.t * (3 - 2 * leg.t)
        leg.foot = [lerp(leg.from[0], leg.to[0], k), lerp(leg.from[1], leg.to[1], k)]
      }
    }
    if (stepping) return
    const limit = 0.3 * this.L(H)
    const far = (l: Leg) => { const r = this.restFoot(l, H); return Math.hypot(l.foot[0] - r[0], l.foot[1] - r[1]) }
    for (const g of [this.lastGroup === 0 ? 1 : 0, this.lastGroup] as (0 | 1)[]) {
      const group = this.legs.filter((l) => l.group === g)
      if (!group.some((l) => far(l) > limit)) continue
      const ahead = speedPx * S.stepTime * 1.8 * 0.8
      for (const l of group) {
        const r = this.restFoot(l, H)
        l.from = l.foot
        l.to = [r[0] + Math.cos(this.heading) * ahead, r[1] + Math.sin(this.heading) * ahead]
        l.t = 0
      }
      this.lastGroup = g
      break
    }
  }
  walkTo(dt: number, H: number, tx: number, ty: number, speedPx: number, arrive: number): boolean {
    this.t += dt
    if (Math.hypot(tx - this.x, ty - this.y) < arrive) { this.stepLegs(dt, H, 0); return true }
    const want = Math.atan2(ty - this.y, tx - this.x)
    const d = wrap(want - this.heading)
    const turn = ANTV2.turn * 0.6
    this.heading += Math.max(-turn * dt, Math.min(turn * dt, d))
    const v = speedPx * (0.3 + 0.7 * Math.max(0, Math.cos(d)))
    this.x += Math.cos(this.heading) * v * dt
    this.y += Math.sin(this.heading) * v * dt
    this.stepLegs(dt, H, v)
    return false
  }
  /** stand still and turn towards a point (fighting) */
  face(dt: number, H: number, tx: number, ty: number) {
    this.t += dt
    const d = wrap(Math.atan2(ty - this.y, tx - this.x) - this.heading)
    const turn = ANTV2.turn * 0.8
    this.heading += Math.max(-turn * dt, Math.min(turn * dt, d))
    this.stepLegs(dt, H, 0)
  }
  box(H: number) {
    const pad = this.L(H) * 1.5 + this.br(H) * 4.2
    const up = this.L(H) * ANTV2.tilt
    return { x0: this.x - pad, y0: this.y - pad - up, x1: this.x + pad, y1: this.y + pad + up }
  }

  draw(h: CanvasRenderingContext2D, H: number) {
    const S = ANTV2
    const br = this.br(H), len = this.L(H)
    const tilt = S.tilt
    const wk = Math.max(0.5, Math.min(3, (len) / 80))
    const fx = Math.cos(this.heading), fy = Math.sin(this.heading)
    const pt = (x: number, y: number, z: number): P2 => [x, y - z * tilt]
    const at = (f: number, s: number, z: number): P2 => pt(this.x + fx * f - fy * s, this.y + fy * f + fx * s, z)
    const bz = len * 0.35
    const ink = Math.round(Math.max(0, Math.min(1, S.legInk)) * 255)
    h.lineCap = 'round'
    h.lineJoin = 'round'
    // legs: thick, the knee bends up (hip, foot -> a raised middle)
    h.strokeStyle = `rgb(${ink},${ink},${ink})`
    h.lineWidth = S.legWidth * wk * 1.5
    for (const l of this.legs) {
      const [hx, hy] = this.hip(l, H)
      const lift = l.t >= 0 ? Math.sin(Math.PI * l.t) * S.stepLift * len : 0
      const P0 = pt(hx, hy, bz * 0.8)
      const K = pt((hx + l.foot[0]) / 2, (hy + l.foot[1]) / 2, bz * 0.8 + len * 0.45)
      const F = pt(l.foot[0], l.foot[1], lift)
      h.beginPath(); h.moveTo(P0[0], P0[1]); h.lineTo(K[0], K[1]); h.lineTo(F[0], F[1]); h.stroke()
    }
    const bi = Math.round(Math.max(0, Math.min(1, S.bodyInk)) * 255)
    const fill = `rgb(${bi},${bi},${bi})`
    const ell = (f: number, s: number, z: number, rx: number, ry: number, rot = 0) => {
      const [cx, cy] = at(f, s, z)
      h.beginPath()
      h.ellipse(cx, cy, rx, ry, this.heading + rot, 0, TAU)
      h.fillStyle = fill
      h.fill()
      if (S.seams > 0) { h.strokeStyle = '#000'; h.lineWidth = S.seams * wk; h.stroke() }
    }
    // wing cases: two halves with a seam between them, a little apart at the back
    for (const s of [-1, 1]) ell(-0.55 * br, s * 0.56 * br, bz * 1.1, 1.75 * br, 0.64 * br, s * -0.05)
    ell(1.3 * br, 0, bz * 1.15, 0.7 * br, 0.95 * br) // neck plate
    ell(2.25 * br, 0, bz * 1.15, 0.46 * br, 0.52 * br) // head
    // pincers: open, then snap shut (chomp 1 = shut)
    h.strokeStyle = `rgb(${ink},${ink},${ink})`
    h.lineWidth = S.legWidth * wk * 1.3
    const open = 0.2 + 0.38 * (1 - this.chomp)
    for (const s of [-1, 1]) {
      const b = at(2.6 * br, s * 0.25 * br, bz * 1.1)
      const m1 = at(3.15 * br, s * (0.25 + open) * br, bz * 1.05)
      const e = at(3.7 * br, s * (0.2 + open * 0.25) * br, bz)
      h.beginPath(); h.moveTo(b[0], b[1]); h.lineTo(m1[0], m1[1]); h.lineTo(e[0], e[1]); h.stroke()
    }
    // short antennae with a club at the end
    h.lineWidth = Math.max(1, S.legWidth * wk * 0.8)
    const sw = Math.sin(this.t * 2.4) * 0.12
    for (const s of [-1, 1]) {
      const b = at(2.4 * br, s * 0.3 * br, bz * 1.25)
      const e = at(3.3 * br, s * (0.95 + sw) * br, bz * 1.3)
      h.beginPath(); h.moveTo(b[0], b[1]); h.lineTo(e[0], e[1]); h.stroke()
      h.beginPath(); h.arc(e[0], e[1], br * 0.18, 0, TAU); h.fillStyle = fill; h.fill()
    }
  }
}

type Body = { f: Fighter; ant?: AntV2; bug?: Beetle; deadT: number; goal: P2; wait: number; carry?: boolean; pickT?: number }
type Fx = { x: number; y: number; t: number; life: number; kind: 'spark' | 'ring' | 'x'; ch: string; vx: number; vy: number; r: number }

/** the studio runner. Returns stop() and the buttons. */
export function startAntFight(canvas: HTMLCanvasElement) {
  const layer = new AntV2Layer(canvas)
  const ctx = canvas.getContext('2d')!
  let bodies: Body[] = []
  let fx: Fx[] = []
  let carcass: { left: number; total: number } | null = null
  let carcassDone = false
  let food = 0, eatT = 0, result = '', resultT = 0, idSeq = 0
  let foodSpot: P2 = [0, 0]
  let raf = 0, last = performance.now()
  const unit = () => antV2Length() * layer.H

  const reset = () => {
    const W = layer.W, H = layer.H
    if (!W || !H) return
    bodies = []
    fx = []
    idSeq = 0
    result = ''
    resultT = 0
    carcass = null
    carcassDone = false
    food = Math.max(0, Math.round(FIGHT.food))
    eatT = 0
    foodSpot = [W * 0.17, H * 0.52]
    const u = unit(), C = FIGHT.combat
    for (let i = 0; i < Math.max(0, Math.round(FIGHT.ants)); i++) {
      const ant = new AntV2()
      const x = foodSpot[0] + (hash(i, 3) - 0.3) * W * 0.18 + u * 2, y = foodSpot[1] + (hash(i, 7) - 0.5) * H * 0.4
      ant.place(x, y, hash(i, 9) * TAU, H)
      bodies.push({ f: makeFighter(idSeq++, 'ant', x, y, 0, C.antHp), ant, deadT: 0, goal: [x, y], wait: hash(i, 5) * 2 })
    }
    const bug = new Beetle()
    const by = H * (0.38 + Math.random() * 0.24)
    bug.place(W + bug.br(H) * 5, by, Math.PI, H)
    bodies.push({ f: makeFighter(idSeq++, 'bug', bug.x, by, bug.br(H) * 1.7, C.bugHp), bug, deadT: 0, goal: [0, 0], wait: 0 })
  }

  const colorOf = (a: AntV2): string | null => {
    const b = bodies.find((x) => x.ant === a || x.bug === (a as unknown as Beetle))
    if (!b) return null
    const f = b.f
    if (!f.alive) return FIGHT.deadColor
    const base = f.team === 'bug' ? FIGHT.bugColor : FIGHT.antColor
    const k = lerp(FIGHT.hpDim, 1, f.hp / f.maxHp)
    return mix(base, FIGHT.hurtColor, Math.min(1, f.hurt), k)
  }
  const alphaOf = (a: AntV2): number => {
    const b = bodies.find((x) => x.ant === a || x.bug === (a as unknown as Beetle))
    if (!b || b.f.alive) return 1
    if (b.bug) return carcass ? 0.2 + 0.5 * (carcass.left / Math.max(1, carcass.total)) : carcassDone ? 0 : 0.45
    const T = FIGHT.corpseTime
    return T > 0 ? Math.max(0.15, Math.min(0.55, (T - b.deadT) / 5)) : 0.5
  }
  layer.colorOf = colorOf
  layer.alphaOf = alphaOf

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const real = Math.min(0.1, (now - last) / 1000) * Math.max(0.05, FIGHT.timeScale)
    last = now
    if (!layer.W || !layer.H) return
    if (!bodies.length) reset()
    const n = Math.max(1, Math.ceil(real / 0.05))
    for (let i = 0; i < n; i++) sim(real / n)
    render()
  }

  /** one step of the fight: rules, walking, the end of a fight */
  const sim = (dt: number) => {
    const W = layer.W, H = layer.H, u = unit(), C = FIGHT.combat
    const bugB = bodies.find((b) => b.bug)!
    const bug = bugB.bug!
    const fs = bodies.map((b) => b.f)

    // positions into the fighters
    for (const b of bodies) {
      const o = b.ant ?? b.bug!
      b.f.x = o.x
      b.f.y = o.y
      if (b.bug) b.f.r = b.bug.br(H) * 1.7
    }
    const events = stepCombat(fs, dt, u)
    for (const e of events) {
      if (e.kind === 'bite') {
        for (let i = 0; i < Math.round(FIGHT.sparks); i++) {
          const a = Math.random() * TAU
          fx.push({ x: e.x, y: e.y, t: 0, life: 0.35 + Math.random() * 0.3, kind: 'spark', ch: "*+'`.x"[Math.floor(Math.random() * 6)], vx: Math.cos(a) * u * 1.2, vy: Math.sin(a) * u * 1.2, r: 0 })
        }
      } else if (e.kind === 'die') {
        fx.push({ x: e.x, y: e.y, t: 0, life: 0.9, kind: 'x', ch: 'x', vx: 0, vy: -u * 0.3, r: 0 })
      } else {
        fx.push({ x: e.x, y: e.y, t: 0, life: 0.9, kind: 'ring', ch: '', vx: 0, vy: 0, r: C.alarmRadius * u })
      }
    }

    // ants: idle near the food, run to the bug when alerted, run away when hurt
    const antSpeed = ANTV2.speed * W
    for (const b of bodies) {
      if (!b.ant) continue
      const ant = b.ant, f = b.f
      if (!f.alive) { b.deadT += dt; ant.rest(dt, H); continue }
      ant.chat = f.alert > 0 ? 1 : 0
      if (bugB.f.alive && f.fleeing) {
        const g = fleeSpot(f, bugB.f, u)
        ant.walkTo(dt, H, g[0], g[1], antSpeed * FIGHT.runMul * 1.2, u * 0.2)
      } else if (bugB.f.alive && f.alert > 0) {
        const g = clinchSpot(f, bugB.f, u)
        const arrived = ant.walkTo(dt, H, g[0], g[1], antSpeed * FIGHT.runMul, u * 0.15)
        if (arrived) {
          const d = wrap(Math.atan2(bugB.f.y - ant.y, bugB.f.x - ant.x) - ant.heading)
          ant.heading += Math.max(-ANTV2.turn * 2 * dt, Math.min(ANTV2.turn * 2 * dt, d))
        }
      } else if (carcass && !bugB.f.alive && (carcass.left > 0 || b.carry)) {
        // the beetle is dead: its body is food. Take a piece, carry it to the pile, come back for the next one
        if (!b.carry) {
          const a = f.slot, bx = bugB.f.x + Math.cos(a) * bugB.f.r * 0.8, by = bugB.f.y + Math.sin(a) * bugB.f.r * 0.8
          if (carcass.left <= 0) { ant.rest(dt, H) } else if (ant.walkTo(dt, H, bx, by, antSpeed * 0.8, u * 0.2)) {
            ant.rest(dt, H)
            b.pickT = (b.pickT ?? 0) + dt
            if (b.pickT > 0.8) { b.pickT = 0; if (carcass.left > 0) { carcass.left--; b.carry = true } }
          }
        } else {
          const gx = foodSpot[0] + u * 1.1 * Math.cos(f.slot), gy = foodSpot[1] + u * 0.8 * Math.sin(f.slot)
          if (ant.walkTo(dt, H, gx, gy, antSpeed * 0.7, u * 0.25)) {
            b.carry = false
            food++
            fx.push({ x: foodSpot[0], y: foodSpot[1] - u * 0.3, t: 0, life: 0.7, kind: 'spark', ch: 'o', vx: 0, vy: -u * 0.8, r: 0 })
          }
        }
      } else {
        // stroll around the food
        if (b.wait > 0) { b.wait -= dt; ant.rest(dt, H) } else {
          const arrived = ant.walkTo(dt, H, b.goal[0], b.goal[1], antSpeed * 0.55, u * 0.3)
          if (arrived) {
            b.goal = [foodSpot[0] + (Math.random() - 0.35) * W * 0.2, foodSpot[1] + (Math.random() - 0.5) * H * 0.45]
            b.wait = 0.3 + Math.random() * 2
          }
        }
      }
    }

    // the beetle: fights an ant in reach, else eats / walks to the food, else leaves
    bug.chomp = bugB.f.chomp
    if (!bugB.f.alive) {
      bugB.deadT += dt
      bug.face(dt, H, bug.x + Math.cos(bug.heading), bug.y + Math.sin(bug.heading))
    } else {
      const enemy = bugBusy(bugB.f, fs, u)
      const bugSpeed = antSpeed * FIGHT.bugSpeed
      if (enemy) bug.face(dt, H, enemy.x, enemy.y)
      else if (food > 0) {
        const arrived = bug.walkTo(dt, H, foodSpot[0] + bug.br(H) * 2.2, foodSpot[1], bugSpeed, bug.br(H) * 0.6)
        if (arrived) {
          eatT += dt
          bugB.f.chomp = Math.max(bugB.f.chomp, 0.5 + 0.5 * Math.sin(eatT * 9))
          if (eatT >= FIGHT.eatEvery) {
            eatT = 0
            food--
            fx.push({ x: foodSpot[0], y: foodSpot[1] - u * 0.3, t: 0, life: 0.6, kind: 'spark', ch: 'o', vx: 0, vy: -u * 0.8, r: 0 })
          }
        }
      } else {
        // the food is gone: it leaves
        bug.walkTo(dt, H, W + bug.br(H) * 6, bug.y, bugSpeed * 1.4, 1)
        if (bug.x > W + bug.br(H) * 4.5 && !result) result = 'raided'
      }
    }

    // the beetle just died: its body becomes food
    if (!bugB.f.alive && !carcass && !carcassDone) {
      const n = Math.max(0, Math.round(FIGHT.carcassFood))
      if (n > 0) carcass = { left: n, total: n }
      else carcassDone = true
    }
    if (carcass && carcass.left <= 0 && !bodies.some((b) => b.carry)) { carcass = null; carcassDone = true }
    // the end of a fight
    if (!result) {
      const antsAlive = bodies.some((b) => b.ant && b.f.alive)
      if (!bugB.f.alive) result = 'won'
      else if (!antsAlive) result = 'lost'
    }
    if (result) {
      resultT += dt
      if (FIGHT.autoRestart && resultT > 6 && !carcass) reset() // (waits until the ants have carried the whole carcass away)
    }
    // corpses go after a while
    if (FIGHT.corpseTime > 0) bodies = bodies.filter((b) => b.f.alive || b.deadT < FIGHT.corpseTime || b.bug)

    for (const p of fx) p.t += dt
    fx = fx.filter((p) => p.t < p.life)
  }

  /** the picture: the creatures as letters, the food pile, sparks, alarm rings, text */
  const render = () => {
    const bugB = bodies.find((b) => b.bug)!
    layer.ants = bodies.map((b) => (b.ant ?? (b.bug as unknown as AntV2)))
    layer.draw()

    // food pile, sparks, alarm rings, text (drawn over the creatures)
    const fs0 = ANTV2.fontSize
    ctx.font = `${Math.round(fs0 * 1.3)}px ${layer.font}`
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    ctx.shadowColor = FIGHT.foodColor
    ctx.shadowBlur = 6
    ctx.fillStyle = FIGHT.foodColor
    for (let i = 0; i < Math.min(food, 48); i++) {
      const row = Math.floor(i / 4), col = i % 4
      ctx.fillText(i % 3 === 0 ? 'O' : 'o', foodSpot[0] + (col - 1.5 + (row % 2) * 0.5) * fs0 * 1.05, foodSpot[1] - row * fs0 * 1.05)
    }
    ctx.shadowBlur = 0
    // a piece of the carcass in the jaws of an ant carrying it
    ctx.shadowColor = FIGHT.foodColor
    ctx.shadowBlur = 5
    ctx.fillStyle = FIGHT.foodColor
    ctx.font = `${Math.round(fs0 * 1.2)}px ${layer.font}`
    for (const b of bodies) {
      if (!b.ant || !b.carry || !b.f.alive) continue
      const reach = antV2Length() * layer.H * 0.6
      ctx.fillText('O', b.ant.x + Math.cos(b.ant.heading) * reach, b.ant.y + Math.sin(b.ant.heading) * reach - fs0 * 0.5)
    }
    ctx.shadowBlur = 0
    ctx.font = `${fs0}px ${layer.font}`
    for (const p of fx) {
      const k = p.t / p.life
      if (p.kind === 'ring') {
        const r = p.r * (1 - Math.pow(1 - k, 2))
        const n = Math.max(12, Math.round(r / (fs0 * 0.8)))
        ctx.globalAlpha = (1 - k) * 0.8
        ctx.fillStyle = FIGHT.alarmColor
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU
          ctx.fillText(FIGHT.alarmLetters[i % FIGHT.alarmLetters.length], p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.9)
        }
      } else {
        ctx.globalAlpha = 1 - k
        ctx.fillStyle = p.kind === 'x' ? FIGHT.hurtColor : FIGHT.biteColor
        ctx.fillText(p.ch, p.x + p.vx * p.t, p.y + p.vy * p.t)
      }
    }
    ctx.globalAlpha = 1
    if (FIGHT.showText) {
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.font = `12px ${layer.font}`
      ctx.fillStyle = '#9a9a9a'
      const ants = bodies.filter((b) => b.ant)
      const alive = ants.filter((b) => b.f.alive).length
      ctx.fillText(`ants ${alive}/${Math.round(FIGHT.ants)}   beetle ${Math.ceil(bugB.f.hp)}/${bugB.f.maxHp}   food ${food}${carcass ? `   carcass ${carcass.left}/${carcass.total} left` : ''}`, 12, 10)
      if (result) {
        ctx.fillStyle = '#ffffff'
        ctx.font = `15px ${layer.font}`
        ctx.fillText(result === 'won' ? 'the colony won' : result === 'lost' ? 'the beetle won' : 'the beetle ate the food and left', 12, 30)
      }
    }
  }

  ;(globalThis as unknown as { __antFight: unknown }).__antFight = { FIGHT, reset: () => reset(), state: () => ({ food, result, ants: bodies.filter((b) => b.ant && b.f.alive).length, bugHp: bodies.find((b) => b.bug)?.f.hp ?? 0 }) } // (tests)
  const ro = new ResizeObserver(() => { layer.resize(); reset() })
  ro.observe(canvas)
  raf = requestAnimationFrame(frame)
  return {
    stop: () => { cancelAnimationFrame(raf); ro.disconnect() },
    newFight: reset,
  }
}
