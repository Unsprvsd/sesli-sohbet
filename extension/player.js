// Runs in every frame of the film's tab: finds the video, keeps it at the shared place and
// tells the app when the user pauses, plays or jumps.
// The hard part is knowing WHO did it: we also press play / pause / jump, and so does the site.
//   - what we just asked for ourselves is expected and ignored
//   - nothing counts before the video was in step once (sites start or resume by themselves)
//   - a pause while the video has no data, without a click, is the site loading
;(() => {
  if (window.__watchPlayer) return
  window.__watchPlayer = true

  const TICK_MS = 250
  const JUMP_S = 1.5 // further off: jump
  const NEAR_S = 0.12 // closer than this is in step
  const SAME_DUR_S = 5
  const isNetflix = /(^|\.)netflix\.com$/.test(location.hostname)

  let video = null
  let want = null // { v, playing, hold, pos, dur, note } + at
  let settledAt = 0 // in step since (0 = not yet)
  let settled = false
  let blocked = false // the browser wants a click before it plays sound
  let asked = null // { paused, until } what we just asked the video to do
  let jump = null // { t, until } our own jump
  let userJump = false
  let judge = 0 // timer: look at what the user did
  let lastSent = 0
  let lastKey = ''
  let dead = false
  let toldUntil = 0 // we just told the app something: older answers are ignored until then

  const now = () => performance.now()
  const place = () => {
    if (!want) return 0
    const p = want.playing && !want.hold ? want.pos + (now() - want.at) / 1000 : want.pos
    return want.dur ? Math.min(p, want.dur) : p
  }
  const length = () => (video && Number.isFinite(video.duration) ? video.duration : 0)
  const sameVideo = () => !want?.dur || Math.abs(length() - want.dur) <= SAME_DUR_S
  const shouldPlay = () => !!want && want.playing && !want.hold
  const send = (m) => {
    try {
      chrome.runtime.sendMessage({ ...m, from: 'player' }).catch(() => {})
    } catch {
      dead = true // the extension was updated: this copy is dead
      clearInterval(timer)
      if (video) video.playbackRate = 1
    }
  }

  function score(v) {
    const r = v.getBoundingClientRect()
    const area = Math.max(0, r.width) * Math.max(0, r.height)
    if (area < 20000 || v.readyState === 0) return 0
    return area * (v.duration >= 60 ? 1 : 0.1) * (v.loop ? 0.1 : 1)
  }
  function allVideos(root = document, out = []) {
    out.push(...root.querySelectorAll('video'))
    return out
  }
  function pick() {
    let top = null
    let max = 0
    for (const v of allVideos()) {
      const s = score(v) * (v === video ? 1.3 : 1)
      if (s > max) [top, max] = [v, s]
    }
    if (top && top !== video) {
      if (video) for (const e of EVENTS) video.removeEventListener(e, onEvent)
      video = top
      for (const e of EVENTS) video.addEventListener(e, onEvent)
      unsettle()
    } else if (!top && video && !video.isConnected) video = null
    return max
  }
  const unsettle = () => {
    settled = false
    settledAt = 0
    userJump = false
    clearTimeout(judge)
    judge = 0
  }

  const EVENTS = ['play', 'pause', 'seeking', 'seeked', 'emptied', 'waiting', 'playing']
  function onEvent(e) {
    if (dead) return
    if (e.type === 'emptied') return unsettle() // the site loads another file (quality, ad, next episode)
    if (e.type === 'play' || e.type === 'pause') {
      if (e.type === 'play') blocked = false
      if (asked && now() < asked.until && video.paused === asked.paused) return
      look()
    } else if (e.type === 'seeking') {
      const t = video.currentTime
      if (jump && now() < jump.until && Math.abs(t - jump.t) < 1) return
      if (Math.abs(t - place()) < 1) return
      userJump = true
      look()
    }
    report()
  }
  /** wait until the user has finished (dragging the bar makes many jumps), then judge */
  function look() {
    if (!settled) return
    clearTimeout(judge)
    judge = setTimeout(judgeNow, 300)
  }
  function judgeNow() {
    judge = 0
    const jumped = userJump
    userJump = false
    if (!video || !want || !settled || !sameVideo()) return
    const t = video.currentTime
    if (video.ended || (want.dur && t > want.dur - 1)) return
    let playing = !video.paused
    if (jumped && Math.abs(t - place()) > 1) {
      // a jump while everybody waits, or a bar drag that pauses the video: keep "playing"
      if (!playing && want.playing) playing = true
      act({ playing, pos: t, jump: true })
    } else if (!want.hold && playing !== want.playing) {
      const site = !playing && video.readyState < 3 && !navigator.userActivation?.isActive
      if (!site) act({ playing, pos: t, jump: false })
    }
  }
  function act(a) {
    // believe it at once, so we do not undo it before the app answers
    want = { ...want, playing: a.playing, hold: a.jump && a.playing, pos: a.pos, at: now() }
    toldUntil = now() + 1500
    send({ k: 'act', act: a })
  }

  function setPaused(paused) {
    if (video.paused === paused) return
    asked = { paused, until: now() + 700 }
    if (paused) return video.pause()
    video.play().then(
      () => (blocked = false),
      (e) => {
        if (e?.name === 'NotAllowedError') {
          blocked = true
          unsettle()
          report()
        }
      },
    )
  }
  function goTo(t) {
    jump = { t, until: now() + 4000 }
    if (isNetflix) document.dispatchEvent(new CustomEvent('unsprvsd-seek', { detail: t * 1000 }))
    else video.currentTime = t
  }

  function health() {
    if (!sameVideo()) return 'other'
    if (blocked) return 'click'
    if (video.seeking || video.readyState < 3) return 'load'
    if (want && Math.abs(video.currentTime - place()) > JUMP_S && !video.ended) return 'load'
    return 'ready'
  }
  function report() {
    if (!video || dead) return
    const h = health()
    const key = `${h}|${want?.v ?? 0}`
    if (key === lastKey && now() - lastSent < 900) return
    lastKey = key
    lastSent = now()
    send({ k: 'video', score: score(video), h, v: want?.v ?? 0, t: video.currentTime, dur: length() })
  }

  /** bring the video to where it should be */
  function follow() {
    if (!want || !want.dur || !video || judge || !sameVideo()) return
    if (blocked && shouldPlay()) return // waits for the user's click
    if (video.ended && place() >= want.dur - 2) return
    const off = place() - video.currentTime
    const busy = video.seeking || (jump && now() < jump.until && Math.abs(off) > JUMP_S && video.readyState < 3)
    if (Math.abs(off) > JUMP_S && !busy && !(jump && now() < jump.until - 2500)) goTo(place())
    setPaused(!shouldPlay())
    // small differences: a touch faster / slower, nobody notices
    let rate = 1
    if (shouldPlay() && Math.abs(off) <= JUMP_S) {
      const correcting = video.playbackRate !== 1
      if (Math.abs(off) > (correcting ? 0.03 : NEAR_S)) rate = 1 + Math.sign(off) * (Math.abs(off) > 0.4 ? 0.15 : 0.06)
    }
    if (video.playbackRate !== rate) video.playbackRate = rate
    // in step for a second: from now on what happens is the user's doing
    if (Math.abs(off) <= JUMP_S && video.paused === !shouldPlay() && !video.seeking) {
      settledAt ||= now()
      if (now() - settledAt > 1000) settled = true
    } else if (!settled) settledAt = 0
  }

  // --- small text over the video ("Ali paused") -------------------------------------------
  let box = null
  let shown = ''
  let noteUntil = 0
  function note() {
    const stay = blocked ? 'click the video once to start' : want?.hold ? want.note || 'loading...' : ''
    if (want?.note && want.note !== shown) {
      shown = want.note
      noteUntil = now() + 2500
    }
    const text = stay || (now() < noteUntil ? shown : '')
    if (!text) return box?.remove()
    if (!box) {
      box = document.createElement('div')
      box.style.cssText =
        'all:initial;position:fixed;top:24px;left:50%;transform:translateX(-50%);z-index:2147483647;pointer-events:none;' +
        'padding:6px 12px;background:#000;border:1px solid #444;color:#fff;font:14px "JetBrains Mono",Consolas,monospace'
    }
    if (box.textContent !== text) box.textContent = text
    const full = document.fullscreenElement
    const home = full && full.tagName !== 'VIDEO' && full.tagName !== 'IFRAME' ? full : document.body
    if (box.parentNode !== home) home?.appendChild(box)
  }

  const timer = setInterval(() => {
    if (!pick() && !video) return
    if (!video) return
    follow()
    report()
    note()
  }, TICK_MS)

  // the click the browser asked for
  for (const e of ['pointerup', 'keyup'])
    document.addEventListener(e, () => blocked && setTimeout(() => video && shouldPlay() && setPaused(false), 50), true)

  chrome.runtime.onMessage.addListener((m) => {
    if (m.to !== 'player') return
    if (m.k === 'bye') {
      want = null
      blocked = false
      unsettle()
      if (video) video.playbackRate = 1
      box?.remove()
    } else if (m.k === 'want') {
      if (!m.want) return
      if (want && m.want.v < want.v) return
      // our own change is on its way to the app: an older answer must not undo it
      if (judge || (want && m.want.v === want.v && now() < toldUntil)) return
      want = { ...m.want, at: now() }
      if (video) {
        follow()
        report()
        note()
      }
    }
  })
})()
