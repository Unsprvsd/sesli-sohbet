// node tools/snap/exam.mjs <folder> <part> <parts> : the REAL finder (src/audio/snap.ts) on people the net never
// heard. Prints one JSON line; exam-sum.mjs adds up.
import '../ts-paths.mjs'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { RULES, SnapFinder, scoreOf } from '../../src/audio/snap.ts'

const [, , dir, part, parts] = process.argv
const read = (f) => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))
const folds = read('folds.json')
const nets = [0, 1, 2, 3].map((i) => read(`net-${i}.json`))
const SETS = {}
for (const around of [9, 0.1, 0.03, 0.01, 0.003]) for (const need of [0, 1]) SETS[`around ${around} need ${need}`] = { around, need }
const base = { ...RULES }
const PHONE = ['343426', '343427']
const KINDS = { keyboard: ['Computer_keyboard', 'Typing', 'Typewriter'], talking: ['Speech', 'Laughter', 'Cough'], knocking: ['Tap', 'Knock'], clapping: ['Clapping'] }
const load = (f) => {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', `${dir}/${f}`, '-ac', '1', '-ar', '48000', '-t', '20', '-f', 'f32le', '-'], { maxBuffer: 1 << 28, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)))
}
const listen = (net, x, strict, need = 2) => {
  const f = new SnapFinder((p) => scoreOf(net, p))
  let n = 0
  const knocks = []
  f.need = need; f.strict = strict; f.onSnap = () => n++; f.onKnock = (k) => knocks.push(k)
  f.feed(x)
  return { n, knocks }
}
const list = [...read('list.json'), ...readdirSync(`${dir}/esc`).map((f) => ({ id: f, esc: true, labels: [] }))].filter((_, i) => i % parts == part)
const out = {}
const add = (set, k, v) => { (out[set] ??= {})[k] = (out[set][k] ?? 0) + v }
for (const a of list) {
  let x
  try { x = load(a.esc ? `esc/${a.id}` : `wav/${a.id}.wav`) } catch { continue }
  const net = nets[a.esc ? 0 : folds[a.id] ?? 0]
  const snap = a.labels.includes('Finger_snapping')
  if (snap && a.labels.some((l) => ['Music', 'Speech', 'Clapping', 'Percussion'].includes(l))) continue
  const sound = new Float32Array(x.length + 96000 + 24000)
  sound.set(x, 24000)
  if (snap) {
    // the recording as it is: how many of the snaps the net knows become a command
    for (const [name, o] of Object.entries(SETS)) {
      Object.assign(RULES, base, o)
      const r = listen(net, sound, true, o.need)
      add(name, 'gap in a real row', Math.min(r.n, r.knocks.filter((k) => k.score >= 0.5).length))
      add(name, 'all in a real row', r.knocks.filter((k) => k.score >= 0.5).length)
    }
    // its loud snaps, each cut out and played alone in a quiet room
    const peak = (k) => { let m = 0; for (let i = Math.round(k.at * 48000) - 100, e = i + 1500; i < e; i++) m = Math.max(m, Math.abs(sound[i] ?? 0)); return m }
    const ks = listen(net, sound, false).knocks
    const top = Math.max(0, ...ks.map(peak))
    for (const k of ks.filter((k) => peak(k) >= top * 0.4).slice(0, 4)) {
      const y = new Float32Array(48000 * 3)
      for (let i = 0; i < y.length; i++) y[i] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.0004
      const from = Math.round((k.at - 0.06) * 48000), len = 12000
      for (let i = 0; i < len; i++) y[48000 + i] += (sound[from + i] ?? 0) * Math.min(1, i / 200, (len - i) / 2000)
      for (const [name, o] of Object.entries(SETS)) {
        Object.assign(RULES, base, o)
        add(name, 'gap snap', listen(net, y, true, o.need).n === 1 ? 1 : 0)
        add(name, 'all snap', 1)
      }
    }
  } else {
    const kind = PHONE.includes(a.id) ? 'phone' : a.esc ? { keyboard: 'keyboard', mouse: 'mouse', clapping: 'clapping', door: 'knocking', coughing: 'talking' }[a.id.split(/[-_]/)[0]] ?? 'other' : Object.keys(KINDS).find((k) => a.labels.some((l) => KINDS[k].includes(l))) ?? 'other'
    for (const [name, o] of Object.entries(SETS)) {
      Object.assign(RULES, base, o)
      add(name, `min ${kind}`, x.length / 48000 / 60)
      add(name, `bad ${kind}`, listen(net, sound, true, o.need).n)
    }
  }
}
console.log(JSON.stringify(out))
