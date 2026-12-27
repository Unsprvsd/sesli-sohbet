// Runs in the Unsprvsd-Chat tab: passes messages between the app and the extension.
;(() => {
  const toPage = (m) => window.postMessage({ ...m, watchExt: 'app' }, location.origin)
  const toBack = (m) => {
    try {
      chrome.runtime.sendMessage({ ...m, from: 'app' }).catch(() => {})
    } catch {
      /* the extension was updated: this old copy is dead until the page reloads */
    }
  }
  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin || e.data?.watchExt !== 'ext') return
    if (e.data.k === 'hello') toPage({ k: 'here', version: chrome.runtime?.getManifest?.().version ?? '' })
    toBack(e.data)
  })
  chrome.runtime.onMessage.addListener((m) => {
    if (m.to === 'app') toPage(m)
  })
})()
