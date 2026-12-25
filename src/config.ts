// Unique name for our app on the public signaling network.
// Everyone must use the same value to find each other.
// Rooms and text channels are no longer fixed here: each server's admin
// manages them (see server.ts).
export const APP_ID = 'sesli-sohbet-p2p-7f3k9q2x'

// How many public meeting points (relays) we use at the same time. The first 5 are the ones
// older versions of the app use too, so everybody still finds everybody.
export const RELAYS = { redundancy: 8 }
