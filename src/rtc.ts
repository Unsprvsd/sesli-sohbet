// The direct connection between two people, with one repair.
//
// A connection can open in the same moment as the other side's answer is put in place. The library
// then checks who is there while the browser still says "remoteDescription: null", takes it for a
// stranger ("DTLS fingerprint missing") and closes a good connection. After that the two did not
// see each other for about 25 s (measured 2026-12-26, vault/Bugs).
// So: the answer counts as known from the moment we hand it to the browser. The check itself stays
// as strict as before: the browser only connects to somebody with exactly this fingerprint.
//
// It is also the place where my voice is let through or held back per person (kuki, voice.ts):
// one connection serves the lobby AND the voice room, whichever of them made it.

/** my microphone in the running voice room; closed = a new connection starts without my voice */
export const micGate: { track: MediaStreamTrack | null; closed: boolean } = { track: null, closed: false }
const micOf = new WeakMap<RTCPeerConnection, { sender: RTCRtpSender; track: MediaStreamTrack; on: boolean }>()
/** send my voice over this connection, or nothing at all (the data never leaves this PC) */
export function routeMic(pc: RTCPeerConnection, on: boolean) {
  const m = micOf.get(pc)
  if (!m || m.track !== micGate.track || m.on === on) return
  m.on = on
  m.sender.replaceTrack(on ? m.track : null).catch(() => (m.on = !on)) // (tried again a second later)
}

export class SteadyPC extends RTCPeerConnection {
  addTrack(track: MediaStreamTrack, ...streams: MediaStream[]): RTCRtpSender {
    const sender = super.addTrack(track, ...streams)
    if (track === micGate.track) {
      micOf.set(this, { sender, track, on: true })
      if (micGate.closed) routeMic(this, false) // before anything is sent; voice.ts opens it for the right person
    }
    return sender
  }

  private coming: RTCSessionDescription | null = null

  get remoteDescription() {
    return super.remoteDescription ?? this.coming
  }

  async setRemoteDescription(d: RTCSessionDescriptionInit) {
    if (d.type === 'answer') this.coming = new RTCSessionDescription(d)
    try {
      await super.setRemoteDescription(d)
    } finally {
      this.coming = null
    }
  }
}
