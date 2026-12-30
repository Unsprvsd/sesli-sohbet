// WATCH PARTY in the app: joins the rules (party.ts), the lobby messages and the player:
// YouTube plays inside the app (tube.ts, TubeView.tsx), film sites in their own tab (extension).
// The app tab is in the background while people watch, so everything important runs straight
// from messages, not from drawing the page.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { videoIdFromLink } from '../music/search'
import { Party, cleanLink, sameLink, type Health, type PartyMsg } from './party'
import type { TubeAct, TubeReport, Want } from './tube'

export type WatchListener = (msg: PartyMsg, fromUserId: string) => void
type User = { id: string; name: string; voiceRoom: string | null }
type Args = {
  selfId: string
  myRoom: string | null
  users: User[]
  send: (msg: PartyMsg) => void
  listen: (fn: WatchListener) => () => void
  /** I started a film (the music stops) */
  onStart: () => void
}
type FromExt =
  | { k: 'here'; version: string }
  | { k: 'gone' }
  | { k: 'loading' }
  | { k: 'share'; url: string; title: string; again: boolean }
  | { k: 'video'; h: Health; v: number; t: number; dur: number }
  | { k: 'act'; act: { playing: boolean; pos: number; jump: boolean } }

const toExt = (m: Record<string, unknown>) => window.postMessage({ ...m, watchExt: 'ext' }, location.origin)

export type Watch = ReturnType<typeof useWatch>

