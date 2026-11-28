// Right panel (bottom half, only in the aquarium): the fish and how hungry they are.

import { useEffect, useState } from 'react'
import { fullness, growth, moodOf, type Tank } from '../aquarium/tank'

// a small word for the age; no numbers
const stage = (g: number) => (g < 0.34 ? ' · baby' : g < 1 ? ' · young' : '')

export default function FishList({ tank }: { tank: Tank }) {
  // re-render now and then so the bars move
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000)
    return () => clearInterval(t)
  }, [])

  const rows = tank.fish
    .map((f) => ({ f, full: fullness(f, now) }))
    .sort((a, b) => a.full - b.full)

  return (
    <div className="fish-box">
      <h2>Fish · {tank.fish.length}</h2>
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
