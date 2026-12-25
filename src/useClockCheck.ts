// Is this PC's clock right? The meeting points (relays) do not accept messages from a clock that
// is far off, so the person finds nobody and does not know why. The website itself tells the
// right time with every answer (the "Date" line), so no other service is needed.

import { useEffect, useState } from 'react'

/** smaller differences do no harm */
const WRONG_MS = 45_000

/** '' = the clock is fine (or could not be checked), else what to do */
export function useClockCheck(): string {
  const [off, setOff] = useState(0)
  useEffect(() => {
    let stop = false
    const check = async () => {
      try {
        const before = Date.now()
        const r = await fetch(`${location.pathname}?clock=${before}`, { method: 'HEAD', cache: 'no-store' })
        const now = Date.now(), right = Date.parse(r.headers.get('date') ?? '')
        // (a very slow answer says nothing; the line has whole seconds)
        if (!stop && Number.isFinite(right) && now - before < 10_000) setOff((before + now) / 2 - right - 500)
      } catch {
        /* offline: the next check */
      }
    }
    void check()
    const t = window.setInterval(check, 5 * 60_000)
    const back = () => {
      if (!document.hidden) void check()
    }
    document.addEventListener('visibilitychange', back)
    return () => {
      stop = true
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', back)
    }
  }, [])
  if (Math.abs(off) < WRONG_MS) return ''
  const min = Math.abs(off) / 60_000
  const much = min < 1.5 ? `${Math.round(Math.abs(off) / 1000)} seconds` : min < 90 ? `${Math.round(min)} minutes` : `${Math.round(min / 60)} hours`
  return `Your PC's clock is ${much} ${off > 0 ? 'fast' : 'slow'}: others may not find you. Windows: Settings > Time & language > Date & time > Sync now, then reload this page.`
}
