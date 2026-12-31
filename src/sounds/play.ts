// SOUNDS OF THE MAIN SCREEN. Each sound is put together from short recorded parts, so the studio
// (audio-studio.html) can tune it live; Final → final.json "audio-<name>".
// join.wav = a dice click + two beeps cut from an ElevenLabs recording; the typing = the dice clicks.

import { applyFinal } from '../ascii/tune'
import clicksUrl from '../dice/sounds/click.wav'
import clickSpots from '../dice/sounds/click.json'
import gullsUrl from './gulls.mp3'
import joinUrl from './join.wav'
import bark1 from './bark-1.wav'
import bark2 from './bark-2.wav'
import bark3 from './bark-3.wav'
import bark4 from './bark-4.wav'
import bark5 from './bark-5.wav'
import bark6 from './bark-6.wav'
import bark7 from './bark-7.wav'
import lash1 from './lash-1.wav'
import lash2 from './lash-2.wav'
import lash3 from './lash-3.wav'
import lash4 from './lash-4.wav'
import lash5 from './lash-5.wav'
import lash6 from './lash-6.wav'
import lash7 from './lash-7.wav'
import snitchUrl from './snitch.mp3'
import snitch2Url from './snitch-2.mp3'

/** a small sound is at most this long (s); the studio shows this much */
export const SOUND_SECONDS = 0.8
/** the seagull recording is longer */
const FLOCK_SECONDS = 8.2
const SNITCH_SECONDS = 6
const LASH_SECONDS = 1.1
const BARK_SECONDS = 1.45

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
  /** I turned my mic on / off (only I hear it): key click + ONE short beep, high = on, low = off */
  'mic-on': {
    volume: 0.4,
    pitch: 1,
    tone: 5000,
    click: 0.4,
    beep1: 0.6,
    beep2: 0,
    note1: 659,
    note2: 880,
    atClick: 0,
    at1: 0.045,
    at2: 0.14,
    length1: 0.6,
    length2: 0.6,
    from: 0,
    to: SOUND_SECONDS,
  },
  'mic-off': {
    volume: 0.4,
    pitch: 1,
    tone: 5000,
    click: 0.4,
    beep1: 0.6,
    beep2: 0,
    note1: 330,
    note2: 247,
    atClick: 0,
    at1: 0.045,
    at2: 0.14,
    length1: 0.6,
    length2: 0.6,
    from: 0,
    to: SOUND_SECONDS,
  },
  /** points given as a gift (the giver and the receiver hear it): click + two quick beeps up */
  gift: {
    volume: 0.45,
    pitch: 1,
    tone: 7000,
    click: 0.3,
    beep1: 0.5,
    beep2: 0.65,
    note1: 784,
    note2: 1175,
    atClick: 0,
    at1: 0.04,
    at2: 0.12,
    length1: 0.6,
    length2: 1,
    from: 0,
    to: SOUND_SECONDS,
  },
  /** a bought seagull flock flies over everyone's screen (a real sounding ElevenLabs recording) */
  flock: {
    volume: 0.35,
    pitch: 1,
    tone: 8000,
    gulls: 1,
    at: 0,
    rate: 1,
    length: 1,
    from: 0,
    to: FLOCK_SECONDS,
  },
  /** the golden snitch is here: quiet wings (ElevenLabs recording, several times in a row; nearly all of it is around 10 kHz, so no treble is cut);
   *  it stops when the snitch is caught or gone */
  snitch: {
    volume: 0.8,
    pitch: 1,
    tone: 20000,
    wings: 1,
    at: 0,
    rate: 1,
    length: 1,
    from: 0,
    to: SNITCH_SECONDS,
  },
  /** the second one: each snitch has one of the two */
  'snitch-2': {
    volume: 0.8,
    pitch: 1,
    tone: 20000,
    wings: 1,
    at: 0,
    rate: 1,
    length: 1,
    from: 0,
    to: SNITCH_SECONDS,
  },
  /** a kuki barks like a chihuahua, everyone hears it (ElevenLabs; `take` = which recording; 5-7 = the same dogs higher and several times) */
  bark: {
    volume: 1,
    pitch: 1,
    tone: 20000,
    take: 5,
    dog: 1,
    at: 0,
    rate: 1,
    length: 1,
    from: 0,
    to: BARK_SECONDS,
  },
  /** a master's whip, everyone hears it (ElevenLabs; `take` = which recording; 5-7 = put together from 2, 3 and 4: a quiet swoosh, then a hard crack) */
  lash: {
    volume: 1,
    pitch: 1,
    tone: 20000,
    take: 5,
    whip: 1,
    at: 0,
    rate: 1,
    length: 1,
    from: 0,
    to: LASH_SECONDS,
  },
  /** a new text message: a few keys typed quickly, the last one is Enter (deeper) */
  message: {
    volume: 0.5,
    pitch: 1,
    tone: 4500,
    key1: 0.5,
    key2: 0.4,
    key3: 0.55,
    key4: 0.8,
    // 5-8: the same rhythm once more, a little different (the user tuned 1-4)
    key5: 0.45,
    key6: 0.4,
    key7: 0.5,
    key8: 0.85,
    at1: 0,
    at2: 0.085,
    at3: 0.155,
    at4: 0.29,
    at5: 0.37,
    at6: 0.45,
    at7: 0.525,
    at8: 0.655,
    /** how high each key sounds (1 = as recorded) */
    rate1: 0.85,
    rate2: 1,
    rate3: 0.9,
    rate4: 0.62,
    rate5: 0.98,
    rate6: 0.93,
    rate7: 1.02,
    rate8: 0.94,
    length1: 0.6,
    length2: 0.6,
    length3: 0.6,
    length4: 0.8,
    length5: 0.6,
    length6: 0.6,
    length7: 0.6,
    length8: 0.35,
    from: 0,
    to: SOUND_SECONDS,
  },
}
for (const [name, s] of Object.entries(SOUNDS)) applyFinal(s, `audio-${name}`)

