// adds up the lines of exam.mjs (stdin)
import { readFileSync } from 'node:fs'
const all = {}
for (const l of readFileSync(0, 'utf8').trim().split('\n')) for (const [s, o] of Object.entries(JSON.parse(l))) for (const [k, v] of Object.entries(o)) (all[s] ??= {})[k] = (all[s][k] ?? 0) + v
for (const [s, o] of Object.entries(all)) {
  console.log(`${s}\n   found:`, Object.keys(o).filter((k) => k.startsWith('gap')).sort().map((k) => `${k.slice(4)} ${Math.round((100 * o[k]) / o['all' + k.slice(3)])} %`).join('  '))
  console.log('   false:', Object.keys(o).filter((k) => k.startsWith('min')).sort().map((k) => `${k.slice(4)} ${o['bad' + k.slice(3)]} in ${Math.round(o[k])} min`).join(', '))
}
