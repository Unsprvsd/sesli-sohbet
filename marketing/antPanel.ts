// CODE THAT JUMPS (ant farm reel): the real code, read the way you follow calls in an editor.
// The cursor runs down a few lines, stops on a call, the call lights up, and the panel jumps into
// that function: same file = the code glides up / down, other file = the next file slides in.
// Under the code: the row of functions. The order follows what the video shows (the nest is
// drawn -> camera -> an ant decides -> finds its way -> steps -> is drawn -> the queen lays).

import nestSrc from '../src/ascii/scenes/antnest.ts?raw'
import brainSrc from '../src/ascii/scenes/antbrain.ts?raw'
import wallSrc from '../src/ascii/scenes/nestwall.ts?raw'
import antSrc from '../src/ascii/scenes/antv2.ts?raw'
import { C, stripComments, tokenize, type Tok } from './codePanel'
import { frameBox } from './vizPanels'
import { SECONDS, antReel } from './antScene'

const FONT = `'JetBrains Mono', monospace`
const GLOW = '#9fd8ff'
const SIZE = 22, LINE = 35, CH = SIZE * 0.6, NUM = 78
const JUMP = 0.55 // seconds
const GLIDE = 9 // lines

type FileId = 'antnest.ts' | 'antbrain.ts' | 'nestwall.ts' | 'antv2.ts'
const FILES = Object.fromEntries(([['antnest.ts', nestSrc], ['antbrain.ts', brainSrc], ['nestwall.ts', wallSrc], ['antv2.ts', antSrc]] as [FileId, string][])
  .map(([f, src]) => { const code = stripComments(src); return [f, { lines: code.split('\n'), toks: tokenize(code) }] })) as Record<FileId, { lines: string[]; toks: Tok[][] }>

