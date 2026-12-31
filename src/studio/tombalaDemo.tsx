// The studio's tombala: the REAL game screen, played by you and three bots. It lives in its own
// frame, so the app's styles and the studio's styles do not mix.

import { createRoot } from 'react-dom/client'
import css from '../style.css?inline'
import { TOMBALA } from '../ascii/scenes/tombala'
import TombalaRoom from '../components/TombalaRoom'
import { act, emptyState, setSeats, tick, viewFor, type Action } from '../games/tombala'
import type { Mounted } from './knobs'

const PEOPLE = ['you', 'ayse', 'mert', 'deniz'].map((name, i) => ({ pid: `p${i}`, name }))

export function mountTombala(canvas: HTMLCanvasElement, stage: HTMLElement, changed?: () => void): Mounted {
  canvas.style.display = 'none'
  const frame = document.createElement('iframe')
  frame.title = 'tombala'
  frame.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:#000'
  stage.append(frame)
  const doc = frame.contentDocument!
  const style = doc.createElement('style')
  style.textContent = css
  const box = doc.createElement('div')
  box.style.cssText = 'height:100vh;display:flex;flex-direction:column;padding:16px'
  doc.head.append(style)
  doc.body.append(box)
  const root = createRoot(box)

  let s = emptyState(), cards = 2
  const now = () => Date.now()
  const mine = (action: Action) => {
    act(s, 'p0', action, 'p0', now())
    show()
  }
  const show = () =>
    root.render(<TombalaRoom table={{ id: 'g-demo', kind: 'tombala', name: 'Tombala' }} view={structuredClone(viewFor(s, 'p0', now()))} isHost hostGone={false} onAction={mine} onLeave={lobby} myPoints={100} quiet={false} />)
  function lobby() {
    s = emptyState()
    setSeats(s, PEOPLE, now())
    PEOPLE.slice(1).forEach((p, i) => {
      act(s, p.pid, { a: 'want', cards: 1 + (i % 3) }, 'p0', now())
      act(s, p.pid, { a: 'auto', value: true }, 'p0', now())
    })
    act(s, 'p0', { a: 'want', cards }, 'p0', now())
    show()
  }
  /** the bots are always in */
  const botsIn = () => PEOPLE.slice(1).forEach((p) => act(s, p.pid, { a: 'in', value: true }, 'p0', now()))
  const game = () => {
    lobby()
    botsIn()
    mine({ a: 'in', value: true })
  }
  /** jump forward: `stop` says when; my numbers are marked on the way */
  const skip = (stop: () => boolean) => {
    if (s.phase !== 'play') game()
    const by = s.seats[0].auto
    s.seats[0].auto = true
    while (s.phase === 'play' && !stop()) tick(s, (s.due = 0) || now())
    s.seats[0].auto = by
    show()
  }
  game()
  const timer = window.setInterval(() => {
    if (s.phase === 'lobby') botsIn() // (it starts when you are in)
    tick(s, now())
    show() // (also takes over changed knobs)
  }, 250)

  return {
    stop: () => {
      window.clearInterval(timer)
      root.unmount()
      frame.remove()
      canvas.style.display = ''
    },
    actions: {
      'card colour': () => {
        const all = ['fields', 'full', 'lines', 'plain']
        TOMBALA.tint = all[(all.indexOf(TOMBALA.tint) + 1) % all.length]
        changed?.()
        show()
      },
      'new game': game,
      '1 / 2 / 3 cards': () => {
        cards = (cards % 3) + 1
        game()
      },
      '+ 10 numbers': () => {
        const to = s.phase === 'play' ? s.drawn.length + 10 : 10
        skip(() => s.drawn.length >= to)
      },
      'the end': () => skip(() => false),
      'before the game': lobby,
    },
  }
}
