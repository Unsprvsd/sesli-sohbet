// SPIDER reel (18 s): the app's main screen (made-up names), the real app spider climbing the
// sidebar line; the camera zooms in on it and it weaves its web fast in the top corner.
// The screen = the app's own class names + style.css laid out in a hidden iframe, then painted
// once onto a big canvas, so it stays sharp when the camera is close.

import css from '../src/style.css?inline'
import { SPIDER, Spider, SpiderLayer, type Lines } from '../src/ascii/scenes/spider'
import { ANT_PAGE } from './antScene'
import type { ReelScene } from './reelScenes'

const PW = 1536, PH = 730 // the app page
const [VW, VH] = ANT_PAGE.split('x').map(Number) // same shape as the reel's scene area
const OUT_W = 1080, OUT_H = Math.round((OUT_W * VH) / VW)
const DENS = 4 // picture pixels per page pixel
const SECONDS = 18
const ZOOM = [1.2, 4.6] // seconds: the camera moves in
const CLOSE_W = 430 // page px across the video when close: the whole sidebar + the web beside it
const ARRIVE = 4.6 // seconds: it reaches the corner and starts the web
const WEAVE = 12 // seconds to build the web

const PACE = 0.7 // x the app's walking speed (user: a bit slower)
const CODE_SPEED = 1.1 // code lines per second while the spider moves

const clamp = (x: number) => Math.min(1, Math.max(0, x))
const ss = (k: number) => k * k * (3 - 2 * k)

// ---------------- the main screen ----------------
const speaker = `<svg class="speaker" viewBox="0 0 13 11"><path d="M1 3.5h2.5L7 .8v9.4L3.5 7.5H1z" stroke="none"/><path d="M9 3.3a3 3 0 0 1 0 4.4M10.8 1.6a5.5 5.5 0 0 1 0 7.8" fill="none" stroke-width="1.2" stroke-linecap="round"/></svg>`
const fish = `<svg class="speaker" viewBox="0 0 13 11"><path d="M1.2 5.5c1.8-2.6 5.4-2.6 7.4 0c-2 2.6-5.6 2.6-7.4 0zM8.6 5.5l3.2-2.4v4.8z" fill="none" stroke-width="1.1" stroke-linejoin="round"/></svg>`
const user = (n: string) => `<span class="user"><span class="user-name">${n}</span></span>`
const online = (n: string, score?: number) =>
  `<li><div class="online-row"><span class="dot online"></span>${user(n)}${score ? `<span class="score">~v~ ${score}</span>` : ''}</div></li>`

const PAGE = `<div class="layout">
<aside class="sidebar">
  <div class="server-name"><span>night owls</span></div>
  <div class="status-line"><span class="dot online"></span>connected</div>
  <h2 class="section">Voice</h2>
  <div class="room"><div class="row"><button class="room-name"><span class="label">${speaker}General</span><span class="count">2</span></button></div>
    <ul><li>${user('mert')}</li><li>${user('ada')}</li></ul></div>
  <h2 class="section">Environments<button class="add">+</button></h2>
  <div class="room env"><div class="row"><button class="room-name"><span class="label">${fish}aquarium</span></button></div></div>
  <h2 class="section">Games<button class="add">+</button></h2>
  <div class="section-empty muted">no tables · press + to open one</div>
  <h2 class="section">Text</h2>
  <div class="row"><button class="channel active"><span># general</span></button></div>
  <div class="sidebar-foot"><div class="me-row"><span class="me">deniz</span></div>
    <div class="controls"><button class="ctl">Mic</button><button class="ctl">Sound</button><button class="ctl">Settings</button></div>
    <button class="link danger">Log out</button></div>
</aside>
<main class="content"><div class="stage"><div class="idle"><pre>  ___________
 |  _______  |
 | |       | |
 | |_______| |
 |___________|</pre><p>Join a voice room on the left, or open a text channel.</p></div></div>
  <section class="drawer"><button class="drawer-bar"><span class="drawer-title"># general</span><span class="arrow">▲</span></button></section></main>
<aside class="people"><div class="people-top"><h2>Online · 4</h2><ul class="online">${online('deniz', 12)}${online('mert', 7)}${online('ada', 3)}${online('efe')}</ul></div></aside>
</div>`

// reel only: brighter, bolder page text and lines, so it reads as a page on a phone
const READ = `:root{--text:#fff;--muted:#c8c8c8;--line:#6e6e6e;--hover:#202020;--active:#2e2e2e}
.layout, .layout *{font-weight:700 !important}`

const seen = (c: string) => c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c)