export type SoundName = keyof typeof SOUNDS
/** how much time the sound has (s) = what the studio shows */
export const secondsOf = (name: SoundName) => (name === 'flock' ? FLOCK_SECONDS : name === 'lash' ? LASH_SECONDS : name === 'bark' ? BARK_SECONDS : name.startsWith('snitch') ? SNITCH_SECONDS : SOUND_SECONDS)
/** every sound has these; the other settings belong to its parts */
export type SoundSettings = { volume: number; pitch: number; tone: number; from: number; to: number } & Record<string, number>

/** one recorded piece: which file, start + length (s), its note (Hz; 1 = no note) */
type Rec = { url: string; at: number; len: number; hz: number }
const CLICK: Rec = { url: joinUrl, at: 0, len: 0.0497, hz: 1 }
const LOW: Rec = { url: joinUrl, at: 0.0701, len: 0.1202, hz: 440 }
const HIGH: Rec = { url: joinUrl, at: 0.2107, len: 0.137, hz: 877 }
const key = (i: number): Rec => ({ url: clicksUrl, at: clickSpots[i][0], len: clickSpots[i][1], hz: 1 })

/** a part of a sound and the names of its settings; `note` in Hz picks the nearest recording */
type Part = {
  id: string
  label: string
  at: string
  lengthKey?: string
  note?: { key: string; unit: 'Hz' | 'x'; min: number; max: number }
  rec: (note: number) => Rec
}
const beepPart = (n: number): Part => ({
  id: `beep${n}`, label: `beep ${n}`, at: `at${n}`, lengthKey: `length${n}`,
  note: { key: `note${n}`, unit: 'Hz', min: 220, max: 1200 },
  rec: (hz) => (hz < 620 ? LOW : HIGH), // less bending, more natural
})
const keyPart = (n: number, spot: number): Part => ({
  id: `key${n}`, label: `key ${n}`, at: `at${n}`, lengthKey: `length${n}`,
  note: { key: `rate${n}`, unit: 'x', min: 0.4, max: 2 },
  rec: () => key(spot),
})
const CLICK_BEEPS: Part[] = [{ id: 'click', label: 'click', at: 'atClick', rec: () => CLICK }, beepPart(1), beepPart(2)]
const takes = (list: [string, number][]): Rec[] => list.map(([url, len]) => ({ url, at: 0, len, hz: 1 }))
const LASHES = takes([[lash1, 0.6], [lash2, 0.9], [lash3, 0.4], [lash4, 1], [lash5, 0.52], [lash6, 0.62], [lash7, 0.95]])
const BARKS = takes([[bark1, 0.55], [bark2, 0.76], [bark3, 0.72], [bark4, 0.64], [bark5, 1.08], [bark6, 1.08], [bark7, 1.335]])
/** how many recordings there are to choose from (studio) */
export const TAKES: Partial<Record<SoundName, number>> = { lash: LASHES.length, bark: BARKS.length }
const PARTS: Record<SoundName, Part[]> = {
  join: CLICK_BEEPS,
  leave: CLICK_BEEPS,
  'mic-on': CLICK_BEEPS,
  'mic-off': CLICK_BEEPS,
  gift: CLICK_BEEPS,
  flock: [{
    id: 'gulls', label: 'gulls', at: 'at', lengthKey: 'length', note: { key: 'rate', unit: 'x', min: 0.4, max: 2 },
    rec: () => ({ url: gullsUrl, at: 0, len: 7.95, hz: 1 }),
  }],
  snitch: [{
    id: 'wings', label: 'wings', at: 'at', lengthKey: 'length', note: { key: 'rate', unit: 'x', min: 0.4, max: 2 },
    rec: () => ({ url: snitchUrl, at: 0, len: 5.95, hz: 1 }),
  }],
  'snitch-2': [{
    id: 'wings', label: 'wings', at: 'at', lengthKey: 'length', note: { key: 'rate', unit: 'x', min: 0.4, max: 2 },
    rec: () => ({ url: snitch2Url, at: 0, len: 5.95, hz: 1 }),
  }],
  bark: [{
    id: 'dog', label: 'dog', at: 'at', lengthKey: 'length', note: { key: 'rate', unit: 'x', min: 0.4, max: 2 },
    rec: () => BARKS[SOUNDS.bark.take - 1] ?? BARKS[0],
  }],
  lash: [{
    id: 'whip', label: 'whip', at: 'at', lengthKey: 'length', note: { key: 'rate', unit: 'x', min: 0.4, max: 2 },
    rec: () => LASHES[SOUNDS.lash.take - 1] ?? LASHES[0],
  }],
  message: [keyPart(1, 0), keyPart(2, 1), keyPart(3, 2), keyPart(4, 5), keyPart(5, 1), keyPart(6, 0), keyPart(7, 4), keyPart(8, 5)],
}

