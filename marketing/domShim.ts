// Small stand-ins for the page features the fish code uses, so it can run unchanged in a
// worker (no page there). Import FIRST in the worker.
// - document.createElement('canvas') -> OffscreenCanvas
// - new Image() + src -> an OffscreenCanvas that loads the picture (drawImage accepts it)
// - getComputedStyle(x).fontFamily, document.fonts, devicePixelRatio, window, ResizeObserver

/// <reference lib="webworker" />

/** set by the worker from the page's values */
export const shim = { dpr: 1, font: 'monospace' }

class ImageShim extends OffscreenCanvas {
  complete = false
  naturalWidth = 0
  naturalHeight = 0
  onload: (() => void) | null = null
  private url = ''
  constructor() {
    super(1, 1)
  }
  get src() {
    return this.url
  }
  set src(url: string) {
    this.url = url
    fetch(url)
      .then((r) => r.blob())
      .then((b) => createImageBitmap(b))
      .then((bmp) => {
        this.width = this.naturalWidth = bmp.width
        this.height = this.naturalHeight = bmp.height
        this.getContext('2d')!.drawImage(bmp, 0, 0)
        bmp.close()
        this.complete = true
        this.onload?.()
      })
      .catch((e) => console.error('picture failed', url, e))
  }
}

// Every canvas in this worker draws on the CPU (not the GPU): the fish code reads pixels back
// 4x per fish per frame, and with 3 fish workers on the GPU they all wait in one GPU queue.
// On the CPU each worker uses its own core = really in parallel.
const realGetContext = OffscreenCanvas.prototype.getContext as (this: OffscreenCanvas, id: string, o?: object) => unknown
;(OffscreenCanvas.prototype as unknown as { getContext: unknown }).getContext = function (this: OffscreenCanvas, id: string, o?: object) {
  return realGetContext.call(this, id, id === '2d' ? { ...o, willReadFrequently: true } : o)
}

const g = self as unknown as Record<string, unknown>
g.window = self
// the worker's canvas never changes size: watching it can do nothing
g.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
g.Image = ImageShim
g.getComputedStyle = () => ({ fontFamily: shim.font })
g.document = {
  createElement: (tag: string) => {
    if (tag !== 'canvas') throw new Error(`no <${tag}> in a worker`)
    return new OffscreenCanvas(1, 1)
  },
  get fonts() {
    return (self as unknown as { fonts: FontFaceSet }).fonts
  },
}
Object.defineProperty(self, 'devicePixelRatio', { get: () => shim.dpr, configurable: true })
