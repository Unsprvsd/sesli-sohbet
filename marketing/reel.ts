// REEL MAKER (dev only): marketing/reel.html
// One 1080 x 1920 picture: a studio scene on top, its real code scrolling below.
// "record" renders frame by frame on a fake clock (clock.ts): each frame exactly 1/30 s,
// sent to the dev server as a picture; ffmpeg joins them into marketing/out/<name>.mp4.

import { freeze, realRaf, step, unfreeze } from './clock' // FIRST: scenes must read time through it
import { SCENES, type Mounted, type Scene } from '../src/studio/scenes'
import { drawCodePanel, firstGoodLine, tokenize, type PanelState } from './codePanel'

const W = 1080
const H = 1920
const GAP = 76 // text row between the scene and the code

// the reel is 1080 px wide anyway: scenes draw at 1x (screen zoom would only cost speed)
Object.defineProperty(window, 'devicePixelRatio', { get: () => 1 })
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

// every code file a reel can show (text only, loaded at start)
const FILES = import.meta.glob(['/src/ascii/**/*.ts', '/src/seagull/*.ts', '/src/aquarium/*.ts', '/src/games/*.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>
const fileNames = Object.keys(FILES).sort()

// which code file fits which scene by default
const CODE_FOR: Record<string, string> = {
  cards: 'cards.ts', deck: 'deck.ts', tankview: 'tankview.ts', decor: 'decor.ts',
  fish3: 'fish3.ts', fish3angel: 'fish3.ts', fish3rainbow: 'fish3.ts', fish2: 'fish2.ts', fish: 'fish.ts',
  butterfly: 'butterfly.ts', spider: 'spider.ts', seagull: 'engine.ts', glow: 'glow.ts', plasma: 'plasma.ts',
}
const codeFileFor = (id: string) => fileNames.find((f) => f.endsWith('/' + (CODE_FOR[id] ?? id + '.ts'))) ?? fileNames[0]

const reel = $<HTMLCanvasElement>('reel')
const g = reel.getContext('2d')!
const stage = $('stage')

let scene: Scene = SCENES[0]
let mounted: Mounted | null = null
let split = 0.6 // part of the reel the scene uses
let t0 = performance.now()
const panel: PanelState = { file: '', lines: [], startLine: 1, speed: 1.6, fps: 30 }

// ---------------- controls ----------------
for (const s of SCENES) $<HTMLSelectElement>('scene').add(new Option(s.name, s.id))
for (const f of fileNames) $<HTMLSelectElement>('code').add(new Option(f.replace('/src/', ''), f))

const SAVE_KEY = 'reel-maker:v1'
type Saved = { scene?: string; code?: string; start?: number; speed?: number; split?: number; handle?: string; stats?: string }
const load = (): Saved => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') } catch { return {} } }
const save = () => {
  const v: Saved = {
    scene: scene.id, code: $<HTMLSelectElement>('code').value, start: panel.startLine, speed: panel.speed, split,
    handle: $<HTMLInputElement>('handle').value, stats: $<HTMLInputElement>('stats').value,
  }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(v)) } catch { /* storage blocked: fine */ }
}

function setCode(file: string, start?: number) {
  $<HTMLSelectElement>('code').value = file
  panel.file = file.split('/').pop() ?? file
  panel.lines = tokenize(FILES[file])
  panel.startLine = start ?? firstGoodLine(FILES[file])
  $<HTMLInputElement>('startLine').value = String(panel.startLine)
  $<HTMLInputElement>('startLine').max = String(panel.lines.length)
}

function sizeStage() {
  stage.style.width = `${W}px`
  stage.style.height = `${Math.round(H * split)}px`
  $('splitVal').textContent = `${Math.round(split * 100)} %`
}

function selectScene(s: Scene, keepCode = false) {
  mounted?.stop()
  scene = s
  $<HTMLSelectElement>('scene').value = s.id
  stage.innerHTML = ''
  const cv = document.createElement('canvas')
  stage.appendChild(cv)
  mounted = s.mount(cv, stage)
  const acts = $('actions')
  acts.innerHTML = ''
  for (const [label, run] of Object.entries(mounted.actions ?? {})) {
    const b = document.createElement('button')
    b.textContent = label
    b.onclick = run
    acts.appendChild(b)
  }
  if (!acts.children.length) acts.textContent = '-'
  if (!keepCode) setCode(codeFileFor(s.id))
  t0 = performance.now()
  save()
}

$<HTMLSelectElement>('scene').onchange = (e) => selectScene(SCENES.find((s) => s.id === (e.target as HTMLSelectElement).value) ?? SCENES[0])
$<HTMLSelectElement>('code').onchange = (e) => { setCode((e.target as HTMLSelectElement).value); t0 = performance.now(); save() }
$<HTMLInputElement>('startLine').onchange = (e) => { panel.startLine = Number((e.target as HTMLInputElement).value) || 1; t0 = performance.now(); save() }
$<HTMLInputElement>('speed').oninput = (e) => { panel.speed = Number((e.target as HTMLInputElement).value); $('speedVal').textContent = String(panel.speed); save() }
$<HTMLInputElement>('split').oninput = (e) => { split = Number((e.target as HTMLInputElement).value); sizeStage(); save() }
$<HTMLInputElement>('handle').oninput = save
$<HTMLInputElement>('stats').oninput = save

