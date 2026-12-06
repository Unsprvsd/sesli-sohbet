// "FUNCTIONS RUNNING" panel for the feed + scare reel (instead of the scrolling code):
// a call graph. Function names joined by lines; a pulse runs along a line on every real
// call (from the trace, trace.ts); the running function's real code + live values below.
// (A live-debugger view and a call-stack-boxes view were tried; the user picked this one.)

import aquaSrc from '../src/ascii/scenes/aquarium.ts?raw'
import fishSrc from '../src/ascii/scenes/fish2.ts?raw'
import waveSrc from '../src/aquarium/wave.ts?raw'
import { C, stripComments, tokenize, type Tok } from './codePanel'
import { trace, type Live, type TEvent } from './trace'

const FONT = `'JetBrains Mono', monospace`
const GLOW = '#9fd8ff' // the running line / box / pulse
const VAL = C.number

// ---------------- the real code ----------------
type FileId = 'aquarium.ts' | 'fish2.ts' | 'wave.ts'
const FILES: Record<FileId, { lines: string[]; toks: Tok[][] }> = (() => {
  const make = (src: string) => {
    const code = stripComments(src)
    return { lines: code.split('\n'), toks: tokenize(code) }
  }
  return { 'aquarium.ts': make(aquaSrc), 'fish2.ts': make(fishSrc), 'wave.ts': make(waveSrc) }
})()

