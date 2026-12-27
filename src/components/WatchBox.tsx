// The watch party panel (same place as the music bot): paste a link, play / pause / jump for
// everyone, who is watching. The film itself plays in its own tab (extension/).
import { useEffect, useState } from 'react'
import type { OnlineUser } from '../lobby'
import { version as newest } from '../../extension/manifest.json'
import { clock } from '../music/search'
import type { Health } from '../watch/party'
import type { Watch } from '../watch/useWatch'

const SAY: Record<Health, string> = { off: 'not watching', load: 'loading…', ready: 'ready', click: 'must click the video', other: 'ad / other video' }

/** a page may not link to this address: people copy it */
const EXT_PAGE = navigator.userAgent.includes('Edg/') ? 'edge://extensions' : 'chrome://extensions'

export default function WatchBox({ roomName, watch, users, onClose }: { roomName: string; watch: Watch; users: OnlineUser[]; onClose: () => void }) {
  const { state: s, pos } = watch
  const [link, setLink] = useState('')
  const [bad, setBad] = useState(false)
  /** the bar while I drag it */
  const [drag, setDrag] = useState<number | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const drop = () => {
    if (drag !== null) watch.act({ pos: drag, jump: true })
    setDrag(null)
  }

  return (
    <section className="music-box" aria-label="Watch party">
      <div className="music-head">
        <span>
          <b>watch party</b> <small className="muted">· {roomName}</small>
        </span>
        <button className="link" onClick={onClose} title="Close (the film goes on) · Esc">
          close
        </button>
      </div>

      {watch.ext !== newest && (
        <div className="watch-get">
          <a className="btn" href="./watch-party.zip" download="unsprvsd-watch-party.zip">
            {watch.ext ? 'update extension' : 'get extension'} · zip
          </a>
          {watch.ext ? (
            <ol>
              <li>unzip over the old folder</li>
              <li>
                <code>{EXT_PAGE}</code> → reload ↻ on the extension
              </li>
              <li>reload this page</li>
            </ol>
          ) : (
            <ol>
              <li>unzip it, keep the folder</li>
              <li>
                open <code>{EXT_PAGE}</code> → developer mode on
              </li>
              <li>load unpacked → pick the folder</li>
              <li>reload this page</li>
            </ol>
          )}
        </div>
      )}

      {s && (
        <div className="music-now">
          <div className="music-title" title={s.url}>
            {s.title}
          </div>
          <small className="muted">
            {s.dur ? `${clock(drag ?? pos)} / ${clock(s.dur)}` : 'open the film'}
            {s.wait ? ' · waiting…' : s.dur && !s.playing ? ' · paused' : ''}
          </small>
          {s.dur > 0 && (
            <input
              className="watch-bar"
              type="range"
              min={0}
              max={Math.floor(s.dur)}
              value={Math.floor(drag ?? pos)}
              onChange={(e) => setDrag(Number(e.target.value))}
              onPointerUp={drop}
              onKeyUp={drop}
              onBlur={drop}
              aria-label="Position"
            />
          )}
          <div className="music-controls">
            <button className="btn" onClick={watch.open} disabled={!watch.ext} title={s.url}>
              {watch.mine ? 'show' : 'watch'}
            </button>
            <button className="btn ghost" onClick={() => watch.act({ playing: !s.playing })} disabled={!s.dur}>
              {s.playing ? 'pause' : 'play'}
            </button>
            <button className="btn ghost" onClick={() => watch.act({ pos: pos - 10, jump: true })} disabled={!s.dur} title="Back 10 seconds">
              -10
            </button>
            <button className="btn ghost" onClick={() => watch.act({ pos: pos + 10, jump: true })} disabled={!s.dur} title="Forward 10 seconds">
              +10
            </button>
            <button className="btn ghost" onClick={watch.stop} title="End the party for everyone">
              end
            </button>
          </div>
          <ul className="music-list">
            {users.map((u) => (
              <li key={u.id} className="music-q">
                <span className="music-title">{u.name}</span>
                <small className="muted">{SAY[watch.health(u.id)]}</small>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form
        className="music-search"
        onSubmit={(e) => {
          e.preventDefault()
          const ok = watch.start(link)
          setBad(!ok)
          if (ok) setLink('')
        }}
      >
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="paste a film link…"
          title="Or open the film yourself and press the extension's button on that page"
          maxLength={2000}
          aria-label="Film link"
        />
        <button className="btn" type="submit" disabled={!watch.ext || !link.trim()}>
          start
        </button>
      </form>
      {bad && <small className="warn-text">this is not a web link</small>}
    </section>
  )
}