/** makes "volume 1" a quiet sound */
const BASE = 0.36

const files = new Map<string, Promise<AudioBuffer>>()
function load(url: string): Promise<AudioBuffer> {
  const old = files.get(url)
  if (old) return old
  const file = fetch(url)
    .then((r) => r.arrayBuffer())
    .then((b) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b))
  files.set(url, file)
  file.catch(() => files.delete(url)) // no sound now; the next one tries again
  return file
}

/** the parts of a sound as they are now: when each starts, how long it is (s), how loud (its setting `id`) */
export function partsOf(name: SoundName) {
  const S: SoundSettings = SOUNDS[name]
  return PARTS[name].map((p) => {
    const note = p.note ? S[p.note.key] : 1
    const rec = p.rec(note)
    const rate = (note / rec.hz) * S.pitch
    const length = p.lengthKey ? S[p.lengthKey] : 1
    return { ...p, rec, rate, length, level: S[p.id], start: S[p.at], dur: (rec.len / rate) * length }
  })
}

/** puts the whole sound together on `out` */
async function build(ctx: BaseAudioContext, out: AudioNode, name: SoundName) {
  const S = SOUNDS[name]
  const soft = ctx.createBiquadFilter()
  soft.type = 'lowpass'
  soft.Q.value = -3 // no extra peak at the edge
  soft.frequency.value = S.tone
  const all = ctx.createGain()
  all.gain.value = BASE * S.volume
  soft.connect(all).connect(out)
  const parts = partsOf(name)
  const sounds = await Promise.all(parts.map((p) => load(p.rec.url)))
  parts.forEach((p, i) => {
    if (p.level <= 0) return
    const src = ctx.createBufferSource()
    src.buffer = sounds[i]
    src.playbackRate.value = p.rate
    const g = ctx.createGain()
    g.gain.setValueAtTime(p.level, p.start)
    if (p.length < 1) {
      // a cut beep still fades out softly
      g.gain.setValueAtTime(p.level, p.start + p.dur * 0.6)
      g.gain.linearRampToValueAtTime(0, p.start + p.dur)
    }
    src.connect(g).connect(soft)
    src.start(p.start, p.rec.at, p.rec.len * p.length)
  })
}

