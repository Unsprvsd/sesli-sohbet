// Who REALLY came into my voice room? (for the join sound; no browser parts, so it can be tested)

export type Person = { id: string; name: string; voiceRoom: string | null }

/** right after I enter, the list of people may still be filling up: they were there before me */
const SETTLE_MS = 3000
/** someone who vanished (connection lost) and is back within this time did not "come in" */
const BACK_MS = 60000

export class Newcomers {
  private room: string | null = null
  private since = 0
  private here = new Set<string>()
  /** people whose connection was lost while they were in my room: name → when */
  private lost = new Map<string, number>()

  /** call on every change of the list (without me); true = someone new came in */
  update(room: string | null, others: Person[], now: number): boolean {
    const inRoom = new Set(room ? others.filter((u) => u.voiceRoom === room).map((u) => u.name) : [])
    if (room !== this.room) {
      this.room = room
      this.since = now
      this.here = inRoom
      this.lost.clear()
      return false
    }
    // still online but in no / another room = left on purpose; not online at all = connection lost
    const online = new Set(others.map((u) => u.name))
    for (const n of this.here) if (!inRoom.has(n) && !online.has(n)) this.lost.set(n, now)
    for (const n of online) if (!inRoom.has(n)) this.lost.delete(n)
    let came = false
    for (const n of inRoom) {
      if (this.here.has(n)) continue
      const gone = this.lost.get(n)
      this.lost.delete(n)
      if (now - this.since < SETTLE_MS) continue
      if (gone !== undefined && now - gone < BACK_MS) continue
      came = true
    }
    this.here = inRoom
    return came
  }
}
