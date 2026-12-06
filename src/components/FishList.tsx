// Right panel (bottom half, only in the aquarium): the fish and how hungry they are.

import { useEffect, useState } from 'react'
import { fullness, growth, moodOf, type Tank } from '../aquarium/tank'

// a small word for the age; no numbers
const stage = (g: number) => (g < 0.34 ? ' · baby' : g < 1 ? ' · young' : '')

/** the tank's look (decor seed) + buttons: new / standard / back = preview on my screen (free),
 *  keep = everyone sees it (costs `price` points) */
export type LayoutControls = {
  seed: number
  /** who picked the current look */
  by?: string
  preview: boolean
  price: number
  canPay: boolean
  /** answer / problem to show (e.g. "no answer from the admin") */
  msg: string
  onNew: () => void
  onKeep: () => void
  onBack: () => void
  onStandard: () => void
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
        <div className="tank-layout" title={`'new' and 'standard' show a tank on your screen only (free); 'keep' shows it to everyone for ${layout.price} points.`}>
          <small>
            tank {layout.seed ? `#${layout.seed}` : 'standard'}
            {layout.preview ? ' · preview' : layout.by ? ` · ${layout.by}` : ''}
          </small>
          <span>
            <button type="button" onClick={layout.onNew}>new</button>
            {layout.preview && (
              <button type="button" onClick={layout.onKeep} disabled={!layout.canPay} title={layout.canPay ? `everyone sees this tank (${layout.price} points)` : `needs ${layout.price} points`}>
                keep · {layout.price}
              </button>
            )}
            {layout.preview && <button type="button" onClick={layout.onBack}>back</button>}
            {!layout.preview && layout.seed !== 0 && <button type="button" onClick={layout.onStandard}>standard</button>}
          </span>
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
