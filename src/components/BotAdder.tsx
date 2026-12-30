// The + next to a voice room's bell: brings the music bot or a watch party into the room.
// What is already there is not in the list; with both there, the + is gone.
import { useEffect, useRef, useState } from 'react'

export type BotItem = { name: string; symbol: string; onPick: () => void }

export default function BotAdder({ items }: { items: BotItem[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!items.length) return null
  return (
    <span className="bot-adder" ref={ref}>
      <button className={`room-alert ${open ? 'on' : ''}`} onClick={() => setOpen((o) => !o)} title="Music bot, watch party" aria-label="Add to this room" aria-expanded={open}>
        <svg className="set-icon" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 3v10M3 8h10" />
        </svg>
      </button>
      {open && (
        <span className="bot-menu">
          {items.map((i) => (
            <button
              key={i.name}
              className="game-pick"
              onClick={() => {
                setOpen(false)
                i.onPick()
              }}
            >
              <span>
                <span className="bot-symbol">{i.symbol}</span> {i.name}
              </span>
            </button>
          ))}
        </span>
      )}
    </span>
  )
}
