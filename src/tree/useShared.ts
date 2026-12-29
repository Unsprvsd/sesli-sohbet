// Shared things that live on the main screen and give points: the trees (useTree.ts) and the golden
// goose (goose/useGoose.ts). `Kind` says how they differ; the words here are the tree's
// (fruit = egg, cutting the tree = cutting the goose).
// No server: every browser keeps them (localStorage) and sends them when people come (lobby action
// 'gull', type tr-state / go-state, one message each). Clicks work like the animals:
// tr-hit -> the leader decides -> tr-caught (who got it). No answer in 2 s: the click counts.
// `gone` = ids of trees that were cut: a friend who was away must not bring an old tree back.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { GullListener, GullMsg } from '../lobby'
import { CUT, ageOf, isReady, mergeReady, youngest, type Tree } from './tree'

const LEADER_TIMEOUT = 2000
/** after this long here, my own age of the tree counts (before: the one of the others) */
const NEWCOMER_MS = 20_000
const MAX_GONE = 20

export type Kind = {
  /** name of the messages */
  p: 'tr' | 'go'
  /** name in localStorage */
  store: string
  /** at most this many at once */
  max: number
  points: number
  cutPoints: number
  /** may this click count now? (f = ready age of the clicked fruit) */
  canTake: (t: Tree, k: number, f: number, age: number) => boolean
  /** the fruit at place k is taken: when is the next one ready */
  nextReady: (t: Tree, k: number, age: number) => number
}

type Saved = { trees: Tree[]; gone: string[] }
/** something to show: a fruit was picked (k) or the tree was cut (k = CUT) */
export type TreeEvent = { tree: Tree; k: number; uid: string }

export type SharedArgs = {
  srv: string
  selfId: string
  isLeader: boolean
  peopleKey: string
  sendGull: (msg: GullMsg) => void
  onGull: (fn: GullListener) => () => void
  addScore: (delta: number) => void
}

function load(key: string, max: number): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(key) || 'null') as Saved | null
    const gone = Array.isArray(v?.gone) ? v.gone.filter((s) => typeof s === 'string').slice(-MAX_GONE) : []
    const ok = (t: Tree) => t && typeof t.id === 'string' && [t.seed, t.x, t.born].every(Number.isFinite) && isReady(t.ready)
    return { trees: Array.isArray(v?.trees) ? v.trees.filter(ok).slice(0, max) : [], gone }
  } catch {
    return { trees: [], gone: [] }
  }
}

