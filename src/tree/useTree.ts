// The shared tree of the main screen. No server: every browser keeps the tree (localStorage) and
// sends it when people come (lobby action 'gull', type tr-state). Clicks work like the animals:
// tr-hit -> the leader decides -> tr-caught (who got it). No answer in 2 s: the click counts.
// `gone` = ids of trees that were cut: a friend who was away must not bring an old tree back.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { GullListener, GullMsg } from '../lobby'
import { CUT, CUT_POINTS, FRUIT_POINTS, SEED_COST, ageOf, canTake, isReady, keepsFirst, mergeReady, newTree, nextReady, type Tree } from './tree'

const LEADER_TIMEOUT = 2000
/** after this long here, my own age of the tree counts (before: the one of the others) */
const NEWCOMER_MS = 20_000
const MAX_GONE = 20

type Saved = { tree: Tree | null; gone: string[] }
/** something to show: a fruit was picked (k) or the tree was cut (k = CUT) */
export type TreeEvent = { tree: Tree; k: number; uid: string }

type Args = {
  srv: string
  selfId: string
  isLeader: boolean
  peopleKey: string
  sendGull: (msg: GullMsg) => void
  onGull: (fn: GullListener) => () => void
  addScore: (delta: number) => void
}

function load(key: string): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null') as Saved | null
    const gone = Array.isArray(v?.gone) ? v.gone.filter((s) => typeof s === 'string').slice(-MAX_GONE) : []
    const t = v?.tree
    const ok = t && typeof t.id === 'string' && [t.seed, t.x, t.born].every(Number.isFinite) && isReady(t.ready)
    return { tree: ok ? t : null, gone }
  } catch {
    return { tree: null, gone: [] }
  }
}

