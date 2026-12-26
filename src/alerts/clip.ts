// ALERT SOUNDS: a short piece of an uploaded sound file.
// Kept and sent as plain samples (mono, 16 bit, 24000 per second): 8 s = 384 KB, and every
// browser can play it. The name of a clip (`id`) is made from its samples, so the same sound
// is never sent twice to the same person and nobody can send something else under its name.

export const RATE = 24000
/** an alert is at most this long (s) */
export const MAX_SECS = 8
export const MIN_SECS = 0.2
export const MAX_BYTES = MAX_SECS * RATE * 2
/** bigger files are refused (a decoded file is about 10x larger in memory) */
export const MAX_FILE_MB = 15

export type Clip = Int16Array<ArrayBuffer>

/** reads any sound file the browser knows (mp3, wav, ogg, m4a …) as mono samples */
export async function readFile(file: File): Promise<Float32Array<ArrayBuffer>> {
  const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer())
  const out = new Float32Array(sound.length)
  for (let c = 0; c < sound.numberOfChannels; c++) {
    const ch = sound.getChannelData(c)
    for (let i = 0; i < out.length; i++) out[i] += ch[i] / sound.numberOfChannels
  }
  return out
}

/** the part between two times (s), with tiny fades so that the cut never clicks */
export function cut(samples: Float32Array, from: number, to: number): Clip {
  const a = Math.max(0, Math.round(from * RATE))
  const n = Math.min(samples.length - a, Math.round((to - from) * RATE), MAX_SECS * RATE)
  const fade = Math.min(Math.floor(n / 2), Math.round(RATE * 0.008))
  const out = new Int16Array(n)
  for (let i = 0; i < n; i++) {
    const edge = Math.min(1, i / fade, (n - 1 - i) / fade)
    out[i] = Math.round(Math.max(-1, Math.min(1, samples[a + i])) * edge * 32767)
  }
  return out
}

export async function idOf(clip: Clip): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', clip))
  return [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const secsOf = (clip: Clip) => clip.length / RATE

/** Loud and quiet files come out about equally loud. Worked out by the LISTENER,
 *  so nobody can send an extra loud one. */
function levelOf(clip: Clip) {
  let sum = 0
  let peak = 1
  for (const v of clip) {
    sum += v * v
    peak = Math.max(peak, Math.abs(v))
  }
  const rms = Math.sqrt(sum / Math.max(1, clip.length)) / 32768
  return Math.min(8, 0.14 / Math.max(rms, 1e-4), 0.8 / (peak / 32768))
}

let ctx: AudioContext | null = null
let playing: { src: AudioBufferSourceNode; gain: GainNode } | null = null
/** how loud each clip that started was (tests) */
export const started: number[] = []

export function stopClip() {
  playing?.src.stop()
  playing = null
}

/** follows the volume slider while it plays */
let level = 0
export function setClipVolume(volume: number) {
  if (playing) playing.gain.gain.value = level * volume
}

/** plays a clip (one at a time: a new one ends the old one) */
export async function playClip(clip: Clip, volume: number) {
  if (!clip.length) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') await ctx.resume()
    stopClip()
    const sound = ctx.createBuffer(1, clip.length, RATE)
    const ch = sound.getChannelData(0)
    for (let i = 0; i < clip.length; i++) ch[i] = clip[i] / 32768
    const src = ctx.createBufferSource()
    src.buffer = sound
    const gain = ctx.createGain()
    level = levelOf(clip)
    gain.gain.value = level * volume
    src.connect(gain).connect(ctx.destination)
    src.start()
    playing = { src, gain }
    src.onended = () => {
      if (playing?.src === src) playing = null
    }
    started.push(gain.gain.value)
  } catch {
    /* no sound this time */
  }
}
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __alerts?: number[] }).__alerts = started // dev only: tests count the alerts
