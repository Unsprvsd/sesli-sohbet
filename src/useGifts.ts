// GIFTS: give some of my points to someone online (click their name in the online list).
// No server: my browser takes the points off me at once and sends lobby message 'gift'
// again every few seconds until the receiver answers 'gift-ok'. The receiver adds the
// points ONCE per gift id (ids kept in localStorage) and answers every time. No answer
// within 30 s (they left / an old app version) = my points come back.
// Kept per server AND per name, so two tabs with two names don't mix their gifts.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { GullListener, GullMsg } from './lobby'

export const GIFT_CHIPS = [1, 5, 10, 20, 50]
const RESEND_MS = 3000
const GIVE_UP_MS = 30000
const NOTE_MS = 6000

type Pending = { id: string; to: string; toName: string; amount: number; at: number }
export type GiftNote = { id: string; text: string; tone: 'in' | 'out' | 'back'; until: number }

type Options = {
  srv: string
  /** my username (part of the storage keys) */
  me: string
  selfId: string
  nameOf: (uid: string) => string
  onGull: (fn: GullListener) => () => void
  sendGull: (msg: GullMsg) => void
  addScore: (delta: number) => void
}

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback
  } catch {
    return fallback
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage blocked */
  }
}

export function useGifts({ srv, me, selfId, nameOf, onGull, sendGull, addScore }: Options) {
  const outKey = `sesli-sohbet:gifts-out:${srv}:${me}`
  const inKey = `sesli-sohbet:gifts-in:${srv}:${me}`
  const live = useRef({ selfId, nameOf, sendGull, addScore })
  live.current = { selfId, nameOf, sendGull, addScore }

  // ---- notices (bottom right)
  const [notes, setNotes] = useState<GiftNote[]>([])
  const note = useCallback((text: string, tone: GiftNote['tone']) => {
    const id = Math.random().toString(36).slice(2, 9)
    setNotes((list) => [...list.slice(-3), { id, text, tone, until: Date.now() + NOTE_MS }])
  }, [])
  useEffect(() => {
    if (!notes.length) return
    const t = window.setTimeout(() => setNotes((list) => list.filter((n) => n.until > Date.now())), 1000)
    return () => window.clearTimeout(t)
  }, [notes])

  /** give `amount` points to user `uid`. False = not possible. */
  const give = useCallback(
    (uid: string, amount: number) => {
      const { selfId, nameOf, sendGull, addScore } = live.current
      const n = Math.floor(amount)
      if (!selfId || !uid || uid === selfId || !(n >= 1)) return false
      const p: Pending = { id: 'g' + Math.random().toString(36).slice(2, 12), to: uid, toName: nameOf(uid) || '?', amount: n, at: Date.now() }
      write(outKey, [...read<Pending[]>(outKey, []), p])
      addScore(-n)
      sendGull({ t: 'gift', id: p.id, uid, amount: n })
      note(`sending ${n} ~v~ to ${p.toName}…`, 'out')
      return true
    },
    [outKey, note],
  )

  // ---- messages: a gift for me, or the answer to one of mine
  useEffect(
    () =>
      onGull((msg, from) => {
        const { selfId, nameOf, sendGull, addScore } = live.current
        if (msg.t === 'gift') {
          if (!selfId || msg.uid !== selfId) return
          sendGull({ t: 'gift-ok', id: msg.id, uid: from }) // answer every time (my answer may get lost)
          const seen = read<string[]>(inKey, [])
          if (seen.includes(msg.id)) return // already paid
          write(inKey, [...seen, msg.id].slice(-200))
          addScore(msg.amount)
          note(`${nameOf(from) || 'someone'} sent you ${msg.amount} ~v~`, 'in')
        } else if (msg.t === 'gift-ok') {
          const out = read<Pending[]>(outKey, [])
          const p = out.find((x) => x.id === msg.id)
          if (!p) return
          write(outKey, out.filter((x) => x.id !== msg.id))
          note(`${p.toName} got your ${p.amount} ~v~`, 'out')
        }
      }),
    [onGull, inKey, outKey, note],
  )

  // ---- send unanswered gifts again; give my points back after GIVE_UP_MS
  useEffect(() => {
    if (!selfId) return
    const timer = window.setInterval(() => {
      const out = read<Pending[]>(outKey, [])
      if (!out.length) return
      const now = Date.now()
      const keep: Pending[] = []
      for (const p of out) {
        if (now - p.at > GIVE_UP_MS) {
          live.current.addScore(p.amount)
          note(`${p.toName} did not get it · ${p.amount} ~v~ back`, 'back')
        } else {
          keep.push(p)
          live.current.sendGull({ t: 'gift', id: p.id, uid: p.to, amount: p.amount })
        }
      }
      if (keep.length !== out.length) write(outKey, keep)
    }, RESEND_MS)
    return () => window.clearInterval(timer)
  }, [selfId, outKey, note])

  return { give, notes }
}
