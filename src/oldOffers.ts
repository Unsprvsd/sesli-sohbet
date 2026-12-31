// OLD CONNECTION OFFERS ARE THROWN AWAY.
//
// People find each other over public relays (config.ts). A relay keeps the messages of the last
// minute and hands them out again to whoever subscribes. Someone who left a voice room and came
// back got an offer that was made while they were away, answered it, and then ignored every new
// one for 23 s, because the other side had given that offer up long ago (measured 2026-12-31,
// vault/Bugs/Leaving a voice room and coming back is slow).
//
// So: between our subscription ("REQ") and the relay's "that was all I kept" ("EOSE"), offers are
// not passed on. No clock is used: friends' PC clocks differ. Everything else goes through, and an
// offer that was new after all is sent again by the library 2 s later.

import { RELAYS } from './config'

/** a relay that never says EOSE: after this long everything counts as new */
const STORED_MS = 3000

export function dropOldOffers() {
  const Plain = globalThis.WebSocket
  if (!Plain || (Plain as { dropsOldOffers?: boolean }).dropsOldOffers) return
  const ours = new Set(RELAYS.urls.map((u) => new URL(u).host))

  globalThis.WebSocket = class extends Plain {
    static dropsOldOffers = true
    /** subscriptions that still get kept messages → until when at most */
    private kept = new Map<string, number>()

    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols)
      if (!ours.has(new URL(this.url).host)) return
      // (added before the library sets its `onmessage`, so this one runs first)
      this.addEventListener('message', (e) => {
        if (this.kept.size && this.isOldOffer(e.data)) e.stopImmediatePropagation()
      })
    }

    send(data: Parameters<WebSocket['send']>[0]) {
      if (typeof data === 'string' && data.startsWith('["REQ"')) {
        try {
          this.kept.set(JSON.parse(data)[1], performance.now() + STORED_MS)
        } catch {
          /* not for us */
        }
      }
      super.send(data)
    }

    private isOldOffer(data: unknown): boolean {
      if (typeof data !== 'string') return false
      try {
        const [type, sub, event] = JSON.parse(data)
        const until = this.kept.get(sub)
        if (until === undefined) return false
        if (type === 'EOSE' || performance.now() > until) {
          this.kept.delete(sub)
          return false
        }
        return type === 'EVENT' && typeof event?.content === 'string' && 'offer' in JSON.parse(event.content)
      } catch {
        return false
      }
    }
  }
}
