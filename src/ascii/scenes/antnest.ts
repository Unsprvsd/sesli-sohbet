// ANT NEST — side view of an ant nest, made from a seed (studio study, ant farm environment).
// Shape (user sketch + the founding-tube photo, 2026-12-08): WIDE FLAT ROOMS (flat floor,
// lumpy ceiling) joined by NARROW, wobbly corridors. Not straight down: rooms are dug next to
// rooms (mostly sideways), and nearby rooms get extra corridors = alternative routes / loops
// (carved-block nest photo, 2026-12-08). Ordered inside: the queen lives in the deepest
// finished room, brood just above her, food in the middle, top rooms empty.
// Every part has a dig time, so `growth` 0..1 shows the SAME nest at any stage
// (start / middle / full). Settings: ANTNEST (final values: src/ascii/final.json "antnest").

import { applyFinal } from '../tune'
import { hash, edgeChar } from './antShared'
import { ANTV2, AntV2, Sparks, antV2Length, drawAntV2At, type Proj } from './antv2'

export const ANTNEST = {
  seed: 1,
  view: 'three', // 'three' = start | middle | full side by side, 'one' = overview (whole nest), 'zoom' = close camera
  zoom: 4, // zoom view: how close (1 = whole nest)
  camX: 0.5, // zoom view: camera centre (part of the nest width / height)
  camY: 0.4,
  follow: false, // zoom view: camera follows an ant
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
  // soil things (not part of the nest, always there)
  stones: 16,
  stoneSize: 1,
  crystals: 7,
  crystalSize: 1,
  pools: 2,
  poolSize: 1,
  poolFill: 0.65, // how full the water pools are
  // look
  look: 'lines', // 'lines' = white walls on black (terminal style), 'soil' = brown soil letters
  fontSize: 5,
  wall: '#e6e6e6',
  grain: 0.05, // faint soil dots (lines look)
  grainColor: '#3c3c3c',
  layers: 0.35, // soil layer bands
  rim: 7, // px: packed soil dots / lighter soil around the dug parts
  // volume (lines look): rooms are hollows lit from one side
  lightFrom: 135, // degrees: 0 = from the right, 90 = from above, 135 = top left
  bevel: 18, // px: lit inner slope along the walls
  bevelBright: 1.3,
  backDots: 0.05, // faint dots on the back wall of the rooms
  wallShade: 0.55, // walls facing away from the light this much darker
  stoneVolume: 1,
  // crystal light + ants
  lightsOn: false, // room lamp light + crystal light on the walls (OFF for now: slow up close, ants hard to see in lit rooms; to be redone)
  crystalLight: 45, // px: light radius around each crystal cluster
  crystalLightStrength: 1.1,
  lamps: 0.4, // part of the finished rooms with a crystal lamp (the queen's room always)
  lampLight: 1.4, // lamp light radius (x room width)
  lampStrength: 1.5,
  airGlow: 0.1, // soft coloured glow in the air around lamps + carried crystals
  ants: 12, // ant v2 ants in the nest (per panel)
  antSpeed: 15, // px / s
  antSize: 1.1, // ant length (1 = 1 % of the nest)
  ant: '#ffffff',
  stoneEdge: '#a3a3a3',
  stoneFill: '#4a4a4a',
  crystal: '#bff3ff',
  crystalGlow: 6, // px
  sparkle: 0.25, // tip flashes per second (about)
  water: '#7fbfff',
  soilDark: '#3a2516',
  soilLight: '#c99a5c',
  rimLight: '#f0c98a',
  grass: '#7fae55',
  brood: '#f3e6cc',
  food: '#e0a83c',
  queen: '#e0693f',
}
applyFinal(ANTNEST, 'antnest')

type Role = 'queen' | 'brood' | 'food' | 'empty' | 'start'
type P = { x: number; y: number; r: number }
type Tunnel = { pts: P[]; t0: number; t1: number; a: number; b: number } // a / b = room index at each end (-1 = ground)
type Room = {
  cx: number; cy: number; a: number; b: number; tilt: number; harm: number[]
  ex: number; ey: number; t0: number; t1: number; role: Role
}
type Blob = { cx: number; cy: number; a: number; b: number; tilt: number; harm: number[] }
type Pool = Blob & { fill: number }
type Cluster = { shards: { x0: number; y0: number; x1: number; y1: number }[]; ph: number }
type Nest = {
  W: number; H: number; top: number; entX: number; tunnels: Tunnel[]; rooms: Room[]
  stones: Blob[]; pools: Pool[]; crystals: Cluster[]
}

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
    tunnels.push({ pts: sh, t0: 0, t1: 0.02, a: -1, b: 0 })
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
      tunnels.push({ pts, t0: t0 - 0.015, t1: t0, a: pi, b: rooms.length })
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
      tunnels.push({ pts, t0, t1: t0 + 0.02, a: i, b: j })
      link(i, j)
    }
  }

  // stones, crystals and water pools in the soil (not part of the nest, there from the start).
  // Own random stream: changing these never moves the rooms.
  const R2 = rng(seed * 31 + 5)
  const stones: Blob[] = [], pools: Pool[] = [], crystals: Cluster[] = []
  const blob = (cx: number, cy: number, a: number, b: number): Blob =>
    ({ cx, cy, a, b, tilt: (R2() - 0.5) * 0.6, harm: [R2() * 6.283, R2() * 6.283, R2() * 6.283, R2() * 6.283] })
  const clear = (cx: number, cy: number, a: number, b: number, m: number) => {
    if (cx - a < 2 * u || cx + a > W - 2 * u || cy - b < top + 3 * u || cy + b > H - u) return false
    for (const q of rooms) if (Math.abs(cx - q.cx) < a + q.a + m && Math.abs(cy - q.cy) < b + q.b + m) return false
    for (const t of tunnels) for (const p of t.pts) if (Math.abs(p.x - cx) < a + p.r + m && Math.abs(p.y - cy) < b + p.r + m) return false
    for (const q of [...stones, ...pools]) if (Math.abs(cx - q.cx) < a + q.a + m && Math.abs(cy - q.cy) < b + q.b + m) return false
    return true
  }
  for (let k = 0; k < Math.round(S.pools); k++) {
    for (let tr = 0; tr < 80; tr++) {
      const a = B * (0.05 + 0.04 * R2()) * S.poolSize, b = a / (1.5 + 0.5 * R2())
      const cx = a + R2() * (W - 2 * a), cy = top + H * 0.3 + R2() * (H * 0.7 - top - b - 2 * u)
      if (clear(cx, cy, a, b, 3 * u)) { pools.push({ ...blob(cx, cy, a, b), tilt: 0, fill: S.poolFill * (0.8 + 0.4 * R2()) }); break }
    }
  }
  for (let k = 0; k < Math.round(S.stones); k++) {
    for (let tr = 0; tr < 40; tr++) {
      let a = u * (1.2 + R2() * 3.2) * S.stoneSize
      if (R2() < 0.15) a *= 2
      const b = a * (0.55 + 0.3 * R2())
      const cx = R2() * W, cy = top + 4 * u + R2() * (H - top - 5 * u)
      if (clear(cx, cy, a, b, 2 * u)) { stones.push(blob(cx, cy, a, b)); break }
    }
  }
  for (let k = 0; k < Math.round(S.crystals); k++) {
    let bx = 0, by = 0, ang = -Math.PI / 2, ok = false
    if (stones.length && R2() < 0.6) {
      const st = stones[Math.floor(R2() * stones.length)]
      bx = st.cx + (R2() - 0.5) * st.a * 0.8
      by = st.cy - st.b * 0.85
      ang = -Math.PI / 2 + (R2() - 0.5) * 0.9
      ok = true
    } else {
      for (let tr = 0; tr < 40 && !ok; tr++) {
        bx = R2() * W
        by = top + 6 * u + R2() * (H - top - 8 * u)
        ang = -Math.PI / 2 + (R2() - 0.5) * 1.6
        ok = clear(bx, by, 3 * u, 3 * u, 2 * u)
      }
    }
    if (!ok) continue
    const shards: Cluster['shards'] = []
    const nS = 3 + Math.floor(R2() * 4)
    for (let i = 0; i < nS; i++) {
      const an = ang + (R2() - 0.5) * 1.4
      const len = u * (2 + R2() * 4.5) * S.crystalSize
      const ox = (R2() - 0.5) * 2 * u
      shards.push({ x0: bx + ox, y0: by, x1: bx + ox + Math.cos(an) * len, y1: by + Math.sin(an) * len })
    }
    crystals.push({ shards, ph: R2() })
  }

  return { W, H, top, entX, tunnels, rooms, stones, pools, crystals }
}

