// DICE SOUNDS — real knocks (made with ElevenLabs, cut into single hits by tools/cut_knocks.py).
// Each hit of a throw plays one of them: harder = louder and brighter, never the same twice
// in a row, a little higher or lower every time.

import tableUrl from './sounds/table.wav'
import tableSpots from './sounds/table.json'

export type Knock = 'table' | 'wall' | 'die'
export type SoundSettings = { volume: number; pitch: number; body: number }

/** a recording with several knocks: [start, length] in seconds */
type Bank = { url: string; spots: number[][] }
const TABLE: Bank = { url: tableUrl, spots: tableSpots }
/** which recording a hit uses, how much higher it plays, how loud, and the low end taken away (Hz) */
const USE: Record<Knock, { bank: Bank; rate: number; gain: number; cut: number }> = {
  table: { bank: TABLE, rate: 1, gain: 1, cut: 20 },
  wall: { bank: TABLE, rate: 1.3, gain: 0.75, cut: 150 },
  die: { bank: TABLE, rate: 2.1, gain: 0.7, cut: 700 },
}

const loaded = new Map<string, AudioBuffer>()
let loading: Promise<void> | null = null
/** fetch + decode the recordings once */
export function loadKnocks(): Promise<void> {
  loading ??= Promise.all(
    [...new Set(Object.values(USE).map((u) => u.bank.url))].map(async (url) => {
      const data = await (await fetch(url)).arrayBuffer()
      loaded.set(url, await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data))
    }),
  ).then(
    () => undefined,
    () => {
      loading = null // no sound now; the next table tries again
    },
  )
  return loading
}

let lastSpot = -1

/** one knock at time t; force 0..1, pan -1 (left) .. 1 (right) */
export function knock(ctx: BaseAudioContext, out: AudioNode, t: number, kind: Knock, force: number, pan: number, S: SoundSettings) {
  const { bank, rate, gain, cut } = USE[kind]
  const buffer = loaded.get(bank.url)
  if (!buffer) return
  const f = Math.max(0.02, Math.min(1, force))
  let k = Math.floor(Math.random() * bank.spots.length)
  if (k === lastSpot) k = (k + 1) % bank.spots.length
  lastSpot = k
  const [start, length] = bank.spots[k]
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = rate * S.pitch * (0.94 + Math.random() * 0.12)
  // a soft touch is duller, not only quieter
  const dull = ctx.createBiquadFilter()
  dull.type = 'lowpass'
  dull.frequency.value = 1800 + 16000 * f
  const thin = ctx.createBiquadFilter()
  thin.type = 'highpass'
  thin.frequency.value = cut
  const wood = ctx.createBiquadFilter()
  wood.type = 'lowshelf'
  wood.frequency.value = 350
  wood.gain.value = (S.body - 1) * 12
  const g = ctx.createGain()
  g.gain.value = gain * Math.pow(f, 1.3)
  const place = ctx.createStereoPanner()
  place.pan.value = Math.max(-0.7, Math.min(0.7, pan))
  src.connect(dull).connect(thin).connect(wood).connect(g).connect(place).connect(out)
  src.onended = () => place.disconnect()
  src.start(t, start, length)
}

/** the speaker of one dice table */
export class DiceSound {
  quiet = false
  /** how many knocks were played (tests) */
  played = 0
  private ctx: AudioContext | null = null
  private out: GainNode | null = null
  private last = 0
  constructor(private S: () => SoundSettings) {
    void loadKnocks()
  }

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
