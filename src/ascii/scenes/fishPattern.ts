// FISH PATTERNS — every fish its own marks, from a seed (same seed = same pattern).
//
// Fish v3 letters know where on the body they are (body map sheet <kind>3du.webp, made by
// tools/fish3d.py --uv): u = along the body (0 tail .. 1 nose), v = height (0 belly .. 1 back),
// flank = right / left side. The pattern is a function of (u, v, flank), so it sticks to the
// skin while the fish turns and swims.
//
// A pattern has three parts (all from the seed):
//  1. the kind's own marks (white bands, dark stripes from the parts sheet) a bit different:
//     thicker / thinner overall, wobbly and broken edges (smooth noise on the thresholds)
//  2. extra marks picked from the kind's list (`patterns`): spots, freckles, bar, stripe,
//     blotch, saddle; coloured with the kind's own white or dark (`patternColours`)
//  3. small body changes: a bit lighter / darker (`shadeVary`), tail colour starts at
//     another place (`tailVary`, rainbowfish)
// The two flanks are alike but not the same (`sideDiffer`), like real fish.
// The pattern is worked out ONCE per fish into a small grid (64 x 64 per flank), then only
// looked up while drawing.

export type PatternSettings = {
  patterns: string
  patternAmount: number
  patternColours: string
  patternSize: number
  markWarp: number
  markWarpSize: number
  sideDiffer: number
  shadeVary: number
  tailVary: number
  hueVary: number
  satVary: number
  sizeVary: number
  tailLenVary: number
}

/** the pattern of one fish, ready to look up */
export type FishLook = {
  /** lighter (+) / darker (-) body, added to the light value */
  shade: number
  /** where the tail colour starts, added to tailFrom */
  tailShift: number
  /** colour slides a little to its neighbours on the colour wheel (degrees, + / -) */
  hue: number
  /** colour strength: 1 = as set, > 1 more vivid (more orange), < 1 paler */
  sat: number
  /** body size (1 = normal) and tail length (1 = as drawn) */
  size: number
  tailLen: number
  /** grid index of (u, v, flank 0 / 1) */
  at: (u: number, v: number, flank: number) => number
  /** extra mark: > 0 = white, < 0 = dark (soft edge, |x| > 0.5 = drawn) */
  mark: Float32Array
  /** shifts of the kind's own white / dark amount */
  white: Float32Array
  dark: Float32Array
}

export const PATTERN_KINDS = ['spots', 'freckles', 'bar', 'stripe', 'blotch', 'saddle'] as const

const N = 64 // grid steps (the body map has 64 steps too)

/** small fast random numbers from a seed (mulberry32) */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** a text (fish id) -> seed number */
export function seedOf(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

/** smooth value noise -1..1 with its own seed */
function noise2(seed: number) {
  const r = rng(seed)
  const G = 16
  const g = Float32Array.from({ length: G * G }, () => r() * 2 - 1)
  const at = (x: number, y: number) => g[(((y % G) + G) % G) * G + (((x % G) + G) % G)]
  const sm = (t: number) => t * t * (3 - 2 * t)
  return (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y)
    const fx = sm(x - xi), fy = sm(y - yi)
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * fx
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * fx
    return a + (b - a) * fy
  }
}

const sstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/** one extra mark: strength 0..1 at body point (x along, y up, both in fish lengths) */
type Mark = { sign: number; f: (x: number, y: number) => number; flanks: [boolean, boolean]; shift: [number, number][] }

function makeMark(kind: string, r: () => number, size: number, nz: (x: number, y: number) => number, hu: number): Mark['f'] | null {
  const top = hu / 2 // the back is about here (y), the belly at -top
  const R = (a: number, b: number) => a + r() * (b - a)
  switch (kind) {
    case 'spots':
    case 'freckles': {
      const small = kind === 'freckles'
      const n = small ? Math.round(R(8, 22)) : Math.round(R(2, 6))
      const pts = Array.from({ length: n }, () => ({
        x: R(0.15, 0.85), y: R(-top * 0.6, top * 0.6), rad: (small ? R(0.008, 0.016) : R(0.022, 0.05)) * size,
      }))
      return (x, y) => {
        let s = 0
        for (const p of pts) {
          const d = Math.hypot(x - p.x, y - p.y) * (1 + 0.25 * nz(x * 30, y * 30))
          s = Math.max(s, 1 - sstep(p.rad * 0.7, p.rad, d))
        }
        return s
      }
    }
    case 'bar': {
      // an extra up-down band; sometimes broken (only part of the height)
      const x0 = R(0.22, 0.78), w = R(0.018, 0.045) * size, wav = R(0.005, 0.025), k = R(4, 12), ph = R(0, 6)
      const broken = r() < 0.4
      const y0 = broken ? R(-top, 0) : -top * 2, y1 = broken ? y0 + R(0.3, 0.7) * top * 2 : top * 2
      return (x, y) => {
        const c = x0 + wav * Math.sin((y / top) * k * 0.5 + ph) + 0.01 * nz(x * 12, y * 12)
        const along = 1 - sstep(w * 0.7, w, Math.abs(x - c))
        const span = sstep(y0 - 0.02, y0 + 0.02, y) * (1 - sstep(y1 - 0.02, y1 + 0.02, y))
        return along * span
      }
    }
    case 'stripe': {
      // a line along the body (head -> tail), slightly wavy
      const y0 = R(-0.4, 0.5) * top, th = R(0.008, 0.02) * size * 2, x0 = R(0.05, 0.4), x1 = R(0.6, 0.95)
      const wav = R(0, 0.03) * top, k = R(3, 9), ph = R(0, 6)
      return (x, y) => {
        const c = y0 + wav * Math.sin(x * k + ph) + 0.006 * nz(x * 15, 3)
        const across = 1 - sstep(th * 0.6, th, Math.abs(y - c))
        return across * sstep(x0, x0 + 0.05, x) * (1 - sstep(x1 - 0.05, x1, x))
      }
    }
    case 'blotch': {
      // one big uneven patch (like a marble / piebald fish)
      const cx = R(0.25, 0.75), cy = R(-0.5, 0.5) * top, rad = R(0.06, 0.14) * size, sq = R(0.6, 1.4)
      return (x, y) => {
        const d = Math.hypot((x - cx) * sq, (y - cy) / sq) / rad + 0.45 * nz(x * 9 + 7, y * 9)
        return 1 - sstep(0.85, 1, d)
      }
    }
    case 'saddle': {
      // a dark / light patch over the back, fading down the side
      const cx = R(0.3, 0.7), w = R(0.05, 0.1) * size, deep = R(0.25, 0.6)
      return (x, y) => {
        const along = 1 - sstep(w * 0.8, w, Math.abs(x - cx) + 0.02 * nz(x * 10, y * 10))
        const down = sstep(top * (1 - deep * 2) - 0.02, top * (1 - deep * 2) + 0.02, y)
        return along * down
      }
    }
  }
  return null
}

