import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { DECK, DeckPainter, type DeckFace } from '../ascii/scenes/deck'

const SUIT_SIGN = { spades: '♠', hearts: '♥', diamonds: '♦', clubs: '♣' } as const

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
  /** a SMALL card: the letter picture is too fine to read when shrunk, so a sharp rank + suit
   *  sign is drawn on top at the real size (the letters behind are dimmed) */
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
      // small face-up card, in the deck's neon look: a thin outline in the suit colour, an empty
      // black inside, a crisp rank (top left) and suit sign (lower right), everything softly glowing
      // the deck's own red / white, unfaded: the small sign needs the full brightness to read
      const col = face.suit === 'hearts' || face.suit === 'diamonds' ? DECK.red : DECK.white
      const font = getComputedStyle(document.body).fontFamily || 'monospace'
      const x = PAD + 0.5, y = PAD + 0.5, cw = w - 1, ch = h - 1, r = Math.max(2, w * 0.07)
      g.beginPath()
      g.roundRect(x, y, cw, ch, r)
      g.fillStyle = '#000'
      g.fill()
      g.shadowColor = col
      g.shadowBlur = 6
      g.strokeStyle = col
      g.lineWidth = 1
      g.stroke()
      g.fillStyle = col
      g.shadowBlur = 5
      g.textBaseline = 'top'
      g.textAlign = 'left'
      g.font = `700 ${Math.round(h * 0.34)}px ${font}`
      g.fillText(face.rank, PAD + w * 0.12, PAD + h * 0.08)
      g.textBaseline = 'alphabetic'
      g.textAlign = 'right'
      g.font = `${Math.round(h * 0.46)}px ${font}`
      g.fillText(SUIT_SIGN[face.suit], PAD + w * 0.9, PAD + h * 0.9)
      g.shadowBlur = 0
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
