/** One row of a voice room's list: a kuki stands under their master, one step in. */
export type TreeRow<T> = {
  user: T
  depth: number
  /** the last kuki of this master (the line ends here) */
  last: boolean
  /** for every step further out: does its line go on past this row? */
  rails: boolean[]
}

/** Masters first, each followed by their kukis (who may have kukis of their own). The order stays
 *  as it was otherwise. A master who is not in this room, or two who own each other, = normal rows. */
export function kukiTree<T extends { name: string }>(members: T[], masterOf: (u: T) => string | undefined): TreeRow<T>[] {
  const rows: TreeRow<T>[] = [], placed = new Set<T>()
  const master = new Map(members.map((u) => [u, members.find((m) => m !== u && m.name === masterOf(u))]))
  const add = (user: T, depth: number, last: boolean, rails: boolean[]) => {
    placed.add(user)
    rows.push({ user, depth, last, rails })
    const mine = members.filter((u) => master.get(u) === user && !placed.has(u))
    mine.forEach((u, i) => add(u, depth + 1, i === mine.length - 1, depth ? [...rails, !last] : []))
  }
  for (const u of members) if (!master.get(u)) add(u, 0, true, [])
  for (const u of members) if (!placed.has(u)) add(u, 0, true, []) // (they own each other in a circle)
  return rows
}
