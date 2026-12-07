// The music bot's panel (next to the sidebar; a click on "music bot" in my
// voice room): search YouTube, pick a song, the shared queue, play / pause / skip, my volume.
// Closed: the panel is gone but the YouTube player keeps playing out of view (user's choice
// 2026-12-07; YouTube's embed rules ask for a visible player - see vault/Decisions/053).

import { useEffect, useRef, useState } from 'react'
import { clock, searchYouTube, songById, videoIdFromLink, type Song } from '../music/search'
import type { MusicState, PlayerClock } from '../music/useMusic'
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
  /** the song could not play: the music stops for everyone (`why` is shown), nothing is removed */
  onFailed: (uid: string, why: string) => void
  /** tell the music sync where my real player is (the room's leader uses it as the shared time) */
  reportClock: (fn: PlayerClock | null) => void
}

const VOL_KEY = 'sesli-sohbet:musicVol'
/** Audio only for now (user, 2026-12-08): no video is shown, the players are small and out of
 *  view (nothing to draw). YouTube still sends video data: it ignores the player size and
 *  setPlaybackQuality (stayed 'large' even at 64x36, tested). A real audio-only file is not
 *  possible now: the mirror servers are blocked by YouTube ("confirm you're not a bot"). */
const PLAYER_W = 256
const PLAYER_H = 144
/** further off than this (s): jump the player to the shared position */
const SEEK_OFF_S = 2.5
/** after loading / jumping, wait this long (ms) before jumping again (it was jumping in a loop
 *  while the video buffered: the music stuttered) */
const SEEK_QUIET_MS = 5000
/** a song that keeps erroring (not a known "blocked" error) is skipped after this many tries */
const MAX_RETRIES = 3

