// CARD FLIGHTS — short animations for drawing and playing a card.
// A copy of the card's picture is put on top of the whole page (position: fixed)
// and moved from one place to another, so it can fly out of the hand (which
// scrolls and would cut it off) to the piles and back. Fast: about 0.25 s.

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** fly a copy of `src` (a card canvas) from rect `from` to rect `to`. Resolves when it landed. */
export function flyCard(src: HTMLCanvasElement | null | undefined, from: DOMRect, to: DOMRect, ms = 240): Promise<void> {
  if (!src || reduced() || !from.width || !to.width) return Promise.resolve()
  const c = document.createElement('canvas')
  c.width = src.width
  c.height = src.height
  c.getContext('2d')?.drawImage(src, 0, 0)
  Object.assign(c.style, {
    position: 'fixed',
    left: `${from.left}px`,
    top: `${from.top}px`,
    width: `${from.width}px`,
    height: `${from.height}px`,
    zIndex: '60',
    pointerEvents: 'none',
    transformOrigin: '0 0',
  })
  document.body.appendChild(c)
  const dx = to.left - from.left
  const dy = to.top - from.top
  const s = to.width / from.width
  const a = c.animate(
    [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)' },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 18}px) scale(${1 + (s - 1) * 0.55}) rotate(-4deg)`, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${s}) rotate(0deg)` },
    ],
    { duration: ms, easing: 'cubic-bezier(0.25, 0.8, 0.3, 1)' },
  )
  const done = () => c.remove()
  return a.finished.then(done, done)
}
