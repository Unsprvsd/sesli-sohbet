// KUKI: 50 points make someone in my voice room my kuki for 5 minutes (no server).
// While I do not let them talk, only I hear them; my key (Settings) lets them talk to everybody,
// pressed again only I hear them. Only I can set them free earlier.
//
// The kuki's OWN app keeps the deal and sends the voice only to the master (voice.ts `onlyTo`);
// everybody sees it in the kuki's presence. The kuki's own mute always wins: a master can never
// open a microphone that its owner closed, and the kuki always sees who hears them.
// Master not in the room: after a short wait the kuki talks normally until they are back.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { GullListener, GullMsg, OnlineUser, Presence } from './lobby'

export const KUKI_COST = 50
export const KUKI_MS = 5 * 60_000
/** no answer from the other app (too old, gone, somebody else was faster): the points come back */
const REFUND_MS = 8000
/** the master is gone from the room: nobody hears the kuki this long, then everybody again */
const GRACE_MS = 10_000
const LASH_GAP_MS = 700

/** in the kuki's presence; `left` = ms at the moment it was sent (PC clocks differ) */
export type KukiState = { id: string; by: string; open: boolean; left: number }
/** a presence comes from another PC: believe nothing */
export function kukiOf(u: Presence | undefined): KukiState | null {
  const k = u?.kuki
  return k && typeof k.id === 'string' && typeof k.by === 'string' && typeof k.open === 'boolean' && Number.isFinite(k.left) && k.left > 0 && k.left <= KUKI_MS ? k : null
}

type Deal = { id: string; by: string; until: number; open: boolean }
/** one kuki on this server, for the notices + buttons */
export type KukiInfo = { uid: string; name: string; id: string; by: string; open: boolean; until: number; self: boolean; mine: boolean; room: string | null }

type Options = {
  srv: string
  me: string
  selfId: string
  users: OnlineUser[]
  myRoom: string | null
  points: number
  addScore: (delta: number) => void
  onGull: (fn: GullListener) => () => void
  sendGull: (msg: GullMsg) => void
  updatePresence: (p: Partial<Presence>) => void
  /** the master's key (KeyboardEvent.code); off while the settings are open */
  keyCode: string
  keysOff: boolean
  /** a whip is heard */
  onLash: () => void
}

const typing = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
}

