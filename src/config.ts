// Unique name for our app on the public signaling network.
// Everyone must use the same value to find each other.
// Rooms and text channels are no longer fixed here: each server's admin
// manages them (see server.ts).
export const APP_ID = 'sesli-sohbet-p2p-7f3k9q2x'

// The public meeting points (relays) where people find each other; all are used at the same time.
// Measured 2026-12-26: each passes messages on. The first 7 are the ones older versions of the app
// use too, so everybody still finds everybody (their 8th, relay.wavlake.com, refuses our messages).
export const RELAYS = {
  urls: [
    'wss://relay.minibolt.info',
    'wss://nostr.sathoarder.com',
    'wss://nostr.azzamo.net',
    'wss://relay.nostrhub.fr',
    'wss://no.str.cr',
    'wss://bucket.coracle.social',
    'wss://nostr.liberty.fans',
    'wss://relay.primal.net',
  ],
}
