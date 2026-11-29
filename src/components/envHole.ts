// The aquarium (.env-view) is a "hole" in the animal layer: the animals pass
// BEHIND it. Rects are in screen (viewport) pixels; null when no aquarium is open.
// The game table also uses .env-view for its layout, but is NOT a hole.
function envHoleRect(): DOMRect | null {
  return document.querySelector('.env-view:not(.game-view)')?.getBoundingClientRect() ?? null
}

// Is this pointer position inside the aquarium? (then no animal is caught)
export function inEnvHole(clientX: number, clientY: number): boolean {
  const r = envHoleRect()
  return !!r && clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom
}

// Erase the aquarium rectangle on an animal canvas, so the animals drawn before
// this call are hidden there. Call it AFTER the animals and BEFORE the catch waves,
// so the waves stay whole. The canvas is position: fixed over the whole window, but
// we still subtract its own top-left. Pixels are scaled by canvas.width / client width
// (= devicePixelRatio), and the transform is reset, so it works with any ctx transform.
export function eraseEnvHole(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
  const r = envHoleRect()
  if (!r) return
  const c = canvas.getBoundingClientRect()
  const kx = canvas.width / (c.width || 1)
  const ky = canvas.height / (c.height || 1)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect((r.left - c.left) * kx, (r.top - c.top) * ky, r.width * kx, r.height * ky)
  ctx.restore()
}
