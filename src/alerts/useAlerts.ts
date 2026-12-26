// ALERTS: everyone makes their own short sounds from a file; playing one costs points and
// the whole voice room hears it.
//
// 'play' (which sound, its name) goes to the people in my room. Who does not have the sound yet
// answers 'want' and gets the samples once (lobby action 'alertpcm'), then plays it.

import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_BYTES, RATE, idOf, playClip, secsOf, setClipVolume, stopClip, type Clip } from './clip'
import { deleteAlert, loadAlerts, saveAlert, type Alert } from './store'

/** points to play one for the room */
export const ALERT_PRICE = 2
export const MAX_ALERTS = 20
export const MAX_ALERT_NAME = 20
/** sounds of others kept until the page closes */
const KEEP = 30
/** a sound that arrives later than this after 'play' stays silent */
const LATE_MS = 10_000

export type AlertMsg = { t: 'play'; id: string; room: string; name: string } | { t: 'want'; id: string }
export type AlertListener = (msg: AlertMsg, fromUserId: string) => void
export type AlertDataListener = (id: string, bytes: Uint8Array, fromUserId: string) => void

const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v)
export function isAlertMsg(m: unknown): m is AlertMsg {
  if (!m || typeof m !== 'object') return false
  const x = m as Record<string, unknown>
  if (!isId(x.id)) return false
  if (x.t === 'want') return true
  return x.t === 'play' && typeof x.room === 'string' && x.room.length <= 80 && typeof x.name === 'string' && x.name.length <= MAX_ALERT_NAME
}

/** what plays in my room now */
export type AlertNote = { key: number; name: string; by: string }

type Args = {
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
  const { listen, listenData, myRoom, volume } = args

  // ---- my own sounds
  const [mine, setMine] = useState<Alert[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    loadAlerts().then(
      (l) => alive && setMine((now) => [...l, ...now.filter((a) => !l.some((b) => b.id === a.id))]),
      () => {}, // private mode: the sounds live only until the page closes
    )
    return () => {
      alive = false
    }
  }, [])
  const add = useCallback(async (name: string, clip: Clip) => {
    const a: Alert = { id: await idOf(clip), name: name.trim().slice(0, MAX_ALERT_NAME), clip, ts: Date.now() }
    setMine((l) => [...l.filter((x) => x.id !== a.id), a])
    setError('')
    saveAlert(a).catch(() => setError('could not be saved: gone when the page closes'))
  }, [])
  const remove = useCallback((id: string) => {
    setMine((l) => l.filter((x) => x.id !== id))
    deleteAlert(id).catch(() => {})
  }, [])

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

  /** sounds I know: played by me or got from others (newest last) */
  const known = useRef(new Map<string, Clip>())
  const remember = (id: string, clip: Clip) => {
    known.current.delete(id)
    known.current.set(id, clip)
    if (known.current.size > KEEP) known.current.delete(known.current.keys().next().value!)
  }
  /** asked for: sound id → who plays it */
  const waiting = useRef(new Map<string, { from: string; name: string; at: number }>())

  /** pay and play one of my sounds for the room */
  const play = (a: Alert) => {
    const { selfId, myRoom, users, points, addScore, send } = live.current
    if (!myRoom || !selfId || note || points < ALERT_PRICE) return
    addScore(-ALERT_PRICE)
    remember(a.id, a.clip)
    for (const u of users) if (u.id !== selfId && u.voiceRoom === myRoom) send({ t: 'play', id: a.id, room: myRoom, name: a.name }, u.id)
    sound(a.clip, a.name, users.find((u) => u.id === selfId)?.name ?? '')
  }

  useEffect(
    () =>
      listen((msg, from) => {
        const { myRoom, users, send, sendData } = live.current
        const clip = known.current.get(msg.id)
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
    [listen, sound],
  )
  useEffect(
    () =>
      listenData(async (id, bytes, from) => {
        const w = waiting.current.get(id)
        if (!w || w.from !== from) return // only what I asked for
        waiting.current.delete(id)
        if (!bytes.length || bytes.length % 2 || bytes.length > MAX_BYTES) return
        const room = live.current.myRoom
        const clip: Clip = new Int16Array(new Uint8Array(bytes).buffer) // a copy
        if ((await idOf(clip)) !== id) return
        remember(id, clip)
        if (performance.now() - w.at < LATE_MS && live.current.myRoom === room) sound(clip, w.name, live.current.users.find((u) => u.id === from)?.name ?? '')
      }),
    [listenData, sound],
  )

  return { mine, add, remove, play, note, error }
}

/** "1.4 s" */
export const secsText = (samples: number) => `${(samples / RATE).toFixed(1)} s`
