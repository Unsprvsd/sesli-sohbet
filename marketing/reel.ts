// REEL MAKER (dev only): marketing/reel.html
// One 1080 x 1920 picture: a studio scene on top, its real code scrolling below.
// "record" renders frame by frame on a fake clock (clock.ts): each frame exactly 1/30 s,
// sent to the dev server as a picture; ffmpeg joins them into marketing/out/<name>.mp4.

import { freeze, realNow, realRaf, stepAll, unfreeze } from './clock' // FIRST: scenes must read time through it
import { SCENES, tankHook, type Mounted, type Scene } from '../src/studio/scenes'
import { startTankReel } from './tankReel'
import { REEL_SCENES, reelOpts, reelView, type Cam, type ReelMounted, type ReelScene } from './reelScenes'
import { FEED_SCENES } from './feedScene'
import { SEED_SCENES } from './seedScene'
import { COLLISION_SCENES } from './collisionScene'
import { drawCollision } from './collisionPanels'
import { drawSeedMap } from './seedPanel'
import { drawViz } from './vizPanels'
import { ANT_PAGE, ANT_SCENES } from './antScene'
import { ANT_GROW_SCENES } from './antGrowScene'
import { drawAntFlow } from './antPanel'
import { SPIDER_SCENES } from './spiderScene'
import { drawCodePanel, firstGoodLine, stripComments, tokenize, type PanelState } from './codePanel'

const W = 1080
const H = 1920
const GAP = 76 // text row between the scene and the code

// Scenes lay out by the page size (CSS px) and use devicePixelRatio only for sharpness.
// So: the page = OUR size (like the studio / app), and the density is set so the zoomed-in
// camera view still has a real pixel per reel pixel (crisp letters, same layout).
let renderDpr = 1
Object.defineProperty(window, 'devicePixelRatio', { get: () => renderDpr })
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T

// tank scenes: the tank view runs in two workers here (like the app), not on the page thread
tankHook.start = startTankReel as typeof tankHook.start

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
const codeFileFor = (s: Scene) => ('code' in s ? `/src/${(s as ReelScene).code}` : null) ?? fileNames.find((f) => f.endsWith('/' + (CODE_FOR[s.id] ?? s.id + '.ts'))) ?? fileNames[0]

/** reel scenes (one asset alone) first, then every studio scene */
const ALL: Scene[] = [...SPIDER_SCENES, ...ANT_GROW_SCENES, ...ANT_SCENES, ...COLLISION_SCENES, ...SEED_SCENES, ...FEED_SCENES, ...REEL_SCENES, ...SCENES]

const reel = $<HTMLCanvasElement>('reel')
const g = reel.getContext('2d')!
const stage = $('stage')

let scene: Scene = ALL[0]
let mounted: ReelMounted | null = null
let split = 0.6 // part of the reel the scene uses
let t0 = performance.now()
// camera: page size, zoom (1 = whole page width fits the reel), position 0..1, x moves start -> end
const cam: Cam = { screen: '1536x730', zoom: 2, x: 0.3, x2: 0.7, y: 0.6, follow: false }
const pageSize = () => cam.screen.split('x').map(Number) as [number, number]
const panel: PanelState = { file: '', lines: [], startLine: 1, speed: 1.6, fps: 30 }

// ---------------- controls ----------------
for (const [label, list] of [['reel: spider', SPIDER_SCENES], ['reel: ant farm', [...ANT_GROW_SCENES, ...ANT_SCENES]], ['reel: collision', COLLISION_SCENES], ['reel: procedural generation', SEED_SCENES], ['reel: functions running', FEED_SCENES], ['reel: one asset alone', REEL_SCENES], ['studio scenes', SCENES]] as const) {
  const grp = document.createElement('optgroup')
  grp.label = label
  for (const s of list) grp.appendChild(new Option(s.name, s.id))
  $<HTMLSelectElement>('scene').appendChild(grp)
}
for (const f of fileNames) $<HTMLSelectElement>('code').add(new Option(f.replace('/src/', ''), f))