type FnDef = {
  file: FileId
  at: RegExp // first line of the function
  hot: RegExp // the line that matters (searched from `at` on)
  title: string
  stack: string[] // who called it (outside in)
  vals: (l: Live, e?: TEvent) => [string, string][]
}
const px = (v: number) => `${v.toFixed(1)}px`
const FN: Record<string, FnDef> = {
  loop: {
    file: 'aquarium.ts', at: /const loop = \(now: number\)/, hot: /layer\.update\(dt\)/, title: 'loop(now)',
    stack: ['requestAnimationFrame', 'loop'],
    vals: (l) => [['frame', String(l.frame)], ['fish', String(l.fish)], ['dt', '16.7ms']],
  },
  updatePellets: {
    file: 'aquarium.ts', at: /const updatePellets = \(dt: number\)/, hot: /const bite = /, title: 'updatePellets(dt)',
    stack: ['loop', 'updatePellets'],
    vals: (l) => [['d', l.d === null ? '-' : px(l.d)], ['reach', px(l.reach)], ['fish', l.who || '-'], ['food', String(l.food)]],
  },
  chase: {
    file: 'fish2.ts', at: /\} else if \(this\.goal\) \{/, hot: /this\.tx = this\.goal\.x/, title: 'fish.update(dt) · chase',
    stack: ['loop', 'layer.update', 'fish.update'],
    vals: (l) => [['goal', l.goal || '-'], ['speed', `${l.speed.toFixed(0)}px/s`], ['chasing', String(l.chasing)]],
  },
  onAte: {
    file: 'aquarium.ts', at: /if \(bite\) \{/, hot: /onAte\?\.\(bite\.id, id\)/, title: 'onAte(pelletId, fishId)',
    stack: ['loop', 'updatePellets', 'onAte'],
    vals: (_l, e) => [['pellet', e?.vals.pellet ?? '-'], ['fish', e?.vals.fish ?? '-']],
  },
  puff: {
    file: 'fish2.ts', at: /^ {2}puff\(H: number\) \{/, hot: /this\.bubbles\.push/, title: 'fish.puff(H)',
    stack: ['loop', 'updatePellets', 'fish.puff'],
    vals: (_l, e) => [['fish', e?.vals.fish ?? '-'], ['bubbles', '+3']],
  },
  addPellet: {
    file: 'aquarium.ts', at: /addPellet: \(p: /, hot: /else pellets\.set\(/, title: 'addPellet(p)',
    stack: ['pointerdown', 'addPellet'],
    vals: (l, e) => [['p.id', e?.vals.id ?? '-'], ['x', e?.vals.x ?? '-'], ['y', e?.vals.y ?? '-'], ['food', String(l.food)]],
  },
  addWave: {
    file: 'wave.ts', at: /^ {4}add\(x: number, y: number/, hot: /waves\.push\(/, title: 'waves.add(x, y)',
    stack: ['dblclick', 'addWave', 'waves.add'],
    vals: (_l, e) => [['x', e?.vals.x ?? '-'], ['y', e?.vals.y ?? '-']],
  },
  tick: {
    file: 'wave.ts', at: /^ {4}tick\(fish: Fish2\[\]/, hot: /if \(R < d\) continue/, title: 'waves.tick(fish, W, H)',
    stack: ['loop', 'waves.tick'],
    vals: (l) => [['R', px(l.waveR)], ['age', `${(l.waveAge ?? 0).toFixed(2)}s`], ['hit', String(l.hit)]],
  },
  scare: {
    file: 'fish2.ts', at: /^ {2}scare\(x: number, y: number, extra/, hot: /f\.extra = extra/, title: 'fish.scare(x, y, extra, time)',
    stack: ['loop', 'waves.tick', 'fish.scare'],
    vals: (_l, e) => [['fish', e?.vals.fish ?? '-'], ['extra', e?.vals.extra ?? '-'], ['time', e?.vals.time ?? '-'], ['calls', e?.vals.n ?? '1']],
  },
  flee: {
    file: 'fish2.ts', at: /^ {4}if \(fleeing\) \{/, hot: /this\.tx = fl\.x/, title: 'fish.update(dt) · flee',
    stack: ['loop', 'layer.update', 'fish.update'],
    vals: (l) => [['fleeing', String(l.fleeing)], ['speed', `${l.speed.toFixed(0)}px/s`]],
  },
}
const EVENT_FN: Record<string, string> = { addPellet: 'addPellet', onAte: 'onAte', puff: 'puff', addWave: 'addWave', scare: 'scare' }

/** line numbers (0-based) of a function's first line and its hot line */
const lineCache = new Map<string, { at: number; hot: number }>()
function linesOf(id: string) {
  let c = lineCache.get(id)
  if (c) return c
  const f = FN[id]
  const L = FILES[f.file].lines
  const at = Math.max(0, L.findIndex((l) => f.at.test(l)))
  let hot = L.findIndex((l, i) => i >= at && f.hot.test(l))
  if (hot < 0) hot = at
  c = { at, hot }
  lineCache.set(id, c)
  return c
}

// ---------------- the director: what runs now ----------------
// calls are shown one after the other (each at least HOLD s); between calls: the state
// (fleeing -> wave / flee, chasing -> chase / bite check, else the frame loop)
const HOLD = 1.0
const director = { fn: 'loop', ev: undefined as TEvent | undefined, since: 0, queue: [] as TEvent[], seen: 0, last: 0 }
function direct(now: number) {
  const D = director
  if (now < D.last - 0.5) { D.seen = 0; D.queue = []; D.since = now } // clock went back / new scene
  D.last = now
  const evs = trace.events
  if (D.seen > evs.length) D.seen = 0
  for (; D.seen < evs.length; D.seen++) {
    const e = evs[D.seen]
    const q = D.queue[D.queue.length - 1]
    // many fish scared in the same moment = one step with a count
    if (q && q.name === 'scare' && e.name === 'scare' && e.at - q.at < 0.6) { q.vals.n = String(Number(q.vals.n ?? '1') + 1); continue }
    D.queue.push({ ...e, vals: { ...e.vals } })
  }
  if (D.queue.length > 6) D.queue.splice(0, D.queue.length - 6)
  const held = now - D.since
  if (D.ev && held < HOLD) return D
  if (D.queue.length && (held >= HOLD * 0.6 || !D.ev)) {
    const e = D.queue.shift()!
    D.fn = EVENT_FN[e.name] ?? 'loop'
    D.ev = e
    D.since = now
    return D
  }
  const l = trace.live
  const want = l.fleeing > 0 ? (l.waveAge !== null && l.waveAge < 1.2 ? 'tick' : 'flee')
    : l.d !== null ? (l.d > l.reach * 4 ? 'chase' : 'updatePellets')
    : 'loop'
  if (want !== D.fn && (held > 0.8 || D.ev)) { D.fn = want; D.ev = undefined; D.since = now }
  return D
}

// ---------------- drawing helpers ----------------
export function frameBox(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, title: string, fps: number, now: number) {
  const headH = 58
  g.fillStyle = C.bg
  g.fillRect(x, y, w, h)
  g.strokeStyle = C.frame
  g.lineWidth = 2
  g.strokeRect(x + 1, y + 1, w - 2, h - 2)
  g.beginPath()
  g.moveTo(x, y + headH)
  g.lineTo(x + w, y + headH)
  g.stroke()
  g.font = `22px ${FONT}`
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  g.fillStyle = C.head
  g.fillText(title, x + 24, y + headH / 2)
  const run = `running · ${Math.round(fps)} fps`
  g.textAlign = 'right'
  g.fillText(run, x + w - 24, y + headH / 2)
  const rw = g.measureText(run).width
  g.fillStyle = C.dot
  g.globalAlpha = 0.6 + 0.4 * Math.sin(now * 3)
  g.beginPath()
  g.arc(x + w - 24 - rw - 18, y + headH / 2, 6, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = 1
  g.textAlign = 'left'
  return headH
}

/** one line of real code in its colours; returns the x after it */
export function codeLine(g: CanvasRenderingContext2D, toks: Tok[], x: number, y: number, maxX: number, alpha = 1, trim = false) {
  g.globalAlpha = alpha
  let cx = x
  let first = trim
  for (const tk of toks) {
    let t = tk.t
    if (first) { t = t.replace(/^\s+/, ''); if (t) first = false; else continue }
    g.fillStyle = tk.c
    g.fillText(t, cx, y)
    cx += g.measureText(t).width
    if (cx > maxX) break
  }
  g.globalAlpha = 1
  return cx
}

/** "name value" chips in a row; returns the width used */
export function chips(g: CanvasRenderingContext2D, vals: [string, string][], x: number, y: number, size: number, alpha = 1) {
  g.font = `${size}px ${FONT}`
  g.textBaseline = 'middle'
  let cx = x
  g.globalAlpha = alpha
  for (const [k, v] of vals) {
    g.fillStyle = C.plain
    g.fillText(k, cx, y)
    cx += g.measureText(k + ' ').width
    g.fillStyle = VAL
    g.fillText(v, cx, y)
    cx += g.measureText(v).width + size * 1.2
  }
  g.globalAlpha = 1
  return cx - x
}

export const fade = (now: number, at: number, life: number) => Math.max(0, 1 - (now - at) / life)

// ---------------- the function graph ----------------
type GNode = { id: string; label: string; u: number; v: number; fn?: string }
const NODES: GNode[] = [
  { id: 'click', label: 'pointer', u: 0.11, v: 0.17 },
  { id: 'loop', label: 'loop()', u: 0.11, v: 0.64, fn: 'loop' },
  { id: 'addPellet', label: 'addPellet()', u: 0.44, v: 0.07, fn: 'addPellet' },
  { id: 'addWave', label: 'waves.add()', u: 0.44, v: 0.27, fn: 'addWave' },
  { id: 'updatePellets', label: 'updatePellets()', u: 0.44, v: 0.49, fn: 'updatePellets' },
  { id: 'tick', label: 'waves.tick()', u: 0.44, v: 0.71, fn: 'tick' },
  { id: 'update', label: 'fish.update()', u: 0.44, v: 0.93, fn: 'chase' },
  { id: 'onAte', label: 'onAte()', u: 0.83, v: 0.37, fn: 'onAte' },
  { id: 'puff', label: 'fish.puff()', u: 0.83, v: 0.57, fn: 'puff' },
  { id: 'scare', label: 'fish.scare()', u: 0.83, v: 0.8, fn: 'scare' },
]
const EDGES: [string, string, boolean?][] = [
  ['click', 'addPellet'], ['click', 'addWave'],
  ['addPellet', 'updatePellets', true], ['addWave', 'tick', true],
  ['loop', 'updatePellets'], ['loop', 'tick'], ['loop', 'update'],
  ['updatePellets', 'onAte'], ['updatePellets', 'puff'],
  ['tick', 'scare'], ['scare', 'update', true],
]
const FN_NODE: Record<string, string> = { loop: 'loop', updatePellets: 'updatePellets', chase: 'update', flee: 'update', onAte: 'onAte', puff: 'puff', addPellet: 'addPellet', addWave: 'addWave', tick: 'tick', scare: 'scare' }
const pulses: { a: string; b: string; at: number; dur: number; big: boolean }[] = []
const graph = { seen: 0, streamAt: 0, last: 0, hitAt: new Map<string, number>() }

function drawGraph(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, now: number, fps: number) {
  const D = direct(now)
  const L = trace.live
  const headH = frameBox(g, x, y, w, h, 'call graph · aquarium.ts', fps, now)
  if (now < graph.last - 0.5) { graph.seen = 0; pulses.length = 0 }
  graph.last = now
  // new calls -> pulses along their lines
  const evs = trace.events
  if (graph.seen > evs.length) graph.seen = 0
  const add = (a: string, b: string, delay = 0, dur = 0.45, big = true) => pulses.push({ a, b, at: now + delay, dur, big })
  for (; graph.seen < evs.length; graph.seen++) {
    const e = evs[graph.seen]
    if (e.name === 'addPellet') { add('click', 'addPellet'); add('addPellet', 'updatePellets', 0.45, 0.6) }
    if (e.name === 'addWave') { add('click', 'addWave'); add('addWave', 'tick', 0.45, 0.6) }
    if (e.name === 'puff') add('updatePellets', 'puff')
    if (e.name === 'onAte') add('updatePellets', 'onAte', 0.1)
    if (e.name === 'scare') { add('tick', 'scare', 0, 0.4); add('scare', 'update', 0.4, 0.5) }
  }
  // the frame loop: a steady stream of small pulses to whatever runs every frame
  if (now - graph.streamAt > 0.32) {
    graph.streamAt = now
    add('loop', 'update', 0, 0.55, false)
    if (L.food > 0) add('loop', 'updatePellets', 0, 0.55, false)
    if (L.waveAge !== null && L.waveAge < 3.5) add('loop', 'tick', 0, 0.55, false)
  }
  // node boxes
  const gx = x + 30, gy = y + headH + 34, gw = w - 60
  const inspH = 150
  const gh = h - headH - inspH - 70
  g.font = `21px ${FONT}`
  const box = new Map<string, { x: number; y: number; w: number; h: number }>()
  for (const n of NODES) {
    const bw = g.measureText(n.label).width + 30
    box.set(n.id, { x: gx + n.u * gw - bw / 2, y: gy + n.v * gh - 20, w: bw, h: 40 })
  }
  const centre = (id: string) => { const b = box.get(id)!; return { x: b.x + b.w / 2, y: b.y + b.h / 2 } }
  /** where the line from a's centre to b's centre leaves box a */
  const edgePt = (id: string, to: { x: number; y: number }) => {
    const b = box.get(id)!, c = centre(id)
    const dx = to.x - c.x, dy = to.y - c.y
    const k = Math.min(Math.abs((b.w / 2 + 6) / (dx || 1e-6)), Math.abs((b.h / 2 + 6) / (dy || 1e-6)))
    return { x: c.x + dx * k, y: c.y + dy * k }
  }
  const seg = (a: string, b: string) => {
    const p = edgePt(a, centre(b)), q = edgePt(b, centre(a))
    return { p, q }
  }
  const activeNode = FN_NODE[D.fn]
  const onPath = new Set(FN[D.fn].stack.map((s) => ({ 'waves.tick': 'tick', 'fish.update': 'update', 'fish.puff': 'puff', 'fish.scare': 'scare', 'waves.add': 'addWave', 'layer.update': 'update', pointerdown: 'click', dblclick: 'click' } as Record<string, string>)[s] ?? s))
  // lines
  for (const [a, b, data] of EDGES) {
    const { p, q } = seg(a, b)
    const lit = onPath.has(a) && (onPath.has(b) || b === activeNode)
    g.strokeStyle = lit ? 'rgba(159,216,255,0.55)' : '#2e2e2e'
    g.lineWidth = lit ? 2 : 1.5
    g.setLineDash(data ? [6, 6] : [])
    g.beginPath()
    g.moveTo(p.x, p.y)
    g.lineTo(q.x, q.y)
    g.stroke()
    g.setLineDash([])
    // arrow head
    const ang = Math.atan2(q.y - p.y, q.x - p.x)
    g.fillStyle = g.strokeStyle
    g.beginPath()
    g.moveTo(q.x, q.y)
    g.lineTo(q.x - 11 * Math.cos(ang - 0.4), q.y - 11 * Math.sin(ang - 0.4))
    g.lineTo(q.x - 11 * Math.cos(ang + 0.4), q.y - 11 * Math.sin(ang + 0.4))
    g.closePath()
    g.fill()
  }
  // pulses (a bright dot with a short tail); a pulse arriving lights its node up
  for (let i = pulses.length - 1; i >= 0; i--) {
    const pl = pulses[i]
    const k = (now - pl.at) / pl.dur
    if (k > 1) { graph.hitAt.set(pl.b, now); if (pl.big) graph.hitAt.set(pl.b + ':big', now); pulses.splice(i, 1); continue }
    if (k < 0) continue
    const { p, q } = seg(pl.a, pl.b)
    const e = k * k * (3 - 2 * k)
    g.save()
    g.shadowColor = GLOW
    g.shadowBlur = pl.big ? 18 : 8
    for (let tail = 5; tail >= 0; tail--) {
      const kk = Math.max(0, e - tail * 0.035)
      g.globalAlpha = (pl.big ? 1 : 0.55) * (1 - tail / 6)
      g.fillStyle = tail ? GLOW : '#ffffff'
      g.beginPath()
      g.arc(p.x + (q.x - p.x) * kk, p.y + (q.y - p.y) * kk, (pl.big ? 6 : 3.5) * (1 - tail * 0.1), 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
  }
  // nodes
  for (const n of NODES) {
    const b = box.get(n.id)!
    const act = n.id === activeNode
    const path = onPath.has(n.id)
    const hit = Math.max(fade(now, graph.hitAt.get(n.id + ':big') ?? -9, 0.8), 0.35 * fade(now, graph.hitAt.get(n.id) ?? -9, 0.3))
    g.save()
    g.fillStyle = act ? `rgba(159,216,255,${0.1 + 0.15 * hit})` : `rgba(159,216,255,${0.12 * hit})`
    g.fillRect(b.x, b.y, b.w, b.h)
    g.strokeStyle = act ? GLOW : path ? 'rgba(159,216,255,0.5)' : hit > 0.05 ? `rgba(159,216,255,${0.3 + 0.6 * hit})` : '#3a3a3a'
    g.lineWidth = act ? 2.5 : 1.5
    if (act || hit > 0.05) { g.shadowColor = GLOW; g.shadowBlur = 8 + 18 * hit }
    g.strokeRect(b.x, b.y, b.w, b.h)
    g.shadowBlur = 0
    g.font = `21px ${FONT}`
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.fillStyle = act ? '#ffffff' : path || hit > 0.05 ? '#cfcfcf' : '#6e6e6e'
    g.fillText(n.label, b.x + b.w / 2, b.y + b.h / 2 + 1)
    g.restore()
  }
  // inspector: the running function's real lines + live values
  const iy = y + h - inspH - 12
  g.strokeStyle = C.frame
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(x, iy - 14)
  g.lineTo(x + w, iy - 14)
  g.stroke()
  const f = FN[D.fn]
  const ln = linesOf(D.fn)
  g.font = `21px ${FONT}`
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  g.fillStyle = GLOW
  g.fillText(`▶ ${f.title}`, x + 24, iy + 14)
  g.textAlign = 'right'
  g.fillStyle = C.comment
  g.fillText(`${f.file}:${ln.hot + 1}`, x + w - 24, iy + 14)
  g.textAlign = 'left'
  g.font = `20px ${FONT}`
  const toks = FILES[f.file].toks
  for (let i = 0; i < 2; i++) {
    const li = ln.hot + i
    if (li >= toks.length) break
    g.fillStyle = C.lineNo
    g.fillText(String(li + 1), x + 24, iy + 52 + i * 32)
    codeLine(g, toks[li], x + 84, iy + 52 + i * 32, x + w - 20, i ? 0.55 : 1, true)
  }
  chips(g, f.vals(L, D.ev), x + 84, iy + 52 + 2 * 32 + 6, 20)
}

// ---------------- entry ----------------
export function drawViz(_kind: 'graph', g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, now: number, fps: number) {
  g.save()
  drawGraph(g, x, y, w, h, now, fps)
  g.restore()
}
