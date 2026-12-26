import { RnnoiseWorkletNode, loadRnnoise } from '@sapphi-red/web-noise-suppressor'
import rnnoiseWorklet from '@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url'
import rnnoiseWasm from '@sapphi-red/web-noise-suppressor/rnnoise.wasm?url'
import rnnoiseSimdWasm from '@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url'
import gateWorklet from './gateWorklet.js?url&no-inline'

// My microphone, cleaned on this PC before it is sent:
// mic → RNNoise (small neural net, takes out fan / hum / hiss) → gate (silence while I don't talk).
// If anything here does not work in a browser, the plain mic is used, like before.

/** gate slider, in dB. At GATE_OFF the gate is always open. */
export const GATE_OFF = -70
export const GATE_MAX = -20
export const GATE_DEFAULT = -50

export type Mic = {
  /** what the others hear */
  stream: MediaStream
  /** straight from the microphone (the same stream when the filter does not run) */
  raw: MediaStream
  filtered: boolean
  /** sample rate of the filter, undefined = no filter */
  sampleRate?: number
  setEnabled: (on: boolean) => void
  setGate: (db: number) => void
  /** loudness after the noise filter, before the gate (dB), for the mic test */
  level: () => number
  close: () => void
}

type MicOptions = {
  deviceId: string
  filter: boolean
  gate: number
  /** the gate opens only for a voice, not for key presses and clicks (40 ms more delay) */
  voiceOnly: boolean
  /** take out everything this PC plays (notifications, videos, other programs), not only our own page */
  blockPc: boolean
}

let wasm: Promise<ArrayBuffer> | null = null
function getWasm() {
  wasm ??= loadRnnoise({ url: rnnoiseWasm, simdUrl: rnnoiseSimdWasm }).catch((e) => {
    wasm = null // try again next time
    throw e
  })
  return wasm
}

const stop = (s: MediaStream) => s.getTracks().forEach((t) => t.stop())

export async function openMic({ deviceId, filter, gate, voiceOnly, blockPc }: MicOptions): Promise<Mic> {
  if (filter && typeof AudioWorkletNode !== 'undefined') {
    // the browser's own noise filter is off here: two filters in a row make a voice sound hollow
    const raw = await getUserMic(deviceId, false, blockPc)
    try {
      return await withFilter(raw, gate, voiceOnly)
    } catch (e) {
      console.warn('noise filter does not work here, using the plain mic', e)
      stop(raw)
    }
  }
  const raw = await getUserMic(deviceId, true, blockPc)
  return {
    stream: raw,
    raw,
    filtered: false,
    setEnabled: (on) => raw.getAudioTracks().forEach((t) => (t.enabled = on)),
    setGate: () => {},
    level: () => -100,
    close: () => stop(raw),
  }
}

async function withFilter(raw: MediaStream, gateDb: number, voiceOnly: boolean): Promise<Mic> {
  const ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' }) // RNNoise knows only 48 kHz
  try {
    const wasmBinary = await inTime(
      Promise.all([getWasm(), ctx.audioWorklet.addModule(rnnoiseWorklet), ctx.audioWorklet.addModule(gateWorklet), ctx.resume()]),
      8000,
    ).then((r) => r[0])
    if (ctx.state !== 'running') throw new Error('audio is not running')

    const source = ctx.createMediaStreamSource(raw)
    const clean = new RnnoiseWorkletNode(ctx, { maxChannels: 1, wasmBinary })
    clean.channelCount = 1
    clean.channelCountMode = 'explicit'
    const gate = new AudioWorkletNode(ctx, 'voice-gate', {
      channelCount: 1,
      channelCountMode: 'explicit',
      outputChannelCount: [1],
      processorOptions: { voiceOnly, lateMs: voiceOnly ? 50 : 10 },
    })
    const threshold = gate.parameters.get('threshold')!
    threshold.value = gateDb
    const meter = ctx.createAnalyser()
    meter.fftSize = 2048
    const out = ctx.createMediaStreamDestination()
    out.channelCount = 1
    source.connect(clean).connect(gate).connect(out)
    clean.connect(meter)

    // phones pause audio after a call etc.: start it again
    ctx.onstatechange = () => {
      if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {})
    }

    const samples = new Float32Array(meter.fftSize)
    return {
      stream: out.stream,
      raw,
      filtered: true,
      sampleRate: ctx.sampleRate,
      setEnabled: (on) => [...raw.getAudioTracks(), ...out.stream.getAudioTracks()].forEach((t) => (t.enabled = on)),
      setGate: (db) => (threshold.value = db),
      level: () => {
        meter.getFloatTimeDomainData(samples)
        let sum = 0
        for (const v of samples) sum += v * v
        return 10 * Math.log10(sum / samples.length + 1e-10)
      },
      close: () => {
        ctx.onstatechange = null
        stop(raw)
        stop(out.stream)
        clean.destroy()
        ctx.close().catch(() => {})
      },
    }
  } catch (e) {
    ctx.close().catch(() => {})
    throw e
  }
}

function inTime<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error('took too long')), ms)
    p.then(ok, fail).finally(() => clearTimeout(t))
  })
}

async function getUserMic(deviceId: string, noiseSuppression: boolean, blockPc: boolean): Promise<MediaStream> {
  // true = Chrome / Edge take out only what the browser itself plays; 'all' = what the whole PC plays
  // (costs delay: it waits for the PC's sound to compare). Browsers that don't know 'all' read it as true.
  const echoCancellation = (blockPc ? { ideal: 'all' } : true) as ConstrainBoolean
  const base = { echoCancellation, noiseSuppression, autoGainControl: true }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: deviceId ? { ...base, deviceId: { exact: deviceId } } : base,
      video: false,
    })
  } catch (e) {
    // Chosen mic was unplugged → fall back to the default one.
    if (deviceId && e instanceof DOMException && e.name === 'OverconstrainedError') {
      return navigator.mediaDevices.getUserMedia({ audio: base, video: false })
    }
    throw e
  }
}

export function micErrorText(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError') return 'Microphone permission denied. Allow it from the browser address bar.'
  if (name === 'NotFoundError') return 'No microphone found.'
  if (name === 'NotReadableError') return 'The microphone is being used by another app.'
  return 'Could not open the microphone.'
}
