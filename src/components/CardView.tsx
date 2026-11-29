import { useEffect, useLayoutEffect, useRef } from 'react'
import { CardPainter, CARDS, paintLetterBox, type CardFace } from '../ascii/scenes/cards'

/** One painter for the whole app: card pictures are cached in it. */
let painter: CardPainter | null = null
const getPainter = () => {
  if (!painter) painter = new CardPainter(getComputedStyle(document.body).fontFamily || 'monospace')
  return painter
}

type Props = {
  face: CardFace
  /** 1 = real size (about 138 x 205 px) */
  scale?: number
  className?: string
  title?: string
  onClick?: () => void
}

/** A UFO card as a small canvas (picture from src/ascii/scenes/cards.ts). */
export default function CardView({ face, scale = 1, className = '', title, onClick }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const p = getPainter().picture(face)
  const w = Math.round(p.w * scale), h = Math.round(p.h * scale)

  // draw BEFORE the screen updates (layout effect): with a normal effect the canvas
  // showed the old card's picture for a moment when the face changed
  useLayoutEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    c.width = Math.round(w * dpr)
    c.height = Math.round(h * dpr)
    const g = c.getContext('2d')!
    g.clearRect(0, 0, c.width, c.height)
    g.drawImage(p.letters, 0, 0, c.width, c.height)
  }, [p, w, h])

  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      className={`ufo-card ${className}`}
      data-card={`${face.color}:${face.kind}`}
      title={title}
      onClick={onClick}
      style={{ width: w, height: h }}
    >
      <canvas ref={ref} style={{ width: w, height: h }} />
    </Tag>
  )
}

/** size of a card on the screen at this scale (css px) */
export function cardSize(scale = 1) {
  const p = getPainter().picture({ color: 'wild', kind: 'back' })
  return { w: Math.round(p.w * scale), h: Math.round(p.h * scale) }
}

/** A small box full of noisy letters in one card colour (the colour pick squares). */
export function LetterSwatch({ suit, w = 40, h = 28, title, onClick }: { suit: 'red' | 'blue' | 'yellow' | 'green'; w?: number; h?: number; title?: string; onClick?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const hex = CARDS.neon[suit]
  useEffect(() => {
    if (ref.current) paintLetterBox(ref.current, hex, w, h, getComputedStyle(document.body).fontFamily || 'monospace', suit.length * 7 + 3)
  }, [hex, w, h, suit])
  return (
    <button className="color-btn" title={title} onClick={onClick} style={{ width: w, height: h }} data-suit={suit}>
      <canvas ref={ref} style={{ width: w, height: h }} />
    </button>
  )
}
