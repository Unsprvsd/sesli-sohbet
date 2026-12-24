// Batak over the network (no server): the table's HOST — whoever opened it — keeps the
// game in their browser, applies everyone's actions and sends each player THEIR OWN view
// (lobby action 'bt', sent only to that person, so nobody receives the others' cards).
// Points: the stake is taken when a game starts; at the end the pot is paid out by itself.
// A game that disappears without ending (the host left) gives the stake back.

import { useCallback, useEffect, useRef, useState } from 'react'
import { act, emptyState, running, setSeats, tick, viewFor, type Action, type BatakState, type BatakView } from './batak'
import type { TableUser } from './useUfo'

export type BtMsg =
  | { t: 'act'; table: string; act: Action }
  | { t: 'view'; table: string; to: string; view: BatakView }

export type BtListener = (msg: BtMsg, fromUserId: string) => void

const ACTIONS = ['in', 'stake', 'bid', 'trump', 'play', 'again']

export function isBtMsg(m: unknown): m is BtMsg {
  if (!m || typeof m !== 'object') return false
  const x = m as Record<string, any>
  if (typeof x.table !== 'string' || x.table.length > 40) return false
  if (x.t === 'act') return !!x.act && typeof x.act === 'object' && ACTIONS.includes(x.act.a)
  if (x.t === 'view') {
    const v = x.view
    const list = (l: unknown, max: number) => Array.isArray(l) && l.length <= max
    return (
      typeof x.to === 'string' && !!v && typeof v === 'object' && list(v.seats, 4) && list(v.hand, 13) && list(v.legal, 13) && list(v.trick, 4) &&
      list(v.sheet, 5) && v.sheet.every((r: unknown) => list(r, 4)) && !!v.payouts && typeof v.payouts === 'object'
    )
  }
  return false
}

/** a player who disappears during a game keeps the seat this long, then a bot plays for them */
const GONE_MS = 20000
/** the others take over a table whose host is gone after this long */
const HOST_GONE_MS = 8000
/** ... in the middle of a game: time for the host to reload the page and log in again */
const HOST_BACK_MS = 30000

const stateKey = (table: string) => `sesli-sohbet:bt-state:${table}`
/** a game I ran here before a page reload */
function savedState(table: string): BatakState | null {
  try {
    return JSON.parse(sessionStorage.getItem(stateKey(table)) || 'null')
  } catch {
    return null
  }
}
function forgetState(table: string) {
  try {
    sessionStorage.removeItem(stateKey(table))
  } catch {
    /* storage blocked */
  }
}

/** paid = the stake is in the pot; left = I walked away from that table (no stake back) */
type Ledger = Record<string, { paid: number; state: 'paid' | 'left' | 'done' }>

type Options = {
  srv: string
  table: string | null
  selfId: string
  pid: string
  /** everyone at my table (me included), from presence */
  seated: TableUser[]
  /** send a message; with `to` (a lobby user id) only that person gets it */
  send: (msg: BtMsg, to?: string) => void
  listen: (fn: BtListener) => () => void
  points: number
  addScore: (delta: number) => void
  /** tell everyone that I run this table (presence) */
  setHosting: (table: string | null) => void
}

