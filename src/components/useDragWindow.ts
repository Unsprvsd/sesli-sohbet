// A small window that can be pulled around by its head. The place is remembered in this browser
// as a part of the free space (0..1), so it stays on the screen when the page gets another size.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { useSetting } from '../settings'

type Place = { x: number; y: number }
/** always this far from the edges (px) */
const EDGE = 8
const part = (v: number) => Math.min(1, Math.max(0, v))

/** `on` = it is a small window now. null = nobody moved it yet: the CSS place counts. */
export function useDragWindow(box: RefObject<HTMLElement | null>, key: string, on: boolean) {
  const [saved, setSaved] = useSetting<Place | null>(key, null)
  const [pulling, setPulling] = useState<Place | null>(null)
  const grab = useRef<{ dx: number; dy: number; at: Place | null } | null>(null)
  const place = pulling ?? saved

  const free = useCallback(() => {
    const r = box.current!.getBoundingClientRect()
    return { w: Math.max(1, window.innerWidth - r.width - EDGE * 2), h: Math.max(1, window.innerHeight - r.height - EDGE * 2) }
  }, [box])

  // straight onto the element: its size is only known after it is drawn
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const put = () => {
      if (!on || !place) {
        el.style.left = el.style.top = el.style.bottom = ''
        return
      }
      const f = free()
      el.style.left = `${EDGE + part(place.x) * f.w}px`
      el.style.top = `${EDGE + part(place.y) * f.h}px`
      el.style.bottom = 'auto'
    }
    put()
    window.addEventListener('resize', put)
    const ro = new ResizeObserver(put) // hidden / shown, or the video told its size
    ro.observe(el)
    return () => {
      window.removeEventListener('resize', put)
      ro.disconnect()
    }
  }, [box, on, place, free])

  // made big while it is pulled
  useEffect(() => {
    if (on) return
    grab.current = null
    setPulling(null)
  }, [on])

  const drop = () => {
    if (grab.current?.at) setSaved(grab.current.at)
    grab.current = null
    setPulling(null)
  }
  return {
    pulling: !!pulling,
    /** somebody moved it: it no longer stands in its usual place */
    moved: on && !!place,
    head: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        // (the buttons in the head stay buttons)
        if (!on || e.button !== 0 || (e.target as HTMLElement).closest('button')) return
        const r = box.current!.getBoundingClientRect()
        grab.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, at: null }
        e.currentTarget.setPointerCapture(e.pointerId)
        e.preventDefault()
      },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const g = grab.current
        if (!g) return
        const f = free()
        g.at = { x: part((e.clientX - g.dx - EDGE) / f.w), y: part((e.clientY - g.dy - EDGE) / f.h) }
        setPulling(g.at)
      },
      onPointerUp: drop,
      onPointerCancel: drop,
    },
  }
}