export function useKuki(o: Options) {
  const { srv, me, selfId, users, myRoom, onGull, sendGull, updatePresence, keyCode, keysOff } = o
  const live = useRef(o)
  live.current = o

  // ---- I am a kuki: the deal lives in this browser (a reload does not end it)
  const key = `sesli-sohbet:kuki:${srv}:${me}`
  const [deal, setDealState] = useState<Deal | null>(() => {
    try {
      const d = JSON.parse(localStorage.getItem(key) || 'null') as Deal | null
      return d && typeof d.by === 'string' && d.until > Date.now() && d.until <= Date.now() + KUKI_MS ? d : null
    } catch {
      return null
    }
  })
  const dealRef = useRef(deal)
  const setDeal = useCallback(
    (d: Deal | null) => {
      dealRef.current = d
      setDealState(d)
      try {
        if (d) localStorage.setItem(key, JSON.stringify(d))
        else localStorage.removeItem(key)
      } catch {
        /* storage blocked */
      }
    },
    [key],
  )
  // tell everyone, again every 10 s (for the countdown), and end it in time
  useEffect(() => {
    if (!deal) {
      updatePresence({ kuki: null })
      return
    }
    const tell = () => {
      const left = deal.until - Date.now()
      if (left > 0) updatePresence({ kuki: { id: deal.id, by: deal.by, open: deal.open, left } })
    }
    tell()
    const again = window.setInterval(tell, 10_000)
    const end = window.setTimeout(() => setDeal(null), Math.max(0, deal.until - Date.now()))
    return () => {
      window.clearInterval(again)
      window.clearTimeout(end)
    }
  }, [deal, updatePresence, setDeal])

  const master = deal && myRoom ? users.find((u) => !u.self && u.name === deal.by && u.voiceRoom === myRoom) : undefined
  const [masterGone, setMasterGone] = useState(false)
  const missing = !!deal && !master
  useEffect(() => {
    setMasterGone(false)
    if (!missing) return
    const t = window.setTimeout(() => setMasterGone(true), GRACE_MS)
    return () => window.clearTimeout(t)
  }, [missing])
  /** who may hear me: null = everybody, '' = nobody, else this user */
  const onlyTo = !deal || deal.open || (missing && masterGone) ? null : (master?.id ?? '')

  // ---- messages
  const lastLash = useRef(new Map<string, number>())
  useEffect(
    () =>
      onGull((msg, from) => {
        const { users, selfId, onLash } = live.current
        const sender = users.find((u) => u.id === from)?.name
        const d = dealRef.current
        if (!sender) return
        if (msg.t === 'kuki') {
          if (msg.uid === selfId && !(d && d.until > Date.now())) setDeal({ id: msg.id, by: sender, until: Date.now() + KUKI_MS, open: false })
        } else if (msg.t === 'kuki-open') {
          if (msg.uid === selfId && d?.id === msg.id && d.by === sender && d.open !== msg.on) setDeal({ ...d, open: msg.on })
        } else if (msg.t === 'kuki-free') {
          if (msg.uid === selfId && d?.id === msg.id && d.by === sender) setDeal(null)
        } else if (msg.t === 'lash') {
          // only a master has a whip, and not a flood of it
          const now = Date.now()
          if (now - (lastLash.current.get(from) ?? 0) < LASH_GAP_MS || !users.some((u) => kukiOf(u)?.by === sender)) return
          lastLash.current.set(from, now)
          onLash()
        }
      }),
    [onGull, setDeal],
  )

  // ---- every kuki on this server; the end is counted on MY clock
  const ends = useRef(new Map<string, { left: number; until: number }>())
  const list = useMemo<KukiInfo[]>(
    () =>
      users.flatMap((u) => {
        const k = kukiOf(u)
        if (!k) return []
        const old = ends.current.get(k.id)
        const e = old && old.left === k.left ? old : { left: k.left, until: Date.now() + k.left }
        ends.current.set(k.id, e)
        return [{ uid: u.id, name: u.name, id: k.id, by: k.by, open: k.open, until: e.until, self: u.self, mine: !u.self && k.by === me, room: u.voiceRoom }]
      }),
    [users, me],
  )
  const [now, setNow] = useState(() => Date.now())
  const any = list.length > 0
  useEffect(() => {
    if (!any) return
    setNow(Date.now())
    const t = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [any])
  const listRef = useRef(list)
  listRef.current = list
  const isMaster = list.some((k) => k.mine)

  // ---- I am the master
  const buy = useCallback(
    (uid: string) => {
      const { users, points, myRoom, addScore, selfId } = live.current
      const u = users.find((x) => x.id === uid)
      if (!u || uid === selfId || points < KUKI_COST || !myRoom || u.voiceRoom !== myRoom || kukiOf(u)) return
      const id = 'k' + Math.random().toString(36).slice(2, 12)
      addScore(-KUKI_COST)
      sendGull({ t: 'kuki', id, uid })
      window.setTimeout(() => {
        // (their presence says whose they are; `listRef` = now)
        if (!took.current.has(id)) live.current.addScore(KUKI_COST)
      }, REFUND_MS)
    },
    [sendGull],
  )
  /** deals of mine that really started */
  const took = useRef(new Set<string>())
  useEffect(() => {
    for (const k of list) if (k.mine) took.current.add(k.id)
  }, [list])

  /** what I asked for last (their answer needs a moment: a quick second press must see it) */
  const asked = useRef(new Map<string, { on: boolean; at: number }>())
  const isOpen = (k: KukiInfo) => {
    const a = asked.current.get(k.id)
    return a && Date.now() - a.at < 2000 ? a.on : k.open
  }
  const setOpen = useCallback(
    (k: KukiInfo, on: boolean) => {
      asked.current.set(k.id, { on, at: Date.now() })
      sendGull({ t: 'kuki-open', id: k.id, uid: k.uid, on })
    },
    [sendGull],
  )
  /** let them talk / only me again; without a user: all my kukis (the key) */
  const toggle = useCallback(
    (uid?: string) => {
      const mine = listRef.current.filter((k) => k.mine && (!uid || k.uid === uid))
      const on = mine.some((k) => !isOpen(k))
      for (const k of mine) setOpen(k, on)
    },
    [setOpen],
  )
  const free = useCallback(
    (uid: string) => {
      const k = listRef.current.find((x) => x.mine && x.uid === uid)
      if (k) sendGull({ t: 'kuki-free', id: k.id, uid })
    },
    [sendGull],
  )
  useEffect(() => {
    if (!isMaster || keysOff) return
    const down = (e: KeyboardEvent) => {
      if (e.code !== keyCode || e.repeat || e.ctrlKey || e.altKey || e.metaKey || typing(e)) return
      toggle()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [isMaster, keysOff, keyCode, toggle])

  const lashAt = useRef(0)
  const lash = useCallback(() => {
    const t = Date.now()
    if (t - lashAt.current < LASH_GAP_MS || !listRef.current.some((k) => k.mine)) return
    lashAt.current = t
    sendGull({ t: 'lash', id: 'w' + Math.random().toString(36).slice(2, 10) })
    live.current.onLash()
  }, [sendGull])

  return { list: list.filter((k) => k.until > now), now, onlyTo, masterHere: !!master, isMaster, buy, toggle, free, lash, selfId }
}
