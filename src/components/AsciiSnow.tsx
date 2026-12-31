import { useEffect, useRef } from 'react'
import { startSnow, type Ledge } from '../ascii/scenes/snow'

/** December, January, February */
export const isWinter = (month = new Date().getMonth()) => month === 11 || month < 2

/** the lines snow lies on: over my name, the chat, "$ spend", the bar of a game / environment, an open list */
const LEDGES = ['.sidebar-foot', '.drawer', '.shop-btn', '.env-bar', '.game-picker']
const ledges = (): Ledge[] =>
  LEDGES.flatMap((s) => {
    const r = document.querySelector(s)?.getBoundingClientRect()
    return r && r.width > 0 ? [{ x: r.left, y: r.top, w: r.width }] : []
  })

/** Snow behind the server screen (settings: src/ascii/scenes/snow.ts, studio "snow"). */
export default function AsciiSnow() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!ref.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    return startSnow(ref.current, ledges, true)
  }, [])
  return <canvas ref={ref} className="ascii-stream" aria-hidden="true" />
}
