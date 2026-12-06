// Fake clock INSIDE a reel worker (same idea as clock.ts on the page). Import it first.
// Live: real time; after every drawn frame `afterFrame` runs (the worker sends its picture).
// Messages in: { type: 'clock-freeze' }  { type: 'clock-step', ms }  { type: 'clock-unfreeze' }
// Message out: { type: 'clock-done' } after a step's frame is drawn and sent.

/// <reference lib="webworker" />

const realNow = performance.now.bind(performance)
const realRaf = self.requestAnimationFrame.bind(self)
const realCancel = self.cancelAnimationFrame.bind(self)

let virtual = false
let vNow = 0
let shift = 0
const now = () => (virtual ? vNow : realNow() - shift)

let queue: { id: number; cb: FrameRequestCallback }[] = []
let nextId = 1e6

/** set by the worker: send the picture of the frame just drawn */
export const hooks = { afterFrame: async () => {} }

let flushing = false
const flushSoon = () => {
  if (flushing) return
  flushing = true
  queueMicrotask(() => {
    flushing = false
    void hooks.afterFrame()
  })
}

performance.now = now
self.requestAnimationFrame = (cb: FrameRequestCallback) => {
  if (!virtual) return realRaf(() => { cb(now()); if (!virtual) flushSoon() })
  const id = nextId++
  queue.push({ id, cb })
  return id
}
self.cancelAnimationFrame = (id: number) => {
  queue = queue.filter((q) => q.id !== id)
  realCancel(id)
}

self.addEventListener('message', async (e: MessageEvent) => {
  const m = e.data
  if (m?.type === 'clock-freeze') {
    if (!virtual) { vNow = now(); virtual = true }
  } else if (m?.type === 'clock-step') {
    vNow += m.ms
    const run = queue
    queue = []
    for (const q of run) {
      try { q.cb(vNow) } catch (err) { console.error(err) }
    }
    await hooks.afterFrame()
    self.postMessage({ type: 'clock-done' })
  } else if (m?.type === 'clock-unfreeze') {
    if (!virtual) return
    virtual = false
    shift = realNow() - vNow
    const run = queue
    queue = []
    for (const q of run) realRaf(() => q.cb(now()))
  }
})
