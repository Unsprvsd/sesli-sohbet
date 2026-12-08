// ANT NEST — side view of an ant nest, made from a seed (studio study, ant farm environment).
// Shape (user sketch + the founding-tube photo, 2026-12-08): WIDE FLAT ROOMS (flat floor,
// lumpy ceiling) joined by NARROW, wobbly corridors. Not straight down: rooms are dug next to
// rooms (mostly sideways), and nearby rooms get extra corridors = alternative routes / loops
// (carved-block nest photo, 2026-12-08). Ordered inside: the queen lives in the deepest
// finished room, brood just above her, food in the middle, top rooms empty.
// Every part has a dig time, so `growth` 0..1 shows the SAME nest at any stage
// (start / middle / full). Settings: ANTNEST (final values: src/ascii/final.json "antnest").

import { applyFinal } from '../tune'

export const ANTNEST = {
  seed: 1,
  view: 'three', // 'three' = start | middle | full side by side, 'one' = one big nest
  growth: 1, // 'one' view: 0 = nothing dug .. 1 = full nest
  stageStart: 0.1,
  stageMid: 0.45,
  playSeconds: 20, // "play growth": 0 -> 1 in this many seconds
  surface: 0.1, // ground line (part of the height)
  wild: 0.55, // how messy: corridor curves + swell, room tilt
  chambers: 22, // rooms (the first one = founding room)
  down: 0.45, // 0 = grows sideways, 1 = mostly downward
  wander: 0.6, // 1 = new rooms grow from the newest ones (long wandering chains), 0 = from any room (bushy)
  loops: 0.5, // extra corridors between nearby rooms = alternative routes
  roomSize: 1.1,
  roomFlat: 1.4, // room width / height
  floorFlat: 0.3, // 0 = round bottom, 1 = flat floor
  lumpy: 0.5, // uneven ceiling (the floor stays flat)
  depthShrink: 0.3, // deeper rooms this much smaller
  corridor: 0.75, // corridor half width (1 = 1 % of the panel)
  corridorLen: 6, // gap between neighbour rooms (corridor length)
  fontSize: 5,
  soilDark: '#3a2516',
  soilLight: '#c99a5c',
  layers: 0.35, // sand layer bands
  rim: 7, // px: lighter, packed soil around the dug parts
  rimLight: '#f0c98a',
  grass: '#7fae55',
  brood: '#f3e6cc',
  food: '#e0a83c',
  queen: '#e0693f',
}
applyFinal(ANTNEST, 'antnest')

type Role = 'queen' | 'brood' | 'food' | 'empty' | 'start'
type P = { x: number; y: number; r: number }
type Tunnel = { pts: P[]; t0: number; t1: number }
type Room = {
  cx: number; cy: number; a: number; b: number; tilt: number; harm: number[]
  ex: number; ey: number; t0: number; t1: number; role: Role
}
type Nest = { W: number; H: number; top: number; entX: number; tunnels: Tunnel[]; rooms: Room[] }

/** small seeded random (mulberry32) */
function rng(seed: number) {
  let a = Math.floor(seed) * 2654435761
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}
/** smooth value noise 0..1 */
function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y)
  const fx = x - xi, fy = y - yi
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