export function useShared(a: SharedArgs, kind: Kind) {
  const key = `sesli-sohbet:${kind.store}:${a.srv}`
  const [saved, setSaved] = useState<Saved>(() => load(key, kind.max))
  const ref = useRef(saved)
  const live = useRef(a)
  live.current = a
  const since = useRef(Date.now())
  /** trees whose age I do not take from others any more */
  const synced = useRef(new Set<string>())
  /** fruits / trees already given to someone */
  const taken = useRef(new Set<string>())
  const events = useRef(new Set<(e: TreeEvent) => void>())

  const save = useCallback(
    (trees: Tree[], gone = ref.current.gone) => {
      const v = { trees, gone: gone.slice(-MAX_GONE) }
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
    const { trees, gone } = ref.current
    const { sendGull } = live.current
    for (const { id, seed, x, ready, born } of trees)
      sendGull({ t: `${kind.p}-state`, gone, id, seed, x, ready, age: Math.round(Math.max(0, Date.now() - born) / 100) / 10 })
    if (!trees.length && gone.length) sendGull({ t: `${kind.p}-state`, gone, id: '', seed: 0, x: 0, ready: [], age: 0 })
  }, [kind])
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
      const { trees, gone } = ref.current
      const here = trees.find((t) => t.id === id)
      if (k === CUT) save(trees.filter((t) => t !== here), gone.includes(id) ? gone : [...gone, id])
      else if (here) save(trees.map((t) => (t === here ? { ...t, ready: t.ready.map((v, i) => (i === k ? Math.max(v, r) : v)) } : t)))
      if (here) for (const fn of events.current) fn({ tree: here, k, uid })
      if (uid && uid === live.current.selfId) live.current.addScore(k === CUT ? kind.cutPoints : kind.points)
    },
    [save, kind],
  )

  /** check a click and tell everyone who got it */
  const decide = useCallback(
    (id: string, k: number, f: number, uid: string) => {
      const tree = ref.current.trees.find((t) => t.id === id)
      const now = Date.now()
      if (!tree || !kind.canTake(tree, k, f, ageOf(tree, now))) return
      const r = k === CUT ? 0 : kind.nextReady(tree, k, ageOf(tree, now))
      live.current.sendGull({ t: `${kind.p}-caught`, id, uid, k, f, r })
      give(id, k, f, r, uid)
    },
    [give, kind],
  )

  /** I clicked the fruit at place k (or CUT) of tree `id` */
  const hit = useCallback(
    (id: string, k: number) => {
      const tree = ref.current.trees.find((t) => t.id === id)
      const L = live.current
      if (!tree || !L.selfId) return
      const f = k === CUT ? 0 : tree.ready[k]
      if (L.isLeader) return decide(id, k, f, L.selfId)
      L.sendGull({ t: `${kind.p}-hit`, id, k, f })
      // no leader who knows the tree (older version, just left): then it is mine if still there
      window.setTimeout(() => {
        if (!taken.current.has(`${id}:${k}:${f}`)) decide(id, k, f, live.current.selfId)
      }, LEADER_TIMEOUT)
    },
    [decide, kind],
  )

  /** a new one (I planted it / it appeared here). False = there are enough already. */
  const add = useCallback(
    (tree: Tree) => {
      const { trees } = ref.current
      if (trees.length >= kind.max) return false
      synced.current.add(tree.id)
      save([...trees, tree])
      sendState()
      return true
    },
    [save, sendState, kind],
  )

  useEffect(
    () =>
      a.onGull((msg, from) => {
        if (msg.t === 'tr-hit' || msg.t === 'go-hit') {
          if (msg.t !== `${kind.p}-hit`) return
          if (live.current.isLeader) decide(msg.id, msg.k, msg.f, from)
        } else if (msg.t === 'tr-caught' || msg.t === 'go-caught') {
          if (msg.t === `${kind.p}-caught`) give(msg.id, msg.k, msg.f, msg.r, msg.uid)
        } else if ((msg.t === 'tr-state' || msg.t === 'go-state') && msg.t === `${kind.p}-state`) {
          let { trees, gone } = ref.current
          const now = Date.now()
          const known = trees.find((t) => t.id === msg.id)
          if (msg.id && gone.includes(msg.id)) answer() // they still have a tree that was cut
          else if (known) {
            // I just came: the others know its age better (my PC clock may have been changed)
            const learn = !synced.current.has(msg.id) && now - since.current < NEWCOMER_MS
            synced.current.add(msg.id)
            const born = learn ? now - msg.age * 1000 : known.born
            trees = trees.map((t) => (t === known ? { ...t, born, ready: mergeReady(t.ready, msg.ready) } : t))
          } else if (msg.id) {
            synced.current.add(msg.id)
            trees = [...trees, { id: msg.id, seed: msg.seed, x: msg.x, born: now - msg.age * 1000, ready: msg.ready }]
            if (trees.length > kind.max) {
              // one too many: the youngest goes, its seed is paid back to whoever planted it
              const { id } = youngest(trees.map((t) => ({ id: t.id, age: ageOf(t, now) })))
              const back = trees.find((t) => t.id === id)?.paid
              if (back) live.current.addScore(back)
              trees = trees.filter((t) => t.id !== id)
              gone = [...gone, id]
              if (id === msg.id) answer()
            }
          }
          gone = [...new Set([...gone, ...msg.gone])]
          save(trees.filter((t) => !gone.includes(t.id)), gone)
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [a.onGull, decide, give, answer, save, kind],
  )

  // dev only: tests make the trees older
  if (import.meta.env.DEV)
    (window as unknown as Record<string, object>)[`__${kind.store}`] = {
      get: () => ref.current,
      older: (s: number) => {
        save(ref.current.trees.map((t) => ({ ...t, born: t.born - s * 1000 })))
      },
    }

  const onEvent = useCallback((fn: (e: TreeEvent) => void) => {
    events.current.add(fn)
    return () => void events.current.delete(fn)
  }, [])

  return { trees: saved.trees, hit, add, onEvent }
}
