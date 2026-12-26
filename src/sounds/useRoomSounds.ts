import { useEffect, useRef } from 'react'
import { Newcomers, type Person } from './newcomers'
import { playSound } from './play'

type Args = {
  myRoom: string | null
  /** my voice link is up */
  ready: boolean
  users: (Person & { self?: boolean })[]
  deafened: boolean
  volume: number
}

/** Join / leave sounds: for me when I go in or out, and for everyone who comes into or leaves my voice room. */
export function useRoomSounds({ myRoom, ready, users, deafened, volume }: Args) {
  const loud = useRef(0)
  loud.current = deafened ? 0 : volume

  const newcomers = useRef(new Newcomers())
  useEffect(() => {
    const look = () => {
      const { came, left } = newcomers.current.update(myRoom, users.filter((u) => !u.self), performance.now())
      if (came) void playSound('join', loud.current)
      else if (left) void playSound('leave', loud.current)
    }
    look()
    if (!myRoom) return
    // someone whose connection was lost counts as gone after a while, without any new message
    const timer = window.setInterval(look, 2000)
    return () => window.clearInterval(timer)
  }, [myRoom, users])

  // `ready` also comes again after a reconnect: only the first time in a room counts.
  // Changing rooms = only the join sound of the new one.
  const entered = useRef<string | null>(null)
  useEffect(() => {
    if (!myRoom) {
      if (entered.current) void playSound('leave', loud.current)
      entered.current = null
    } else if (ready && entered.current !== myRoom) {
      entered.current = myRoom
      void playSound('join', loud.current)
    }
  }, [myRoom, ready])
}
