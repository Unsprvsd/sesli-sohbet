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

/** The join sound: once for me when I am in, then for everyone who comes into my voice room. */
export function useRoomSounds({ myRoom, ready, users, deafened, volume }: Args) {
  const loud = useRef(0)
  loud.current = deafened ? 0 : volume

  const newcomers = useRef(new Newcomers())
  useEffect(() => {
    if (newcomers.current.update(myRoom, users.filter((u) => !u.self), performance.now())) {
      playSound('join', loud.current)
    }
  }, [myRoom, users])

  // `ready` also comes again after a reconnect: only the first time in a room counts
  const entered = useRef<string | null>(null)
  useEffect(() => {
    if (!myRoom) entered.current = null
    else if (ready && entered.current !== myRoom) {
      entered.current = myRoom
      playSound('join', loud.current)
    }
  }, [myRoom, ready])
}
