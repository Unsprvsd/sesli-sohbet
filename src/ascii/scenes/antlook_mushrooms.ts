// GLOWING MUSHROOMS of the ant nest (ant farm v2 only). Made of keyboard letters only:
//   cap  = ( ) _ ^ o      gills = ' "      stem = | !      halo = . :
// Orange / white / cyan (cyan mostly near water or crystals), 3 sizes, clusters of 1-3 on room floors
// (never under lamps / food / eggs) + one bigger orange cluster on the surface next to the entrance.
// "Living letters" style: every letter its own shade by the light (lit side + cap brighter), soft glow,
// a few letters that twinkle. Cheap: each cluster is drawn ONCE into a cached picture (per zoom step);
// per frame only the picture is blitted with a slow alpha pulse + a few twinkling letters are redrawn.

import { hash } from './antShared'

export const MUSH = {
  on: true,
  rooms: 0.55, // part of the finished rooms that get a cluster
  perRoom: 3, // most mushrooms in one room cluster (1..3)
  size: 1, // letter size of the mushrooms (x the nest letter size)
  glow: 6, // px soft glow around the letters
  halo: 0.5, // how many dim '.' ':' letters float around a mushroom (0 = none)
  haloDim: 0.35, // brightness of the halo letters
  orange: 1, // colour mix on the room floors (weights, they are normalised)
  white: 0.5,
  cyan: 0.4,
  cyanNear: 4, // cyan weight x this near water pools / crystals (x 1/this far from them)
  pulse: 0.12, // slow brightness breathing (0 = none)
  twinkle: 0.2, // part of the cap letters that twinkle white now and then
  twinkleSpeed: 0.35, // twinkles per second
  surface: true, // the big orange cluster on the ground line
  surfaceCount: 5, // mushrooms in it (1..5)
  surfaceSize: 1.3, // its letter size (x the room mushrooms)
  surfaceSide: 1, // 1 = right of the entrance, -1 = left
  surfaceDist: 17, // distance from the entrance (cells)
  orangeColor: '#ff9a3c',
  whiteColor: '#f2eee2',
  cyanColor: '#6fe3ff',
}

type Item = { dx: number; w: number; h: number; u: number; uc: number } // dx = centre (cells), w = cap width, h = stem rows
export type MushCluster = {
  x: number; y: number // base centre: x, floor y (px)
  items: Item[]
  r: number // 0..1: shows when r < MUSH.rooms
  near: boolean // near water / crystals
  surface: boolean
  pics: Map<string, Pic>
  sig: string
}
type Pic = { cv: HTMLCanvasElement; ax: number; ay: number; tw: { x: number; y: number; ch: string; rgb: string; ph: number }[] }

const store = new WeakMap<object, MushCluster[]>()

export type RoomPlaceArgs = {
  rooms: { cx: number; cy: number; a: number; k: number; role: string }[] // finished rooms
  cols: number; cw: number; lh: number; seed: number
  floorRow: (col: number, fromRow: number) => number // -1 = none
  open: (col: number, row: number) => boolean // dug (air) cell
  blocked: (col: number, floorRow: number) => boolean // lamp / food / egg there
  near: (x: number, y: number) => boolean // close to water or crystals
}

