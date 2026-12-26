// Noise gate (runs on the browser's audio thread): silence while nobody talks.
// Opens fast, waits a bit, closes slowly. The sound is sent a little late, so the gate is
// already open when the first letter of a word arrives.
//
// voiceOnly: loud is not enough, it must also sound like a voice. A voice (vowels) repeats itself
// 70–500 times a second for a while; a key press is one short, irregular click. So clicks
// never open the gate. (While I talk the gate is open: then keys can be heard a little.)
//
// The wait is only needed for the first syllable. After that the sound catches up with real time:
// a voice repeats itself, so one repeat (2–14 ms) is skipped now and then, with a soft crossfade,
// until almost nothing of the wait is left. In the next pause the wait starts again.
const LOW = 6 // every 6 samples become one (48 kHz → 8 kHz): enough to find the pitch, cheap
const WINDOW = 240 // 30 ms at 8 kHz
const LAG_MIN = 16 // 500 Hz
const LAG_MAX = 114 // 70 Hz
const STEP = 80 // look every 10 ms
const RING = 8192 // sound kept, in samples (a power of 2)
const FADE = 192 // crossfade of a skip: 4 ms
const SKIP_MIN = 96 // shortest skip: 2 ms
const SKIP_MAX = 672 // longest skip: 14 ms
const SKIP_EVERY = 960 // at most one skip per 20 ms

class Gate extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    // dB; at the lowest value the gate is always open
    return [{ name: 'threshold', defaultValue: -50, minValue: -70, maxValue: 0, automationRate: 'k-rate' }]
  }
  constructor(options) {
    super()
    const o = options.processorOptions ?? {}
    this.voiceOnly = !!o.voiceOnly
    // stays open this long after the last voice; longer for voiceOnly: "s", "t" at a word's end are no "voice"
    this.stay = sampleRate * (this.voiceOnly ? 0.5 : 0.3)
    this.ring = new Float32Array(RING)
    this.at = 0 // samples written so far
    this.wait = Math.round((sampleRate * (o.lateMs ?? 10)) / 1000)
    this.late = this.wait // how far behind real time I am playing now
    this.catchUp = o.catchUp ?? true
    this.skip = 0 // samples to jump over in the running crossfade, 0 = none
    this.fade = 0
    this.sinceSkip = 0
    this.power = 0
    this.hold = 0
    this.gain = 0
    this.up = 1 / (sampleRate * 0.005)
    this.down = 1 / (sampleRate * 0.12)
    // voice check
    this.past = new Float32Array(WINDOW + LAG_MAX)
    this.sum = 0
    this.count = 0
    this.fresh = 0
    this.frames = 0 // voice-like looks in a row
  }
  /** adds sound to the voice check; true = this sounds like a voice */
  isVoice(input) {
    for (let i = 0; i < input.length; i++) {
      this.sum += input[i]
      if (++this.count < LOW) continue
      this.past.copyWithin(0, 1)
      this.past[this.past.length - 1] = this.sum / LOW
      this.sum = this.count = 0
      if (++this.fresh < STEP) continue
      this.fresh = 0
      this.frames = this.repeats() > 0.6 ? this.frames + 1 : 0
    }
    return this.frames >= 3
  }
  /** how well the last 30 ms repeat themselves at a voice's pitch, 0..1 */
  repeats() {
    const x = this.past
    let own = 0
    for (let i = LAG_MAX; i < x.length; i++) own += x[i] * x[i]
    if (own < 1e-7) return 0
    let best = 0
    for (let lag = LAG_MIN; lag <= LAG_MAX; lag++) {
      let same = 0
      let other = 0
      for (let i = LAG_MAX; i < x.length; i++) {
        same += x[i] * x[i - lag]
        other += x[i - lag] * x[i - lag]
      }
      // both parts equally loud: a click that dies away does not count
      const r = (2 * same) / (own + other)
      if (r > best) best = r
    }
    return best
  }
  /** the best piece to skip now: the sound after it goes on just like the sound before it; 0 = none */
  findSkip() {
    const x = this.ring
    const m = RING - 1
    const here = this.at - this.late
    const max = Math.min(SKIP_MAX, this.late)
    let own = 0
    for (let i = -480; i < 0; i += 4) own += x[(here + i) & m] ** 2
    let best = 0
    let bestR = 0.8
    for (let d = SKIP_MIN; d <= max; d += 2) {
      let same = 0
      let other = 0
      for (let i = -480; i < 0; i += 4) {
        const b = x[(here + d + i) & m]
        same += x[(here + i) & m] * b
        other += b * b
      }
      const r = (2 * same) / (own + other + 1e-9)
      if (r > bestR) {
        bestR = r
        best = d
      }
    }
    return best
  }
  process(inputs, outputs, params) {
    const input = inputs[0][0]
    const out = outputs[0][0]
    if (!out) return true
    const n = out.length
    let sum = 0
    if (input) for (let i = 0; i < n; i++) sum += input[i] * input[i]
    this.power += (sum / n - this.power) * 0.35
    const db = 10 * Math.log10(this.power + 1e-12)
    const threshold = params.threshold[0]
    const voice = !this.voiceOnly || (!!input && this.isVoice(input))
    // once open it stays open down to 6 dB lower: no flutter at the edge
    if (threshold <= -70 || (voice && (db > threshold || (this.hold > 0 && db > threshold - 6)))) this.hold = this.stay
    else this.hold = Math.max(0, this.hold - n)
    const open = this.hold > 0
    const x = this.ring
    const m = RING - 1
    for (let i = 0; i < n; i++) x[(this.at + i) & m] = input ? input[i] : 0
    if (!open && this.gain === 0) {
      // silent: wait again before the next word
      this.late = this.wait
      this.skip = 0
    } else if (this.catchUp && !this.skip && this.gain === 1 && this.late >= SKIP_MIN + n && this.sinceSkip > SKIP_EVERY) {
      this.skip = this.findSkip()
      this.fade = 0
      this.sinceSkip = this.skip ? 0 : SKIP_EVERY / 2 // nothing found: look again in 10 ms
    }
    this.sinceSkip += n
    for (let i = 0; i < n; i++) {
      this.gain = open ? Math.min(1, this.gain + this.up) : Math.max(0, this.gain - this.down)
      const from = this.at + i - this.late
      let v = x[from & m]
      if (this.skip) {
        const k = ++this.fade / FADE
        v += (x[(from + this.skip) & m] - v) * k
        if (k >= 1) {
          this.late -= this.skip
          this.skip = 0
        }
      }
      out[i] = v * this.gain
    }
    this.at += n
    return true
  }
}
registerProcessor('voice-gate', Gate)
