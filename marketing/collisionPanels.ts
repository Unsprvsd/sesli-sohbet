// COLLISION panel for the "angelfish through plants" reel: a call graph fish.update ->
// fishNearOf -> postMessage -> plant() -> stemPush / leaf -> fishPush -> spring -> putAt,
// pulses along the lines, the real code line + live values. Fed by the plants worker's REAL
// numbers (decorProbe in decor.ts -> tankProbe): every stem's point, reach, push goal and
// spring state, plus the fish position (coll in collisionScene.ts).
// (A physics-chart view and a push-zone + code view were tried; the user picked this one.)

import decorSrc from '../src/ascii/scenes/decor.ts?raw'
import type { ProbeEntry } from '../src/ascii/scenes/decor'
import { DECOR } from '../src/ascii/scenes/decor'
import { C, stripComments, tokenize } from './codePanel'
import { chips, codeLine, fade, frameBox } from './vizPanels'
import { tankProbe } from './tankReel'
import { coll } from './collisionScene'

const FONT = `'JetBrains Mono', monospace`
const GLOW = '#9fd8ff'
const code = stripComments(decorSrc)
const LINES = code.split('\n')
const TOKS = tokenize(code)
const find = (re: RegExp, from = 0) => { const i = LINES.findIndex((l, k) => k >= from && re.test(l)); return i < 0 ? 0 : i }
const L_D = find(/const d = Math\.hypot\(dx \/ ax, dy \/ ay\)/)
const L_GOAL = find(/goal \+= \(dx >= 0 \? 1 : -1\)/)
const L_SV = find(/st\.v \+= \(\(st\.g - st\.p\) \* kS/)

/** the numbers of this moment */
function stats() {
  const list = tankProbe.list
  const stems = list.filter((e) => e.part === 'stem')
  const leaves = list.filter((e) => e.part === 'leaf')
  const pushed = list.filter((e) => Math.abs(e.goal) > 0.01)
  const moving = list.filter((e) => Math.abs(e.p) > 0.01)
  let top: ProbeEntry | null = null
  for (const e of stems) if (!top || Math.abs(e.p) + Math.abs(e.goal) > Math.abs(top.p) + Math.abs(top.goal)) top = e
  // the closest stem to the fish, in push-zone units (d < 1 = inside the zone)
  let dMin = Infinity
  for (const e of stems) {
    const ax = (e.rx + coll.r * 1.2) * DECOR.pushReach, ay = (e.ry + coll.r) * DECOR.pushReach
    dMin = Math.min(dMin, Math.hypot((e.X - coll.fishX) / ax, (e.Y - coll.fishY) / ay))
  }
  return {
    stems, leaves, pushed: pushed.length, moving: moving.length, top, dMin,
    maxGoal: Math.max(0, ...list.map((e) => Math.abs(e.goal))),
    maxP: Math.max(0, ...list.map((e) => Math.abs(e.p))),
  }
}
const f2 = (v: number) => (v >= 0 ? ' ' : '') + v.toFixed(2)

// ---------------- a: call graph ----------------
type N = { id: string; label: string; u: number; v: number; worker?: boolean }
const NODES: N[] = [
  { id: 'fish', label: 'fish.update()', u: 0.12, v: 0.1 },
  { id: 'near', label: 'fishNearOf()', u: 0.12, v: 0.4 },
  { id: 'post', label: "postMessage('fish')", u: 0.12, v: 0.72 },
  { id: 'plant', label: 'plant()', u: 0.5, v: 0.1, worker: true },
  { id: 'stem', label: 'stemPush()', u: 0.4, v: 0.4, worker: true },
  { id: 'leaf', label: 'leaf', u: 0.62, v: 0.4, worker: true },
  { id: 'push', label: 'fishPush()', u: 0.5, v: 0.68, worker: true },
  { id: 'spring', label: 'spring()', u: 0.84, v: 0.68, worker: true },
  { id: 'draw', label: 'putAt()', u: 0.84, v: 0.95, worker: true },
]
const EDGES: [string, string][] = [
  ['fish', 'near'], ['near', 'post'], ['post', 'plant'], ['plant', 'stem'], ['plant', 'leaf'],
  ['stem', 'push'], ['leaf', 'push'], ['push', 'spring'], ['spring', 'draw'],
]
const pulses: { a: string; b: string; at: number; dur: number; big: boolean }[] = []
const gstate = { streamAt: 0, last: 0, hit: new Map<string, number>() }

function drawCGraph(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number, fps: number) {
  const s = stats()
  const headH = frameBox(g, x, y, w, h, 'call graph · decor.ts', fps, t)
  if (t < gstate.last - 0.5) pulses.length = 0
  gstate.last = t
  const active = s.maxGoal > 0.01
  // every frame the fish go to the worker; while a stem is in the zone the push path is hot
  if (t - gstate.streamAt > 0.3) {
    gstate.streamAt = t
    const add = (a: string, b: string, d: number, big: boolean) => pulses.push({ a, b, at: t + d, dur: 0.35, big })
    add('fish', 'near', 0, false); add('near', 'post', 0.15, false); add('post', 'plant', 0.3, false)
    add('plant', 'stem', 0.45, active); add('plant', 'leaf', 0.45, active && s.leaves.some((e) => e.goal !== 0))
    add('stem', 'push', 0.6, active); add('leaf', 'push', 0.6, false)
    add('push', 'spring', 0.75, active); add('spring', 'draw', 0.9, s.maxP > 0.02)
  }
  const gx = x + 30, gy = y + headH + 30, gw = w - 60
  const inspH = 150
  const gh = h - headH - inspH - 70
  // worker area
  g.strokeStyle = '#1e1e1e'
  g.setLineDash([4, 6])
  g.strokeRect(gx + gw * 0.29, gy - 18, gw * 0.71 + 8, gh + 36)
  g.setLineDash([])
  g.font = `17px ${FONT}`
  g.fillStyle = '#4a4a4a'
  g.textBaseline = 'middle'
  g.fillText('plants worker (own thread)', gx + gw * 0.29 + 10, gy - 4)
  g.fillText('page', gx, gy - 4)
  g.font = `21px ${FONT}`
  const box = new Map<string, { x: number; y: number; w: number; h: number }>()
  for (const n of NODES) {
    const bw = g.measureText(n.label).width + 28
    box.set(n.id, { x: Math.min(x + w - 30 - bw, Math.max(gx, gx + n.u * gw - bw / 2)), y: gy + n.v * gh - 19, w: bw, h: 38 })
  }
  const ctr = (id: string) => { const b = box.get(id)!; return { x: b.x + b.w / 2, y: b.y + b.h / 2 } }
  const edge = (id: string, to: { x: number; y: number }) => {
    const b = box.get(id)!, c = ctr(id), dx = to.x - c.x, dy = to.y - c.y
    const k = Math.min(Math.abs((b.w / 2 + 5) / (dx || 1e-6)), Math.abs((b.h / 2 + 5) / (dy || 1e-6)))
    return { x: c.x + dx * k, y: c.y + dy * k }
  }
  const seg = (a: string, b: string) => ({ p: edge(a, ctr(b)), q: edge(b, ctr(a)) })
  const hotIds = new Set(active ? ['stem', 'push', 'spring', 'draw'] : s.maxP > 0.02 ? ['spring', 'draw'] : [])
  for (const [a, b] of EDGES) {
    const { p, q } = seg(a, b)
    const lit = hotIds.has(a) && hotIds.has(b)
    g.strokeStyle = lit ? 'rgba(159,216,255,0.55)' : '#2e2e2e'
    g.lineWidth = lit ? 2 : 1.5
    g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke()
    const ang = Math.atan2(q.y - p.y, q.x - p.x)
    g.fillStyle = g.strokeStyle
    g.beginPath(); g.moveTo(q.x, q.y)
    g.lineTo(q.x - 10 * Math.cos(ang - 0.4), q.y - 10 * Math.sin(ang - 0.4))
    g.lineTo(q.x - 10 * Math.cos(ang + 0.4), q.y - 10 * Math.sin(ang + 0.4))
    g.closePath(); g.fill()
  }
  for (let i = pulses.length - 1; i >= 0; i--) {
    const pl = pulses[i]
    const k = (t - pl.at) / pl.dur
    if (k > 1) { gstate.hit.set(pl.b, t); if (pl.big) gstate.hit.set(pl.b + '!', t); pulses.splice(i, 1); continue }
    if (k < 0) continue
    const { p, q } = seg(pl.a, pl.b)
    const e = k * k * (3 - 2 * k)
    g.save()
    g.shadowColor = GLOW
    g.shadowBlur = pl.big ? 16 : 6
    for (let tail = 4; tail >= 0; tail--) {
      const kk = Math.max(0, e - tail * 0.04)
      g.globalAlpha = (pl.big ? 1 : 0.45) * (1 - tail / 5)
      g.fillStyle = tail ? GLOW : '#fff'
      g.beginPath()
      g.arc(p.x + (q.x - p.x) * kk, p.y + (q.y - p.y) * kk, pl.big ? 5.5 : 3, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  }
  const count: Record<string, string> = {
    stem: `${s.stems.length}×`, leaf: `${s.leaves.length}×`, push: `${s.pushed} hit`, spring: `${s.moving} moving`,
  }
  for (const n of NODES) {
    const b = box.get(n.id)!
    const hit = Math.max(fade(t, gstate.hit.get(n.id + '!') ?? -9, 0.6), 0.3 * fade(t, gstate.hit.get(n.id) ?? -9, 0.25))
    const hot = hotIds.has(n.id)
    g.save()
    g.fillStyle = `rgba(159,216,255,${(hot ? 0.08 : 0) + 0.14 * hit})`
    g.fillRect(b.x, b.y, b.w, b.h)
    g.strokeStyle = hot ? GLOW : hit > 0.05 ? `rgba(159,216,255,${0.3 + 0.6 * hit})` : '#3a3a3a'
    g.lineWidth = hot ? 2.2 : 1.5
    if (hot || hit > 0.05) { g.shadowColor = GLOW; g.shadowBlur = 6 + 16 * hit }
    g.strokeRect(b.x, b.y, b.w, b.h)
    g.shadowBlur = 0
    g.font = `21px ${FONT}`
    g.textAlign = 'center'
    g.fillStyle = hot ? '#fff' : '#9a9a9a'
    g.fillText(n.label, b.x + b.w / 2, b.y + b.h / 2 + 1)
    if (count[n.id]) {
      g.font = `16px ${FONT}`
      g.fillStyle = hot ? VALC : '#555'
      g.fillText(count[n.id], b.x + b.w / 2, b.y + b.h + 14)
    }
    g.restore()
  }
  // inspector: the push maths, live
  const iy = y + h - inspH - 12
  g.strokeStyle = C.frame
  g.lineWidth = 2
  g.beginPath(); g.moveTo(x, iy - 14); g.lineTo(x + w, iy - 14); g.stroke()
  const hotLine = active ? L_GOAL : s.maxP > 0.02 ? L_SV : L_D
  g.font = `21px ${FONT}`
  g.textAlign = 'left'
  g.fillStyle = GLOW
  g.fillText(`▶ ${active ? 'fishPush()' : s.maxP > 0.02 ? 'spring()' : 'fishPush() · no stem in reach'}`, x + 24, iy + 14)
  g.textAlign = 'right'
  g.fillStyle = C.comment
  g.fillText(`decor.ts:${hotLine + 1}`, x + w - 24, iy + 14)
  g.textAlign = 'left'
  g.font = `20px ${FONT}`
  g.fillStyle = C.lineNo
  g.fillText(String(hotLine + 1), x + 24, iy + 52)
  codeLine(g, TOKS[hotLine], x + 84, iy + 52, x + w - 20, 1, true)
  chips(g, [['d', Number.isFinite(s.dMin) ? s.dMin.toFixed(2) : '-'], ['goal', f2(s.top?.goal ?? 0)], ['p', f2(s.top?.p ?? 0)], ['hit', String(s.pushed)]], x + 84, iy + 96, 20)
}
const VALC = C.number

export function drawCollision(_kind: 'cgraph', g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number, fps: number) {
  g.save()
  drawCGraph(g, x, y, w, h, t, fps)
  g.restore()
}