type View = { z: number; vx: number; vy: number }
/** the nest seen through a camera: every position and size scaled to screen pixels */
function transformNest(n: Nest, v: View): Nest {
  const X = (x: number) => (x - v.vx) * v.z, Y = (y: number) => (y - v.vy) * v.z
  const blob = <T extends Blob>(b: T): T => ({ ...b, cx: X(b.cx), cy: Y(b.cy), a: b.a * v.z, b: b.b * v.z })
  return {
    W: n.W, H: n.H, top: Y(n.top), entX: X(n.entX),
    tunnels: n.tunnels.map((t) => ({ ...t, pts: t.pts.map((p) => ({ x: X(p.x), y: Y(p.y), r: p.r * v.z })) })),
    rooms: n.rooms.map((r) => ({ ...blob(r), ex: X(r.ex), ey: Y(r.ey) })),
    stones: n.stones.map(blob),
    pools: n.pools.map(blob),
    crystals: n.crystals.map((c) => ({ ...c, shards: c.shards.map((s) => ({ x0: X(s.x0), y0: Y(s.y0), x1: X(s.x1), y1: Y(s.y1) })) })),
  }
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

/** outline of a stone / pool: round lumpy blob */
function blobPoly(b: Blob, lumpy: number): [number, number][] {
  const out: [number, number][] = []
  const cs = Math.cos(b.tilt), sn = Math.sin(b.tilt)
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * Math.PI * 2
    let m = 1
    for (let k = 0; k < 4; k++) m += (lumpy * 0.2 / (k + 2)) * Math.sin((k + 2) * t + b.harm[k])
    const lx = b.a * Math.cos(t) * m, ly = b.b * Math.sin(t) * m
    out.push([b.cx + lx * cs - ly * sn, b.cy + lx * sn + ly * cs])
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
const STONE_RAMP = ' .:-=+*'
const BEVEL_RAMP = '.,:;-=+*'

const lineChar = (dx: number, dy: number) =>
  Math.abs(dx) > 2 * Math.abs(dy) ? '-' : Math.abs(dy) > 2 * Math.abs(dx) ? '|' : dx * dy > 0 ? '\\' : '/'

/** distance map of the open (dug) space: for every spot, how far the nearest soil is (nest px) */
type Field = { gr: number; cols: number; rows: number; d: Float32Array }

function openField(ns: Nest, g: number, lumpy: number, gr: number): Field {
  const cols = Math.ceil(ns.W / gr) + 1, rows = Math.ceil(ns.H / gr) + 1
  const cv = document.createElement('canvas')
  cv.width = cols
  cv.height = rows
  const c = cv.getContext('2d', { willReadFrequently: true })!
  c.setTransform(1 / gr, 0, 0, 1 / gr, 0, 0)
  c.fillStyle = c.strokeStyle = '#fff'
  c.lineCap = c.lineJoin = 'round'
  for (const tn of ns.tunnels) {
    const p = prog(g, tn.t0, tn.t1)
    if (p <= 0) continue
    const k = p * (tn.pts.length - 1)
    for (let i = 0; i < Math.ceil(k); i++) {
      const a = tn.pts[i], b = tn.pts[i + 1], f = Math.min(1, k - i)
      c.lineWidth = a.r + b.r
      c.beginPath()
      c.moveTo(a.x, a.y)
      c.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)
      c.stroke()
    }
  }
  for (const r of ns.rooms) {
    const p = prog(g, r.t0, r.t1)
    if (p <= 0) continue
    c.beginPath()
    roomPoly(r, p, lumpy).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
    c.closePath()
    c.fill()
  }
  const img = c.getImageData(0, 0, cols, rows).data
  const d = new Float32Array(cols * rows)
  for (let i = 0; i < d.length; i++) d[i] = img[i * 4 + 3] > 110 ? 1e6 : 0
  const dg = gr * Math.SQRT2
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x
    if (!d[i]) continue
    let v = d[i]
    if (x > 0) v = Math.min(v, d[i - 1] + gr)
    if (y > 0) {
      v = Math.min(v, d[i - cols] + gr)
      if (x > 0) v = Math.min(v, d[i - cols - 1] + dg)
      if (x < cols - 1) v = Math.min(v, d[i - cols + 1] + dg)
    }
    d[i] = v
  }
  for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) {
    const i = y * cols + x
    if (!d[i]) continue
    let v = d[i]
    if (x < cols - 1) v = Math.min(v, d[i + 1] + gr)
    if (y < rows - 1) {
      v = Math.min(v, d[i + cols] + gr)
      if (x < cols - 1) v = Math.min(v, d[i + cols + 1] + dg)
      if (x > 0) v = Math.min(v, d[i + cols - 1] + dg)
    }
    d[i] = v
  }
  return { gr, cols, rows, d }
}
/** distance to the soil at (x, y) (smooth) */
function fieldAt(F: Field, x: number, y: number) {
  const fx = Math.max(0, Math.min(F.cols - 1.001, x / F.gr)), fy = Math.max(0, Math.min(F.rows - 1.001, y / F.gr))
  const xi = Math.floor(fx), yi = Math.floor(fy), tx = fx - xi, ty = fy - yi
  const i = yi * F.cols + xi
  const a = F.d[i], b = F.d[i + 1], c = F.d[i + F.cols], e = F.d[i + F.cols + 1]
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty
}
/** direction away from the nearest wall (into the open space) */
function fieldDir(F: Field, x: number, y: number): [number, number] {
  const h = F.gr
  const gx = fieldAt(F, x + h, y) - fieldAt(F, x - h, y), gy = fieldAt(F, x, y + h) - fieldAt(F, x, y - h)
  const l = Math.hypot(gx, gy) || 1
  return [gx / l, gy / l]
}

/** the wall surface an ant walks on: a line just inside the open space, traced as it goes
 *  (floor -> wall -> ceiling -> into a corridor ...). s = distance along it. */
