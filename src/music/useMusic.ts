// MUSIC BOT — one shared queue per voice room, no server.
// Everyone in the lobby keeps the state of every room (so the sidebar can show what plays),
// only the people IN the room hear it.
//
// State: the queue (queue[0] = the song now), the position in it and play / pause.
// Every change (add, skip, remove, pause) gets the next version number `v` and goes to
// everyone (lobby action 'music'); the higher `v` wins (same v, different content: the
// bigger `by` wins, so all screens agree).
// Time: a position is "pos seconds when I got the message" (no clocks compared between PCs).
// The room's leader (smallest user id in the room, open tab first) sends the state again
// every few seconds: newcomers get it, and anyone more than 1.5 s off jumps back in step.
// A song ends by the clock (pos > length) on every screen at once: all move on alike.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { VIDEO_ID, type Song } from './search'

export type QSong = Song & { uid: string; by: string }
export type MusicState = {
  room: string
  v: number
  by: string
  queue: QSong[]
  pos: number
  playing: boolean
  /** why the last song was skipped by the player (e.g. its owner blocks other sites); shown to all */
  note?: string
}
export type MusicMsg = { t: 'state'; s: MusicState }
export type MusicListener = (msg: MusicMsg, fromUserId: string) => void

export const MAX_QUEUE = 50
/** the leader resends the state this often (ms) */
const RESEND_MS = 4000
/** further off than this (s): jump to the shared position */
export const DRIFT_S = 1.5
/** a song picked / skipped to by hand starts after this shared loading time (s): the position
 *  starts below 0, so everyone loads it first and then all start together (no stutter) */
export const PREP_S = 3

const str = (v: unknown, n: number) => typeof v === 'string' && v.length <= n
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

export function isMusicMsg(m: unknown): m is MusicMsg {
  const x = m as { t?: unknown; s?: Record<string, unknown> }
  if (!x || x.t !== 'state' || !x.s || typeof x.s !== 'object') return false
  const s = x.s
  return (
    str(s.room, 80) &&
    Number.isInteger(s.v) &&
    (s.v as number) >= 0 &&
    str(s.by, 128) &&
    num(s.pos) &&
    (s.pos as number) >= -10 &&
    (s.pos as number) < 86400 &&
    typeof s.playing === 'boolean' &&
    (s.note === undefined || str(s.note, 200)) &&
    Array.isArray(s.queue) &&
    s.queue.length <= MAX_QUEUE &&
    s.queue.every(
      (q: Record<string, unknown>) =>
        q &&
        str(q.uid, 40) &&
        typeof q.id === 'string' &&
        VIDEO_ID.test(q.id) &&
        str(q.title, 200) &&
        str(q.author, 100) &&
        str(q.by, 40) &&
        num(q.secs) &&
        (q.secs as number) > 0 &&
        (q.secs as number) < 86400,
    )
  )
}

type Held = { s: MusicState; at: number }

type Args = {
  selfId: string
  myName: string
  myRoom: string | null
  /** everyone online: lobby id, voice room, background tab */
  users: { id: string; voiceRoom: string | null; away?: boolean }[]
  send: (msg: MusicMsg) => void
  listen: (fn: MusicListener) => () => void
}

const sameQueue = (a: MusicState, b: MusicState) => a.queue.length === b.queue.length && a.queue.every((q, i) => q.uid === b.queue[i].uid)

const newUid = () => Math.random().toString(36).slice(2, 12)

