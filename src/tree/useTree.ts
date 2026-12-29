// The shared trees: bought as a seed, planted by a click (rules: tree.ts, network: useShared.ts).
import { useCallback } from 'react'
import { CUT_POINTS, FRUIT_POINTS, MAX_TREES, canTake, freeX, newTree, nextReady, seedCost } from './tree'
import { useShared, type Kind, type SharedArgs } from './useShared'

export type { TreeEvent } from './useShared'

const TREES: Kind = { p: 'tr', store: 'tree', max: MAX_TREES, points: FRUIT_POINTS, cutPoints: CUT_POINTS, canTake, nextReady: (t, k, age) => nextReady(t, k, age) }

export function useTree(a: SharedArgs) {
  const { trees, hit, add, onEvent } = useShared(a, TREES)
  const { addScore } = a
  const plant = useCallback(
    (x: number) => {
      const paid = seedCost(trees.length)
      const at = Math.round(freeX(x, trees.map((t) => t.x)) * 1000) / 1000
      const ok = add(newTree('t' + Math.random().toString(36).slice(2, 12), Math.floor(Math.random() * 4294967296), at, Date.now(), paid))
      if (ok) addScore(-paid)
      return ok
    },
    [trees, add, addScore],
  )
  return { trees, hit, plant, onEvent }
}
