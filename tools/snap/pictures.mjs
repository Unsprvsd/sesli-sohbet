// node tools/snap/pictures.mjs <folder> <part> <parts> : recordings → pictures of their knocks, for train.py
// Every recording is also changed a bit (other mic, other room, noise, volume), so the net knows more than
// the original microphones.
import '../ts-paths.mjs'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { SnapFinder, PICTURE_SIZE } from '../../src/audio/snap.ts'

const [, , dir, part, parts] = process.argv
const list = JSON.parse(readFileSync(`${dir}/list.json`, 'utf8'))
const jobs = [
  ...list.map((a) => ({ file: `${dir}/wav/${a.id}.wav`, id: a.id, who: a.user, snap: a.labels.includes('Finger_snapping'), labels: a.labels })),
  ...readdirSync(`${dir}/esc`).map((f) => ({ file: `${dir}/esc/${f}`, id: f, who: 'esc', snap: false, labels: ['esc-' + f.split('-')[0]] })),
].filter((_, i) => i % parts == part)

let seed = 1000 + Number(part)
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const between = (a, b) => a + rnd() * (b - a)

function change(x, k) {
  if (!k) return x
  const speed = between(0.93, 1.07)
  const y = new Float32Array(Math.floor(x.length / speed) - 2)
  // one-pole low-pass (dull mic), high-pass (thin mic), echo of a room, noise, volume
  const lp = rnd() < 0.6 ? 1 - Math.exp((-2 * Math.PI * between(3500, 14000)) / 48000) : 1
  const hp = Math.exp((-2 * Math.PI * between(20, 600)) / 48000)
  const room = rnd() < 0.6 ? between(0.02, 0.35) : 0
  const taps = Array.from({ length: 24 }, () => { const t = between(0.002, 0.12); return [Math.round(t * 48000), room * Math.exp(-t / 0.04) * (rnd() < 0.5 ? -1 : 1)] })
  const hiss = 10 ** between(-5, -2.7)
  let lo = 0, a = 0, b = 0, top = 0
  for (let i = 0; i < y.length; i++) {
    const p = i * speed, j = p | 0
    const v = x[j] + (x[j + 1] - x[j]) * (p - j)
    lo += (v - lo) * lp
    b = hp * (b + lo - a)
    a = lo
    y[i] = b
  }
  if (room) { const dry = y.slice(); for (const [t, g] of taps) for (let i = t; i < y.length; i++) y[i] += dry[i - t] * g }
  for (const v of y) top = Math.max(top, Math.abs(v))
  const gain = 10 ** between(-1.6, -0.05) / (top || 1)
  for (let i = 0; i < y.length; i++) y[i] = Math.max(-1, Math.min(1, y[i] * gain + (rnd() - 0.5) * hiss * 2))
  return y
}

const rows = []
const data = []
for (const j of jobs) {
  let x
  try {
    const b = execFileSync('ffmpeg', ['-v', 'error', '-i', j.file, '-ac', '1', '-ar', '48000', '-t', '20', '-f', 'f32le', '-'], { maxBuffer: 1 << 28, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)))
  } catch { continue }
  if (x.length < 4800) continue
  // room before the first sound, else its start is missed
  const pad = new Float32Array(x.length + 24000); pad.set(x, 14400)
  for (let k = 0; k < (j.snap ? 9 : 3); k++) {
    const y = change(pad, k)
    const f = new SnapFinder()
    const got = []
    f.onKnock = (o) => {
      let loud = 0
      const s = Math.round(o.at * 48000)
      for (let i = Math.max(0, s - 100); i < s + 1500 && i < y.length; i++) loud = Math.max(loud, Math.abs(y[i]))
      got.push({ at: o.at, loud, p: o.picture })
    }
    for (let i = 0; i < y.length; i += 1024) f.feed(y.subarray(i, i + 1024))
    const top = Math.max(0, ...got.map((g) => g.loud))
    for (const g of got.slice(0, 60)) {
      rows.push({ id: j.id, who: j.who, snap: j.snap, k, at: +g.at.toFixed(3), rel: +(g.loud / top).toFixed(2), labels: k ? undefined : j.labels })
      data.push(g.p)
    }
  }
}
const all = new Float32Array(data.length * PICTURE_SIZE)
data.forEach((p, i) => all.set(p, i * PICTURE_SIZE))
writeFileSync(`${dir}/pic-${part}.f32`, Buffer.from(all.buffer))
writeFileSync(`${dir}/pic-${part}.json`, JSON.stringify(rows))
