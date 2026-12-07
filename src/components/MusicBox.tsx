// The music bot's panel (next to the sidebar; opened by double-clicking "music bot" in my
// voice room): search YouTube, pick a song, the shared queue, play / pause / skip, my volume.
// Closed: the panel is gone but the YouTube player keeps playing out of view (user's choice
// 2026-12-07; YouTube's embed rules ask for a visible player - see vault/Decisions/053).

import { useEffect, useRef, useState } from 'react'
import { clock, searchYouTube, type Song } from '../music/search'
import type { MusicState } from '../music/useMusic'
import { YT_PLAYING, loadYouTube, type YTPlayer } from '../music/youtube'

type Props = {
  roomName: string
  /** my room's music (null = nothing yet) */
  state: { s: MusicState; pos: () => number } | null
  /** the whole panel (search + queue) or only the player */
  open: boolean
  onOpen: () => void
  onClose: () => void
  deafened: boolean
  onAdd: (song: Song) => void
  onSkip: () => void
  onRemove: (uid: string) => void
  onPlaying: (on: boolean) => void
  onFailed: (uid: string) => void
}

const VOL_KEY = 'sesli-sohbet:musicVol'
const PLAYER_W = 356
const PLAYER_H = 200
/** further off than this (s): jump the player to the shared position */
const SEEK_OFF_S = 2.5
/** after loading / jumping, wait this long (ms) before jumping again (it was jumping in a loop
 *  while the video buffered: the music stuttered) */
const SEEK_QUIET_MS = 5000