let seconds = 20
document.querySelectorAll<HTMLButtonElement>('#lengths button').forEach((b) => {
  b.onclick = () => {
    seconds = Number(b.dataset.s)
    document.querySelectorAll('#lengths button').forEach((x) => x.classList.toggle('on', x === b))
  }
})

// ---------------- drawing ----------------
let frames = 0
let fpsAt = performance.now()

/** live preview loop (real browser frames); paused while recording */
function frame() {
  if (!recording) {
    const now = performance.now()
    frames++
    if (now - fpsAt > 1000) { panel.fps = (frames * 1000) / (now - fpsAt); frames = 0; fpsAt = now }
    draw(now)
  }
  realRaf(frame)
}

/** build the whole reel picture for time `now` */
function draw(now: number) {
  const t = (now - t0) / 1000
  const sh = Math.round(H * split)
  g.fillStyle = '#000'
  g.fillRect(0, 0, W, H)
  // the scene: copy every canvas of the stage (tank, fish on top, ...) in page order
  for (const c of stage.querySelectorAll('canvas')) if (c.width && c.height) g.drawImage(c, 0, 0, W, sh)
  // text row under the scene: handle left, stats right
  g.font = `24px 'JetBrains Mono', monospace`
  g.textBaseline = 'middle'
  g.fillStyle = '#6a6a6a'
  g.fillText($<HTMLInputElement>('handle').value, 56, sh + GAP / 2)
  const stats = $<HTMLInputElement>('stats').value
  if (stats) { g.fillStyle = '#4a4a4a'; g.textAlign = 'right'; g.fillText(stats, W - 56, sh + GAP / 2); g.textAlign = 'left' }
  // the code panel
  drawCodePanel(g, 48, sh + GAP, W - 96, H - sh - GAP - 110, panel, t)
}

// ---------------- recording ----------------
let recording = false
const status = (s: string) => { $('status').textContent = s }

const FPS = 30
let stopAsked = false

async function post(path: string, body?: Blob): Promise<string> {
  const res = await fetch(path, { method: 'POST', body })
  const text = await res.text()
  if (!res.ok) throw new Error(text)
  return text
}

$('rec').onclick = async () => {
  if (recording) { stopAsked = true; return } // second click = stop early (keeps what is done)
  const name = ($<HTMLInputElement>('name').value.trim() || 'reel').replace(/[^a-z0-9_-]/gi, '-').slice(0, 40)
  const total = seconds * FPS
  recording = true
  stopAsked = false
  $('rec').classList.add('on')
  $('rec').textContent = '■ stop'
  const began = performance.now()
  try {
    await post(`/__marketing/start?name=${name}`)
    freeze() // from here time only moves one frame at a time
    t0 = performance.now() // code starts at the start line in every video
    panel.fps = FPS
    let i = 0
    for (; i < total && !stopAsked; i++) {
      step(1000 / FPS) // the scene draws its next frame
      draw(performance.now()) // build the reel picture
      const pic = await new Promise<Blob | null>((r) => reel.toBlob(r, 'image/jpeg', 0.95))
      if (!pic) throw new Error('could not read the picture')
      await post(`/__marketing/frame?name=${name}&i=${i}`, pic)
      if (i % 10 === 0) status(`frame ${i} / ${total}  (${((performance.now() - began) / 1000).toFixed(0)} s)`)
    }
    unfreeze()
    status(`${i} frames done, making the mp4…`)
    status(await post(`/__marketing/finish?name=${name}&fps=${FPS}`))
  } catch (e) {
    unfreeze()
    status(`failed: ${String(e)}`)
  }
  recording = false
  $('rec').classList.remove('on')
  $('rec').textContent = '● record'
}

// ---------------- start ----------------
const was = load()
split = was.split ?? 0.6
$<HTMLInputElement>('split').value = String(split)
panel.speed = was.speed ?? 1.6
$<HTMLInputElement>('speed').value = String(panel.speed)
$('speedVal').textContent = String(panel.speed)
if (was.handle !== undefined) $<HTMLInputElement>('handle').value = was.handle
if (was.stats !== undefined) $<HTMLInputElement>('stats').value = was.stats
sizeStage()

document.fonts.load(`24px 'JetBrains Mono'`).finally(() => {
  const first = SCENES.find((s) => s.id === was.scene) ?? SCENES[0]
  const keep = !!(was.code && FILES[was.code])
  if (keep) setCode(was.code!, was.start) // before the scene, so its save() keeps this file
  selectScene(first, keep)
  realRaf(frame)
})