/** work out all possible room clusters once (the knobs only filter them later) */
export function placeRoomMushrooms(key: object, A: RoomPlaceArgs) {
  const out: MushCluster[] = []
  for (const rm of A.rooms) {
    const k = rm.k
    const R = (b: number) => hash(k * 3.17 + A.seed * 0.7, b + 41)
    const c0 = Math.floor((rm.cx - rm.a * 0.7) / A.cw), c1 = Math.ceil((rm.cx + rm.a * 0.7) / A.cw)
    const cc = Math.round(rm.cx / A.cw), half = Math.max(2, (c1 - c0) / 2)
    const r0 = Math.floor(rm.cy / A.lh)
    const busy = rm.role !== 'empty' // queen / brood / food rooms: only the outer edges stay free
    const side = R(1) < 0.5 ? -1 : 1
    let col = busy ? Math.round(cc + side * half * (0.62 + 0.2 * R(2))) : Math.round(cc + (R(2) - 0.5) * half * 1.3)
    const items: Item[] = []
    let fr0 = -1
    for (let m = 0; m < 3; m++) {
      const u = R(10 + m)
      const w = u < 0.45 ? 3 : u < 0.85 ? 5 : 7
      const h = w === 3 ? 1 : w === 5 ? 2 : 3
      // next mushroom sits to the side of the previous one (no overlap)
      const prev = items[items.length - 1]
      const cMid = prev ? Math.round(col + prev.dx + (prev.w + w) / 2 + 0.5) : col
      const fr = A.floorRow(cMid, r0)
      if (fr < 0) break
      if (fr0 < 0) fr0 = fr
      if (Math.abs(fr - fr0) > 1) break
      let ok = true
      for (let c = cMid - (w - 1) / 2; c <= cMid + (w - 1) / 2 && ok; c++) {
        const f2 = A.floorRow(Math.round(c), r0)
        if (f2 !== fr || A.blocked(Math.round(c), fr)) ok = false
        for (let rr = 1; rr <= h + 3 && ok; rr++) if (!A.open(Math.round(c), fr - rr)) ok = false
      }
      if (!ok) break
      items.push({ dx: cMid - col, w, h, u: R(20 + m), uc: R(30 + m) })
    }
    if (!items.length || fr0 < 0) continue
    out.push({ x: col * A.cw + A.cw * 0.5, y: fr0 * A.lh, items, r: R(5), near: A.near(rm.cx, rm.cy + rm.a * 0.4), surface: false, pics: new Map(), sig: '' })
  }
  store.set(key, out)
}

export type MushView = {
  x0: number; w: number // panel left edge + width (screen px)
  vx: number; vy: number; z: number // surface cluster: screen = (world - v) * z
  groundY: number; entX: number; cols: number; cw: number; lh: number; seed: number
  hasGround: boolean
  font: string; fontSize: number
  cw1: number; lh1: number // letter cell of the still picture (room clusters are placed in that space)
}

