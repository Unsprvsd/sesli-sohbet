// UFO over the network (no server): the table's HOST — whoever opened it — keeps the
// game in their browser, applies everyone's actions and sends each player their own view
// (lobby action 'ufo'). Points: the stake is taken when a game starts, the winner claims
// the pot; a game that disappears without ending gives the stake back.

import { useCallback, useEffect, useRef, useState } from 'react'
import { act, emptyState, setSeats, viewFor, type Action, type UfoState, type UfoView } from './ufo'

export type UfoMsg =
  | { t: 'act'; table: string; act: Action }
  | { t: 'view'; table: string; to: string; view: UfoView }

export type UfoListener = (msg: UfoMsg, fromUserId: string) => void

export function isUfoMsg(m: unknown): m is UfoMsg {
  if (!m || typeof m !== 'object') return false
  const x = m as Record<string, any>
  if (typeof x.table !== 'string' || x.table.length > 40) return false
  if (x.t === 'act') return !!x.act && typeof x.act === 'object' && typeof x.act.a === 'string'
  if (x.t === 'view') {
    const v = x.view
    return typeof x.to === 'string' && !!v && Array.isArray(v.players) && v.players.length <= 6 && Array.isArray(v.hand) && v.hand.length <= 108
  }
  return false
}

/** my seat id: one per browser tab, survives a reload (the lobby id changes then) */
export function ufoPid(): string {
  const make = () => 'u' + Math.random().toString(36).slice(2, 10)
  try {
    let v = sessionStorage.getItem('sesli-sohbet:ufo-pid')
    if (!v) sessionStorage.setItem('sesli-sohbet:ufo-pid', (v = make()))
    return v
  } catch {
    return make()
  }
}

export type TableUser = { id: string; name: string; gamePid?: string | null; gameHost?: string | null }

/** a player who disappears during a game keeps the seat this long (reload, short drop) */
const GONE_MS = 20000
/** the others take over a table whose host is gone after this long */
const HOST_GONE_MS = 8000

type Ledger = Record<string, { paid: number; pot: number; state: 'paid' | 'won' | 'done' }>

type Options = {
  srv: string
  table: string | null
  selfId: string
  pid: string
  /** everyone at my table (me included), from presence */
  seated: TableUser[]
  send: (msg: UfoMsg) => void
  listen: (fn: UfoListener) => () => void
  points: number
  addScore: (delta: number) => void
  /** tell everyone that I run this table (presence) */
  setHosting: (table: string | null) => void
}

export function useUfo({ srv, table, selfId, pid, seated, send, listen, points, addScore, setHosting }: Options) {
  const [view, setView] = useState<UfoView | null>(null)
  const [isHost, setIsHost] = useState(false)
  const stateRef = useRef<UfoState | null>(null)
  const seen = useRef(new Map<string, { name: string; at: number }>())
  const noHostSince = useRef(0)
  const live = useRef({ seated, selfId, table, points })
  live.current = { seated, selfId, table, points }

  // ---- point bookkeeping (kept in this browser)
  const ledgerKey = `sesli-sohbet:ufo-ledger:${srv}:${pid}`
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
  const [claimable, setClaimable] = useState(false)
  const claim = useCallback(
    (round: string) => {
      const l = readLedger()
      const e = l[round]
      if (!e || e.state !== 'won') return
      e.state = 'done'
      writeLedger(l)
      setClaimable(false)
      addScore(e.pot)
    },
    [readLedger, writeLedger, addScore],
  )
  const settle = useCallback(
    (v: UfoView) => {
      const l = readLedger()
      let changed = false
      // an earlier game of mine that never ended (the host left): stake back
      for (const [round, e] of Object.entries(l)) {
        if (round === v.round && v.phase !== 'lobby') continue
        if (e.state === 'paid') {
          e.state = 'done'
          changed = true
          if (!(v.phase === 'lobby' && v.round === round)) addScore(e.paid)
        } else if (e.state === 'won' && round !== v.round) {
          e.state = 'done' // not claimed before the next game: paid out now
          changed = true
          addScore(e.pot)
        }
      }
      const playing = v.players.some((p) => p.pid === pid)
      if (!v.fun && v.round && playing && v.phase === 'play' && !l[v.round]) {
        l[v.round] = { paid: v.stake, pot: v.pot, state: 'paid' }
        changed = true
        addScore(-v.stake)
      }
      const mine = l[v.round]
      if (v.phase === 'end' && mine?.state === 'paid') {
        // the winner gets the pot at once (no claim needed: closing the tab must not lose it)
        mine.state = 'done'
        mine.pot = v.pot
        changed = true
        if (v.winner === pid) addScore(v.pot)
      }
      if (changed) writeLedger(l)
      setClaimable(v.phase === 'end' && l[v.round]?.state === 'won')
    },
    [readLedger, writeLedger, addScore, pid],
  )
  const settleRef = useRef(settle)
  settleRef.current = settle

  /** I leave a table: a running game is lost (stake stays in the pot), a win is paid */
  const closeLedger = useCallback(() => {
    const l = readLedger()
    for (const e of Object.values(l)) {
      if (e.state === 'won') addScore(e.pot)
      e.state = 'done'
    }
    writeLedger(l)
  }, [readLedger, writeLedger, addScore])

  // ---- host: publish views
  const publish = useCallback(() => {
    const s = stateRef.current
    const { table, seated, selfId } = live.current
    if (!s || !table) return
    try {
      sessionStorage.setItem(`sesli-sohbet:ufo-state:${table}`, JSON.stringify(s))
    } catch {
      /* storage blocked */
    }
    for (const u of seated) {
      if (!u.gamePid || u.id === selfId) continue
      send({ t: 'view', table, to: u.id, view: viewFor(s, u.gamePid) })
    }
    const mine = structuredClone(viewFor(s, pid))
    setView(mine)
    settleRef.current(mine)
  }, [send, pid])

  const hostApply = useCallback(
    (fromPid: string, action: Action) => {
      const s = stateRef.current
      if (s && act(s, fromPid, action, pid)) publish()
    },
    [pid, publish],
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
    setClaimable(false)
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
        settleRef.current(m.view)
      }
    })
  }, [listen, hostApply])

  // ---- the clock: who hosts, who sits here, send views again (covers lost messages)
  useEffect(() => {
    if (!table || !selfId) return
    let beat = 0
    const tick = () => {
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
        let saved: UfoState | null = null
        try {
          saved = JSON.parse(sessionStorage.getItem(`sesli-sohbet:ufo-state:${table}`) || 'null')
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
      const changed = setSeats(s, [...seen.current].map(([p, v]) => ({ pid: p, name: v.name })))
      if (changed || ++beat % 3 === 0) publish()
    }
    tick()
    const timer = window.setInterval(tick, 700)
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
  const meIn = !!view && view.phase === 'lobby' && !view.fun && view.players.some((p) => p.pid === pid && p.inn)
  useEffect(() => {
    if (meIn && view && points < view.stake) doAction({ a: 'in', value: false })
  }, [meIn, points, view, doAction])

  return { view, isHost, claimable, claim, doAction }
}