/** the whole sound (not cut), made again only when its settings changed */
const made = new Map<SoundName, { key: string; sound: Promise<AudioBuffer> }>()
export function renderSound(name: SoundName): Promise<AudioBuffer> {
  const key = JSON.stringify({ ...SOUNDS[name], from: 0, to: 0 })
  const old = made.get(name)
  if (old?.key === key) return old.sound
  const off = new OfflineAudioContext(1, Math.ceil(secondsOf(name) * 44100), 44100)
  const sound = build(off, off.destination, name).then(() => off.startRendering())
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
  return g
}

/** what the app would play, as samples (44100 Hz, mono): for the studio's export */
export async function renderCut(name: SoundName): Promise<Float32Array> {
  const off = new OfflineAudioContext(1, Math.ceil(cutLength(name) * 44100), 44100)
  playCut(off, await renderSound(name), name, 0, 1)
  return (await off.startRendering()).getChannelData(0)
}

/** several people / messages quickly after each other = one sound */
const GAP_MS: Record<SoundName, number> = { join: 1500, leave: 1500, 'mic-on': 0, 'mic-off': 0, gift: 300, flock: 9000, lash: 0, bark: 0, snitch: 0, 'snitch-2': 0, message: 3000 }
const last = new Map<SoundName, number>()
let ctx: AudioContext | null = null
/** what plays now, to stop it early */
const now = new Map<SoundName, GainNode>()
/** a stop that came before the sound was ready */
const stopped = new Map<SoundName, number>()
/** how often each sound was played (tests) */
export const played: Partial<Record<SoundName, number>> = {}

/** volume 0..1 (0 = off); `always` = also right after the last one (trying it out) */
export async function playSound(name: SoundName, volume: number, always = false) {
  if (volume <= 0) return
  const started = performance.now()
  if (!always && started - (last.get(name) ?? -1e9) < GAP_MS[name]) return
  // the browser allows sound only after the first click on the page
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  last.set(name, started)
  try {
    ctx ??= new AudioContext({ latencyHint: 'interactive' })
    if (ctx.state === 'suspended') await ctx.resume()
    const buffer = await renderSound(name)
    if ((stopped.get(name) ?? -1) > started) return
    now.set(name, playCut(ctx, buffer, name, ctx.currentTime + 0.01, volume))
    played[name] = (played[name] ?? 0) + 1
  } catch {
    /* no sound this time */
  }
}
/** ends a long sound softly */
export function stopSound(name: SoundName) {
  stopped.set(name, performance.now())
  const g = now.get(name)
  now.delete(name)
  if (!g || !ctx) return
  const t = ctx.currentTime
  g.gain.cancelScheduledValues(t)
  g.gain.setTargetAtTime(0, t, 0.08)
}
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __sounds?: object }).__sounds = played // dev only: tests count the sounds
