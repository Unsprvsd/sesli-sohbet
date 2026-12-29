// YOUTUBE inside the app (no extension): keeps one YouTube player at the party's shared place and
// notices when the user plays, pauses or jumps with YouTube's own buttons.
// No React, no page: tools/test-tube.mjs runs it with a pretend player.
// Who did it, we or the user? Nothing counts before the player was in step for a second, and every
// change of the party starts that again.
import type { Health } from './party'

export type TubePlayer = {
  playVideo(): void
  pauseVideo(): void
  seekTo(s: number, allowSeekAhead: boolean): void
  setPlaybackRate(r: number): void
  getCurrentTime(): number
  getDuration(): number
  getPlayerState(): number
}
/** where the film should be now */
export type Want = { v: number; playing: boolean; hold: boolean; pos: number; dur: number }
export type TubeReport = { h: Health; v: number; t: number; dur: number }
export type TubeAct = { playing: boolean; pos: number; jump: boolean }

const ENDED = 0
const PLAYING = 1
const PAUSED = 2
const LOADING = 3
/** further off (s): jump */
const JUMP_S = 1.5
/** closer (s) = in step; between the two it plays faster / slower for a moment */
const NEAR_S = 0.3
/** the user's finger must rest this long (ms): dragging the bar makes many jumps */
const REST_MS = 500
/** the browser did not start the video after this long (ms): it wants a click */
const CLICK_MS = 1500

export class Tube {
  private p: TubePlayer
  private act: (a: TubeAct) => void
  private last: { t: number; at: number } | null = null
  private v = -1
  private goodSince = 0
  private settled = false
  private odd = 0 // since when it plays / pauses other than the party
  private jumped = 0 // the user's last jump
  private jumpUntil = 0 // our own jump is on its way
  private askedAt = 0
  private startAt = 0 // since when it should play but does not
  private rate = 1
  blocked = false

  constructor(p: TubePlayer, act: (a: TubeAct) => void) {
    this.p = p
    this.act = act
  }

  /** a few times a second; returns how my video is doing */
  tick(want: Want, now: number): TubeReport {
    const { p } = this
    const st = p.getPlayerState()
    const t = p.getCurrentTime() || 0
    const dur = p.getDuration() || 0
    const should = want.playing && !want.hold
    const out = (h: Health): TubeReport => ({ h, v: want.v, t, dur })
    const last = this.last
    this.last = { t, at: now }
    if (!dur) return out('load')
    if (!want.dur) return out('ready') // the party learns the length from this

    if (want.v !== this.v) {
      this.v = want.v
      this.unsettle()
      this.askedAt = 0
    }
    if (st === PLAYING) this.blocked = false
    const over = want.pos >= want.dur - 2
    if (st === ENDED && over) return out('ready')

    // --- what did the user do?
    const off = want.pos - t
    if (this.settled) {
      const moved = last && (t < last.t - 1 || t > last.t + ((now - last.at) / 1000) * 1.3 + 1)
      if (moved && Math.abs(off) > 1) this.jumped = now
      if (this.jumped) {
        if (now - this.jumped < REST_MS) return out('ready') // not "loading": that would stop everybody and lose the jump
        this.jumped = 0
        this.unsettle()
        if (Math.abs(off) > 1) {
          this.act({ playing: want.playing, pos: t, jump: true })
          return out('load')
        }
      }
      // the user pressed play: it loads for a moment first, do not stop it
      if (!want.playing && st === LOADING) return out('ready')
      const other = should ? st === PAUSED : st === PLAYING
      if (!other) this.odd = 0
      else if (!this.odd) this.odd = now
      if (other && !want.hold && !over) {
        if (now - this.odd < REST_MS) return out('ready')
        this.unsettle()
        this.act({ playing: !want.playing, pos: t, jump: false })
        return out('ready')
      }
    }

    // --- bring it to the shared place
    const running = st === PLAYING || st === LOADING
    const waiting = should && !running // first play, then jump: a video that wants a click cannot jump
    if (Math.abs(off) > JUMP_S && !waiting && now > this.jumpUntil) {
      this.jumpUntil = now + 3000
      p.seekTo(want.pos, true)
      this.last = null
    }
    if (should !== running && now - this.askedAt > 1000) {
      this.askedAt = now
      if (should) p.playVideo()
      else p.pauseVideo()
    }
    if (!should || running) this.startAt = 0
    else if (!this.startAt) this.startAt = now
    else if (now - this.startAt > CLICK_MS) this.blocked = true
    if (!want.playing) this.blocked = false // (a short wait for someone changes nothing)

    // a small difference: YouTube only knows steps of 0.25
    let rate = 1
    if (st === PLAYING && should && Math.abs(off) <= JUMP_S && Math.abs(off) > (this.rate === 1 ? NEAR_S : 0.08)) rate = off > 0 ? 1.25 : 0.75
    if (rate !== this.rate) p.setPlaybackRate((this.rate = rate))

    const good = Math.abs(off) <= JUMP_S && (should ? st === PLAYING : !running)
    if (!good) this.goodSince = this.settled ? this.goodSince : 0
    else if (!this.goodSince) this.goodSince = now
    else if (now - this.goodSince > 1000) this.settled = true

    if (this.blocked) return out('click')
    // not started yet is not "loading": the browser may want a click, nobody should wait for that
    return out(st === LOADING || (Math.abs(off) > JUMP_S && !waiting) ? 'load' : 'ready')
  }

  private unsettle() {
    this.settled = false
    this.goodSince = 0
    this.odd = 0
    this.jumped = 0
  }
}
