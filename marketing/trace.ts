// TRACE for the "functions running" reels: the feed + scare scene writes down every real
// function call it sees (addPellet, puff, onAte, addWave, scare) with its values, plus a few
// live numbers each frame (distance mouth -> food, wave radius, ...). The code panels in
// vizPanels.ts read this to show what runs right now.

export type TEvent = { name: string; at: number; vals: Record<string, string> }

export type Live = {
  frame: number
  fish: number
  food: number // pellets in the water
  chasing: number // fish swimming to food
  fleeing: number // fish darting away from a wave
  d: number | null // closest mouth -> its food (px)
  reach: number // bite distance (px)
  speed: number // speed of that fish (px/s)
  who: string // that fish's kind
  goal: string // its food position
  waveAge: number | null // seconds since the last wave
  waveR: number // radius of the last wave (px)
  hit: number // fish the last wave reached
}

export const trace = {
  on: false,
  events: [] as TEvent[],
  live: { frame: 0, fish: 0, food: 0, chasing: 0, fleeing: 0, d: null, reach: 0, speed: 0, who: '', goal: '', waveAge: null, waveR: 0, hit: 0 } as Live,
}

/** a real function was called (time = the page clock, also the fake one while recording) */
export function emit(name: string, vals: Record<string, string> = {}) {
  if (!trace.on) return
  trace.events.push({ name, at: performance.now() / 1000, vals })
  if (trace.events.length > 120) trace.events.shift()
}

export function resetTrace() {
  trace.events.length = 0
}
