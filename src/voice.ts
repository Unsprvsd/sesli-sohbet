import { useEffect, useRef, useState } from 'react'
import { joinRoom, type MessageAction, type Room } from 'trystero'
import { SteadyPC } from './rtc'
import { APP_ID, RELAYS } from './config'
import { micErrorText, openMic, type Mic } from './audio/mic'

type Options = {
  roomId: string | null
  password: string
  /** My lobby user id; sent with my streams so others know whose they are. */
  selfId: string
  /** true = my mic is sending sound (not muted, push-to-talk held, ...). */
  transmit: boolean
  deafened: boolean
  /** who gets my voice: null = everybody, '' = nobody, else only this lobby user (src/useKuki.ts) */
  onlyTo: string | null
  /** Volume per lobby user id, 0..1. Missing = 1. */
  volumes: Record<string, number>
  /** Microphone deviceId, '' = system default. */
  deviceId: string
  /** Clean my mic (noise filter + gate, src/audio/mic.ts). */
  filter: boolean
  /** The gate opens only for a voice, not for the keyboard. */
  voiceOnly: boolean
  /** take out everything this PC plays, not only our own page */
  blockPc: boolean
  /** How loud I must be to be heard, in dB. */
  gate: number
  /** Changing this leaves and joins the voice room again. */
  epoch: number
  /** My screen share, or null. Only sent to people who asked to watch it. */
  screen: MediaStream | null
  /** Lobby user id of the person whose screen I want to watch, or null. */
  watchUid: string | null
  onSpeaking: (speaking: boolean) => void
  /** my mic was very loud (0..1 loudness); at most every LOUD_EVERY_MS */
  onLoud?: (loudness: number) => void
}

type RemoteAudio = { audio: HTMLAudioElement; uid: string }
type WatchMsg = { uid: string; watch: boolean }
type StreamMeta = { uid: string; kind?: 'screen' }

function readMeta(metadata: unknown): StreamMeta {
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    const m = metadata as Record<string, unknown>
    return {
      uid: typeof m.uid === 'string' ? m.uid : '',
      kind: m.kind === 'screen' ? 'screen' : undefined,
    }
  }
  return { uid: '' }
}

/**
 * While roomId is set: takes the microphone, joins the voice room and plays
 * everyone else's audio. Also handles screen sharing inside the room.
 * Leaves and releases the mic when roomId becomes null.
 */
