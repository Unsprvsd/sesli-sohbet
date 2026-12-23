// AQUARIUM LAYOUT FROM A SEED — one number (the tank seed) makes the whole decor list:
// which objects, how many, where, how big, and each object's own shape seed.
// Seed 0 = "standard" = DECOR_ITEMS exactly (git tag aquarium-v1). Never change that.
// Other seeds follow the standard's recipe (zones), so every tank still looks like ours:
//   back   — a cluster of short plants in the middle (navy / green / red), red ones beside it
//   sides  — tall green plants near the left + right glass (the middle stays open for the fish)
//   middle — 1–2 big stones, small stones in front, maybe driftwood, maybe a sea anemone
//   corals — 0–3, mostly against one side glass, each its own shape type
//   front  — maybe a small plant, moss patches along the front, moss at the big stones' feet
// Knobs: DECOR.layout* (studio "aquarium decor" → folder "seed + layout").
// Plan: vault/Aquarium seed plan.md

import { DECOR, DECOR_ITEMS, TONES, type CoralStyle, type DecorItem, type DecorKind, type WoodStyle } from './decor'

/** the seed's stream of random numbers (exported: the reel maker draws it as a noise map) */
export function rng(seed: number) {
  let a = (seed * 2654435761) >>> 0 || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** how much room an object needs around it (u units, at its own depth) */
export const room = (it: DecorItem) =>
  it.kind === 'stone' ? it.size * 0.55
    : it.kind === 'moss' ? it.size * 0.4
      : it.kind === 'anemone' ? it.size * 0.25
        : it.kind === 'coral' ? it.size * 0.2
        : it.kind === 'wood' ? (it.wood === 'rise' ? 0.05 : it.size * 0.35)
          : 0.035 // plants: thin stems, can stand close

/** make the decor list for a tank seed (0 = standard) */
export function decorFor(seed: number): DecorItem[] {
  seed = Math.floor(Math.abs(seed))
  if (seed === 0) return DECOR_ITEMS
  const S = DECOR
  const r = rng(seed)
  const between = (a: number, b: number) => a + (b - a) * r()
  const chance = (p: number) => r() < p
  const count = (lo: number, hi: number, mul = 1) => Math.max(0, Math.round(between(lo, hi + 0.99) * mul - 0.49))
  const sz = (base: number) => base * (1 + (r() * 2 - 1) * S.layoutSizeVary)
  const out: DecorItem[] = []
  const free = (it: DecorItem) =>
    out.every((o) => {
      if (Math.abs(o.t - it.t) > 0.14) return true
      return Math.abs(o.u - it.u) > room(o) + room(it)
    })
  /** try a few random spots; keep the first that is free (or skip the object) */
  const place = (kind: DecorKind, size: number, uLo: number, uHi: number, tLo: number, tHi: number, extra: Partial<DecorItem> = {}) => {
    for (let i = 0; i < 12; i++) {
      const it: DecorItem = { kind, u: between(uLo, uHi), t: between(tLo, tHi), size, seed: 1 + Math.floor(r() * 99999), ...extra }
      if (free(it)) {
        out.push(it)
        return it
      }
    }
    return null
  }
  const open = S.layoutOpen // half width of the open water in the middle
  const plantMul = S.layoutPlants
  // one side is a bit richer than the other (like a real aquascape)
  const rich = chance(0.5) ? -1 : 1
  const side = (s: number, lo: number, hi: number) => (s < 0 ? [lo, hi] : [1 - hi, 1 - lo]) as [number, number]

  // back: a cluster of short plants in the middle
  const backKind: DecorKind = (['navy', 'navy', 'plant', 'red'] as DecorKind[])[Math.floor(r() * 4)]
  const nBack = count(2, 4, plantMul)
  const cu = between(0.4, 0.6)
  for (let i = 0; i < nBack; i++) place(backKind, sz(0.36), cu - 0.1, cu + 0.1, 0.88, 0.99)
  // short green plants either side of the cluster
  for (let i = count(1, 2, plantMul); i > 0; i--) place('plant', sz(0.32), 0.3, 0.7, 0.84, 0.94)
  // red plants a little further in, one per side (sometimes only one)
  for (const s of [-1, 1]) if (chance(s === rich ? 0.95 : 0.7)) place('red', sz(0.39), ...side(s, 0.2, 0.3), 0.68, 0.82)

  // sides: tall green plants near the glass
  for (const s of [-1, 1]) {
    const n = count(s === rich ? 2 : 1, s === rich ? 3 : 2, plantMul)
    for (let i = 0; i < n; i++) {
      const out01 = i / Math.max(1, n - 1) // 0 = outer (front, tallest) .. 1 = inner (further back)
      place('plant', sz(0.78 - 0.2 * out01), ...side(s, 0.02 + 0.1 * out01, 0.08 + 0.12 * out01), 0.32 + 0.3 * out01, 0.4 + 0.25 * out01)
    }
  }

  // middle: big stones left and right of the open water
  const bigStones: DecorItem[] = []
  for (const s of [-1, 1]) {
    if (s !== rich && !chance(0.8 * S.layoutStones)) continue
    const st = place('stone', sz(0.21), ...side(s, 0.18, Math.max(0.2, 0.5 - open)), 0.3, 0.45)
    if (st) bigStones.push(st)
  }
  // small stones in front
  for (let i = count(2, 4, S.layoutStones); i > 0; i--) place('stone', sz(0.1), 0.08, 0.92, 0.08, 0.18)

  // driftwood: its own shape from the seed (decor.ts woodFromSeed), in one of three styles
  if (chance(0.75)) {
    const x = r()
    const style: WoodStyle = x < 0.4 ? 'rise' : x < 0.75 ? 'lying' : 'arch'
    if (style === 'rise') place('wood', sz(0.4), 0.38, 0.62, 0.22, 0.3, { flip: chance(0.5), wood: style }) // low end near the middle
    else place('wood', sz(style === 'lying' ? 0.42 : 0.32), 0.3, 0.7, 0.12, 0.3, { flip: chance(0.5), wood: style }) // middle anywhere in front
  }
  // sea anemone next to a big stone
  if (chance(0.7) && bigStones.length) {
    const st = bigStones[Math.floor(r() * bigStones.length)]
    const dir = st.u < 0.5 ? 1 : -1
    place('anemone', sz(0.32), st.u + dir * 0.08, st.u + dir * 0.16, st.t - 0.18, st.t - 0.08)
  }
  // a small plant in the middle front
  if (chance(0.6 * Math.min(1, plantMul))) place('plant', sz(0.22), 0.4, 0.6, 0.15, 0.24)

  // moss: patches along the front, one at each big stone's foot
  for (let i = count(3, 5, S.layoutMoss); i > 0; i--) place('moss', sz(0.17), 0.04, 0.96, 0.03, 0.08)
  for (const st of bigStones) if (chance(0.8 * Math.min(1, S.layoutMoss))) place('moss', sz(0.12), st.u - 0.08, st.u + 0.08, st.t - 0.14, st.t - 0.08)

  // sprigs: short single plants (1–3 stems), alone or in small groups, from the front to the back;
  // some grow out between / at the edge of stones (they may stand close to a stone)
  // (added last, so the objects above stay where they were for every seed)
  const sprigKind = (): DecorKind => (r() < 0.75 ? 'plant' : r() < 0.6 ? 'red' : 'navy')
  const sprig = (kind: DecorKind, u: number, t: number) =>
    out.push({ kind, u: Math.min(0.98, Math.max(0.02, u)), t: Math.min(0.97, Math.max(0.03, t)), size: sz(0.15) * between(0.7, 1.3), seed: 1 + Math.floor(r() * 99999), stems: 1 + Math.floor(r() * 3) })
  const groups = count(3, 6, S.layoutSprigs)
  for (let k = 0; k < groups; k++) {
    const kind = sprigKind()
    const stones = out.filter((o) => o.kind === 'stone')
    let u: number, t: number
    if (stones.length && r() < 0.4) {
      // at a stone: just beside its edge, a little in front of it (or between two stones)
      const st = stones[Math.floor(r() * stones.length)]
      u = st.u + (r() < 0.5 ? -1 : 1) * room(st) * between(0.6, 1.05)
      t = st.t - between(0.01, 0.06)
    } else {
      u = between(0.04, 0.96)
      t = between(0.05, 0.9)
      // fewer in the open middle (only low ones there anyway)
      if (Math.abs(u - 0.5) < open && r() < 0.5) u = u < 0.5 ? u - open : u + open
    }
    const n = r() < 0.5 ? 1 : r() < 0.6 ? 2 : 3
    for (let i = 0; i < n; i++) sprig(kind, u + (i ? between(-0.035, 0.035) : 0), t + (i ? between(-0.04, 0.04) : 0))
  }

  // corals: mostly a group against one side glass, sometimes one more at the other side.
  // Own stream of random numbers (r2), so everything above stays where it was for every seed.
  const r2 = rng(seed * 31 + 77)
  const styles: CoralStyle[] = ['fan', 'bush', 'antler']
  const coral = (s: number, big: boolean) => {
    const size = (big ? 0.38 : 0.21) * (1 + (r2() * 2 - 1) * S.layoutSizeVary * 1.3)
    const kind = styles[Math.floor(r2() * 3)], own = 1 + Math.floor(r2() * 99999)
    for (let i = 0; i < 16; i++) {
      const a = big ? 0.05 + 0.13 * r2() : 0.05 + 0.25 * r2() // distance from the side glass
      const it: DecorItem = { kind: 'coral', u: s < 0 ? a : 1 - a, t: big ? 0.14 + 0.2 * r2() : 0.07 + 0.12 * r2(), size, seed: own, coral: kind }
      // moss + plants may touch it; stones, wood, the anemone and other corals not
      const ok = out.every((o) => o.kind === 'moss' || o.kind === 'plant' || o.kind === 'red' || o.kind === 'navy'
        || Math.abs(o.t - it.t) > 0.1 || Math.abs(o.u - it.u) > (room(o) + room(it)) * 0.9)
      if (!ok) continue
      out.push(it)
      return
    }
  }
  const cs = r2() < 0.5 ? -1 : 1
  const c1 = r2(), c2 = r2(), c3 = r2() // always drawn, so a knob change does not move the others
  if (c1 < 0.85 * S.layoutCorals) coral(cs, true)
  if (c2 < 0.6 * S.layoutCorals) coral(cs, false)
  if (c3 < 0.35 * S.layoutCorals) coral(-cs, c3 < 0.12)

  // draw order like the standard list: back first, front last
  out.sort((a, b) => b.t - a.t)
  // every plant its own tone around its family colour (from its own seed, so layouts stay the same)
  for (const it of out) if (it.kind === 'plant' || it.kind === 'red' || it.kind === 'navy') it.tone = it.seed % TONES
  seedOfList.set(out, seed)
  return out
}

// which tank seed made a list (the tank view needs it for the colours); unknown list = 0
const seedOfList = new WeakMap<DecorItem[], number>()
export const tankSeedOf = (items: DecorItem[]) => seedOfList.get(items) ?? 0

// remember the lists, so the tank view gets the SAME array every frame for a seed (its caches stay)
let knobKey = ''
const cache = new Map<number, DecorItem[]>()
/** decorFor(seed), but the same array every time (until a layout knob changes) */
export function decorForCached(seed: number): DecorItem[] {
  const S = DECOR
  const key = [S.layoutOpen, S.layoutPlants, S.layoutStones, S.layoutMoss, S.layoutCorals, S.layoutSizeVary, S.layoutSprigs].join(',')
  if (key !== knobKey) {
    knobKey = key
    cache.clear()
  }
  let list = cache.get(seed)
  if (!list) {
    if (cache.size > 20) cache.clear()
    list = decorFor(seed)
    cache.set(seed, list)
  }
  return list
}
/** the decor list for the studio's seed knob — tank view default */
export const currentDecor = () => decorForCached(DECOR.layoutSeed)
