// node tools/test-tube.mjs : YouTube inside the app, two pretend players in one party
import './ts-paths.mjs'
import assert from 'node:assert/strict'
const { Party } = await import('../src/watch/party.ts')
const { Tube } = await import('../src/watch/tube.ts')

/** behaves like YouTube's player: a jump loads for a moment, commands take a moment */
class Fake {
  constructor(w, o = {}) { Object.assign(this, { w, st: 5, t: 0, rate: 1, loadUntil: 0, next: 5, refuse: false, calls: 0 }, o) }
  playVideo() { this.calls++; if (this.refuse) return; this.st = 3; this.next = 1; this.loadUntil = this.w.now + 200 }
  pauseVideo() { this.calls++; this.st = 2; this.loadUntil = 0 }
  seekTo(s) { this.calls++; this.t = s; this.next = this.st === 3 ? this.next : this.st === 1 || this.st === 5 ? 1 : 2; this.st = 3; this.loadUntil = this.w.now + 600 }
  setPlaybackRate(r) { this.rate = r }
  getCurrentTime() { return this.t }
  getDuration() { return 600 }
  getPlayerState() { return this.st }
  step(ms) {
    if (this.st === 3 && this.w.now >= this.loadUntil) this.st = this.next
    if (this.st === 1) { this.t += (ms / 1000) * this.rate; if (this.t >= 600) { this.t = 600; this.st = 0 } }
  }
}
function world() {
  const ids = ['a', 'b'], w = { now: 0, wire: [], p: {}, y: {}, tube: {}, acts: [] }
  for (const id of ids) {
    w.p[id] = new Party(id, (m) => ids.forEach((to) => to !== id && w.wire.push({ at: w.now + 80, to, from: id, m: structuredClone(m) })))
    w.p[id].setRoom('R'); w.p[id].inRoom = ids
    w.y[id] = new Fake(w)
    w.tube[id] = new Tube(w.y[id], (a) => { w.acts.push([id, a]); w.p[id].act(a, w.now) })
  }
  w.run = (ms) => {
    for (const end = w.now + ms; w.now < end; ) {
      w.now += 50
      const due = w.wire.filter((x) => x.at <= w.now); w.wire = w.wire.filter((x) => x.at > w.now)
      for (const x of due) w.p[x.to].receive(x.m, x.from, w.now)
      for (const id of ids) {
        w.y[id].step(50)
        const s = w.p[id].state()
        if (s && w.now % 250 === 0) w.p[id].myVideo(w.tube[id].tick({ v: s.v, playing: s.playing, hold: s.wait, pos: w.p[id].pos(w.now), dur: s.dur }, w.now), w.now)
        if (w.now % 500 === 0) w.p[id].tick(w.now, ['R', 'R'])
      }
    }
  }
  w.near = (x = 0.5) => assert.ok(Math.abs(w.y.a.t - w.y.b.t) < x, `apart: ${w.y.a.t} ${w.y.b.t}`)
  w.both = (st, why) => assert.deepEqual([w.y.a.st, w.y.b.st], [st, st], why)
  w.p.a.start('https://www.youtube.com/watch?v=aaaaaaaaaaa', 'x', 0)
  w.run(2000)
  return w
}
const playing = () => { const w = world(); w.p.a.act({ playing: true }, w.now); w.run(6000); w.both(1, 'plays'); w.near(); assert.equal(w.acts.length, 0, 'nobody touched it'); return w }

let w = world(); assert.equal(w.p.b.state().dur, 600); assert.ok(!w.p.b.state().playing, 'waits for play')
w = playing(); w.y.a.pauseVideo(); w.run(2500); w.both(2, 'a pauses: both pause'); assert.equal(w.acts.length, 1)
w.y.b.playVideo(); w.y.b.loadUntil = w.now + 1500; w.run(5000); w.both(1, 'b plays: both play'); assert.equal(w.acts.length, 2)
w = playing(); w.y.b.seekTo(300); w.run(5000); w.both(1); w.near(); assert.ok(w.y.a.t > 300 && w.y.a.t < 306, 'b jumps: a too ' + w.y.a.t); assert.equal(w.acts.length, 1)
w = playing(); for (const s of [100, 180, 260, 250]) { w.y.a.seekTo(s); w.run(250) } w.run(6000); assert.equal(w.acts.length, 1, 'dragging = one jump'); assert.ok(w.y.b.t > 250 && w.y.b.t < 258); w.near()
w = playing(); w.p.a.act({ pos: 400, jump: true }, w.now); w.run(5000); w.both(1); w.near(); assert.equal(w.acts.length, 0, 'panel jump is not a user jump'); assert.ok(w.y.b.t > 400)
w = playing(); w.p.a.act({ playing: false }, w.now); w.run(2000); w.p.b.act({ pos: 50, jump: true }, w.now); w.run(4000); w.both(2, 'jump while paused stays paused'); assert.ok(Math.abs(w.y.a.t - 50) < 1); assert.equal(w.acts.length, 0)
w = playing(); w.y.b.st = 3; w.y.b.next = 1; w.y.b.loadUntil = w.now + 4000; w.run(2500); assert.equal(w.y.a.st, 2, 'b loads: a waits'); w.run(6000); w.both(1); w.near(); assert.equal(w.acts.length, 0)
w = playing(); w.y.a.t -= 1; w.run(9000); w.near(0.45); assert.equal(w.y.a.rate, 1); assert.equal(w.acts.length, 0, 'small difference: only faster')
w = world(); w.y.b.refuse = true; w.p.a.act({ playing: true }, w.now); w.run(9000); assert.ok(w.tube.b.blocked, 'needs a click'); w.y.b.refuse = false; w.run(5000); w.both(1); w.near(); assert.equal(w.acts.length, 0)
w = playing(); w.p.a.act({ pos: 595, jump: true }, w.now); w.run(12000); w.both(0, 'the end'); const n = w.y.a.calls; w.run(5000); assert.equal(w.y.a.calls, n, 'quiet at the end'); assert.equal(w.acts.length, 0)
console.log('tube ok')