export function useVoice(opts: Options) {
  const { roomId, password, selfId, transmit, deafened, volumes, deviceId, filter, voiceOnly, blockPc, gate, epoch } = opts
  const { screen, watchUid } = opts
  const [error, setError] = useState<string | null>(null)
  const [peerCount, setPeerCount] = useState(0)
  /** user ids whose voice reaches me (joined with commas): they are here, even if the lobby does not show them */
  const [heard, setHeard] = useState('')
  const [ready, setReady] = useState(false)
  /** Screens I'm receiving, by lobby user id. */
  const [screens, setScreens] = useState<Record<string, MediaStream>>({})

  const micRef = useRef<Mic | null>(null)
  const gateRef = useRef(gate)
  gateRef.current = gate
  const remotesRef = useRef(new Map<string, RemoteAudio>())
  const roomRef = useRef<Room | null>(null)
  const routeRef = useRef(() => {})
  const watchActRef = useRef<MessageAction<WatchMsg> | null>(null)
  /** Peers (voice-room peer ids) watching my screen. */
  const watchersRef = useRef(new Set<string>())
  const onlyToRef = useRef(opts.onlyTo)
  onlyToRef.current = opts.onlyTo
  const screenRef = useRef(screen)
  const watchUidRef = useRef(watchUid)
  const transmitRef = useRef(transmit)
  const deafenedRef = useRef(deafened)
  const volumesRef = useRef(volumes)
  const onSpeakingRef = useRef(opts.onSpeaking)
  const onLoudRef = useRef(opts.onLoud)
  onLoudRef.current = opts.onLoud
  screenRef.current = screen
  watchUidRef.current = watchUid
  transmitRef.current = transmit
  deafenedRef.current = deafened
  volumesRef.current = volumes
  onSpeakingRef.current = opts.onSpeaking

  useEffect(() => {
    if (!roomId || !selfId) return

    let cancelled = false
    let cleanup = () => {}
    setError(null)
    setReady(false)

    const start = async () => {
      let mic: Mic
      try {
        mic = await openMic({ deviceId, filter, voiceOnly, blockPc, gate: gateRef.current })
      } catch (e) {
        if (!cancelled) setError(micErrorText(e))
        return
      }
      if (cancelled) {
        mic.close()
        return
      }

      const stream = mic.stream
      micRef.current = mic
      mic.setGate(gateRef.current)
      mic.setEnabled(transmitRef.current)

      micGate.track = stream.getAudioTracks()[0] ?? null
      micGate.closed = onlyToRef.current !== null
      const room = joinRoom({ appId: APP_ID, password, identity: 'none', rtcPolyfill: ScreenFriendlyPC, relayConfig: RELAYS }, `voice-${roomId}`)
      const watchAct = room.makeAction<WatchMsg>('screen-watch')
      roomRef.current = room
      activeRoom = room
      watchActRef.current = watchAct
      watchersRef.current = new Set()

      const remotes = remotesRef.current
      const screenPeers = new Map<string, string>() // peerId → uid of their screen
      const voiceMeta = { uid: selfId }
      const screenMeta = { uid: selfId, kind: 'screen' as const }
      /** who may hear me; a person I do not know yet does not */
      const route = () => {
        const only = onlyToRef.current
        micGate.closed = only !== null
        for (const [peerId, peer] of Object.entries(room.getPeers())) if (peer.connection) routeMic(peer.connection, only === null || (only !== '' && remotes.get(peerId)?.uid === only))
      }
      routeRef.current = route
      const updateCount = () => setPeerCount(Object.keys(room.getPeers()).length)
      const updateHeard = () => setHeard([...new Set([...remotes.values()].map((r) => r.uid))].sort().join())

      const removeAudio = (peerId: string) => {
        const r = remotes.get(peerId)
        if (r) {
          r.audio.pause()
          r.audio.srcObject = null
          remotes.delete(peerId)
          updateHeard()
        }
      }
      const removeScreen = (peerId: string) => {
        const uid = screenPeers.get(peerId)
        if (uid === undefined) return
        screenPeers.delete(peerId)
        setScreens(({ [uid]: _gone, ...rest }) => rest)
      }

      const offs = [
        room.onPeerJoin(({ peerId }) => {
          // Send my mic to anyone who joins after me.
          room.addStream(stream, { target: peerId, metadata: voiceMeta }).catch(() => {})
          route()
          // If I'm watching someone, ask again (maybe they just rejoined).
          const w = watchUidRef.current
          if (w) watchAct.send({ uid: w, watch: true }, { target: peerId }).catch(() => {})
          updateCount()
        }),
        room.onPeerLeave(({ peerId }) => {
          removeAudio(peerId)
          removeScreen(peerId)
          watchersRef.current.delete(peerId)
          updateCount()
        }),
        room.onPeerStream((remote, { peerId, metadata }) => {
          const meta = readMeta(metadata)

          if (meta.kind === 'screen') {
            // Someone's screen share (video + maybe tab audio).
            screenPeers.set(peerId, meta.uid)
            setScreens((prev) => ({ ...prev, [meta.uid]: remote }))
            remote.addEventListener('removetrack', () => {
              if (remote.getVideoTracks().length === 0) removeScreen(peerId)
            })
            return
          }

          // Someone's voice.
          const audio = remotes.get(peerId)?.audio ?? new Audio()
          audio.autoplay = true
          audio.srcObject = remote
          audio.muted = deafenedRef.current
          audio.volume = volumesRef.current[meta.uid] ?? 1
          audio.play().catch(() => {})
          remotes.set(peerId, { audio, uid: meta.uid })
          route()
          updateCount()
          updateHeard()
        }),
        // Someone wants to (stop) watch(ing) my screen.
        watchAct.onMessage((data, { peerId }) => {
          if (!data || data.uid !== selfId) return
          const myScreen = screenRef.current
          if (data.watch) {
            watchersRef.current.add(peerId)
            if (myScreen) {
              room
                .addStream(myScreen, { target: peerId, metadata: screenMeta })
                .then(() => tuneScreenSoon(room, myScreen))
                .catch(() => {})
            }
          } else {
            watchersRef.current.delete(peerId)
            if (myScreen) room.removeStream(myScreen, { target: peerId })
          }
        }),
      ]

      // Send my mic to everyone already in the room.
      room.addStream(stream, { metadata: voiceMeta }).catch(() => {})
      route()
      const routeTimer = setInterval(route, 1000) // (a connection that was made again)
      room.ready.then(() => !cancelled && setReady(true))

      const stopDetection = startSpeakingDetection(stream, (s) => onSpeakingRef.current(s), (l) => onLoudRef.current?.(l), mic.sampleRate)

      cleanup = () => {
        offs.forEach((off) => off())
        stopDetection()
        clearInterval(routeTimer)
        routeRef.current = () => {}
        micGate.track = null
        onSpeakingRef.current(false)
        for (const peerId of [...remotes.keys()]) removeAudio(peerId)
        mic.close()
        micRef.current = null
        roomRef.current = null
        if (activeRoom === room) activeRoom = null
        watchActRef.current = null
        watchersRef.current = new Set()
        setScreens({})
        setPeerCount(0)
        setReady(false)
        room.leave()
      }
    }

    start()

    return () => {
      cancelled = true
      cleanup()
    }
  }, [roomId, password, selfId, deviceId, filter, voiceOnly, blockPc, epoch])

  // My screen share started / stopped.
  const prevScreenRef = useRef<MediaStream | null>(null)
  useEffect(() => {
    const room = roomRef.current
    const prev = prevScreenRef.current
    prevScreenRef.current = screen
    if (!room) return
    if (prev && prev !== screen) {
      try {
        room.removeStream(prev)
      } catch {
        /* peer already gone */
      }
      watchersRef.current = new Set()
    }
    if (screen && screen !== prev) {
      for (const peerId of watchersRef.current) {
        room
          .addStream(screen, { target: peerId, metadata: { uid: selfId, kind: 'screen' } })
          .then(() => tuneScreenSoon(room, screen))
          .catch(() => {})
      }
    }
  }, [screen, selfId])

  // Ask to watch someone's screen (and stop when I don't want it anymore).
  useEffect(() => {
    const act = watchActRef.current
    if (!act || !ready || !watchUid) return
    act.send({ uid: watchUid, watch: true }).catch(() => {})
    return () => {
      act.send({ uid: watchUid, watch: false }).catch(() => {})
      setScreens(({ [watchUid]: _gone, ...rest }) => rest)
    }
  }, [watchUid, ready])

  // Kuki: my voice goes only to one person, or to everybody again.
  useEffect(() => routeRef.current(), [opts.onlyTo])

  // Mic on/off (mute, deafen, push-to-talk).
  useEffect(() => {
    micRef.current?.setEnabled(transmit)
  }, [transmit])
  useEffect(() => micRef.current?.setGate(gate), [gate])

  // Deafen: silence everyone else.
  useEffect(() => {
    for (const r of remotesRef.current.values()) r.audio.muted = deafened
  }, [deafened])

  // Per-person volume.
  useEffect(() => {
    for (const r of remotesRef.current.values()) r.audio.volume = volumes[r.uid] ?? 1
  }, [volumes])

  return { error, peerCount, ready, screens, heard }
}