/** paint the laid-out page onto a canvas: backgrounds, borders, icons, text (letter by letter) */
async function paintPage(doc: Document, g: CanvasRenderingContext2D) {
  const win = doc.defaultView!
  g.setTransform(DENS, 0, 0, DENS, 0, 0)
  g.fillStyle = win.getComputedStyle(doc.body).backgroundColor
  g.fillRect(0, 0, PW, PH)
  const range = doc.createRange()
  const icons: Promise<void>[] = []
  const visit = (el: Element) => {
    const cs = win.getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return
    const r = el.getBoundingClientRect()
    g.globalAlpha = Number(cs.opacity)
    if (seen(cs.backgroundColor)) {
      g.fillStyle = cs.backgroundColor
      g.beginPath()
      g.roundRect(r.left, r.top, r.width, r.height, parseFloat(cs.borderTopLeftRadius) || 0)
      g.fill()
    }
    const edge = (w: string, style: string, color: string, x: number, y: number, ew: number, eh: number) => {
      if (!parseFloat(w) || style === 'none' || !seen(color)) return
      g.fillStyle = color
      g.fillRect(x, y, ew, eh)
    }
    edge(cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor, r.left, r.top, r.width, parseFloat(cs.borderTopWidth))
    edge(cs.borderBottomWidth, cs.borderBottomStyle, cs.borderBottomColor, r.left, r.bottom - parseFloat(cs.borderBottomWidth), r.width, parseFloat(cs.borderBottomWidth))
    edge(cs.borderLeftWidth, cs.borderLeftStyle, cs.borderLeftColor, r.left, r.top, parseFloat(cs.borderLeftWidth), r.height)
    edge(cs.borderRightWidth, cs.borderRightStyle, cs.borderRightColor, r.right - parseFloat(cs.borderRightWidth), r.top, parseFloat(cs.borderRightWidth), r.height)
    if (el.tagName === 'svg') {
      const copy = el.cloneNode(true) as SVGElement
      copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      copy.setAttribute('width', String(r.width * DENS))
      copy.setAttribute('height', String(r.height * DENS))
      const from = [el, ...el.querySelectorAll('*')], to = [copy, ...copy.querySelectorAll('*')]
      from.forEach((a, i) => {
        const s = win.getComputedStyle(a)
        to[i].setAttribute('style', `fill:${a.getAttribute('fill') === 'none' ? 'none' : s.fill};stroke:${a.getAttribute('stroke') === 'none' ? 'none' : s.stroke}`)
      })
      const img = new Image()
      img.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
      const alpha = g.globalAlpha
      icons.push(img.decode().then(() => { g.globalAlpha = alpha; g.drawImage(img, r.left, r.top, r.width, r.height); g.globalAlpha = 1 }))
      return
    }
    for (const node of el.childNodes) {
      if (node.nodeType !== 3) { if (node.nodeType === 1) visit(node as Element); continue }
      const text = node.textContent ?? ''
      g.globalAlpha = Number(cs.opacity)
      g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
      g.fillStyle = cs.color
      g.textBaseline = 'middle'
      for (let i = 0; i < text.length; i++) {
        if (!text[i].trim()) continue
        range.setStart(node, i)
        range.setEnd(node, i + 1)
        const c = range.getBoundingClientRect()
        g.fillText(cs.textTransform === 'uppercase' ? text[i].toUpperCase() : text[i], c.left, c.top + c.height / 2)
      }
    }
  }
  visit(doc.querySelector('.layout')!)
  await Promise.all(icons)
  g.globalAlpha = 1
}

