// A YouTube watch party: the video plays right here, in step with everyone (src/watch/tube.ts).
// Big in the middle or a small window. It stays the SAME element for both: moving a YouTube
// player in the page would load it again.
import { useEffect, useRef, useState } from 'react'
import { loadYouTube, type YTPlayer } from '../music/youtube'
import { Tube } from '../watch/tube'
import type { Watch } from '../watch/useWatch'
import { useDragWindow } from './useDragWindow'

type Props = { id: string; watch: Watch; muted: boolean; mini: boolean; onToggleMini: () => void }

export default function TubeView({ id, watch, muted, mini, onToggleMini }: Props) {
  const box = useRef<HTMLElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const player = useRef<YTPlayer | null>(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('loading…')
  /** the small window can be pulled around by its head */
  const drag = useDragWindow(box, 'tubePlace', mini)
  const live = useRef({ watch, muted })
  live.current = { watch, muted }

  useEffect(() => {
    let dead = false
    let timer = 0
    const { tubeReport, tubeAct, tubeWant, tubeFailed } = live.current.watch
    loadYouTube()
      .then((YT) => {
        if (dead || !holder.current) return
        const el = document.createElement('div')
        holder.current.appendChild(el)
        const p = new YT.Player(el, {
          width: 640,
          height: 360,
          videoId: id,
          playerVars: { rel: 0, playsinline: 1, origin: location.origin },
          events: {
            onReady: () => {
              if (dead) return
              player.current = p
              if (live.current.muted) p.mute()
              setTitle(p.getVideoData?.().title ?? '')
              const tube = new Tube(p, tubeAct)
              timer = window.setInterval(() => {
                const want = tubeWant()
                if (!want) return
                tubeReport(tube.tick(want, performance.now()))
                setNote(tube.blocked ? 'click the video once' : want.hold ? 'waiting…' : '')
              }, 250)
            },
            // 100 = removed / private, 101 + 150 = its owner blocks other sites, 2 = bad id
            onError: (e) => !dead && [2, 100, 101, 150, 153].includes(e.data) && tubeFailed(id),
          },
        })
      })
      .catch(() => !dead && setNote('YouTube did not load'))
    return () => {
      dead = true
      window.clearInterval(timer)
      player.current?.destroy()
      player.current = null
      if (holder.current) holder.current.innerHTML = ''
      tubeReport({ h: 'off', v: 0, t: 0, dur: 0 })
    }
  }, [id])

  useEffect(() => {
    if (muted) player.current?.mute()
    else player.current?.unMute()
  }, [muted])

  return (
    <section className={`screen-view tube-view ${mini ? 'mini' : ''} ${drag.pulling ? 'pulling' : ''}`} ref={box} aria-label="YouTube watch party">
      <div className="screen-head" {...drag.head}>
        <span className="screen-title">
          {title || 'YouTube'}
          {note && <small className="muted"> · {note}</small>}
        </span>
        <div className="screen-actions">
          <button onClick={onToggleMini} title={mini ? 'Make it big' : 'Small window'}>
            {mini ? 'Expand' : 'Minimize'}
          </button>
          {!mini && (
            <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.())?.catch(() => {})} title="Full screen">
              Full screen
            </button>
          )}
          <button onClick={watch.closeTube} title="Stop watching (the others go on)">
            Close
          </button>
        </div>
      </div>
      <div className="screen-body" ref={holder} />
    </section>
  )
}