const rgbOf = (hex: string): [number, number, number] => {
  const v = parseInt(hex.slice(1), 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}
const LIGHT: Record<number, [number, number, number]> = { 0: [255, 226, 160], 1: [255, 255, 255], 2: [214, 250, 255] }

const surfCache = new Map<string, MushCluster>()
function surfaceCluster(v: MushView): MushCluster {
  const P = MUSH
  const key = [v.seed, v.cols, v.cw, v.lh, v.entX, v.groundY, P.surfaceSide, P.surfaceDist].join('|')
  const hit = surfCache.get(key)
  if (hit) return hit
  if (surfCache.size > 6) surfCache.clear()
  const items: Item[] = [
    { dx: 0, w: 9, h: 4, u: 0.1, uc: 0.1 }, { dx: 7.5, w: 7, h: 3, u: 0.2, uc: 0.2 }, { dx: -6.5, w: 5, h: 2, u: 0.3, uc: 0.3 },
    { dx: -10.5, w: 3, h: 1, u: 0.4, uc: 0.4 }, { dx: 12.5, w: 3, h: 1, u: 0.5, uc: 0.5 },
  ]
  let x = v.entX + P.surfaceSide * P.surfaceDist * v.cw
  const lim = 14 * v.cw
  x = Math.max(lim, Math.min(v.cols * v.cw - lim, x))
  const c: MushCluster = { x, y: v.groundY, items, r: 0, near: false, surface: true, pics: new Map(), sig: '' }
  surfCache.set(key, c)
  return c
}

function pickColour(it: Item, near: boolean, surface: boolean): number {
  if (surface) return 0
  const P = MUSH
  const wo = Math.max(0, P.orange), ww = Math.max(0, P.white)
  const wc = Math.max(0, P.cyan) * (near ? Math.max(1, P.cyanNear) : 1 / Math.max(1, P.cyanNear))
  const sum = wo + ww + wc || 1
  const t = it.uc * sum
  return t < wo ? 0 : t < wo + ww ? 1 : 2
}

/** make the cached picture of one cluster at letter pitch (pw, ph) and font size fs */
function buildPic(c: MushCluster, pw: number, ph: number, fs: number, font: string): Pic {
  const P = MUSH
  const n = c.surface ? Math.min(5, Math.max(1, Math.round(P.surfaceCount))) : Math.min(3, Math.max(1, Math.round(P.perRoom)))
  const items = c.items.slice(0, n)
  type L = { cx: number; cy: number; ch: string; b: number; col: number; halo: boolean; tw: boolean }
  const letters: L[] = []
  const occ = new Set<string>()
  const put = (cx: number, cy: number, ch: string, b: number, col: number, tw = false) => {
    letters.push({ cx, cy, ch, b, col, halo: false, tw })
    occ.add(cx + ',' + cy)
  }
  let minC = 1e9, maxC = -1e9, maxH = 0
  items.forEach((it, idx) => {
    const col = pickColour(it, c.near, c.surface)
    const half = (it.w - 1) / 2
    const cx0 = Math.round(it.dx)
    const top = it.h + 3
    minC = Math.min(minC, cx0 - half); maxC = Math.max(maxC, cx0 + half); maxH = Math.max(maxH, top)
    const lit = (i: number) => 1 - (i / Math.max(1, it.w - 1)) * 0.45 // lit from the left
    const R = (a: number, b = 0) => hash(idx * 5.1 + it.u * 99 + a, b + 3)
    // cap: top row _ (^ in the middle), middle row ( o ... ) with a few o ^ .
    for (let i = 1; i < it.w - 1; i++) {
      const mid = i === half
      put(cx0 - half + i, -top, mid && it.w >= 5 ? '^' : '_', 0.85 * lit(i) + 0.15, col, R(i, 1) < P.twinkle)
    }
    put(cx0 - half, -(top - 1), '(', 0.7, col)
    put(cx0 + half, -(top - 1), ')', 0.45, col)
    for (let i = 1; i < it.w - 1; i++) {
      const r = R(i, 2)
      const ch = i === half ? 'o' : r < 0.45 ? 'o' : r < 0.75 ? '^' : '.'
      put(cx0 - half + i, -(top - 1), ch, (0.9 - 0.15 * Math.abs(i - half) / Math.max(1, half)) * lit(i) + 0.1, col, R(i, 3) < P.twinkle)
    }
    // gills ' "
    for (let i = 1; i < it.w - 1; i++) put(cx0 - half + i, -(it.h + 1), (i + idx) % 2 ? "'" : '"', 0.5 * lit(i) + 0.2, col)
    // stem | (a ! now and then)
    for (let r = 1; r <= it.h; r++) {
      const ch = it.h >= 2 && r === 1 + (idx % it.h) ? '!' : '|'
      put(cx0, -r, ch, 0.28 + 0.3 * (r / it.h), col)
    }
    // tiny foot dots on the floor
    put(cx0 - 1, -1, '.', 0.25, col)
    put(cx0 + 1, -1, '.', 0.25, col)
  })
  // halo: dim . : letters close around the letters
  if (P.halo > 0) {
    for (let cy = -(maxH + 3); cy <= -1; cy++) for (let cx = Math.floor(minC) - 3; cx <= Math.ceil(maxC) + 3; cx++) {
      if (occ.has(cx + ',' + cy)) continue
      let d = 9
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (occ.has(cx + dx + ',' + (cy + dy))) d = Math.min(d, Math.max(Math.abs(dx), Math.abs(dy)))
      if (d > 2) continue
      if (hash(cx * 1.7 + c.x * 0.013, cy * 2.3 + 5) < P.halo * (d === 1 ? 0.55 : 0.28)) {
        const k = items.length ? pickColour(items[0], c.near, c.surface) : 0
        letters.push({ cx, cy, ch: hash(cx, cy) < 0.5 ? '.' : ':', b: P.haloDim * (d === 1 ? 1 : 0.6), col: k, halo: true, tw: false })
      }
    }
  }
  const padC = 4, padR = 4
  const c0 = Math.floor(minC) - padC, c1 = Math.ceil(maxC) + padC
  const rowsUp = maxH + padR
  const cv = document.createElement('canvas')
  cv.width = Math.max(2, Math.ceil((c1 - c0 + 1) * pw))
  cv.height = Math.max(2, Math.ceil((rowsUp + 2) * ph))
  const ctx = cv.getContext('2d')!
  ctx.font = `${fs}px ${font}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const ax = (0 - c0 + 0.5) * pw // canvas x of cell 0 (the cluster base centre)
  const ay = (rowsUp + 1) * ph // canvas y of the floor line (bottom of row cy = -1)
  const base = [rgbOf(P.orangeColor), rgbOf(P.whiteColor), rgbOf(P.cyanColor)]
  const tw: Pic['tw'] = []
  for (const l of letters) {
    const b0 = base[l.col]
    const k = Math.max(0, Math.min(1, l.b))
    const hi = LIGHT[l.col]
    // dark foot shade -> body colour -> pale highlight
    const f = k < 0.6 ? 0.35 + 0.65 * (k / 0.6) : 1
    const m = k > 0.6 ? (k - 0.6) / 0.4 : 0
    const rgb = [0, 1, 2].map((i) => Math.round(b0[i] * f + (hi[i] - b0[i]) * m * 0.7))
    const x = ax + (l.cx) * pw
    const y = ay + (l.cy + 0.5) * ph
    ctx.shadowColor = `rgb(${b0.join(',')})`
    ctx.shadowBlur = l.halo ? 0 : P.glow
    ctx.fillStyle = `rgb(${rgb.join(',')})`
    ctx.globalAlpha = l.halo ? 1 : 1
    ctx.fillText(l.ch, x, y)
    if (l.tw) tw.push({ x, y, ch: l.ch, rgb: `rgb(${hi.join(',')})`, ph: hash(l.cx * 3.3, l.cy * 1.1 + c.x * 0.01) })
  }
  return { cv, ax, ay, tw }
}

function drawCluster(ctx: CanvasRenderingContext2D, c: MushCluster, sx: number, sy: number, zr: number, pitchW: number, pitchH: number, size: number, font: string, fontSize: number, t: number) {
  const P = MUSH
  const sig = [P.size, P.glow, P.halo, P.haloDim, P.orange, P.white, P.cyan, P.cyanNear, P.twinkle, P.perRoom, P.surfaceCount, P.orangeColor, P.whiteColor, P.cyanColor, c.near].join('|')
  if (sig !== c.sig) { c.pics.clear(); c.sig = sig }
  const zk = String(Math.round(zr * 4) + '|' + size)
  let pic = c.pics.get(zk)
  if (!pic) {
    if (c.pics.size > 6) c.pics.clear()
    pic = buildPic(c, pitchW * size, pitchH * size, Math.max(3, Math.round(fontSize * zr * size)), font)
    c.pics.set(zk, pic)
  }
  const ph = hash(c.x * 0.01, c.y * 0.01)
  const pulse = 1 - P.pulse + P.pulse * Math.sin(t * 1.1 + ph * 6.283)
  const dx = sx - pic.ax, dy = sy - pic.ay
  ctx.globalAlpha = Math.max(0, Math.min(1, pulse))
  ctx.drawImage(pic.cv, dx, dy)
  ctx.globalAlpha = 1
  if (pic.tw.length && P.twinkle > 0) {
    ctx.font = `${Math.max(3, Math.round(fontSize * zr * size))}px ${font}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const w of pic.tw) {
      const f = (t * P.twinkleSpeed + w.ph) % 1
      if (f > 0.22) continue
      const a = 1 - Math.abs(f - 0.11) / 0.11
      ctx.shadowColor = '#fff'
      ctx.shadowBlur = P.glow * 1.6
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`
      ctx.fillText(w.ch, dx + w.x, dy + w.y)
    }
  }
}

/** draw all mushrooms of one panel (call once per frame, behind the food and the ants) */
export function drawMushrooms(ctx: CanvasRenderingContext2D, key: object, v: MushView, t: number) {
  const P = MUSH
  if (!P.on) return
  ctx.save()
  ctx.shadowBlur = 0
  const list = store.get(key)
  if (list) {
    for (const c of list) {
      if (c.r >= P.rooms) continue
      const sx = v.x0 + c.x
      if (sx < v.x0 - 80 || sx > v.x0 + v.w + 80) continue
      drawCluster(ctx, c, sx, c.y, 1, v.cw1, v.lh1, P.size, v.font, v.fontSize, t)
    }
  }
  if (P.surface && v.hasGround) {
    const c = surfaceCluster(v)
    const z = v.z
    const sx = v.x0 + (c.x - v.vx) * z, sy = (v.groundY - v.vy) * z
    if (sx > v.x0 - 200 * z && sx < v.x0 + v.w + 200 * z && sy > -100 && sy < 4000) {
      const zr = Math.max(1, z)
      drawCluster(ctx, c, sx, sy, zr, v.cw * z, v.lh * z, P.surfaceSize, v.font, v.fontSize, t)
    }
  }
  ctx.restore()
}
