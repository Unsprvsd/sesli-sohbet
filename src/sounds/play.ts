// SOUNDS OF THE MAIN SCREEN. Each sound is put together from short recorded parts, so the studio
// (audio-studio.html) can tune it live; Final → final.json "audio-<name>".
// join.wav = a dice click + two beeps cut from an ElevenLabs recording.

import { applyFinal } from '../ascii/tune'
import joinUrl from './join.wav'

export const SOUNDS = {
  /** someone came into my voice room: key click, low beep, higher beep */
  join: {
    volume: 1,
    pitch: 1,
    /** treble above this (Hz) is taken away: lower = softer */
    tone: 8000,
    click: 0.5,
    beep1: 0.8,
    beep2: 0.6,
    /** notes (Hz) */
    note1: 440,
    note2: 877,
    /** when the beeps start (seconds after the click) */
    at1: 0.07,
    at2: 0.18,
    /** 1 = the beeps ring out as recorded, less = shorter */
    length: 1,
  },
}
for (const [name, s] of Object.entries(SOUNDS)) applyFinal(s, `audio-${name}`)

export type SoundName = keyof typeof SOUNDS

/** the parts in join.wav: start, length (s) and the recorded note */
const CLICK = { at: 0, len: 0.0497, hz: 1 }
const LOW = { at: 0.0701, len: 0.1202, hz: 440 }
const HIGH = { at: 0.2107, len: 0.137, hz: 877 }
/** makes "volume 1" a quiet sound */
const BASE = 0.36

let parts: Promise<AudioBuffer> | null = null
function load(): Promise<AudioBuffer> {
  parts ??= fetch(joinUrl)
    .then((r) => r.arrayBuffer())
    .then((b) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b))
  parts.catch(() => (parts = null)) // no sound now; the next one tries again
  return parts
}

/** puts the sound on `out` at time t */
function build(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, t: number, name: SoundName, volume: number) {
  const S = SOUNDS[name]
  const soft = ctx.createBiquadFilter()
  soft.type = 'lowpass'
  soft.Q.value = -3 // no extra peak at the edge
  soft.frequency.value = S.tone
  const all = ctx.createGain()
  all.gain.value = BASE * S.volume * volume
  soft.connect(all).connect(out)
  const part = (p: typeof CLICK, at: number, level: number, rate: number, length = 1) => {
    if (level <= 0) return
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = rate
    const g = ctx.createGain()
    const start = t + at, dur = (p.len / rate) * length
    g.gain.setValueAtTime(level, start)
    if (length < 1) {
      // a cut beep still fades out softly
      g.gain.setValueAtTime(level, start + dur * 0.6)
      g.gain.linearRampToValueAtTime(0, start + dur)
    }
    src.connect(g).connect(soft)
    src.start(start, p.at, p.len * length)
  }
  /** the recording nearest to the note: less bending, more natural */
  const beep = (hz: number, at: number, level: number) => {
    const p = hz < 620 ? LOW : HIGH
    part(p, at, level, (hz / p.hz) * S.pitch, S.length)
  }
  part(CLICK, 0, S.click, S.pitch)
  beep(S.note1, S.at1, S.beep1)
  beep(S.note2, S.at2, S.beep2)
}

/** the finished sound as numbers (the studio draws it) */
export async function renderSound(name: SoundName, seconds: number): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * 44100), 44100)
  build(ctx, ctx.destination, await load(), 0, name, 1)
  return (await ctx.startRendering()).getChannelData(0)
}

/** several people at once = one sound */
const GAP_MS = 1500
const last = new Map<SoundName, number>()
let ctx: AudioContext | null = null
/** how often each sound was played (tests) */
export const played: Partial<Record<SoundName, number>> = {}

/** volume 0..1 (0 = off); `always` = also right after the last one (trying it out) */
export async function playSound(name: SoundName, volume: number, always = false) {
  if (volume <= 0) return
  const now = performance.now()
  if (!always && now - (last.get(name) ?? -GAP_MS) < GAP_MS) return
  // the browser allows sound only after the first click on the page
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  last.set(name, now)
  try {
    ctx ??= new AudioContext({ latencyHint: 'interactive' })
    if (ctx.state === 'suspended') await ctx.resume()
    const buffer = await load()
    build(ctx, ctx.destination, buffer, ctx.currentTime + 0.01, name, volume)
    played[name] = (played[name] ?? 0) + 1
  } catch {
    /* no sound this time */
  }
}
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __sounds?: object }).__sounds = played // dev only: tests count the sounds
