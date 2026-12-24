// ONE hook for every new game table (first user: barbut). No server: the table's HOST —
// whoever opened it — keeps the game in their browser, applies everyone's actions and sends
// each player their own view (lobby action 'tb', only to that person). The rules come in as
// a `Rules` object, so a new game needs no new network code.
// Points: the stake is taken when a game starts; at the end the pot is paid out by itself.
// A game that disappears without ending (the host left) gives the stake back.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { TableUser } from './useUfo'

export type TbMsg =
  | { t: 'act'; kind: string; table: string; act: { a: string } }
  | { t: 'view'; kind: string; table: string; to: string; view: any }

export type TbListener = (msg: TbMsg, fromUserId: string) => void

export function isTbMsg(m: unknown): m is TbMsg {
  if (!m || typeof m !== 'object') return false
  const x = m as Record<string, any>
  if (typeof x.table !== 'string' || x.table.length > 40 || typeof x.kind !== 'string' || x.kind.length > 20) return false
  if (x.t === 'act') return !!x.act && typeof x.act === 'object' && typeof x.act.a === 'string'
  return x.t === 'view' && typeof x.to === 'string' && !!x.view && typeof x.view === 'object'
}

/** what every game state / view has */
type BaseState = { phase: string; round: string; stake: number; fun: boolean }
type BaseView = BaseState & { me: number; payouts: Record<string, number> }

export type Rules<S extends BaseState, V extends BaseView, A extends { a: string }> = {
  kind: string
  emptyState: () => S
  running: (phase: string) => boolean
  setSeats: (s: S, people: { pid: string; name: string }[], now: number) => boolean
  tick: (s: S, now: number) => boolean
  act: (s: S, pid: string, action: A, hostPid: string, now: number) => boolean
  viewFor: (s: S, pid: string, now: number) => V
  isView: (v: unknown) => v is V
  /** the people who sat at a saved game (after a page reload) */
  seated: (s: S) => { pid: string; name: string }[]
  /** I said "I'm in" (lobby) */
  amIn: (v: V) => boolean
}

/** a player who disappears during a game keeps the seat this long, then the rules decide */
const GONE_MS = 20000
/** the others take over a table whose host is gone after this long */
const HOST_GONE_MS = 8000
/** ... in the middle of a game: time for the host to reload the page and log in again */
const HOST_BACK_MS = 30000

const stateKey = (table: string) => `sesli-sohbet:tb-state:${table}`
/** a game I ran here before a page reload */
function savedState<S>(table: string): S | null {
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
  send: (msg: TbMsg, to?: string) => void
  listen: (fn: TbListener) => () => void
  points: number
  addScore: (delta: number) => void
  /** tell everyone that I run this table (presence) */
  setHosting: (table: string | null) => void
}

/** `rules` must be a constant (made once, outside the component) */
export function useTable<S extends BaseState, V extends BaseView, A extends { a: string }>(rules: Rules<S, V, A>, { srv, table, selfId, pid, seated, send, listen, points, addScore, setHosting }: Options) {
  const [view, setView] = useState<V | null>(null)
  const [isHost, setIsHost] = useState(false)
  /** nobody runs the table right now (the host reloads or left) */
  const [hostGone, setHostGone] = useState(false)
  const stateRef = useRef<S | null>(null)
  const seen = useRef(new Map<string, { name: string; at: number }>())
  const noHostSince = useRef(0)
  const live = useRef({ seated, selfId, table, view })
  live.current = { seated, selfId, table, view }

  // ---- point bookkeeping (kept in this browser)
  const ledgerKey = `sesli-sohbet:tb-ledger:${srv}:${pid}`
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
    (v: V) => {
      const l = readLedger()
      let changed = false
      // an earlier game of mine that never ended (the host left): stake back
      for (const [round, e] of Object.entries(l)) {
        if (round === v.round || e.state !== 'paid') continue
        e.state = 'done'
        changed = true
        addScore(e.paid)
      }
      if (!v.fun && v.round && v.me >= 0 && rules.running(v.phase) && !l[v.round]) {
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
    [rules, readLedger, writeLedger, addScore, pid],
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
      send({ t: 'view', kind: rules.kind, table, to: u.id, view: rules.viewFor(s, u.gamePid, now) }, u.id)
    }
    const mine = structuredClone(rules.viewFor(s, pid, now))
    setView(mine)
    settleRef.current(mine)
  }, [rules, send, pid])

  const hostApply = useCallback(
    (fromPid: string, action: A) => {
      const s = stateRef.current
      if (s && rules.act(s, fromPid, action, pid, Date.now())) publish()
    },
    [rules, pid, publish],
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
      if (!table || m.table !== table || m.kind !== rules.kind) return
      const sender = seated.find((u) => u.id === from)
      if (m.t === 'act') {
        if (stateRef.current && sender?.gamePid) hostApply(sender.gamePid, m.act as A)
      } else if (m.to === selfId && !stateRef.current && sender?.gameHost === table && rules.isView(m.view)) {
        forgetState(table) // someone else runs it now: my old copy is out of date
        setView(m.view)
        settleRef.current(m.view)
      }
    })
  }, [rules, listen, hostApply])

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
        const saved = savedState<S>(table)
        if (hosts[0] === pid) take = true // I opened this table
        else if (!hosts.length && saved) take = true // I ran it before a page reload
        else if (!hosts.length) {
          if (!noHostSince.current) noHostSince.current = now
          const first = seated.map((u) => u.gamePid).filter(Boolean).sort()[0]
          take = first === pid && now - noHostSince.current > (view && rules.running(view.phase) ? HOST_BACK_MS : HOST_GONE_MS)
        } else noHostSince.current = 0
        setHostGone(!take && !hosts.length && now - noHostSince.current > 2000)
        if (!take) return
        stateRef.current = saved ?? rules.emptyState()
        seen.current = new Map(rules.seated(stateRef.current).map((p) => [p.pid, { name: p.name, at: now }]))
        setIsHost(true)
        setHosting(table)
      }
      const s = stateRef.current
      if (!s) return
      for (const u of seated) if (u.gamePid) seen.current.set(u.gamePid, { name: u.name, at: now })
      const keep = rules.running(s.phase) ? GONE_MS : 4000
      for (const [p, v] of seen.current) if (now - v.at > keep) seen.current.delete(p)
      const changed = rules.setSeats(s, [...seen.current].map(([p, v]) => ({ pid: p, name: v.name })), now)
      const ticked = rules.tick(s, now)
      if (changed || ticked || ++beat % 7 === 0) publish()
    }
    step()
    const timer = window.setInterval(step, 300)
    return () => window.clearInterval(timer)
  }, [rules, table, selfId, pid, publish, setHosting])

  /** do something at the table (the host applies it) */
  const doAction = useCallback(
    (action: A) => {
      const { table } = live.current
      if (!table) return
      if (stateRef.current) hostApply(pid, action)
      else send({ t: 'act', kind: rules.kind, table, act: action })
    },
    [rules, pid, send, hostApply],
  )

  // "I'm in" but the points are gone (spent meanwhile): out again
  const broke = !!view && view.phase === 'lobby' && !view.fun && points < view.stake && rules.amIn(view)
  useEffect(() => {
    if (broke) doAction({ a: 'in', value: false } as unknown as A)
  }, [broke, doAction])

  return { view, isHost, hostGone, doAction }
}
