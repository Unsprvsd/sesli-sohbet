// Tests for src/kukiTree.ts. Run: node --import ./tools/ts-paths.mjs --experimental-strip-types tools/test-kuki-tree.mjs
import assert from 'node:assert'
import { kukiTree } from '../src/kukiTree.ts'
const show = (list) => kukiTree(list.map((s) => { const [name, by] = s.split('<'); return { name, by } }), (u) => u.by)
  .map((r) => r.rails.map((x) => (x ? '| ' : '  ')).join('') + (r.depth ? (r.last ? '`' : '+') : '') + r.user.name).join('\n')
assert.equal(show(['asdf<deneme', 'deneme']), 'deneme\n`asdf') // the picture the user sent
assert.equal(show(['x', 'a<m', 'm', 'b<m', 'y']), 'x\nm\n+a\n`b\ny')
assert.equal(show(['a<gone', 'b']), 'a\nb') // the master is not in this room
assert.equal(show(['a<b', 'b<a', 'c']), 'c\na\n`b') // they own each other
assert.equal(show(['a<a', 'b']), 'a\nb')
assert.equal(show(['m', 'a<m', 'b<m', 'c<a', 'd<c']), 'm\n+a\n| `c\n|   `d\n`b')
for (let k = 0; k < 5000; k++) { // everybody exactly once, whatever the presences say
  const n = 1 + (k % 8), list = Array.from({ length: n }, (_, i) => ({ name: 'u' + i, by: Math.random() < 0.6 ? 'u' + Math.floor(Math.random() * (n + 1)) : undefined })), r = kukiTree(list, (u) => u.by)
  assert.equal(r.length, n); assert.equal(new Set(r.map((x) => x.user)).size, n)
}
console.log('kuki tree ok')
