// Right panel (bottom half, only in the aquarium): the fish and how hungry they are.

import { useEffect, useState } from 'react'
import { fullness, growth, moodOf, type Tank } from '../aquarium/tank'

// a small word for the age; no numbers
const stage = (g: number) => (g < 0.34 ? ' · baby' : g < 1 ? ' · young' : '')

/** the tank's look (decor seed). After paying "new tank" in "$ spend": new / standard = try a
 *  tank, < > = back and forth through the tried ones; everyone in the aquarium watches the try
 *  ("X is choosing", aqua 'peek'), keep = it stays for everyone (uses up the payment). */
export type LayoutControls = {
  seed: number
  /** who picked the current look */
  by?: string
  preview: boolean
  /** paid for a new tank, not kept yet: show new / keep */
  paid: boolean
  /** a note to show (e.g. how to go on) */
  msg: string
  onNew: () => void
  /** the standard tank (seed 0) as the next try */
  onStandard: () => void
  /** go back / forward through the tanks I tried */
  onPrev: () => void
  onNext: () => void
  /** where I am in the tried tanks (i of n), when there is more than one */
  hist?: { i: number; n: number }
  /** someone else is choosing a new tank right now (their name): we see their try */
  choosing?: string
  onKeep: () => void
}

export default function FishList({ tank, layout }: { tank: Tank | null; layout?: LayoutControls }) {
  // re-render now and then so the bars move
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(t)
  }, [])

  const rows = (tank?.fish ?? [])
    .map((f) => ({ f, full: fullness(f, now) }))
    .sort((a, b) => a.full - b.full)

  return (
    <div className="fish-box">
      {layout && (
        <div className="tank-layout">
          <small>
            tank {layout.seed ? `#${layout.seed}` : 'standard'}
            {layout.preview ? ' · preview (everyone sees it)' : layout.choosing ? ` · ${layout.choosing} is choosing` : layout.by ? ` · ${layout.by}` : ''}
            {layout.hist && ` (${layout.hist.i + 1} / ${layout.hist.n})`}
          </small>
          {layout.paid && (
            <span>
              <button type="button" onClick={layout.onPrev} disabled={!layout.hist || layout.hist.i <= 0} title="the tank before" aria-label="previous tank">&lt;</button>
              <button type="button" onClick={layout.onNext} disabled={!layout.hist || layout.hist.i >= layout.hist.n - 1} title="the tank after" aria-label="next tank">&gt;</button>
              <button type="button" onClick={layout.onNew} title="another random tank (everyone watches; keep decides)">new</button>
              <button type="button" onClick={layout.onStandard} disabled={layout.seed === 0} title="the standard tank (everyone watches; keep decides)">standard</button>
              <button type="button" onClick={layout.onKeep} disabled={!layout.preview} title="everyone sees this tank">keep</button>
            </span>
          )}
        </div>
      )}
      {layout?.msg && <div className="tank-layout-msg">{layout.msg}</div>}
      <h2>Fish · {tank?.fish.length ?? 0}</h2>
      {rows.length === 0 && <div className="fish-empty">no fish yet</div>}
      <ul className="fish-list">
        {rows.map(({ f, full }) => {
          const mood = moodOf(full)
          return (
            <li key={f.id} title={`hunger: ${Math.round(full * 100)}% full`}>
              <div className="fish-top">
                <b className="fish-name">{f.name}</b>
                <small>{f.kind}{stage(growth(f, now))}</small>
                <span className="fish-mood">{mood}</span>
              </div>
              <div className="fish-bar">
                <div
                  className={`fish-fill ${mood === 'hungry' || mood === 'sad' ? 'low' : ''}`}
                  style={{ width: `${Math.round(full * 100)}%` }}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
