// The official YouTube player (IFrame Player API), loaded once from youtube.com.
// Only the few calls we use are typed here.

export type YTPlayer = {
  loadVideoById(o: { videoId: string; startSeconds?: number }): void
  playVideo(): void
  pauseVideo(): void
  seekTo(s: number, allowSeekAhead: boolean): void
  getCurrentTime(): number
  getPlayerState(): number
  getDuration(): number
  setPlaybackRate(r: number): void
  getVideoData?(): { title?: string }
  setVolume(v: number): void
  mute(): void
  unMute(): void
  destroy(): void
}

type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      width: number
      height: number
      videoId: string
      playerVars: Record<string, number | string>
      events: {
        onReady?: () => void
        onError?: (e: { data: number }) => void
        onStateChange?: (e: { data: number }) => void
      }
    },
  ) => YTPlayer
}

declare global {
  interface Window {
    YT?: YTNamespace
    onYouTubeIframeAPIReady?: () => void
  }
}

let loading: Promise<YTNamespace> | null = null

/** Load the YouTube player script (once). */
export function loadYouTube(): Promise<YTNamespace> {
  if (!loading)
    loading = new Promise((resolve, reject) => {
      if (window.YT?.Player) return resolve(window.YT)
      const before = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => {
        before?.()
        if (window.YT) resolve(window.YT)
      }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      s.onerror = () => {
        loading = null
        reject(new Error('could not load the YouTube player'))
      }
      document.head.appendChild(s)
    })
  return loading
}

/** player states */
export const YT_PLAYING = 1
export const YT_PAUSED = 2