export function useMusic({ selfId, myName, myRoom, users, send, listen }: Args) {
  const held = useRef(new Map<string, Held>())
  const [, setTick] = useState(0)
  const redraw = useCallback(() => setTick((t) => t + 1), [])
  const live = useRef({ selfId, myName, users })
  live.current = { selfId, myName, users }

  /** where the song of this state is now (s) */
  const posOf = useCallback((h: Held, now = performance.now()) => (h.s.playing ? h.s.pos + (now - h.at) / 1000 : h.s.pos), [])

  const leaderOf = useCallback((room: string) => {
    const inRoom = live.current.users.filter((u) => u.voiceRoom === room)
    const open = inRoom.filter((u) => !u.away)
    return (open.length ? open : inRoom).map((u) => u.id).sort()[0] ?? ''
  }, [])

  const keep = useCallback(
    (s: MusicState) => {
      held.current.set(s.room, { s, at: performance.now() })
      redraw()
    },
    [redraw],
  )

  // messages from the others
  useEffect(
    () =>
      listen((msg) => {
        const s = msg.s
        const mine = held.current.get(s.room)
        if (!mine || s.v > mine.s.v) return keep(s)
        if (s.v < mine.s.v) return
        if (sameQueue(s, mine.s)) {
          // same songs: only fix the position / play state when it is off
          if (s.playing !== mine.s.playing || Math.abs(posOf(mine) - s.pos) > DRIFT_S) keep(s)
        } else if (s.by > mine.s.by) keep(s)
      }),
    [listen, keep, posOf],
  )

  /** change my room's state and tell everyone */
  const change = useCallback(
    (fn: (s: MusicState, pos: number) => Omit<MusicState, 'v' | 'by' | 'room'> | null) => {
      if (!myRoom) return
      const h = held.current.get(myRoom)
      const cur: MusicState = h?.s ?? { room: myRoom, v: 0, by: '', queue: [], pos: 0, playing: true }
      const next = fn(cur, h ? posOf(h) : 0)
      if (!next) return
      const s: MusicState = { ...next, room: myRoom, v: cur.v + 1, by: live.current.selfId }
      keep(s)
      send({ t: 'state', s })
    },
    [myRoom, keep, send, posOf],
  )

  const add = useCallback(
    (song: Song) =>
      change((s, pos) => {
        if (s.queue.length >= MAX_QUEUE) return null
        const q: QSong = { ...song, uid: newUid(), by: live.current.myName.slice(0, 40) }
        return s.queue.length ? { queue: [...s.queue, q], pos, playing: s.playing } : { queue: [q], pos: -PREP_S, playing: true }
      }),
    [change],
  )
  const skip = useCallback(() => change((s) => (s.queue.length ? { queue: s.queue.slice(1), pos: -PREP_S, playing: true } : null)), [change])
  const remove = useCallback(
    (uid: string) =>
      change((s, pos) => {
        if (s.queue[0]?.uid === uid) return { queue: s.queue.slice(1), pos: -PREP_S, playing: true }
        if (!s.queue.some((q) => q.uid === uid)) return null
        return { queue: s.queue.filter((q) => q.uid !== uid), pos, playing: s.playing }
      }),
    [change],
  )
  const setPlaying = useCallback(
    (playing: boolean) => change((s, pos) => (s.queue.length && s.playing !== playing ? { queue: s.queue, pos, playing } : null)),
    [change],
  )
  /** the song could not be played (e.g. its owner blocks embedding): skip it for everyone */
  const failed = useCallback(
    (uid: string, why: string) =>
      change((s) => {
        const song = s.queue[0]
        if (song?.uid !== uid) return null
        return { queue: s.queue.slice(1), pos: -PREP_S, playing: true, note: `"${song.title.slice(0, 80)}" ${why}, skipped` }
      }),
    [change],
  )

  // the clock: songs end by time (every screen alike), empty rooms forget their music,
  // the leader resends my room's state
  const roomsKey = useMemo(
    () =>
      users
        .map((u) => `${u.id}:${u.voiceRoom ?? ''}:${u.away ? 1 : 0}`)
        .sort()
        .join(','),
    [users],
  )
  useEffect(() => {
    const t = window.setInterval(() => {
      const now = performance.now()
      let changed = false
      for (const [room, h] of held.current) {
        if (!live.current.users.some((u) => u.voiceRoom === room)) {
          held.current.delete(room)
          changed = true
          continue
        }
        const cur = h.s.queue[0]
        if (cur && h.s.playing && posOf(h, now) > cur.secs + 0.5) {
          // ended: the same step on every screen (not sent; the leader's resend confirms it)
          const over = posOf(h, now) - cur.secs
          // by '' loses every tie, so a real change made at the same moment wins
          held.current.set(room, { s: { ...h.s, v: h.s.v + 1, by: '', queue: h.s.queue.slice(1), pos: Math.min(over, 2) }, at: now })
          changed = true
        }
      }
      if (changed) redraw()
    }, 500)
    return () => window.clearInterval(t)
  }, [posOf, redraw])
  useEffect(() => {
    if (!myRoom) return
    const t = window.setInterval(() => {
      const h = held.current.get(myRoom)
      if (!h || leaderOf(myRoom) !== live.current.selfId) return
      send({ t: 'state', s: { ...h.s, pos: posOf(h) } })
    }, RESEND_MS)
    return () => window.clearInterval(t)
  }, [myRoom, roomsKey, send, leaderOf, posOf])

  /** the state of a room + where its song is now */
  const stateOf = useCallback(
    (room: string | null) => {
      const h = room ? held.current.get(room) : undefined
      return h ? { s: h.s, pos: () => posOf(h) } : null
    },
    [posOf],
  )

  return { stateOf, add, skip, remove, setPlaying, failed }
}
