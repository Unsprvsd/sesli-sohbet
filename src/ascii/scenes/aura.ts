// AURA (betta): while the fish swims, short glowing letter rings leave its tail, like a tiny
// double-click wave. ONLY a picture: it never touches the waves of the tank (wave.ts), so other
// fish do not flee and plants do not bend. The rings stay where they were born, the fish swims on.

import type { Fish2 } from './fish2'

export type AuraSettings = {
  aura: number // how bright (0 = off)
  auraRate: number // rings per second while it swims
  auraLife: number // seconds one ring lives
  auraSpeed: number // how fast it spreads (fish lengths per second)
  auraShape: number // 0 = perfect circle, higher = more uneven, like a ripple bent by the water
  auraRings: number // thin rings close together
  auraColor: string
  auraLight: string // the first moment of a ring
}

type Puff = { x: number; y: number; bx: number; by: number; len: number; zn: number; age: number; seed: number; S: AuraSettings; fog: number }

export class Aura {
  private puffs: Puff[] = []
  private wait = new WeakMap<Fish2, number>()

  /** every frame for every fish; len = one fish length in px */
  emit(f: Fish2, dt: number, len: number, S: AuraSettings) {
    if (S.aura <= 0 || S.auraRate <= 0) return
    const pace = f.pace // 1 = normal swimming, more when it darts
    if (pace < 0.35) return // resting: no aura
    let w = (this.wait.get(f) ?? 0.3) - dt * Math.min(1.3, 0.5 + 0.5 * pace)
    if (w <= 0) {
      w = (0.85 + 0.3 * Math.random()) / S.auraRate
      // towards the tail, as we see it (short when the fish faces us)
      const bx = -Math.cos(f.yaw) * Math.cos(f.pitch), by = Math.sin(f.pitch) * Math.abs(Math.cos(f.yaw))
      this.puffs.push({ x: f.x + bx * len * 0.36, y: f.y + by * len * 0.36, bx, by, len, zn: f.zn, age: 0, seed: Math.random() * 100, S, fog: 1 - 0.5 * f.zn })
      if (this.puffs.length > 60) this.puffs.shift()
    }
    this.wait.set(f, w)
  }

  step(dt: number) {
    if (!this.puffs.length) return
    for (const p of this.puffs) p.age += dt
    this.puffs = this.puffs.filter((p) => p.age < p.S.auraLife)
  }

  /** draw under the fish; hid = a plant / stone is in front, or outside the water */
  draw(ctx: CanvasRenderingContext2D, gx: CanvasRenderingContext2D, font: string, size: number, hid: (x: number, y: number, zn: number) => boolean) {
    if (!this.puffs.length) return
    ctx.save()
    gx.save()
    ctx.font = gx.font = `${size}px ${font}`
    ctx.textAlign = gx.textAlign = 'center'
    ctx.textBaseline = gx.textBaseline = 'middle'
    for (const p of this.puffs) {
      const { S } = p
      const t = p.age / S.auraLife
      const grow = S.auraSpeed * p.age * (1 - 0.25 * t) // spreads evenly, a bit slower at the end
      // its own uneven shape: soft bulges that slowly change while it spreads
      const e = S.auraShape, q = p.seed, drift = p.age * 0.9
      const shape = (th: number, k: number) =>
        1 + e * (0.17 * Math.sin(2 * th + q + drift + k * 0.25) + 0.11 * Math.sin(3 * th - q * 1.7 - drift * 1.3 + k * 0.4) + 0.05 * Math.sin(5 * th + q * 2.9 + drift * 2 - k * 0.6))
      const fade = Math.min(1, t * 6) * Math.pow(1 - t, 1.3) // lights up at once, then fades
      const n = Math.max(1, Math.round(S.auraRings))
      for (let k = 0; k < n; k++) {
        const R = p.len * (0.1 + grow) - k * size * 2.2
        if (R < size) continue
        const base = S.aura * fade * p.fog * (1 - (0.5 * k) / n)
        if (base < 0.03) continue
        ctx.fillStyle = gx.fillStyle = t < 0.35 ? S.auraLight : S.auraColor
        const m = Math.ceil((2 * Math.PI * R) / (size * 1.1))
        for (let i = 0; i < m; i++) {
          const th = (i / m) * 2 * Math.PI
          const c = Math.cos(th), s = Math.sin(th)
          // clear behind the fish, almost nothing in front of it
          const back = 0.5 + 0.5 * (c * p.bx + s * p.by)
          const b = base * (0.1 + 0.9 * back)
          if (b < 0.03) continue
          const r = R * shape(th, k)
          const x = p.x + c * r, y = p.y + s * r * 0.92
          if (hid(x, y, p.zn)) continue
          // the letter follows the bent line, not the circle: n = the way the line faces here
          const turn = Math.atan2(R * shape(th + 0.05, k) - r, 0.05 * r)
          const nc = Math.cos(th - turn), ns = Math.sin(th - turn)
          const ch = Math.abs(nc) > 0.92 ? (nc > 0 ? ')' : '(') : Math.abs(ns) > 0.92 ? '~' : nc * ns > 0 ? '/' : '\\'
          ctx.globalAlpha = gx.globalAlpha = Math.min(1, b)
          ctx.fillText(ch, x, y)
          if (b > 0.5) ctx.fillText(ch, x, y) // twice = thin letters look brighter
          gx.fillText(ch, x, y)
        }
      }
    }
    ctx.restore()
    gx.restore()
  }
}