export function useTree(a: Args) {
  const key = `sesli-sohbet:tree:${a.srv}`
  const [saved, setSaved] = useState<Saved>(() => load(key))
  const ref = useRef(saved)
  const live = useRef(a)
  live.current = a
  const since = useRef(Date.now())
  const synced = useRef(false)
  /** fruits / trees already given to someone */
  const taken = useRef(new Set<string>())
  const events = useRef(new Set<(e: TreeEvent) => void>())

  const save = useCallback(
    (tree: Tree | null, gone = ref.current.gone) => {
      const v = { tree, gone: gone.slice(-MAX_GONE) }
      ref.current = v
      setSaved(v)
      try {
        localStorage.setItem(key, JSON.stringify(v))
      } catch {
        /* storage blocked: only for this visit */
      }
    },
    [key],
  )

  const sendState = useCallback(() => {
    const { tree, gone } = ref.current
    if (!tree && !gone.length) return
    live.current.sendGull({
      t: 'tr-state', gone,
      id: tree?.id ?? '', seed: tree?.seed ?? 0, x: tree?.x ?? 0, ready: tree?.ready ?? [],
      age: tree ? Math.round(ageOf(tree, Date.now()) * 10) / 10 : 0,
    })
  }, [])
  // an answer to someone with an old tree: a little later, once
  const answerTimer = useRef(0)
  const answer = useCallback(() => {
    window.clearTimeout(answerTimer.current)
    answerTimer.current = window.setTimeout(sendState, 200 + Math.random() * 800)
  }, [sendState])
  useEffect(() => () => window.clearTimeout(answerTimer.current), [])

  // someone came: send what I know
  useEffect(() => {
    const t = window.setTimeout(sendState, 1000 + Math.random() * 2000)
    return () => window.clearTimeout(t)
  }, [a.peopleKey, sendState])

  /** it is decided: `uid` gets the fruit f at place k / the wood of the tree */
  const give = useCallback(
    (id: string, k: number, f: number, r: number, uid: string) => {
      const mark = `${id}:${k}:${k === CUT ? 0 : f}`
      if (taken.current.has(mark)) return
      taken.current.add(mark)
      const { tree, gone } = ref.current
      const here = tree?.id === id ? tree : null
      if (k === CUT) save(here ? null : tree, gone.includes(id) ? gone : [...gone, id])
      else if (here) save({ ...here, ready: here.ready.map((v, i) => (i === k ? Math.max(v, r) : v)) })
      if (here) for (const fn of events.current) fn({ tree: here, k, uid })
      if (uid && uid === live.current.selfId) live.current.addScore(k === CUT ? CUT_POINTS : FRUIT_POINTS)
    },
    [save],
  )

  /** check a click and tell everyone who got it */
  const decide = useCallback(
    (id: string, k: number, f: number, uid: string) => {
      const { tree } = ref.current
      const now = Date.now()
      if (!tree || tree.id !== id || !canTake(tree, k, f, ageOf(tree, now))) return
      const r = k === CUT ? 0 : nextReady(tree, k, ageOf(tree, now))
      live.current.sendGull({ t: 'tr-caught', id, uid, k, f, r })
      give(id, k, f, r, uid)
    },
    [give],
  )

  /** I clicked the fruit at place k (or CUT) */
  const hit = useCallback(
    (k: number) => {
      const { tree } = ref.current
      const L = live.current
      if (!tree || !L.selfId) return
      const { id } = tree
      const f = k === CUT ? 0 : tree.ready[k]
      if (L.isLeader) return decide(id, k, f, L.selfId)
      L.sendGull({ t: 'tr-hit', id, k, f })
      // no leader who knows the tree (older version, just left): then it is mine if still there
      window.setTimeout(() => {
        if (!taken.current.has(`${id}:${k}:${f}`)) decide(id, k, f, live.current.selfId)
      }, LEADER_TIMEOUT)
    },
    [decide],
  )

  const plant = useCallback(
    (x: number) => {
      if (ref.current.tree) return false
      const id = 't' + Math.random().toString(36).slice(2, 12)
      synced.current = true
      live.current.addScore(-SEED_COST)
      save(newTree(id, Math.floor(Math.random() * 4294967296), Math.round(x * 1000) / 1000, Date.now()))
      sendState()
      return true
    },
    [save, sendState],
  )

  useEffect(
    () =>
      a.onGull((msg, from) => {
        if (msg.t === 'tr-hit') {
          if (live.current.isLeader) decide(msg.id, msg.k, msg.f, from)
        } else if (msg.t === 'tr-caught') give(msg.id, msg.k, msg.f, msg.r, msg.uid)
        else if (msg.t === 'tr-state') {
          let { tree, gone } = ref.current
          const now = Date.now()
          const theirs: Tree = { id: msg.id, seed: msg.seed, x: msg.x, born: now - msg.age * 1000, ready: msg.ready }
          if (msg.id && gone.includes(msg.id)) answer() // they still have a tree that was cut
          else if (msg.id && !tree) {
            tree = theirs
            synced.current = true
          } else if (msg.id && tree && tree.id === msg.id) {
            tree = { ...tree, ready: mergeReady(tree.ready, msg.ready) }
            // I just came: the others know its age better (my PC clock may have been changed)
            if (!synced.current && now - since.current < NEWCOMER_MS) tree.born = theirs.born
            synced.current = true
          } else if (msg.id && tree) {
            // two trees: the older one stays, the other seed is paid back
            const mineStays = keepsFirst({ id: tree.id, age: ageOf(tree, now) }, { id: msg.id, age: msg.age })
            gone = [...gone, mineStays ? msg.id : tree.id]
            if (mineStays) answer()
            else {
              if (tree.mine) live.current.addScore(SEED_COST)
              tree = theirs
            }
          }
          gone = [...new Set([...gone, ...msg.gone])]
          if (tree && gone.includes(tree.id)) tree = null
          save(tree, gone)
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [a.onGull, decide, give, answer, save],
  )

  // dev only: tests make the tree older
  if (import.meta.env.DEV)
    (window as unknown as { __tree?: object }).__tree = {
      get: () => ref.current,
      older: (s: number) => {
        const { tree } = ref.current
        if (tree) save({ ...tree, born: tree.born - s * 1000 })
      },
    }

  const onEvent = useCallback((fn: (e: TreeEvent) => void) => {
    events.current.add(fn)
    return () => void events.current.delete(fn)
  }, [])

  return { tree: saved.tree, hit, plant, onEvent }
}
