// SEAT ORDER at a game table.
// Everyone shares ONE circular order (sorted by lobby user id, which every browser
// knows), like people sitting around a real table. Each person sees it turned so the
// row starts with the player right AFTER them and ends with the player right BEFORE
// them; they themselves sit at the bottom (their hand).
// The long arrow over the row: direction 1 = left -> right = the shared order.
//   ... -> last in my row -> ME -> first in my row -> ...
// Direction -1 (after a reverse card) is the same circle the other way round.
// (When the real game starts, the seat list is fixed in the game state, so a player
// who reconnects with a new id keeps their seat.)

export type Seat = { id: string; name: string }

/** the shared order: the same in every browser */
export const tableOrder = (seats: Seat[]): Seat[] =>
  [...seats].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))

/** my row over the table: the players after me first, the one before me last (me not in it) */
export function viewFrom(seats: Seat[], myId: string): Seat[] {
  const all = tableOrder(seats)
  const i = all.findIndex((s) => s.id === myId)
  if (i < 0) return all
  return [...all.slice(i + 1), ...all.slice(0, i)]
}

/** who plays after `id` (dir 1 = the shared order, -1 = the other way) */
export function nextAfter(seats: Seat[], id: string, dir: 1 | -1): string {
  const all = tableOrder(seats)
  const i = all.findIndex((s) => s.id === id)
  if (i < 0 || all.length === 0) return id
  return all[(i + dir + all.length) % all.length].id
}
