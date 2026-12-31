import { useEffect, useRef } from 'react'
import { SnapFinder } from './audio/snap'
import { openEar, type Ear } from './audio/snapListen'

type Options = {
  /** false = nothing listens: the ear's microphone is closed. Must be false while my mic is off by the button. */
  on: boolean
  deviceId: string
  /** how sure it must be (log-odds, 0 = 50 %) */
  need: number
  onSnap: () => void
  /** the microphone could not be opened, or went away */
  onFail: () => void
}

/** Listens for a finger snap (src/audio/snap.ts), only on this PC. */
export function useSnap({ on, deviceId, need, onSnap, onFail }: Options) {
  const finder = useRef<SnapFinder | null>(null)
  finder.current ??= new SnapFinder()
  finder.current.need = need
  const calls = useRef({ onSnap, onFail })
  calls.current = { onSnap, onFail }

  useEffect(() => {
    if (!on) return
    let gone = false
    let ear: Ear | null = null
    const fail = () => !gone && calls.current.onFail()
    openEar(deviceId, finder.current!, () => !gone && calls.current.onSnap())
      .then((e) => {
        if (gone) return e.close() // turned off while it was opening
        ear = e
        e.stream.getAudioTracks()[0]?.addEventListener('ended', fail) // unplugged (not fired by our own stop)
      })
      .catch(fail)
    return () => {
      gone = true
      ear?.close()
    }
  }, [on, deviceId])
}
