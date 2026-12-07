// YOUTUBE SEARCH without a server of our own: free public mirror servers of YouTube
// (Invidious / Piped, run by volunteers). They come and go, so we try them in order and
// remember the one that worked last. Checked 2026-12-07: these 3 answered and allow
// browser requests (CORS). If all fail one day: find new ones at
// https://api.invidious.io (cors + api = true) or the Piped instance list, and update SOURCES.

export type Song = {
  /** YouTube video id (11 letters) */
  id: string
  title: string
  author: string
  /** length in seconds */
  secs: number
}

type Source = { kind: 'invidious' | 'piped'; base: string }

const SOURCES: Source[] = [
  { kind: 'invidious', base: 'https://yt.chocolatemoo53.com' },
  { kind: 'piped', base: 'https://api.piped.private.coffee' },
  { kind: 'piped', base: 'https://pipedapi.ducks.party' },
]

const TIMEOUT_MS = 7000
const MAX_RESULTS = 10
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

let preferred = 0

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '')

function parse(kind: Source['kind'], data: unknown): Song[] {
  const out: Song[] = []
  if (kind === 'invidious' && Array.isArray(data)) {
    for (const x of data as Record<string, unknown>[]) {
      if (x?.type !== 'video' || x.liveNow) continue
      out.push({ id: clip(x.videoId, 11), title: clip(x.title, 200), author: clip(x.author, 100), secs: Number(x.lengthSeconds) || 0 })
    }
  } else if (kind === 'piped' && data && typeof data === 'object') {
    for (const x of ((data as { items?: unknown[] }).items ?? []) as Record<string, unknown>[]) {
      if (x?.type !== 'stream' || x.isShort) continue
      const id = /[?&]v=([A-Za-z0-9_-]{11})/.exec(String(x.url ?? ''))?.[1] ?? ''
      out.push({ id, title: clip(x.title, 200), author: clip(x.uploaderName, 100), secs: Number(x.duration) || 0 })
    }
  }
  // no live streams (they have no length, so they can't be kept in step)
  return out.filter((s) => VIDEO_ID.test(s.id) && s.title && s.secs > 0).slice(0, MAX_RESULTS)
}

async function ask(src: Source, q: string): Promise<Song[]> {
  const url =
    src.kind === 'invidious'
      ? `${src.base}/api/v1/search?q=${encodeURIComponent(q)}&type=video`
      : `${src.base}/search?q=${encodeURIComponent(q)}&filter=videos`
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    const r = await fetch(url, { signal: ctl.signal })
    if (!r.ok) throw new Error(String(r.status))
    return parse(src.kind, await r.json())
  } finally {
    clearTimeout(timer)
  }
}

/** Search YouTube for songs. Throws when no mirror server answered. */
export async function searchYouTube(q: string): Promise<Song[]> {
  const query = q.trim().slice(0, 200)
  if (!query) return []
  for (let k = 0; k < SOURCES.length; k++) {
    const i = (preferred + k) % SOURCES.length
    try {
      const songs = await ask(SOURCES[i], query)
      preferred = i
      return songs
    } catch {
      /* this mirror is down or slow: try the next */
    }
  }
  throw new Error('search servers are not answering, try again later')
}

/** 242 -> "4:02" */
export const clock = (secs: number) => {
  const s = Math.max(0, Math.floor(secs))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(r).padStart(2, '0')
}

/** The video id from a pasted YouTube link (youtube.com/watch?v=, youtu.be/, music.youtube.com,
 *  /shorts/, /embed/, /live/), or null when the text is not a YouTube link. */
export function videoIdFromLink(text: string): string | null {
  const t = text.trim()
  if (!/^(https?:\/\/)?([\w-]+\.)*(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(t)) return null
  const m =
    /[?&]v=([A-Za-z0-9_-]{11})/.exec(t) ??
    /youtu\.be\/([A-Za-z0-9_-]{11})/i.exec(t) ??
    /\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{11})/i.exec(t)
  return m ? m[1] : null
}

/** A song by its video id (name + length come from a search for the id on the mirrors). */
export async function songById(id: string): Promise<Song | null> {
  const found = await searchYouTube(id)
  return found.find((s) => s.id === id) ?? null
}