/** Screen share quality presets. Higher = more upload per viewer. */
export const SCREEN_QUALITIES = [
  // bitrate = most bits per second sent to ONE viewer. Without it the browser
  // stays near ~2.5 Mbit/s, which makes 1080p blurry.
  { id: '480p30', label: '480p · 30 fps', width: 854, height: 480, fps: 30, bitrate: 1_500_000 },
  { id: '720p30', label: '720p · 30 fps', width: 1280, height: 720, fps: 30, bitrate: 3_500_000 },
  { id: '1080p15', label: '1080p · 15 fps', width: 1920, height: 1080, fps: 15, bitrate: 4_000_000 },
  { id: '1080p30', label: '1080p · 30 fps', width: 1920, height: 1080, fps: 30, bitrate: 6_000_000 },
  { id: '1080p60', label: '1080p · 60 fps', width: 1920, height: 1080, fps: 60, bitrate: 9_000_000 },
] as const

export type ScreenQuality = (typeof SCREEN_QUALITIES)[number]
export const DEFAULT_SCREEN_QUALITY = '1080p30'

export function findScreenQuality(id: string): ScreenQuality {
  return SCREEN_QUALITIES.find((q) => q.id === id) ?? SCREEN_QUALITIES[1]
}

/** Video codecs in the order we want them. VP9 keeps text and sharp edges much clearer
 *  than VP8 (the browser's usual pick) at the same bitrate; H.264 is often done by the
 *  graphics card. Helpers (rtx, red, fec) stay at the end. */
