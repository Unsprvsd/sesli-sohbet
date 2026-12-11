// ANT WAR — the studio arena for colony against colony (combat system, step 1b): two colonies of the
// same ants in two colours, each with a food pile of its own. A few scouts of each colony wander into the
// middle field; when scouts of the two colonies see each other, the alarm spreads through each colony and
// everybody runs to the nearest enemy. Rules: antcombat.ts (stepWar), look: like the beetle arena.
// Studio only. Settings: WAR below (WAR.combat = its own copy of COMBAT), final values: final.json "antwar".

import { applyFinal } from '../tune'
import { ANTV2, AntV2, AntV2Layer, antV2Length } from './antv2'
import { COMBAT, fleeSpot as _flee, makeFighter, nearestEnemy, stepWar, type Fighter } from './antcombat'

type P2 = [number, number]

export const WAR = {
  antsA: 6, // blue colony (left)
  antsB: 6, // red colony (right)
  scouts: 2, // ants of each colony that wander into the middle field
  runMul: 1.7,
  corpseTime: 25,
  autoRestart: true,
  timeScale: 1,
  endAfter: 8, // the fight is over when nobody has been alerted for this many seconds
  colorA: '#6ec6ff',
  colorB: '#ff7a6a',
  hurtColor: '#ffffff', // flash after a bite
  hpDim: 0.4,
  deadColor: '#6a6a6a',
  biteColor: '#ffe3a8',
  sparks: 4,
  alarmLetters: '·.:o',
  foodColor: '#ffb347',
  food: 10, // each colony's pile (just to look like a home)
  showText: true,
  combat: { ...COMBAT },
}
applyFinal(WAR, 'antwar')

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

type Body = { f: Fighter; ant: AntV2; deadT: number; goal: P2; wait: number; scout: boolean }
type Fx = { x: number; y: number; t: number; life: number; kind: 'spark' | 'ring' | 'x'; ch: string; vx: number; vy: number; r: number; colony: number }