const SAVE_KEY = 'reel-maker:v1'
type Saved = { scene?: string; code?: string; start?: number; speed?: number; split?: number; handle?: string; stats?: string; cam?: typeof cam; opts?: typeof reelOpts; look2?: typeof look }
const load = (): Saved => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') } catch { return {} } }
const save = () => {
  const v: Saved = {
    scene: scene.id, code: $<HTMLSelectElement>('code').value, start: panel.startLine, speed: panel.speed, split,
    handle: $<HTMLInputElement>('handle').value, stats: $<HTMLInputElement>('stats').value, cam, opts: reelOpts, look2: look,
  }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(v)) } catch { /* storage blocked: fine */ }
}

function setCode(file: string, start?: number, startAt?: RegExp) {
  $<HTMLSelectElement>('code').value = file
  panel.file = file.split('/').pop() ?? file
  const code = stripComments(FILES[file]) // no notes in the reel, only code
  panel.lines = tokenize(code)
  const at = startAt ? code.split('\n').findIndex((l) => startAt.test(l)) : -1
  panel.startLine = start ?? (at >= 0 ? at + 1 : firstGoodLine(code))
  $<HTMLInputElement>('startLine').value = String(panel.startLine)
  $<HTMLInputElement>('startLine').max = String(panel.lines.length)
}

/** reel pixels per page (CSS) pixel */
const viewScale = () => (W / pageSize()[0]) * cam.zoom

/** page = our size; density so the camera view is sharp. Returns true if the scene must restart. */
function sizeStage(): boolean {
  const [pw, ph] = pageSize()
  stage.style.width = `${pw}px`
  stage.style.height = `${ph}px`
  $('splitVal').textContent = `${Math.round(split * 100)} %`
  $('zoomVal').textContent = `${cam.zoom.toFixed(2)}×`
  $('camXVal').textContent = cam.x.toFixed(2)
  $('camX2Val').textContent = cam.x2.toFixed(2)
  $('camYVal').textContent = cam.y.toFixed(2)
  const want = Math.min(4, Math.max(1, Math.ceil(viewScale() * 4) / 4)) // steps of 0.25
  const changed = want !== renderDpr
  renderDpr = want
  return changed
}

// page size / density changed: restart the scene (scenes read them when they start)
let restartTimer = 0
function restartSoon() {
  clearTimeout(restartTimer)
  restartTimer = window.setTimeout(() => selectScene(scene, true), 250)
}

/** show the camera values in the controls */
function syncCam() {
  $<HTMLSelectElement>('screen').value = cam.screen
  $<HTMLInputElement>('zoom').value = String(cam.zoom)
  $<HTMLInputElement>('camX').value = String(cam.x)
  $<HTMLInputElement>('camX2').value = String(cam.x2)
  $<HTMLInputElement>('camY').value = String(cam.y)
  $<HTMLInputElement>('follow').checked = cam.follow
  $<HTMLInputElement>('fishCount').value = String(reelOpts.fish)
  $('fishCountVal').textContent = String(reelOpts.fish)
  $<HTMLInputElement>('sway').value = String(reelOpts.sway)
  $<HTMLInputElement>('variety').value = String(reelOpts.variety)
  $('varietyVal').textContent = reelOpts.variety.toFixed(2)
  $<HTMLInputElement>('glow').value = String(reelOpts.glow)
  $('glowVal').textContent = reelOpts.glow.toFixed(2)
  $<HTMLInputElement>('fade').value = String(reelOpts.fade)
  $('fadeVal').textContent = reelOpts.fade.toFixed(1)
  $('swayVal').textContent = `${reelOpts.sway}×`
  sizeStage()
}

