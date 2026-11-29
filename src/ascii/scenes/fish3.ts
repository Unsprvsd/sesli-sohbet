// FISH v3 — the clownfish built like the aquarium decor (plants, stones, wood): from SHAPES,
// letter by letter, each letter with its own colour from a gradient, soft glow, a few
// letters flashing now and then. No video sheet.
//   - swimming (path, turning, up / down, depth, bubbles): the same as fish v2 (Fish2 object)
//   - the body: a flat 3D fish (oval body + thickness, tail fin, top / bottom fins, side fin,
//     eye). Every frame its surface points are turned to the fish's heading + nose angle,
//     the tail beats (the back half bends), the side fin flaps, and each point lands in a
//     letter cell; the nearest point wins. The letter grid moves WITH the fish (smooth, like
//     the plant letters).
//   - colour: orange body = dark orange -> orange -> light orange by the light on it,
//     white bands white -> blue-grey, thin dark edges, fins see-through orange.
// Settings: FISH3 below (final values: src/ascii/final.json, key "fish3").

import { applyFinal } from '../tune'
import { FISH2, Fish2 } from './fish2'

export const FISH3 = {
  fontSize: 5, // letter size (same as the decor)
  lineHeight: 1.15,
  // ---- colours: letter by letter gradient ----
  orangeDark: '#b8370b', // orange in the shadow
  orange: '#ff7517',
  orangeLight: '#ffc66e', // orange in the light
  white: '#ffffff',
  whiteShade: '#93abc4', // white band in the shadow
  edge: '#4a1608', // thin dark edges of the bands and fins
  bright: 1.1,
  rim: 0.3, // extra light on the outline
  glow: 6, // soft glow (px, 0 = off)
  twinkle: 0.1, // part of the letters that flash now and then (like the moss lights)
  twinkleSpeed: 0.9,
  lightColor: '#fff2d8',
  solid: 1, // dark body behind the letters (the tank does not show through)
  bodyColor: '#020403',
  // ---- letters ----
  letters: ":;=+*xo%#", // orange body, dark -> bright
  rimLetters: 'oe', // outline (like the leaf edges)
  whiteLetters: 'oO0@',
  finLetters: '-~=', // fins (like the leaf insides)
  // ---- shape + motion ----
  thick: 1, // body thickness
  tailBeat: 0.6, // how far the tail swings
  beatSpeed: 1, // tail beats per second (at normal speed)
  finFlap: 0.7, // side fin flapping
}
applyFinal(FISH3, 'fish3')

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const hash = (a: number, b: number, k = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453
  return s - Math.floor(s)
}
const hex = (h: string) => {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
const rgb = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`

// ---------------------------------------------------------------- the shape
// fish coordinates: a = along (-1 tail end .. +1 nose), b = up (-1 .. 1), c = side (thickness);
// all as parts of half the fish length.
/** half height of the body at a (0 = no body) */
const bodyH = (a: number) => {
  if (a < -0.68 || a > 1) return 0
  const e = 0.37 * Math.sqrt(Math.max(0, 1 - ((a - 0.18) / 0.84) ** 2))
  return Math.max(a < -0.3 ? 0.12 : 0, e) // narrow tail root
}
/** half thickness at (a, b) */
const thickAt = (a: number, b: number) => {
  const h = bodyH(a)
  if (!h) return 0
  const T = 0.15 * FISH3.thick * Math.min(1, h / 0.26)
  return T * Math.sqrt(Math.max(0, 1 - (b / h) ** 2))
}
// part codes
const ORANGE = 1, WHITE = 2, EDGE = 3, FIN = 4, FIN_EDGE = 5, EYE = 6, GLINT = 7
/** body part at (a, b): white bands with thin dark edges, the eye */
const bodyPart = (a: number, b: number) => {
  const h = bodyH(a) || 1
  const q = (b / h) ** 2 // 0 middle .. 1 top / bottom
  // eye
  const ed = Math.hypot((a - 0.72) / 1, (b - 0.1) / 1)
  if (ed < 0.022) return GLINT
  if (ed < 0.075) return EYE
  if (ed < 0.095) return EDGE
  // bands: centre line + half width; the middle one bulges forward in the middle
  const bands: [number, number][] = [
    [0.5 + 0.07 * q, 0.06], // head band (curved)
    [-0.04 + 0.1 * (1 - q), 0.065], // middle band
    [-0.6, 0.045], // tail root band
  ]
  for (const [ac, w] of bands) {
    const d = Math.abs(a - ac)
    if (d < w) return WHITE
    if (d < w + 0.022) return EDGE
  }
  return ORANGE
}

type Cell = { z: number; part: number; shade: number; a: number; b: number }

// ---------------------------------------------------------------- the layer
export class Fish3Layer {
  fish: Fish2[] = []
  marks: { x: number; y: number; ch: string }[] = []
  surfaceAt: ((z: number) => number) | null = null
  W = 0
  H = 0
  cellW = 3
  lineH = 6
  private ctx: CanvasRenderingContext2D
  private glowCv = document.createElement('canvas')
  private gx = this.glowCv.getContext('2d')!
  private font: string
  private beat = new WeakMap<Fish2, { ph: number; fl: number; x: number; y: number; z: number }>()
  private key = ''

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!
    this.font = getComputedStyle(canvas).fontFamily || 'monospace'
    this.resize()
  }

  resize() {
    const S = FISH3
    const { canvas, ctx } = this
    this.W = canvas.clientWidth
    this.H = canvas.clientHeight
    const dpr = window.devicePixelRatio || 1
    canvas.width = this.W * dpr
    canvas.height = this.H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.font = `${S.fontSize}px ${this.font}`
    ctx.textBaseline = 'top'
    this.cellW = ctx.measureText('M').width || 3
    this.lineH = Math.max(2, Math.round(S.fontSize * S.lineHeight))
    this.glowCv.width = Math.max(1, Math.ceil(this.W / 4))
    this.glowCv.height = Math.max(1, Math.ceil(this.H / 4))
    this.gx.setTransform(0.25, 0, 0, 0.25, 0, 0)
    this.gx.textBaseline = 'top'
    this.key = [S.fontSize, S.lineHeight, document.fonts?.status].join('|')
  }

  hitTest(x: number, y: number): Fish2 | null {
    return this.fish.find((f) => Math.hypot(x - f.x, y - f.y) <= FISH2.hitRadius * FISH2.size * this.H * f.scale()) ?? null
  }

  update(dt: number) {
    for (const f of this.fish) {
      f.surfaceAt = this.surfaceAt
      f.update(dt, this.W, this.H)
      // tail beat: faster when it swims fast or turns
      let st = this.beat.get(f)
      if (!st) {
        st = { ph: Math.random(), fl: Math.random(), x: f.x, y: f.y, z: f.zPos }
        this.beat.set(f, st)
      }
      const v = Math.hypot(f.x - st.x, f.y - st.y, f.zPos - st.z) / Math.max(1e-3, dt) / Math.max(1, FISH2.speed * this.H)
      st.x = f.x
      st.y = f.y
      st.z = f.zPos
      const rate = FISH3.beatSpeed * (0.45 + 0.7 * Math.min(1.6, v) + Math.min(0.6, Math.abs(f.yawRate)))
      st.ph = (st.ph + dt * rate) % 1
      st.fl = (st.fl + dt * (0.9 + 0.5 * Math.min(1.5, v))) % 1
    }
  }

  /** all letter cells of one fish, around its middle (cx, cy = cells from the middle) */
  private cells(f: Fish2) {
    const S = FISH3
    const { cellW, lineH } = this
    const L2 = (FISH2.size * this.H * f.scale()) / 2 // half length in px
    const st = this.beat.get(f) ?? { ph: 0, fl: 0 }
    const map = new Map<number, Cell>()
    const key = (cx: number, cy: number) => (cx + 512) * 1024 + (cy + 512)
    // heading + nose angle -> directions (x right, y up, z away from us)
    const cy0 = Math.cos(f.yaw), sy0 = Math.sin(f.yaw)
    const cp = Math.cos(f.pitch), sp = Math.sin(f.pitch)
    const d = [cy0 * cp, sp, -sy0 * cp] // nose
    const up = [-cy0 * sp, cp, sy0 * sp]
    const sd = [sy0, 0, cy0] // side
    const Lw = [-0.35, 0.75, -0.55] // light: from above, in front, a bit left
    const ll = Math.hypot(Lw[0], Lw[1], Lw[2])
    const tailT = st.ph * Math.PI * 2
    const A0 = 0.15 // the body bends behind this point
    const put = (a: number, b: number, c: number, part: number, n: number[] | null) => {
      // tail beat: the back half turns sideways, more towards the tail end
      if (a < A0) {
        const k = (A0 - a) / 1.15
        const th = S.tailBeat * 0.55 * k ** 1.5 * Math.sin(tailT - (A0 - a) * 2.6)
        const ra = a - A0
        a = A0 + ra * Math.cos(th)
        c = c + ra * Math.sin(th)
      }
      const X = (a * d[0] + b * up[0] + c * sd[0]) * L2
      const Y = (a * d[1] + b * up[1] + c * sd[1]) * L2
      const Z = (a * d[2] + b * up[2] + c * sd[2]) * L2
      const cx = Math.round(X / cellW), cy = Math.round(-Y / lineH)
      const kk = key(cx, cy)
      const old = map.get(kk)
      if (old && old.z <= Z) return
      let shade: number
      if (n) {
        const nx = n[0] * d[0] + n[1] * up[0] + n[2] * sd[0]
        const ny = n[0] * d[1] + n[1] * up[1] + n[2] * sd[1]
        const nz = n[0] * d[2] + n[1] * up[2] + n[2] * sd[2]
        shade = clamp01(0.18 + 0.82 * Math.max(0, (nx * Lw[0] + ny * Lw[1] + nz * Lw[2]) / ll))
      } else shade = 0.55 + 0.25 * b // fins: lighter at the top
      map.set(kk, { z: Z, part, shade, a, b })
    }
    // sample spacing: about half a letter
    const step = (0.45 * Math.min(cellW, lineH)) / Math.max(1, L2)
    // body, both sides
    for (let a = -0.68; a <= 1; a += step) {
      const h = bodyH(a)
      if (!h) continue
      for (let b = -h; b <= h; b += step) {
        const t = thickAt(a, b)
        const part = bodyPart(a, b)
        // normal from the thickness slope
        const ta = (thickAt(a + 0.02, b) - thickAt(a - 0.02, b)) / 0.04
        const tb = (thickAt(a, b + 0.02) - thickAt(a, b - 0.02)) / 0.04
        for (const sg of [-1, 1]) {
          const n = [-ta * sg, -tb * sg, sg]
          const nl = Math.hypot(n[0], n[1], n[2])
          put(a, b, sg * t, part, [n[0] / nl, n[1] / nl, n[2] / nl])
        }
      }
    }
    // tail fin (flat, rounded end, dark edge, white root band is on the body)
    for (let a = -1; a < -0.66; a += step) {
      const k = (-0.66 - a) / 0.34
      const hh = 0.12 + 0.26 * k ** 0.8
      for (let b = -hh; b <= hh; b += step) {
        const end = -0.95 - 0.05 * (1 - (b / 0.38) ** 2)
        if (a < end) continue
        const edge = a < end + 0.05 || Math.abs(b) > hh - 0.03
        put(a, b, 0, edge ? FIN_EDGE : FIN, null)
      }
    }
    // top fin (two parts: a notch in the middle), bottom fins
    const fin = (a0: number, a1: number, height: number, top: boolean, notch = false) => {
      for (let a = a0; a <= a1; a += step) {
        let fh = height * Math.sin((Math.PI * (a - a0)) / (a1 - a0)) ** 0.6
        if (notch) fh *= 1 - 0.4 * Math.exp(-(((a - 0.02) / 0.08) ** 2))
        fh *= 1 + 0.08 * Math.sin(st.fl * Math.PI * 2 + a * 6) * S.finFlap // soft ripple
        const h = bodyH(a) * 0.92
        for (let e = 0; e <= fh; e += step) {
          const b = top ? h + e : -h - e
          put(a, b, 0, e > fh - 0.03 ? FIN_EDGE : FIN, null)
        }
      }
    }
    fin(-0.52, 0.42, 0.17, true, true)
    fin(-0.5, -0.08, 0.15, false)
    fin(0.12, 0.34, 0.11, false)
    // side fins (both sides): a fan from behind the head, flapping out and in
    const flap = Math.sin(st.fl * Math.PI * 2) * S.finFlap
    for (const sg of [-1, 1]) {
      const pa = 0.4, pb = -0.06
      const base = thickAt(pa, pb) + 0.02
      for (let r = 0; r <= 0.22; r += step)
        for (let ang = -0.9; ang <= 0.5; ang += step / Math.max(0.05, r + 0.05)) {
          const a = pa - Math.cos(ang) * r
          const b = pb + Math.sin(ang) * r * 0.9
          const out = sg * (base + r * (0.35 + 0.35 * flap))
          put(a, b, out, r > 0.19 ? FIN_EDGE : FIN, null)
        }
    }
    return map
  }

  draw(time: number) {
    const S = FISH3
    const { ctx, cellW, lineH } = this
    if (this.key !== [S.fontSize, S.lineHeight, document.fonts?.status].join('|')) this.resize()
    ctx.clearRect(0, 0, this.W, this.H)
    const gx = this.gx
    gx.save()
    gx.setTransform(1, 0, 0, 1, 0, 0)
    gx.clearRect(0, 0, this.glowCv.width, this.glowCv.height)
    gx.restore()
    gx.font = ctx.font = `${S.fontSize}px ${this.font}`
    // colour tables (letter by letter gradient, 16 steps each)
    const oD = hex(S.orangeDark), oM = hex(S.orange), oL = hex(S.orangeLight)
    const wS = hex(S.whiteShade), wW = hex(S.white)
    const STEPS = 16
    const orangeAt = (t: number) => (t < 0.5 ? mix(oD, oM, t * 2) : mix(oM, oL, (t - 0.5) * 2))
    const oTab = Array.from({ length: STEPS }, (_, i) => rgb(orangeAt(i / (STEPS - 1))))
    const wTab = Array.from({ length: STEPS }, (_, i) => rgb(mix(wS, wW, i / (STEPS - 1))))
    const step = (t: number) => Math.min(STEPS - 1, Math.max(0, Math.round(clamp01(t) * (STEPS - 1))))
    const letter = (set: string, t: number) => set[Math.min(set.length - 1, Math.floor(clamp01(t) * set.length))]

    const order = [...this.fish].sort((p, q) => q.zPos - p.zPos) // far ones first
    for (const f of order) {
      const map = this.cells(f)
      const fog = 1 - 0.6 * FISH2.depth * f.zn
      // the letter grid moves with the fish
      const ox = f.x, oy = f.y
      const has = (cx: number, cy: number) => map.has((cx + 512) * 1024 + (cy + 512))
      type Out = { x: number; y: number; ch: string; col: string; a: number; glow: boolean }
      const outs: Out[] = []
      for (const [kk, c] of map) {
        const cx = Math.floor(kk / 1024) - 512, cy = (kk % 1024) - 512
        const x = ox + cx * cellW - cellW / 2, y = oy + cy * lineH - lineH / 2
        const rim = !has(cx - 1, cy) || !has(cx + 1, cy) || !has(cx, cy - 1) || !has(cx, cy + 1)
        let t = clamp01(c.shade * S.bright + (rim ? S.rim : 0))
        // a few letters flash now and then (fixed on the body, like the moss lights)
        if (S.twinkle > 0 && (c.part === ORANGE || c.part === WHITE)) {
          const h1 = hash(Math.round(c.a * 30), Math.round(c.b * 30), 1), h2 = hash(Math.round(c.a * 30), Math.round(c.b * 30), 2)
          if (h2 < S.twinkle) {
            const w = Math.max(0, Math.sin(time * S.twinkleSpeed * (0.6 + 0.8 * h1) + h1 * 40 + h2 * 17))
            if (w * w * w > 0.35) {
              outs.push({ x, y, ch: '*', col: S.lightColor, a: fog, glow: true })
              continue
            }
          }
        }
        switch (c.part) {
          case ORANGE:
            outs.push({ x, y, ch: rim ? letter(S.rimLetters, hash(cx, cy)) : letter(S.letters, t), col: oTab[step(t)], a: fog, glow: t > 0.55 })
            break
          case WHITE:
            outs.push({ x, y, ch: letter(S.whiteLetters, t), col: wTab[step(t)], a: fog, glow: true })
            break
          case EDGE:
            outs.push({ x, y, ch: '.', col: S.edge, a: fog * 0.9, glow: false })
            break
          case FIN:
            t = clamp01(c.shade * S.bright)
            outs.push({ x, y, ch: rim ? letter(S.rimLetters, hash(cx, cy)) : letter(S.finLetters, hash(cx, cy, 3)), col: oTab[step(0.35 + 0.6 * t)], a: fog * 0.8, glow: rim })
            break
          case FIN_EDGE:
            outs.push({ x, y, ch: ':', col: S.edge, a: fog, glow: false })
            break
          case EYE:
            break // dark (the body behind it is dark)
          case GLINT:
            outs.push({ x, y, ch: 'o', col: S.white, a: fog, glow: true })
            break
        }
      }
      // solid body: the tank does not show through the fish
      if (S.solid > 0) {
        ctx.globalAlpha = Math.min(1, S.solid)
        ctx.fillStyle = S.bodyColor
        for (const kk of map.keys()) {
          const cx = Math.floor(kk / 1024) - 512, cy = (kk % 1024) - 512
          ctx.fillRect(ox + cx * cellW - cellW / 2 - 0.5, oy + cy * lineH - lineH / 2, cellW + 1, lineH)
        }
      }
      // letters, same colour together
      outs.sort((p, q) => (p.col < q.col ? -1 : p.col > q.col ? 1 : 0))
      let last = ''
      for (const o of outs) {
        if (o.col !== last) {
          ctx.fillStyle = gx.fillStyle = o.col
          last = o.col
        }
        ctx.globalAlpha = o.a
        ctx.fillText(o.ch, o.x, o.y)
        if (o.glow && S.glow > 0) {
          gx.globalAlpha = o.a
          gx.fillText(o.ch, o.x, o.y)
        }
      }
      ctx.globalAlpha = 1
    }
    // glow: the bright letters drawn small, stretched back up, added as light
    if (S.glow > 0) {
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = Math.min(1, S.glow / 8)
      ctx.drawImage(this.glowCv, -2, -2, this.W + 4, this.H + 4)
      if (S.glow > 8) {
        ctx.globalAlpha = Math.min(1, (S.glow - 8) / 8)
        ctx.drawImage(this.glowCv, -6, -6, this.W + 12, this.H + 12)
      }
      ctx.restore()
    }
    // bubbles + food
    ctx.fillStyle = '#9fc4d6'
    ctx.globalAlpha = 0.8
    for (const f of this.fish)
      for (const bb of f.bubbles) {
        if (bb.age < 0) continue
        ctx.fillText(bb.age < 1.2 ? '.' : bb.r < 0.5 ? 'o' : 'O', bb.x, bb.y)
      }
    ctx.fillStyle = '#d8c8a0'
    for (const mk of this.marks) ctx.fillText(mk.ch, mk.x, mk.y)
    ctx.globalAlpha = 1
  }
}

// ============================ studio runner ==============================

export function startFish3(canvas: HTMLCanvasElement) {
  const layer = new Fish3Layer(canvas)
  if (import.meta.env.DEV) (window as unknown as { __studioFish3: Fish3Layer }).__studioFish3 = layer
  let raf = 0, last = performance.now(), wait = 0.3
  const spawn = () => {
    layer.fish = [new Fish2(layer.W, layer.H, 'clown-video')]
  }
  let food: { x: number; y: number; t: number } | null = null
  const feedStep = (dt: number) => {
    const f = layer.fish[0]
    if (!food || !f) {
      if (f) f.goal = null
      layer.marks = []
      return
    }
    food.t += dt
    f.goal = { x: food.x, y: food.y }
    f.boost = 1.8
    layer.marks = [{ x: food.x, y: food.y, ch: 'o' }]
    const mo = f.mouth(layer.H)
    if (Math.hypot(mo.x - food.x, mo.y - food.y) < FISH2.size * layer.H * 0.15 || food.t > 12) {
      if (food.t <= 12) f.puff(layer.H)
      food = null
      f.goal = null
      layer.marks = []
    }
  }
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (!layer.fish.length && (wait -= dt) <= 0) {
      spawn()
      wait = 1.2
    }
    feedStep(dt)
    layer.update(dt)
    layer.draw(now / 1000)
  }
  const onDown = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    const k = r.width / (layer.W || 1) || 1
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k
    const f = layer.hitTest(x, y)
    if (f) layer.fish = layer.fish.filter((o) => o !== f)
    else food = { x, y, t: 0 }
  }
  const ro = new ResizeObserver(() => layer.resize())
  ro.observe(canvas)
  canvas.addEventListener('pointerdown', onDown)
  raf = requestAnimationFrame(loop)
  return {
    stop: () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
    },
    newFish: spawn,
    layer,
    turnNow: () => layer.fish[0]?.turnAround(layer.W, layer.H),
  }
}
