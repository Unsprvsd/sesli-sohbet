// Who REALLY came into / went out of my voice room? (for the join + leave sounds; no browser parts, so it can be tested)

export type Person = { id: string; name: string; voiceRoom: string | null }

/** right after I enter, the list of people may still be filling up: they were there before me */
const SETTLE_MS = 3000
/** someone who vanished (connection lost, tab closed) and is not back after this time has left */
const LOST_MS = 20000

export class Newcomers {
  private room: string | null = null
  private since = 0
  private here = new Set<string>()
  /** people who vanished while they were in my room: name → when */
  private lost = new Map<string, number>()

  /** call on every change of the list (without me), and now and then while I am in a room */
  update(room: string | null, others: Person[], now: number): { came: boolean; left: boolean } {
    const inRoom = new Set(room ? others.filter((u) => u.voiceRoom === room).map((u) => u.name) : [])
    if (room !== this.room) {
      this.room = room
      this.since = now
      this.here = inRoom
      this.lost.clear()
      return { came: false, left: false }
    }
    let came = false, left = false
    // still online but in no / another room = left on purpose; not online at all = maybe only a lost connection
    const online = new Set(others.map((u) => u.name))
    for (const n of this.here) {
      if (inRoom.has(n)) continue
      if (online.has(n)) left = true
      else this.lost.set(n, now)
    }
    for (const n of inRoom) {
      if (!this.here.has(n) && !this.lost.has(n) && now - this.since >= SETTLE_MS) came = true
      this.lost.delete(n) // back in time: no sound at all
    }
    for (const [n, at] of this.lost) {
      if (!online.has(n) && now - at < LOST_MS) continue
      this.lost.delete(n)
      left = true
    }
    this.here = inRoom
    return { came, left }
  }
}