/** the whole nest for a W x H panel */
export function genNest(W: number, H: number, seed: number): Nest {
  const S = ANTNEST
  const R = rng(seed * 7919 + 17)
  const u = Math.min(W, H) / 100
  const w = S.wild
  const top = H * S.surface
  const B = Math.min(W, H * 1.6)
  const tunnels: Tunnel[] = []
  const rooms: Room[] = []
  let swell = 0
  const radius = () => {
    swell = (swell + (R() - 0.5) * 0.5) * 0.9
    return Math.max(0.45 * u, S.corridor * u * (1 + w * 0.8 * swell))
  }
  const harm = () => [R() * 6.283, R() * 6.283, R() * 6.283, R() * 6.283]
  const gap = 4 * u
  /** true if a new corridor runs into an existing one (ends excluded) */
  const crosses = (pts: P[]) => {
    for (let i = 3; i < pts.length - 3; i++) {
      const p = pts[i]
      for (const t of tunnels) for (const q of t.pts) if (Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r + 2 * u) return true
    }
    return false
  }
  const inRoom = (x: number, y: number, skip: Room[]) =>
    rooms.some((q) => !skip.includes(q) && Math.abs(x - q.cx) < q.a + u && Math.abs(y - q.cy) < q.b + u)
  const fits = (cx: number, cy: number, a: number, b: number) => {
    if (cx - a < 2 * u || cx + a > W - 2 * u || cy - b < top + 4 * u || cy + b * 0.8 > H - 2 * u) return false
    for (const q of rooms) if (Math.abs(cx - q.cx) < a + q.a + gap && Math.abs(cy - q.cy) < b + q.b + gap) return false
    return true
  }
  /** point on a room's edge facing (tx, ty) */
  const edge = (r: Room, tx: number, ty: number): [number, number] => {
    const an = Math.atan2((ty - r.cy) / r.b, (tx - r.cx) / r.a)
    const ey = Math.sin(an)
    return [r.cx + Math.cos(an) * r.a * 0.92, r.cy + ey * r.b * 0.85]
  }
  /** wobbly corridor between two points (bent to one side) */
  const corridor = (x0: number, y0: number, x1: number, y1: number): P[] => {
    const len = Math.hypot(x1 - x0, y1 - y0)
    const nx = -(y1 - y0) / (len || 1), ny = (x1 - x0) / (len || 1)
    const bend = (R() - 0.5) * len * 0.5 * w
    const steps = Math.max(2, Math.round(len / (0.8 * u)))
    const pts: P[] = []
    const ph = R() * 6.283
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const off = bend * 4 * t * (1 - t) + Math.sin(t * 9 + ph) * u * 0.8 * w * Math.sin(t * Math.PI)
      pts.push({ x: x0 + (x1 - x0) * t + nx * off, y: y0 + (y1 - y0) * t + ny * off, r: radius() })
    }
    return pts
  }
  const makeRoom = (cx: number, cy: number, a: number, b: number, ex: number, ey: number, t0: number): Room => {
    const room: Room = { cx, cy, a, b, tilt: (R() - 0.5) * 0.25 * w, harm: harm(), ex, ey, t0, t1: t0 + 0.02 + 0.03 * (a / (B * 0.1)), role: 'empty' }
    rooms.push(room)
    return room
  }
  const size = (cy: number) => {
    const depthT = Math.max(0, (cy - top) / (H - top))
    const a = B * (0.05 + 0.045 * R()) * S.roomSize * (1 - S.depthShrink * depthT)
    return [a, Math.max(3 * u, a / (S.roomFlat * (0.8 + 0.4 * R())))]
  }

  // entrance + founding room just under the ground
  const n = Math.max(1, Math.round(S.chambers))
  const tStep = 0.9 / n
  const entX = W * (0.3 + R() * 0.4)
  {
    const [a, b] = size(top + H * 0.1)
    const cx = Math.min(W - a - 3 * u, Math.max(a + 3 * u, entX + (R() - 0.5) * a * 1.5))
    const cy = top + H * 0.06 + b + R() * H * 0.04
    const sh = corridor(entX, top - u, cx + (R() - 0.5) * a * 0.6, cy - b * 0.6)
    tunnels.push({ pts: sh, t0: 0, t1: 0.02 })
    const e = sh[sh.length - 1]
    const r0 = makeRoom(cx, cy, a, b, e.x, e.y, 0.02)
    r0.role = 'start'
  }

  // grow: each new room next to an existing one, joined by a corridor
  const links = new Set<string>()
  const link = (i: number, j: number) => links.add(i < j ? `${i}-${j}` : `${j}-${i}`)
  for (let k = 1; k < n; k++) {
    const t0 = 0.02 + k * tStep
    let made = false
    for (let tryN = 0; tryN < 40 && !made; tryN++) {
      const pi = R() < S.wander ? Math.max(0, rooms.length - 1 - Math.floor(R() * 3)) : Math.floor(R() * rooms.length)
      const par = rooms[pi]
      // direction: sideways mostly, downward by `down`, rarely up
      const side = R() < 0.5 ? 0 : Math.PI
      const tilt = (R() - 0.25) * (0.5 + S.down * 1.6)
      const dir = side === 0 ? tilt : Math.PI - tilt
      const [a, b] = size(par.cy + Math.sin(dir) * par.b * 3)
      const dist = S.corridorLen * u * (0.4 + R() * 0.9)
      const cx = par.cx + Math.cos(dir) * (par.a + a + dist)
      const cy = par.cy + Math.sin(dir) * (par.b + b + dist) * 1.6
      if (!fits(cx, cy, a, b)) continue
      const [x0, y0] = edge(par, cx, cy)
      const tmp: Room = { cx, cy, a, b, tilt: 0, harm: [], ex: 0, ey: 0, t0: 0, t1: 0, role: 'empty' }
      const [x1, y1] = edge(tmp, par.cx, par.cy)
      const pts = corridor(x0, y0, x1, y1)
      if (pts.some((p) => inRoom(p.x, p.y, [par])) || crosses(pts)) continue
      tunnels.push({ pts, t0: t0 - 0.015, t1: t0 })
      makeRoom(cx, cy, a, b, x1, y1, t0)
      link(pi, rooms.length - 1)
      made = true
    }
  }

  // alternative routes: extra corridors between nearby rooms that are not joined yet
  const reach = S.corridorLen * u * 2.2
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      const p = rooms[i], q = rooms[j]
      if (links.has(`${i}-${j}`)) continue
      const gx = Math.abs(p.cx - q.cx) - p.a - q.a, gy = Math.abs(p.cy - q.cy) - p.b - q.b
      if (Math.max(gx, gy) > reach || R() > S.loops) continue
      const [x0, y0] = edge(p, q.cx, q.cy)
      const [x1, y1] = edge(q, p.cx, p.cy)
      const pts = corridor(x0, y0, x1, y1)
      if (pts.some((pt) => inRoom(pt.x, pt.y, [p, q])) || crosses(pts)) continue
      const t0 = Math.max(p.t1, q.t1) + 0.02 + R() * 0.05
      tunnels.push({ pts, t0, t1: t0 + 0.02 })
      link(i, j)
    }
  }

  return { W, H, top, entX, tunnels, rooms }
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const prog = (g: number, t0: number, t1: number) => clamp01((g - t0) / Math.max(1e-6, t1 - t0))

