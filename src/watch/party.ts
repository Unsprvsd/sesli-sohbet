// WATCH PARTY — the rules (no React, no network: tools/test-party.mjs runs them).
// Everyone opens the same page in their own browser tab; the extension (extension/) drives the
// video there. Only small messages travel (lobby action 'watch'):
//   state = the shared truth: link, position, playing / paused, "waiting for someone"
//   me    = how my own video is doing (every 2 s, and at once when it changes)
// Like the music bot: every change gets the next version `v`, the higher one wins, and a
// position means "here when the message arrived" (PC clocks are never compared).
// Loading: when someone's video stalls, everybody waits for them, but not forever.

/** off = tab not open, load = loading, ready, click = the browser wants a click first,
 *  other = a different video is showing (an ad, another version) */
export type Health = 'off' | 'load' | 'ready' | 'click' | 'other'
export type Did = 'start' | 'play' | 'pause' | 'seek' | 'wait' | 'go' | 'stop'
export type PartyState = {
  room: string
  v: number
  by: string
  did: Did
  /** '' = no party */
  url: string
  title: string
  /** length in seconds, 0 = not known yet */
  dur: number
  pos: number
  playing: boolean
  /** held for a moment: someone is loading */
  wait: boolean
  /** who we wait for (user ids) */
  who: string[]
}
export type PartyMsg = { t: 'state'; s: PartyState } | { t: 'me'; room: string; v: number; h: Health }

const HEALTH: Health[] = ['off', 'load', 'ready', 'click', 'other']
const DID: Did[] = ['start', 'play', 'pause', 'seek', 'wait', 'go', 'stop']
/** a stall shorter than this (ms) stops nobody */
const STALL_MS = 700
/** wait at most this long for someone loading / someone with an ad (ms) */
const MAX_WAIT_MS = 12_000
const MAX_AD_MS = 60_000
/** someone we have not heard from for this long (ms) is gone */
const LOST_MS = 8_000
const RESEND_MS = 4_000
/** not the leader: act this much later (ms), only if the leader did not */
const BACKUP_MS = 3_000
/** a room must be empty this long (ms) before its party is forgotten */
const EMPTY_MS = 20_000
/** further off than this (s): take the leader's position */
const CLOCK_OFF_S = 0.3
/** a "film" shorter than this (s) may be an ad: a longer video replaces it */
const MAYBE_AD_S = 120
/** two lengths this close (s) are the same video */
const SAME_DUR_S = 5

const num = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && v >= lo && v <= hi
const str = (v: unknown, n: number): v is string => typeof v === 'string' && v.length <= n

/** a link we may open: a normal web page, nothing else (no javascript:, file:, ...) */
export function cleanLink(text: string): string | null {
  const raw = text.trim()
  if (!raw || raw.length > 2000) return null
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`)
    if ((u.protocol !== 'https:' && u.protocol !== 'http:') || u.username || u.password) return null
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return null
    if (/(^|\.)netflix\.com$/.test(u.hostname)) u.search = '' // only tracking ids
    return u.href.length <= 2000 ? u.href : null
  } catch {
    return null
  }
}

/** the same page (tracking bits in the address do not matter) */
export function sameLink(a: string, b: string): boolean {
  try {
    const key = (s: string) => {
      const u = new URL(s)
      return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}?${u.searchParams.get('v') ?? ''}`
    }
    return key(a) === key(b)
  } catch {
    return false
  }
}

export function isPartyMsg(m: unknown): m is PartyMsg {
  const x = m as Record<string, unknown> | null
  if (!x || typeof x !== 'object') return false
  if (x.t === 'me') return str(x.room, 80) && Number.isInteger(x.v) && HEALTH.includes(x.h as Health)
  if (x.t !== 'state' || !x.s || typeof x.s !== 'object') return false
  const s = x.s as Record<string, unknown>
  return (
    str(s.room, 80) &&
    Number.isSafeInteger(s.v) &&
    num(s.v, 0, 1e9) &&
    str(s.by, 128) &&
    DID.includes(s.did as Did) &&
    str(s.url, 2000) &&
    (s.url === '' || cleanLink(s.url) !== null) &&
    str(s.title, 200) &&
    num(s.dur, 0, 200_000) &&
    num(s.pos, 0, 200_000) &&
    typeof s.playing === 'boolean' &&
    typeof s.wait === 'boolean' &&
    Array.isArray(s.who) &&
    s.who.length <= 30 &&
    s.who.every((w) => str(w, 128))
  )
}