function codecRank(mime: string) {
  const m = mime.toLowerCase()
  if (m === 'video/vp9') return 0
  if (m === 'video/h264') return 1
  if (m === 'video/vp8') return 2
  if (m === 'video/av1') return 3
  return 4
}

/** my microphone in the running voice room; closed = a new connection starts without my voice */
const micGate: { track: MediaStreamTrack | null; closed: boolean } = { track: null, closed: false }
const micOf = new WeakMap<RTCPeerConnection, { sender: RTCRtpSender; track: MediaStreamTrack; on: boolean }>()
/** send my voice over this connection, or nothing at all (the data never leaves this PC) */
function routeMic(pc: RTCPeerConnection, on: boolean) {
  let m = micOf.get(pc)
  if (!m || m.track !== micGate.track) {
    const track = micGate.track, sender = track && pc.getSenders().find((s) => s.track === track)
    if (!sender) return
    micOf.set(pc, (m = { sender, track, on: true }))
  }
  if (m.on === on) return
  const it = m
  it.on = on
  it.sender.replaceTrack(on ? it.track : null).catch(() => (it.on = !on)) // (tried again a second later)
}

/**
 * The voice room's connection, with one change: every video we send (the screen share)
 * asks for VP9 first. The order is set right after the track is added, before the
 * browser makes the offer, so the other side picks from our order.
 */
class ScreenFriendlyPC extends SteadyPC {
  addTrack(track: MediaStreamTrack, ...streams: MediaStream[]): RTCRtpSender {
    const sender = super.addTrack(track, ...streams)
    if (track === micGate.track) {
      micOf.set(this, { sender, track, on: true })
      if (micGate.closed) routeMic(this, false) // before anything is sent; route() opens it for the right person
    }
    if (track.kind === 'video') {
      try {
        const tr = this.getTransceivers().find((t) => t.sender === sender)
        const codecs = RTCRtpSender.getCapabilities?.('video')?.codecs
        if (tr && codecs?.length && typeof tr.setCodecPreferences === 'function')
          tr.setCodecPreferences([...codecs].sort((a, b) => codecRank(a.mimeType) - codecRank(b.mimeType)))
      } catch {
        /* the browser keeps its own order */
      }
    }
    return sender
  }
}

// The quality chosen for each screen share, and the voice room it is sent in.
const screenQualityOf = new WeakMap<MediaStream, ScreenQuality>()
let activeRoom: Room | null = null

/**
 * Raises the send limit of my screen video to the chosen quality, for every
 * viewer. WebRTC picks a low limit by itself; this is the main fix for a
 * blurry screen share.
 */
async function tuneScreenSenders(room: Room | null, stream: MediaStream) {
  const q = screenQualityOf.get(stream)
  const track = stream.getVideoTracks()[0]
  if (!room || !q || !track) return
  for (const peer of Object.values(room.getPeers())) {
    const pc = peer.connection
    if (!pc) continue
    for (const sender of pc.getSenders()) {
      if (sender.track !== track) continue
      const params = sender.getParameters()
      if (!params.encodings?.length) continue
      for (const enc of params.encodings) {
        enc.maxBitrate = q.bitrate
        enc.maxFramerate = q.fps
        enc.scaleResolutionDownBy = 1
      }
      // When the network is short: 60 fps keeps it smooth, others keep it sharp.
      ;(params as { degradationPreference?: string }).degradationPreference =
        q.fps >= 60 ? 'maintain-framerate' : 'maintain-resolution'
      await sender.setParameters(params).catch(() => {})
    }
  }
}