/** outline of a room, `p` = how far it is dug (0..1): grows out from the corridor end */
function roomPoly(r: Room, p: number, lumpy: number): [number, number][] {
  const s = 0.2 + 0.8 * p
  const cx = r.ex + (r.cx - r.ex) * s, cy = r.ey + (r.cy - r.ey) * s
  const a = r.a * s, b = r.b * Math.min(1, 0.45 + 0.55 * p)
  const out: [number, number][] = []
  const cs = Math.cos(r.tilt), sn = Math.sin(r.tilt)
  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2
    const ex = Math.cos(t)
    let ey = Math.sin(t)
    let m = 1
    for (let k = 0; k < 4; k++) m += (lumpy * 0.22 / (k + 2)) * Math.sin((k + 2) * t + r.harm[k])
    if (ey > 0) {
      const ff = ANTNEST.floorFlat
      ey = (1 - 0.3 * ff) * Math.pow(ey, 1 - 0.55 * ff) // round .. flat floor
      m = 1 + (m - 1) * (1 - 0.85 * ff)
    } else ey = -Math.pow(-ey, 0.8) // lumpy dome
    const lx = a * ex * m, ly = b * ey * m
    out.push([cx + lx * cs - ly * sn, cy + lx * sn + ly * cs])
  }
  return out
}

