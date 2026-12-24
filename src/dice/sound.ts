// DICE SOUNDS — real knocks (made with ElevenLabs, cut into single hits by tools/cut_knocks.py).
// Each hit of a throw plays one of them: harder = louder and brighter, never the same twice
// in a row, a little higher or lower every time.

import tableUrl from './sounds/table.wav'
import tableSpots from './sounds/table.json'
import clickUrl from './sounds/click.wav'
import clickSpots from './sounds/click.json'

/** a hit on the table, on the edge of the tray, die against die, or a rattle in the hand */
export type Knock = 'table' | 'wall' | 'die' | 'shake' | 'shakeLow'
export type SoundSettings = { volume: number; pitch: number; body: number }

/** a recording with several knocks: [start, length] in seconds; `last` = the one played last */
type Bank = { url: string; spots: number[][]; last: number }
const TABLE: Bank = { url: tableUrl, spots: tableSpots, last: -1 }
const CLICK: Bank = { url: clickUrl, spots: clickSpots, last: -1 }
/** which recordings a hit plays (at the same time): how much higher, how loud,
 *  cut = low tones taken away below this (Hz) */
const USE: Record<Knock, { bank: Bank; rate: number; gain: number; cut?: number }[]> = {
  table: [{ bank: TABLE, rate: 1, gain: 1 }],
  // the wooden edge: lighter than the table, and you hear the die itself
  wall: [{ bank: TABLE, rate: 1.2, gain: 0.65 }, { bank: CLICK, rate: 0.85, gain: 0.35 }],
  die: [{ bank: CLICK, rate: 1, gain: 0.8 }],
  // rattling in the hand: the table knocks, thin and high (the user liked this more than an own recording)
  shake: [{ bank: TABLE, rate: 2.1, gain: 0.7, cut: 700 }],
  shakeLow: [{ bank: TABLE, rate: 1.3, gain: 0.75, cut: 150 }],
}

const loaded = new Map<string, AudioBuffer>()
let loading: Promise<void> | null = null
/** fetch + decode the recordings once */
export function loadKnocks(): Promise<void> {
  loading ??= Promise.all(
    [TABLE, CLICK].map(async ({ url }) => {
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

/** one hit at time t; force 0..1, pan -1 (left) .. 1 (right) */
export function knock(ctx: BaseAudioContext, out: AudioNode, t: number, kind: Knock, force: number, pan: number, S: SoundSettings) {
  const f = Math.max(0.02, Math.min(1, force))
  const place = ctx.createStereoPanner()
  place.pan.value = Math.max(-0.7, Math.min(0.7, pan))
  place.connect(out)
  let left = 0
  for (const { bank, rate, gain, cut } of USE[kind]) {
    const buffer = loaded.get(bank.url)
    if (!buffer) continue
    let k = Math.floor(Math.random() * bank.spots.length)
    if (k === bank.last) k = (k + 1) % bank.spots.length
    bank.last = k
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = rate * S.pitch * (0.94 + Math.random() * 0.12)
    // a soft touch is duller, not only quieter
    const dull = ctx.createBiquadFilter()
    dull.type = 'lowpass'
    dull.frequency.value = (bank === TABLE ? 1800 : 4500) + 15000 * f
    const wood = ctx.createBiquadFilter()
    wood.type = 'lowshelf'
    wood.frequency.value = 350
    wood.gain.value = (S.body - 1) * 12
    const g = ctx.createGain()
    g.gain.value = gain * Math.pow(f, 1.3)
    const thin = ctx.createBiquadFilter()
    thin.type = 'highpass'
    thin.frequency.value = cut ?? 20
    src.connect(dull).connect(thin).connect(wood).connect(g).connect(place)
    left++
    src.onended = () => {
      if (!--left) place.disconnect()
    }
    src.start(t, bank.spots[k][0], bank.spots[k][1])
  }
  if (!left) place.disconnect()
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
