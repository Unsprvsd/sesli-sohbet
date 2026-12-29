// The golden goose: it appears by itself (rules: goose.ts, network: tree/useShared.ts).
import { useEffect, useRef } from 'react'
import { useShared, type Kind, type SharedArgs } from '../tree/useShared'
import { CHANCE_PER_MIN, CUT_POINTS, EGG_POINTS, canTake, newGoose, nextEgg } from './goose'

const GOOSE_KIND: Kind = { p: 'go', store: 'goose', max: 1, points: EGG_POINTS, cutPoints: CUT_POINTS, canTake, nextReady: (t, k, age) => nextEgg(t, k, age) }

export function useGoose(a: SharedArgs) {
  const { trees, hit, add, onEvent } = useShared(a, GOOSE_KIND)
  const live = useRef({ lead: a.isLeader, add })
  live.current = { lead: a.isLeader, add }
  useEffect(() => {
    const come = () => live.current.add(newGoose('g' + Math.random().toString(36).slice(2, 12), Math.floor(Math.random() * 4294967296), Date.now()))
    if (import.meta.env.DEV) (window as unknown as { __gooseCome?: () => boolean }).__gooseCome = come // dev only: do not wait 8 hours
    const t = window.setInterval(() => {
      if (live.current.lead && Math.random() < CHANCE_PER_MIN) come()
    }, 60_000)
    return () => window.clearInterval(t)
  }, [])
  return { goose: trees[0] ?? null, hit, onEvent }
}