type Member = { h: Health; v: number; at: number; since: number; late: boolean }
type Held = { s: PartyState; at: number }

export class Party {
  me: string
  send: (m: PartyMsg) => void
  room: string | null = null
  /** user ids in my voice room (me too) */
  inRoom: string[] = []
  held = new Map<string, Held>()
  members = new Map<string, Member>()
  private emptySince = new Map<string, number>()
  private lastState = 0
  private lastMe = 0
  private mine: { h: Health; v: number } = { h: 'off', v: 0 }

  constructor(me: string, send: (m: PartyMsg) => void) {
    this.me = me
    this.send = send
  }

  setRoom(room: string | null) {
    if (room === this.room) return
    this.room = room
    this.members.clear()
    this.mine = { h: 'off', v: 0 }
  }

  state(room = this.room): PartyState | null {
    const s = room ? this.held.get(room)?.s : undefined
    return s?.url ? s : null
  }

  pos(now: number, room = this.room): number {
    const h = room ? this.held.get(room) : undefined
    if (!h) return 0
    const p = h.s.playing && !h.s.wait ? h.s.pos + (now - h.at) / 1000 : h.s.pos
    return h.s.dur ? Math.min(p, h.s.dur) : p
  }

  private keep(s: PartyState, now: number) {
    const old = this.held.get(s.room)?.s
    this.held.set(s.room, { s, at: now })
    // another video: nobody has loaded it yet
    if (s.room === this.room && old?.url !== s.url) this.members.clear()
    // we go on without whoever still loads: every screen must remember that, or the next one waits again
    if (s.room === this.room && s.did === 'go' && old?.v !== s.v) for (const m of this.members.values()) if (m.h !== 'ready') m.late = true
  }

  private change(now: number, part: Partial<PartyState> & { did: Did }) {
    if (!this.room) return
    const cur = this.held.get(this.room)?.s
    const base: PartyState = cur ?? { room: this.room, v: 0, by: '', did: 'stop', url: '', title: '', dur: 0, pos: 0, playing: false, wait: false, who: [] }
    const s: PartyState = { ...base, pos: this.pos(now), who: [], ...part, room: this.room, v: base.v + 1, by: this.me }
    this.keep(s, now)
    this.lastState = now
    this.send({ t: 'state', s })
  }

  start(url: string, title: string, now: number) {
    this.change(now, { did: 'start', url, title: title.slice(0, 200), dur: 0, pos: 0, playing: false, wait: false })
  }

  stop(now: number) {
    if (this.state()) this.change(now, { did: 'stop', url: '', title: '', dur: 0, pos: 0, playing: false, wait: false })
  }

  /** somebody (me) pressed play / pause or jumped */
  act(a: { playing?: boolean; pos?: number; jump?: boolean }, now: number) {
    const s = this.state()
    if (!s) return
    const playing = a.playing ?? s.playing
    const pos = Math.max(0, Math.min(a.pos ?? this.pos(now), s.dur || 200_000))
    if (a.jump) this.change(now, { did: 'seek', pos, playing, wait: playing }) // all load the new place, then go together
    else if (playing !== s.playing) this.change(now, { did: playing ? 'play' : 'pause', pos, playing, wait: false })
  }

  /** my own video, from the extension. The first one who sees the film tells its length + place. */
  myVideo(r: { h: Health; v: number; t: number; dur: number }, now: number) {
    const s = this.state()
    if (s && r.dur > 0 && r.h !== 'off' && (s.dur === 0 || (s.dur < MAYBE_AD_S && r.dur > s.dur + SAME_DUR_S))) {
      this.change(now, { did: 'start', dur: r.dur, pos: Math.min(r.t, r.dur), playing: false, wait: false })
    }
    this.setMine(r.h, r.v, now)
  }

