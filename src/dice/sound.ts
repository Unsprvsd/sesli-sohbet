// DICE SOUNDS — made in the browser (Web Audio), no sound files. Every knock is a very short
// noise "tick" + a few ringing tones that die out fast. Harder hit = louder and brighter;
// each one is a little different, so it never sounds like a repeated recording.

export type Knock = 'table' | 'wall' | 'die'
export type SoundSettings = { volume: number; pitch: number; body: number }

/** tone (Hz), strength, how long it rings (s) */
const TONES: Record<Knock, [number, number, number][]> = {
  // a wooden table: deep and dull, with a bit of the die itself on top
  table: [[185, 0.75, 0.075], [390, 0.45, 0.05], [820, 0.22, 0.03], [2700, 0.12, 0.016]],
  wall: [[290, 0.5, 0.05], [610, 0.35, 0.035], [1500, 0.2, 0.02], [3100, 0.12, 0.014]],
  // two dice: a small hard click
  die: [[2350, 0.32, 0.026], [3900, 0.24, 0.018], [6100, 0.12, 0.011]],
}
const TICK: Record<Knock, [number, number]> = { table: [1500, 0.016], wall: [2100, 0.013], die: [4600, 0.008] }

const noises = new WeakMap<BaseAudioContext, AudioBuffer>()
function noise(ctx: BaseAudioContext) {
  let b = noises.get(ctx)
  if (!b) {
    b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.25), ctx.sampleRate)
    const d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    noises.set(ctx, b)
  }
  return b
}

/** one knock at time t; force 0..1, pan -1 (left) .. 1 (right) */
export function knock(ctx: BaseAudioContext, out: AudioNode, t: number, kind: Knock, force: number, pan: number, S: SoundSettings) {
  const f = Math.max(0.02, Math.min(1, force))
  const level = Math.pow(f, 1.25)
  const tune = S.pitch * (0.93 + Math.random() * 0.14)
  const place = ctx.createStereoPanner()
  place.pan.value = Math.max(-0.7, Math.min(0.7, pan))
  place.connect(out)
  const ring = (g: GainNode, peak: number, decay: number) => {
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + 0.0008)
    g.gain.exponentialRampToValueAtTime(1e-4, t + 0.0008 + decay * 4)
    g.connect(place)
    return t + 0.004 + decay * 4
  }
  let end = t
  const [hz, short] = TICK[kind]
  const src = ctx.createBufferSource()
  src.buffer = noise(ctx)
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = hz * tune * (0.7 + 0.6 * f)
  band.Q.value = 0.9
  const tick = ctx.createGain()
  src.connect(band).connect(tick)
  src.start(t, Math.random() * 0.12)
  src.stop(ring(tick, level * 0.9, short))
  for (const [tone, amount, decay] of TONES[kind]) {
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(tone * tune * 1.06, t)
    o.frequency.exponentialRampToValueAtTime(tone * tune, t + 0.012)
    const g = ctx.createGain()
    // soft hits have less of the high tones
    const high = tone > 1000 ? 0.35 + 0.65 * f : S.body
    o.connect(g)
    o.start(t)
    const stop = ring(g, Math.max(2e-4, level * amount * high), decay * (0.85 + Math.random() * 0.3))
    o.stop(stop)
    end = Math.max(end, stop)
  }
  window.setTimeout(() => place.disconnect(), Math.max(0, (end - ctx.currentTime) * 1000) + 200)
}

/** the speaker of one dice table */
export class DiceSound {
  quiet = false
  /** how many knocks were played (tests) */
  played = 0
  private ctx: AudioContext | null = null
  private out: GainNode | null = null
  private last = 0
  constructor(private S: () => SoundSettings) {}

  play(kind: Knock, force: number, pan: number) {
    const S = this.S()
    if (this.quiet || S.volume <= 0 || document.hidden) return
    if (!this.ctx) {
      // the browser allows sound only after the first click on the page
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
      this.ctx = new AudioContext({ latencyHint: 'interactive' })
      this.out = this.ctx.createGain()
      const soft = this.ctx.createDynamicsCompressor() // many knocks at once must not crackle
      soft.threshold.value = -12
      soft.ratio.value = 6
      soft.attack.value = 0.002
      soft.release.value = 0.08
      this.out.connect(soft).connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
    this.out!.gain.value = S.volume
    const now = this.ctx.currentTime
    if (now - this.last < 0.009) return // the corners of one die land together: one knock
    this.last = now
    this.played++
    knock(this.ctx, this.out!, now, kind, force, pan, S)
  }

  close() {
    void this.ctx?.close().catch(() => {})
    this.ctx = null
  }
}
