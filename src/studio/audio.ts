// The picture on the audio studio page: shows a sound as letters (height = loudness) and plays it.
// Two lines (start / end) can be dragged: only the bright part between them is played.
// It plays by itself a moment after something changed.

import { SOUNDS, SOUND_SECONDS, playSound, renderSound, type SoundName } from '../sounds/play'

/** the part that stays is at least this long (s) */
const MIN = 0.03
/** how near the pointer must be to grab a line (px) */
const GRAB = 16

export function startAudio(canvas: HTMLCanvasElement, name: SoundName, changed: () => void = () => {}) {
  const S = SOUNDS[name]
  const g = canvas.getContext('2d')!
  let wave: Float32Array | null = null
  let key = ''
  let timer = 0
  let started = -1e9
  let raf = 0
  let gone = false
  let drag: 'from' | 'to' | null = null
  let hover: 'from' | 'to' | null = null
  const CW = 9, CH = 14

  const play = () => {
    window.clearTimeout(timer)
    started = performance.now()
    void playSound(name, 1, true)
  }

  // --- where a moment of the sound is in the picture
  const box = () => {
    const W = canvas.clientWidth
    const cols = Math.floor((W * 0.8) / CW)
    return { cols, x0: (W - cols * CW) / 2, w: cols * CW }
  }
  const xOf = (t: number) => box().x0 + (t / SOUND_SECONDS) * box().w
  /** the picture is scaled on the page: pointer -> picture */
  const pointer = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    return ((e.clientX - r.left) / r.width) * canvas.clientWidth
  }
  const lineAt = (x: number): 'from' | 'to' | null => {
    const a = Math.abs(x - xOf(S.from)), b = Math.abs(x - xOf(S.to))
    if (Math.min(a, b) > GRAB) return null
    return a < b ? 'from' : 'to'
  }
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0) return
    drag = lineAt(pointer(e))
    if (drag) canvas.setPointerCapture(e.pointerId)
    else play()
  }
  const onMove = (e: PointerEvent) => {
    const x = pointer(e)
    if (!drag) {
      hover = lineAt(x)
      canvas.style.cursor = hover ? 'ew-resize' : 'pointer'
      return
    }
    const { x0, w } = box()
    const t = Math.round((((x - x0) / w) * SOUND_SECONDS) / 0.005) * 0.005
    const v = drag === 'from' ? Math.min(Math.max(0, t), S.to - MIN) : Math.max(Math.min(SOUND_SECONDS, t), S.from + MIN)
    S[drag] = Math.round(v * 1000) / 1000
    changed()
  }
  const onUp = () => (drag = null)

  /** space = play, also when a button or slider was used last (not in the Final popup or a text box) */
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || document.getElementById('confirm')?.hidden === false) return
    if (e.target instanceof HTMLInputElement && e.target.type === 'text') return
    e.preventDefault() // a focused button must not be pressed too
    if (!e.repeat) play()
  }

  const loop = () => {
    raf = requestAnimationFrame(loop)
    const now = JSON.stringify(S)
    if (now !== key) {
      const first = !key
      key = now
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (!first) play()
        void renderSound(name).then((b) => {
          if (!gone && key === now) wave = b.getChannelData(0)
        })
      }, first ? 0 : 250)
    }
    const W = canvas.clientWidth, H = canvas.clientHeight
    if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H]
    g.clearRect(0, 0, W, H)
    if (!wave) return
    const { cols, x0, w } = box()
    const mid = H / 2, top = H * 0.06, bottom = H * 0.9
    const a = xOf(S.from), b = xOf(S.to)

    // the part that stays
    g.fillStyle = 'rgba(255,255,255,0.07)'
    g.fillRect(a, top, b - a, bottom - top)

    g.font = `13px 'JetBrains Mono', monospace`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    const head = S.from + (performance.now() - started) / 1000
    for (let c = 0; c < cols; c++) {
      let peak = 0
      const i0 = Math.floor((c / cols) * wave.length), i1 = Math.floor(((c + 1) / cols) * wave.length)
      for (let i = i0; i < i1; i++) peak = Math.max(peak, Math.abs(wave[i]))
      const rows = Math.min(Math.floor((H * 0.4) / CH), Math.round(peak * 45))
      const t = ((c + 0.5) / cols) * SOUND_SECONDS
      const stays = t >= S.from && t <= S.to
      const playing = stays && head < S.to && Math.abs(t - head) < 0.012
      g.fillStyle = playing ? '#fff' : stays ? '#c8c8c8' : '#333'
      for (let r = -rows; r <= rows; r++) g.fillText(rows === 0 ? '-' : Math.abs(r) === rows ? '+' : '#', x0 + (c + 0.5) * CW, mid + r * CH)
    }

    // the two lines, each with a grip and its time
    for (const [which, x] of [['from', a], ['to', b]] as const) {
      const on = (drag ?? hover) === which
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
    for (let k = 0; k <= Math.round(SOUND_SECONDS * 10); k++) g.fillText(`${(k / 10).toFixed(1)}s`, x0 + (k / 10 / SOUND_SECONDS) * w, H * 0.95)
  }
  raf = requestAnimationFrame(loop)
  canvas.style.touchAction = 'none'
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onUp)
  window.addEventListener('keydown', onKey)
  return {
    play,
    /** both lines back to the ends */
    whole: () => {
      S.from = 0
      S.to = SOUND_SECONDS
    },
    stop: () => {
      gone = true
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
    },
  }
}
