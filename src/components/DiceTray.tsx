import { useEffect, useRef } from 'react'
import { DiceTable } from '../ascii/scenes/dice'
import type { Throw } from '../dice/physics'

type Props = {
  count: number
  /** the newest throw + its number; a new number = the dice fly */
  last: Throw | null
  throwNo: number
  /** ms since that throw (an old one is only laid down) */
  age: number
  /** I may take the dice now */
  mine: boolean
  /** the frame shines in this colour while I may throw */
  lit?: string
  /** somebody else shakes them now */
  shaking: boolean
  onHold: (on: boolean) => void
  /** I let go; the numbers come back as `last` */
  onThrow: (how: Omit<Throw, 'seed' | 'values'>) => void
  /** the dice of throw number n stopped */
  onRest: (throwNo: number) => void
  /** no sound (I am deafened) */
  quiet: boolean
}

/** The dice tray (src/ascii/scenes/dice.ts) as a component: hold + shake + let go. */
export default function DiceTray(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const table = useRef<DiceTable | null>(null)
  const live = useRef(props)
  live.current = props
  const shown = useRef(0)
  /** I have the dice in my hand / let go and wait for the numbers */
  const held = useRef(false)
  const letGoAt = useRef(0)
  const { count, last, throwNo, mine, shaking } = props

  useEffect(() => {
    const c = ref.current!
    const t = new DiceTable(c)
    t.lay(live.current.count)
    t.onRest = () => live.current.onRest(shown.current)
    table.current = t
    const ro = new ResizeObserver(() => t.resize())
    ro.observe(c)
    t.resize()
    let raf = 0, prev = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      // no answer from the table's host: put the dice back, try again
      if (letGoAt.current && now - letGoAt.current > 4000) {
        letGoAt.current = 0
        t.drop()
        live.current.onHold(false)
      }
      t.lit = (live.current.mine && live.current.lit) || null
      t.sound.quiet = live.current.quiet
      t.step(Math.min(0.05, (now - prev) / 1000))
      prev = now
      t.draw()
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      t.sound.close()
      table.current = null
    }
  }, [])

  // a new throw: let the dice fly (or just lie there, if it is an old one)
  useEffect(() => {
    const t = table.current
    if (!t || throwNo === shown.current) return
    shown.current = throwNo
    held.current = false
    letGoAt.current = 0
    if (!last) t.lay(count)
    else if (live.current.age > 1500) {
      t.settle(last)
      live.current.onRest(throwNo)
    } else t.play(last)
  }, [throwNo, last, count])

  // someone else shakes: the dice rattle in the middle of the tray
  useEffect(() => {
    const t = table.current
    if (!t || !shaking) return
    t.grab(t.W * 0.5, t.H * 0.55, count)
    const timer = window.setInterval(() => t.move(t.W * (0.42 + Math.random() * 0.16), t.H * (0.48 + Math.random() * 0.14)), 130)
    return () => {
      window.clearInterval(timer)
      // a throw came with the same news: they fly out of the hand, not from the table
      if (!held.current && live.current.throwNo === shown.current) t.drop()
    }
  }, [shaking, count])

  // my time ran out while I was holding them
  useEffect(() => {
    if (mine || !held.current) return
    held.current = false
    letGoAt.current = 0
    table.current?.drop()
  }, [mine])

  const at = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const release = () => {
    if (!held.current || letGoAt.current) return
    const how = table.current?.letGo()
    if (!how) return
    letGoAt.current = performance.now()
    props.onThrow(how)
  }
  const take = (x: number, y: number) => {
    const t = table.current
    if (!t || !mine || held.current || t.rolling) return
    t.grab(x, y, count)
    held.current = true
    props.onHold(true)
  }

  return (
    <canvas
      ref={ref}
      className={`dice-tray ${mine ? 'mine' : ''}`}
      tabIndex={mine ? 0 : -1}
      role="button"
      aria-label={mine ? 'dice tray: hold and shake, let go to throw' : 'dice tray'}
      onPointerDown={(e) => {
        if (e.button) return
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          /* pointer already gone */
        }
        take(...at(e))
      }}
      onPointerMove={(e) => {
        if (held.current && !letGoAt.current) table.current?.move(...at(e))
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onKeyDown={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return
        e.preventDefault()
        const t = table.current
        if (t && !e.repeat) take(t.W / 2, t.H * 0.6)
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') release()
      }}
    />
  )
}
