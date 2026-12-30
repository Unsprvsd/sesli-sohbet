import { useEffect, useRef, useState } from 'react'
import { useDragWindow } from './useDragWindow'

type Props = {
  /** Text in the head, e.g. "Ali is sharing their screen". */
  title: string
  /** Short text for the hidden window, e.g. "Ali's screen". */
  label: string
  stream: MediaStream | null // null = still connecting
  muted: boolean
  volume: number // 0..1
  /** the setting that remembers where the small window was put */
  placeKey: string
  /** Small window (bottom right until somebody moves it) or big in the middle (false). */
  mini: boolean
  onToggleMini: () => void
  /** Stop watching. Not given for my own preview (stop sharing is in the sharing bar). */
  onClose?: () => void
}

/** A shared screen: big in the middle, or as a small window that can be pulled around. */
export default function ScreenView({ title, label, stream, muted, volume, placeKey, mini, onToggleMini, onClose }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  // small window put away (only the label + Show stay): the video stays in the page, so its sound goes on
  const [hidden, setHidden] = useState(false)
  const away = mini && hidden
  /** the small window can be pulled around by its head */
  const drag = useDragWindow(boxRef, placeKey, mini)

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    v.srcObject = stream
    if (stream) v.play().catch(() => {})
  }, [stream])

  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    v.muted = muted
    v.volume = volume
  }, [muted, volume, stream])

  // what really arrives: size + frames per second (helps to see why it looks bad:
  // small size = the network is short, low fps = the sharer's PC or upload is busy)
  const [got, setGot] = useState('')
  useEffect(() => {
    const v = videoRef.current
    if (!v || !stream) {
      setGot('')
      return
    }
    let frames = v.getVideoPlaybackQuality?.().totalVideoFrames ?? 0
    const t = window.setInterval(() => {
      const now = v.getVideoPlaybackQuality?.().totalVideoFrames ?? 0
      const fps = Math.max(0, Math.round((now - frames) / 2))
      frames = now
      setGot(v.videoWidth ? `${v.videoWidth}×${v.videoHeight} · ${fps} fps` : '')
    }, 2000)
    return () => window.clearInterval(t)
  }, [stream])

  const fullscreen = () => {
    const box = boxRef.current
    if (!box) return
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else box.requestFullscreen?.().catch(() => {})
  }

  return (
    <section className={`screen-view ${mini ? 'mini' : ''} ${away ? 'away' : ''} ${drag.moved ? 'moved' : ''} ${drag.pulling ? 'pulling' : ''}`} ref={boxRef}>
      <div className="screen-head" {...drag.head}>
        <span className="screen-title">
          {!away && <span className="tag live">LIVE</span>} {away ? label : title}
          {got && !mini && <small className="muted"> · {got}</small>}
        </span>
        <div className="screen-actions">
          {mini && (
            <button onClick={() => setHidden(!hidden)} title={hidden ? 'Show the small window' : 'Put the window away (the sound goes on)'}>
              {hidden ? 'Show' : 'Hide'}
            </button>
          )}
          {!away && (
            <button onClick={onToggleMini} title={mini ? 'Make it big' : 'Small window'}>
              {mini ? 'Expand' : 'Minimize'}
            </button>
          )}
          {!mini && (
            <button onClick={fullscreen} title="Full screen">
              Full screen
            </button>
          )}
          {onClose && !away && (
            <button onClick={onClose} title="Stop watching">
              Close
            </button>
          )}
        </div>
      </div>
      <div className="screen-body">
        <video ref={videoRef} autoPlay playsInline muted={muted} onDoubleClick={mini ? onToggleMini : fullscreen} />
        {!stream && <div className="screen-wait">Connecting…</div>}
      </div>
    </section>
  )
}
