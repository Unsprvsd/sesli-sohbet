// The picture on the audio studio page: a sound as letters (height = loudness), edited with the mouse.
//  a part (click / beep)  drag up / down = its loudness, left / right = when it starts,
//                         its right edge = length, wheel = note
//  empty place            drag up / down = volume of the whole sound
//  the two lines          only the bright part between them is played
//  click / space = play, Ctrl+Z = undo the last mouse change. It plays by itself after a change.

import { SOUNDS, partsOf, playSound, renderSound, secondsOf, type SoundName, type SoundSettings } from '../sounds/play'

/** the part that stays is at least this long (s) */
const MIN = 0.03
/** pixels before a press counts as dragging */
const SLOP = 4
const CW = 9, CH = 14
/** rows of letters for loudness 1 */
const ROWS = 45
/** pixels of height for level 1 at volume 1 (the top of a part follows the mouse) */
const LEVEL_PX = 200

type Grab =
  | { kind: 'cut'; line: 'from' | 'to' }
  | { kind: 'length'; part: string }
  | { kind: 'part'; part: string }
  | { kind: 'empty' }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const snap = (v: number, step: number) => Math.round(Math.round(v / step) * step * 1000) / 1000

export function startAudio(canvas: HTMLCanvasElement, name: SoundName, changed: () => void = () => {}) {
  const S: SoundSettings = SOUNDS[name]
  const SPAN = secondsOf(name)
  const g = canvas.getContext('2d')!
  let wave: Float32Array | null = null
  let key = '' // the settings seen last
  let drawnKey = '' // the settings the picture shows
  let rendering = false
  let timer = 0
  let started = -1e9
  let raf = 0
  let gone = false

  const play = () => {
    window.clearTimeout(timer)
    started = performance.now()
    void playSound(name, 1, true)
  }

  // --- undo (mouse changes only; anything else, e.g. a knob or A / B, starts a new list)
  let undo: SoundSettings[] = []
  let mine = JSON.stringify(S)
  const remember = () => {
    if (JSON.stringify(S) !== mine) undo = []
    undo.push({ ...S })
    if (undo.length > 100) undo.shift()
  }
  const edited = () => {
    mine = JSON.stringify(S)
    changed()
  }

  // --- where a moment of the sound is in the picture
  const box = () => {
    const W = canvas.clientWidth
    const cols = Math.floor((W * 0.8) / CW)
    return { cols, x0: (W - cols * CW) / 2, w: cols * CW }
  }
  const xOf = (t: number) => box().x0 + (t / SPAN) * box().w
  const timeOf = (px: number) => (px / box().w) * SPAN
  /** the picture is scaled on the page: pointer -> picture */
  const pointer = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect()
    const k = canvas.clientWidth / r.width
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k }
  }

  const grabAt = (x: number): Grab => {
    const a = Math.abs(x - xOf(S.from)), b = Math.abs(x - xOf(S.to))
    const cut: Grab = { kind: 'cut', line: a < b ? 'from' : 'to' }
    const near = Math.min(a, b)
    if (near <= 7) return cut
    const parts = partsOf(name).map((p) => ({ id: p.id, long: !!p.lengthKey, a: xOf(p.start), b: xOf(p.start + p.dur) }))
    for (const p of parts) if (p.long && Math.abs(x - p.b) <= 7) return { kind: 'length', part: p.id }
    // parts on top of each other: the one whose middle is nearest
    const over = parts.filter((p) => x >= p.a - 3 && x <= p.b + 3).sort((p, q) => Math.abs(x - (p.a + p.b) / 2) - Math.abs(x - (q.a + q.b) / 2))[0]
    if (over) return { kind: 'part', part: over.id }
    return near <= 14 ? cut : { kind: 'empty' }
  }

  let press: { grab: Grab; x: number; y: number; from: SoundSettings; axis: '' | 'x' | 'y' } | null = null
  let hover: Grab = { kind: 'empty' }
  let mouse = { x: 0, y: 0, inside: false }

  const drag = (x: number, y: number) => {
    const { grab, from } = press!
    const dt = timeOf(x - press!.x), up = press!.y - y
    if (grab.kind === 'cut') {
      if (grab.line === 'from') S.from = snap(clamp(from.from + dt, 0, S.to - MIN), 0.005)
      else S.to = snap(clamp(from.to + dt, S.from + MIN, SPAN), 0.005)
    } else if (grab.kind === 'length') {
      const p = partsOf(name).find((q) => q.id === grab.part)!
      const full = p.dur / p.length
      const k = p.lengthKey!
      S[k] = snap(clamp(from[k] + dt / full, 0.2, 1), 0.01)
    } else if (grab.kind === 'empty') {
      S.volume = snap(clamp(from.volume + up / LEVEL_PX, 0, 3), 0.01)
    } else if (press!.axis === 'y') {
      S[grab.part] = snap(clamp(from[grab.part] + up / (LEVEL_PX * Math.max(0.3, S.volume)), 0, 1.5), 0.01)
    } else {
      const p = partsOf(name).find((q) => q.id === grab.part)!
      const k = p.at
      S[k] = snap(clamp(from[k] + dt, 0, Math.max(0, Math.min(SPAN - 0.05, SPAN - p.dur))), 0.005)
    }
    edited()
  }

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    const { x, y } = pointer(e)
    press = { grab: grabAt(x), x, y, from: { ...S }, axis: '' }
    canvas.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    const { x, y } = pointer(e)
    mouse = { x, y, inside: true }
    if (!press) {
      hover = grabAt(x)
      canvas.style.cursor = { cut: 'ew-resize', length: 'ew-resize', part: 'move', empty: 'ns-resize' }[hover.kind]
      return
    }
    if (!press.axis) {
      const dx = Math.abs(x - press.x), dy = Math.abs(y - press.y)
      if (Math.max(dx, dy) < SLOP) return
      // the first movement decides: loudness OR time, never both by accident
      press.axis = dx > dy ? 'x' : 'y'
      remember()
    }
    drag(x, y)
  }
  const onUp = () => {
    const was = press
    press = null
    if (was && (!was.axis || JSON.stringify(S) !== JSON.stringify(was.from))) play()
  }
  const onCancel = () => (press = null)
  const onLeave = () => {
    mouse.inside = false
    if (!press) hover = { kind: 'empty' }
  }

  let lastWheel = 0
  const onWheel = (e: WheelEvent) => {
    if (press || !e.deltaY) return
    const grab = grabAt(pointer(e).x)
    if (grab.kind !== 'part' && grab.kind !== 'length') return
    const note = partsOf(name).find((q) => q.id === grab.part)!.note
    if (!note) return
    e.preventDefault()
    const now = performance.now()
    if (now - lastWheel > 600) remember() // one turn of the wheel = one undo step
    lastWheel = now
    // half a semitone per step; a touchpad sends many small steps
    const steps = clamp(-e.deltaY / 100, -1, 1)
    const v = clamp(S[note.key] * 2 ** (steps / 24), note.min, note.max)
    S[note.key] = note.unit === 'Hz' ? Math.round(v * 10) / 10 : Math.round(v * 1000) / 1000
    edited()
  }

  const onKey = (e: KeyboardEvent) => {
    if (document.getElementById('confirm')?.hidden === false) return // the Final popup is open
    if (e.target instanceof HTMLInputElement && e.target.type === 'text') return
    if (e.code === 'Space') {
      e.preventDefault() // a focused button must not be pressed too
      if (!e.repeat) play()
    } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !press) {
      e.preventDefault()
      const old = JSON.stringify(S) === mine ? undo.pop() : undefined
      if (!old) return
      Object.assign(S, old)
      edited()
    }
  }

  /** what the mouse does here, with the value */
  const hint = (grab: Grab): string => {
    if (grab.kind === 'cut') return `cut ${S[grab.line].toFixed(3)}s`
    if (grab.kind === 'empty') return press?.axis ? `volume ${S.volume.toFixed(2)}` : ''
    const p = partsOf(name).find((q) => q.id === grab.part)!
    const { label, note } = p
    const high = note ? ` · ${note.unit === 'Hz' ? `${Math.round(S[note.key])} Hz` : `pitch ${S[note.key].toFixed(2)}`}` : ''
    if (grab.kind === 'length') return `${label} · length ${p.dur.toFixed(3)}s`
    return `${label} · level ${p.level.toFixed(2)} · ${p.start.toFixed(3)}s${high}`
  }

  const loop = () => {
    raf = requestAnimationFrame(loop)
    const now = JSON.stringify(S)
    if (now !== key) {
      const first = !key
      key = now
      window.clearTimeout(timer)
      // while dragging it waits: letting go plays it
      if (!first && !press) timer = window.setTimeout(play, 250)
    }
    if (drawnKey !== key && !rendering) {
      rendering = true
      const k = key
      renderSound(name)
        .then((b) => {
          if (!gone) [wave, drawnKey] = [b.getChannelData(0), k]
        })
        .catch(() => (drawnKey = k))
        .finally(() => (rendering = false))
    }
    const W = canvas.clientWidth, H = canvas.clientHeight
    if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H]
    g.clearRect(0, 0, W, H)
    if (!wave) return
    const { cols, x0, w } = box()
    const mid = H / 2, top = H * 0.06, bottom = H * 0.86
    const a = xOf(S.from), b = xOf(S.to)
    const active = press?.grab ?? (mouse.inside ? hover : null)
    const part = active && (active.kind === 'part' || active.kind === 'length') ? active.part : null

    // the part that stays
    g.fillStyle = 'rgba(255,255,255,0.07)'
    g.fillRect(a, top, b - a, bottom - top)

    g.font = `13px 'JetBrains Mono', monospace`
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    const parts = partsOf(name)
    const sel = parts.find((p) => p.id === part)
    const head = S.from + (performance.now() - started) / 1000
    for (let c = 0; c < cols; c++) {
      let peak = 0
      const i0 = Math.floor((c / cols) * wave.length), i1 = Math.floor(((c + 1) / cols) * wave.length)
      for (let i = i0; i < i1; i++) peak = Math.max(peak, Math.abs(wave[i]))
      const rows = Math.min(Math.floor((H * 0.4) / CH), Math.round(peak * ROWS))
      const t = ((c + 0.5) / cols) * SPAN
      const stays = t >= S.from && t <= S.to
      const playing = stays && head < S.to && Math.abs(t - head) < SPAN * 0.015
      const held = sel && t >= sel.start && t <= sel.start + sel.dur
      g.fillStyle = playing || (held && stays) ? '#fff' : stays ? '#a8a8a8' : held ? '#666' : '#333'
      for (let r = -rows; r <= rows; r++) g.fillText(rows === 0 ? '-' : Math.abs(r) === rows ? '+' : '#', x0 + (c + 0.5) * CW, mid + r * CH)
    }

    // under the wave: a bracket for every part, its right end = the length grip
    parts.forEach((p, i) => {
      const pa = xOf(p.start), pb = xOf(p.start + p.dur), on = p.id === part
      const y = bottom + 10 + i * 5
      g.fillStyle = on ? '#fff' : '#7c7c7c'
      g.fillRect(pa, y, pb - pa, on ? 2 : 1)
      if (p.lengthKey) g.fillRect(pb - 2, y - 4, 3, 9)
      if (on) {
        g.fillStyle = 'rgba(255,255,255,0.35)'
        g.fillRect(pb, top, 1, bottom - top)
        g.fillRect(pa, top, 1, bottom - top)
      }
    })

    // the two cut lines, each with a grip and its time
    for (const [which, x] of [['from', a], ['to', b]] as const) {
      const on = active?.kind === 'cut' && active.line === which
      g.fillStyle = on ? '#fff' : '#b0b0b0'
      g.fillRect(x - (on ? 1.5 : 1), top, on ? 3 : 2, bottom - top)
      g.fillRect(x - 5, mid - 22, 10, 44)
      g.fillStyle = '#000'
      g.fillRect(x - 2, mid - 10, 1, 20)
      g.fillRect(x + 1, mid - 10, 1, 20)
      g.fillStyle = on ? '#fff' : '#b0b0b0'
      g.textAlign = which === 'from' ? 'right' : 'left'
      g.fillText(`${S[which].toFixed(3)}s`, x + (which === 'from' ? -8 : 8), top + 8)
    }
    g.textAlign = 'center'
    g.fillStyle = '#7c7c7c'
    const tick = SPAN > 2 ? 1 : 0.1
    for (let k = 0; k * tick <= SPAN + 1e-6; k++) g.fillText(`${(k * tick).toFixed(1)}s`, x0 + ((k * tick) / SPAN) * w, H * 0.95)

    // the value beside the mouse
    const text = active ? hint(active) : ''
    if (text) {
      const tw = g.measureText(text).width + 12
      const tx = clamp(mouse.x + 14, 4, W - tw - 4), ty = clamp(mouse.y - 30, 4, H - 26)
      g.fillStyle = '#000'
      g.fillRect(tx, ty, tw, 22)
      g.strokeStyle = '#777'
      g.strokeRect(tx + 0.5, ty + 0.5, tw - 1, 21)
      g.fillStyle = '#fff'
      g.textAlign = 'left'
      g.fillText(text, tx + 6, ty + 11)
    }
  }
  raf = requestAnimationFrame(loop)
  canvas.style.touchAction = 'none'
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onCancel)
  canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  window.addEventListener('keydown', onKey)
  return {
    play,
    /** both lines back to the ends */
    whole: () => {
      remember()
      S.from = 0
      S.to = SPAN
      mine = JSON.stringify(S)
    },
    stop: () => {
      gone = true
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    },
  }
}
