import { openMic } from './mic'
import { scoreOf, type Net, type SnapFinder } from './snap'
import net from './snapNet.json'
import type { OpenMic } from './snapMic'
import tapWorklet from './tapWorklet.js?url&no-inline'

export type Ear = { stream: MediaStream; close: () => void }

/** Lets the finder hear the microphone; the sound stays on this PC and is not kept.
 *  WITHOUT the browser's processing: its volume control and echo filter change a snap every time
 *  (the same snap got 30-83 % through them, 91-96 % without). */
export async function openEar(deviceId: string, finder: SnapFinder, onSnap: () => void): Promise<Ear> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { ...(deviceId && { deviceId: { exact: deviceId } }), echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  })
  const stop = () => stream.getTracks().forEach((t) => t.stop())
  let ctx: AudioContext | null = null
  try {
    ctx = new AudioContext({ sampleRate: 48000 })
    await ctx.audioWorklet.addModule(tapWorklet)
    const tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0, channelCount: 1, channelCountMode: 'explicit' })
    ctx.createMediaStreamSource(stream).connect(tap)
    finder.score = (p) => scoreOf(net as Net, p)
    finder.clear()
    finder.onSnap = onSnap
    tap.port.onmessage = (e: MessageEvent<Float32Array>) => finder.feed(e.data)
    return {
      stream,
      close: () => {
        tap.port.onmessage = null
        tap.port.postMessage('stop')
        finder.onSnap = () => {}
        finder.clear()
        ctx?.close().catch(() => {})
        stop()
      },
    }
  } catch (e) {
    ctx?.close().catch(() => {})
    stop()
    throw e
  }
}

export type HeardMic = OpenMic & { stream: MediaStream; raw: MediaStream; ear: MediaStream }

/** test page (snap-test.html): the microphone like the app opens it, plus the finder's ear */
export async function openHeardMic(deviceId: string, finder: SnapFinder, onSnap: () => void): Promise<HeardMic> {
  const mic = await openMic({ deviceId, filter: true, gate: -50, voiceOnly: true, blockPc: true })
  let ear: Ear
  try {
    ear = await openEar(deviceId, finder, onSnap)
  } catch (e) {
    mic.close()
    throw e
  }
  return {
    stream: mic.stream,
    raw: mic.raw,
    ear: ear.stream,
    send: (on) => mic.setEnabled(on),
    strict: (on) => (finder.strict = on),
    close: () => {
      ear.close()
      mic.close() // both together: the microphone itself is let go
    },
  }
}