class Surface {
  pts: { x: number; y: number; s: number }[] = []
  constructor(private F: Field, x: number, y: number, private s0: number, private ds: number) {
    const [px, py] = this.snap(x, y)
    this.pts.push({ x: px, y: py, s: 0 })
  }
  private snap(x: number, y: number): [number, number] {
    for (let k = 0; k < 5; k++) {
      const d = fieldAt(this.F, x, y)
      const [gx, gy] = fieldDir(this.F, x, y)
      x += gx * (this.s0 - d)
      y += gy * (this.s0 - d)
    }
    return [x, y]
  }
  private next(p: { x: number; y: number; s: number }, dir: 1 | -1) {
    const [gx, gy] = fieldDir(this.F, p.x, p.y)
    const [qx, qy] = this.snap(p.x - gy * dir * this.ds, p.y + gx * dir * this.ds)
    return { x: qx, y: qy, s: p.s + dir * Math.max(this.ds * 0.3, Math.hypot(qx - p.x, qy - p.y)) }
  }
  /** make sure the line is traced from s0 to s1; forget far parts */
  extend(s0: number, s1: number) {
    let n = 0
    while (this.pts[this.pts.length - 1].s < s1 && n++ < 400) this.pts.push(this.next(this.pts[this.pts.length - 1], 1))
    n = 0
    while (this.pts[0].s > s0 && n++ < 400) this.pts.unshift(this.next(this.pts[0], -1))
    const lo = s0 - (s1 - s0), hi = s1 + (s1 - s0)
    while (this.pts.length > 2 && this.pts[1].s < lo) this.pts.shift()
    while (this.pts.length > 2 && this.pts[this.pts.length - 2].s > hi) this.pts.pop()
  }
  /** point, direction along it and "up" (away from the wall) at s */
  at(s: number) {
    const P = this.pts
    let lo = 0, hi = P.length - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].s <= s) lo = m; else hi = m }
    const a = P[lo], b = P[Math.max(hi, lo + 1)] ?? a
    const l = Math.max(1e-6, b.s - a.s)
    const t = (s - a.s) / l
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t
    let tx = b.x - a.x, ty = b.y - a.y
    const tl = Math.hypot(tx, ty) || 1
    tx /= tl
    ty /= tl
    const [ux, uy] = fieldDir(this.F, x, y)
    return { x, y, tx, ty, ux, uy }
  }
}

/** an ant in the nest: an ant v2 that clings to the wall surface (floors, walls, ceilings) and
 *  walks along it the ant v2 way: walk a bit, stop now and then, sometimes turn around */
type NestAnt = { ant: AntV2; surf: Surface; target: number; dir: 1 | -1; wait: number; home: [number, number] | null; sparks?: Sparks } // home = the queen's stretch of floor
const LATENT: [number, number, number] = [9, 9, 9] // near black: only shows where a light falls

/** moving parts of one panel (drawn every frame over the still picture) */
type Anim = {
  x0: number; w: number
  water: { x: number; y: number; k: number; c: number; d: number; b: number }[] // k = rows under the water line, d = pool depth (rows), b = inner slope light
  lights: { x: number; y: number; ph: number }[] // crystal clusters (light on the walls)
  lamps: { x: number; y: number; r: number; ph: number; cells: [number, number][] }[] // crystal lamps on room floors (+ the cells their light reaches)
  cols: number; rows: number; cw: number; lh: number
  kind: Uint8Array // 0 = soil, 1 = open (room / corridor), 2 = wall letter
  cellCh: string[] // the still letter of each cell ('' = none)
  z: number; vx: number; vy: number // camera: screen = (world - v) * z
  u: number // 1 % of the nest (world px)
  ants: NestAnt[]
  field: Field | null
  adj: Map<number, Tunnel[]>
  rooms: Room[]
  crys: { x: number; y: number; ch: string; ph: number; tip: boolean }[]
}

/** cells a room light reaches from (sx, sy): spreads only through open cells (path length
 *  <= r), lights the wall letters it meets, never goes into the soil. [cell, 1 .. 0] */
function glowCells(a: Anim, sx: number, sy: number, r: number): [number, number][] {
  const { cols, rows, cw, lh, kind } = a
  let c0 = Math.floor(sx / cw), r0 = Math.floor(sy / lh)
  if (c0 < 0 || r0 < 0 || c0 >= cols || r0 >= rows || r < 1) return []
  if (kind[r0 * cols + c0] !== 1) {
    // start just off the open space (e.g. on a floor letter): use an open neighbour
    let found = false
    for (let dy = -1; dy <= 1 && !found; dy++) for (let dx = -1; dx <= 1 && !found; dx++) {
      const xx = c0 + dx, yy = r0 + dy
      if (xx >= 0 && yy >= 0 && xx < cols && yy < rows && kind[yy * cols + xx] === 1) { c0 = xx; r0 = yy; found = true }
    }
    if (!found) return []
  }
  const dg = Math.hypot(cw, lh)
  const dist = new Map<number, number>()
  const start = r0 * cols + c0
  dist.set(start, 0)
  const q = [start]
  for (let h = 0; h < q.length; h++) {
    const i = q[h]
    if (kind[i] !== 1) continue // walls catch the light, they don't pass it on
    const d = dist.get(i)!
    const x = i % cols, y = (i / cols) | 0
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue
      const xx = x + dx, yy = y + dy
      if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue
      const j = yy * cols + xx
      if (!kind[j]) continue
      const nd = d + (dx && dy ? dg : dx ? cw : lh)
      if (nd > r) continue
      const old = dist.get(j)
      if (old !== undefined && old <= nd) continue
      dist.set(j, nd)
      q.push(j)
    }
  }
  const out: [number, number][] = []
  for (const [i, d] of dist) out.push([i, 1 - d / r])
  return out
}

