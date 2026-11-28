import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AquaListener, AquaMsg, OnlineUser } from '../lobby'
import { newId } from '../server'
import {
  adminLocalStore,
  emptyTank,
  signTank,
  verifyTank,
  type FishKind,
  type SignedTank,
  type Tank,
} from './tank'

type Args = {
  srv: string
  /** admin's private key (only in the admin's browser) */
  adminKey: CryptoKey | null
  /** admin's public key (from the server config) */
  adminPublicKey: string | null
  isAdmin: boolean
  users: OnlineUser[]
  sendAqua: (msg: AquaMsg) => void
  onAqua: (fn: AquaListener) => () => void
}

declare global {
  interface Window {
    __aqua?: { add(kind: FishKind, name: string): void; clear(): void }
  }
}

/**
 * The shared tank. The admin owns it and saves it; everyone else only keeps
 * the last signed tank they received, in memory.
 */
export function useTank({ srv, adminKey, adminPublicKey, isAdmin, users, sendAqua, onAqua }: Args) {
  const [tank, setTankState] = useState<Tank | null>(null)
  const tankRef = useRef<Tank | null>(null)
  const signedRef = useRef<SignedTank | null>(null)
  const store = useMemo(() => adminLocalStore(srv), [srv])

  // Admin: load the saved tank (or start empty) and sign it.
  useEffect(() => {
    tankRef.current = null
    signedRef.current = null
    setTankState(null)
    if (!isAdmin || !adminKey) return
    let alive = true
    const t = store.load() ?? emptyTank()
    signTank(adminKey, t).then((signed) => {
      if (!alive) return
      tankRef.current = t
      signedRef.current = signed
      setTankState(t)
    })
    return () => {
      alive = false
    }
  }, [isAdmin, adminKey, store])

  // Admin: change the tank, save it and tell everyone.
  const setTank = useCallback(
    async (t: Tank) => {
      if (!adminKey) return
      // Remember the new tank right away: two changes in a row (e.g. two buys at once)
      // must build on each other, not both on the old tank while signing.
      tankRef.current = t
      store.save(t)
      setTankState(t)
      const signed = await signTank(adminKey, t)
      if (tankRef.current !== t) return // a newer tank came while signing; it sends itself
      signedRef.current = signed
      sendAqua({ type: 'tank', signed })
    },
    [adminKey, store, sendAqua],
  )

  // Others: accept a tank only if the admin signed it and it is not older.
  useEffect(() => {
    if (isAdmin || !adminPublicKey) return
    return onAqua((msg) => {
      if (msg.type !== 'tank') return
      verifyTank(msg.signed, adminPublicKey).then((t) => {
        if (!t) return
        if (tankRef.current && t.ts < tankRef.current.ts) return
        tankRef.current = t
        setTankState(t)
      })
    })
  }, [isAdmin, adminPublicKey, onAqua])

  // Admin: send the tank again when people come or go (so newcomers get it).
  const idsKey = users
    .map((u) => u.id)
    .sort()
    .join(',')
  useEffect(() => {
    if (!isAdmin) return
    const timer = setTimeout(() => {
      if (signedRef.current) sendAqua({ type: 'tank', signed: signedRef.current })
    }, 1000)
    return () => clearTimeout(timer)
  }, [isAdmin, idsKey, sendAqua, tank])

  // Dev only: test helper in the browser console (window.__aqua).
  useEffect(() => {
    if (!import.meta.env.DEV || !isAdmin) return
    const cur = () => tankRef.current ?? emptyTank()
    window.__aqua = {
      add(kind, name) {
        const now = Date.now()
        const fish = [
          ...cur().fish,
          { id: newId(), kind, name, bornAt: now, feeds: 0, lastFedAt: now, buyer: 'dev' },
        ]
        setTank({ fish, ts: now })
      },
      clear() {
        setTank({ fish: [], ts: Date.now() })
      },
    }
    return () => {
      delete window.__aqua
    }
  }, [isAdmin, setTank])

  const adminOnline = isAdmin || users.some((u) => u.admin === true)
  return { tank, adminOnline, setTank: isAdmin ? setTank : undefined }
}