function spiderScene(): ReelScene {
  return {
    where: 'reel only', settings: {}, knobs: [],
    id: 'reel-spider-web',
    name: 'spider · main screen -> zoom -> fast corner web (18 s)',
    note: 'the app screen, the camera moves to the spider, it weaves a web in the top corner',
    code: 'ascii/scenes/spider.ts',
    codeStart: /private startWeave/,
    seconds: SECONDS,
    cam: { screen: ANT_PAGE, zoom: 1, x: 0.5, x2: 0.5, y: 0.5, follow: false },
    mount: (canvas) => {
      const was = { ...SPIDER }
      SPIDER.webTime = WEAVE
      SPIDER.lineSpeed = was.lineSpeed * PACE
      SPIDER.webSpeed = was.webSpeed * PACE
      let codeT = 0 // the code scrolls only while the spider moves
      canvas.width = OUT_W
      canvas.height = OUT_H
      const g = canvas.getContext('2d')!

      const page = document.createElement('canvas')
      page.width = PW * DENS
      page.height = PH * DENS
      const frameEl = document.createElement('iframe')
      frameEl.style.cssText = `position:fixed;left:-9000px;top:0;width:${PW}px;height:${PH}px;border:0`
      const host = document.createElement('canvas') // the spider layer draws here
      host.style.cssText = `position:fixed;left:-9000px;top:800px;width:${PW}px;height:${PH}px;font-family:'JetBrains Mono',monospace`
      document.body.append(frameEl, host)
      const layer = new SpiderLayer(host)
      const sharpen = () => {
        host.width = PW * DENS
        host.height = PH * DENS
        const c = host.getContext('2d')!
        c.setTransform(DENS, 0, 0, DENS, 0, 0)
        c.textBaseline = 'top'
      }

      let lines: Lines = {}
      let spider: Spider | null = null
      let ready = false, stopped = false
      let start = performance.now(), last = start

      /** a new spider, already climbing the sidebar line, ARRIVE seconds below the top corner */
      const restart = () => {
        if (!ready) return
        const sp = new Spider('reel', 7)
        sp['plan'] = {
          dir: 1, startY: 0.62, endY: 0.5, pauses: [], areas: [[[0.6, 0.62]], [], []],
          climbs: [{ line: 'side-r', inY: 0.6, outY: 0.2 }, { line: 'people-l', inY: 0.5, outY: 0.3 }],
          web: { climb: 0, at: 'top', side: 1 },
        }
        const from = SPIDER.webInset * SPIDER.legLength * PH + SPIDER.lineSpeed * PH * ARRIVE
        const x = lines['side-r']!.x1
        for (let i = 0; i < 4000 && !(Math.abs(sp.x - x) < 0.5 && sp.y > 0 && sp.y <= from && i > 0); i++) sp.updateLines(1 / 60, PW, PH, lines)
        spider = sp
        codeT = 0
        layer.spiders = [sp]
        start = last = performance.now()
      }

      frameEl.onload = async () => {
        const doc = frameEl.contentDocument!
        await doc.fonts.ready
        await new Promise((r) => setTimeout(r, 150))
        await doc.fonts.ready
        if (stopped) return
        const box = (s: string) => doc.querySelector(s)!.getBoundingClientRect()
        const side = box('.sidebar'), people = box('.people'), foot = box('.sidebar-foot')
        const sx = side.right - 0.5, px = people.left + 0.5
        lines = {
          'side-r': { x1: sx, y1: 0, x2: sx, y2: PH },
          'foot-t': { x1: side.left, y1: foot.top, x2: sx, y2: foot.top },
          'people-l': { x1: px, y1: 0, x2: px, y2: PH },
        }
        await paintPage(doc, page.getContext('2d')!)
        ready = true
        restart()
      }
      frameEl.srcdoc = `<!doctype html><html><head><style>${css}${READ}</style></head><body>${PAGE}</body></html>`

      let raf = 0
      const frame = () => {
        raf = requestAnimationFrame(frame)
        const now = performance.now()
        const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
        last = now
        if (!spider) return
        if ((now - start) / 1000 > SECONDS + 1) { restart(); return }
        const t = (now - start) / 1000
        const bx = spider.x, by = spider.y
        spider.updateLines(dt, PW, PH, lines)
        if (Math.hypot(spider.x - bx, spider.y - by) > 0.01) codeT += dt
        sharpen()
        layer.draw()

        // camera: whole page -> close on the top corner (zoom grows evenly to the eye)
        const k = ss(clamp((t - ZOOM[0]) / (ZOOM[1] - ZOOM[0])))
        const w = PW * Math.pow(CLOSE_W / PW, k)
        const u = (PW - w) / (PW - CLOSE_W) // 0 at the start .. 1 close
        const tx = CLOSE_W / 2 // the left edge of the page stays in the picture
        const cx = PW / 2 + (tx - PW / 2) * u
        const cy = PH / 2 + ((CLOSE_W * OUT_H) / OUT_W / 2 - 8 - PH / 2) * u
        const s = OUT_W / w
        g.fillStyle = '#000'
        g.fillRect(0, 0, OUT_W, OUT_H)
        g.setTransform(s, 0, 0, s, OUT_W / 2 - cx * s, OUT_H / 2 - cy * s)
        g.drawImage(page, 0, 0, PW, PH)
        g.drawImage(host, 0, 0, PW, PH)
        g.setTransform(1, 0, 0, 1, 0, 0)
      }
      raf = requestAnimationFrame(frame)

      return {
        stop: () => {
          stopped = true
          cancelAnimationFrame(raf)
          frameEl.remove()
          host.remove()
          Object.assign(SPIDER, was)
        },
        actions: { 'restart video': restart },
        stats: () => '',
        codeT: () => (codeT * CODE_SPEED) / 1.6, // the panel's own speed is 1.6 lines / s
        onRecord: restart,
      }
    },
  }
}

export const SPIDER_SCENES: ReelScene[] = [spiderScene()]
