import { useEffect, useRef, useState } from 'react'
import { SettingIcon } from './Bits'
import { GATE_MAX, GATE_OFF, micErrorText, openMic, type Mic } from '../audio/mic'

type Props = {
  deviceId: string
  filter: boolean
  onFilter: (on: boolean) => void
  voiceOnly: boolean
  onVoiceOnly: (on: boolean) => void
  blockPc: boolean
  onBlockPc: (on: boolean) => void
  gate: number
  onGate: (db: number) => void
}

const TEST_S = 6

/** Settings: noise filter on / off, how loud I must be, and a mic test (record, then compare). */
export default function MicFilter({ deviceId, filter, onFilter, voiceOnly, onVoiceOnly, blockPc, onBlockPc, gate, onGate }: Props) {
  const [left, setLeft] = useState(0) // seconds still to record, 0 = not recording
  const [level, setLevel] = useState(-100)
  const [clips, setClips] = useState<{ raw: string; clean: string } | null>(null)
  const [error, setError] = useState('')
  const [playing, setPlaying] = useState('')
  const mic = useRef<Mic | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const stopTest = useRef(() => {})

  useEffect(() => mic.current?.setGate(gate), [gate])
  // closing the settings (or another mic) ends the test
  useEffect(
    () => () => {
      stopTest.current()
      audio.current?.pause()
      setClips(null)
    },
    [deviceId, filter, voiceOnly, blockPc],
  )
  useEffect(
    () => () => {
      if (clips) Object.values(clips).forEach((u) => URL.revokeObjectURL(u))
    },
    [clips],
  )

  const test = async () => {
    audio.current?.pause()
    setPlaying('')
    setClips(null)
    setError('')
    setLeft(TEST_S)
    let gone = false
    let timer = 0
    stopTest.current = () => {
      gone = true
      window.clearInterval(timer)
      mic.current?.close()
      mic.current = null
      setLeft(0)
    }
    try {
      const m = await openMic({ deviceId, filter: true, voiceOnly, blockPc, gate })
      if (gone) return m.close()
      mic.current = m
      if (!m.filtered) {
        stopTest.current()
        return setError('The noise filter does not work in this browser. Your mic works as before.')
      }
      const both = Promise.all([record(m.raw), record(m.stream)])
      const end = performance.now() + TEST_S * 1000
      timer = window.setInterval(() => {
        setLevel(m.level())
        setLeft(Math.max(1, Math.ceil((end - performance.now()) / 1000)))
      }, 80)
      const [raw, clean] = await both
      if (gone) return
      stopTest.current()
      setClips({ raw: URL.createObjectURL(raw), clean: URL.createObjectURL(clean) })
    } catch (e) {
      if (gone) return
      stopTest.current()
      setError(micErrorText(e))
    }
  }

  const play = (which: 'raw' | 'clean') => {
    audio.current?.pause()
    if (!clips || playing === which) return setPlaying('')
    const a = new Audio(clips[which])
    audio.current = a
    a.onended = () => setPlaying('')
    a.play().catch(() => setPlaying(''))
    setPlaying(which)
  }

  const pct = (db: number) => `${Math.min(100, Math.max(0, ((db - GATE_OFF) / -GATE_OFF) * 100))}%`

  return (
    <div className="mic-filter">
      <label className="row">
        <span className="set-name" title="Friends don't hear what your speakers play: notifications, videos, other programs. Your voice arrives a little later. With headphones you don't need it.">
          <SettingIcon name="pc" /> Block PC sounds
        </span>
        <input type="checkbox" checked={blockPc} onChange={(e) => onBlockPc(e.target.checked)} />
      </label>
      <label className="row">
        <span className="set-name" title="Takes out fan, hum and hiss">
          <SettingIcon name="noise" /> Noise filter
        </span>
        <input type="checkbox" checked={filter} onChange={(e) => onFilter(e.target.checked)} />
      </label>
      {filter && (
        <>
          <label className="row">
            <span className="set-name" title="The mic opens only for a voice: keyboard and clicks stay out">
              <SettingIcon name="voice" /> Voice only
            </span>
            <input type="checkbox" checked={voiceOnly} onChange={(e) => onVoiceOnly(e.target.checked)} />
          </label>
          <label title="More to the right = more noise is cut, but you must talk louder">
            <span className="set-line">
              <span className="set-name">
                <SettingIcon name="level" /> Mic opens at
              </span>
              <span className="muted">{gate <= GATE_OFF ? 'always open' : `${gate} dB`}</span>
            </span>
            <input type="range" min={GATE_OFF} max={GATE_MAX} step={1} value={gate} onChange={(e) => onGate(Number(e.target.value))} />
          </label>
          <div className="mic-test">
            <button onClick={test} disabled={left > 0}>
              {left > 0 ? `Recording, talk now… ${left}` : clips ? 'Record again' : 'Test my mic'}
            </button>
            {clips && (
              <>
                <small className="hint-small">Listen to your own recording:</small>
                <button onClick={() => play('raw')}>{playing === 'raw' ? 'Stop' : 'Without filter'}</button>
                <button onClick={() => play('clean')}>{playing === 'clean' ? 'Stop' : 'With filter'}</button>
              </>
            )}
          </div>
          {left > 0 && (
            <div className="mic-level" aria-hidden="true">
              <i style={{ width: pct(level) }} />
              {gate > GATE_OFF && <b style={{ left: pct(gate) }} />}
            </div>
          )}
          {error && <small className="warn-text">{error}</small>}
        </>
      )}
    </div>
  )
}

/** records a stream for TEST_S seconds (or until it ends) */
function record(stream: MediaStream): Promise<Blob> {
  return new Promise((ok, fail) => {
    const r = new MediaRecorder(stream)
    const parts: Blob[] = []
    r.ondataavailable = (e) => parts.push(e.data)
    r.onstop = () => ok(new Blob(parts, { type: r.mimeType }))
    r.onerror = () => fail(new Error('recording failed'))
    r.start()
    setTimeout(() => r.state !== 'inactive' && r.stop(), TEST_S * 1000)
  })
}
