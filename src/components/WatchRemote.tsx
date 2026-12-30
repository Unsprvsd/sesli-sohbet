// The remote of the watch party, above "$ spend": one button that opens the bar, -10, pause, +10.
// It also listens to the keyboard: space = pause / play, left / right arrow = 10 seconds
// (for everyone in the party, as the buttons).
import { useEffect, useRef, useState } from 'react'
import { useSetting } from '../settings'
import { clock } from '../music/search'
import type { Watch } from '../watch/useWatch'

/** a jump with the arrows or the buttons (s) */
const STEP = 10

/** text fields keep their keys (a slider does not need them) */
const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el instanceof HTMLInputElement && el.type !== 'range'))

type Props = {
  watch: Watch
  /** no keys now (a window that wants them is open) */
  keysOff: boolean
  /** this key is push-to-talk */
  talkKey: string | null
}

export default function WatchRemote({ watch, keysOff, talkKey }: Props) {
  const { state: s, pos } = watch
  const [open, setOpen] = useSetting('watchRemote', false)
  /** the bar while I drag it */
  const [drag, setDrag] = useState<number | null>(null)
  const live = useRef({ watch, talkKey })
  live.current = { watch, talkKey }

  // only for people who watch: nobody else should stop the film by accident
  const keys = !keysOff && watch.mine && !!s?.dur
  useEffect(() => {
    if (!keys) return
    const on = (e: KeyboardEvent) => {
      if (!['Space', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.code === live.current.talkKey || typing(e.target)) return
      // space would also press the button I clicked last
      e.preventDefault()
      e.stopPropagation()
      if (e.type === 'keyup') return
      if (e.code !== 'Space') live.current.watch.nudge(e.code === 'ArrowLeft' ? -STEP : STEP)
      else if (!e.repeat) live.current.watch.toggle()
    }
    window.addEventListener('keydown', on, true)
    window.addEventListener('keyup', on, true)
    return () => {
      window.removeEventListener('keydown', on, true)
      window.removeEventListener('keyup', on, true)
    }
  }, [keys])

  if (!s) return null
  const drop = () => {
    if (drag !== null) watch.act({ pos: drag, jump: true })
    setDrag(null)
  }
  const at = drag ?? pos
  return (
    <div className="watch-remote">
      {open && (
        <div className="watch-remote-panel">
          <input
            className="watch-bar"
            type="range"
            min={0}
            max={Math.max(1, Math.floor(s.dur))}
            value={Math.floor(at)}
            disabled={!s.dur}
            onChange={(e) => setDrag(Number(e.target.value))}
            onPointerUp={drop}
            onKeyUp={drop}
            onBlur={drop}
            aria-label="Position"
          />
          <div className="music-controls">
            <button className="btn ghost" onClick={() => watch.nudge(-STEP)} disabled={!s.dur} title="Back 10 seconds · ←">
              -10
            </button>
            <button className="btn ghost" onClick={watch.toggle} disabled={!s.dur} title="For everyone · space">
              {s.playing ? 'pause' : 'play'}
            </button>
            <button className="btn ghost" onClick={() => watch.nudge(STEP)} disabled={!s.dur} title="Forward 10 seconds · →">
              +10
            </button>
          </div>
        </div>
      )}
      <button className={`shop-btn ${open ? 'open' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} title={s.title}>
        <span>watch party</span>
        <span className="cost">{s.wait ? 'waiting…' : s.dur ? `${s.playing ? '' : 'paused '}${clock(at)}` : ''}</span>
      </button>
    </div>
  )
}
