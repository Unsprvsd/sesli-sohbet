// The picture on the audio studio page: shows a sound as letters (height = loudness) and plays it.
// It plays by itself a moment after a knob was moved.

import { SOUNDS, playSound, renderSound, type SoundName } from '../sounds/play'

export function startAudio(canvas: HTMLCanvasElement, name: SoundName) {
  const g = canvas.getContext('2d')!
  let wave: Float32Array | null = null
  let key = ''
  let shown = '' // the settings the picture belongs to
  let timer = 0
  let started = -1e9
  let raf = 0
  let gone = false
  const SECONDS = 0.6

  const play = () => {
    window.clearTimeout(timer)
    started = performance.now()
    void playSound(name, 1, true)
  }

  const loop = () => {
    raf = requestAnimationFrame(loop)
    const now = JSON.stringify(SOUNDS[name])
    if (now !== key) {
      const first = !key
      key = now
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (!first) play()
        void renderSound(name, SECONDS).then((w) => {
          if (!gone && key === now) [wave, shown] = [w, now]
        })
      }, first ? 0 : 250)
    }
    const W = canvas.clientWidth, H = canvas.clientHeight
    if (canvas.width !== W || canvas.height !== H) [canvas.width, canvas.height] = [W, H]
    g.clearRect(0, 0, W, H)
    if (!wave) return
    const CW = 9, CH = 14
    const cols = Math.floor((W * 0.7) / CW), x0 = (W - cols * CW) / 2, mid = H / 2
    const head = (performance.now() - started) / 1000 / SECONDS
    g.font = `13px 'JetBrains Mono', monospace`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    for (let c = 0; c < cols; c++) {
      let peak = 0
      const a = Math.floor((c / cols) * wave.length), b = Math.floor(((c + 1) / cols) * wave.length)
      for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(wave[i]))
      const rows = Math.min(Math.floor(H * 0.4 / CH), Math.round(peak * 45))
      const near = Math.abs(c / cols - head) < 0.012
      g.fillStyle = near ? '#fff' : c / cols < head && head < 1 ? '#e6e6e6' : shown === key ? '#8a8a8a' : '#444'
      for (let r = -rows; r <= rows; r++) g.fillText(rows === 0 ? '-' : Math.abs(r) === rows ? '+' : '#', x0 + (c + 0.5) * CW, mid + r * CH)
    }
    g.fillStyle = '#7c7c7c'
    for (let t = 0; t <= SECONDS + 1e-6; t += 0.1) g.fillText(`${t.toFixed(1)}s`, x0 + (t / SECONDS) * cols * CW, H * 0.94)
  }
  raf = requestAnimationFrame(loop)
  canvas.addEventListener('click', play)
  return {
    play,
    stop: () => {
      gone = true
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      canvas.removeEventListener('click', play)
    },
  }
}