/** keepCode: a restart (same scene) keeps the code file and the camera */
function selectScene(s: Scene, keepCode = false) {
  mounted?.stop()
  if (!keepCode && cam.screen === ANT_PAGE) { cam.screen = '1536x730'; syncCam() } // the ant farm reel has its own page size
  if (!keepCode && 'cam' in s) {
    Object.assign(cam, (s as ReelScene).cam) // the scene's own starting camera
    syncCam()
  }
  followAt = NaN
  scene = s
  const len = (s as ReelScene).seconds
  if (len) document.querySelector<HTMLButtonElement>(`#lengths button[data-s="${len}"]`)?.click()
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
  if (!keepCode) setCode(codeFileFor(s), undefined, (s as ReelScene).codeStart)
  t0 = performance.now()
  save()
}

$<HTMLSelectElement>('scene').onchange = (e) => selectScene(ALL.find((s) => s.id === (e.target as HTMLSelectElement).value) ?? ALL[0])
// fish count: the scene adds / removes fish live; plant sway: read when the plant starts
$<HTMLInputElement>('fishCount').oninput = (e) => { reelOpts.fish = Number((e.target as HTMLInputElement).value); syncCam(); save() }
$<HTMLInputElement>('glow').oninput = (e) => { reelOpts.glow = Number((e.target as HTMLInputElement).value); syncCam(); save() }
$<HTMLInputElement>('fade').oninput = (e) => { reelOpts.fade = Number((e.target as HTMLInputElement).value); syncCam(); save() }
$<HTMLInputElement>('variety').oninput = (e) => { reelOpts.variety = Number((e.target as HTMLInputElement).value); syncCam(); save() }
$<HTMLInputElement>('sway').oninput = (e) => { reelOpts.sway = Number((e.target as HTMLInputElement).value); syncCam(); restartSoon(); save() }
$<HTMLInputElement>('follow').onchange = (e) => { cam.follow = (e.target as HTMLInputElement).checked; save() }
$<HTMLSelectElement>('code').onchange = (e) => { setCode((e.target as HTMLSelectElement).value); t0 = performance.now(); save() }
$<HTMLInputElement>('startLine').onchange = (e) => { panel.startLine = Number((e.target as HTMLInputElement).value) || 1; t0 = performance.now(); save() }
$<HTMLInputElement>('speed').oninput = (e) => { panel.speed = Number((e.target as HTMLInputElement).value); $('speedVal').textContent = String(panel.speed); save() }
$<HTMLInputElement>('split').oninput = (e) => { split = Number((e.target as HTMLInputElement).value); sizeStage(); save() }
$<HTMLSelectElement>('screen').onchange = (e) => { cam.screen = (e.target as HTMLSelectElement).value; sizeStage(); restartSoon(); save() }
for (const k of ['zoom', 'x', 'x2', 'y'] as const) {
  const id = k === 'zoom' ? 'zoom' : k === 'x' ? 'camX' : k === 'x2' ? 'camX2' : 'camY'
  $<HTMLInputElement>(id).oninput = (e) => {
    cam[k] = Number((e.target as HTMLInputElement).value)
    if (sizeStage()) restartSoon()
    save()
  }
}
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
// look of the scene picture (not the code panel): brightness / contrast / colour strength, 1 = as drawn
/** reels start brighter (user): 1.4 keeps every letter and makes the whites shine */
const LOOK_DEFAULT = { brightness: 1.4, contrast: 1, saturate: 1 }
const look = { ...LOOK_DEFAULT }
const bright = () => look.brightness * ((scene as ReelScene).bright ?? 1)
const contrast = () => look.contrast * ((scene as ReelScene).contrast ?? 1)
const lookFilter = () => Math.abs(bright() - 1) < 0.001 && contrast() === 1 && look.saturate === 1
  ? 'none'
  : `brightness(${bright()}) contrast(${contrast()}) saturate(${look.saturate})`