export function useBatak({ srv, table, selfId, pid, seated, send, listen, points, addScore, setHosting }: Options) {
  const [view, setView] = useState<BatakView | null>(null)
  const [isHost, setIsHost] = useState(false)
  /** nobody runs the table right now (the host reloads or left) */
  const [hostGone, setHostGone] = useState(false)
  const stateRef = useRef<BatakState | null>(null)
  const seen = useRef(new Map<string, { name: string; at: number }>())
  const noHostSince = useRef(0)
  const live = useRef({ seated, selfId, table, view })
  live.current = { seated, selfId, table, view }

  // ---- point bookkeeping (kept in this browser)
  const ledgerKey = `sesli-sohbet:bt-ledger:${srv}:${pid}`
  const readLedger = useCallback((): Ledger => {
    try {
      return JSON.parse(localStorage.getItem(ledgerKey) || '{}') ?? {}
    } catch {
      return {}
    }
  }, [ledgerKey])
  const writeLedger = useCallback(
    (l: Ledger) => {
      try {
        localStorage.setItem(ledgerKey, JSON.stringify(Object.fromEntries(Object.entries(l).slice(-30))))
      } catch {
        /* storage blocked */
      }
    },
    [ledgerKey],
  )
  const settle = useCallback(
    (v: BatakView) => {
      const l = readLedger()
      let changed = false
      // an earlier game of mine that never ended (the host left): stake back
      for (const [round, e] of Object.entries(l)) {
        if (round === v.round || e.state !== 'paid') continue
        e.state = 'done'
        changed = true
        addScore(e.paid)
      }
      if (!v.fun && v.round && v.me >= 0 && running(v.phase) && !l[v.round]) {
        l[v.round] = { paid: v.stake, state: 'paid' }
        changed = true
        addScore(-v.stake)
      }
      const mine = l[v.round]
      if (v.phase === 'end' && mine && mine.state !== 'done') {
        mine.state = 'done'
        changed = true
        const won = Math.floor(Number(v.payouts[pid]) || 0)
        if (won > 0) addScore(won)
      }
      if (changed) writeLedger(l)
    },
    [readLedger, writeLedger, addScore, pid],
  )
  const settleRef = useRef(settle)
  settleRef.current = settle

  /** I leave a table: my stake stays in the pot (coming back before the end can still win it) */
  const closeLedger = useCallback(() => {
    const l = readLedger()
    for (const e of Object.values(l)) if (e.state === 'paid') e.state = 'left'
    writeLedger(l)
  }, [readLedger, writeLedger])

  // ---- host: publish views
  const publish = useCallback(() => {
    const s = stateRef.current
    const { table, seated, selfId } = live.current
    if (!s || !table) return
    try {
      sessionStorage.setItem(stateKey(table), JSON.stringify(s))
    } catch {
      /* storage blocked */
    }
    const now = Date.now()
    for (const u of seated) {
      if (!u.gamePid || u.id === selfId) continue
      send({ t: 'view', table, to: u.id, view: viewFor(s, u.gamePid, now) }, u.id)
    }
    const mine = structuredClone(viewFor(s, pid, now))
    setView(mine)
    settleRef.current(mine)
  }, [send, pid])

  const hostApply = useCallback(
    (fromPid: string, action: Action) => {
      const s = stateRef.current
      if (s && act(s, fromPid, action, pid, Date.now())) publish()
    },
    [pid, publish],
  )

  // leaving / changing tables
  const prevTable = useRef<string | null>(table)
  useEffect(() => {
    if (prevTable.current && prevTable.current !== table) {
      closeLedger()
      forgetState(prevTable.current)
    }
    prevTable.current = table
    stateRef.current = null
    seen.current.clear()
    noHostSince.current = 0
    setView(null)
    setIsHost(false)
    setHostGone(false)
  }, [table, closeLedger])

  // ---- messages
  useEffect(() => {
    return listen((m, from) => {
      const { table, selfId, seated } = live.current
      if (!table || m.table !== table) return
      const sender = seated.find((u) => u.id === from)
      if (m.t === 'act') {
        if (stateRef.current && sender?.gamePid) hostApply(sender.gamePid, m.act)
      } else if (m.to === selfId && !stateRef.current && sender?.gameHost === table) {
        forgetState(table) // someone else runs it now: my old copy is out of date
        setView(m.view)
        settleRef.current(m.view)
      }
    })
  }, [listen, hostApply])

  // ---- the clock: who hosts, who sits here, the game clock, send views again (covers lost messages)
  useEffect(() => {
    if (!table || !selfId) return
    let beat = 0
    const step = () => {
      const { seated, view } = live.current
      const now = Date.now()
      const hosts = seated.filter((u) => u.gameHost === table && u.gamePid).map((u) => u.gamePid as string).sort()
      const me = seated.find((u) => u.gamePid === pid)
      if (!me) return // my own presence is not there yet
      // two hosts at once (rare): the smaller id keeps the table
      if (stateRef.current && hosts[0] && hosts[0] !== pid && hosts[0] < pid) {
        stateRef.current = null
        setIsHost(false)
        setHosting(null)
        return
      }
      if (!stateRef.current) {
        let take = false
        const saved = savedState(table)
        if (hosts[0] === pid) take = true // I opened this table
        else if (!hosts.length && saved) take = true // I ran it before a page reload
        else if (!hosts.length) {
          if (!noHostSince.current) noHostSince.current = now
          const first = seated.map((u) => u.gamePid).filter(Boolean).sort()[0]
          take = first === pid && now - noHostSince.current > (view && running(view.phase) ? HOST_BACK_MS : HOST_GONE_MS)
        } else noHostSince.current = 0
        setHostGone(!take && !hosts.length && now - noHostSince.current > 2000)
        if (!take) return
        stateRef.current = saved ?? emptyState()
        seen.current = new Map(stateRef.current.seats.filter((p) => !p.bot && !p.away).map((p) => [p.pid, { name: p.name, at: now }]))
        setIsHost(true)
        setHosting(table)
      }
      const s = stateRef.current
      if (!s) return
      for (const u of seated) if (u.gamePid) seen.current.set(u.gamePid, { name: u.name, at: now })
      const keep = running(s.phase) ? GONE_MS : 4000
      for (const [p, v] of seen.current) if (now - v.at > keep) seen.current.delete(p)
      const changed = setSeats(s, [...seen.current].map(([p, v]) => ({ pid: p, name: v.name })), now)
      const ticked = tick(s, now)
      if (changed || ticked || ++beat % 7 === 0) publish()
    }
    step()
    const timer = window.setInterval(step, 300)
    return () => window.clearInterval(timer)
  }, [table, selfId, pid, publish, setHosting])

  /** do something at the table (the host applies it) */
  const doAction = useCallback(
    (action: Action) => {
      const { table } = live.current
      if (!table) return
      if (stateRef.current) hostApply(pid, action)
      else send({ t: 'act', table, act: action })
    },
    [pid, send, hostApply],
  )

  // "I'm in" but the points are gone (spent meanwhile): out again
  const meIn = !!view && view.phase === 'lobby' && !view.fun && !!view.seats[view.me]?.inn
  useEffect(() => {
    if (meIn && view && points < view.stake) doAction({ a: 'in', value: false })
  }, [meIn, points, view, doAction])

  return { view, isHost, hostGone, doAction }
}
