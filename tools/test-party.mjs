// node tools/test-party.mjs : watch party rules, 3 pretend friends on a pretend network
import './ts-paths.mjs'
import assert from 'node:assert/strict'
const { Party, cleanLink, sameLink, isPartyMsg } = await import('../src/watch/party.ts')

const LAG = 80
function world(ids) {
  const w = { now: 0, wire: [], p: {}, video: {} }
  for (const id of ids) {
    w.p[id] = new Party(id, (m) => {
      assert.ok(isPartyMsg(m), 'valid message ' + JSON.stringify(m))
      for (const to of ids) if (to !== id) w.wire.push({ at: w.now + LAG, to, from: id, m: structuredClone(m) })
    })
    w.p[id].setRoom('R')
    w.p[id].inRoom = ids
    w.video[id] = { h: 'off', dur: 100 * 60, t: 0 }
  }
  w.run = (ms) => {
    for (const end = w.now + ms; w.now < end; ) {
      w.now += 20
      const due = w.wire.filter((x) => x.at <= w.now)
      w.wire = w.wire.filter((x) => x.at > w.now)
      for (const x of due) w.p[x.to].receive(x.m, x.from, w.now)
      if (w.now % 200 === 0)
        for (const id of ids) {
          const v = w.video[id]
          w.p[id].myVideo({ ...v, v: w.p[id].state()?.v ?? 0 }, w.now)
          w.p[id].tick(w.now, ids.map(() => 'R'))
        }
    }
  }
  w.on = (id) => { const s = w.p[id].state(); return !!s && s.playing && !s.wait }
  w.all = (fn) => ids.every((id) => fn(id))
  w.spread = () => { const a = ids.map((id) => w.p[id].pos(w.now)); return Math.max(...a) - Math.min(...a) }
  return w
}
const ids = ['a', 'b', 'c']
const ready = (w) => { for (const id of ids) w.video[id].h = 'ready' }
const playing = () => { const w = world(ids); w.p.b.start('https://x.com/film', 'film', 0); ready(w); w.run(1000); w.p.b.act({ playing: true }, w.now); w.run(1000); return w }

let w = playing()
assert.ok(w.all(w.on), 'all play'); assert.ok(w.spread() < 0.2, 'together')
assert.equal(w.p.c.state().dur, 6000, 'length known')
w.p.c.act({ playing: false }, w.now); w.run(300)
assert.ok(w.all((i) => !w.on(i)), 'anyone can pause'); assert.equal(w.spread(), 0)

w = playing(); w.p.a.act({ pos: 3000, jump: true }, w.now); w.run(100)
assert.ok(w.all((i) => !w.on(i)), 'a jump holds everyone')
w.video.c.h = 'load'; w.run(3000); assert.ok(w.all((i) => !w.on(i)), 'c still loads')
assert.ok(w.p.b.pos(w.now) === 3000)
w.video.c.h = 'ready'; w.run(600); assert.ok(w.all(w.on), 'go together'); assert.ok(w.spread() < 0.2)

w = playing(); w.video.b.h = 'load'; w.run(400); w.video.b.h = 'ready'; w.run(600)
assert.ok(w.all(w.on), 'short stall: nobody stops')
w.video.b.h = 'load'; w.run(1500); assert.ok(w.all((i) => !w.on(i)), 'long stall: wait')
assert.deepEqual(w.p.c.state().who, ['b'])
w.run(14000); assert.ok(w.all(w.on), 'but not forever'); w.run(5000); assert.ok(w.all(w.on), 'and not again for the same stall')

w = playing(); w.video.b.h = 'other'; w.run(30000); assert.ok(!w.on('a'), 'an ad: wait longer')
w.video.b.h = 'ready'; w.run(600); assert.ok(w.all(w.on))

w = playing(); w.video.c.h = 'off'; w.run(500); w.video.c.h = 'load'; w.run(4000); assert.ok(w.all(w.on), 'someone (re)opening the page stops nobody')

w = playing(); w.p.a.tick = () => {}; w.p.b.act({ pos: 50, jump: true }, w.now); w.run(6000); assert.ok(w.all(w.on), 'leader asleep: another one goes on')

w = playing(); w.p.a.act({ playing: false }, w.now); w.p.c.act({ pos: 900, jump: true }, w.now); w.run(3000)
assert.deepEqual(w.p.a.state(), w.p.b.state(), 'two at the same moment: all agree'); assert.deepEqual(w.p.b.state(), w.p.c.state())

w = world(ids); w.p.a.start('https://x.com/film', 'film', 0); w.video.a = { h: 'ready', dur: 15, t: 3 }; w.run(500)
assert.equal(w.p.b.state().dur, 15); w.video.a = { h: 'ready', dur: 6000, t: 700 }; w.run(500)
assert.equal(w.p.b.state().dur, 6000, 'the ad was not the film'); assert.equal(w.p.b.pos(w.now), 700, 'starts where the starter is')
w.p.c.stop(w.now); w.run(300); assert.ok(w.all((i) => w.p[i].state() === null), 'stop')

assert.equal(cleanLink('javascript:alert(1)'), null); assert.equal(cleanLink('file:///C:/x'), null); assert.equal(cleanLink('hello'), null)
assert.equal(cleanLink('youtu.be/abc'), 'https://youtu.be/abc')
assert.equal(cleanLink('https://www.netflix.com/watch/123?trackId=9'), 'https://www.netflix.com/watch/123')
assert.ok(sameLink('https://www.youtube.com/watch?v=a&t=3', 'https://youtube.com/watch?v=a')); assert.ok(!sameLink('https://youtube.com/watch?v=a', 'https://youtube.com/watch?v=b'))
assert.ok(!isPartyMsg({ t: 'state', s: { ...w.p.a.held.get('R').s, url: 'javascript:1' } }))
console.log('party ok')
