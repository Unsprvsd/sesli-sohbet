// Joining the lobby shouts "I am here" only in the first seconds; the next time comes a minute
// later. If the first connection fails (a lost message, a slow router), two people sit in the
// same server and do not see each other — until one of them reloads the page. This hook does
// that "reload" by itself: it joins the lobby again when
//  - I see nobody (nothing can be lost by joining again), or
//  - I am new here and somebody I see is connected to a person I do not see, or
//  - I HEAR somebody in the voice room who is not in the list: then a connection is possible, so
//    it never gives up. (A short internet break can cut the lobby but not the voice.)
// Without such a sign the tries get rare: then I am really alone, or the two routers cannot connect.

import { useEffect, useRef, useState } from 'react'
import type { LobbyStatus, OnlineUser } from './lobby'

/** waiting times before each new try. A slow but working connection needs a few seconds, so
 *  never shorter than this. */
const ALONE_MS = [12_000, 18_000, 30_000, 45_000]
const MISSING_MS = [18_000, 25_000, 40_000]
/** after these: every ... for somebody I hear / when I am alone and hear nobody */
const HEARD_MS = 60_000
const QUIET_MS = 180_000
/** only a newcomer joins again for ONE missing person (the others keep their connections) */
const NEW_MS = 150_000
/** two people must not try in the same moment again and again */
const JITTER_MS = 5_000

export function useFindPeople(users: OnlineUser[], status: LobbyStatus, selfId: string, heard: string, rejoin: () => void) {
  const [tries, setTries] = useState(0)
  const cameAt = useRef(Date.now())
  /** my ids before I joined again: others may still list them for a moment */
  const oldIds = useRef(new Set<string>())
  if (selfId) oldIds.current.add(selfId)
  const rejoinRef = useRef(rejoin)
  rejoinRef.current = rejoin

  const others = users.filter((u) => !u.self)
  const seen = new Set(users.map((u) => u.id))
  const unseen = heard.split(',').filter((id) => id && !seen.has(id) && !oldIds.current.has(id))
  const missing = [...new Set([...unseen, ...others.flatMap((u) => (Array.isArray(u.sees) ? u.sees : []))])]
    .filter((id) => typeof id === 'string' && !seen.has(id) && !oldIds.current.has(id))
    .sort()
    .join()
  const alone = !others.length
  const hear = unseen.length > 0

  // everybody is here (stays so for a moment): the next problem gets all its tries again
  const fine = !alone && !missing
  useEffect(() => {
    if (!fine) return
    const t = window.setTimeout(() => setTries(0), 5000)
    return () => window.clearTimeout(t)
  }, [fine])

  const wait = alone ? (ALONE_MS[tries] ?? (hear ? HEARD_MS : QUIET_MS)) : missing ? (MISSING_MS[tries] ?? (hear ? HEARD_MS : undefined)) : undefined
  useEffect(() => {
    if (status !== 'online' || wait === undefined) return
    if (!alone && !hear && Date.now() - cameAt.current > NEW_MS) return
    const t = window.setTimeout(() => {
      setTries((n) => n + 1)
      rejoinRef.current()
    }, wait + Math.random() * JITTER_MS)
    return () => window.clearTimeout(t)
  }, [status, alone, missing, hear, wait, tries, selfId])

  // I come back to this tab and see nobody: look again
  const aloneRef = useRef(alone)
  aloneRef.current = alone
  useEffect(() => {
    const back = () => {
      if (!document.hidden && aloneRef.current) setTries((n) => (n >= ALONE_MS.length ? 0 : n))
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])

  /** still trying to find someone */
  return alone && (hear || tries < ALONE_MS.length)
}
