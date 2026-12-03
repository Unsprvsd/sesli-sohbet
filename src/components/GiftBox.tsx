import { useEffect, useRef, useState } from 'react'
import { GIFT_CHIPS } from '../useGifts'

/** Under a name in the online list: give that person some of my points. */
type Props = {
  name: string
  /** my points */
  points: number
  onSend: (amount: number) => void
  onClose: () => void
}

export default function GiftBox({ name, points, onSend, onClose }: Props) {
  const [amount, setAmount] = useState(() => Math.min(5, Math.max(1, points)))
  const ref = useRef<HTMLDivElement>(null)
  // Escape or a click somewhere else closes it
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !(e.target as Element).closest?.('.gift-name')) onClose()
    }
    document.addEventListener('keydown', key)
    document.addEventListener('mousedown', down)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('mousedown', down)
    }
  }, [onClose])

  const ok = amount >= 1 && amount <= points
  return (
    <div className="gift-box" ref={ref}>
      <small className="muted">
        send points to <b className="gift-to">{name}</b>
      </small>
      <div className="gift-row">
        <input
          className="bet-input gift-input"
          inputMode="numeric"
          value={amount || ''}
          aria-label="points to send"
          autoFocus
          onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '').slice(0, 5)) || 0)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && ok) onSend(amount)
          }}
        />
        <span className="muted">~v~</span>
      </div>
      <div className="gift-chips">
        {GIFT_CHIPS.map((c) => (
          <button key={c} className="btn ghost chip" disabled={c > points} onClick={() => setAmount(c)}>
            {c}
          </button>
        ))}
      </div>
      <button className="btn gift-send" disabled={!ok} onClick={() => onSend(amount)}>
        send {ok ? amount : ''} ~v~
      </button>
      <small className={ok ? 'muted' : 'warn-text'}>{points < 1 ? 'you have no points' : `you have ${points} ~v~`}</small>
    </div>
  )
}