/** at = the function's first line, from..to = the lines the cursor walks, call = the call that lights up, sec = share of time */
type Step = { file: FileId; fn: string; at: RegExp; from: RegExp; to: RegExp; call?: string; sec: number }
const STEPS: Step[] = [
  // the nest: planned, walls and light in letters
  { file: 'antnest.ts', fn: 'genNest', at: /^export function genNest/, from: /const tilt = \(R\(\) - 0\.25\)/, to: /makeRoom\(cx, cy, a, b, x1, y1, t0\)/, call: 'makeRoom', sec: 2.8 },
  { file: 'antnest.ts', fn: 'paint', at: /^ {4}const paint = /, from: /if \(d <= Math\.max\(cw, lh\)/, to: /put\(px, py, edgeChar\(gx, gy\), mix\(\[0, 0, 0\], wallC/, call: 'edgeChar', sec: 2 },
  { file: 'antnest.ts', fn: 'bevelB', at: /^ {4}const bevelB = /, from: /const t = 1 - di \/ bev/, to: /return Math\.pow\(t, 1\.4\)/, sec: 1.8 },
  // the camera goes in, every ant takes a step
  { file: 'antnest.ts', fn: 'viewOf', at: /^ {2}const viewOf = /, from: /const viewOf = /, to: /return \{ z, vx/, sec: 1.5 },
  { file: 'antnest.ts', fn: 'draw', at: /^ {2}const draw = \(t: number/, from: /for \(const a of anims\)/, to: /stepAnt\(a, na, dt\)/, call: 'stepAnt', sec: 1.5 },
  { file: 'antnest.ts', fn: 'stepAnt', at: /^ {2}const stepAnt = /, from: /const stepAnt = /, to: /stepBrain\(a\.world/, call: 'stepBrain', sec: 1.2 },
  // it decides, finds its way
  { file: 'antbrain.ts', fn: 'stepBrain', at: /^export function stepBrain/, from: /if \(role === 'forager'\)/, to: /w\.queenWants\(\)/, sec: 2.3 },
  { file: 'antbrain.ts', fn: 'stepBrain', at: /^export function stepBrain/, from: /if \(!to\) undo\(\)/, to: /planTo\(w, na, to, st\) : null/, call: 'planTo', sec: 1.1 },
  { file: 'antbrain.ts', fn: 'planTo', at: /^function planTo/, from: /^function planTo/, to: /w\.wall\.way\(a, b\)/, call: 'way', sec: 1.2 },
  { file: 'nestwall.ts', fn: 'way', at: /^ {2}way\(from/, from: /let at = from/, to: /legs\.push\(\{ from: at, by: this\.along\(at\.loop, at\.s, to\.s\)/, call: 'along', sec: 2.4 },
  // it walks
  { file: 'antbrain.ts', fn: 'stepBrain', at: /^export function stepBrain/, from: /if \(na\.route\) \{/, to: /ant\.walkTo\(dt, Heff, rt\.end/, call: 'walkTo', sec: 1.5 },
  { file: 'antv2.ts', fn: 'walkTo', at: /^ {2}walkTo\(/, from: /const want = Math\.atan2/, to: /this\.stepLegs\(dt, H, v\)/, call: 'stepLegs', sec: 1.6 },
  { file: 'antv2.ts', fn: 'stepLegs', at: /^ {2}protected stepLegs/, from: /if \(!group\.some/, to: /l\.t = 0/, sec: 2 },
  // it is drawn
  { file: 'antnest.ts', fn: 'drawAnts', at: /^ {2}const drawAnts = /, from: /ang: \(\) => Math\.atan2\(ty, tx\)/, to: /drawAntV2At\(ctx, ant/, call: 'drawAntV2At', sec: 1.4 },
  { file: 'antv2.ts', fn: 'drawAntV2At', at: /^export function drawAntV2At/, from: /hctx\.fillRect\(0, 0, cols/, to: /ant\.draw\(hctx, H, proj\)/, call: 'draw', sec: 1.3 },
  { file: 'antv2.ts', fn: 'drawLeg', at: /^ {4}const drawLeg = /, from: /const along = /, to: /h\.stroke\(\)/, call: 'stroke', sec: 2.6 },
  { file: 'antv2.ts', fn: 'drawAntV2At', at: /^export function drawAntV2At/, from: /m\.convert\(hctx/, to: /ctx\.fillText\(line, gx/, call: 'fillText', sec: 1.8 },
  // the queen
  { file: 'antnest.ts', fn: 'lifeTick', at: /^ {2}const lifeTick = /, from: /if \(Q\.mode\)/, to: /Q\.eggs\+\+/, sec: 2.2 },
]
const total = STEPS.reduce((s, p) => s + p.sec, 0)
let clock = 0
const PLAN = STEPS.map((s) => {
  const L = FILES[s.file].lines
  const find = (re: RegExp, i0: number) => {
    const i = L.findIndex((l, k) => k >= i0 && re.test(l))
    if (i < 0) throw new Error(`antPanel: ${s.fn}: no line ${re}`) // the code changed: fix the step
    return i
  }
  const at = find(s.at, 0), from = find(s.from, at), to = find(s.to, from)
  const pad = (l: string) => l.length - l.trimStart().length
  const cut = Math.min(...L.slice(from, to + 1).filter((l) => l.trim()).map(pad)) // deep code moves to the left edge
  const col = s.call ? L[to].search(new RegExp(`\\b${s.call}\\(`)) : -1
  const dur = (s.sec / total) * SECONDS
  const t0 = clock
  clock += dur
  return { ...s, from, to, cut, col, t0, dur }
})

const ease = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c) }

/** the lines around line `pos` (may be between two lines); dx = sideways slide */
function code(g: CanvasRenderingContext2D, file: FileId, pos: number, cut: number, x: number, y: number, w: number, h: number, alpha: number, focus: boolean) {
  const { toks } = FILES[file]
  const mid = y + h * 0.46
  g.font = `${SIZE}px ${FONT}`
  g.textBaseline = 'middle'
  if (focus) {
    g.fillStyle = C.focusBar
    g.fillRect(x, mid - LINE / 2, w, LINE)
    g.fillStyle = C.cursor
    g.fillRect(x, mid - LINE / 2, 4, LINE)
  }
  const n = Math.ceil(h / LINE / 2) + 2
  for (let li = Math.max(0, Math.floor(pos) - n); li <= Math.min(toks.length - 1, Math.floor(pos) + n); li++) {
    const ly = mid + (li - pos) * LINE
    const near = Math.abs(li - pos) < 0.5
    g.globalAlpha = alpha
    g.textAlign = 'right'
    g.fillStyle = near && focus ? C.lineNoFocus : C.lineNo
    g.fillText(String(li + 1), x + NUM - 18, ly)
    g.textAlign = 'left'
    // the block's common indent goes away (a line with less indent just starts at the edge)
    const line = FILES[file].lines[li] ?? ''
    const shift = Math.min(cut, line.length - line.trimStart().length)
    let col = -shift
    for (const tk of toks[li]) {
      if (col >= 0) { g.fillStyle = tk.c; g.fillText(tk.t, x + NUM + col * CH, ly) }
      col += tk.t.length
      if (col * CH > w) break
    }
  }
  g.globalAlpha = 1
  return mid
}

export function drawAntFlow(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fps: number) {
  const t = Math.min(antReel.t, SECONDS - 0.001)
  let i = PLAN.findIndex((s) => t < s.t0 + s.dur)
  if (i < 0) i = PLAN.length - 1
  const s = PLAN[i], prev = PLAN[i - 1]
  const held = t - s.t0
  const jump = prev ? Math.min(1, held / JUMP) : 1
  const e = ease(jump)
  const same = !!prev && prev.file === s.file
  g.save()
  const head = frameBox(g, x, y, w, h, jump < 0.5 && prev ? prev.file : s.file, fps, antReel.t)
  const rowH = 62
  const by = y + head, bh = h - head - rowH, bx = x + 2, bw = w - 4

  // the code
  g.save()
  g.beginPath()
  g.rect(bx, by, bw, bh)
  g.clip()
  const walk = s.dur - JUMP
  const run = ease((held - (prev ? JUMP : 0)) / (walk * (s.call ? 0.68 : 0.85)))
  const pos = s.from + (s.to - s.from) * run
  let mid = by
  if (jump < 1 && prev) {
    if (same) {
      // the code glides away and the new place glides in. Only a few lines each way: scrolling through
      // the hundreds of lines between them changed every letter in every frame and looked like a stutter
      const dir = s.from >= prev.to ? 1 : -1
      code(g, s.file, prev.to + dir * GLIDE * e, prev.cut, bx, by, bw, bh, Math.max(0, 1 - 2 * e), false)
      mid = code(g, s.file, s.from - dir * GLIDE * (1 - e), s.cut, bx, by, bw, bh, Math.max(0, 2 * e - 1), false)
    } else {
      code(g, prev.file, prev.to, prev.cut, bx - e * bw, by, bw, bh, 1 - e, false)
      mid = code(g, s.file, s.from, s.cut, bx + (1 - e) * bw, by, bw, bh, e, false)
    }
  } else mid = code(g, s.file, pos, s.cut, bx, by, bw, bh, 1, true)
  // the call lights up
  const litAt = s.t0 + s.dur - walk * 0.32
  const lit = s.col >= 0 && jump >= 1 ? ease((t - litAt) / 0.2) : 0
  const callX = bx + NUM + (s.col - s.cut) * CH, callW = (s.call?.length ?? 0) * CH
  if (lit > 0) {
    g.globalAlpha = lit
    g.fillStyle = 'rgba(159,216,255,0.16)'
    g.fillRect(callX - 5, mid - LINE / 2 + 2, callW + 10, LINE - 4)
    g.strokeStyle = GLOW
    g.lineWidth = 2
    g.shadowColor = GLOW
    g.shadowBlur = 16
    g.strokeRect(callX - 5, mid - LINE / 2 + 2, callW + 10, LINE - 4)
    g.shadowBlur = 0
    g.globalAlpha = 1
  }
  // soft top / bottom
  for (const [fy, fh, down] of [[by, 60, true], [by + bh - 70, 70, false]] as const) {
    const gr = g.createLinearGradient(0, fy, 0, fy + fh)
    gr.addColorStop(down ? 0 : 1, 'rgba(6,6,6,1)')
    gr.addColorStop(down ? 1 : 0, 'rgba(6,6,6,0)')
    g.fillStyle = gr
    g.fillRect(bx, fy, bw, fh)
  }
  g.restore()

  // the row of functions: the running one in the middle
  const ry = y + h - rowH
  g.strokeStyle = C.frame
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(x, ry)
  g.lineTo(x + w, ry)
  g.stroke()
  g.beginPath()
  g.rect(bx, ry + 1, bw, rowH - 3)
  g.clip()
  g.font = `21px ${FONT}`
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  const sep = 46
  const at: { x: number; w: number }[] = []
  let cx = 0
  for (const p of PLAN) { const pw = g.measureText(`${p.fn}()`).width; at.push({ x: cx, w: pw }); cx += pw + sep }
  const centre = (k: number) => at[k].x + at[k].w / 2
  const off = x + w / 2 - (prev ? centre(i - 1) + (centre(i) - centre(i - 1)) * e : centre(i))
  PLAN.forEach((p, k) => {
    const px = off + at[k].x
    if (px > x + w || px + at[k].w + sep < x) return
    const on = k === i ? e : k === i - 1 ? 1 - e : 0
    g.fillStyle = on > 0.5 ? '#ffffff' : k < i ? '#7a7a7a' : '#4a4a4a'
    if (on > 0) { g.shadowColor = GLOW; g.shadowBlur = 14 * on }
    g.fillText(`${p.fn}()`, px, ry + rowH / 2)
    g.shadowBlur = 0
    if (on > 0.02) { g.globalAlpha = on; g.fillStyle = GLOW; g.fillRect(px, ry + rowH - 12, at[k].w, 2); g.globalAlpha = 1 }
    if (k < PLAN.length - 1) { g.fillStyle = k < i ? GLOW : '#3a3a3a'; g.globalAlpha = k < i ? 0.6 : 1; g.fillText('→', px + at[k].w + sep / 2 - 6.5, ry + rowH / 2); g.globalAlpha = 1 }
  })
  g.restore()
}
