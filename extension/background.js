// The middle man. One party per app tab: { tab: the film's tab, frame: where the video is }.
// Only the film's own tab gets our code; other tabs are never touched.
const parties = new Map() // app tab id -> { tab, frame }
const best = new Map() // app tab id -> { frame, score, at } (memory only)
let lastApp = null // the app tab that is in a voice room (used by the toolbar button)

// the browser puts this script to sleep now and then: remember the tabs
const loaded = chrome.storage.session.get(['parties', 'lastApp']).then((s) => {
  for (const [id, p] of s.parties ?? []) parties.set(id, p)
  lastApp = s.lastApp ?? null
})
const save = () => chrome.storage.session.set({ parties: [...parties], lastApp })

const appOf = (tab) => [...parties].find(([, p]) => p.tab === tab)?.[0] ?? null
const toApp = (app, m) => chrome.tabs.sendMessage(app, { ...m, to: 'app' }).catch(() => {})
const toFrame = (p, m) => chrome.tabs.sendMessage(p.tab, { ...m, to: 'player' }, { frameId: p.frame }).catch(() => {})
const webLink = (url) => typeof url === 'string' && /^https?:\/\//i.test(url)
const badge = (tab, text) => chrome.action.setBadgeText({ tabId: tab, text }).catch(() => {})

async function inject(tab, frameIds) {
  const target = frameIds ? { tabId: tab, frameIds } : { tabId: tab, allFrames: true }
  await chrome.scripting.executeScript({ target, files: ['player.js'] }).catch(() => {})
  const url = (await chrome.tabs.get(tab).catch(() => null))?.url ?? ''
  if (/^https:\/\/([^/]+\.)?netflix\.com\//.test(url)) {
    await chrome.scripting.executeScript({ target, files: ['netflix.js'], world: 'MAIN' }).catch(() => {})
  }
  badge(tab, 'ON')
}

async function attach(app, tab) {
  const old = parties.get(app)
  if (old && old.tab !== tab) release(old)
  parties.set(app, { tab, frame: null })
  best.delete(app)
  await save()
}
function release(p) {
  if (p.frame !== null) toFrame(p, { k: 'bye' })
  badge(p.tab, '')
}
async function detach(app) {
  const p = parties.get(app)
  if (!p) return
  release(p)
  parties.delete(app)
  best.delete(app)
  await save()
  toApp(app, { k: 'gone' })
}

chrome.runtime.onMessage.addListener((m, sender) => {
  if (sender.id !== chrome.runtime.id || !sender.tab) return
  loaded.then(() => (m.from === 'app' ? fromApp(m, sender.tab.id) : fromPlayer(m, sender)))
})

async function fromApp(m, app) {
  const p = parties.get(app)
  if (m.k === 'hello') {
    if (m.inRoom) lastApp = app
    else if (lastApp === app) lastApp = null
    await save()
    if (!p) toApp(app, { k: 'gone' })
  } else if (m.k === 'open' && webLink(m.url)) {
    if (p) {
      // the film's tab is there: use it again
      const tab = await chrome.tabs.update(p.tab, { url: m.url, active: true }).catch(() => null)
      if (tab) {
        p.frame = null
        p.fresh = false // the old page may still talk: do not listen until the new one is there
        best.delete(app)
        return save()
      }
    }
    const tab = await chrome.tabs.create({ url: 'about:blank', active: true })
    await attach(app, tab.id) // first remember it, then load: no frame is missed
    await chrome.tabs.update(tab.id, { url: m.url })
  } else if (m.k === 'show' && p) chrome.tabs.update(p.tab, { active: true }).catch(() => {})
  else if (m.k === 'leave') await detach(app)
  else if (m.k === 'want' && p && p.frame !== null) toFrame(p, { k: 'want', want: m.want })
}

function fromPlayer(m, sender) {
  const app = appOf(sender.tab.id)
  if (app === null) return
  const p = parties.get(app)
  const frame = sender.frameId
  if (p.fresh === false) return
  if (m.k === 'video') {
    // a page can hold several videos (ads, previews) in several frames: the biggest long one wins
    const b = best.get(app)
    const now = Date.now()
    if (p.frame !== frame && (p.frame === null || !b || now - b.at > 4000 || m.score > b.score * 1.3)) {
      if (p.frame !== null) toFrame(p, { k: 'bye' })
      p.frame = frame
      save()
    }
    if (p.frame === frame) {
      best.set(app, { frame, score: m.score, at: now })
      toApp(app, { k: 'video', h: m.h, v: m.v, t: m.t, dur: m.dur })
    }
  } else if (m.k === 'act' && p.frame === frame) toApp(app, { k: 'act', act: m.act })
}

// the film's page (or a player inside it) loaded: put our code in
chrome.webNavigation.onDOMContentLoaded.addListener(async (d) => {
  await loaded
  const app = appOf(d.tabId)
  if (app === null || !webLink(d.url)) return
  const p = parties.get(app)
  if (d.frameId === 0) p.fresh = true
  if (d.frameId === 0 || d.frameId === p.frame) {
    p.frame = null
    best.delete(app)
    save()
    toApp(app, { k: 'loading' })
  }
  inject(d.tabId, [d.frameId])
})
chrome.tabs.onRemoved.addListener(async (tab) => {
  await loaded
  if (lastApp === tab) lastApp = null
  if (parties.has(tab)) await detach(tab)
  const app = appOf(tab)
  if (app !== null) {
    parties.delete(app)
    best.delete(app)
    toApp(app, { k: 'gone' })
  }
  save()
})

// toolbar button: watch THIS page with my voice room (again = stop following)
chrome.action.onClicked.addListener(async (tab) => {
  await loaded
  if (!webLink(tab.url)) return
  const mine = appOf(tab.id)
  const app = mine ?? lastApp
  const alive = app !== null && (await chrome.tabs.get(app).catch(() => null))
  if (!alive || app === tab.id) {
    badge(tab.id, '?')
    chrome.action.setTitle({ tabId: tab.id, title: 'First join a voice room in Unsprvsd-Chat' }).catch(() => {})
    return
  }
  if (mine === null) {
    await attach(app, tab.id)
    await inject(tab.id)
  }
  // the app decides: a new link = watch it together, the same link again = leave
  toApp(app, { k: 'share', url: tab.url, title: tab.title ?? '', again: mine !== null })
})
