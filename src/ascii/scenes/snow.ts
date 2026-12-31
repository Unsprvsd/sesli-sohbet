// SNOW — quiet letters falling behind the server screen in winter. Three depths: far = small, slow
// and dim, near = bigger, faster, brighter. A slow wind moves them all. Some flakes stay lying on
// the lines of the layout (`ledges`) in small heaps, which melt again.
// Settings: SNOW below (final values: src/ascii/final.json "snow").

import { applyFinal } from '../tune'

type P2 = [number, number]
export type Ledge = { x: number; y: number; w: number }

export const SNOW = {
  amount: 240, // flakes on a 1536 x 730 screen
  size: [8, 15] as P2, // letter size, far .. near (px)
  speed: [16, 52] as P2, // fall, far .. near (px / s)
  bright: [0.2, 0.7] as P2, // far .. near
  farLetters: '.·',
  midLetters: '**+',
  nearLetters: '*',
  sway: 9, // to and fro (px)
  wind: 14, // strongest side wind (px / s)
  // lying snow
  cover: 7, // the lines are always covered up to this high, unevenly (px)
  stay: 0.5, // part of the flakes that stay on a line they reach
  heap: 11, // highest heap (px)
  melt: 0.008, // px / s
  heapBright: 0.75,
  heapLetters: '.:*',
}
applyFinal(SNOW, 'snow')

type Flake = { x: number; y: number; z: number; phase: number; turn: number; seed: number }
const CELL = 6
const mix = ([a, b]: P2, t: number) => a + (b - a) * t
const grey = (v: number) => { const c = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgb(${c},${c},${c})` }

/** Runs the snow on a canvas (sized by CSS). `ledges` = the lines it may lie on, in canvas px.
 *  `full` = it already snows everywhere at the start. Returns stop(). */
export function startSnow(canvas: HTMLCanvasElement, ledges: () => Ledge[] = () => [], full = false) {
  const ctx = canvas.getContext('2d')!, S = SNOW
  const font = getComputedStyle(canvas).fontFamily || 'monospace'
  let W = 0, H = 0, time = Math.random() * 100, flakes: Flake[] = []
  /** heaps, one height per CELL; the key is the line's place, so a moved line starts empty */
  let lines: (Ledge & { key: string; h: Float32Array })[] = [], nextLook = 0

  const resize = () => {
    const dpr = window.devicePixelRatio || 1
    W = canvas.clientWidth
    H = canvas.clientHeight
    canvas.width = Math.round(W * dpr)
    canvas.height = Math.round(H * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
  }
  const flake = (anywhere: boolean): Flake => ({
    x: Math.random() * W, y: anywhere ? Math.random() * H : -20 - Math.random() * 40,
    z: Math.random() ** 1.6, // more far ones than near ones
    phase: Math.random() * 7, turn: 0.4 + Math.random() * 0.7, seed: Math.random(),
  })
  /** how high the snow always lies at cell i: soft drifts, thin places between them */
  const cover = (l: Ledge, i: number) => {
    const u = i * 0.21 + l.x * 0.013 + l.y * 0.37, v = 0.5 + 0.28 * Math.sin(u) + 0.17 * Math.sin(u * 2.3 + 1) + 0.12 * Math.sin(u * 5.1 + 2)
    const edge = Math.min(1, (i + 1) / 4, (Math.floor(l.w / CELL) - i) / 4) // thinner at both ends
    return S.cover * Math.max(0, v) * edge
  }
  const look = () => {
    lines = ledges().filter((l) => l.w > CELL * 3).map((l) => {
      const key = `${Math.round(l.x)}|${Math.round(l.y)}|${Math.round(l.w)}`
      return lines.find((o) => o.key === key) ?? { ...l, key, h: Float32Array.from({ length: Math.floor(l.w / CELL) }, (_, i) => cover(l, i)) }
    })
  }
  /** a flake lies down; it rolls to the lower neighbour, so heaps stay round */
  const land = (h: Float32Array, i: number, much: number) => {
    for (let k = 0; k < 4; k++) {
      const l = i > 0 ? h[i - 1] : 99, r = i < h.length - 1 ? h[i + 1] : 99
      if (Math.min(l, r) >= h[i] - 1) break
      i += l < r ? -1 : 1
    }
    h[i] = Math.min(S.heap, h[i] + much)
  }

  const step = (dt: number) => {
    time += dt
    const want = Math.round((S.amount * W * H) / (1536 * 730))
    while (flakes.length < want) flakes.push(flake(full || flakes.length > want * 0.9))
    if (flakes.length > want) flakes.length = want
    const wind = S.wind * (Math.sin(time * 0.13) * 0.6 + Math.sin(time * 0.31 + 2) * 0.4)
    for (let k = 0; k < flakes.length; k++) {
      const f = flakes[k], was = f.y
      f.y += mix(S.speed, f.z) * dt
      f.x += (wind * (0.35 + 0.65 * f.z) + Math.cos(time * f.turn + f.phase) * f.turn * S.sway * (0.4 + 0.6 * f.z)) * dt
      if (f.x < -20) f.x += W + 40
      else if (f.x > W + 20) f.x -= W + 40
      // (every flake decides once, by its seed, whether it is one that stays)
      if (f.seed < S.stay)
        for (const l of lines)
          if (was < l.y && f.y >= l.y && f.x >= l.x && f.x < l.x + l.h.length * CELL) {
            land(l.h, Math.floor((f.x - l.x) / CELL), 2 + f.z * 2)
            flakes[k] = flake(false)
            break
          }
      if (f.y > H + 20) flakes[k] = flake(false)
    }
    for (const l of lines) for (let i = 0; i < l.h.length; i++) l.h[i] = Math.max(Math.min(l.h[i], cover(l, i)), l.h[i] - S.melt * dt)
  }

  const draw = () => {
    ctx.clearRect(0, 0, W, H)
    for (const f of flakes) {
      const set = [...(f.z < 0.3 ? S.farLetters : f.z < 0.72 ? S.midLetters : S.nearLetters)]
      if (!set.length) continue
      ctx.font = `${mix(S.size, f.z).toFixed(1)}px ${font}`
      ctx.fillStyle = grey(mix(S.bright, f.z))
      ctx.fillText(set[Math.floor(f.seed * 97) % set.length], f.x, f.y)
    }
    const set = [...S.heapLetters]
    if (!set.length) return
    ctx.font = `7px ${font}`
    for (const l of lines)
      for (let i = 0; i < l.h.length; i++)
        for (let y = 0; y < l.h[i]; y += 3) {
          const part = Math.min(1, (l.h[i] - y) / 3) // the top letter comes and goes softly
          ctx.fillStyle = grey(S.heapBright * part * (0.7 + 0.3 * Math.sin(i * 12.9 + y * 4.1)))
          ctx.fillText(set[Math.abs(Math.floor(i * 7.3 + y * 3.7)) % set.length], l.x + (i + 0.5) * CELL, l.y - 2 - y)
        }
  }

  let raf = 0, last = performance.now()
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    if (now > nextLook) {
      look()
      nextLook = now + 150
    }
    step(dt)
    draw()
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)
  raf = requestAnimationFrame(loop)
  return () => {
    cancelAnimationFrame(raf)
    ro.disconnect()
  }
}
