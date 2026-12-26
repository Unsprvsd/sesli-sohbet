// The direct connection between two people, with one repair.
//
// A connection can open in the same moment as the other side's answer is put in place. The library
// then checks who is there while the browser still says "remoteDescription: null", takes it for a
// stranger ("DTLS fingerprint missing") and closes a good connection. After that the two did not
// see each other for about 25 s (measured 2026-12-26, vault/Bugs).
// So: the answer counts as known from the moment we hand it to the browser. The check itself stays
// as strict as before: the browser only connects to somebody with exactly this fingerprint.
export class SteadyPC extends RTCPeerConnection {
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
