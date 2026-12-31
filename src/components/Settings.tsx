import { useEffect, useState } from 'react'
import { keyLabel } from '../settings'
import { SettingIcon } from './Bits'
import MicFilter from './MicFilter'
import { playSound } from '../sounds/play'

type Props = {
  deviceId: string
  onDeviceId: (id: string) => void
  micFilter: boolean
  onMicFilter: (on: boolean) => void
  micVoiceOnly: boolean
  onMicVoiceOnly: (on: boolean) => void
  micBlockPc: boolean
  onMicBlockPc: (on: boolean) => void
  micGate: number
  onMicGate: (db: number) => void
  soundVolume: number
  onSoundVolume: (v: number) => void
  pttEnabled: boolean
  onPttEnabled: (on: boolean) => void
  pttKey: string
  onPttKey: (code: string) => void
  snapOn: boolean
  onSnapOn: (on: boolean) => void
  snapNeed: number
  onSnapNeed: (v: number) => void
  /** null = not winter, no such row */
  snow: boolean | null
  onSnow: (on: boolean) => void
  kukiKey: string
  onKukiKey: (code: string) => void
  onClose: () => void
}

export default function Settings(p: Props) {
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const [tab, setTab] = useState<'audio' | 'visual effects'>('audio')
  const [waitingForKey, setWaitingForKey] = useState<'ptt' | 'kuki' | null>(null)

  // List microphones (and refresh when one is plugged in / out).
  useEffect(() => {
    const md = navigator.mediaDevices
    if (!md?.enumerateDevices) return
    const load = () =>
      md
        .enumerateDevices()
        .then((d) => setMics(d.filter((x) => x.kind === 'audioinput')))
        .catch(() => {})
    load()
    md.addEventListener('devicechange', load)
    return () => md.removeEventListener('devicechange', load)
  }, [])

  // "Press a key" mode for choosing the push-to-talk key / the kuki key.
  const { onPttKey, onKukiKey } = p
  useEffect(() => {
    if (!waitingForKey) return
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault()
      if (e.code !== 'Escape') (waitingForKey === 'ptt' ? onPttKey : onKukiKey)(e.code)
      setWaitingForKey(null)
    }
    window.addEventListener('keydown', onKey, { once: true })
    return () => window.removeEventListener('keydown', onKey)
  }, [waitingForKey, onPttKey, onKukiKey])

  const noLabels = mics.length > 0 && mics.every((m) => !m.label)

  return (
    <div className="backdrop" onClick={p.onClose}>
      <div className="card settings" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>

        {p.snow !== null && (
          <div className="seg" role="tablist">
            {(['audio', 'visual effects'] as const).map((t) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
                {t === 'audio' ? 'Audio' : 'Visual effects'}
              </button>
            ))}
          </div>
        )}

        {tab === 'audio' && (
          <>
            <label>
              <span className="set-name">
                <SettingIcon name="mic" /> Microphone
              </span>
              <select value={p.deviceId} onChange={(e) => p.onDeviceId(e.target.value)}>
                <option value="">Default</option>
                {mics
                  .filter((m) => m.deviceId && m.deviceId !== 'default')
                  .map((m, i) => (
                    <option key={m.deviceId} value={m.deviceId}>
                      {m.label || `Microphone ${i + 1}`}
                    </option>
                  ))}
              </select>
            </label>
            {noLabels && (
              <small className="hint-small">
                To see microphone names, join a room first and allow microphone access.
              </small>
            )}

            <MicFilter deviceId={p.deviceId} filter={p.micFilter} onFilter={p.onMicFilter} voiceOnly={p.micVoiceOnly} onVoiceOnly={p.onMicVoiceOnly} blockPc={p.micBlockPc} onBlockPc={p.onMicBlockPc} gate={p.micGate} onGate={p.onMicGate} />

            <label title="Small sounds of the app, e.g. when someone joins your voice room">
              <span className="set-line">
                <span className="set-name">
                  <SettingIcon name="sound" /> Sounds
                </span>
                <span className="muted">{p.soundVolume > 0 ? `${Math.round(p.soundVolume * 100)}%` : 'off'}</span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={p.soundVolume}
                onChange={(e) => p.onSoundVolume(Number(e.target.value))}
                onPointerUp={(e) => playSound('join', Number(e.currentTarget.value), true)}
                onKeyUp={(e) => playSound('join', Number(e.currentTarget.value), true)}
              />
            </label>

            <label className="row">
              <span className="set-name">
                <SettingIcon name="keyboard" /> Push-to-talk
              </span>
              <input
                type="checkbox"
                checked={p.pttEnabled}
                onChange={(e) => p.onPttEnabled(e.target.checked)}
              />
            </label>

            {p.pttEnabled && (
              <div className="ptt-key">
                Key: <b>{keyLabel(p.pttKey)}</b>
                <button onClick={() => setWaitingForKey('ptt')}>
                  {waitingForKey === 'ptt' ? 'Press a key… (Esc: cancel)' : 'Change'}
                </button>
              </div>
            )}

            <label className="row">
              <span className="set-name" title="Snap your fingers: friends stop hearing you. Snap again: they hear you. Mic off by the button = nothing listens.">
                <SettingIcon name="snap" /> Finger snap
              </span>
              <input type="checkbox" checked={p.snapOn} onChange={(e) => p.onSnapOn(e.target.checked)} />
            </label>
            {p.snapOn && (
              <label title="Other sounds switch the mic: to the right. Your snap is missed: to the left.">
                <span className="set-line">
                  <span className="set-name">
                    <SettingIcon name="level" /> Sure at least
                  </span>
                  <span className="muted">{Math.round(100 / (1 + Math.exp(-p.snapNeed)))}%</span>
                </span>
                <input type="range" min={0} max={4} step={0.5} value={p.snapNeed} onChange={(e) => p.onSnapNeed(Number(e.target.value))} />
              </label>
            )}

            <div className="set-line" title="You are a master: this key lets your kuki talk to everybody, pressed again only you hear them">
              <span className="set-name">
                <SettingIcon name="keyboard" /> Kuki key
              </span>
              <span className="ptt-key">
                <b>{keyLabel(p.kukiKey)}</b>
                <button onClick={() => setWaitingForKey('kuki')}>{waitingForKey === 'kuki' ? 'Press a key…' : 'Change'}</button>
              </span>
            </div>
          </>
        )}

        {tab === 'visual effects' && (
          <label className="row" title="Snow behind the screen (only on your own screen)">
            <span className="set-name">
              <SettingIcon name="snow" /> Snow
            </span>
            <input type="checkbox" checked={!!p.snow} onChange={(e) => p.onSnow(e.target.checked)} />
          </label>
        )}

        <button className="btn" onClick={p.onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
