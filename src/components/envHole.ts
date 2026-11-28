// The aquarium (.env-view) is a "hole" in the animal layer: the animals pass
// BEHIND it. Rects are in screen (viewport) pixels; null when no aquarium is open.
function envHoleRect(): DOMRect | null {
  return document.querySelector('.env-view')?.getBoundingClientRect() ?? null
}

// Is this pointer position inside the aquarium? (then no animal is caught)
export function inEnvHole(clientX: number, clientY: number): boolean {
  const r = envHoleRect()
  return !!r && clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom
}

// Cut the aquarium rectangle out of an animal canvas with CSS clip-path (the canvas
// is position: fixed over the whole window, so canvas pixels = screen pixels).
// Call once per frame. A CSS clip also hides what was drawn earlier, so nothing
// stale is left in the hole. No aquarium = no clip, nothing changes.
export function clipOutEnv(canvas: HTMLCanvasElement) {
  const r = envHoleRect()
  const v = r
    ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ` +
      `${r.left}px ${r.top}px, ${r.left}px ${r.bottom}px, ${r.right}px ${r.bottom}px, ` +
      `${r.right}px ${r.top}px, ${r.left}px ${r.top}px)`
    : ''
  if (canvas.style.clipPath !== v) canvas.style.clipPath = v
}