const hex = (h: string): [number, number, number] => {
  const v = parseInt(h.replace('#', ''), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] as [number, number, number]

const SOIL_RAMP = '.,:;=+*#%@'
const QUEEN = 'oO8@'

/** Runs the nest study on a canvas (sized by CSS). */
export function startAntNest(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const S = ANTNEST
  const font = getComputedStyle(canvas).fontFamily || 'monospace'
  const mcv = document.createElement('canvas')
  const mctx = mcv.getContext('2d', { willReadFrequently: true })!
  let W = 0, H = 0, lastKey = '', raf = 0, playing = false, lastT = 0
  let nest: Nest | null = null, nestKey = ''

  const resize = () => {
    W = canvas.clientWidth
    H = canvas.clientHeight
    const dpr = window.devicePixelRatio || 1
    canvas.width = W * dpr
    canvas.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  /** draw one panel (nest at growth g) at x0, width pw */
  const panel = (x0: number, pw: number, g: number, label: string) => {
    const ph = H
    const shapeKey = JSON.stringify([pw, ph, S.seed, S.surface, S.wild, S.chambers, S.down, S.wander, S.loops, S.roomSize, S.roomFlat, S.floorFlat, S.depthShrink, S.corridor, S.corridorLen])
    if (!nest || shapeKey !== nestKey) {
      nest = genNest(pw, ph, S.seed)
      nestKey = shapeKey
    }
    const ns = nest
    ctx.font = `${S.fontSize}px ${font}`
    const cw = ctx.measureText('M').width || S.fontSize * 0.6
    const lh = S.fontSize
    const cols = Math.floor(pw / cw), rows = Math.floor(ph / lh)
    if (cols < 2 || rows < 2) return

    // 1. dug mask at cell size (canvas fill, then read back)
    mcv.width = cols
    mcv.height = rows
    mctx.setTransform(1 / cw, 0, 0, 1 / lh, 0, 0)
    mctx.clearRect(0, 0, pw, ph)
    mctx.fillStyle = mctx.strokeStyle = '#fff'
    mctx.lineCap = mctx.lineJoin = 'round'
    let dugAmount = 0
    for (const t of ns.tunnels) {
      const p = prog(g, t.t0, t.t1)
      if (p <= 0) continue
      const k = p * (t.pts.length - 1)
      for (let i = 0; i < Math.ceil(k); i++) {
        const a = t.pts[i], b = t.pts[i + 1]
        const f = Math.min(1, k - i)
        mctx.lineWidth = (a.r + b.r)
        mctx.beginPath()
        mctx.moveTo(a.x, a.y)
        mctx.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)
        mctx.stroke()
        dugAmount += a.r * 1.6
      }
    }
    const done: { r: Room; p: number }[] = []
    for (const r of ns.rooms) {
      const p = prog(g, r.t0, r.t1)
      if (p <= 0) continue
      const poly = roomPoly(r, p, S.lumpy)
      mctx.beginPath()
      poly.forEach(([x, y], i) => (i ? mctx.lineTo(x, y) : mctx.moveTo(x, y)))
      mctx.closePath()
      mctx.fill()
      dugAmount += r.a * r.b * p * 0.5
      done.push({ r, p })
    }
    const img = mctx.getImageData(0, 0, cols, rows).data
    const dug = new Uint8Array(cols * rows)
    for (let i = 0; i < cols * rows; i++) dug[i] = img[i * 4 + 3] > 110 ? 1 : 0

    // 2. distance (px) from soil to the nearest dug cell (two-pass chamfer)
    const BIG = 1e6
    const dist = new Float32Array(cols * rows)
    for (let i = 0; i < dist.length; i++) dist[i] = dug[i] ? 0 : BIG
    const dg = Math.hypot(cw, lh)
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      let d = dist[i]
      if (x > 0) d = Math.min(d, dist[i - 1] + cw)
      if (y > 0) {
        d = Math.min(d, dist[i - cols] + lh)
        if (x > 0) d = Math.min(d, dist[i - cols - 1] + dg)
        if (x < cols - 1) d = Math.min(d, dist[i - cols + 1] + dg)
      }
      dist[i] = d
    }
    for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) {
      const i = y * cols + x
      let d = dist[i]
      if (x < cols - 1) d = Math.min(d, dist[i + 1] + cw)
      if (y < rows - 1) {
        d = Math.min(d, dist[i + cols] + lh)
        if (x < cols - 1) d = Math.min(d, dist[i + cols + 1] + dg)
        if (x > 0) d = Math.min(d, dist[i + cols - 1] + dg)
      }
      dist[i] = d
    }

    // 3. room contents (letters on the room floors)
    const extra = new Map<number, [string, [number, number, number]]>()
    // jobs by depth among the finished rooms: deepest = queen, next 2 = brood, middle = food
    const roleOf = new Map<Room, Role>()
    {
      const fin = done.filter((d) => d.p >= 0.9).map((d) => d.r).sort((p, q) => q.cy - p.cy)
      fin.forEach((r, i) => roleOf.set(r, i === 0 ? 'queen' : i < 3 ? 'brood' : i < 3 + Math.ceil((fin.length - 3) * 0.5) ? 'food' : 'empty'))
    }
    const C = { brood: hex(S.brood), food: hex(S.food), queen: hex(S.queen) }
    const floorRow = (col: number, fromRow: number) => {
      for (let y = Math.max(0, fromRow); y < rows - 1; y++) {
        if (dug[y * cols + col] && !dug[(y + 1) * cols + col]) return y
      }
      return -1
    }
    for (const { r, p } of done) {
      if (p < 0.9) continue
      const role: Role = roleOf.get(r) ?? 'empty'
      if (role === 'empty') continue
      const c0 = Math.floor((r.cx - r.a * 0.7) / cw), c1 = Math.ceil((r.cx + r.a * 0.7) / cw)
      const cc = Math.round(r.cx / cw)
      const r0 = Math.floor(r.cy / lh)
      for (let c = Math.max(0, c0); c <= Math.min(cols - 1, c1); c++) {
        const fr = floorRow(c, r0)
        if (fr < 0) continue
        const hs = hash(c * 3.1 + S.seed, fr * 1.7)
        if (role === 'queen') {
          const qi = c - (cc - 1)
          if (qi >= 0 && qi < QUEEN.length) extra.set(fr * cols + c, [QUEEN[qi], C.queen])
          else if (Math.abs(c - cc) < 7 && hs < 0.8) extra.set(fr * cols + c, [hs < 0.5 ? 'o' : '.', C.brood])
        } else if (role === 'brood') {
          if (hs < 0.75) extra.set(fr * cols + c, ['oO0c'[Math.floor(hs * 5.3) % 4], C.brood])
          const mid = 1 - Math.abs(c - cc) / Math.max(1, (c1 - c0) / 2)
          if (fr > 0 && dug[(fr - 1) * cols + c] && hash(c, fr + 9) < mid * 0.8) extra.set((fr - 1) * cols + c, ['o', C.brood])
        } else if (role === 'food') {
          if (hs < 0.6) extra.set(fr * cols + c, ['*:o'[Math.floor(hs * 5) % 3], C.food])
        }
      }
    }

    // 4. letters, grouped by colour
    const dark = hex(S.soilDark), light = hex(S.soilLight), rimC = hex(S.rimLight), grassC = hex(S.grass)
    const sr = Math.floor(ns.top / lh)
    const entC = Math.round(ns.entX / cw)
    const moundH = Math.min(sr - 1, Math.sqrt(dugAmount) / lh * 0.35)
    const moundW = moundH * 3.2
    const groups = new Map<string, number[]>()
    const chars: string[] = []
    const put = (x: number, y: number, ch: string, c: [number, number, number]) => {
      const key = `rgb(${c[0] & 248},${c[1] & 248},${c[2] & 248})`
      let gr = groups.get(key)
      if (!gr) groups.set(key, (gr = []))
      gr.push(x, y, chars.length)
      chars.push(ch)
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x
        const px = x * cw, py = y * lh
        if (y < sr) {
          // sky: dirt pile around the entrance + grass on the ground line
          const dx = Math.abs(x - entC)
          const mh = moundW > 0 && dx > 1 ? moundH * (1 - (dx / moundW) ** 2) : 0
          if (mh > 0 && sr - y <= mh) put(px, py, hash(x, y) < 0.5 ? ':' : '.', mix(light, rimC, hash(y, x) * 0.5))
          else if (y === sr - 1 && dx > 2 && hash(x, 3) < 0.55) put(px, py, ",'\";|"[Math.floor(hash(x, 7) * 5)], mix(grassC, [0, 0, 0], hash(x, 1) * 0.4))
          continue
        }
        const ex = extra.get(i)
        if (ex) { put(px, py, ex[0], ex[1]); continue }
        if (dug[i]) {
          if (y < rows - 1 && !dug[i + cols] && hash(x, y) < 0.35) put(px, py, '_', mix(dark, light, 0.25))
          continue
        }
        const depthT = (py - ns.top) / (ph - ns.top)
        const humus = py - ns.top < ph * 0.03 ? 0.18 : 0
        const band = S.layers * (0.5 + 0.5 * Math.sin(py * 0.11 + vnoise(px * 0.012, py * 0.02) * 4)) * 0.45
        let br = 0.42 - 0.18 * depthT - humus + hash(x, y) * 0.32 + band
        const d = dist[i]
        let rimT = 0
        if (d < S.rim) {
          rimT = 1 - d / S.rim
          br += rimT * 0.45
        }
        br = clamp01(br)
        const ch = SOIL_RAMP[Math.min(SOIL_RAMP.length - 1, Math.floor(br * SOIL_RAMP.length))]
        put(px, py, ch, mix(mix(dark, light, br), rimC, rimT * 0.6))
      }
    }
    ctx.textBaseline = 'top'
    for (const [style, gr] of groups) {
      ctx.fillStyle = style
      for (let k = 0; k < gr.length; k += 3) ctx.fillText(chars[gr[k + 2]], x0 + gr[k], gr[k + 1])
    }
    // label (plain UI text, not part of the picture)
    ctx.font = `12px ${font}`
    ctx.fillStyle = '#9a9a9a'
    ctx.fillText(label, x0 + 10, 8)
  }

  const render = () => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    if (S.view === 'one') {
      panel(0, W, S.growth, `growth ${Math.round(S.growth * 100)} %  ·  seed ${S.seed}`)
      return
    }
    const gap = 12
    const pw = (W - gap * 2) / 3
    const stages: [number, string][] = [[S.stageStart, 'start'], [S.stageMid, 'middle'], [1, 'full']]
    stages.forEach(([g, name], k) => {
      ctx.save()
      ctx.beginPath()
      ctx.rect(k * (pw + gap), 0, pw, H)
      ctx.clip()
      panel(k * (pw + gap), pw, g, `${name} · ${Math.round(g * 100)} %${k === 0 ? `  ·  seed ${S.seed}` : ''}`)
      ctx.restore()
    })
    ctx.strokeStyle = '#333'
    ctx.lineWidth = 1
    for (let k = 1; k < 3; k++) {
      const x = k * (pw + gap) - gap / 2
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, H)
      ctx.stroke()
    }
  }

  const loop = (t: number) => {
    raf = requestAnimationFrame(loop)
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize()
    if (playing) {
      const dt = lastT ? (t - lastT) / 1000 : 0
      S.growth = Math.min(1, S.growth + dt / Math.max(1, S.playSeconds))
      if (S.growth >= 1) playing = false
    }
    lastT = t
    const key = JSON.stringify(S) + W + 'x' + H
    if (key !== lastKey) {
      lastKey = key
      render()
    }
  }
  resize()
  raf = requestAnimationFrame(loop)

  return {
    stop: () => cancelAnimationFrame(raf),
    newNest: () => { S.seed = 1 + Math.floor(Math.random() * 99998) },
    play: () => {
      S.view = 'one'
      S.growth = 0
      playing = true
    },
  }
}
