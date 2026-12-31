// The mic with three states:
//   live  : friends hear me
//   quiet : friends hear nothing; this PC listens ONLY for my double snap
//   off   : the microphone is really let go (its tracks are stopped). Nothing listens, no sound can
//           bring it back. Only the button (press) opens it again.
// RULE (user, 2026-12-31): a snap must never open the mic from "off". See tools/test-snap.mjs.

export type SnapState = 'live' | 'quiet' | 'off'

/** an open microphone with a listener on it */
export type OpenMic = {
  /** true = friends hear me */
  send: (on: boolean) => void
  /** true = the snap would open the mic: be stricter */
  strict: (on: boolean) => void
  /** stops the microphone and the listener */
  close: () => void
}

export class SnapMic {
  state: SnapState = 'off'
  private mic: OpenMic | null = null
  private turn = 0 // every press starts a new turn; answers from an old turn are ignored
  private open: (onSnap: () => void) => Promise<OpenMic>
  private changed: (s: SnapState, by: 'button' | 'snap') => void

  constructor(open: (onSnap: () => void) => Promise<OpenMic>, changed: (s: SnapState, by: 'button' | 'snap') => void = () => {}) {
    this.open = open
    this.changed = changed
  }

  /** the mic button: off → live, live / quiet → off */
  async press() {
    if (this.state !== 'off') return this.off()
    const turn = ++this.turn
    this.set('live', 'button')
    try {
      const mic = await this.open(() => this.snap(turn))
      if (turn !== this.turn) return mic.close() // turned off while it was opening
      this.mic = mic
      mic.send(true)
      mic.strict(false)
    } catch (e) {
      if (turn === this.turn) this.off()
      throw e
    }
  }

  off() {
    this.turn++
    const mic = this.mic
    this.mic = null
    mic?.send(false)
    mic?.close()
    if (this.state !== 'off') this.set('off', 'button')
  }

  private snap(turn: number) {
    if (turn !== this.turn || !this.mic || this.state === 'off') return
    const live = this.state === 'quiet'
    this.mic.send(live)
    this.mic.strict(!live)
    this.set(live ? 'live' : 'quiet', 'snap')
  }

  private set(s: SnapState, by: 'button' | 'snap') {
    this.state = s
    this.changed(s, by)
  }
}
