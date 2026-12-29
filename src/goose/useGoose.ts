// The golden goose: it comes by itself, 1-8 hours after the last one was cut (rules: goose.ts, network:
// tree/useShared.ts). The countdown is shared too: every browser keeps it and tells it (message
// go-next, seconds LEFT, never a clock time) when people come. It also runs while nobody is online.
import { useCallback, useEffect, useRef } from 'react'
import { CUT } from '../tree/tree'
import { useShared, type Kind, type SharedArgs } from '../tree/useShared'
import { CUT_POINTS, EGG_POINTS, WAIT_S, canTake, mergeNext, newGoose, nextEgg, waitS, type Next } from './goose'

const GOOSE_KIND: Kind = { p: 'go', store: 'goose', max: 1, points: EGG_POINTS, cutPoints: CUT_POINTS, canTake, nextReady: (t, k, age) => nextEgg(t, k, age) }
const TICK_MS = 10_000
/** first hear what the others know, only then decide that a goose comes */
const LISTEN_MS = 30_000

export function useGoose(a: SharedArgs) {
  const { trees, hit, add, onEvent } = useShared(a, GOOSE_KIND)
  const goose = trees[0] ?? null
  const key = `sesli-sohbet:gooseNext:${a.srv}`
  const live = useRef({ ...a, add, goose })
  live.current = { ...a, add, goose }
  const next = useRef<Next | null>(null)

  const keep = useCallback(
    (v: Next) => {
      next.current = v
      try {
        localStorage.setItem(key, JSON.stringify(v))
      } catch {
        /* storage blocked: only for this visit */
      }
    },
    [key],
  )
  const tell = useCallback(() => {
    const v = next.current
    if (v) live.current.sendGull({ t: 'go-next', id: '', n: v.n, left: Math.max(0, Math.round((v.at - Date.now()) / 1000)) })
  }, [])

  // my own countdown: the saved one, or a new one
  useEffect(() => {
    let v: Next | null = null
    try {
      v = JSON.parse(localStorage.getItem(key) || 'null')
    } catch {
      /* bad storage */
    }
    const ok = v && Number.isInteger(v.n) && v.n >= 0 && Number.isFinite(v.at)
    // (a PC clock that was set back must not make it later than allowed)
    keep(ok ? { n: v!.n, at: Math.min(v!.at, Date.now() + WAIT_S[1] * 1000) } : { n: 0, at: Date.now() + waitS(String(Math.random())) * 1000 })
  }, [key, keep])

  // it was cut: the next countdown starts, the same on every screen
  useEffect(
    () =>
      onEvent((e) => {
        if (e.k !== CUT) return
        keep({ n: (next.current?.n ?? 0) + 1, at: Date.now() + waitS(e.tree.id) * 1000 })
      }),
    [onEvent, keep],
  )
  const { onGull } = a
  useEffect(
    () =>
      onGull((msg) => {
        if (msg.t === 'go-next') keep(mergeNext(next.current, { n: msg.n, at: Date.now() + msg.left * 1000 }))
      }),
    [onGull, keep],
  )
  // someone came: tell them
  useEffect(() => {
    const t = window.setTimeout(tell, 1000 + Math.random() * 2000)
    return () => window.clearTimeout(t)
  }, [a.peopleKey, tell])

  useEffect(() => {
    const since = Date.now()
    const come = () => live.current.add(newGoose('g' + Math.random().toString(36).slice(2, 12), Math.floor(Math.random() * 4294967296), Date.now()))
    if (import.meta.env.DEV) {
      // dev only: tests do not wait for hours
      const w = window as unknown as { __gooseCome?: () => boolean; __gooseNext?: object }
      w.__gooseCome = come
      w.__gooseNext = { get: () => next.current, left: (s: number) => next.current && keep({ ...next.current, at: Date.now() + s * 1000 }) }
    }
    const t = window.setInterval(() => {
      const { isLeader, goose } = live.current
      const now = Date.now()
      if (isLeader && !goose && next.current && now >= next.current.at && now - since > LISTEN_MS) come()
    }, TICK_MS)
    return () => window.clearInterval(t)
  }, [keep])
  return { goose, hit, onEvent }
}
