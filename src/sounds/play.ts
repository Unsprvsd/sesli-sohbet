// SOUNDS OF THE MAIN SCREEN. Each sound is put together from short recorded parts, so the studio
// (audio-studio.html) can tune it live; Final → final.json "audio-<name>".
// join.wav = a dice click + two beeps cut from an ElevenLabs recording.

import { applyFinal } from '../ascii/tune'
import joinUrl from './join.wav'

/** a sound is at most this long (s); the studio shows this much */
export const SOUND_SECONDS = 0.8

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
    /** when each part starts (s) */
    atClick: 0,
    at1: 0.07,
    at2: 0.18,
    /** 1 = the beep rings out as recorded, less = shorter */
    length1: 1,
    length2: 1,
    /** only this part is played (s): the two lines in the studio */
    from: 0,
    to: SOUND_SECONDS,
  },
  /** someone left my voice room: the join sound backwards (high beep, low beep, key click) */
  leave: {
    volume: 0.5,
    pitch: 1,
    tone: 8000,
    click: 0.35,
    beep1: 0.5,
    beep2: 0.7,
    note1: 877,
    note2: 440,
    atClick: 0.25,
    at1: 0,
    at2: 0.12,
    length1: 1,
    length2: 1,
    from: 0,
    to: SOUND_SECONDS,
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

export type PartName = 'click' | 'beep1' | 'beep2'
/** the three parts of a sound: when each starts, how long it is (s), which recording it plays */
export function partsOf(name: SoundName) {
  const S = SOUNDS[name]
  const part = (id: PartName, rec: typeof CLICK, at: number, level: number, rate: number, length: number) =>
    ({ id, rec, at, level, rate, length, dur: (rec.len / rate) * length })
  /** the recording nearest to the note: less bending, more natural */
  const beep = (id: PartName, hz: number, at: number, level: number, length: number) => {
    const rec = hz < 620 ? LOW : HIGH
    return part(id, rec, at, level, (hz / rec.hz) * S.pitch, length)
  }
  return [
    part('click', CLICK, S.atClick, S.click, S.pitch, 1),
    beep('beep1', S.note1, S.at1, S.beep1, S.length1),
    beep('beep2', S.note2, S.at2, S.beep2, S.length2),
  ]
}

/** puts the whole sound together on `out` */
function build(ctx: BaseAudioContext, out: AudioNode, buffer: AudioBuffer, name: SoundName) {
  const S = SOUNDS[name]
  const soft = ctx.createBiquadFilter()
  soft.type = 'lowpass'
  soft.Q.value = -3 // no extra peak at the edge
  soft.frequency.value = S.tone
  const all = ctx.createGain()
  all.gain.value = BASE * S.volume
  soft.connect(all).connect(out)
  for (const p of partsOf(name)) {
    if (p.level <= 0) continue
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = p.rate
    const g = ctx.createGain()
    g.gain.setValueAtTime(p.level, p.at)
    if (p.length < 1) {
      // a cut beep still fades out softly
      g.gain.setValueAtTime(p.level, p.at + p.dur * 0.6)
      g.gain.linearRampToValueAtTime(0, p.at + p.dur)
    }
    src.connect(g).connect(soft)
    src.start(p.at, p.rec.at, p.rec.len * p.length)
  }
}

/** the whole sound (not cut), made again only when its settings changed */
const made = new Map<SoundName, { key: string; sound: Promise<AudioBuffer> }>()
export function renderSound(name: SoundName): Promise<AudioBuffer> {
  const key = JSON.stringify({ ...SOUNDS[name], from: 0, to: 0 })
  const old = made.get(name)
  if (old?.key === key) return old.sound
  const sound = load().then((parts) => {
    const off = new OfflineAudioContext(1, Math.ceil(SOUND_SECONDS * 44100), 44100)
    build(off, off.destination, parts, name)
    return off.startRendering()
  })
  sound.catch(() => made.delete(name))
  made.set(name, { key, sound })
  return sound
}

/** how long the part between the two lines is (s) */
const cutLength = (name: SoundName) => Math.max(0.02, SOUNDS[name].to - SOUNDS[name].from)

/** plays only the part between the two lines, with tiny fades so that a cut never clicks */
function playCut(ctx: BaseAudioContext, buffer: AudioBuffer, name: SoundName, t: number, volume: number) {
  const { from } = SOUNDS[name]
  const end = t + cutLength(name)
  const src = ctx.createBufferSource()
  src.buffer = buffer
  const g = ctx.createGain()
  g.gain.setValueAtTime(from > 0 ? 0 : volume, t)
  g.gain.linearRampToValueAtTime(volume, t + 0.003)
  g.gain.setValueAtTime(volume, end - 0.01)
  g.gain.linearRampToValueAtTime(0, end)
  src.connect(g).connect(ctx.destination)
  src.start(t, from, end - t)
}

/** what the app would play, as samples (44100 Hz, mono): for the studio's export */
export async function renderCut(name: SoundName): Promise<Float32Array> {
  const off = new OfflineAudioContext(1, Math.ceil(cutLength(name) * 44100), 44100)
  playCut(off, await renderSound(name), name, 0, 1)
  return (await off.startRendering()).getChannelData(0)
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
    const buffer = await renderSound(name)
    playCut(ctx, buffer, name, ctx.currentTime + 0.01, volume)
    played[name] = (played[name] ?? 0) + 1
  } catch {
    /* no sound this time */
  }
}
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __sounds?: object }).__sounds = played // dev only: tests count the sounds
