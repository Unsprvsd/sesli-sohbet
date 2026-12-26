// node tools/test-newcomers.mjs : the rule "who really came into my voice room"
import assert from 'node:assert/strict'
import { Newcomers } from '../src/sounds/newcomers.ts'
const p = (name, voiceRoom) => ({ id: name + Math.random(), name, voiceRoom })
const start = () => { const n = new Newcomers(); assert.equal(n.update('A', [p('ali', 'A')], 0), false); return n }
let n = start()
assert.equal(n.update('A', [p('ali', 'A'), p('late', 'A')], 1000), false, 'list still filling')
assert.equal(n.update('A', [p('ali', 'A'), p('late', 'A'), p('veli', 'A')], 9000), true, 'new person')
assert.equal(n.update('A', [p('ali', 'A'), p('late', 'A'), p('veli', 'A')], 9100), false, 'nothing new')
n = start()
assert.equal(n.update('A', [p('ali', 'A'), p('x', 'B'), p('y', null)], 9000), false, 'other rooms')
assert.equal(n.update('A', [p('ali', 'A'), p('x', 'A')], 9500), true, 'moved into my room')
n = start(); n.update('A', [], 9000)
assert.equal(n.update('A', [p('ali', 'A')], 20000), false, 'connection back')
n = start(); n.update('A', [], 9000); n.update('A', [p('ali', null)], 15000)
assert.equal(n.update('A', [p('ali', 'A')], 20000), true, 'reloaded, then clicked the room again')
n = start(); n.update('A', [], 9000)
assert.equal(n.update('A', [p('ali', 'A')], 80000), true, 'back after a long time')
n = start(); n.update('A', [p('ali', null)], 9000)
assert.equal(n.update('A', [p('ali', 'A')], 12000), true, 'left and came again')
n = start()
assert.equal(n.update('B', [p('ali', 'A'), p('b', 'B')], 9000), false, 'I changed rooms')
assert.equal(n.update(null, [p('b', 'B')], 20000), false, 'I left')
console.log('newcomers ok')
