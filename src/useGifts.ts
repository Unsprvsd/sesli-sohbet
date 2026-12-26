// GIFTS: give some of my points to someone online (click their name in the online list).
// No server: my browser takes the points off me and sends lobby message 'gift' once to
// everyone. The receiver's browser adds the points (once per gift id); EVERYONE shows the
// same notice at the bottom: "<giver> sent <receiver> 10 ~v~". No answer, nothing comes back.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { GullListener, GullMsg } from './lobby'

export const GIFT_CHIPS = [1, 5, 10, 20, 50]
const NOTE_MS = 7000

export type GiftNote = { id: string; from: string; to: string; amount: number; until: number }

type Options = {
  srv: string
  /** my username (part of the storage key) */
  me: string
  selfId: string
  nameOf: (uid: string) => string
  onGull: (fn: GullListener) => () => void
  sendGull: (msg: GullMsg) => void
  addScore: (delta: number) => void
  /** I gave or got a gift (sound) */
  onMine: () => void
}

export function useGifts({ srv, me, selfId, nameOf, onGull, sendGull, addScore, onMine }: Options) {
  /** gift ids already paid to me (a message could arrive twice) */
  const inKey = `sesli-sohbet:gifts-in:${srv}:${me}`
  const live = useRef({ selfId, nameOf, sendGull, addScore, onMine })
  live.current = { selfId, nameOf, sendGull, addScore, onMine }

  // ---- the notice everyone sees (bottom right)
  const [notes, setNotes] = useState<GiftNote[]>([])
  const show = useCallback((id: string, from: string, to: string, amount: number) => {
    setNotes((list) => (list.some((n) => n.id === id) ? list : [...list.slice(-3), { id, from, to, amount, until: Date.now() + NOTE_MS }]))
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
      const id = 'g' + Math.random().toString(36).slice(2, 12)
      addScore(-n)
      sendGull({ t: 'gift', id, uid, amount: n })
      show(id, nameOf(selfId) || me, nameOf(uid) || '?', n)
      live.current.onMine()
      return true
    },
    [me, show],
  )

  // ---- a gift was sent (to me or to someone else): everyone shows it, the receiver gets the points
  useEffect(
    () =>
      onGull((msg, from) => {
        if (msg.t !== 'gift') return
        const { selfId, nameOf, addScore } = live.current
        show(msg.id, nameOf(from) || '?', msg.uid === selfId ? me : nameOf(msg.uid) || '?', msg.amount)
        if (!selfId || msg.uid !== selfId) return
        let seen: string[] = []
        try {
          seen = JSON.parse(localStorage.getItem(inKey) || '[]') ?? []
        } catch {
          seen = []
        }
        if (seen.includes(msg.id)) return
        try {
          localStorage.setItem(inKey, JSON.stringify([...seen, msg.id].slice(-200)))
        } catch {
          /* storage blocked */
        }
        addScore(msg.amount)
        live.current.onMine()
      }),
    [onGull, inKey, me, show],
  )

  return { give, notes }
}
