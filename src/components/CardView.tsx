import { useEffect, useRef } from 'react'
import { CardPainter, type CardFace } from '../ascii/scenes/cards'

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

  useEffect(() => {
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
