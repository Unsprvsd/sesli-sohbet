// Blackjack over the network (no server): the table's HOST — whoever opened it — keeps the
// game in their browser, applies everyone's actions and sends everyone a view (lobby action
// 'bj'). The host browser is the house.
// Points: my bet is taken when a hand starts and the payout is paid when it ends (both kept
// in this browser). A hand that disappears without ending (the host left) gives the bet back.

import { useCallback, useEffect, useRef, useState } from 'react'
import { act, emptyState, setSeats, tick, viewOf, type Action, type BjState, type BjView } from './blackjack'

export type BjMsg =
  | { t: 'act'; table: string; act: Action }
  | { t: 'view'; table: string; to: string; view: BjView }

export type BjListener = (msg: BjMsg, fromUserId: string) => void

const ACTIONS = ['bet', 'ready', 'hit', 'stand', 'again']

export function isBjMsg(m: unknown): m is BjMsg {
  if (!m || typeof m !== 'object') return false
  const x = m as Record<string, any>
  if (typeof x.table !== 'string' || x.table.length > 40) return false
  if (x.t === 'act') return !!x.act && typeof x.act === 'object' && ACTIONS.includes(x.act.a)
  if (x.t === 'view') {
    const v = x.view
    return (
      typeof x.to === 'string' && !!v && Array.isArray(v.players) && v.players.length <= 6 && Array.isArray(v.dealer) && v.dealer.length <= 12 &&
      v.players.every((p: any) => p && Array.isArray(p.hand) && p.hand.length <= 12)
    )
  }
  return false
}

export type TableUser = { id: string; name: string; gamePid?: string | null; gameHost?: string | null }

/** a player who disappears during a hand keeps the seat this long (reload, short drop) */
const GONE_MS = 20000
/** the others take over a table whose host is gone after this long */
const HOST_GONE_MS = 8000

type Ledger = Record<string, { paid: number; state: 'paid' | 'done' }>

type Options = {
  srv: string
  table: string | null
  selfId: string
  pid: string
  /** everyone at my table (me included), from presence */
  seated: TableUser[]
  send: (msg: BjMsg) => void
  listen: (fn: BjListener) => () => void
  points: number
  addScore: (delta: number) => void
  /** tell everyone that I run this table (presence) */
  setHosting: (table: string | null) => void
}

export function useBlackjack({ srv, table, selfId, pid, seated, send, listen, points, addScore, setHosting }: Options) {
  const [view, setView] = useState<BjView | null>(null)
  /** when the view arrived (for the countdowns, which count down on this computer) */
  const [viewAt, setViewAt] = useState(0)
  const [isHost, setIsHost] = useState(false)
  const stateRef = useRef<BjState | null>(null)
  const seen = useRef(new Map<string, { name: string; at: number }>())
  const noHostSince = useRef(0)
  const live = useRef({ seated, selfId, table, points })
  live.current = { seated, selfId, table, points }

  // ---- point bookkeeping (kept in this browser)
  const ledgerKey = `sesli-sohbet:bj-ledger:${srv}:${pid}`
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
    (v: BjView) => {
      const l = readLedger()
      let changed = false
      // an earlier hand of mine that never ended (the host left): bet back
      for (const [round, e] of Object.entries(l)) {
        if (round === v.round) continue
        if (e.state === 'paid') {
          e.state = 'done'
          changed = true
          addScore(e.paid)
        }
      }
      const me = v.players.find((p) => p.pid === pid)
      if (me && me.inRound && v.round && !l[v.round]) {
        l[v.round] = { paid: me.bet, state: 'paid' }
        changed = true
        addScore(-me.bet)
      }
      const mine = l[v.round]
      if (v.phase === 'end' && me && mine?.state === 'paid') {
        mine.state = 'done'
        changed = true
        if (me.payout > 0) addScore(me.payout)
      }
      if (changed) writeLedger(l)
    },
    [readLedger, writeLedger, addScore, pid],
  )
  const settleRef = useRef(settle)
  settleRef.current = settle

  /** I leave a table: a running hand is lost (the bet was already taken) */
  const closeLedger = useCallback(() => {
    const l = readLedger()
    for (const e of Object.values(l)) e.state = 'done'
    writeLedger(l)
  }, [readLedger, writeLedger])

  // ---- host: publish views
  const publish = useCallback(() => {
    const s = stateRef.current
    const { table, seated, selfId } = live.current
    if (!s || !table) return
    try {
      sessionStorage.setItem(`sesli-sohbet:bj-state:${table}`, JSON.stringify(s))
    } catch {
      /* storage blocked */
    }
    const v = viewOf(s)
    for (const u of seated) {
      if (!u.gamePid || u.id === selfId) continue
      send({ t: 'view', table, to: u.id, view: v })
    }
    const mine = structuredClone(v)
    setView(mine)
    setViewAt(Date.now())
    settleRef.current(mine)
  }, [send])

  const hostApply = useCallback(
    (fromPid: string, action: Action) => {
      const s = stateRef.current
      if (s && act(s, fromPid, action)) publish()
    },
    [publish],
  )

  // leaving / changing tables
  const prevTable = useRef<string | null>(table)
  useEffect(() => {
    if (prevTable.current && prevTable.current !== table) closeLedger()
    prevTable.current = table
    stateRef.current = null
    seen.current.clear()
    noHostSince.current = 0
    setView(null)
    setIsHost(false)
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
        setView(m.view)
        setViewAt(Date.now())
        settleRef.current(m.view)
      }
    })
  }, [listen, hostApply])

  // ---- the clock: who hosts, who sits here, the game clock, send views again (covers lost messages)
  useEffect(() => {
    if (!table || !selfId) return
    let beat = 0
    const timer0 = () => {
      const { seated } = live.current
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
        if (hosts[0] === pid) take = true // I opened this table (or ran it before a reload)
        else if (!hosts.length) {
          if (!noHostSince.current) noHostSince.current = now
          const first = seated.map((u) => u.gamePid).filter(Boolean).sort()[0]
          take = first === pid && now - noHostSince.current > HOST_GONE_MS
        } else noHostSince.current = 0
        if (!take) return
        let saved: BjState | null = null
        try {
          saved = JSON.parse(sessionStorage.getItem(`sesli-sohbet:bj-state:${table}`) || 'null')
        } catch {
          saved = null
        }
        stateRef.current = saved ?? emptyState()
        seen.current = new Map(stateRef.current.players.map((p) => [p.pid, { name: p.name, at: now }]))
        setIsHost(true)
        setHosting(table)
      }
      const s = stateRef.current
      if (!s) return
      for (const u of seated) if (u.gamePid) seen.current.set(u.gamePid, { name: u.name, at: now })
      const keep = s.phase === 'play' ? GONE_MS : 4000
      for (const [p, v] of seen.current) if (now - v.at > keep) seen.current.delete(p)
      const seats = [...seen.current].map(([p, v]) => ({ pid: p, name: v.name }))
      const changed = setSeats(s, seats, now)
      const ticked = tick(s, now)
      if (changed || ticked || ++beat % 3 === 0) publish()
    }
    timer0()
    const timer = window.setInterval(timer0, 700)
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

  // "I'm ready" but the points are gone (spent meanwhile): not ready again
  const meReady = !!view && view.phase === 'bet' && view.players.some((p) => p.pid === pid && p.ready)
  const myBet = view?.players.find((p) => p.pid === pid)?.bet ?? 0
  useEffect(() => {
    if (meReady && points < myBet) doAction({ a: 'ready', value: false })
  }, [meReady, points, myBet, doAction])

  return { view, viewAt, isHost, doAction }
}
