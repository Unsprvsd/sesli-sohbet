// ONE TAB PER NAME — on the same browser, a username can be logged in in one tab only.
// Uses the browser's Web Locks: the tab holds a lock for the name while it is logged
// in. The browser frees it by itself when the tab is closed, reloaded or crashes.
// Nothing goes over the network. (Other browsers / private windows are separate.)

let release: (() => void) | null = null

/** Free the name again (log out). */
export function releaseName() {
  release?.()
  release = null
}

/** Take the name for this tab. false = another tab is using it. */
export function claimName(name: string): Promise<boolean> {
  releaseName()
  // very old browsers have no locks: let them in
  if (!navigator.locks) return Promise.resolve(true)
  const key = `sesli-sohbet:user:${name.trim().toLowerCase()}`
  return new Promise((resolve) => {
    navigator.locks
      .request(key, { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve(false)
          return
        }
        resolve(true)
        // the lock is held until this promise ends
        return new Promise<void>((done) => {
          release = done
        })
      })
      .catch(() => resolve(true))
  })
}
