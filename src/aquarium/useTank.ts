import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AquaListener, AquaMsg, OnlineUser } from '../lobby'
import { cleanName, newId } from '../server'
import {
  MAX_FISH,
  MAX_FISH_NAME,
  MAX_SEED,
  LOOK_PRICE,
  adminLocalStore,
  emptyTank,
  fishPrice,
  fullness,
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
  /** my lobby user id */
  selfId: string
  users: OnlineUser[]
  sendAqua: (msg: AquaMsg) => void
  onAqua: (fn: AquaListener) => () => void
}

export type BuyResult = { ok: true } | { ok: false; reason: string }

/** Food news. fishId '' = a pellet dropped at x, y (0..1); `mine` = I dropped it, so my
 *  screen decides which fish gets it first. With a fishId = that fish ate it. */
export type FedEvent = { reqId: string; x: number; y: number; fishId: string; mine: boolean }

/** nobody reported a first bite after this long: the hungriest fish gets the meal */
const BITE_TIMEOUT_MS = 30000

const KINDS: FishKind[] = ['rainbow', 'angel', 'clown']

declare global {
  interface Window {
    __aqua?: { add(kind: FishKind, name: string): void; clear(): void }
  }
}

/**
 * The shared tank. The admin owns it and saves it; everyone else only keeps
 * the last signed tank they received, in memory.
 */
