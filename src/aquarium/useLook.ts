// The aquarium's LOOK (decor seed, see decorSeed.ts): anyone changes it for LOOK_PRICE points.
// No admin needed (user, 2026-12-06): the payer's browser sends the new look straight to
// everyone (lobby action 'aqua', type 'look'); every browser keeps the NEWEST one (by time) in
// localStorage and sends it again when people come, so newcomers get it too.
// Trade-off: like gifts, a cheater could send a look without paying.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { AquaListener, AquaMsg, OnlineUser } from '../lobby'
import { MAX_SEED } from './tank'

export type TankLook = { seed: number; by: string; ts: number }

const NONE: TankLook = { seed: 0, by: '', ts: 0 }

/** a is newer than b (same time: the bigger seed wins, so all screens agree) */
const newer = (a: TankLook, b: TankLook) => a.ts > b.ts || (a.ts === b.ts && a.seed > b.seed)

function load(key: string): TankLook {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null') as TankLook | null
    if (v && Number.isInteger(v.seed) && v.seed >= 0 && v.seed <= MAX_SEED && typeof v.by === 'string' && Number.isFinite(v.ts)) return v
  } catch {
    /* bad / blocked storage: start with the standard look */
  }
  return NONE
}

type Args = {
  srv: string
  users: OnlineUser[]
  sendAqua: (msg: AquaMsg) => void
  onAqua: (fn: AquaListener) => () => void
}

export function useLook({ srv, users, sendAqua, onAqua }: Args) {
  const key = `sesli-sohbet:look:${srv}`
  const [look, setLookState] = useState<TankLook>(() => load(key))
  const lookRef = useRef(look)
  lookRef.current = look

  // another server: its own look
  useEffect(() => {
    setLookState(load(key))
  }, [key])

  const keep = useCallback(
    (l: TankLook) => {
      lookRef.current = l
      setLookState(l)
      try {
        localStorage.setItem(key, JSON.stringify(l))
      } catch {
        /* storage blocked: only for this visit */
      }
    },
    [key],
  )

  // someone changed the look (or sent the one they know): keep it if it is newer
  useEffect(
    () =>
      onAqua((msg) => {
        if (msg.type !== 'look') return
        const l = { seed: msg.seed, by: msg.by, ts: msg.ts }
        if (newer(l, lookRef.current)) keep(l)
      }),
    [onAqua, keep],
  )

  // people come or go: send the look I know (a little later, at a random moment, so not
  // everyone sends at once); the receivers keep the newest
  const idsKey = users
    .map((u) => u.id)
    .sort()
    .join(',')
  useEffect(() => {
    const timer = setTimeout(() => {
      const l = lookRef.current
      if (l.ts > 0) sendAqua({ type: 'look', seed: l.seed, by: l.by, ts: l.ts })
    }, 1000 + Math.random() * 2000)
    return () => clearTimeout(timer)
  }, [idsKey, sendAqua])

  /** I paid: this is the new look for everyone */
  const setLook = useCallback(
    (seed: number, by: string) => {
      const l = { seed: Math.max(0, Math.min(MAX_SEED, Math.floor(seed))), by, ts: Math.max(Date.now(), lookRef.current.ts + 1) }
      keep(l)
      sendAqua({ type: 'look', seed: l.seed, by: l.by, ts: l.ts })
    },
    [keep, sendAqua],
  )

  return { look, setLook }
}