/** Runs the nest study on a canvas (sized by CSS). */
export function startAntNest(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const S = ANTNEST
  const font = getComputedStyle(canvas).fontFamily || 'monospace'
  const mcv = document.createElement('canvas')
  const mctx = mcv.getContext('2d', { willReadFrequently: true })!
  const stat = document.createElement('canvas') // still picture (rebuilt only when something changes)
  const sctx = stat.getContext('2d')!
  let W = 0, H = 0, dpr = 1, lastKey = '', raf = 0, playing = false, lastT = 0, lastDraw = 0
  let nest: Nest | null = null, nestKey = ''
  let anims: Anim[] = []
  const antCache = new Map<string, { ants: NestAnt[]; field: Field }>()
  let cw = 3, lh = 5

  const resize = () => {
    W = canvas.clientWidth
    H = canvas.clientHeight
    dpr = window.devicePixelRatio || 1
    canvas.width = stat.width = W * dpr
    canvas.height = stat.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    sctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    lastKey = ''
  }

  /** draw shapes into a cell-sized mask and read it back (1 = inside) */
  const maskOf = (cols: number, rows: number, pw: number, ph: number, draw: (m: CanvasRenderingContext2D) => void) => {
    mcv.width = cols
    mcv.height = rows
    mctx.setTransform(1 / cw, 0, 0, 1 / lh, 0, 0)
    mctx.clearRect(0, 0, pw, ph)
    mctx.fillStyle = mctx.strokeStyle = '#fff'
    mctx.lineCap = mctx.lineJoin = 'round'
    draw(mctx)
    const img = mctx.getImageData(0, 0, cols, rows).data
    const out = new Uint8Array(cols * rows)
    for (let i = 0; i < cols * rows; i++) out[i] = img[i * 4 + 3] > 110 ? 1 : 0
    return out
  }
  const fillPoly = (m: CanvasRenderingContext2D, poly: [number, number][]) => {
    m.beginPath()
    poly.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)))
    m.closePath()
    m.fill()
  }

  /** one panel (nest at growth g) at x0, width pw: still letters into `sctx`, returns the moving parts */
  const panel = (x0: number, pw: number, g: number, label: string, view?: View, gw = pw): Anim => {
    const ph = H
    const anim: Anim = { x0, w: pw, water: [], crys: [], lights: [], lamps: [], ants: [], field: null, adj: new Map(), rooms: [], cols: 0, rows: 0, cw: 1, lh: 1, kind: new Uint8Array(0), cellCh: [], z: 1, vx: 0, vy: 0, u: 1 }
    const shapeKey = JSON.stringify([gw, ph, S.seed, S.surface, S.wild, S.chambers, S.down, S.wander, S.loops, S.roomSize, S.roomFlat, S.floorFlat, S.depthShrink, S.corridor, S.corridorLen,
      S.stones, S.stoneSize, S.crystals, S.crystalSize, S.pools, S.poolSize, S.poolFill])
    if (!nest || shapeKey !== nestKey) {
      nest = genNest(gw, ph, S.seed)
      nestKey = shapeKey
    }
    const base = nest
    const ns = view ? transformNest(base, view) : base
    const zs = view ? view.z : 1
    const bev = S.bevel * Math.sqrt(zs), rimP = S.rim * Math.sqrt(zs) // grow slower than the zoom: rooms stay calm up close
    sctx.font = `${S.fontSize}px ${font}`
    cw = sctx.measureText('M').width || S.fontSize * 0.6
    lh = S.fontSize
    const cols = Math.floor(pw / cw), rows = Math.floor(ph / lh)
    if (cols < 2 || rows < 2) return anim
    const lines = S.look !== 'soil'
    // cell patterns follow the nest when the camera moves
    const HX = view ? Math.round((view.vx * view.z) / cw) : 0, HY = view ? Math.round((view.vy * view.z) / lh) : 0
    const hc = (a: number, b: number) => hash(a + HX, b + HY)

    // 1. masks: dug (nest so far + water caves), water caves, stones
    let dugAmount = 0
    const done: { r: Room; p: number }[] = []
    const dug = maskOf(cols, rows, pw, ph, (m) => {
      for (const t of ns.tunnels) {
        const p = prog(g, t.t0, t.t1)
        if (p <= 0) continue
        const k = p * (t.pts.length - 1)
        for (let i = 0; i < Math.ceil(k); i++) {
          const a = t.pts[i], b = t.pts[i + 1]
          const f = Math.min(1, k - i)
          m.lineWidth = a.r + b.r
          m.beginPath()
          m.moveTo(a.x, a.y)
          m.lineTo(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f)
          m.stroke()
          dugAmount += a.r * 1.6
        }
      }
      for (const r of ns.rooms) {
        const p = prog(g, r.t0, r.t1)
        if (p <= 0) continue
        fillPoly(m, roomPoly(r, p, S.lumpy))
        dugAmount += r.a * r.b * p * 0.5
        done.push({ r, p })
      }
      for (const pl of ns.pools) fillPoly(m, blobPoly(pl, 0.4))
    })
    const stone = maskOf(cols, rows, pw, ph, (m) => { for (const st of ns.stones) fillPoly(m, blobPoly(st, 0.9)) })
    for (let i = 0; i < dug.length; i++) if (dug[i]) stone[i] = 0

    // 2. distance (px) from soil to the nearest dug cell (two-pass chamfer)
    const dist = new Float32Array(cols * rows)
    for (let i = 0; i < dist.length; i++) dist[i] = dug[i] ? 0 : 1e6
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

    // inner distance (px) from a dug cell to the nearest soil: for the lit inner slope
    const dIn = new Float32Array(cols * rows)
    for (let i = 0; i < dIn.length; i++) dIn[i] = dug[i] ? 1e6 : 0
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      if (!dug[i]) continue
      let d = dIn[i]
      if (x > 0) d = Math.min(d, dIn[i - 1] + cw)
      if (y > 0) {
        d = Math.min(d, dIn[i - cols] + lh)
        if (x > 0) d = Math.min(d, dIn[i - cols - 1] + dg)
        if (x < cols - 1) d = Math.min(d, dIn[i - cols + 1] + dg)
      }
      dIn[i] = d
    }
    for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) {
      const i = y * cols + x
      if (!dug[i]) continue
      let d = dIn[i]
      if (x < cols - 1) d = Math.min(d, dIn[i + 1] + cw)
      if (y < rows - 1) {
        d = Math.min(d, dIn[i + cols] + lh)
        if (x < cols - 1) d = Math.min(d, dIn[i + cols + 1] + dg)
        if (x > 0) d = Math.min(d, dIn[i + cols - 1] + dg)
      }
      dIn[i] = d
    }
    const la = (S.lightFrom * Math.PI) / 180
    const LX = Math.cos(la), LY = -Math.sin(la) // towards the light (screen y down)
    const L3 = (() => { const z = 0.8, n = Math.hypot(LX, LY, z); return [LX / n, LY / n, z / n] })()
    /** inner slope light of a dug cell: bright where the slope faces the light */
    const bevelB = (x: number, y: number, i: number) => {
      const di = dIn[i]
      if (di >= bev) return 0
      let nx = (x < cols - 1 ? dIn[i + 1] : di) - (x > 0 ? dIn[i - 1] : di)
      let ny = (y < rows - 1 ? dIn[i + cols] : di) - (y > 0 ? dIn[i - cols] : di)
      const nl = Math.hypot(nx, ny) || 1
      nx /= nl
      ny /= nl
      const t = 1 - di / bev
      const lit = Math.max(0, nx * LX + ny * LY)
      return Math.pow(t, 1.4) * (0.12 + 0.88 * lit) * S.bevelBright * (0.85 + hc(x, y) * 0.3)
    }

    // 3. room contents: jobs by depth among the finished rooms (deepest = queen, next 2 = brood, middle = food)
    const extra = new Map<number, [string, [number, number, number]]>()
    const roleOf = new Map<Room, Role>()
    {
      const fin = done.filter((d) => d.p >= 0.9).map((d) => d.r).sort((p, q) => q.cy - p.cy)
      fin.forEach((r, i) => roleOf.set(r, i === 0 ? 'queen' : i < 3 ? 'brood' : i < 3 + Math.ceil((fin.length - 3) * 0.5) ? 'food' : 'empty'))
    }
    const C = { brood: hex(S.brood), food: hex(S.food), queen: hex(S.queen) }
    const floorRow = (col: number, fromRow: number) => {
      for (let y = Math.max(0, fromRow); y < rows - 1; y++) if (dug[y * cols + col] && !dug[(y + 1) * cols + col]) return y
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
        const hs = hc(c * 3.1 + S.seed, fr * 1.7)
        if (role === 'queen') {
          // the queen herself is an ant v2 now; her eggs lie around the middle of the floor
          if (Math.abs(c - cc) < 9 && Math.abs(c - cc) > 1 && hs < 0.7) extra.set(fr * cols + c, [hs < 0.45 ? 'o' : '.', C.brood])
        } else if (role === 'brood') {
          if (hs < 0.75) extra.set(fr * cols + c, ['oO0c'[Math.floor(hs * 5.3) % 4], C.brood])
          const mid = 1 - Math.abs(c - cc) / Math.max(1, (c1 - c0) / 2)
          if (fr > 0 && dug[(fr - 1) * cols + c] && hc(c, fr + 9) < mid * 0.8) extra.set((fr - 1) * cols + c, ['o', C.brood])
        } else if (role === 'food') {
          if (hs < 0.6) extra.set(fr * cols + c, ['*:o'[Math.floor(hs * 5) % 3], C.food])
        }
      }
    }

    // 4. crystals (drawn every frame with glow; their cells stay empty in the still picture)
    const crysCell = new Set<number>()
    for (const cl of ns.crystals) {
      for (const sh of cl.shards) {
        const dx = sh.x1 - sh.x0, dy = sh.y1 - sh.y0
        const steps = Math.max(1, Math.ceil(Math.hypot(dx / cw, dy / lh)))
        const ch = lineChar(dx / cw, dy / lh)
        for (let s = 0; s <= steps; s++) {
          const col = Math.floor((sh.x0 + (dx * s) / steps) / cw), row = Math.floor((sh.y0 + (dy * s) / steps) / lh)
          if (col < 0 || row < 0 || col >= cols || row >= rows) continue
          const i = row * cols + col
          if (dug[i] || crysCell.has(i)) continue
          crysCell.add(i)
          anim.crys.push({ x: col * cw, y: row * lh, ch: s === steps ? '*' : ch, ph: (cl.ph + s * 0.13 + hash(col, row) * 0.3) % 1, tip: s === steps })
        }
      }
    }

    // 5. water: pool cells under each pool's water line (moving letters)
    const poolOf = (px: number, py: number) => ns.pools.find((pl) => Math.abs(px - pl.cx) < pl.a * 1.3 && Math.abs(py - pl.cy) < pl.b * 1.3)
    const water = new Set<number>()
    for (const pl of ns.pools) {
      const lineY = pl.cy + pl.b - 2 * pl.b * pl.fill
      const r0 = Math.ceil(lineY / lh), r1 = Math.ceil((pl.cy + pl.b * 1.3) / lh)
      const c0 = Math.max(0, Math.floor((pl.cx - pl.a * 1.3) / cw)), c1 = Math.min(cols - 1, Math.ceil((pl.cx + pl.a * 1.3) / cw))
      for (let y = Math.max(0, r0); y < Math.min(rows, r1); y++) {
        for (let x = c0; x <= c1; x++) {
          const i = y * cols + x
          if (!dug[i] || poolOf(x * cw, y * lh) !== pl) continue
          water.add(i)
          anim.water.push({ x: x * cw, y: y * lh, k: y - r0, c: x, d: Math.max(1, r1 - r0), b: lines ? bevelB(x, y, i) : 0 })
        }
      }
    }

    // 5b. crystal lamps (some finished rooms + the queen's), lights, ants carrying crystals
    const fin = new Set(done.filter((d) => d.p >= 0.9).map((d) => d.r))
    ns.rooms.forEach((r, k) => {
      if (!fin.has(r) || (roleOf.get(r) !== 'queen' && hash(k * 7.7, S.seed) >= S.lamps)) return
      const col = Math.round((r.cx - r.a * 0.45) / cw)
      const fr = floorRow(col, Math.floor(r.cy / lh))
      if (fr < 0) return
      for (let c = col - 1; c <= col + 1; c++) extra.delete(fr * cols + c)
      anim.lamps.push({ x: col * cw, y: fr * lh, r: r.a * S.lampLight, ph: hash(k, 3), cells: [] })
    })
    anim.lights = ns.crystals.map((cl) => {
      let sx = 0, sy = 0
      for (const sh of cl.shards) { sx += (sh.x0 + sh.x1) / 2; sy += (sh.y0 + sh.y1) / 2 }
      return { x: sx / cl.shards.length, y: sy / cl.shards.length, ph: cl.ph }
    })
    if (lines) {
      anim.rooms = base.rooms
      const finIdx = new Set<number>()
      ns.rooms.forEach((r, k) => { if (fin.has(r)) finIdx.add(k) })
      const edges = base.tunnels.filter((t) => t.a >= 0 && prog(g, t.t0, t.t1) >= 1 && finIdx.has(t.a) && finIdx.has(t.b))
      for (const e of edges) for (const k of [e.a, e.b]) {
        if (!anim.adj.has(k)) anim.adj.set(k, [])
        anim.adj.get(k)!.push(e)
      }
      // the ants live in nest coordinates: moving the camera keeps them walking
      const ck = `${nestKey}|${g.toFixed(3)}|${x0}|${S.ants}|${S.antSize}`
      const old = antCache.get(ck)
      const uW = Math.min(base.W, base.H) / 100
      if (old) { anim.ants = old.ants; anim.field = old.field }
      else {
        const field = openField(base, g, S.lumpy, Math.max(1, uW * 0.4))
        anim.field = field
        const homes = [...anim.adj.keys()]
        const Heff = (S.antSize * uW) / antV2Length()
        const n = homes.length ? Math.round(S.ants) : 0
        for (let k = 0; k < n; k++) {
          // start on the floor of a room: straight down from a spot in it to the wall
          const r = base.rooms[homes[Math.floor(hash(k, 9 + S.seed) * homes.length)]]
          let x = r.cx + (hash(k, 4) - 0.5) * r.a, y = r.cy
          for (let i = 0; i < 400 && fieldAt(field, x, y) > field.gr; i++) y += field.gr * 0.5
          const surf = new Surface(field, x, y, field.gr * 0.4, uW * 0.4)
          const ant = new AntV2()
          const dir: 1 | -1 = hash(k, 6) < 0.5 ? 1 : -1
          ant.place(0, 0, dir > 0 ? 0 : Math.PI, Heff)
          anim.ants.push({ ant, surf, target: 0, dir, wait: hash(k, 7) * 2, home: null })
        }
        // the queen: on the floor of the deepest finished room, among her eggs
        let qi = -1
        ns.rooms.forEach((r, k) => { if (fin.has(r) && (qi < 0 || base.rooms[k].cy > base.rooms[qi].cy)) qi = k })
        if (qi >= 0) {
          const r = base.rooms[qi]
          let x = r.cx, y = r.cy
          for (let i = 0; i < 400 && fieldAt(field, x, y) > field.gr; i++) y += field.gr * 0.5
          const surf = new Surface(field, x, y, field.gr * 0.4, uW * 0.4)
          const ant = new AntV2()
          ant.queen = true
          ant.place(0, 0, hash(qi, 3) < 0.5 ? 0 : Math.PI, Heff)
          anim.ants.unshift({ ant, surf, target: 0, dir: 1, wait: 1, home: [-r.a * 0.45, r.a * 0.45] })
        }
        if (antCache.size > 12) antCache.clear()
        antCache.set(ck, { ants: anim.ants, field })
      }
    }

    // 6. still letters, grouped by colour
    const dark = hex(S.soilDark), light = hex(S.soilLight), rimC = hex(S.rimLight)
    const wallC = hex(S.wall), grainC = hex(S.grainColor), sEdge = hex(S.stoneEdge), sFill = hex(S.stoneFill)
    const grassC = lines ? mix(wallC, [0, 0, 0], 0.45) : hex(S.grass)
    const sr = Math.floor(ns.top / lh)
    const entC = Math.round(ns.entX / cw)
    const moundH = Math.min(sr - 1, (Math.sqrt(dugAmount) / lh) * 0.35)
    const moundW = moundH * 3.2
    const groups = new Map<string, number[]>()
    const chars: string[] = []
    const cellCh: string[] = new Array(cols * rows).fill('')
    const put = (x: number, y: number, ch: string, c: [number, number, number]) => {
      cellCh[Math.round(y / lh) * cols + Math.round(x / cw)] = ch
      const key = `rgb(${c[0] & 248},${c[1] & 248},${c[2] & 248})`
      let gr = groups.get(key)
      if (!gr) groups.set(key, (gr = []))
      gr.push(x, y, chars.length)
      chars.push(ch)
    }
    /** (gx, gy) towards the open side, from the 8 neighbours where `open(i)` is true */
    const towards = (x: number, y: number, open: (i: number) => boolean): [number, number, number] => {
      let gx = 0, gy = 0, n = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue
        if (open(yy * cols + xx)) { gx += dx; gy += dy; n++ }
      }
      return [gx, gy, n]
    }
    /** true if a direct neighbour (left / right / up / down) is open: edges stay one letter thin */
    const touches = (x: number, y: number, open: (i: number) => boolean) =>
      (x > 0 && open(y * cols + x - 1)) || (x < cols - 1 && open(y * cols + x + 1)) ||
      (y > 0 && open((y - 1) * cols + x)) || (y < rows - 1 && open((y + 1) * cols + x))
    const stoneAt = (px: number, py: number) => ns.stones.find((st) => Math.abs(px - st.cx) < st.a * 1.4 && Math.abs(py - st.cy) < st.b * 1.4)

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x
        const px = x * cw, py = y * lh
        if (y < sr) {
          // sky: dirt pile around the entrance + ground line + grass
          const dx = Math.abs(x - entC)
          const mh = moundW > 0 && dx > 1 ? moundH * (1 - (dx / moundW) ** 2) : 0
          if (mh > 0 && sr - y <= mh) put(px, py, hc(x, y) < 0.5 ? ':' : '.', lines ? mix(wallC, [0, 0, 0], 0.35 + hc(y, x) * 0.3) : mix(light, rimC, hc(y, x) * 0.5))
          else if (lines && y === sr - 1 && dx > 1) put(px, py, '_', mix(wallC, [0, 0, 0], 0.15))
          else if (y === sr - (lines ? 2 : 1) && dx > 2 && hc(x, 3) < (lines ? 0.25 : 0.55)) put(px, py, ",'\";|"[Math.floor(hc(x, 7) * 5)], mix(grassC, [0, 0, 0], hc(x, 1) * 0.4))
          continue
        }
        if (crysCell.has(i) || water.has(i)) continue
        const ex = extra.get(i)
        if (ex) { put(px, py, ex[0], ex[1]); continue }
        if (dug[i]) {
          if (lines) {
            const hb = hc(x + 3, y + 5)
            if (dIn[i] < bev) {
              const b = bevelB(x, y, i)
              if (b > 0.06) put(px, py, BEVEL_RAMP[Math.min(BEVEL_RAMP.length - 1, Math.floor(b * BEVEL_RAMP.length))], mix([0, 0, 0], wallC, Math.min(1, b + 0.12)))
              else if (hb < 0.6) put(px, py, hb < 0.3 ? ':' : '.', LATENT) // shadow side: shows only in crystal light
            } else if (hb < S.backDots) put(px, py, '.', mix([0, 0, 0], wallC, 0.14))
            else if (hb < 0.4) put(px, py, hc(x, y) < 0.5 ? '.' : ',', LATENT) // back wall: shows only in crystal light
            continue
          }
          if (!lines && y < rows - 1 && !dug[i + cols] && hc(x, y) < 0.35) put(px, py, '_', mix(dark, light, 0.25))
          continue
        }
        if (stone[i]) {
          const [gx, gy, n] = towards(x, y, (j) => !stone[j])
          if (n > 0 && touches(x, y, (j) => !stone[j])) {
            const gl = Math.hypot(gx, gy) || 1
            const f = -(gx * LX + gy * LY) / gl // outline facing the light = brighter
            put(px, py, edgeChar(gx, gy), mix([0, 0, 0], mix(sEdge, [255, 255, 255], Math.max(0, f) * 0.35), 1 - S.wallShade * 0.5 * (1 - f)))
            continue
          }
          const st = stoneAt(px, py)
          if (!st) continue
          // round body: normal of a squashed sphere, lit by the same light
          const nx = (px - st.cx) / st.a, ny = (py - st.cy) / st.b
          const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, nx * nx + ny * ny)))
          const lam = clamp01(nx * L3[0] + ny * L3[1] + nz * L3[2])
          const l = clamp01(0.1 + (lam - 0.1) * S.stoneVolume + (hc(x, y) - 0.5) * 0.15)
          const ch = STONE_RAMP[Math.min(STONE_RAMP.length - 1, Math.floor(l * STONE_RAMP.length))]
          if (ch !== ' ') put(px, py, ch, mix(sFill, mix(sEdge, [255, 255, 255], l * 0.4), l))
          continue
        }
        const d = dist[i]
        if (lines) {
          // wall = soil cell touching the dug part
          if (d <= Math.max(cw, lh) + 0.01 && touches(x, y, (j) => !!dug[j])) {
            const [gx, gy, n] = towards(x, y, (j) => !!dug[j])
            if (n > 0) {
              const gl = Math.hypot(gx, gy) || 1
              const f = (gx * LX + gy * LY) / gl // open side towards the light = this wall is lit
              const k = 1 - S.wallShade * (1 - (f + 1) / 2)
              put(px, py, edgeChar(gx, gy), mix([0, 0, 0], wallC, k * (0.9 + hc(x, y) * 0.1)))
              continue
            }
          }
          if (d < rimP && hc(x + 7, y) < 0.35 * (1 - d / rimP)) { put(px, py, '.', mix(grainC, wallC, 0.25)); continue }
          const hv = hc(x, y)
          const band = 0.5 + 0.5 * Math.sin(py * 0.09 + vnoise(px * 0.01, py * 0.02) * 4)
          if (hv < S.grain * (1 - S.layers + band * S.layers * 2)) put(px, py, hv < S.grain * 0.3 ? ',' : '.', grainC)
          else if (hv > 0.997) put(px, py, 'o', mix(grainC, wallC, 0.15))
          continue
        }
        // old brown soil look
        const depthT = (py - ns.top) / (ph - ns.top)
        const humus = py - ns.top < ph * 0.03 ? 0.18 : 0
        const band = S.layers * (0.5 + 0.5 * Math.sin(py * 0.11 + vnoise(px * 0.012, py * 0.02) * 4)) * 0.45
        let br = 0.42 - 0.18 * depthT - humus + hc(x, y) * 0.32 + band
        let rimT = 0
        if (d < rimP) {
          rimT = 1 - d / rimP
          br += rimT * 0.45
        }
        br = clamp01(br)
        put(px, py, SOIL_RAMP[Math.min(SOIL_RAMP.length - 1, Math.floor(br * SOIL_RAMP.length))], mix(mix(dark, light, br), rimC, rimT * 0.6))
      }
    }
    sctx.textBaseline = 'top'
    for (const [style, gr] of groups) {
      sctx.fillStyle = style
      for (let k = 0; k < gr.length; k += 3) sctx.fillText(chars[gr[k + 2]], x0 + gr[k], gr[k + 1])
    }
    sctx.font = `12px ${font}`
    sctx.fillStyle = '#9a9a9a'
    sctx.fillText(label, x0 + 10, 8)

    // where room light may go: open cells spread it, wall letters catch it, soil blocks it
    const kind = new Uint8Array(cols * rows)
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x
      kind[i] = dug[i] ? 1 : y >= sr && touches(x, y, (j) => !!dug[j]) ? 2 : 0
    }
    Object.assign(anim, { cols, rows, cw, lh, kind, cellCh, z: zs, vx: view?.vx ?? 0, vy: view?.vy ?? 0, u: Math.min(base.W, base.H) / 100 })
    if (S.lightsOn) for (const l of anim.lamps) l.cells = glowCells(anim, l.x + cw * 0.5, l.y - lh * 0.5, l.r)
    return anim
  }

  /** zoom camera: top-left corner of the view in nest coordinates */
  const viewOf = (): View => {
    const z = Math.max(1, S.zoom)
    S.camX = Math.min(1 - 0.5 / z, Math.max(0.5 / z, S.camX))
    S.camY = Math.min(1 - 0.5 / z, Math.max(0.5 / z, S.camY))
    return { z, vx: S.camX * W - W / (2 * z), vy: S.camY * H - H / (2 * z) }
  }
  const onDbl = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect()
    const mx = e.clientX - r.left, my = e.clientY - r.top
    if (S.view === 'one') {
      S.camX = mx / W
      S.camY = my / H
      if (S.zoom < 2) S.zoom = 4
      S.view = 'zoom'
    } else if (S.view === 'zoom') {
      S.view = 'one'
      S.follow = false
    }
  }
  /** one smooth zoom: overview (1) <-> close (12); the nest point under the mouse stays put */
  const onWheel = (e: WheelEvent) => {
    if (S.view !== 'zoom' && S.view !== 'one') return
    e.preventDefault()
    const r = canvas.getBoundingClientRect()
    const mx = e.clientX - r.left, my = e.clientY - r.top
    const v: View = S.view === 'one' ? { z: 1, vx: 0, vy: 0 } : viewOf()
    const wx = v.vx + mx / v.z, wy = v.vy + my / v.z
    const z = Math.min(12, Math.max(1, v.z * Math.exp(-e.deltaY * 0.0015)))
    if (z <= 1.001) {
      S.view = 'one'
      S.zoom = 1
      S.follow = false
      return
    }
    S.view = 'zoom'
    S.growth = 1
    S.zoom = z
    S.camX = (wx - mx / z + W / (2 * z)) / W
    S.camY = (wy - my / z + H / (2 * z)) / H
  }
  let drag: { x: number; y: number } | null = null
  const onDown = (e: PointerEvent) => { if (S.view === 'zoom') { drag = { x: e.clientX, y: e.clientY }; S.follow = false } }
  const onMove = (e: PointerEvent) => {
    if (!drag) return
    S.camX -= (e.clientX - drag.x) / (S.zoom * W)
    S.camY -= (e.clientY - drag.y) / (S.zoom * H)
    drag = { x: e.clientX, y: e.clientY }
  }
  const onUp = () => { drag = null }
  canvas.addEventListener('dblclick', onDbl)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  /** follow: move the camera only when the ant gets near the edge (a move = rebuild) */
  const follow = () => {
    if (S.view !== 'zoom' || !S.follow || !anims[0]) return
    const a = anims[0]
    const na0 = a.ants[0]
    if (!na0) return
    const c = na0.surf.at(na0.ant.x)
    const sx = (c.x - a.vx) * a.z, sy = (c.y - a.vy) * a.z
    if (sx < W * 0.3 || sx > W * 0.7 || sy < H * 0.3 || sy > H * 0.7) {
      S.camX = c.x / W
      S.camY = c.y / H
    }
  }

  /** rebuild the still picture */
  const build = () => {
    sctx.clearRect(0, 0, W, H) // transparent: crystal light colours only the letters
    anims = []
    if (S.view === 'one') {
      anims.push(panel(0, W, S.growth, `overview  ·  growth ${Math.round(S.growth * 100)} %  ·  seed ${S.seed}  ·  wheel / double-click = zoom in`))
      return
    }
    if (S.view === 'zoom') {
      anims.push(panel(0, W, S.growth, `zoom x${S.zoom.toFixed(1)}  ·  drag = move  ·  wheel = zoom  ·  double-click = overview${S.follow ? '  ·  following an ant' : ''}`, viewOf()))
      return
    }
    const gap = 12
    const pw = (W - gap * 2) / 3
    const stages: [number, string][] = [[S.stageStart, 'start'], [S.stageMid, 'middle'], [1, 'full']]
    stages.forEach(([g, name], k) => {
      sctx.save()
      sctx.beginPath()
      sctx.rect(k * (pw + gap), 0, pw, H)
      sctx.clip()
      anims.push(panel(k * (pw + gap), pw, g, `${name} · ${Math.round(g * 100)} %${k === 0 ? `  ·  seed ${S.seed}` : ''}`))
      sctx.restore()
    })
    sctx.strokeStyle = '#333'
    sctx.lineWidth = 1
    for (let k = 1; k < 3; k++) {
      const x = k * (pw + gap) - gap / 2
      sctx.beginPath()
      sctx.moveTo(x, 0)
      sctx.lineTo(x, H)
      sctx.stroke()
    }
  }

  // light = the still letters inside a circle, coloured and added on top (black stays black)
  const tmp = document.createElement('canvas')
  const tctx = tmp.getContext('2d')!
  const light = (x: number, y: number, r: number, rgb: string, k: number) => {
    if (r < 2 || k <= 0) return
    const s = Math.ceil(r * 2 * dpr)
    if (tmp.width !== s) tmp.width = tmp.height = s
    tctx.globalCompositeOperation = 'source-over'
    tctx.clearRect(0, 0, s, s)
    tctx.drawImage(stat, (x - r) * dpr, (y - r) * dpr, s, s, 0, 0, s, s)
    tctx.globalCompositeOperation = 'source-in'
    const gr = tctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    gr.addColorStop(0, `rgba(${rgb},${Math.min(1, k).toFixed(2)})`)
    gr.addColorStop(0.5, `rgba(${rgb},${(Math.min(1, k) * 0.7).toFixed(2)})`)
    gr.addColorStop(1, `rgba(${rgb},0)`)
    tctx.fillStyle = gr
    tctx.fillRect(0, 0, s, s)
    ctx.globalCompositeOperation = 'lighter'
    ctx.drawImage(tmp, 0, 0, s, s, x - r, y - r, r * 2, r * 2)
    ctx.globalCompositeOperation = 'source-over'
  }
  /** room light: the reached letters in the light colour + soft glow on the open cells */
  const glow = (a: Anim, cells: [number, number][], k: number, rgb: string) => {
    if (!cells.length || k <= 0) return
    ctx.globalCompositeOperation = 'lighter'
    for (const [i, b0] of cells) {
      const b = b0 * b0 * (3 - 2 * b0)
      const x = a.x0 + (i % a.cols) * a.cw, y = ((i / a.cols) | 0) * a.lh
      if (S.airGlow > 0 && a.kind[i] === 1) {
        ctx.fillStyle = `rgba(${rgb},${(S.airGlow * b).toFixed(3)})`
        ctx.fillRect(x, y, a.cw, a.lh)
      }
      const ch = a.cellCh[i]
      if (ch) {
        ctx.fillStyle = `rgba(${rgb},${Math.min(1, k * b).toFixed(2)})`
        ctx.fillText(ch, x, y)
      }
    }
    ctx.globalCompositeOperation = 'source-over'
  }

  /** an ant on the wall surface, ant v2 style: walk a few body lengths, stop now and then,
   *  sometimes turn around (a real 3D turn: it turns through the depth of the glass) */
  const stepAnt = (a: Anim, na: NestAnt, dt: number) => {
    const Heff = (S.antSize * a.u) / antV2Length()
    const bodyL = S.antSize * a.u
    const ant = na.ant
    na.surf.extend(ant.x - bodyL * 3, ant.x + bodyL * 3)
    if (ant.queen) {
      // sparkles rise off her back, away from the floor
      if (!na.sparks) na.sparks = new Sparks()
      const q = na.surf.at(ant.x)
      const bl = bodyL * ant.m.size
      const up = ANTV2.bodyHeight * ANTV2.legLength * Heff * ant.m.size * ant.m.legs * 1.3
      na.sparks.update(dt, q.x + q.ux * up, q.y + q.uy * up, bl * 0.4, q.ux, q.uy, ANTV2.sparkSpeed * bl)
    }
    if (na.wait > 0) {
      na.wait -= dt
      ant.rest(dt, Heff)
      return
    }
    if (Math.abs(ant.x - na.target) < bodyL * 0.3) {
      if (na.home) {
        // the queen: mostly rests, now and then a few slow steps on her own floor
        if (Math.random() < 0.75) na.wait = (ANTV2.pause[0] + Math.random() * (ANTV2.pause[1] - ANTV2.pause[0])) * 3
        na.target = na.home[0] + Math.random() * (na.home[1] - na.home[0])
      } else {
        if (Math.random() < ANTV2.pauseChance) na.wait = ANTV2.pause[0] + Math.random() * (ANTV2.pause[1] - ANTV2.pause[0])
        if (Math.random() < 0.25) na.dir = (na.dir > 0 ? -1 : 1)
        na.target = ant.x + na.dir * bodyL * (2 + Math.random() * 6)
      }
    }
    ant.walkTo(dt, Heff, na.target, 0, S.antSpeed * ant.m.speed, bodyL * 0.25 * ant.m.size)
  }

  /** still picture + crystal light + water + crystals + lamps + ants */
  const draw = (t: number, dt: number) => {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    ctx.drawImage(stat, 0, 0, W, H)
    ctx.font = `${S.fontSize}px ${font}`
    ctx.textBaseline = 'top'
    const wc = hex(S.water).join(',')
    const cc = hex(S.crystal).join(',')
    for (const a of anims) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(a.x0, 0, a.w, H)
      ctx.clip()
      for (const na of a.ants) stepAnt(a, na, dt)
      // light on the walls
      if (S.lightsOn) {
        for (const l of a.lights) light(a.x0 + l.x, l.y, S.crystalLight * a.z, cc, S.crystalLightStrength * (0.8 + 0.2 * Math.sin(t * 1.7 + l.ph * 6.283)))
        for (const l of a.lamps) glow(a, l.cells, S.lampStrength * (0.85 + 0.15 * Math.sin(t * 1.3 + l.ph * 6.283)), cc)
      }
      // water: slope light under the water (blue, darker deeper) + waves
      for (const c of a.water) {
        let ch = '', al = 0
        if (c.k === 0) {
          const v = Math.sin(c.c * 0.6 + t * 2.2) + 0.6 * Math.sin(c.c * 0.23 - t * 1.3)
          ch = v > 0.4 ? '~' : v < -0.9 ? '_' : '-'
          al = 1
        } else {
          const fade = 1 - (0.6 * c.k) / c.d
          const v = vnoise(c.c * 0.35 + t * 0.5, c.k * 0.6 - t * 0.3)
          if (v > 0.5) { ch = '~'; al = (0.35 + (v - 0.5) * 2) * fade }
          else if (c.b > 0.06) { ch = BEVEL_RAMP[Math.min(BEVEL_RAMP.length - 1, Math.floor(c.b * BEVEL_RAMP.length))]; al = Math.min(1, c.b * 0.85) * fade }
          else if (hash(c.c, c.k) < 0.35) { ch = '.'; al = 0.25 * fade }
          else continue
        }
        ctx.fillStyle = `rgba(${wc},${al.toFixed(2)})`
        ctx.fillText(ch, a.x0 + c.x, c.y)
      }
      // crystals + lamps (glowing)
      ctx.shadowColor = S.crystal
      ctx.shadowBlur = S.crystalGlow
      for (const c of a.crys) {
        const tw = 0.7 + 0.3 * Math.sin(t * 1.7 + c.ph * 6.283)
        ctx.fillStyle = `rgba(${cc},${tw.toFixed(2)})`
        ctx.fillText(c.ch, a.x0 + c.x, c.y)
        if (c.tip) {
          const f = (t * S.sparkle + c.ph * 7) % 1
          if (f < 0.08) {
            ctx.shadowBlur = S.crystalGlow * 3
            ctx.fillStyle = `rgba(255,255,255,${(1 - Math.abs(f - 0.04) / 0.04).toFixed(2)})`
            ctx.fillText('+', a.x0 + c.x, c.y)
            ctx.shadowBlur = S.crystalGlow
          }
        }
      }
      ctx.fillStyle = `rgb(${cc})`
      for (const l of a.lamps) {
        ctx.fillText('\\|/', a.x0 + l.x - cw, l.y)
        ctx.fillText('*', a.x0 + l.x, l.y - lh)
      }
      // ants (ant v2) clinging to the wall surfaces
      ctx.shadowBlur = 0
      const antL = S.antSize * a.u * a.z
      const Heff = (S.antSize * a.u) / antV2Length()
      for (const na of a.ants) {
        const ant = na.ant
        const q0 = na.surf.at(ant.x)
        const sx = a.x0 + (q0.x - a.vx) * a.z, sy = (q0.y - a.vy) * a.z
        if (sx < a.x0 - antL * 2 || sx > a.x0 + a.w + antL * 2 || sy < -antL * 2 || sy > H + antL * 2) continue
        if (antL < 12) {
          ctx.fillStyle = ANTV2.nestColor
          ctx.fillText('o', sx - cw / 2, sy - lh / 2)
          continue
        }
        // side view on its wall: x = along the surface, y = into the glass, z = away from the wall.
        // The body is RIGID: one frame at the surface point under the ant, tilted like the line
        // between the surface under its back and its front (it tilts over corners, never stretches).
        // Only the feet sit exactly on the surface (blended by height: feet on it, body rigid).
        const yOff = (ANTV2.reach * ANTV2.legLength * Heff * ant.m.legs + ANTV2.bodySize * Heff * 0.3) * ant.m.size
        const half = ((S.antSize * a.u) / 2) * ant.m.size
        const qc = na.surf.at(ant.x), qa = na.surf.at(ant.x - half), qb = na.surf.at(ant.x + half)
        let tx = qb.x - qa.x, ty = qb.y - qa.y
        const tl = Math.hypot(tx, ty)
        if (tl < 1e-3) { tx = qc.tx; ty = qc.ty } else { tx /= tl; ty /= tl }
        let ux = -ty, uy = tx
        if (ux * qc.ux + uy * qc.uy < 0) { ux = -ux; uy = -uy }
        const bh = ANTV2.bodyHeight * ANTV2.legLength * Heff * ant.m.size * ant.m.legs
        const pj: Proj = {
          side: true,
          k: a.z,
          pt: (x, y, z) => {
            const up = z + (y + yOff) * ANTV2.sideTilt
            const rx = qc.x + tx * (x - ant.x) + ux * up, ry = qc.y + ty * (x - ant.x) + uy * up
            const w = clamp01(z / Math.max(1e-6, bh * 0.7))
            let px = rx, py = ry
            if (w < 1) {
              const q = na.surf.at(x)
              px = q.x + q.ux * up + (rx - q.x - q.ux * up) * w
              py = q.y + q.uy * up + (ry - q.y - q.uy * up) * w
            }
            return [a.x0 + (px - a.vx) * a.z, (py - a.vy) * a.z]
          },
          ang: () => Math.atan2(ty, tx),
        }
        drawAntV2At(ctx, ant, Heff, pj, sx, sy, antL * 1.8 * ant.m.size, font, a.x0, 0, [a.x0, 0, a.x0 + a.w, H])
        na.sparks?.draw(ctx, (x, y) => [a.x0 + (x - a.vx) * a.z, (y - a.vy) * a.z], font, Math.max(6, Math.round(ANTV2.sparkSize * (Heff * a.z) / 912)))
        ctx.font = `${S.fontSize}px ${font}`
      }
      ctx.restore()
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
    follow()
    const key = JSON.stringify(S) + W + 'x' + H
    if (key !== lastKey) {
      lastKey = key
      build()
    }
    if (t - lastDraw > 1000 / 40) {
      draw(t / 1000, Math.min(0.1, lastDraw ? (t - lastDraw) / 1000 : 0))
      lastDraw = t
    }
  }
  resize()
  raf = requestAnimationFrame(loop)

  return {
    stop: () => {
      cancelAnimationFrame(raf)
      canvas.removeEventListener('dblclick', onDbl)
      canvas.removeEventListener('wheel', onWheel)
      canvas.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    },
    overview: () => { S.view = 'one'; S.growth = 1; S.follow = false },
    zoomView: () => { S.view = 'zoom'; S.growth = 1; if (S.zoom < 2) S.zoom = 4 },
    followAnt: () => { S.view = 'zoom'; S.growth = 1; S.follow = true; if (S.zoom < 2) S.zoom = 4 },
    newNest: () => { S.seed = 1 + Math.floor(Math.random() * 99998) },
    play: () => {
      S.view = 'one'
      S.growth = 0
      playing = true
    },
  }
}
