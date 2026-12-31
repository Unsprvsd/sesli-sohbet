import { openMic } from './mic'
import { scoreOf, type Net, type SnapFinder } from './snap'
import net from './snapNet.json'
import type { OpenMic } from './snapMic'
import tapWorklet from './tapWorklet.js?url&no-inline'

export type HeardMic = OpenMic & { stream: MediaStream; raw: MediaStream; ear: MediaStream }

/** opens the microphone like the app does (noise filter + gate) and lets the finder hear the raw sound */
export async function openHeardMic(deviceId: string, finder: SnapFinder, onSnap: () => void): Promise<HeardMic> {
  const mic = await openMic({ deviceId, filter: true, gate: -50, voiceOnly: true, blockPc: true })
  // without the filter friends get the raw mic itself: then "quiet" could not listen on
  if (!mic.filtered) {
    mic.close()
    throw new Error('The noise filter does not work in this browser; the snap needs it.')
  }
  // The finder gets the same microphone WITHOUT the browser's processing: its volume control and echo filter
  // change a snap every time (the same snap got 30-83 % through them, 99 % without).
  let ear: MediaStream
  try {
    ear = await navigator.mediaDevices.getUserMedia({
      audio: { ...(deviceId && { deviceId: { exact: deviceId } }), echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
  } catch (e) {
    mic.close()
    throw e
  }
  const deaf = () => ear.getTracks().forEach((t) => t.stop())
  const ctx = new AudioContext({ sampleRate: 48000 })
  try {
    await ctx.audioWorklet.addModule(tapWorklet)
    const tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
    ctx.createMediaStreamSource(ear).connect(tap)
    finder.score = (p) => scoreOf(net as Net, p)
    finder.clear()
    finder.onSnap = onSnap
    tap.port.onmessage = (e: MessageEvent<Float32Array>) => finder.feed(e.data)
    return {
      stream: mic.stream,
      raw: mic.raw,
      ear,
      send: (on) => mic.stream.getAudioTracks().forEach((t) => (t.enabled = on)),
      strict: (on) => (finder.strict = on),
      close: () => {
        tap.port.onmessage = null
        tap.port.postMessage('stop')
        finder.onSnap = () => {}
        finder.clear()
        ctx.close().catch(() => {})
        deaf()
        mic.close() // both together: the microphone itself is let go
      },
    }
  } catch (e) {
    ctx.close().catch(() => {})
    deaf()
    mic.close()
    throw e
  }
}
