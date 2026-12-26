// The alert panel (same place as the music bot): the server's short sounds, made from sound files.
// Listening is free (only I hear it); the bell plays it for the whole voice room, for points.

import { useCallback, useEffect, useRef, useState } from 'react'
import { MAX_FILE_MB, MAX_SECS, MIN_SECS, RATE, cut, playClip, readFile, stopClip } from '../alerts/clip'
import { ALERT_PRICE, MAX_ALERTS, MAX_ALERT_NAME, secsText, type useAlerts } from '../alerts/useAlerts'
import { SettingIcon } from './Bits'

type Props = {
  roomName: string
  alerts: ReturnType<typeof useAlerts>
  /** my username */
  me: string
  isAdmin: boolean
  points: number
  /** 0..1 */
  volume: number
  onVolume: (v: number) => void
  deafened: boolean
  onClose: () => void
}

type Draft = { name: string; samples: Float32Array<ArrayBuffer>; from: number; to: number }

export default function AlertBox({ roomName, alerts, me, isAdmin, points, volume, onVolume, deafened, onClose }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])

  const pick = async (f: File | undefined) => {
    if (!f || busy) return
    setMsg('')
    if (f.size > MAX_FILE_MB * 1024 * 1024) return setMsg(`too big (at most ${MAX_FILE_MB} MB)`)
    setBusy(true)
    try {
      const samples = await readFile(f)
      const secs = samples.length / RATE
      if (secs < MIN_SECS) return setMsg('this sound is too short')
      setDraft({ name: f.name.replace(/\.[^.]*$/, '').slice(0, MAX_ALERT_NAME), samples, from: 0, to: Math.min(secs, MAX_SECS) })
    } catch {
      setMsg('could not read this file as sound')
    } finally {
      setBusy(false)
    }
  }
  const save = async () => {
    if (!draft?.name.trim()) return
    stopListening()
    const d = draft
    setDraft(null)
    await alerts.add(d.name, cut(d.samples, d.from, d.to))
  }
  /** never cuts off an alert that the room hears */
  const stopListening = () => {
    if (!alerts.note) stopClip()
  }
  const onCut = useCallback((from: number, to: number) => setDraft((d) => d && { ...d, from, to }), [])

  const whyNot = points < ALERT_PRICE ? `you need ${ALERT_PRICE} points (you have ${points})` : alerts.note ? 'an alert is playing' : ''
  const noListen = !!alerts.note || deafened

  return (
    <section className="music-box alert-box" aria-label="Alerts">
      <div className="music-head">
        <span>
          <b>alerts</b> <small className="muted">· {roomName}</small>
        </span>
        <span className="music-head-right">
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            onChange={(e) => onVolume(Number(e.target.value) / 100)}
            title={deafened ? 'Sound is off (deafened)' : `How loud I hear alerts: ${Math.round(volume * 100)}%`}
            aria-label="Alert volume"
          />
          <button className="link" onClick={onClose} title="Close · Esc">
            close
          </button>
        </span>
      </div>

      {alerts.list.length > 0 && (
        <ul className="music-list">
          {alerts.list.map((a) => (
            <li key={a.id} className="alert-row">
              <button className="alert-icon" disabled={noListen || !a.clip} onClick={() => a.clip && void playClip(a.clip, volume)} title="Listen (only you)" aria-label={`Listen to ${a.name}`}>
                <SettingIcon name="play" />
              </button>
              <span className="music-title">{a.name}</span>
              <small className="muted">
                {a.by !== me && `${a.by} · `}
                {a.clip ? secsText(a.clip.length) : '…'}
              </small>
              <button className="alert-send" disabled={!!whyNot || !a.clip} onClick={() => alerts.play(a)} title={whyNot || (!a.clip && 'still on the way…') || 'Play for everyone in the room'} aria-label={`Play ${a.name} for everyone in the room`}>
                <SettingIcon name="bell" /> ~v~ {ALERT_PRICE}
              </button>
              {/* only who made it, or the admin */}
              {(a.by === me || isAdmin) && (
                <button className="link" onClick={() => alerts.remove(a.id)} title="Delete for everyone" aria-label={`Delete ${a.name}`}>
                  x
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {draft ? (
        <form
          className="alert-new"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <CutPicture samples={draft.samples} from={draft.from} to={draft.to} onCut={onCut} />
          <div className="channel-row">
            <button type="button" className="alert-icon" disabled={noListen} onClick={() => void playClip(cut(draft.samples, draft.from, draft.to), volume)} title="Listen (only you)" aria-label="Listen">
              <SettingIcon name="play" />
            </button>
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={MAX_ALERT_NAME} placeholder="name" aria-label="name" autoFocus />
            <small className="muted">{(draft.to - draft.from).toFixed(1)} s</small>
            <button className="btn" disabled={!draft.name.trim()}>
              save
            </button>
            <button
              type="button"
              className="link"
              onClick={() => {
                stopListening()
                setDraft(null)
              }}
            >
              cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          className="btn ghost music-add"
          disabled={busy || alerts.list.length >= MAX_ALERTS}
          onClick={() => file.current?.click()}
          title={alerts.list.length >= MAX_ALERTS ? `at most ${MAX_ALERTS}: delete one first` : `Make an alert from a sound file (up to ${MAX_SECS} s of it): everyone on this server can play it`}
        >
          {busy ? '…' : '+ add sound'}
        </button>
      )}
      <input
        ref={file}
        type="file"
        accept="audio/*"
        hidden
        onChange={(e) => {
          void pick(e.target.files?.[0])
          e.target.value = '' // the same file can be picked again
        }}
      />
      {(msg || alerts.error) && <small className="warn-text">{msg || alerts.error}</small>}
    </section>
  )
}

const W = 356
const H = 56
/** this close to an edge (px) grabs the edge, else the whole part moves */
const GRAB = 7

/** The whole sound as a picture; the bright part is the alert. Drag its edges, or drag the part itself. */
function CutPicture({ samples, from, to, onCut }: { samples: Float32Array; from: number; to: number; onCut: (from: number, to: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const secs = samples.length / RATE
  const drag = useRef<{ what: 'from' | 'to' | 'all'; x: number; from: number; to: number } | null>(null)

  /** loudest sample per 2 px column */
  const [bars, setBars] = useState<number[]>([])
  useEffect(() => {
    const n = W / 2
    const out = Array.from({ length: n }, (_, i) => {
      let m = 0
      const end = Math.floor(((i + 1) * samples.length) / n)
      for (let k = Math.floor((i * samples.length) / n); k < end; k++) m = Math.max(m, Math.abs(samples[k]))
      return m
    })
    const top = Math.max(0.01, ...out)
    setBars(out.map((v) => v / top))
  }, [samples])

  useEffect(() => {
    const c = canvas.current
    const g = c?.getContext('2d')
    if (!c || !g) return
    const dpr = window.devicePixelRatio || 1
    c.width = W * dpr
    c.height = H * dpr
    g.scale(dpr, dpr)
    const a = (from / secs) * W
    const b = (to / secs) * W
    bars.forEach((v, i) => {
      g.fillStyle = i * 2 >= a - 1 && i * 2 <= b ? '#fff' : '#4a4a4a'
      const h = Math.max(1, v * (H - 6))
      g.fillRect(i * 2, (H - h) / 2, 1, h)
    })
    g.fillStyle = '#fff'
    g.fillRect(Math.min(W - 1, Math.floor(a)), 0, 1, H)
    g.fillRect(Math.max(0, Math.ceil(b) - 1), 0, 1, H)
  }, [bars, from, to, secs])

  const xOf = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect()
    return ((e.clientX - r.left) / r.width) * W
  }
  const grabAt = (x: number) => {
    const a = (from / secs) * W
    const b = (to / secs) * W
    // a narrow part (long file) keeps some room in the middle to move it
    const grab = Math.min(GRAB, (b - a) / 3)
    if (x < a + grab && x > a - GRAB) return 'from'
    if (x > b - grab && x < b + GRAB) return 'to'
    return 'all'
  }

  return (
    <canvas
      ref={canvas}
      className="alert-cut"
      style={{ width: '100%', height: H }}
      aria-label="Which part of the sound is used: drag"
      title="Drag the bright part or its edges"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        const x = xOf(e)
        const t = (x / W) * secs
        const what = grabAt(x)
        let p = { from, to }
        if (what === 'all' && (t < from || t > to)) {
          // a click outside brings the part there
          const len = to - from
          const a = Math.max(0, Math.min(secs - len, t - len / 2))
          p = { from: a, to: a + len }
          onCut(p.from, p.to)
        }
        drag.current = { what, x, ...p }
      }}
      onPointerMove={(e) => {
        const x = xOf(e)
        const d = drag.current
        if (!d) {
          e.currentTarget.style.cursor = grabAt(x) === 'all' ? 'grab' : 'ew-resize'
          return
        }
        const by = ((x - d.x) / W) * secs
        if (d.what === 'from') onCut(Math.max(0, d.to - MAX_SECS, Math.min(d.to - MIN_SECS, d.from + by)), d.to)
        else if (d.what === 'to') onCut(d.from, Math.min(secs, d.from + MAX_SECS, Math.max(d.from + MIN_SECS, d.to + by)))
        else {
          const len = d.to - d.from
          const a = Math.max(0, Math.min(secs - len, d.from + by))
          onCut(a, a + len)
        }
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    />
  )
}