export function startAntWar(canvas: HTMLCanvasElement) {
  const layer = new AntV2Layer(canvas)
  const ctx = canvas.getContext('2d')!
  let bodies: Body[] = []
  let fx: Fx[] = []
  let result = '', resultT = 0, idSeq = 0
  let engaged = false // the alarm has been raised at least once
  let quietT = 0 // seconds since nobody is alerted any more
  let homes: P2[] = [[0, 0], [0, 0]]
  let raf = 0, last = performance.now()
  const unit = () => antV2Length() * layer.H
  const colorOfColony = (c: number) => (c === 0 ? WAR.colorA : WAR.colorB)

  const reset = () => {
    const W = layer.W, H = layer.H
    if (!W || !H) return
    bodies = []
    fx = []
    idSeq = 0
    result = ''
    resultT = 0
    engaged = false
    quietT = 0
    homes = [[W * 0.13, H * 0.5], [W * 0.87, H * 0.5]]
    const counts = [Math.max(0, Math.round(WAR.antsA)), Math.max(0, Math.round(WAR.antsB))]
    for (let c = 0; c < 2; c++) {
      for (let i = 0; i < counts[c]; i++) {
        const ant = new AntV2()
        const side = c === 0 ? 1 : -1
        const x = homes[c][0] + side * (0.02 + hash(i, 3 + c) * 0.14) * W, y = homes[c][1] + (hash(i, 7 + c) - 0.5) * H * 0.5
        ant.place(x, y, c === 0 ? 0 : Math.PI, H)
        const f = makeFighter(idSeq++, 'ant', x, y, 0, WAR.combat.antHp)
        f.colony = c
        bodies.push({ f, ant, deadT: 0, goal: [x, y], wait: hash(i, 5) * 2, scout: i < Math.round(WAR.scouts) })
      }
    }
  }

  const find = (a: AntV2) => bodies.find((b) => b.ant === a)
  layer.colorOf = (a) => {
    const b = find(a)
    if (!b) return null
    const f = b.f
    if (!f.alive) return WAR.deadColor
    return mix(colorOfColony(f.colony), WAR.hurtColor, Math.min(1, f.hurt), lerp(WAR.hpDim, 1, f.hp / f.maxHp))
  }
  layer.alphaOf = (a) => {
    const b = find(a)
    if (!b || b.f.alive) return 1
    const T = WAR.corpseTime
    return T > 0 ? Math.max(0.15, Math.min(0.55, (T - b.deadT) / 5)) : 0.5
  }

  const sim = (dt: number) => {
    const W = layer.W, H = layer.H, u = unit(), C = WAR.combat
    const fs = bodies.map((b) => b.f)
    for (const b of bodies) { b.f.x = b.ant.x; b.f.y = b.ant.y }
    for (const e of stepWar(fs, dt, u, C)) {
      if (e.kind === 'bite') {
        for (let i = 0; i < Math.round(WAR.sparks); i++) {
          const a = Math.random() * TAU
          fx.push({ x: e.x, y: e.y, t: 0, life: 0.35 + Math.random() * 0.3, kind: 'spark', ch: "*+'`.x"[Math.floor(Math.random() * 6)], vx: Math.cos(a) * u * 1.1, vy: Math.sin(a) * u * 1.1, r: 0, colony: 0 })
        }
      } else if (e.kind === 'die') {
        fx.push({ x: e.x, y: e.y, t: 0, life: 0.9, kind: 'x', ch: 'x', vx: 0, vy: -u * 0.3, r: 0, colony: 0 })
      } else {
        const who = bodies.find((b) => b.f.id === e.id)
        fx.push({ x: e.x, y: e.y, t: 0, life: 0.9, kind: 'ring', ch: '', vx: 0, vy: 0, r: C.alarmRadius * u * 0.5, colony: who?.f.colony ?? 0 })
      }
    }
    const antSpeed = ANTV2.speed * W
    for (const b of bodies) {
      const ant = b.ant, f = b.f
      if (!f.alive) { b.deadT += dt; ant.rest(dt, H); continue }
      ant.chat = f.alert > 0 ? 1 : 0
      const enemy = nearestEnemy(f, fs)
      if (enemy && f.fleeing) {
        const g = _flee(f, enemy, u)
        ant.walkTo(dt, H, g[0], g[1], antSpeed * WAR.runMul * 1.2, u * 0.2)
      } else if (enemy && f.alert > 0) {
        // run at the nearest enemy and stop just in biting reach, facing it
        const d = Math.hypot(enemy.x - ant.x, enemy.y - ant.y)
        const stop = C.antReach * u * 0.6
        if (d > stop) {
          const k = (d - stop) / d
          ant.walkTo(dt, H, ant.x + (enemy.x - ant.x) * k, ant.y + (enemy.y - ant.y) * k, antSpeed * WAR.runMul, u * 0.1)
        } else {
          const da = wrap(Math.atan2(enemy.y - ant.y, enemy.x - ant.x) - ant.heading)
          ant.heading += Math.max(-ANTV2.turn * 2 * dt, Math.min(ANTV2.turn * 2 * dt, da))
          ant.rest(dt, H)
        }
      } else if (b.wait > 0) { b.wait -= dt; ant.rest(dt, H) } else {
        const arrived = ant.walkTo(dt, H, b.goal[0], b.goal[1], antSpeed * (b.scout ? 0.7 : 0.5), u * 0.3)
        if (arrived) {
          const h = homes[f.colony]
          b.goal = b.scout
            ? [W * (0.28 + Math.random() * 0.44), H * (0.15 + Math.random() * 0.7)] // scouts: the middle field
            : [h[0] + (f.colony === 0 ? 1 : -1) * Math.random() * W * 0.2, h[1] + (Math.random() - 0.5) * H * 0.45]
          b.wait = 0.2 + Math.random() * (b.scout ? 0.8 : 2)
        }
      }
    }
    if (!result) {
      const a = bodies.filter((b) => b.f.colony === 0 && b.f.alive).length
      const r = bodies.filter((b) => b.f.colony === 1 && b.f.alive).length
      if (a === 0 && r === 0) result = 'both colonies were wiped out'
      else if (r === 0) result = 'the blue colony won'
      else if (a === 0) result = 'the red colony won'
      else {
        // a fight that has calmed down: whoever has more ants left has won it
        if (bodies.some((b) => b.f.alive && b.f.alert > 0)) { engaged = true; quietT = 0 } else if (engaged) quietT += dt
        if (engaged && quietT > WAR.endAfter) result = a > r ? `the blue colony won the fight (${a} - ${r})` : r > a ? `the red colony won the fight (${r} - ${a})` : `a draw (${a} - ${r})`
      }
    }
    if (result) {
      resultT += dt
      if (WAR.autoRestart && resultT > 6) reset()
    }
    if (WAR.corpseTime > 0) bodies = bodies.filter((b) => b.f.alive || b.deadT < WAR.corpseTime)
    for (const p of fx) p.t += dt
    fx = fx.filter((p) => p.t < p.life)
  }

  const render = () => {
    layer.ants = bodies.map((b) => b.ant)
    layer.draw()
    const fs0 = ANTV2.fontSize
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    // each colony's pile (its home)
    ctx.font = `${Math.round(fs0 * 1.3)}px ${layer.font}`
    for (let c = 0; c < 2; c++) {
      ctx.shadowColor = colorOfColony(c)
      ctx.shadowBlur = 6
      ctx.fillStyle = WAR.foodColor
      for (let i = 0; i < Math.round(WAR.food); i++) {
        const row = Math.floor(i / 4), col = i % 4
        ctx.fillText(i % 3 === 0 ? 'O' : 'o', homes[c][0] + (col - 1.5 + (row % 2) * 0.5) * fs0 * 1.05, homes[c][1] - row * fs0 * 1.05)
      }
    }
    ctx.shadowBlur = 0
    ctx.font = `${fs0}px ${layer.font}`
    for (const p of fx) {
      const k = p.t / p.life
      if (p.kind === 'ring') {
        const r = p.r * (1 - Math.pow(1 - k, 2))
        const n = Math.max(12, Math.round(r / (fs0 * 0.8)))
        ctx.globalAlpha = (1 - k) * 0.8
        ctx.fillStyle = colorOfColony(p.colony)
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU
          ctx.fillText(WAR.alarmLetters[i % WAR.alarmLetters.length], p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.9)
        }
      } else {
        ctx.globalAlpha = 1 - k
        ctx.fillStyle = p.kind === 'x' ? WAR.hurtColor : WAR.biteColor
        ctx.fillText(p.ch, p.x + p.vx * p.t, p.y + p.vy * p.t)
      }
    }
    ctx.globalAlpha = 1
    if (WAR.showText) {
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.font = `12px ${layer.font}`
      const a = bodies.filter((b) => b.f.colony === 0 && b.f.alive).length
      const r = bodies.filter((b) => b.f.colony === 1 && b.f.alive).length
      ctx.fillStyle = WAR.colorA
      ctx.fillText(`blue ${a}/${Math.round(WAR.antsA)}`, 12, 10)
      ctx.fillStyle = WAR.colorB
      ctx.fillText(`red ${r}/${Math.round(WAR.antsB)}`, 110, 10)
      if (result) {
        ctx.fillStyle = '#ffffff'
        ctx.font = `15px ${layer.font}`
        ctx.fillText(result, 12, 30)
      }
    }
  }

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const real = Math.min(0.1, (now - last) / 1000) * Math.max(0.05, WAR.timeScale)
    last = now
    if (!layer.W || !layer.H) return
    if (!bodies.length) reset()
    const n = Math.max(1, Math.ceil(real / 0.05))
    for (let i = 0; i < n; i++) sim(real / n)
    render()
  }

  ;(globalThis as unknown as { __antWar: unknown }).__antWar = { WAR, reset: () => reset(), state: () => ({ alerted: bodies.filter((b) => b.f.alive && b.f.alert > 0).length, fleeing: bodies.filter((b) => b.f.alive && b.f.fleeing).length, result, blue: bodies.filter((b) => b.f.colony === 0 && b.f.alive).length, red: bodies.filter((b) => b.f.colony === 1 && b.f.alive).length }) } // (tests)
  const ro = new ResizeObserver(() => { layer.resize(); reset() })
  ro.observe(canvas)
  raf = requestAnimationFrame(frame)
  return {
    stop: () => { cancelAnimationFrame(raf); ro.disconnect() },
    newWar: reset,
  }
}
