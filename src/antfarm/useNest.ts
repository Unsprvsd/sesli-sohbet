import { useEffect, useRef } from 'react'
import type { OnlineUser } from '../lobby'
import type { Farm } from './farm'
import { nestEngine } from './nestEngine'
import type { NestDelta } from './nestSave'
import type { NestListener, NestMsg } from './nestMsg'

const SEND_MS = 350

type Args = {
  srv: string
  farm: Farm
  users: OnlineUser[]
  selfId: string
  isAdmin: boolean
  /** I am in the ant farm now */
  inside: boolean
  send: (msg: NestMsg, to?: string) => void
  listen: (fn: NestListener) => () => void
}

/** One nest for everyone: it runs (and is saved) in the admin's browser as long as the admin is online,
 *  also when the admin is somewhere else in the app. The others get the whole nest once, then only what changes. */
export function useNest({ srv, farm, users, selfId, isAdmin, inside, send, listen }: Args) {
  // (the admin in two tabs: the smaller id runs it)
  const leader = [...users.filter((u) => u.admin).map((u) => u.id), ...(isAdmin && selfId ? [selfId] : [])].sort()[0] ?? ''
  const lead = isAdmin && leader === selfId
  const made = farm.made > 0
  const viewers = users.filter((u) => u.env === 'antfarm' && u.id !== selfId).map((u) => u.id).sort().join(',')
  const live = useRef({ leader, lead, viewers, inside })
  live.current = { leader, lead, viewers, inside }

  useEffect(() => nestEngine.setFarm(farm), [farm])

  // who needs a nest here: the admin always, the others while they look at it
  useEffect(() => {
    if (made && (lead || inside)) nestEngine.open(srv, lead, isAdmin)
    else nestEngine.close()
  }, [srv, made, lead, inside, isAdmin])
  useEffect(() => () => nestEngine.close(), [srv])

  // ---- admin: tell the others
  useEffect(() => {
    if (!lead || !made) return
    const run = Math.random().toString(36).slice(2, 10)
    let seq = 0
    const tell = () => {
      const d = nestEngine.delta()
      if (!d) return false
      seq++
      for (const id of live.current.viewers.split(',')) if (id) send({ t: 'delta', run, seq, d }, id)
      return true
    }
    const timer = window.setInterval(() => {
      if (live.current.viewers) tell()
    }, SEND_MS)
    const off = listen((m, from) => {
      if (m.t !== 'ask') return
      // first the last news to everyone, so that the whole nest is exactly "after number seq"
      if (!tell()) return
      const nest = nestEngine.save()
      if (nest) send({ t: 'full', run, seq, nest }, from)
    })
    return () => {
      window.clearInterval(timer)
      off()
    }
  }, [lead, made, send, listen])

  // ---- everyone else: ask for the nest, then follow
  useEffect(() => {
    if (lead || !inside || !made || !leader) return
    let run = '', seq = -1, asked = 0
    /** news that came while I wait for the whole nest */
    let early: { run: string; seq: number; d: NestDelta }[] = []
    const ask = () => {
      asked = Date.now()
      send({ t: 'ask' }, leader)
    }
    ask()
    const timer = window.setInterval(() => {
      if (seq < 0 && Date.now() - asked > 3500) ask()
    }, 1000)
    const off = listen((m, from) => {
      if (from !== live.current.leader) return // only the admin's word counts
      if (m.t === 'full') {
        nestEngine.replace(srv, m.nest)
        run = m.run
        seq = m.seq
        for (const e of early) if (e.run === run && e.seq === seq + 1 && nestEngine.apply(e.d)) seq = e.seq
        early = []
      } else if (m.t === 'delta') {
        if (seq >= 0 && m.run === run && m.seq === seq + 1 && nestEngine.apply(m.d)) {
          seq = m.seq
          return
        }
        if (seq >= 0 && m.run === run && m.seq <= seq) return // old news
        // something is missing (or the admin's page was reloaded): the whole nest again
        early = [...early, { run: m.run, seq: m.seq, d: m.d }].slice(-40)
        if (seq >= 0) {
          seq = -1
          if (Date.now() - asked > 1500) ask()
        }
      }
    })
    return () => {
      window.clearInterval(timer)
      off()
    }
  }, [srv, lead, inside, made, leader, send, listen])
}