export default function MusicBox({ roomName, state, open, onOpen, onClose, deafened, onAdd, onSkip, onRemove, onPlaying, onFailed }: Props) {
  const cur = state?.s.queue[0] ?? null
  const [vol, setVol] = useState(() => {
    const v = Number(localStorage.getItem(VOL_KEY))
    return Number.isFinite(v) && localStorage.getItem(VOL_KEY) !== null ? Math.max(0, Math.min(100, v)) : 50
  })
  useEffect(() => {
    try {
      localStorage.setItem(VOL_KEY, String(vol))
    } catch {
      /* storage blocked */
    }
  }, [vol])

  // --- the YouTube player: follows the shared state ---------------------------
  const holder = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const ready = useRef(false)
  const loadedUid = useRef('')
  const failedUid = useRef('')
  const quietUntil = useRef(0)
  const [playerError, setPlayerError] = useState('')
  const live = useRef({ state, vol, deafened, onFailed })
  live.current = { state, vol, deafened, onFailed }
  const [, setTick] = useState(0)

  const sync = () => {
    const p = player.current
    const st = live.current.state
    const song = st?.s.queue[0]
    if (!p || !ready.current || !st || !song) return
    const want = st.pos()
    if (loadedUid.current !== song.uid) {
      loadedUid.current = song.uid
      quietUntil.current = performance.now() + SEEK_QUIET_MS
      p.loadVideoById({ videoId: song.id, startSeconds: want })
    } else {
      const state = p.getPlayerState()
      // 3 = still loading: don't jump around while it buffers; after a jump give it time
      if (state !== 3 && performance.now() > quietUntil.current && Math.abs(p.getCurrentTime() - want) > SEEK_OFF_S) {
        quietUntil.current = performance.now() + SEEK_QUIET_MS
        p.seekTo(want + 0.3, true) // a jump takes a moment: land a bit ahead
      }
      if (st.s.playing && state !== YT_PLAYING && state !== 3) p.playVideo()
      if (!st.s.playing && state === YT_PLAYING) p.pauseVideo()
    }
    if (live.current.deafened) p.mute()
    else {
      p.unMute()
      p.setVolume(live.current.vol)
    }
  }

  const hasSong = !!cur
  useEffect(() => {
    if (!hasSong) return
    let alive = true
    loadYouTube()
      .then((YT) => {
        const st = live.current.state
        const song = st?.s.queue[0]
        if (!alive || !holder.current || player.current || !st || !song) return
        const el = document.createElement('div')
        holder.current.appendChild(el)
        loadedUid.current = song.uid
        quietUntil.current = performance.now() + SEEK_QUIET_MS
        player.current = new YT.Player(el, {
          width: PLAYER_W,
          height: PLAYER_H,
          videoId: song.id,
          playerVars: { autoplay: 1, controls: 0, disablekb: 1, rel: 0, playsinline: 1, start: Math.floor(st.pos()) },
          events: {
            onReady: () => {
              ready.current = true
              // dev only: tests read the real player time from the console
              if (import.meta.env.DEV) (window as unknown as { __music?: YTPlayer | null }).__music = player.current
              sync()
            },
            onError: () => {
              // e.g. the owner does not allow it on other sites: skip it for everyone (once)
              const uid = loadedUid.current
              if (uid && failedUid.current !== uid) {
                failedUid.current = uid
                live.current.onFailed(uid)
              }
            },
          },
        })
      })
      .catch((e: Error) => setPlayerError(e.message))
    const t = window.setInterval(() => {
      sync()
      setTick((n) => n + 1) // the time display
    }, 1000)
    return () => {
      alive = false
      window.clearInterval(t)
      player.current?.destroy()
      player.current = null
      ready.current = false
      loadedUid.current = ''
      if (holder.current) holder.current.innerHTML = ''
    }
  }, [hasSong])

  // a change (skip, pause, someone else's pick): follow at once
  useEffect(sync, [state?.s.v, state?.s.playing, cur?.uid, vol, deafened])

  // --- search -------------------------------------------------------------------
  const [q, setQ] = useState('')
  const [results, setResults] = useState<Song[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const search = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!q.trim() || busy) return
    setBusy(true)
    setMsg('')
    try {
      const r = await searchYouTube(q)
      setResults(r)
      if (!r.length) setMsg('nothing found')
    } catch (err) {
      setResults([])
      setMsg((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  // Esc closes the panel (the music goes on)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open && !cur) return null
  const rest = state?.s.queue.slice(1) ?? []
  const pos = state ? Math.min(state.pos(), cur?.secs ?? 0) : 0

  // ONE element for both states, so the player (its iframe) is never torn down:
  // closed = only the player, out of view (keeps playing; nothing to draw = less work)
  return (
    <section className={open ? 'music-box open' : 'music-hidden'} aria-label="Music" aria-hidden={!open}>
      {open && (
        <div className="music-head">
          <span>
            <b>music bot</b> <small className="muted">· {roomName}</small>
          </span>
          <span className="music-head-right">
            <input
              type="range"
              min={0}
              max={100}
              value={vol}
              onChange={(e) => setVol(Number(e.target.value))}
              title={deafened ? 'Sound is off (deafened)' : `My music volume: ${vol}%`}
              aria-label="Music volume"
            />
            <button className="link" onClick={onClose} title="Close (the music goes on) · Esc">
              close
            </button>
          </span>
        </div>
      )}

      {cur && <div className="music-player" ref={holder} style={{ width: PLAYER_W, height: PLAYER_H }} />}
      {open && cur && (
        <div className="music-now">
          <div className="music-title" title={`${cur.title} · ${cur.author}`}>
            {cur.title}
          </div>
          <small className="muted">
            {cur.author} · picked by {cur.by} · {clock(pos)} / {clock(cur.secs)}
          </small>
          <div className="music-controls">
            <button className="btn ghost" onClick={() => onPlaying(!state!.s.playing)}>
              {state!.s.playing ? 'pause' : 'play'}
            </button>
            <button className="btn ghost" onClick={onSkip} title="Next song (for everyone in the room)">
              skip
            </button>
          </div>
        </div>
      )}
      {open && playerError && <small className="warn-text">{playerError}</small>}

      {open && (
        <>
          <form className="music-search" onSubmit={search}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="search YouTube…" maxLength={100} aria-label="Search YouTube" />
            <button className="btn" type="submit" disabled={busy || !q.trim()}>
              {busy ? '…' : 'search'}
            </button>
          </form>
          {msg && <small className="muted">{msg}</small>}
          {results.length > 0 && (
            <ul className="music-list">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    className="music-pick"
                    onClick={() => {
                      onAdd(r)
                      setMsg(`added: ${r.title}`)
                    }}
                    title="Add to the queue"
                  >
                    <span className="music-title">{r.title}</span>
                    <small className="muted">
                      {r.author} · {clock(r.secs)}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <h3 className="music-sub">queue · {rest.length}</h3>
          {rest.length === 0 ? (
            <small className="muted">{cur ? 'nothing after this song' : 'search a song and click it to play'}</small>
          ) : (
            <ol className="music-list">
              {rest.map((r) => (
                <li key={r.uid} className="music-q">
                  <span>
                    <span className="music-title">{r.title}</span>
                    <small className="muted">
                      {clock(r.secs)} · {r.by}
                    </small>
                  </span>
                  <button className="link" onClick={() => onRemove(r.uid)} title="Remove from the queue">
                    x
                  </button>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </section>
  )
}
