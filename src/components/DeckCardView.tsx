import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { DeckPainter, paintSmallDeckCard, type DeckFace } from '../ascii/scenes/deck'

/** One painter for the whole app: card pictures are cached in it. */
let painter: DeckPainter | null = null
const getPainter = () => {
  if (!painter) painter = new DeckPainter(getComputedStyle(document.body).fontFamily || 'monospace')
  painter.sync()
  return painter
}

/** room around the card for the glow (css px) */
const PAD = 6

type Props = {
  face: DeckFace
  /** 1 = real size (about 138 x 205 px) */
  scale?: number
  className?: string
  title?: string
  /** CSS custom properties etc. for the wrapper (used for the deal animation delay) */
  style?: CSSProperties
  /** a SMALL card: the letter picture is too fine to read when shrunk, so it is drawn at its
   *  real size instead: frame + number + one outlined suit sign, in the deck's colours */
  sharp?: boolean
}

/** A playing card (src/ascii/scenes/deck.ts) as a small canvas, with the line glow. */
export default function DeckCardView({ face, scale = 1, className = '', title, style, sharp = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const p = getPainter().picture(face)
  const w = Math.round(p.w * scale), h = Math.round(p.h * scale)

  // draw BEFORE the screen updates (layout effect), so a changed face never shows the old picture
  useLayoutEffect(() => {
    const c = ref.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    c.width = Math.round((w + PAD * 2) * dpr)
    c.height = Math.round((h + PAD * 2) * dpr)
    const g = c.getContext('2d')!
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, w + PAD * 2, h + PAD * 2)
    // shrinking a big picture a lot: the better (slower) smoothing keeps it from turning to noise
    g.imageSmoothingEnabled = true
    g.imageSmoothingQuality = 'high'
    if (sharp && face.rank !== 'back' && face.rank !== 'joker') {
      // small face-up card: drawn at its real size in the deck's own look (only the number + one
      // minimal suit sign), so it stays sharp — see paintSmallDeckCard in deck.ts
      paintSmallDeckCard(g, face, PAD, PAD, w, h, getComputedStyle(document.body).fontFamily || 'monospace')
    } else getPainter().draw(g, face, PAD, PAD, w / p.w)
  }, [p, w, h, face.suit, face.rank, sharp])

  return (
    <div className={`deck-card ${className}`} data-card={`${face.rank}:${face.suit}`} title={title} style={{ ...style, width: w, height: h }}>
      <canvas ref={ref} style={{ width: w + PAD * 2, height: h + PAD * 2, left: -PAD, top: -PAD }} />
    </div>
  )
}

/** size of a card on the screen at this scale (css px) */
export function deckCardSize(scale = 1) {
  const p = getPainter().picture({ suit: 'spades', rank: 'back' })
  return { w: Math.round(p.w * scale), h: Math.round(p.h * scale) }
}
