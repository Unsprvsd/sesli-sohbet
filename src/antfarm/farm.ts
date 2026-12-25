// The shared ANT FARM (environment). No server, no admin: its small state is sent through the lobby
// (action 'aqua', type 'farm') and every browser keeps the merge of everything it hears
// (localStorage). The nest itself is simulated in each browser (the ants' small moves are not synced).

export const QUEEN_PRICE = 10
export const FOOD_PRICE = 1
export const BOOST_PRICE = 5
export const BOOST_MS = 30_000
export const MAX_FOODS = 60

export type FarmFood = { id: string; x: number; at: number }
export type Farm = {
  made: number // time the farm was created (0 = no farm yet)
  queenAt: number // time the queen was bought (0 = empty farm)
  rivalAt?: number // time the second queen was bought: a red colony, the enemy of the first (older versions do not know it)
  boostUntil: number // the boost runs until this time
  foods: FarmFood[] // piles of food put on the ground (x = 0..1 along the ground)
}

export const EMPTY_FARM: Farm = { made: 0, queenAt: 0, boostUntil: 0, foods: [] }

const first = (a: number, b: number) => (a && b ? Math.min(a, b) : a || b)

/** everything two browsers know about, together (order does not matter) */
export function mergeFarm(a: Farm, b: Farm): Farm {
  const seen = new Set<string>()
  const foods: FarmFood[] = []
  for (const f of [...a.foods, ...b.foods]) if (!seen.has(f.id)) { seen.add(f.id); foods.push(f) }
  foods.sort((p, q) => p.at - q.at || (p.id < q.id ? -1 : 1))
  return {
    made: first(a.made, b.made),
    queenAt: first(a.queenAt, b.queenAt),
    rivalAt: first(a.rivalAt ?? 0, b.rivalAt ?? 0),
    boostUntil: Math.max(a.boostUntil, b.boostUntil),
    foods: foods.slice(-MAX_FOODS),
  }
}

export const sameFarm = (a: Farm, b: Farm) =>
  a.made === b.made && a.queenAt === b.queenAt && (a.rivalAt ?? 0) === (b.rivalAt ?? 0) && a.boostUntil === b.boostUntil && a.foods.length === b.foods.length && a.foods.every((f, i) => f.id === b.foods[i].id)

/** is this something a farm message may carry (also used to check what the network sends) */
export function isFarm(v: unknown): v is Farm {
  if (!v || typeof v !== 'object') return false
  const x = v as Record<string, unknown>
  const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
  return (
    num(x.made) && num(x.queenAt) && (x.rivalAt === undefined || num(x.rivalAt)) && num(x.boostUntil) && Array.isArray(x.foods) && x.foods.length <= MAX_FOODS &&
    x.foods.every((f: unknown) => {
      const y = f as Record<string, unknown>
      return !!y && typeof y.id === 'string' && y.id.length > 0 && y.id.length <= 40 && num(y.x) && (y.x as number) <= 1 && num(y.at)
    })
  )
}
