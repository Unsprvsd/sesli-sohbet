// Fake clock for the reel maker. Import it FIRST (before any scene), so every scene
// reads time through it. Live: time runs normally. Recording ("frame by frame"):
// time only moves when we call step(), so each video frame is exactly 1/30 s apart,
// however slow one frame is to draw. Result: a perfectly smooth video.

const realNow = performance.now.bind(performance)
const realDateNow = Date.now.bind(Date)
export const realRaf = window.requestAnimationFrame.bind(window)

let virtual = false
let vNow = 0 // the fake time while recording
let shift = 0 // live time = real time - shift (so time never jumps back after recording)
const dateBase = realDateNow() - realNow()

const now = () => (virtual ? vNow : realNow() - shift)

let queue: { id: number; cb: FrameRequestCallback }[] = []
let nextId = 1e6

performance.now = now
Date.now = () => Math.round(dateBase + now())
window.requestAnimationFrame = (cb: FrameRequestCallback) => {
  if (!virtual) return realRaf(() => cb(now()))
  const id = nextId++
  queue.push({ id, cb })
  return id
}
const realCancel = window.cancelAnimationFrame.bind(window)
window.cancelAnimationFrame = (id: number) => {
  queue = queue.filter((q) => q.id !== id)
  realCancel(id)
}

/** stop real time: from now on time only moves with step() */
export function freeze() {
  if (virtual) return
  vNow = now()
  virtual = true
}

/** move the fake time forward by ms and run every animation frame waiting for it */
export function step(ms: number) {
  vNow += ms
  const run = queue
  queue = []
  for (const q of run) {
    try { q.cb(vNow) } catch (e) { console.error(e) }
  }
}

/** back to real time (continues from the fake time, no jump) */
export function unfreeze() {
  if (!virtual) return
  virtual = false
  shift = realNow() - vNow
  const run = queue
  queue = []
  for (const q of run) realRaf(() => q.cb(now()))
}
