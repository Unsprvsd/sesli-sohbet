// ALERTS: short sounds made from a file. The list belongs to the server: everybody sees every
// sound and can play it; playing costs points and the whole voice room hears it.
//
// The list: no server, so every member keeps all sounds. When two people meet they tell each other
// what they have ('list'); what I miss I ask for ('want'), one after the other, and get its
// samples (lobby action 'alertpcm').
// Playing: 'play' goes to the people in my room; who does not have the sound yet asks for it first.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { MAX_BYTES, RATE, idOf, playClip, secsOf, setClipVolume, stopClip, type Clip } from './clip'
import { loadAlerts, saveAlert, type Alert } from './store'

/** points to play one for the room */
export const ALERT_PRICE = 2
/** sounds in one server's list */
export const MAX_ALERTS = 30
export const MAX_ALERT_NAME = 20
/** notes about deleted sounds are kept too, up to this many entries in all */
const MAX_ENTRIES = 200
/** sounds that are not in the list (from an older version of the app), kept until the page closes */
const KEEP = 30
/** a sound that arrives later than this after 'play' stays silent */
const LATE_MS = 10_000
/** no answer to 'want' for this long: ask somebody else */
const ASK_MS = 12_000

type Entry = { id: string; name: string; by: string; ts: number; gone?: boolean }
export type AlertMsg = { t: 'play'; id: string; room: string; name: string } | { t: 'want'; id: string } | { t: 'list'; items: Entry[] }
export type AlertListener = (msg: AlertMsg, fromUserId: string) => void
export type AlertDataListener = (id: string, bytes: Uint8Array, fromUserId: string) => void

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v)
const isText = (v: unknown, max: number) => typeof v === 'string' && v.length <= max
const isEntry = (v: unknown) => {
  const e = v as Entry | null
  return !!e && typeof e === 'object' && isId(e.id) && isText(e.name, MAX_ALERT_NAME) && isText(e.by, 40) && Number.isSafeInteger(e.ts) && e.ts > 0 && (e.gone === undefined || typeof e.gone === 'boolean')
}
export function isAlertMsg(m: unknown): m is AlertMsg {
  if (!m || typeof m !== 'object') return false
  const x = m as Record<string, unknown>
  if (x.t === 'list') return Array.isArray(x.items) && x.items.length <= MAX_ENTRIES && x.items.every(isEntry)
  if (!isId(x.id)) return false
  if (x.t === 'want') return true
  return x.t === 'play' && isText(x.room, 80) && isText(x.name, MAX_ALERT_NAME)
}

/** what plays in my room now */
export type AlertNote = { key: number; name: string; by: string }

type Args = {
  srv: string
  /** my username */
  me: string
  selfId: string
  myRoom: string | null
  users: { id: string; name: string; voiceRoom: string | null }[]
  /** 0..1, 0 = sound off */
  volume: number
  points: number
  addScore: (delta: number) => void
  send: (msg: AlertMsg, to: string) => void
  sendData: (id: string, bytes: Uint8Array<ArrayBuffer>, to: string) => void
  listen: (fn: AlertListener) => () => void
  listenData: (fn: AlertDataListener) => () => void
}

