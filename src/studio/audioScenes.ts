// AUDIO STUDIO (audio-studio.html) — every sound effect of the app, one entry per sound.
// A new sound = its settings in SOUNDS (src/sounds/play.ts) + an entry here + "audio-<name>": {} in final.json.

import { SOUNDS, SOUND_SECONDS, type SoundName } from '../sounds/play'
import { startAudio } from './audio'
import { grp, n, type Scene } from './knobs'

const sound = (name: SoundName, where: string): Scene => ({
  id: `audio-${name}`,
  name,
  where,
  note: 'Drag the two lines: only the bright part between them is played (Final = the app plays only that part, the rest can come back). Space, a click on the picture or "play" = listen. After you move a knob it plays by itself. Compare two versions with A / B, then Final.',
  settings: SOUNDS[name],
  knobs: [
    ...grp('cut', n('from', 'start (s)', 0, SOUND_SECONDS, 0.005), n('to', 'end (s)', 0, SOUND_SECONDS, 0.005)),
    ...grp('loudness + tone', n('volume', 'volume', 0, 3, 0.05), n('pitch', 'pitch (all)', 0.5, 1.6, 0.02, 'lower = deeper and calmer'), n('tone', 'treble up to (Hz)', 500, 8000, 100, 'lower = softer, duller')),
    ...grp('parts', n('click', 'key click', 0, 1.5, 0.05, '0 = none'), n('beep1', 'first beep', 0, 1.5, 0.05, '0 = none'), n('beep2', 'second beep', 0, 1.5, 0.05, '0 = none')),
    ...grp('notes', n('note1', 'first beep (Hz)', 220, 1200, 1), n('note2', 'second beep (Hz)', 220, 1200, 1)),
    ...grp('timing', n('atClick', 'key click (s)', 0, 0.5, 0.01), n('at1', 'first beep starts (s)', 0, 0.3, 0.01), n('at2', 'second beep starts (s)', 0, 0.4, 0.01), n('length', 'beep length', 0.3, 1, 0.05)),
  ],
  mount(canvas, _stage, changed) {
    const a = startAudio(canvas, name, changed)
    return { stop: a.stop, actions: { play: a.play, 'whole sound': a.whole } }
  },
})

export const SCENES: Scene[] = [
  sound('join', 'someone comes into my voice room'),
  sound('leave', 'someone leaves my voice room'),
]