export function useWatch({ selfId, myRoom, users, send, listen, onStart }: Args) {
  const [, setTick] = useState(0)
  const redraw = useCallback(() => setTick((n) => n + 1), [])
  /** version of the installed extension, '' = none */
  const [ext, setExt] = useState('')
  /** the link my film tab was opened for ('' = no tab) */
  const tabUrl = useRef('')
  /** I watch the party's YouTube video inside the app */
  const [tubeOn, setTubeOn] = useState(false)
  /** a video its owner does not allow here: only on YouTube itself, with the extension */
  const [tubeBad, setTubeBad] = useState('')
  const live = useRef({ users, onStart, send, myRoom })
  live.current = { users, onStart, send, myRoom }

  // ONE party object for good: my id changes when the lobby reconnects, the film must go on
  const party = useMemo(() => new Party('', (m) => live.current.send(m)), [])
  party.me = selfId
  party.setRoom(myRoom)
  party.inRoom = users.filter((u) => u.voiceRoom && u.voiceRoom === myRoom).map((u) => u.id)

  /** tell my film tab where the film should be */
  const drive = useCallback(() => {
    const s = party.state()
    if (!s || !tabUrl.current || !sameLink(tabUrl.current, s.url)) return
    const names = (ids: string[]) => ids.map((id) => live.current.users.find((u) => u.id === id)?.name ?? '?').join(', ')
    const who = names([s.by])
    const note = s.wait
      ? s.who.length ? `waiting for ${names(s.who)}` : ''
      : s.did === 'pause' ? `${who} paused` : s.did === 'play' ? `${who} pressed play` : s.did === 'seek' ? `${who} jumped` : ''
    toExt({ k: 'want', want: { v: s.v, playing: s.playing, hold: s.wait, pos: party.pos(performance.now()), dur: s.dur, note } })
  }, [party])

  const did = useCallback(() => {
    drive()
    redraw()
  }, [drive, redraw])

  useEffect(
    () =>
      listen((msg, from) => {
        const v = party.state()?.v
        party.receive(msg, from, performance.now())
        if (msg.t === 'state' && msg.s.room === live.current.myRoom && party.state()?.v !== v) drive()
        redraw()
      }),
    [listen, party, drive, redraw],
  )

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== location.origin || e.data?.watchExt !== 'app') return
      const m = e.data as FromExt
      const now = performance.now()
      const off = () => party.myVideo({ h: 'off', v: 0, t: 0, dur: 0 }, now)
      if (m.k === 'here') setExt(m.version || '?')
      else if (m.k === 'gone') {
        if (tabUrl.current) off()
        tabUrl.current = ''
      } else if (m.k === 'share') {
        const url = cleanLink(m.url)
        if (!url || !live.current.myRoom) return
        const s = party.state()
        const same = !!s && sameLink(s.url, url)
        if (same && m.again) return toExt({ k: 'leave' })
        tabUrl.current = url
        if (!same) {
          party.start(url, m.title || new URL(url).hostname, now)
          live.current.onStart()
        }
      } else {
        const s = party.state()
        // my tab still shows another film than the party
        if (!s || !tabUrl.current || !sameLink(tabUrl.current, s.url)) {
          off()
          return
        }
        if (m.k === 'loading') party.myVideo({ h: 'load', v: 0, t: 0, dur: 0 }, now)
        else if (m.k === 'video') {
          const v = s.v
          party.myVideo(m, now)
          if (party.state()?.v === v) return
        } else if (m.k === 'act') party.act(m.act, now)
      }
      did()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [party, did])

  // the clock (a background tab gets it once a second, that is enough)
  useEffect(() => {
    toExt({ k: 'hello', inRoom: !!myRoom })
    let n = 0
    const t = window.setInterval(() => {
      party.tick(performance.now(), live.current.users.map((u) => u.voiceRoom))
      if (n++ % 10 === 0) toExt({ k: 'hello', inRoom: !!live.current.myRoom })
      did()
    }, 500)
    return () => window.clearInterval(t)
  }, [party, myRoom, did])

  // left the room, or the party ended: my film tab is free again
  const url = party.state()?.url ?? ''
  useEffect(() => {
    if (!url && tabUrl.current) toExt({ k: 'leave' })
    if (!url) setTubeOn(false)
  }, [url])

  const open = useCallback(() => {
    const s = party.state()
    if (!s) return
    if (tabUrl.current && sameLink(tabUrl.current, s.url)) return toExt({ k: 'show' })
    const yt = videoIdFromLink(s.url)
    if (yt && yt !== tubeBad) return setTubeOn(true)
    tabUrl.current = s.url
    toExt({ k: 'open', url: s.url })
    did()
  }, [party, did, tubeBad])

  /** false = not a link */
  const start = useCallback(
    (text: string) => {
      const yt = videoIdFromLink(text)
      const link = yt ? `https://www.youtube.com/watch?v=${yt}` : cleanLink(text)
      if (!link) return false
      party.start(link, new URL(link).hostname.replace(/^www\./, ''), performance.now())
      live.current.onStart()
      open()
      return true
    },
    [party, open],
  )
  const act = useCallback(
    (a: { playing?: boolean; pos?: number; jump?: boolean }) => {
      party.act(a, performance.now())
      did()
    },
    [party, did],
  )
  /** -10 / +10: several quick presses become one jump (every jump makes everybody load) */
  const step = useRef({ by: 0, timer: 0 })
  const nudge = useCallback(
    (by: number) => {
      const s = party.state()
      if (!s?.dur) return
      const q = step.current
      q.by += by
      window.clearTimeout(q.timer)
      q.timer = window.setTimeout(() => {
        const pos = party.pos(performance.now()) + q.by
        q.by = 0
        act({ pos, jump: true })
      }, 350)
      redraw()
    },
    [party, act, redraw],
  )
  /** pause / play; at the end: from the start again */
  const toggle = useCallback(() => {
    const s = party.state()
    if (!s?.dur) return
    if (party.pos(performance.now()) >= s.dur - 0.5) act({ playing: true, pos: 0, jump: true })
    else act({ playing: !s.playing })
  }, [party, act])
  const stop = useCallback(() => {
    party.stop(performance.now())
    did()
  }, [party, did])

  // --- the YouTube player inside the app (TubeView.tsx)
  const tubeWant = useCallback((): Want | null => {
    const s = party.state()
    return s && { v: s.v, playing: s.playing, hold: s.wait, pos: party.pos(performance.now()), dur: s.dur }
  }, [party])
  const tubeReport = useCallback(
    (r: TubeReport) => {
      const v = party.state()?.v
      party.myVideo(r, performance.now())
      if (party.state()?.v !== v) redraw()
    },
    [party, redraw],
  )
  const tubeAct = useCallback((a: TubeAct) => act(a), [act])
  const tubeFailed = useCallback((id: string) => {
    setTubeBad(id)
    setTubeOn(false)
  }, [])
  const closeTube = useCallback(() => setTubeOn(false), [])

  const s = party.state()
  const yt = s ? videoIdFromLink(s.url) : null
  const inTab = !!s && !!tabUrl.current && sameLink(tabUrl.current, s.url)
  /** the video I watch inside the app now */
  const tube = tubeOn && yt && yt !== tubeBad && !inTab ? yt : null
  return {
    ext,
    tube,
    tubeWant,
    tubeReport,
    tubeAct,
    tubeFailed,
    closeTube,
    /** this video may only be watched on YouTube itself */
    tubeBlocked: !!yt && yt === tubeBad,
    /** this party needs the extension */
    needsExt: !!s && (!yt || yt === tubeBad),
    state: s,
    pos: Math.max(0, Math.min(party.pos(performance.now()) + step.current.by, s?.dur || 200_000)),
    stateOf: (room: string) => party.state(room),
    health: (id: string): Health => party.members.get(id)?.h ?? 'off',
    mine: inTab || !!tube,
    start,
    open,
    act,
    nudge,
    toggle,
    stop,
  }
}
