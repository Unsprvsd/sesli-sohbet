// KUKI: 50 points make someone in my voice room my kuki for 5 minutes (no server).
// While I do not let them talk, only I hear them; my key (Settings) lets them talk to everybody,
// pressed again only I hear them. Only I can set them free earlier.
//
// The kuki's OWN app keeps the deal and sends the voice only to the master (voice.ts `onlyTo`);
// everybody sees it in the kuki's presence. The kuki's own mute always wins: a master can never
// open a microphone that its owner closed, and the kuki always sees who hears them.
// The 5 minutes only run while the kuki is in a voice room: leaving it stops the clock.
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
/** a bark (every 30 s) makes the kuki's time this much shorter ... */
const BARK_CUT_MS = 15_000
/** ... but within 10 s after their own master cracked the whip it earns points instead */
const BARK_PAY_LASHED = 5
const LASHED_MS = 10_000
const BARK_AGAIN_MS = 30_000
const BARK_NOTE_MS = 6000

/** in the kuki's presence; `left` = ms at the moment it was sent (PC clocks differ); paused = not in a voice room */
export type KukiState = { id: string; by: string; open: boolean; left: number; paused?: boolean }
/** a presence comes from another PC: believe nothing */
export function kukiOf(u: Presence | undefined): KukiState | null {
  const k = u?.kuki
  return k && typeof k.id === 'string' && typeof k.by === 'string' && typeof k.open === 'boolean' && Number.isFinite(k.left) && k.left > 0 && k.left <= KUKI_MS ? k : null
}

/** `until` = when it ends while the clock runs, null = it stands still at `left` */
/** everybody above `who`: their master, the master of that one, ... (names) */
export function mastersOf(who: OnlineUser | undefined, users: OnlineUser[]): string[] {
  const up: string[] = []
  for (let k = kukiOf(who); k && !up.includes(k.by) && k.by !== who?.name; k = kukiOf(users.find((u) => u.name === up[up.length - 1]))) up.push(k.by)
  return up
}
/** a kuki can neither shut nor buy anybody above them */
const isAbove = (target: OnlineUser | undefined, who: OnlineUser | undefined, users: OnlineUser[]) => !!target && mastersOf(who, users).includes(target.name)

/** may `who` shut `target`? A kuki belongs to their master: nobody else touches them */
export const mayShut = (who: OnlineUser | undefined, target: OnlineUser | undefined, users: OnlineUser[]) => {
  const k = kukiOf(target)
  return !isAbove(target, who, users) && (!k || k.by === who?.name)
}