export function useAlerts(args: Args) {
  const live = useRef(args)
  live.current = args
  const { srv, me, selfId, listen, listenData, myRoom, volume, users } = args

  // ---- the server's list
  const all = useRef(new Map<string, Alert>())
  const [version, setVersion] = useState(0)
  const changed = useCallback(() => setVersion((v) => v + 1), [])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const keep = useCallback(
    (a: Alert) => {
      all.current.set(a.id, a)
      changed()
      saveAlert(srv, a).catch(() => setError('could not be saved: gone when the page closes'))
    },
    [srv, changed],
  )
  useEffect(() => {
    let alive = true
    all.current = new Map()
    setLoaded(false)
    loadAlerts(srv, me)
      .catch(() => [] as Alert[]) // private mode: the sounds live only until the page closes
      .then((rows) => {
        if (!alive) return
        for (const a of rows) if (!(all.current.get(a.id)?.ts! >= a.ts)) all.current.set(a.id, a)
        setLoaded(true)
        changed()
      })
    return () => {
      alive = false
    }
  }, [srv, me, changed])
  const list = useMemo(
    () => [...all.current.values()].filter((a) => !a.gone).sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version],
  )

  /** tell people about these sounds (only what I can really give them) */
  const tell = useCallback((alerts: Iterable<Alert>, to: string[]) => {
    const items = [...alerts]
      .filter((a) => a.gone || a.clip)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, MAX_ENTRIES)
      .map(({ id, name, by, ts, gone }): Entry => ({ id, name, by, ts, ...(gone ? { gone } : {}) }))
    if (items.length) for (const id of to) live.current.send({ t: 'list', items }, id)
  }, [])
  const others = () => live.current.users.map((u) => u.id).filter((id) => id !== live.current.selfId)

  // somebody is new here (or I am): they get my list
  const told = useRef(new Set<string>())
  useEffect(() => {
    told.current = new Set()
  }, [selfId, srv])
  const ids = users.map((u) => u.id).join()
  useEffect(() => {
    if (!loaded || !selfId) return
    const now = others()
    const fresh = now.filter((id) => !told.current.has(id))
    told.current = new Set(now)
    tell(all.current.values(), fresh)
  }, [loaded, selfId, srv, ids, tell])

  const add = useCallback(
    async (name: string, clip: Clip) => {
      const id = await idOf(clip)
      const a: Alert = { id, name: name.trim().slice(0, MAX_ALERT_NAME), by: live.current.me, clip, ts: Math.max(Date.now(), (all.current.get(id)?.ts ?? 0) + 1) }
      setError('')
      keep(a)
      tell([a], others())
    },
    [keep, tell],
  )
  const remove = useCallback(
    (id: string) => {
      const old = all.current.get(id)
      if (!old) return
      const { clip: _clip, ...rest } = old
      const a: Alert = { ...rest, gone: true, ts: Math.max(Date.now(), old.ts + 1) }
      keep(a)
      tell([a], others())
    },
    [keep, tell],
  )

  // ---- what plays now
  const [note, setNote] = useState<AlertNote | null>(null)
  const timer = useRef(0)
  const sound = useCallback((clip: Clip, name: string, by: string) => {
    if (live.current.volume > 0) void playClip(clip, live.current.volume)
    setNote({ key: performance.now(), name, by })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNote(null), Math.max(1500, secsOf(clip) * 1000))
  }, [])
  useEffect(() => setClipVolume(volume), [volume])
  /** 'play' came, the sound is still on the way: sound id → who plays it */
  const waiting = useRef(new Map<string, { from: string; name: string; at: number }>())
  // out of the room (or into another one): silence
  useEffect(
    () => () => {
      stopClip()
      window.clearTimeout(timer.current)
      setNote(null)
      waiting.current.clear()
    },
    [myRoom],
  )

  // ---- getting the sounds I miss, one after the other
  /** sound id → people who have it */
  const sources = useRef(new Map<string, string[]>())
  const asked = useRef<{ id: string; timer: number } | null>(null)
  const askNext = useCallback(() => {
    if (asked.current) return
    for (const [id, from] of sources.current) {
      const a = all.current.get(id)
      const who = from.shift()
      if (!from.length) sources.current.delete(id)
      if (!a || a.gone || a.clip || !who) continue
      const next = () => {
        asked.current = null
        askNext()
      }
      asked.current = { id, timer: window.setTimeout(next, ASK_MS) }
      return live.current.send({ t: 'want', id }, who)
    }
  }, [])
  useEffect(
    () => () => {
      if (asked.current) window.clearTimeout(asked.current.timer)
      asked.current = null
      sources.current.clear()
    },
    [srv],
  )
  useEffect(() => {
    if (loaded) askNext()
  }, [loaded, version, askNext])

  /** sounds that are not in the list */
  const loose = useRef(new Map<string, Clip>())
  const clipOf = (id: string) => all.current.get(id)?.clip ?? loose.current.get(id)

  /** pay and play a sound for the room */
  const play = (a: Alert) => {
    const { selfId, myRoom, users, points, addScore, send } = live.current
    if (!myRoom || !selfId || note || !a.clip || points < ALERT_PRICE) return
    addScore(-ALERT_PRICE)
    for (const u of users) if (u.id !== selfId && u.voiceRoom === myRoom) send({ t: 'play', id: a.id, room: myRoom, name: a.name }, u.id)
    sound(a.clip, a.name, live.current.me)
  }

  useEffect(
    () =>
      listen((msg, from) => {
        const { myRoom, users, send, sendData } = live.current
        if (msg.t === 'list') {
          let news = false
          for (const { id, name, by, ts, gone } of msg.items) {
            const old = all.current.get(id)
            if (!old && all.current.size >= MAX_ENTRIES) continue
            if (!old || ts > old.ts) {
              const a: Alert = { id, name, by, ts, ...(gone ? { gone } : old?.clip ? { clip: old.clip } : {}) }
              // (one without its samples is saved when they arrive)
              if (a.gone || a.clip) keep(a)
              else all.current.set(id, a)
              news = true
            }
            if (!gone && !all.current.get(id)?.clip) {
              const have = sources.current.get(id) ?? []
              if (!have.includes(from)) sources.current.set(id, [...have, from])
              news = true
            }
          }
          if (news) changed()
          return
        }
        const clip = clipOf(msg.id)
        if (msg.t === 'want') {
          if (clip) sendData(msg.id, new Uint8Array(clip.buffer), from)
          return
        }
        const who = users.find((u) => u.id === from)
        if (!who || !myRoom || msg.room !== myRoom || who.voiceRoom !== myRoom) return
        if (clip) return sound(clip, msg.name, who.name)
        waiting.current.set(msg.id, { from, name: msg.name, at: performance.now() })
        send({ t: 'want', id: msg.id }, from)
      }),
    [listen, sound, keep, changed],
  )
  useEffect(
    () =>
      listenData(async (id, bytes) => {
        // only what I asked for (from whom does not matter: the id proves the content)
        const missing = () => {
          const a = all.current.get(id)
          return a && !a.gone && !a.clip ? a : null
        }
        if (!waiting.current.has(id) && !missing()) return
        if (!bytes.length || bytes.length % 2 || bytes.length > MAX_BYTES) return
        const clip: Clip = new Int16Array(new Uint8Array(bytes).buffer) // a copy
        if ((await idOf(clip)) !== id) return
        if (asked.current?.id === id) {
          window.clearTimeout(asked.current.timer)
          asked.current = null
        }
        const a = missing()
        if (a) keep({ ...a, clip })
        else if (!clipOf(id)) {
          loose.current.set(id, clip)
          if (loose.current.size > KEEP) loose.current.delete(loose.current.keys().next().value!)
        }
        // (leaving the room empties `waiting`)
        const w = waiting.current.get(id)
        waiting.current.delete(id)
        if (w && performance.now() - w.at < LATE_MS) sound(clip, w.name, live.current.users.find((u) => u.id === w.from)?.name ?? '')
      }),
    [listenData, sound, keep],
  )

  return { list, add, remove, play, note, error }
}

/** "1.4 s" */
export const secsText = (samples: number) => `${(samples / RATE).toFixed(1)} s`
