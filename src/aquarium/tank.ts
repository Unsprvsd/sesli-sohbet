// The shared aquarium "tank": a list of fish. The admin's browser is the only
// source of truth. The tank is signed with the admin key (like the server
// config), so nobody else can change it.

import { signText, verifyText } from '../server'

export type FishKind = 'rainbow' | 'angel' | 'clown'

export type TankFish = {
  id: string
  kind: FishKind
  name: string
  bornAt: number
  feeds: number
  lastFedAt: number
  /** who bought it */
  buyer: string
}

export type Tank = {
  fish: TankFish[]
  /** decor seed (decorSeed.ts): 0 / missing = the standard tank. Only the admin's browser
   *  changes it (anyone can ask, for LOOK_PRICE points). */
  seed?: number
  /** name of who picked the seed last */
  seedBy?: string
  /** time of the last change, newer wins */
  ts: number
}

/** body = JSON of Tank, sig = base64 signature of body. */
export type SignedTank = { body: string; sig: string }

export const MAX_FISH = 12
export const MAX_FISH_NAME = 20
/** highest decor seed ("new" picks 1..9999) */
export const MAX_SEED = 999_999
/** points to change the tank's look (decor seed) */
export const LOOK_PRICE = 10

/** Price of the next fish: 15 x (fish in the tank + 1). */
export const fishPrice = (tank: Tank) => 15 * (tank.fish.length + 1)

const KINDS:FishKind[] = ['rainbow', 'angel', 'clown']

export const emptyTank = (): Tank => ({ fish: [], ts: 0 })

/** The key of this kind in the fish v2 sheets (KINDS in fish2.ts). */
export const sheetKind = (k: FishKind) => `${k}-video`

/** A fish goes from full to empty in one hour after the last feeding. */
export const HUNGER_MS = 60 * 60 * 1000

/** 1 = full, 0 = empty */
export function fullness(f: { lastFedAt: number }, now: number): number {
  return Math.max(0, Math.min(1, 1 - (now - f.lastFedAt) / HUNGER_MS))
}

export function moodOf(full: number): 'full' | 'ok' | 'hungry' | 'sad' {
  if (full >= 0.75) return 'full'
  if (full >= 0.25) return 'ok'
  return full > 0 ? 'hungry' : 'sad'
}

/** A fish needs 3 days (or 15 meals, or a mix) to be fully grown. */
export const GROW_MS = 3 * 24 * 60 * 60 * 1000
export const GROW_FEEDS = 15

/** 0 = just born (baby), 1 = adult */
export function growth(f: { bornAt: number; feeds: number }, now: number): number {
  return Math.max(0, Math.min(1, (now - f.bornAt) / GROW_MS + f.feeds / GROW_FEEDS))
}

/** A baby is 40 % of the adult length. */
export const sizeOfGrowth = (g: number) => 0.4 + 0.6 * g

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** Strict check of a tank body. Returns null if anything looks wrong. */
export function parseTank(body: string): Tank | null {
  if (typeof body !== 'string' || body.length > 20_000) return null
  try {
    const t = JSON.parse(body) as Record<string, unknown>
    if (!t || typeof t !== 'object' || !num(t.ts)) return null
    if (!Array.isArray(t.fish) || t.fish.length > MAX_FISH) return null
    const ids = new Set<string>()
    const fish: TankFish[] = []
    for (const f of t.fish as Record<string, unknown>[]) {
      if (!f || typeof f !== 'object') return null
      if (typeof f.id !== 'string' || !f.id || f.id.length > 40 || ids.has(f.id)) return null
      if (!KINDS.includes(f.kind as FishKind)) return null
      if (typeof f.name !== 'string' || f.name.length > MAX_FISH_NAME) return null
      if (typeof f.buyer !== 'string' || f.buyer.length > 128) return null
      if (!num(f.bornAt) || !num(f.feeds) || !num(f.lastFedAt)) return null
      ids.add(f.id)
      fish.push({
        id: f.id,
        kind: f.kind as FishKind,
        name: f.name,
        bornAt: f.bornAt,
        feeds: f.feeds,
        lastFedAt: f.lastFedAt,
        buyer: f.buyer,
      })
    }
    const seed = Number.isInteger(t.seed) && (t.seed as number) >= 0 && (t.seed as number) <= MAX_SEED ? (t.seed as number) : 0
    const seedBy = typeof t.seedBy === 'string' && t.seedBy.length <= 128 ? t.seedBy : undefined
    return { fish, ts: t.ts, seed, seedBy }
  } catch {
    return null
  }
}

export async function signTank(key: CryptoKey, tank: Tank): Promise<SignedTank> {
  const body = JSON.stringify(tank)
  return { body, sig: await signText(key, body) }
}

/** Returns the tank if the shape is right and the admin's signature is valid. */
export async function verifyTank(signed: unknown, adminPublicKey: string): Promise<Tank | null> {
  if (!signed || typeof signed !== 'object') return null
  const { body, sig } = signed as SignedTank
  if (typeof body !== 'string' || typeof sig !== 'string') return null
  const tank = parseTank(body)
  if (!tank) return null
  return (await verifyText(adminPublicKey, body, sig)) ? tank : null
}

// --- storage (swappable later, e.g. for a database) ---------------------------

export type TankStore = {
  load(): Tank | null
  save(tank: Tank): void
}

/** Admin's own browser storage. */
export function adminLocalStore(srv: string): TankStore {
  const key = `sesli-sohbet:aqua:${srv}`
  return {
    load() {
      try {
        const raw = localStorage.getItem(key)
        return raw ? parseTank(raw) : null
      } catch {
        return null
      }
    },
    save(tank) {
      try {
        localStorage.setItem(key, JSON.stringify(tank))
      } catch {
        /* storage blocked: ignore */
      }
    },
  }
}
