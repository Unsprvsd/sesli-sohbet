// AUDIO STUDIO (audio-studio.html) — every sound effect of the app, one entry per sound.
// A new sound = its settings in SOUNDS (src/sounds/play.ts) + an entry here + "audio-<name>": {} in final.json.

import { SOUNDS, TAKES, secondsOf, type SoundName } from '../sounds/play'
import { startAudio } from './audio'
import { exportWav } from './exportWav'
import type { Knob } from '../ascii/tune'
import { grp, n, type Scene } from './knobs'

/** knobs of the sounds made of a key click + two beeps */
const CLICK_BEEPS: Knob[] = [
  ...grp('parts', n('click', 'key click', 0, 1.5, 0.05, '0 = none'), n('beep1', 'first beep', 0, 1.5, 0.05, '0 = none'), n('beep2', 'second beep', 0, 1.5, 0.05, '0 = none')),
  ...grp('notes', n('note1', 'first beep (Hz)', 220, 1200, 1), n('note2', 'second beep (Hz)', 220, 1200, 1)),
  ...grp('timing', n('atClick', 'key click starts (s)', 0, 0.75, 0.005), n('at1', 'first beep starts (s)', 0, 0.75, 0.005), n('at2', 'second beep starts (s)', 0, 0.75, 0.005)),
  ...grp('length', n('length1', 'first beep', 0.2, 1, 0.01, '1 = as recorded'), n('length2', 'second beep', 0.2, 1, 0.01, '1 = as recorded')),
]
/** knobs of the typing sound */
const KEYS: Knob[] = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((k) =>
  grp(`key ${k}`, n(`key${k}`, 'level', 0, 1.5, 0.05, '0 = none'), n(`at${k}`, 'starts (s)', 0, 0.75, 0.005), n(`rate${k}`, 'pitch', 0.4, 2, 0.01, 'lower = bigger key'), n(`length${k}`, 'length', 0.2, 1, 0.01, '1 = as recorded')))

const sound = (name: SoundName, where: string, parts: Knob[]): Scene => ({
  id: `audio-${name}`,
  name,
  where,
  note: 'Mouse on a part: up / down = louder / quieter, left / right = move, its right edge = length, wheel = note. Empty place: up / down = volume. The two lines = cut. Ctrl+Z = undo. Space or a click = listen.',
  settings: SOUNDS[name],
  knobs: [
    ...grp('cut', n('from', 'start (s)', 0, secondsOf(name), 0.005), n('to', 'end (s)', 0, secondsOf(name), 0.005)),
    ...grp('loudness + tone', n('volume', 'volume', 0, 3, 0.05), n('pitch', 'pitch (all)', 0.5, 1.6, 0.02, 'lower = deeper and calmer'), n('tone', 'treble up to (Hz)', 500, name.startsWith('snitch') || name === 'lash' || name === 'bark' ? 20000 : 8000, 100, 'lower = softer, duller')),
    ...parts,
  ],
  mount(canvas, _stage, changed) {
    const a = startAudio(canvas, name, changed)
    // several recordings: one button each, a click chooses and plays it
    const takes = Object.fromEntries(Array.from({ length: TAKES[name] ?? 0 }, (_, i) => [`sound ${i + 1}`, () => {
      ;(SOUNDS[name] as Record<string, number>).take = i + 1
      changed?.()
      a.play()
    }]))
    return { stop: a.stop, actions: { ...takes, play: a.play, 'whole sound': a.whole, 'export .wav': () => exportWav(name) } }
  },
})

export const SCENES: Scene[] = [
  sound('join', 'someone comes into my voice room', CLICK_BEEPS),
  sound('leave', 'someone leaves my voice room', CLICK_BEEPS),
  sound('gift', 'points sent as a gift (the giver and the receiver hear it)', CLICK_BEEPS),
  sound('flock', 'a seagull flock from "$ spend" flies over everyone', [
    ...grp('gulls', n('gulls', 'level', 0, 1.5, 0.05), n('at', 'starts (s)', 0, 5, 0.05), n('rate', 'pitch', 0.4, 2, 0.01, 'lower = bigger birds, slower'), n('length', 'length', 0.2, 1, 0.01, '1 = as recorded, less = fades out earlier')),
  ]),
  sound('snitch', 'the golden snitch flies over the screen (stops when it is caught or gone)', [
    ...grp('wings', n('wings', 'level', 0, 1.5, 0.05), n('at', 'starts (s)', 0, 3, 0.05), n('rate', 'pitch', 0.4, 2, 0.01, 'lower = bigger, slower wings'), n('length', 'length', 0.2, 1, 0.01)),
  ]),
  sound('snitch-2', 'the second sound of the golden snitch: it flies over the screen (stops when it is caught or gone)', [
    ...grp('wings', n('wings', 'level', 0, 1.5, 0.05), n('at', 'starts (s)', 0, 3, 0.05), n('rate', 'pitch', 0.4, 2, 0.01, 'lower = bigger, slower wings'), n('length', 'length', 0.2, 1, 0.01)),
  ]),
  sound('lash', 'a master cracks the whip ("$ spend", everyone hears it)', [
    { key: 'take', label: 'which recording', kind: 'choice', group: 'whip', options: { '1: sharp crack': 1, '2: swoosh + crack': 2, '3: short slap': 3, '4: long whoosh + crack': 4, '5: short swoosh, hard crack': 5, '6: long swoosh, one dry snap': 6, '7: long swoosh, crack + echo': 7 } },
    ...grp('whip', n('whip', 'level', 0, 1.5, 0.05), n('at', 'starts (s)', 0, 0.5, 0.01), n('rate', 'pitch', 0.4, 2, 0.01, 'lower = heavier'), n('length', 'length', 0.2, 1, 0.01)),
  ]),
  sound('bark', 'a kuki barks ("$ spend", everyone hears it)', [
    { key: 'take', label: 'which recording', kind: 'choice', group: 'dog', options: { '1: one bark': 1, '2: two yaps': 2, '3: tiny puppy yip': 3, '4: three quick yaps': 4, '5: yap yap, yap yap (high)': 5, '6: angry yaps twice (high)': 6, '7: four barks (highest)': 7 } },
    ...grp('dog', n('dog', 'level', 0, 1.5, 0.05), n('at', 'starts (s)', 0, 0.5, 0.01), n('rate', 'pitch', 0.4, 2, 0.01, 'higher = smaller dog'), n('length', 'length', 0.2, 1, 0.01)),
  ]),
  sound('mic-on', 'I turn my microphone on (only I hear it)', CLICK_BEEPS),
  sound('mic-off', 'I turn my microphone off (only I hear it)', CLICK_BEEPS),
  sound('message', 'a new text message (when I am not reading that channel)', KEYS),
]
