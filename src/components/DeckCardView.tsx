import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { DeckPainter, deckColor, type DeckFace } from '../ascii/scenes/deck'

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
    getPainter().draw(g, face, PAD, PAD, w / p.w)
    if (sharp && face.rank !== 'back' && face.rank !== 'joker') {
      // dim the letters, then a crisp rank (top left) and a big suit sign (lower right)
      g.globalCompositeOperation = 'source-over'
      g.globalAlpha = 1
      g.fillStyle = 'rgba(0, 0, 0, 0.62)'
      g.fillRect(PAD + 2, PAD + 2, w - 4, h - 4)
      const col = deckColor(face)
      const font = getComputedStyle(document.body).fontFamily || 'monospace'
      g.fillStyle = col
      g.textBaseline = 'top'
      g.textAlign = 'left'
      g.font = `700 ${Math.round(h * 0.34)}px ${font}`
      g.fillText(face.rank, PAD + w * 0.1, PAD + h * 0.07)
      g.textBaseline = 'alphabetic'
      g.textAlign = 'right'
      g.font = `${Math.round(h * 0.46)}px ${font}`
      g.fillText(SUIT_SIGN[face.suit], PAD + w * 0.92, PAD + h * 0.9)
    }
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
