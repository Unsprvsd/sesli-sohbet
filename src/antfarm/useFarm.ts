import { useCallback, useEffect, useRef, useState } from 'react'
import type { AquaListener, AquaMsg, OnlineUser } from '../lobby'
import { BOOST_MS, EMPTY_FARM, isFarm, mergeFarm, sameFarm, type Farm } from './farm'

function load(key: string): Farm {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null')
    if (isFarm(v)) return v
  } catch {
    /* bad / blocked storage: start empty */
  }
  return EMPTY_FARM
}

type Args = {
  srv: string
  users: OnlineUser[]
  sendAqua: (msg: AquaMsg) => void
  onAqua: (fn: AquaListener) => () => void
}

/** the shared ant farm: what everyone bought. Anyone changes it (the buyer pays in the shop); every browser merges. */
export function useFarm({ srv, users, sendAqua, onAqua }: Args) {
  const key = `sesli-sohbet:farm:${srv}`
  const [farm, setFarmState] = useState<Farm>(() => load(key))
  const ref = useRef(farm)
  ref.current = farm

  useEffect(() => {
    setFarmState(load(key))
  }, [key])

  const keep = useCallback(
    (f: Farm) => {
      ref.current = f
      setFarmState(f)
      try {
        localStorage.setItem(key, JSON.stringify(f))
      } catch {
        /* storage blocked: only for this visit */
      }
    },
    [key],
  )

  // someone sent their state: keep the merge
  useEffect(
    () =>
      onAqua((msg) => {
        if (msg.type !== 'farm') return
        const m = mergeFarm(ref.current, msg.farm)
        if (!sameFarm(m, ref.current)) keep(m)
      }),
    [onAqua, keep],
  )

  // people come or go: send what I know a little later (random moment, so not everyone at once)
  const idsKey = users.map((u) => u.id).sort().join(',')
  useEffect(() => {
    const timer = setTimeout(() => {
      if (ref.current.made > 0) sendAqua({ type: 'farm', farm: ref.current })
    }, 1000 + Math.random() * 2000)
    return () => clearTimeout(timer)
  }, [idsKey, sendAqua])

  /** change my copy and tell everyone */
  const change = useCallback(
    (edit: (f: Farm) => Farm) => {
      const m = mergeFarm(ref.current, edit(ref.current))
      keep(m)
      sendAqua({ type: 'farm', farm: m })
    },
    [keep, sendAqua],
  )

  const create = useCallback(() => change((f) => (f.made ? f : { ...f, made: Date.now() })), [change])
  /** the first queen founds the colony, a second one the red colony (its enemy) */
  const addQueen = useCallback(() => change((f) => (!f.queenAt ? { ...f, queenAt: Date.now() } : f.rivalAt ? f : { ...f, rivalAt: Date.now() })), [change])
  const addFood = useCallback(
    () => change((f) => ({ ...f, foods: [...f.foods, { id: Math.random().toString(36).slice(2, 12), x: 0.08 + Math.random() * 0.84, at: Date.now() }] })),
    [change],
  )
  const boost = useCallback(() => change((f) => ({ ...f, boostUntil: Math.max(Date.now(), f.boostUntil) + BOOST_MS })), [change])

  return { farm, create, addQueen, addFood, boost }
}
