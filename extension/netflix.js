// Netflix breaks when its video is moved from outside, so we ask Netflix's own player to jump.
// Runs inside the Netflix page itself (that is the only place its player can be reached).
;(() => {
  if (window.__watchNetflix) return
  window.__watchNetflix = true
  document.addEventListener('unsprvsd-seek', (e) => {
    try {
      const api = window.netflix.appContext.state.playerApp.getAPI().videoPlayer
      const ids = api.getAllPlayerSessionIds()
      const id = ids.find((s) => String(s).startsWith('watch')) ?? ids[0]
      api.getVideoPlayerBySessionId(id).seek(Math.round(Number(e.detail)))
    } catch (err) {
      console.warn('[watch party] Netflix changed its player, jumping does not work', err)
    }
  })
})()
