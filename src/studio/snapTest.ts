// Dev page snap-test.html: teach my snap, measure how often it is right / wrong.
import { micErrorText } from '../audio/mic'
import { SnapFinder, type Picture } from '../audio/snap'
import { openHeardMic, type HeardMic } from '../audio/snapListen'
import { SnapMic } from '../audio/snapMic'
import { playSound } from '../sounds/play'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const SAVE = 'snap-test:taught'
type Kind = 'mine' | 'keys' | 'talk'
type Test = 'snap' | 'keys' | 'talk'
const MOST = { mine: 10, keys: 80, talk: 80 }

let taught: Record<Kind, Picture[]> = { mine: [], keys: [], talk: [] }
try {
  taught = { ...taught, ...JSON.parse(localStorage.getItem(SAVE) ?? '{}') }
} catch { /* start empty */ }

const finder = new SnapFinder()
let mic: HeardMic | null = null
let teaching: Kind | null = null
let testing: Test | null = null
let hits = 0
let timer = 0
let call: { close: () => void; level: () => number } | null = null
let pc: { close: () => void; level: () => number } | null = null

const snapMic = new SnapMic(
  async (onSnap) => {
    const m = await openHeardMic($<HTMLSelectElement>('device').value, finder, () => {
      if (teaching) return // the examples must not switch the mic
      onSnap()
    })
    mic = m
    pc = meter(m.raw)
    call = await fakeCall(m.stream).catch(() => null)
    listMics()
    return {
      send: m.send,
      strict: m.strict,
      close: () => {
        m.close()
        call?.close()
        pc?.close()
        call = pc = null
      },
    }
  },
  (state, by) => {
    if (by === 'snap') {
      hits++
      playSound(state === 'live' ? 'mic-on' : 'mic-off', 1).catch(() => {})
    }
    if (state === 'off') stopRun()
    log(`${state}  (${by})`)
    show()
  },
)

finder.onKnock = (k) => {
  if (teaching) {
    const list = taught[teaching]
    if (list.length < MOST[teaching]) list.push(k.picture)
    if (teaching === 'mine' && list.length >= MOST.mine) stopRun()
    show()
  } else if (k.mine) log(`snap    ${k.far.toFixed(1)} < ${k.limit.toFixed(1)}   other ${k.farOther.toFixed(1)}`)
}

function use() {
  finder.taught = { mine: taught.mine, other: [...taught.keys, ...taught.talk] }
}

function stopRun() {
  window.clearInterval(timer)
  if (teaching) {
    localStorage.setItem(SAVE, JSON.stringify(taught))
    use()
  }
  if (testing) $(`r-${testing}`).textContent = result()
  teaching = testing = null
  finder.clear()
  show()
}

const result = () => (testing === 'snap' ? `${hits} / 10` : `${hits} wrong`)

function run(seconds: number, tick: () => void) {
  finder.clear()
  let left = seconds
  timer = window.setInterval(() => {
    if (--left <= 0) stopRun()
    else tick()
  }, 1000)
  tick()
}

document.querySelectorAll<HTMLButtonElement>('[data-teach]').forEach((b) => {
  b.onclick = () => {
    const kind = b.dataset.teach as Kind
    if (teaching === kind) return stopRun()
    stopRun()
    teaching = kind
    taught[kind] = []
    run(kind === 'mine' ? 40 : 15, show)
    show()
  }
})
document.querySelectorAll<HTMLButtonElement>('[data-test]').forEach((b) => {
  b.onclick = () => {
    const kind = b.dataset.test as Test
    if (testing === kind) return stopRun()
    stopRun()
    testing = kind
    hits = 0
    run(kind === 'snap' ? 60 : 30, show)
    show()
  }
})
$('forget').onclick = () => {
  stopRun()
  taught = { mine: [], keys: [], talk: [] }
  localStorage.removeItem(SAVE)
  use()
  show()
}
$('press').onclick = () => {
  $('error').textContent = ''
  snapMic.press().catch((e) => ($('error').textContent = e instanceof DOMException ? micErrorText(e) : String(e.message ?? e)))
}
$('device').onchange = () => snapMic.off()