type Deal = { id: string; by: string; open: boolean; left: number; until: number | null; /** the last bark */ barkAt?: number }
const leftOf = (d: Deal) => (d.until === null ? d.left : d.until - Date.now())
/** one kuki on this server, for the notices + buttons */
export type KukiInfo = { uid: string; name: string; id: string; by: string; open: boolean; left: number; paused: boolean; self: boolean; mine: boolean; room: string | null }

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
  /** a kuki barks */
  onBark: (id: string) => void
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
      // (not in a voice room yet: the clock stands still)
      return d && typeof d.id === 'string' && typeof d.by === 'string' && d.left > 0 && d.left <= KUKI_MS ? { id: d.id, by: d.by, open: !!d.open, left: d.left, until: null, barkAt: Number(d.barkAt) || 0 } : null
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
  // the clock runs only while I am in a voice room
  const inRoom = !!myRoom
  useEffect(() => {
    if (!deal || inRoom === (deal.until !== null)) return
    const left = leftOf(deal)
    setDeal(left > 0 ? { ...deal, left, until: inRoom ? Date.now() + left : null } : null)
  }, [deal, inRoom, setDeal])
  // tell everyone, again every 10 s (for the countdown), and end it in time
  useEffect(() => {
    if (!deal) {
      updatePresence({ kuki: null })
      return
    }
    const tell = () => {
      const left = Math.min(KUKI_MS, leftOf(deal))
      if (left > 0) updatePresence({ kuki: { id: deal.id, by: deal.by, open: deal.open, left, paused: deal.until === null } })
    }
    tell()
    if (deal.until === null) return
    // what is left is kept every second: a closed page stops the clock too
    const keep = window.setInterval(() => {
      try {
        localStorage.setItem(key, JSON.stringify({ ...deal, left: Math.max(1, leftOf(deal)) }))
      } catch {
        /* storage blocked */
      }
    }, 1000)
    const again = window.setInterval(tell, 10_000)
    const end = window.setTimeout(() => setDeal(null), Math.max(0, leftOf(deal)))
    return () => {
      window.clearInterval(keep)
      window.clearInterval(again)
      window.clearTimeout(end)
    }
  }, [deal, key, updatePresence, setDeal])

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
  /** my own master's last whip */
  const lashedAt = useRef(-1e9)
  const [barks, setBarks] = useState<{ id: string; name: string }[]>([])
  const showBark = useCallback((id: string, name: string) => {
    setBarks((list) => (list.some((b) => b.id === id) ? list : [...list.slice(-3), { id, name }]))
    window.setTimeout(() => setBarks((list) => list.filter((b) => b.id !== id)), BARK_NOTE_MS)
    live.current.onBark(id)
  }, [])
  const lastBark = useRef(new Map<string, number>())
  useEffect(
    () =>
      onGull((msg, from) => {
        const { users, selfId, onLash } = live.current
        const sender = users.find((u) => u.id === from)?.name
        const d = dealRef.current
        if (!sender) return
        if (msg.t === 'kuki') {
          // (my own kuki cannot turn the tables; their points come back to them)
          if (msg.uid === selfId && !d && !isAbove(users.find((u) => u.self), users.find((u) => u.id === from), users)) setDeal({ id: msg.id, by: sender, open: false, left: KUKI_MS, until: Date.now() + KUKI_MS })
        } else if (msg.t === 'kuki-open') {
          if (msg.uid === selfId && d?.id === msg.id && d.by === sender && d.open !== msg.on) setDeal({ ...d, open: msg.on, left: leftOf(d) })
        } else if (msg.t === 'kuki-free') {
          if (msg.uid === selfId && d?.id === msg.id && d.by === sender) setDeal(null)
        } else if (msg.t === 'lash') {
          // only a master has a whip, and not a flood of it
          const now = Date.now()
          if (now - (lastLash.current.get(from) ?? 0) < LASH_GAP_MS || !users.some((u) => kukiOf(u)?.by === sender)) return
          lastLash.current.set(from, now)
          if (d?.by === sender) lashedAt.current = now
          onLash()
        } else if (msg.t === 'bark') {
          const now = Date.now()
          if (now - (lastBark.current.get(from) ?? 0) < BARK_AGAIN_MS / 2 || !kukiOf(users.find((u) => u.id === from))) return
          lastBark.current.set(from, now)
          showBark(msg.id, sender)
        }
      }),
    [onGull, setDeal, showBark],
  )

  // ---- every kuki on this server; the end is counted on MY clock
  const ends = useRef(new Map<string, { left: number; until: number }>())
  const [now, setNow] = useState(() => Date.now())
  const all = useMemo(
    () =>
      users.flatMap((u) => {
        const k = kukiOf(u)
        if (!k) return []
        const old = ends.current.get(k.id)
        const e = old && old.left === k.left ? old : { left: k.left, until: Date.now() + k.left }
        ends.current.set(k.id, e)
        return [{ uid: u.id, name: u.name, id: k.id, by: k.by, open: k.open, until: e.until, left: k.left, paused: !!k.paused, self: u.self, mine: !u.self && k.by === me, room: u.voiceRoom }]
      }),
    [users, me],
  )
  const list: KukiInfo[] = all.map(({ until, ...k }) => (k.paused ? k : { ...k, left: until - now }))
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
      if (!u || uid === selfId || points < KUKI_COST || !myRoom || u.voiceRoom !== myRoom || kukiOf(u) || dealRef.current?.by === u.name || isAbove(u, users.find((x) => x.self), users)) return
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
    for (const k of all) if (k.mine) took.current.add(k.id)
  }, [all])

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

  // ---- I am a kuki: a bark shortens my time, right after the whip it earns points
  /** why not now ('' = possible), and how long until the next one */
  const mineNow = deal && list.find((k) => k.self)
  const barkWait = Math.max(0, (deal?.barkAt ?? 0) + BARK_AGAIN_MS - now)
  const barkNo = !mineNow ? 'no kuki' : mineNow.paused ? 'only in a voice room' : barkWait > 0 ? 'every 30 seconds' : ''
  /** points for a bark now; 0 = it cuts the time */
  const barkPay = (t: number) => (t - lashedAt.current < LASHED_MS ? BARK_PAY_LASHED : 0)
  const bark = useCallback(() => {
    const d = dealRef.current, t = Date.now()
    if (!d || d.until === null || leftOf(d) <= 0 || t - (d.barkAt ?? 0) < BARK_AGAIN_MS) return
    const id = 'b' + Math.random().toString(36).slice(2, 10)
    const pay = barkPay(t)
    const left = leftOf(d) - (pay ? 0 : BARK_CUT_MS)
    // (the last seconds barked away = free)
    setDeal(left > 0 ? { ...d, left, until: t + left, barkAt: t } : null)
    if (pay) live.current.addScore(pay)
    sendGull({ t: 'bark', id })
    showBark(id, live.current.me)
  }, [sendGull, setDeal, showBark])

  return { masters: mastersOf(users.find((u) => u.self), users), barks, bark: mineNow ? { go: bark, no: barkNo, wait: barkWait, pay: barkPay(now), cut: BARK_CUT_MS / 1000 } : undefined, list: list.filter((k) => k.left > 0), onlyTo, masterHere: !!master, isMaster, buy, toggle, free, lash, selfId }
}
