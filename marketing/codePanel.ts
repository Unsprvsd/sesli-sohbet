// Code panel for reels: draws a source file like a small code editor on a canvas
// (file name, "running" label, line numbers, colours, a highlighted line, slow scroll).

export type CodeLook = {
  font: number // letter size in reel pixels
  lineH: number // line height
  focusAt: number // where the highlighted line sits (0 top .. 1 bottom of the panel)
}

export const CODE_LOOK: CodeLook = { font: 25, lineH: 37, focusAt: 0.38 }

// soft colours, dimmed so the scene above stays the star
export const C = {
  bg: '#060606',
  frame: '#262626',
  head: '#8a8a8a',
  plain: '#a8a8a8',
  keyword: '#8ea2e8',
  string: '#9ccc9c',
  number: '#e0a878',
  comment: '#4e4e4e',
  call: '#e6e6e6',
  type: '#c8a8e0',
  lineNo: '#3a3a3a',
  lineNoFocus: '#9a9a9a',
  focusBar: 'rgba(255,255,255,0.06)',
  cursor: '#e6e6e6',
  dot: '#7fd27f',
}

const KEYWORDS = new Set(
  ('const let var function return if else for of in while do break continue new class extends export import from ' +
    'type interface as typeof keyof true false null undefined this void switch case default try catch finally throw ' +
    'async await yield readonly private public static').split(' '),
)

export type Tok = { t: string; c: string }

