// DEPTH MAP — lets the fish swim BEHIND the decor (stones, wood, plants, anemone).
// The tank view writes, for every letter cell of its grid, how deep the NEAREST decor letter
// there is (0 front glass .. 1 back wall; 255 = no decor). The fish layer (its own canvas on
// top of the tank) leaves out every fish letter whose cell has decor nearer than the fish,
// so the tank canvas under it (the decor letter) shows there.
// Fish depth = Fish2.zn (0 front .. 1 back), decor depth = DecorItem.t: the same scale.

export type DepthMap = {
  /** per cell: depth * 250, 255 = no decor */
  d: Uint8Array
  cols: number
  rows: number
  cellW: number
  lineH: number
  /** size of the tank canvas (css px), to map fish canvas px onto it */
  W: number
  H: number
}

export const NO_DECOR = 255

/** depth of the nearest decor at a point of a canvas of size W x H (2 = none) */
export function decorDepthAt(m: DepthMap | null, x: number, y: number, W: number, H: number): number {
  if (!m || !m.W || !m.H) return 2
  const tx = (x * m.W) / Math.max(1, W), ty = (y * m.H) / Math.max(1, H)
  const c = Math.floor(tx / m.cellW), r = Math.floor(ty / m.lineH)
  if (c < 0 || c >= m.cols || r < 0 || r >= m.rows) return 2
  const v = m.d[r * m.cols + c]
  return v === NO_DECOR ? 2 : v / 250
}

/** is a fish at depth zn hidden at this point (decor in front of it)? */
export const behindDecor = (m: DepthMap | null, x: number, y: number, W: number, H: number, zn: number) =>
  decorDepthAt(m, x, y, W, H) < zn - 0.02

/** Erase what is drawn on `ctx` where decor is in front of depth zn, inside a box (css px).
 *  For layers that draw whole text lines (fish v2): draw the fish, then cut it out. */
export function clearBehind(ctx: CanvasRenderingContext2D, m: DepthMap | null, W: number, H: number, zn: number,
  box: { x0: number; y0: number; x1: number; y1: number }) {
  if (!m || !m.W || !m.H) return
  const kx = W / m.W, ky = H / m.H // tank px -> this canvas px
  const c0 = Math.max(0, Math.floor(box.x0 / kx / m.cellW)), c1 = Math.min(m.cols, Math.ceil(box.x1 / kx / m.cellW))
  const r0 = Math.max(0, Math.floor(box.y0 / ky / m.lineH)), r1 = Math.min(m.rows, Math.ceil(box.y1 / ky / m.lineH))
  const lim = (zn - 0.02) * 250
  for (let r = r0; r < r1; r++) {
    let start = -1
    for (let c = c0; c <= c1; c++) {
      const hid = c < c1 && m.d[r * m.cols + c] < lim
      if (hid && start < 0) start = c
      else if (!hid && start >= 0) {
        ctx.clearRect(start * m.cellW * kx, r * m.lineH * ky, (c - start) * m.cellW * kx, m.lineH * ky)
        start = -1
      }
    }
  }
}
