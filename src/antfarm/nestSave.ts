// THE NEST'S PROGRESS, kept in this browser (localStorage, per server): what is dug, the water, every ant,
// the queen, the eggs, the food. startAntNest() (ascii/scenes/antnest.ts) writes and reads it.
// Walks and poses are not kept: after a reload every ant stands where it was and plans its next walk; what it
// carries stays in its jaws.

export type SavedAnt = {
  id?: number // the same ant on every screen
  act?: string // what it does now (only for the others' screens): g groom, d dig, t talk, f fight
  x: number; y: number; up: [number, number] // place on the wall + the side of the wall
  dir: 1 | -1
  rh?: number
  /** what it is: letters, see ANT_FLAGS */
  is: string
  grow: number
  growT?: number
}
/** one letter per yes / no thing of an ant */
export const ANT_FLAGS = { d: 'digger', f: 'forager', n: 'nurse', x: 'flex', b: 'baby', e: 'fed', g: 'egg', o: 'food', c: 'carry', w: 'wasBaby', a: 'ate', r: 'red' } as const

export type NestSave = {
  v: 1
  w: number; h: number // size of the nest (px): it stays the same when the window changes
  cw: number; cols: number; rows: number
  open: string; water: string // one bit per cell, base64
  ants: SavedAnt[]
  /** plain numbers / small objects of the dig world */
  tw: Record<string, unknown>
}

export function packBits(a: Uint8Array): string {
  let s = ''
  for (let i = 0; i < a.length; i += 8) {
    let b = 0
    for (let k = 0; k < 8; k++) if (a[i + k]) b |= 1 << k
    s += String.fromCharCode(b)
  }
  return btoa(s)
}
export function unpackBits(s: string, n: number): Uint8Array | null {
  const b = atob(s)
  if (b.length !== Math.ceil(n / 8)) return null
  const out = new Uint8Array(n)
  for (let i = 0; i < n; i++) out[i] = (b.charCodeAt(i >> 3) >> (i & 7)) & 1
  return out
}

/** what changed since the last one, for the screens that watch (the nest itself runs in the admin's browser) */
export type NestDelta = {
  o: number[] // newly dug cells
  w: number[] // cells where water came or went
  a: SavedAnt[] // every ant
  tw?: Record<string, unknown> // food, eggs, queen ... if something changed
}

/** what the farm view keeps with it: when this nest began, which food was already put down */
export type FarmProgress = { nest: NestSave; born: number; eggDone: boolean; eggDone2?: boolean; fed: string[] }

const keyOf = (srv: string) => `sesli-sohbet:nest:${srv}`

export function loadProgress(srv: string): FarmProgress | null {
  try {
    const p = JSON.parse(localStorage.getItem(keyOf(srv)) || 'null') as FarmProgress | null
    const n = p?.nest
    const ok = !!n && n.v === 1 && n.w > 0 && n.h > 0 && n.cw > 0 && n.cols > 1 && n.rows > 1 && Array.isArray(n.ants) && !!n.tw && Array.isArray(p!.fed)
    return ok ? p : null
  } catch {
    return null
  }
}
export function storeProgress(srv: string, p: FarmProgress) {
  try {
    localStorage.setItem(keyOf(srv), JSON.stringify(p))
  } catch {
    /* storage blocked or full: the nest lives only in this visit */
  }
}