/** split every line of a TypeScript file into coloured pieces (simple: good enough to look right) */
export function tokenize(src: string): Tok[][] {
  const out: Tok[][] = []
  let inBlock = false
  for (const raw of src.replace(/\t/g, '  ').split(/\r?\n/)) {
    const toks: Tok[] = []
    let i = 0
    const s = raw
    const push = (t: string, c: string) => { if (t) toks.push({ t, c }) }
    while (i < s.length) {
      if (inBlock) {
        const end = s.indexOf('*/', i)
        if (end < 0) { push(s.slice(i), C.comment); i = s.length } else { push(s.slice(i, end + 2), C.comment); i = end + 2; inBlock = false }
        continue
      }
      const rest = s.slice(i)
      let m: RegExpMatchArray | null
      if (rest.startsWith('//')) { push(rest, C.comment); break }
      if (rest.startsWith('/*')) { inBlock = true; continue }
      if ((m = rest.match(/^(['"`])(?:\\.|(?!\1).)*\1?/))) { push(m[0], C.string); i += m[0].length; continue }
      if ((m = rest.match(/^\d[\d_]*(\.\d+)?(e[+-]?\d+)?/i))) { push(m[0], C.number); i += m[0].length; continue }
      if ((m = rest.match(/^[A-Za-z_$][\w$]*/))) {
        const w = m[0]
        const after = s.slice(i + w.length)
        const c = KEYWORDS.has(w) ? C.keyword : /^\s*\(/.test(after) ? C.call : /^[A-Z]/.test(w) ? C.type : C.plain
        push(w, c)
        i += w.length
        continue
      }
      push(s[i], C.plain)
      i++
    }
    out.push(toks)
  }
  return out
}

/** the code without notes: no comments, no lines that only held a note, no double blank lines */
export function stripComments(src: string): string {
  const out: string[] = []
  for (const toks of tokenize(src)) {
    const hadNote = toks.some((t) => t.c === C.comment)
    const line = toks.filter((t) => t.c !== C.comment).map((t) => t.t).join('').trimEnd()
    if (!line.trim()) {
      if (hadNote) continue // the line was only a note
      if (out.length && !out[out.length - 1].trim()) continue // one blank line is enough
    }
    out.push(line)
  }
  return out.join('\n')
}

/** first line worth showing: skip the imports, start at the first function / class / const */
export function firstGoodLine(src: string): number {
  const lines = src.split(/\r?\n/)
  const i = lines.findIndex((l) => /^(export )?(function|class|const [A-Z_]+\s*[:=])/.test(l))
  return i < 0 ? 1 : i + 1
}

export type PanelState = {
  file: string
  lines: Tok[][]
  startLine: number // 1-based
  speed: number // lines per second
  fps: number
}

/** draw the panel into rect (x, y, w, h); t = seconds since the reel (re)started */
export function drawCodePanel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, p: PanelState, t: number) {
  const L = CODE_LOOK
  const headH = 58
  g.save()
  g.fillStyle = C.bg
  g.fillRect(x, y, w, h)
  g.strokeStyle = C.frame
  g.lineWidth = 2
  g.strokeRect(x + 1, y + 1, w - 2, h - 2)
  g.beginPath()
  g.moveTo(x, y + headH)
  g.lineTo(x + w, y + headH)
  g.stroke()

  // header: file name left, "● running · 30 fps" right
  g.font = `${L.font - 3}px 'JetBrains Mono', monospace`
  g.textBaseline = 'middle'
  g.fillStyle = C.head
  g.fillText(p.file, x + 24, y + headH / 2)
  const run = `running · ${Math.round(p.fps)} fps`
  g.textAlign = 'right'
  g.fillText(run, x + w - 24, y + headH / 2)
  const rw = g.measureText(run).width
  g.fillStyle = C.dot
  g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 3)
  g.beginPath()
  g.arc(x + w - 24 - rw - 18, y + headH / 2, 6, 0, Math.PI * 2)
  g.fill()
  g.globalAlpha = 1
  g.textAlign = 'left'

  // code body (clipped)
  const bx = x + 2
  const by = y + headH
  const bh = h - headH - 2
  g.beginPath()
  g.rect(bx, by, w - 4, bh)
  g.clip()

  const n = p.lines.length
  if (n === 0) { g.restore(); return }
  const start = Math.min(Math.max(p.startLine, 1), n) - 1
  const span = n - start // loop from startLine to the end, then again
  const pos = start + ((t * p.speed) % span) // fractional line at the focus spot
  const focus = Math.floor(pos)
  const focusY = by + bh * L.focusAt
  const shift = (pos - focus) * L.lineH // smooth scroll inside a line
  const numW = 90
  g.font = `${L.font}px 'JetBrains Mono', monospace`
  g.textBaseline = 'middle'
  const first = Math.floor(-(focusY - by) / L.lineH) - 1
  const last = Math.ceil((by + bh - focusY) / L.lineH) + 1
  for (let k = first; k <= last; k++) {
    let li = focus + k
    if (li >= n) li = start + ((li - start) % span)
    if (li < 0) continue
    const ly = focusY + k * L.lineH - shift
    const isFocus = k === 0
    if (isFocus) {
      g.fillStyle = C.focusBar
      g.fillRect(bx, ly - L.lineH / 2, w - 4, L.lineH)
      g.fillStyle = C.cursor
      g.fillRect(bx, ly - L.lineH / 2, 4, L.lineH)
    }
    g.textAlign = 'right'
    g.fillStyle = isFocus ? C.lineNoFocus : C.lineNo
    g.fillText(String(li + 1), bx + numW - 20, ly)
    g.textAlign = 'left'
    let cx = bx + numW
    for (const tok of p.lines[li]) {
      g.fillStyle = tok.c
      g.fillText(tok.t, cx, ly)
      cx += g.measureText(tok.t).width
      if (cx > x + w) break
    }
    // blinking cursor at the end of the highlighted line
    if (isFocus && Math.floor(t * 2) % 2 === 0) {
      g.fillStyle = C.cursor
      g.fillRect(Math.min(cx + 4, x + w - 20), ly - L.font * 0.55, L.font * 0.55, L.font * 1.1)
    }
  }

  // soft fade at the top and bottom of the code
  const fade = (fy: number, fh: number, down: boolean) => {
    const gr = g.createLinearGradient(0, fy, 0, fy + fh)
    gr.addColorStop(down ? 0 : 1, 'rgba(6,6,6,1)')
    gr.addColorStop(down ? 1 : 0, 'rgba(6,6,6,0)')
    g.fillStyle = gr
    g.fillRect(bx, fy, w - 4, fh)
  }
  fade(by, 70, true)
  fade(by + bh - 110, 110, false)
  g.restore()
}