export default function MusicBox({ roomName, state, open, onClose, deafened, onAdd, onSkip, onRemove, onPlaying, onFailed, reportClock }: Props) {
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

  // --- two YouTube players: one plays the song now, the other one (out of view, muted)
  // already loads the NEXT song in the queue; when the song changes they swap, so the next
  // song starts at once without loading (like Spotify). A new song picked by hand starts
  // after a short shared "loading" time (pos < 0, see useMusic PREP_S): everyone loads it first.
  type Slot = { p: YTPlayer | null; ready: boolean; uid: string }
  const holder0 = useRef<HTMLDivElement>(null)
  const holder1 = useRef<HTMLDivElement>(null)
  const holders = [holder0, holder1]
  const slots = useRef<Slot[]>([
    { p: null, ready: false, uid: '' },
    { p: null, ready: false, uid: '' },
  ])
  const active = useRef(0)
  const [activeIdx, setActiveIdx] = useState(0)
  const yt = useRef<Awaited<ReturnType<typeof loadYouTube>> | null>(null)
  const failedUid = useRef('')
  /** the state version in which a failed song was tried again (play pressed after a stop) */
  const retriedV = useRef(-1)
  /** short glitches per song (uid): tried again this often already */
  const retries = useRef(new Map<string, number>())
  const quietUntil = useRef(0)
  const [playerError, setPlayerError] = useState('')
  const live = useRef({ state, vol, deafened, onFailed })
  live.current = { state, vol, deafened, onFailed }
  const [, setTick] = useState(0)

  /** hold a player at the very start, quiet (loading time / the next song waiting) */
  const hold = (p: YTPlayer) => {
    p.mute()
    p.pauseVideo()
    p.seekTo(0, true)
  }

  const makePlayer = (i: number, videoId: string, start: number) => {
    const YT = yt.current
    const box = holders[i].current
    if (!YT || !box) return
    const el = document.createElement('div')
    box.appendChild(el)
    const slot = slots.current[i]
    slot.ready = false
    slot.p = new YT.Player(el, {
      width: PLAYER_W,
      height: PLAYER_H,
      videoId,
      // starts muted: the spare must never be heard, the song now is unmuted by sync()
      playerVars: { autoplay: 1, mute: 1, controls: 0, disablekb: 1, rel: 0, playsinline: 1, vq: 'tiny', start: Math.floor(start) },
      events: {
        onReady: () => {
          slot.ready = true
          sync()
        },
        onStateChange: (e) => {
          if (e.data !== YT_PLAYING || !slot.p) return
          // the spare loaded a bit of the next song: wait at its start
          if (i !== active.current) hold(slot.p)
          // the song now during the loading time: wait at the start too
          else if ((live.current.state?.pos() ?? 0) < 0) hold(slot.p)
        },
        onError: (e) => {
          // A spare that fails is left alone: the song fails again when it is its turn.
          const uid = slot.uid
          if (i !== active.current || !uid || failedUid.current === uid) return
          // YouTube's codes: 100 = removed / private, 101 + 150 = its owner blocks other sites:
          // the music stops (for everyone, with the reason; the song stays: play = try again).
          // Anything else may be a short glitch on MY screen: try again from the same spot first
          // (the first version skipped for everyone on any error: the music "closed by itself").
          const why = e.data === 100 ? "can't be found (removed or private)" : e.data === 101 || e.data === 150 ? "can't play here (its owner blocks it)" : ''
          const tries = (retries.current.get(uid) ?? 0) + 1
          retries.current.set(uid, tries)
          if (why || tries > MAX_RETRIES) {
            failedUid.current = uid
            live.current.onFailed(uid, why || 'kept failing to play')
            return
          }
          const st = live.current.state
          const song = st?.s.queue[0]
          window.setTimeout(() => {
            if (slot.p && slot.uid === uid && song) slot.p.loadVideoById({ videoId: song.id, startSeconds: Math.max(0, live.current.state?.pos() ?? 0) })
          }, 1500)
        },
      },
    })
  }

  const sync = () => {
    const st = live.current.state
    const queue = st?.s.queue
    if (!yt.current || !st || !queue?.length) return
    const cur = queue[0], next = queue[1]
    const now = performance.now()
    // the spare already holds the song now: swap (it starts at once)
    if (slots.current[active.current].uid !== cur.uid && slots.current[1 - active.current].uid === cur.uid) {
      active.current = 1 - active.current
      setActiveIdx(active.current)
      quietUntil.current = now + SEEK_QUIET_MS
    }
    const A = slots.current[active.current]
    const S = slots.current[1 - active.current]
    const want = st.pos()

    // the song now
    if (!A.p) {
      A.uid = cur.uid
      quietUntil.current = now + SEEK_QUIET_MS
      makePlayer(active.current, cur.id, Math.max(0, want))
    } else if (A.ready) {
      if (A.uid !== cur.uid) {
        A.uid = cur.uid
        quietUntil.current = now + SEEK_QUIET_MS
        A.p.loadVideoById({ videoId: cur.id, startSeconds: Math.max(0, want) })
      } else if (st.s.playing && failedUid.current === cur.uid && retriedV.current !== st.s.v) {
        // it had failed and someone pressed play: load it again and try
        retriedV.current = st.s.v
        failedUid.current = ''
        retries.current.delete(cur.uid)
        quietUntil.current = now + SEEK_QUIET_MS
        A.p.loadVideoById({ videoId: cur.id, startSeconds: Math.max(0, want) })
      } else if (want < 0) {
        // loading time: everyone loads it, nobody hears it yet
        if (A.p.getPlayerState() === YT_PLAYING) hold(A.p)
        A.p.mute()
      } else {
        const ps = A.p.getPlayerState()
        // 3 = still loading: don't jump around while it buffers; after a jump give it time
        if (ps !== 3 && now > quietUntil.current && Math.abs(A.p.getCurrentTime() - want) > SEEK_OFF_S) {
          quietUntil.current = now + SEEK_QUIET_MS
          A.p.seekTo(want + 0.3, true) // a jump takes a moment: land a bit ahead
        }
        if (st.s.playing && ps !== YT_PLAYING && ps !== 3) A.p.playVideo()
        if (!st.s.playing && ps === YT_PLAYING) A.p.pauseVideo()
        if (live.current.deafened) A.p.mute()
        else {
          A.p.unMute()
          A.p.setVolume(live.current.vol)
        }
      }
      // dev only: tests read the real player from the console
      if (import.meta.env.DEV) (window as unknown as { __music?: YTPlayer | null }).__music = A.p
    }

    // the next song: loaded ahead in the spare player (muted, waiting at its start)
    if (next && S.uid !== next.uid) {
      if (!S.p) {
        S.uid = next.uid
        makePlayer(1 - active.current, next.id, 0)
      } else if (S.ready) {
        S.uid = next.uid
        S.p.mute()
        S.p.loadVideoById({ videoId: next.id, startSeconds: 0 })
      }
    }
    if (S.p && S.ready) S.p.mute()
  }

  const hasSong = !!cur
  useEffect(() => {
    if (!hasSong) return
    let alive = true
    loadYouTube()
      .then((YT) => {
        if (!alive) return
        yt.current = YT
        sync()
      })
      .catch((e: Error) => setPlayerError(e.message))
    const t = window.setInterval(() => {
      sync()
      setTick((n) => n + 1) // the time display
    }, 500)
    return () => {
      alive = false
      window.clearInterval(t)
      for (const [i, slot] of slots.current.entries()) {
        slot.p?.destroy()
        slot.p = null
        slot.ready = false
        slot.uid = ''
        if (holders[i].current) holders[i].current!.innerHTML = ''
      }
      active.current = 0
      setActiveIdx(0)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasSong])

  // my real player for the shared time (used when I am the room's leader)
  useEffect(() => {
    reportClock(() => {
      const A = slots.current[active.current]
      if (!A.p || !A.ready || !A.uid) return null
      return { uid: A.uid, t: A.p.getCurrentTime(), ended: A.p.getPlayerState() === 0 }
    })
    return () => reportClock(null)
  }, [reportClock])

  // a change (skip, pause, someone else's pick): follow at once
  useEffect(sync, [state?.s.v, state?.s.playing, cur?.uid, state?.s.queue[1]?.uid, vol, deafened])

  // --- search -------------------------------------------------------------------
  /** the search is only open after "+ add music"; picking a song closes it again */
  const [adding, setAdding] = useState(false)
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
      // a pasted YouTube link: add that song straight away
      const id = videoIdFromLink(q)
      if (id) {
        const song = await songById(id)
        if (!song) {
          setMsg('could not read this link (a live stream, or not found)')
          return
        }
        onAdd(song)
        setAdding(false)
        setResults([])
        setQ('')
        setMsg(`added: ${song.title}`)
        return
      }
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

      {cur &&
        holders.map((h, i) => (
          // both always here (iframes must not be torn down); the spare one is out of view
          <div key={i} ref={h} className="music-offscreen" data-active={i === activeIdx} style={{ width: PLAYER_W, height: PLAYER_H }} />
        ))}
      {open && cur && (
        <div className="music-now">
          <div className="music-title" title={`${cur.title} · ${cur.author}`}>
            {cur.title}
          </div>
          <small className="muted">
            {cur.author} · picked by {cur.by} · {state!.pos() < 0 ? 'loading…' : `${clock(pos)} / ${clock(cur.secs)}`}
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
      {open && state?.s.note && <small className="warn-text">{state.s.note}</small>}

      {open && (
        <>
          <h3 className="music-sub">queue · {rest.length}</h3>
          {rest.length === 0 ? (
            <small className="muted">{cur ? 'nothing after this song' : 'press + add music to pick a song'}</small>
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
          {adding ? (
            <>
              <form className="music-search" onSubmit={search}>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="search or paste a YouTube link…" maxLength={200} aria-label="Search YouTube or paste a link" autoFocus />
                <button className="btn" type="submit" disabled={busy || !q.trim()}>
                  {busy ? '…' : 'search'}
                </button>
                <button
                  className="link"
                  type="button"
                  onClick={() => {
                    setAdding(false)
                    setResults([])
                    setMsg('')
                  }}
                >
                  cancel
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
                          // picked: the search closes again
                          setAdding(false)
                          setResults([])
                          setQ('')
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
            </>
          ) : (
            <>
              {msg && <small className="muted">{msg}</small>}
              <button
                className="btn ghost music-add"
                onClick={() => {
                  setAdding(true)
                  setMsg('')
                }}
              >
                + add music
              </button>
            </>
          )}
        </>
      )}
    </section>
  )
}
