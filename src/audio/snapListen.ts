import { openMic } from './mic'
import { scoreOf, type Net, type SnapFinder } from './snap'
import net from './snapNet.json'
import type { OpenMic } from './snapMic'
import tapWorklet from './tapWorklet.js?url&no-inline'

export type HeardMic = OpenMic & { stream: MediaStream; raw: MediaStream }

/** opens the microphone like the app does (noise filter + gate) and lets the finder hear the raw sound */
export async function openHeardMic(deviceId: string, finder: SnapFinder, onSnap: () => void): Promise<HeardMic> {
  const mic = await openMic({ deviceId, filter: true, gate: -50, voiceOnly: true, blockPc: true })
  // without the filter friends get the raw mic itself: then "quiet" could not listen on
  if (!mic.filtered) {
    mic.close()
    throw new Error('The noise filter does not work in this browser; the snap needs it.')
  }
  const ctx = new AudioContext({ sampleRate: 48000 })
  try {
    await ctx.audioWorklet.addModule(tapWorklet)
    const tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
    ctx.createMediaStreamSource(mic.raw).connect(tap)
    finder.score = (p) => scoreOf(net as Net, p)
    finder.clear()
    finder.onDouble = onSnap
    tap.port.onmessage = (e: MessageEvent<Float32Array>) => finder.feed(e.data)
    return {
      stream: mic.stream,
      raw: mic.raw,
      send: (on) => mic.stream.getAudioTracks().forEach((t) => (t.enabled = on)),
      strict: (on) => (finder.strict = on),
      close: () => {
        tap.port.onmessage = null
        tap.port.postMessage('stop')
        finder.onDouble = () => {}
        finder.clear()
        ctx.close().catch(() => {})
        mic.close() // stops the microphone itself
      },
    }
  } catch (e) {
    ctx.close().catch(() => {})
    mic.close()
    throw e
  }
}