function show() {
  const s = snapMic.state
  $('state').textContent = s
  $('state').dataset.s = s
  $('press').textContent = s === 'off' ? 'mic on' : 'mic off'
  for (const k of ['mine', 'keys', 'talk'] as const) $(`n-${k}`).textContent = taught[k].length ? `${taught[k].length} ✓` : '–'
  if (testing) $(`r-${testing}`).textContent = result()
  document.querySelectorAll<HTMLButtonElement>('[data-teach]').forEach((b) => {
    b.disabled = s === 'off'
    b.textContent = teaching === b.dataset.teach ? 'stop' : 'start'
  })
  document.querySelectorAll<HTMLButtonElement>('[data-test]').forEach((b) => {
    b.disabled = s === 'off' || taught.mine.length < 3
    b.textContent = testing === b.dataset.test ? 'stop' : 'start'
  })
}

function log(text: string) {
  const box = $('log')
  box.textContent = `${new Date().toLocaleTimeString()}  ${text}\n${box.textContent}`.slice(0, 4000)
}

async function listMics() {
  const box = $<HTMLSelectElement>('device')
  if (box.options.length > 1) return
  for (const d of await navigator.mediaDevices.enumerateDevices())
    if (d.kind === 'audioinput' && d.deviceId !== 'default') box.add(new Option(d.label || 'microphone', d.deviceId))
}

function meter(stream: MediaStream) {
  const ctx = new AudioContext()
  const a = ctx.createAnalyser()
  a.fftSize = 4096
  ctx.createMediaStreamSource(stream).connect(a)
  const x = new Float32Array(a.fftSize)
  return {
    close: () => void ctx.close().catch(() => {}),
    level: () => {
      a.getFloatTimeDomainData(x)
      return Math.max(...x.map(Math.abs))
    },
  }
}

/** a real call inside this page: what comes out at the other end is what friends would hear */
async function fakeCall(stream: MediaStream) {
  const a = new RTCPeerConnection()
  const b = new RTCPeerConnection()
  a.onicecandidate = (e) => b.addIceCandidate(e.candidate ?? undefined).catch(() => {})
  b.onicecandidate = (e) => a.addIceCandidate(e.candidate ?? undefined).catch(() => {})
  const got = new Promise<MediaStream>((ok) => (b.ontrack = (e) => ok(e.streams[0])))
  stream.getTracks().forEach((t) => a.addTrack(t, stream))
  await a.setLocalDescription()
  await b.setRemoteDescription(a.localDescription!)
  await b.setLocalDescription()
  await a.setRemoteDescription(b.localDescription!)
  const remote = await got
  // Chrome gives sound from a call to an AudioContext only when an element plays it too
  const el = new Audio()
  el.muted = true
  el.srcObject = remote
  el.play().catch(() => {})
  const m = meter(remote)
  return { level: m.level, close: () => { m.close(); a.close(); b.close(); el.srcObject = null } }
}

const bar = (id: string, v: number) => ($(id).style.width = `${Math.min(100, v > 0.0005 ? Math.max(3, (20 * Math.log10(v) + 66) * 1.6) : 0)}%`)
setInterval(() => {
  bar('friend', call?.level() ?? 0)
  bar('pc', pc?.level() ?? 0)
}, 80)

use()
show()

// for the automatic browser test
Object.assign(window, {
  __snap: {
    state: () => snapMic.state,
    press: () => snapMic.press(),
    friend: () => call?.level() ?? 0,
    track: () => mic?.raw.getAudioTracks()[0]?.readyState ?? 'none',
    heard: () => heard,
  },
})
let heard = 0 // blocks of sound that reached the finder
const feed = finder.feed.bind(finder)
finder.feed = (b) => {
  heard++
  feed(b)
}