/** work out the pattern of one fish (kind = the fish kind, mixed into the seed) */
export function makeFishLook(seed: number, kind: string, S: PatternSettings, heightUnits = 0.5): FishLook {
  const r = rng(seed ^ seedOf(kind))
  const R = (a: number, b: number) => a + r() * (b - a)
  const hu = Math.max(0.2, heightUnits)
  // 1) the kind's own marks: overall thicker / thinner + wobbly edges
  const nW = noise2(r() * 2 ** 31), nD = noise2(r() * 2 ** 31), nM = noise2(r() * 2 ** 31)
  const biasW = R(-1, 1) * S.markWarp * 0.5, biasD = R(-1, 1) * S.markWarp * 0.5
  const fq = 3 * Math.max(0.1, S.markWarpSize)
  // 2) extra marks
  const list = S.patterns.split(/[\s,]+/).filter((k) => (PATTERN_KINDS as readonly string[]).includes(k))
  const cols = S.patternColours.split(/[\s,]+/).filter((c) => c === 'white' || c === 'dark')
  const marks: Mark[] = []
  if (list.length && cols.length) {
    for (let i = 0; i < 3; i++) {
      if (r() >= S.patternAmount * (i === 0 ? 1 : 0.55)) break
      const kind = list[Math.floor(r() * list.length)]
      const f = makeMark(kind, r, Math.max(0.2, S.patternSize), nM, hu)
      if (!f) continue
      const sign = cols[Math.floor(r() * cols.length)] === 'white' ? 1 : -1
      // the flanks: alike, the left one a bit moved; sometimes a mark on one flank only
      const one = r() < S.sideDiffer * 0.5
      const which = r() < 0.5
      const j = S.sideDiffer * 0.06
      marks.push({ sign, f, flanks: one ? [which, !which] : [true, true], shift: [[0, 0], [R(-j, j), R(-j, j) * hu]] })
    }
  }
  // 3) small body changes
  const shade = R(-1, 1) * S.shadeVary
  const tailShift = R(-1, 1) * S.tailVary
  // (drawn last, so the marks above stay the same for a seed)
  const hue = R(-1, 1) * S.hueVary
  const sat = 1 + R(-1, 1) * S.satVary
  const size = 1 + R(-1, 1) * S.sizeVary
  const tailLen = 1 + R(-1, 1) * S.tailLenVary
  const mark = new Float32Array(N * N * 2), white = new Float32Array(N * N * 2), dark = new Float32Array(N * N * 2)
  for (let fl = 0; fl < 2; fl++)
    for (let iv = 0; iv < N; iv++)
      for (let iu = 0; iu < N; iu++) {
        const u = iu / (N - 1), v = iv / (N - 1)
        const x = u, y = (v - 0.5) * hu
        const k = (fl * N + iv) * N + iu
        const o = fl * 5.3 * S.sideDiffer // the flanks wobble a bit differently
        white[k] = biasW + S.markWarp * nW(u * fq + o, v * fq * hu * 2)
        dark[k] = biasD + S.markWarp * nD(u * fq + o, v * fq * hu * 2)
        let m = 0
        for (const mk of marks) {
          if (!mk.flanks[fl]) continue
          const s = mk.f(x - mk.shift[fl][0], y - mk.shift[fl][1])
          if (s > Math.abs(m)) m = s * mk.sign
        }
        mark[k] = m
      }
  const at = (u: number, v: number, flank: number) => {
    const iu = Math.min(N - 1, Math.max(0, Math.round(u * (N - 1))))
    const iv = Math.min(N - 1, Math.max(0, Math.round(v * (N - 1))))
    return (flank * N + iv) * N + iu
  }
  return { shade, tailShift, hue, sat, size, tailLen, at, mark, white, dark }
}
