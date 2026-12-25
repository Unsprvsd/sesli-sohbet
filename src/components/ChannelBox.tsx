import { useEffect, useRef, useState } from 'react'
import type { Channel } from '../server'

/** What the admin wants to do with a voice room / text channel */
export type ChannelAsk = {
  what: 'add' | 'rename' | 'delete'
  kind: 'voice' | 'text'
  /** the channel to rename / delete */
  ch?: Channel
  /** height of the button that was clicked (px): the panel opens next to it */
  y: number
}

type Props = {
  ask: ChannelAsk
  maxLength: number
  /** why this is not possible now (list full, last one) */
  blocked?: string
  /** the name is '' for a delete */
  onOk: (name: string) => void
  onClose: () => void
}

/** Small panel beside the sidebar (like the music bot): name a room, or confirm a delete. */
export default function ChannelBox({ ask, maxLength, blocked, onOk, onClose }: Props) {
  const [name, setName] = useState(ask.ch?.name ?? '')
  const ref = useRef<HTMLFormElement>(null)
  const thing = ask.kind === 'voice' ? 'voice room' : 'text channel'
  const del = ask.what === 'delete'
  const ok = !blocked && (del || (!!name.trim() && name.trim() !== ask.ch?.name))

  // Escape or a click somewhere else closes it (its own + / edit / del buttons decide themselves)
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    const down = (e: MouseEvent) => {
      const t = e.target as Element
      if (!ref.current?.contains(t) && !t.closest?.('[data-ask]')) onClose()
    }
    document.addEventListener('keydown', key)
    document.addEventListener('mousedown', down)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('mousedown', down)
    }
  }, [onClose])

  return (
    <form
      ref={ref}
      className="music-box channel-box"
      style={{ '--y': `${Math.round(ask.y)}px` } as React.CSSProperties}
      role="dialog"
      aria-label={`${ask.what} ${thing}`}
      onSubmit={(e) => {
        e.preventDefault()
        if (ok) onOk(name)
      }}
    >
      <div className="music-head">
        <span>
          <b>{ask.what === 'add' ? `new ${thing}` : `${ask.what} ${thing}`}</b>
          {ask.ch && <small className="muted"> · {ask.ch.name}</small>}
        </span>
        <button type="button" className="link" onClick={onClose} title="Close · Esc">
          close
        </button>
      </div>
      {blocked ? (
        <small className="warn-text">{blocked}</small>
      ) : del ? (
        <div className="channel-row">
          <small className="muted">delete it for everyone?</small>
          <button className="btn channel-del" autoFocus>
            delete
          </button>
        </div>
      ) : (
        <div className="channel-row">
          <input value={name} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()} maxLength={maxLength} placeholder="name" aria-label="name" autoFocus />
          <button className="btn" disabled={!ok}>
            {ask.what === 'add' ? 'create' : 'save'}
          </button>
        </div>
      )}
    </form>
  )
}