  private setMine(h: Health, v: number, now: number) {
    const changed = h !== this.mine.h || v !== this.mine.v
    this.mine = { h, v }
    if (!this.room) return
    this.note(this.me, h, v, now)
    if (changed || now - this.lastMe > 2000) {
      this.lastMe = now
      this.send({ t: 'me', room: this.room, v, h })
    }
  }

  private note(id: string, h: Health, v: number, now: number) {
    if (h === 'off') {
      this.members.delete(id)
      return
    }
    const m = this.members.get(id)
    if (!m) this.members.set(id, { h, v, at: now, since: now, late: h !== 'ready' }) // a newcomer stops nobody
    else {
      if (m.h !== h) m.since = now
      m.h = h
      m.v = v
      m.at = now
      if (h === 'ready') m.late = false
    }
  }

  receive(msg: PartyMsg, from: string, now: number) {
    if (msg.t === 'me') {
      if (msg.room === this.room) this.note(from, msg.h, msg.v, now)
      return
    }
    const s = msg.s
    const h = this.held.get(s.room)
    if (s.room === this.room) this.lastState = now
    if (!h || s.v > h.s.v || (s.v === h.s.v && s.by > h.s.by)) this.keep(s, now)
    else if (s.v === h.s.v && s.by === h.s.by && Math.abs(this.pos(now, s.room) - s.pos) > CLOCK_OFF_S) this.keep(s, now)
  }

  /** what keeps us from playing: people still loading (or with an ad) */
  private busy(s: PartyState, now: number, stallMs: number): string[] {
    const out: string[] = []
    for (const [id, m] of this.members) {
      if (m.late || m.h === 'click') continue
      const behind = s.wait && m.v < s.v && m.h === 'ready' // has not seen the jump yet
      if (behind || ((m.h === 'load' || m.h === 'other') && now - m.since >= stallMs)) out.push(id)
    }
    return out.sort()
  }

  /** about once a second (more often is fine). `online` = room of every user online */
  tick(now: number, online: (string | null)[]) {
    for (const room of [...this.held.keys()]) {
      if (online.includes(room)) this.emptySince.delete(room)
      else if (!this.emptySince.has(room)) this.emptySince.set(room, now)
      else if (now - this.emptySince.get(room)! > EMPTY_MS) {
        this.held.delete(room)
        this.emptySince.delete(room)
      }
    }
    if (!this.room) return
    if (now - this.lastMe > 2000 && this.mine.h !== 'off') this.setMine(this.mine.h, this.mine.v, now)
    for (const [id, m] of this.members) if (now - m.at > LOST_MS || !this.inRoom.includes(id)) this.members.delete(id)

    const h = this.held.get(this.room)
    if (!h) return
    const s = h.s
    const lead = [...this.inRoom].sort()[0] === this.me
    const grace = lead ? 0 : BACKUP_MS
    if (s.url && s.playing) {
      if (!s.wait) {
        const who = this.busy(s, now, STALL_MS + grace)
        if (who.length && !(s.dur && this.pos(now) >= s.dur - 2)) this.change(now, { did: 'wait', wait: true, who })
      } else {
        const waited = now - h.at - grace
        const who = this.busy(s, now, 0)
        const ad = who.some((id) => this.members.get(id)?.h === 'other')
        if (waited > 250 && (!who.length || waited > (ad ? MAX_AD_MS : MAX_WAIT_MS))) {
          this.change(now, { did: 'go', wait: false }) // whoever still loads catches up later (see keep)
        }
      }
    }
    // newcomers get the state from this
    if (now - this.lastState > RESEND_MS + grace * 2) {
      this.lastState = now
      const cur = this.held.get(this.room)!
      const pos = this.pos(now)
      this.send({ t: 'state', s: { ...cur.s, pos } })
    }
  }
}