export function useTank({ srv, adminKey, adminPublicKey, isAdmin, selfId, users, sendAqua, onAqua }: Args) {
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

  const usersRef = useRef(users)
  usersRef.current = users

  // Admin: check a buy and, if all is fine, put the fish in the tank.
  const addBoughtFish = useCallback(
    (kind: FishKind, rawName: string, price: number, buyer: string): BuyResult => {
      const cur = tankRef.current
      if (!cur) return { ok: false, reason: 'the tank is not ready' }
      if (!KINDS.includes(kind)) return { ok: false, reason: 'bad fish' }
      const name = cleanName(String(rawName), MAX_FISH_NAME)
      if (!name) return { ok: false, reason: 'bad name' }
      if (cur.fish.length >= MAX_FISH) return { ok: false, reason: 'the tank is full' }
      if (price !== fishPrice(cur)) return { ok: false, reason: 'the price changed, try again' }
      const now = Date.now()
      const fish = [
        ...cur.fish,
        { id: newId(), kind, name, bornAt: now, feeds: 0, lastFedAt: now, buyer },
      ]
      setTank({ ...cur, fish, ts: now })
      return { ok: true }
    },
    [setTank],
  )

  // Admin: answer buy requests from others.
  useEffect(() => {
    if (!isAdmin) return
    return onAqua((msg, from) => {
      if (msg.type !== 'buy') return
      const buyer = usersRef.current.find((u) => u.id === from)?.name || '?'
      const r = addBoughtFish(msg.kind, msg.name, msg.price, buyer)
      if (r.ok) sendAqua({ type: 'buy-ok', reqId: msg.reqId, to: from, price: msg.price })
      else sendAqua({ type: 'buy-no', reqId: msg.reqId, to: from, reason: r.reason })
    })
  }, [isAdmin, onAqua, sendAqua, addBoughtFish])

  // Others: wait for the admin's answer to my buy requests.
  const pendingRef = useRef(new Map<string, (r: BuyResult) => void>())
  useEffect(() => {
    if (isAdmin) return
    return onAqua((msg, from) => {
      if (msg.type !== 'buy-ok' && msg.type !== 'buy-no') return
      if (msg.to !== selfId) return
      // only the admin may answer
      if (!usersRef.current.find((u) => u.id === from)?.admin) return
      const done = pendingRef.current.get(msg.reqId)
      if (!done) return
      done(msg.type === 'buy-ok' ? { ok: true } : { ok: false, reason: msg.reason })
    })
  }, [isAdmin, onAqua, selfId])

  /** Buy a fish. Admin: directly. Others: ask the admin and wait up to 8 s. */
  const buyFish = useCallback(
    (kind: FishKind, name: string, price: number): Promise<BuyResult> => {
      if (isAdmin) {
        const me = usersRef.current.find((u) => u.self)?.name || '?'
        return Promise.resolve(addBoughtFish(kind, name, price, me))
      }
      const reqId = newId() + newId()
      return new Promise<BuyResult>((resolve) => {
        const finish = (r: BuyResult) => {
          clearTimeout(timer)
          pendingRef.current.delete(reqId)
          resolve(r)
        }
        const timer = setTimeout(() => finish({ ok: false, reason: 'no answer from the admin' }), 8000)
        pendingRef.current.set(reqId, finish)
        sendAqua({ type: 'buy', reqId, kind, name, price })
      })
    },
    [isAdmin, addBoughtFish, sendAqua],
  )

  // --- feeding --------------------------------------------------------------
  // Everyone who has the aquarium open hears 'fed' events (pellet at x, y; `fishId` eats it).
  const fedListenersRef = useRef(new Set<(e: FedEvent) => void>())
  const onFed = useCallback((fn: (e: FedEvent) => void) => {
    fedListenersRef.current.add(fn)
    return () => {
      fedListenersRef.current.delete(fn)
    }
  }, [])
  const emitFed = useCallback((e: FedEvent) => {
    for (const fn of fedListenersRef.current) fn(e)
  }, [])

  // Admin: food in the water, waiting for the first fish to reach it.
  const waitingRef = useRef(new Map<string, { dropper: string; timer: number }>())
  /** Admin: this fish ate the food (no / unknown fish: the hungriest one). Count the meal. */
  const finishFeed = useCallback(
    (reqId: string, fishId: string) => {
      const w = waitingRef.current.get(reqId)
      if (!w) return
      window.clearTimeout(w.timer)
      waitingRef.current.delete(reqId)
      const cur = tankRef.current
      if (!cur || !cur.fish.length) return
      const now = Date.now()
      const eater = cur.fish.find((f) => f.id === fishId) ?? [...cur.fish].sort((a, b) => fullness(a, now) - fullness(b, now))[0]
      const fish = cur.fish.map((f) => (f.id === eater.id ? { ...f, feeds: f.feeds + 1, lastFedAt: now } : f))
      setTank({ ...cur, fish, ts: now })
      sendAqua({ type: 'eaten', reqId, fishId: eater.id })
      emitFed({ reqId, x: 0, y: 0, fishId: eater.id, mine: false })
    },
    [setTank, sendAqua, emitFed],
  )

  // Admin: accept the food and tell everyone; the meal counts when a fish gets it.
  const doFeed = useCallback(
    (reqId: string, x: number, y: number, dropper: string): BuyResult => {
      const cur = tankRef.current
      if (!cur) return { ok: false, reason: 'the tank is not ready' }
      if (cur.fish.length === 0) return { ok: false, reason: 'the tank is empty' }
      const me = usersRef.current.find((u) => u.self)?.id ?? selfId
      const timer = window.setTimeout(() => finishFeed(reqId, ''), BITE_TIMEOUT_MS)
      waitingRef.current.set(reqId, { dropper, timer })
      sendAqua({ type: 'fed', reqId, x, y, fishId: '', to: dropper })
      emitFed({ reqId, x, y, fishId: '', mine: dropper === me })
      return { ok: true }
    },
    [finishFeed, sendAqua, emitFed, selfId],
  )

  // Admin: answer feed requests from others.
  useEffect(() => {
    if (!isAdmin) return
    return onAqua((msg, from) => {
      if (msg.type === 'ate') {
        // only the one who dropped this food may say which fish got it
        if (waitingRef.current.get(msg.reqId)?.dropper === from) finishFeed(msg.reqId, msg.fishId)
        return
      }
      if (msg.type !== 'feed') return
      const r = doFeed(msg.reqId, msg.x, msg.y, from)
      if (!r.ok) sendAqua({ type: 'feed-no', reqId: msg.reqId, to: from, reason: r.reason })
    })
  }, [isAdmin, onAqua, sendAqua, doFeed, finishFeed])

  // Others: show the pellet when the admin says so; answer my own drop.
  const pendingFeedRef = useRef(new Map<string, (r: BuyResult) => void>())
  useEffect(() => {
    if (isAdmin) return
    return onAqua((msg, from) => {
      if (msg.type !== 'fed' && msg.type !== 'feed-no' && msg.type !== 'eaten') return
      // only the admin may answer
      if (!usersRef.current.find((u) => u.id === from)?.admin) return
      if (msg.type === 'eaten') {
        emitFed({ reqId: msg.reqId, x: 0, y: 0, fishId: msg.fishId, mine: false })
        return
      }
      if (msg.type === 'fed') emitFed({ reqId: msg.reqId, x: msg.x, y: msg.y, fishId: '', mine: msg.to === selfId })
      if (msg.to !== selfId) return
      const done = pendingFeedRef.current.get(msg.reqId)
      if (!done) return
      done(msg.type === 'fed' ? { ok: true } : { ok: false, reason: msg.reason })
    })
  }, [isAdmin, onAqua, selfId, emitFed])

  /** Drop food at x, y (0..1). Admin: directly. Others: ask the admin and wait up to 8 s. */
  const feedAt = useCallback(
    (reqId: string, x: number, y: number): Promise<BuyResult> => {
      if (isAdmin) {
        const me = usersRef.current.find((u) => u.self)?.id ?? selfId
        return Promise.resolve(doFeed(reqId, x, y, me))
      }
      return new Promise<BuyResult>((resolve) => {
        const finish = (r: BuyResult) => {
          clearTimeout(timer)
          pendingFeedRef.current.delete(reqId)
          resolve(r)
        }
        const timer = setTimeout(() => finish({ ok: false, reason: 'no answer from the admin' }), 8000)
        pendingFeedRef.current.set(reqId, finish)
        sendAqua({ type: 'feed', reqId, x, y })
      })
    },
    [isAdmin, doFeed, sendAqua, selfId],
  )

  /** my food: this fish got to it first */
  const ate = useCallback(
    (reqId: string, fishId: string) => {
      if (isAdmin) finishFeed(reqId, fishId)
      else sendAqua({ type: 'ate', reqId, fishId })
    },
    [isAdmin, finishFeed, sendAqua],
  )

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
        setTank({ ...cur(), fish, ts: now })
      },
      clear() {
        setTank({ ...cur(), fish: [], ts: Date.now() })
      },
    }
    return () => {
      delete window.__aqua
    }
  }, [isAdmin, setTank])

  // --- tank look (decor seed) ------------------------------------------------
  /** Admin: check a look change and, if fine, set the seed (0 = standard) and tell everyone. */
  const applyLook = useCallback(
    (seed: number, price: number, by: string): BuyResult => {
      const cur = tankRef.current
      if (!cur) return { ok: false, reason: 'the tank is not ready' }
      if (!Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) return { ok: false, reason: 'bad look' }
      if (price !== LOOK_PRICE) return { ok: false, reason: 'the price changed, try again' }
      if ((cur.seed ?? 0) === seed) return { ok: false, reason: 'the tank already looks like this' }
      setTank({ ...cur, seed, seedBy: by, ts: Date.now() })
      return { ok: true }
    },
    [setTank],
  )

  // Admin: answer look requests from others (same answer messages as fish buys).
  useEffect(() => {
    if (!isAdmin) return
    return onAqua((msg, from) => {
      if (msg.type !== 'look') return
      const by = usersRef.current.find((u) => u.id === from)?.name || '?'
      const r = applyLook(msg.seed, msg.price, by)
      if (r.ok) sendAqua({ type: 'buy-ok', reqId: msg.reqId, to: from, price: msg.price })
      else sendAqua({ type: 'buy-no', reqId: msg.reqId, to: from, reason: r.reason })
    })
  }, [isAdmin, onAqua, sendAqua, applyLook])

  /** Change the tank's look for LOOK_PRICE points. Admin: directly. Others: ask the admin
   *  and wait up to 8 s. The caller takes the points only on { ok: true }. */
  const changeLook = useCallback(
    (seed: number): Promise<BuyResult> => {
      if (isAdmin) {
        const me = usersRef.current.find((u) => u.self)?.name || '?'
        return Promise.resolve(applyLook(seed, LOOK_PRICE, me))
      }
      const reqId = newId() + newId()
      return new Promise<BuyResult>((resolve) => {
        const finish = (r: BuyResult) => {
          clearTimeout(timer)
          pendingRef.current.delete(reqId)
          resolve(r)
        }
        const timer = setTimeout(() => finish({ ok: false, reason: 'no answer from the admin' }), 8000)
        pendingRef.current.set(reqId, finish)
        sendAqua({ type: 'look', reqId, seed, price: LOOK_PRICE })
      })
    },
    [isAdmin, applyLook, sendAqua],
  )

  const adminOnline = isAdmin || users.some((u) => u.admin === true)
  return { tank, adminOnline, buyFish, feedAt, onFed, ate, setTank: isAdmin ? setTank : undefined, changeLook }
}