const sceneCv = document.createElement('canvas') // the scene layers put together
const sg = sceneCv.getContext('2d')!
const follow = { x: 0, y: 0 } // smoothed camera centre in follow mode
let followAt = NaN // time of the last follow step (NaN = jump straight to the target)
let frames = 0
let fpsAt = performance.now()

/** live preview loop (real browser frames); paused while recording */
function frame() {
  if (!recording) {
    const now = performance.now()
    frames++
    if (now - fpsAt > 1000) { panel.fps = (frames * 1000) / (now - fpsAt); frames = 0; fpsAt = now }
    if (now - t0 > (seconds + 1) * 1000) t0 = now // preview loops: camera + code start again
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
  // the scene through the camera: a part of OUR page, zoomed evenly (never squeezed)
  const [pw, ph] = pageSize()
  const s = viewScale()
  const vw = Math.min(pw, W / s) // page part we see (CSS px)
  const vh = Math.min(ph, sh / s)
  const lin = Math.min(1, Math.max(0, t / seconds)) // 0 .. 1 over the video
  const p = lin * lin * (3 - 2 * lin) // soft start + stop
  const sx = mounted?.camX?.() // some scenes fly the camera themselves (e.g. once per tank)
  let left = (pw - vw) * (sx ?? cam.x + (cam.x2 - cam.x) * p)
  let top = (ph - vh) * cam.y
  // the planned view (before follow): fish scenes keep their fish inside it
  reelView.left = left
  reelView.top = top
  reelView.w = vw
  reelView.h = vh
  // follow mode: the view centre glides after the scene's focus point (e.g. the fish)
  const fp = cam.follow ? mounted?.focus?.() : null
  if (fp) {
    if (Number.isNaN(followAt)) { follow.x = fp.x; follow.y = fp.y }
    else {
      const k = 1 - Math.exp(-Math.min(0.2, Math.max(0, (now - followAt) / 1000)) * 1.6)
      follow.x += (fp.x - follow.x) * k
      follow.y += (fp.y - follow.y) * k
    }
    followAt = now
    left = Math.min(pw - vw, Math.max(0, follow.x - vw / 2))
    top = Math.min(ph - vh, Math.max(0, follow.y - vh / 2))
  }
  const dw = vw * s
  const dh = vh * s
  const dx = (W - dw) / 2
  const dy = (sh - dh) / 2
  g.save()
  g.beginPath()
  g.rect(0, 0, W, sh)
  g.clip()
  // every canvas of the stage (tank, fish on top, ...) in page order, put together first,
  // then the look (brightness / contrast / colour) on the whole scene picture at once
  if (sceneCv.width !== W || sceneCv.height !== sh) { sceneCv.width = W; sceneCv.height = sh }
  sg.clearRect(0, 0, W, sh)
  for (const c of stage.querySelectorAll('canvas')) {
    if (!c.width || !c.height) continue
    const k = c.width / pw // canvas pixels per page pixel (= density)
    sg.globalAlpha = c.style.opacity === '' ? 1 : Number(c.style.opacity) // a scene can fade a layer in
    sg.drawImage(c, left * k, top * k, vw * k, vh * k, dx, dy, dw, dh)
    sg.globalAlpha = 1
  }
  g.filter = lookFilter()
  g.drawImage(sceneCv, 0, 0)
  g.filter = 'none'
  // the mock app lines (spider / butterfly sit on them), like in the studio
  const base = stage.getBoundingClientRect()
  const X = (px: number) => dx + (px - left) * s
  const Y = (py: number) => dy + (py - top) * s
  for (const el of stage.querySelectorAll<HTMLElement>('.mock-layout *, .mock-form')) {
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    const x0 = r.left - base.left, y0 = r.top - base.top, x1 = x0 + r.width, y1 = y0 + r.height
    const side = (w: string, style: string, color: string, ax: number, ay: number, bx: number, by: number) => {
      if (!parseFloat(w) || style === 'none') return
      g.strokeStyle = color
      g.lineWidth = Math.max(1, parseFloat(w) * s)
      g.setLineDash(style === 'dashed' ? [4 * s, 4 * s] : [])
      g.beginPath()
      g.moveTo(X(ax), Y(ay))
      g.lineTo(X(bx), Y(by))
      g.stroke()
    }
    side(cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor, x0, y0, x1, y0)
    side(cs.borderBottomWidth, cs.borderBottomStyle, cs.borderBottomColor, x0, y1, x1, y1)
    side(cs.borderLeftWidth, cs.borderLeftStyle, cs.borderLeftColor, x0, y0, x0, y1)
    side(cs.borderRightWidth, cs.borderRightStyle, cs.borderRightColor, x1, y0, x1, y1)
  }
  g.setLineDash([])
  g.restore()
  // text row under the scene: handle left, stats right
  g.font = `24px 'JetBrains Mono', monospace`
  g.textBaseline = 'middle'
  g.fillStyle = '#6a6a6a'
  g.fillText($<HTMLInputElement>('handle').value, 56, sh + GAP / 2)
  const stats = $<HTMLInputElement>('stats').value || mounted?.stats?.()
  if (stats) { g.fillStyle = '#4a4a4a'; g.textAlign = 'right'; g.fillText(stats, W - 56, sh + GAP / 2); g.textAlign = 'left' }
  // the code panel (or, for "functions running" scenes, the live view of the calls)
  const viz = (scene as ReelScene).viz
  if (viz === 'antflow') drawAntFlow(g, 48, sh + GAP, W - 96, H - sh - GAP - 110, panel.fps)
  else if (viz === 'seedmap') drawSeedMap(g, 48, sh + GAP, W - 96, H - sh - GAP - 110, now / 1000)
  else if (viz === 'cgraph') drawCollision(viz, g, 48, sh + GAP, W - 96, H - sh - GAP - 110, now / 1000, panel.fps)
  else if (viz) drawViz(viz, g, 48, sh + GAP, W - 96, H - sh - GAP - 110, now / 1000, panel.fps)
  else {
    // a scene with its own code clock: 1.6 = the clock's unit, whatever the speed slider says
    const own = mounted?.codeT?.()
    drawCodePanel(g, 48, sh + GAP, W - 96, H - sh - GAP - 110, own === undefined ? panel : { ...panel, speed: 1.6 }, own ?? t)
  }
}

// ---------------- recording ----------------
let recording = false
const status = (s: string) => { $('status').textContent = s }

let FPS = 60 // video frames per second (frame by frame, so any value is smooth)
document.querySelectorAll<HTMLButtonElement>('#fpsPick button').forEach((b) => {
  b.onclick = () => {
    FPS = Number(b.dataset.f)
    document.querySelectorAll('#fpsPick button').forEach((x) => x.classList.toggle('on', x === b))
  }
})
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
  // clean mode: a longer take; keep the first `seconds` in a row with no fish at an edge
  const clean = $<HTMLInputElement>('clean').checked && !!mounted?.wallHit
  const want = seconds * FPS
  const total = clean ? Math.max(want, Number($<HTMLSelectElement>('take').value) * FPS) : want
  const hits: boolean[] = []
  let run = 0 // clean frames in a row so far
  recording = true
  stopAsked = false
  $('rec').classList.add('on')
  $('rec').textContent = '■ stop'
  const began = realNow() // real time (performance.now is the fake clock while recording)
  try {
    await post(`/__marketing/start?name=${name}`)
    freeze() // from here time only moves one frame at a time
    t0 = performance.now() // code starts at the start line in every video
    mounted?.onRecord?.() // scripted scenes start their script from the beginning
    followAt = NaN // the follow camera starts right on its target
    panel.fps = FPS
    let i = 0
    for (; i < total && !stopAsked; i++) {
      await stepAll(1000 / FPS) // the scene (page + tank workers) draws its next frame
      draw(performance.now()) // build the reel picture
      const pic = await new Promise<Blob | null>((r) => reel.toBlob(r, 'image/jpeg', 0.95))
      if (!pic) throw new Error('could not read the picture')
      await post(`/__marketing/frame?name=${name}&i=${i}`, pic)
      if (clean) {
        const hit = mounted?.wallHit?.() ?? false
        hits.push(hit)
        run = hit ? 0 : run + 1
        if (run >= want) { i++; break } // found a clean part: stop the take here
      }
      if (i % 10 === 9) {
        const per = (realNow() - began) / (i + 1) // ms per frame so far
        const left = (per * (total - i - 1)) / 60000
        status(`frame ${i + 1} / ${total} · ${(per / 1000).toFixed(2)} s per frame · about ${left < 1 ? '<1' : left.toFixed(0)} min left`)
      }
    }
    unfreeze()
    status(`${i} frames done, making the mp4…`)
    let cut = ''
    if (clean) {
      // the clean part = the last `want` frames if we stopped on one; else the part with the fewest touches
      let start = Math.max(0, i - want), best = Infinity
      if (run < want) {
        for (let s = 0; s + want <= hits.length; s += Math.max(1, Math.round(FPS / 10))) {
          let n = 0
          for (let k = s; k < s + want; k++) if (hits[k]) n++
          if (n < best) { best = n; start = s }
        }
      } else best = 0
      cut = `&start=${start}&count=${Math.min(want, i - start)}`
      status(`${i} frames taken · clean part from ${(start / FPS).toFixed(1)} s${best ? ` (no fully clean part: ${best} frames touch an edge)` : ''} · making the mp4…`)
    }
    status(await post(`/__marketing/finish?name=${name}&fps=${FPS}${cut}`) + (clean ? ` · cut from ${(Number(cut.split('start=')[1].split('&')[0]) / FPS).toFixed(1)} s of a ${(i / FPS).toFixed(1)} s take` : ''))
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
if (was.cam) Object.assign(cam, was.cam)
if (was.opts) Object.assign(reelOpts, { variety: 0.3, fade: 6, glow: 2 }, was.opts)
if (was.look2) Object.assign(look, was.look2) // (look2: older saved looks at 1 are ignored)
// look sliders (live preview; recordings use them too)
const syncLook = () => {
  for (const k of ['brightness', 'contrast', 'saturate'] as const) {
    $<HTMLInputElement>(`look-${k}`).value = String(look[k])
    $(`look-${k}-val`).textContent = look[k].toFixed(2)
  }
}
for (const k of ['brightness', 'contrast', 'saturate'] as const) {
  $<HTMLInputElement>(`look-${k}`).oninput = (e) => { look[k] = Number((e.target as HTMLInputElement).value); syncLook(); save() }
}
$('look-reset').onclick = () => { Object.assign(look, LOOK_DEFAULT); syncLook(); save() }
syncLook()
// the same look on a video already recorded (scene area only) -> <name>-look.mp4
$('look-apply').onclick = async () => {
  const src = $<HTMLInputElement>('look-src').value.trim().replace(/\.mp4$/i, '')
  status(`applying the look to ${src}.mp4…`)
  try {
    status(await post(`/__marketing/look?name=${encodeURIComponent(src)}&b=${look.brightness}&c=${look.contrast}&s=${look.saturate}&h=${Math.round(H * split)}`))
  } catch (e) {
    status(`failed: ${String(e)}`)
  }
}
syncCam()

document.fonts.load(`24px 'JetBrains Mono'`).finally(() => {
  const first = ALL.find((s) => s.id === was.scene) ?? ALL[0]
  const keep = !!(was.code && FILES[was.code])
  if (keep) setCode(was.code!, was.start) // before the scene, so its save() keeps this file
  selectScene(first, keep)
  realRaf(frame)
})
