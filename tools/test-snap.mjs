// node tools/test-snap.mjs : the snap, and the rule "a snap never opens a mic that is off"
import './ts-paths.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SnapFinder, PICTURE_SIZE, needFor } from '../src/audio/snap.ts'
import { SnapMic } from '../src/audio/snapMic.ts'

const RATE = 48000
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
const around = (v) => v * (1 + rnd() * 0.06)

// computed sounds: a snap rings at ~2.4 kHz, a key is a duller, shorter tick with a second tick
function ring(out, at, hz, fall, loud, hiss) {
  for (let i = 0; i < fall * 8 * RATE && at + i < out.length; i++) {
    const t = i / RATE
    out[at + i] += loud * Math.exp(-t / fall) * (Math.sin(2 * Math.PI * hz * t) * (1 - hiss) + rnd() * hiss)
  }
}
const snap = (out, s) => ring(out, Math.round(s * RATE), around(2400), around(0.007), 0.4 + rnd() * 0.2, 0.3)
const key = (out, s) => {
  ring(out, Math.round(s * RATE), around(5200), around(0.002), 0.2, 0.7)
  ring(out, Math.round((s + 0.045) * RATE), around(900), around(0.004), 0.15, 0.5)
}
const quiet = (s) => Float32Array.from({ length: s * RATE }, () => rnd() * 0.0008)
const play = (f, s, draw) => {
  const x = quiet(s)
  draw(x)
  for (let i = 0; i < x.length; i += 1024) f.feed(x.subarray(i, i + 1024))
}
const learn = (draw, n) => {
  const f = new SnapFinder()
  const got = []
  f.onKnock = (k) => got.push(k.picture)
  play(f, n * 0.8 + 1, (x) => { for (let i = 0; i < n; i++) draw(x, 0.5 + i * 0.8) })
  assert.equal(got.length, n, 'every single sound is noticed once')
  return got
}
// a stand-in for the net: is this picture closer to a computed snap than to a computed key?
const mine = learn(snap, 10)
const other = learn(key, 20)
const far = (p, list) => Math.min(...list.map((q) => q.reduce((s, v, i) => s + (v - p[i]) ** 2, 0)))
const score = (p) => (far(p, mine) < far(p, other) ? 0.95 : 0.02)

const count = (strict, s, draw, need = 2) => {
  const f = new SnapFinder(score)
  f.strict = strict
  f.need = need
  let n = 0
  f.onSnap = () => n++
  play(f, s, draw)
  return n
}
for (const strict of [false, true]) {
  const is = (want, s, draw, why) => assert.equal(count(strict, s, draw, 1), want, why + (strict ? ' (opening)' : ''))
  is(10, 21, (x) => { for (let i = 0; i < 10; i++) snap(x, 1 + i * 2) }, 'ten snaps')
  is(5, 21, (x) => { for (let i = 0; i < 5; i++) { snap(x, 1 + i * 3); snap(x, 1.25 + i * 3) } }, 'two quick snaps are one command')
  is(0, 21, (x) => { for (let i = 0; i < 100; i++) key(x, 1 + i * 0.19) }, 'typing does nothing')
  is(0, 3, (x) => { key(x, 0.8); snap(x, 1) }, 'silence before the snap')
  is(0, 3, (x) => { snap(x, 1); key(x, 1.25) }, 'silence after the snap')
  for (const gap of [0.2, 0.3]) is(0, 6, (x) => { for (let i = 0; i < 9; i++) snap(x, 1 + i * gap) }, 'a row is no command ' + gap)
}
assert.equal(count(false, 3, (x) => snap(x, 1), 2.5), 1)
assert.equal(count(true, 3, (x) => snap(x, 1), 2.5), 0, 'opening must be surer than closing')
assert.equal(needFor([0.99, 0.99, 0.2]), null, 'too few snaps: keep the setting')
assert.equal(needFor(Array(10).fill(0.84)), 0.5)
assert.equal(needFor([...Array(9).fill(0.99), 0.1, 0.6]), 3.5)
{
  const net = JSON.parse(readFileSync(new URL('../src/audio/snapNet.json', import.meta.url), 'utf8'))
  assert.ok(net.a.every((w) => w.length === PICTURE_SIZE), 'the net fits the picture: train again after changing the picture')
}
{
  const f = new SnapFinder() // no net
  f.onSnap = () => assert.fail('no net, nothing found')
  play(f, 3, (x) => { snap(x, 1); snap(x, 1.3) })
}

// --- the three states -----------------------------------------------------
const make = (delay) => {
  const mics = []
  const m = new SnapMic(async (onSnap) => {
    if (delay) await delay
    const mic = { sends: null, isStrict: null, closed: false, onSnap }
    mics.push(mic)
    return { send: (v) => (mic.sends = v), strict: (v) => (mic.isStrict = v), close: () => (mic.closed = true) }
  })
  return { m, mics }
}
{
  const { m, mics } = make()
  assert.equal(m.state, 'off')
  assert.equal(mics.length, 0, 'the mic is not touched before the button')
  await m.press()
  const mic = mics[0]
  assert.deepEqual([m.state, mic.sends], ['live', true])
  mic.onSnap()
  assert.deepEqual([m.state, mic.sends, mic.isStrict, mic.closed], ['quiet', false, true, false], 'quiet: not sent, still listening')
  mic.onSnap()
  assert.deepEqual([m.state, mic.sends, mic.isStrict], ['live', true, false])
  for (const before of ['live', 'quiet']) {
    if (m.state === 'off') await m.press()
    const now = mics.at(-1)
    if (before === 'quiet') now.onSnap()
    assert.equal(m.state, before)
    await m.press()
    assert.deepEqual([m.state, now.closed, now.sends], ['off', true, false], `button from ${before}: really closed`)
    const opened = mics.length
    for (let i = 0; i < 50; i++) for (const old of mics) old.onSnap()
    assert.equal(m.state, 'off', 'NO SNAP OPENS A MIC THAT IS OFF')
    assert.equal(mics.length, opened, 'and it does not even ask for the microphone')
    assert.ok(mics.every((x) => x.closed && !x.sends))
  }
  // an old mic must not switch the new one either
  await m.press()
  mics[0].onSnap()
  assert.equal(m.state, 'live')
}
{
  // turned off while the browser still asks for the microphone
  let go
  const { m, mics } = make(new Promise((ok) => (go = ok)))
  const opening = m.press()
  await m.press()
  assert.equal(m.state, 'off')
  go()
  await opening
  assert.deepEqual([m.state, mics[0].closed, mics[0].sends], ['off', true, null], 'closed at once, never sent')
}
{
  const m = new SnapMic(async () => { throw new Error('no') })
  await assert.rejects(m.press())
  assert.equal(m.state, 'off', 'permission denied = off')
}
console.log('snap: all good')
