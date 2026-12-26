import { useEffect, useRef } from 'react'
import { playSound } from './play'

type Args = {
  messages: { id: string; room: string; name: string; ts: number }[]
  me: string
  /** messages older than my login = history, silent */
  loginTime: number
  /** text channels that exist */
  rooms: string[]
  /** the channel that is open on my screen, null = chat closed */
  reading: string | null
  deafened: boolean
  volume: number
}

/** The typing sound for a new message from someone else, unless I am looking at that channel right now. */
export function useMessageSound(p: Args) {
  const live = useRef(p)
  live.current = p
  const known = useRef(new Set<string>())
  const { messages } = p
  useEffect(() => {
    const { me, loginTime, rooms, reading, deafened, volume } = live.current
    const looking = document.visibilityState === 'visible' && document.hasFocus()
    let ring = false
    for (const m of messages) {
      if (known.current.has(m.id)) continue
      known.current.add(m.id)
      if (m.name === me || m.ts <= loginTime || !rooms.includes(m.room)) continue
      if (looking && reading === m.room) continue
      ring = true
    }
    if (ring && !deafened) void playSound('message', volume)
  }, [messages])
}
