// small helpers shared by the ant nest + ant scenes

export const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}

/** letter for an edge cell; (gx, gy) points to the open side */
export function edgeChar(gx: number, gy: number) {
  const tx = -gy, ty = gx
  const ax = Math.abs(tx), ay = Math.abs(ty)
  if (ax > ay * 2.2) return gy > 0 ? '_' : '‾'
  if (ay > ax * 2.2) return gx > 0 ? '(' : ')'
  return tx * ty > 0 ? '\\' : '/'
}