/** Tune now and a bit later (the connection may still be setting up). */
function tuneScreenSoon(room: Room, stream: MediaStream) {
  for (const ms of [0, 1500, 5000]) setTimeout(() => tuneScreenSenders(room, stream), ms)
}

function videoConstraints(q: ScreenQuality): MediaTrackConstraints {
  return {
    width: { max: q.width },
    height: { max: q.height },
    frameRate: { ideal: q.fps, max: q.fps },
  }
}

/**
 * Changes the quality of a running screen share (no need to restart it).
 * Returns the size and fps the browser actually sends.
 */
export async function applyScreenQuality(stream: MediaStream, q: ScreenQuality) {
  const video = stream.getVideoTracks()[0]
  if (!video) return null
  screenQualityOf.set(stream, q)
  tuneScreenSenders(activeRoom, stream)
  // 'motion' keeps it smooth (games), 'detail' keeps text sharp.
  video.contentHint = q.fps >= 60 ? 'motion' : 'detail'
  try {
    await video.applyConstraints(videoConstraints(q))
  } catch {
    /* browser could not change it; keep what we have */
  }
  const s = video.getSettings()
  return { width: s.width ?? 0, height: s.height ?? 0, fps: Math.round(s.frameRate ?? 0) }
}

/** Asks the browser for a screen / window / tab to share. */
export async function startScreenShare(q: ScreenQuality): Promise<MediaStream> {
  const options = {
    video: videoConstraints(q),
    audio: true, // tab audio (e.g. a YouTube tab)
    systemAudio: 'exclude', // whole-screen audio would echo our voice chat back
    selfBrowserSurface: 'exclude', // don't offer this tab (mirror effect)
    surfaceSwitching: 'include',
  }
  const stream = await navigator.mediaDevices.getDisplayMedia(options as DisplayMediaStreamOptions)
  const video = stream.getVideoTracks()[0]
  if (video) video.contentHint = q.fps >= 60 ? 'motion' : 'detail'
  screenQualityOf.set(stream, q)
  return stream
}

export const canShareScreen = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia

/** Loudness (0..1, RMS) that counts as a LOUD moment (a shout, a laugh, a bang): makes a wave in
 *  the aquarium. Normal talking is about 0.03–0.12. A guess: tune after a real test. */
export const LOUD_LEVEL = 0.2
/** at most one loud moment per this many ms */
const LOUD_EVERY_MS = 1500

/** Checks mic loudness 10 times a second and reports speaking on/off (+ very loud moments). */
function startSpeakingDetection(stream: MediaStream, report: (speaking: boolean) => void, loud?: (loudness: number) => void, sampleRate?: number) {
  const ctx = new AudioContext(sampleRate ? { sampleRate } : undefined) // Firefox: must be the same as the stream's
  ctx.resume().catch(() => {})
  const source = ctx.createMediaStreamSource(stream)
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 512
  source.connect(analyser)

  const samples = new Float32Array(analyser.fftSize)
  const THRESHOLD = 0.02 // loudness needed to count as speaking
  const HOLD_MS = 300 // stay "speaking" a bit after the last loud moment
  let speaking = false
  let lastLoud = 0
  let lastShout = -1e9

  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples)
    let sum = 0
    for (const v of samples) sum += v * v
    const loudness = Math.sqrt(sum / samples.length)

    const now = performance.now()
    const micOn = stream.getAudioTracks().some((t) => t.enabled)
    if (micOn && loudness > THRESHOLD) lastLoud = now
    if (micOn && loudness > LOUD_LEVEL && now - lastShout > LOUD_EVERY_MS) {
      lastShout = now
      loud?.(loudness)
    }

    const next = micOn && now - lastLoud < HOLD_MS
    if (next !== speaking) {
      speaking = next
      report(next)
    }
  }, 100)

  return () => {
    clearInterval(timer)
    source.disconnect()
    ctx.close().catch(() => {})
  }
}

