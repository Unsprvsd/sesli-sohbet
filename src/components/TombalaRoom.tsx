import { useEffect, useRef, useState } from 'react'
import { TOMBALA, tombalaInks, tombalaVars } from '../ascii/scenes/tombala'
import { DiceSound } from '../dice/sound'
import {
  COLS, DRAW_MS, MAX_CARDS, NUMBERS, PRICE_MAX, PRIZES, PRIZE_TIMES, act, emptyState, fullRows, isView, rowOf, running, setSeats, tick, viewFor,
  type Action, type Card, type TombalaState, type TombalaView,
} from '../games/tombala'
import type { Rules } from '../games/useTable'
import type { TableInfo } from './GameRoom'

/** Tombala table (rules: src/games/tombala.ts): the bag on the left, my 1-3 cards on the right.
 *  Everybody marks by hand or lets the computer do it ("auto"). You stay in your voice room. */

export const TOMBALA_RULES: Rules<TombalaState, TombalaView, Action> = {
  kind: 'tombala',
  emptyState,
  running,
  setSeats,
  tick,
  act,
  viewFor,
  isView,
  seated: (s) => s.seats,
  paidIn: (v) => (!v.fun && running(v.phase) ? v.cards.length * v.price : 0),
  history: (v) => v.history,
  onPoints: (v, points) => {
    const me = v.people[v.me]
    return v.phase === 'lobby' && !v.fun && me?.inn && points < v.price * me.want ? { a: 'in', value: false } : null
  },
}

type Props = {
  table: TableInfo
  /** the game (null = waiting for the table's host) */
  view: TombalaView | null
  isHost: boolean
  /** nobody runs the table right now */
  hostGone: boolean
  onAction: (action: Action) => void
  onLeave: () => void
  myPoints: number
  /** I am deafened: no sound */
  quiet: boolean
}

const PRIZE_NAMES = ['1st çinko', '2nd çinko', 'tombala']

function CardGrid({ card, marks, ink, onMark }: { card: Card; marks: number[]; ink: string; onMark: ((n: number) => void) | null }) {
  const full = [0, 1, 2].map((r) => rowOf(card, r).every((n) => marks.includes(n)))
  return (
    <div className={`tm-card ${TOMBALA.shape} tint-${TOMBALA.tint}`} style={{ '--ink': ink } as React.CSSProperties}>
      {card.map((n, i) =>
        n ? (
          <button key={i} className={`tm-num ${marks.includes(n) ? 'on' : ''} ${full[Math.floor(i / COLS)] ? (TOMBALA.fullRow ? 'full fill' : 'full') : ''}`} disabled={!onMark} aria-pressed={marks.includes(n)} onClick={() => !marks.includes(n) && onMark?.(n)}>
            {n}
          </button>
        ) : (
          <span key={i} className="tm-empty" aria-hidden="true" />
        ),
      )}
      {/* a full row shines white all round; a full card as one piece */}
      {full.every(Boolean) ? <i className="tm-shine" style={{ gridArea: '1 / 1 / 4 / -1' }} /> : full.map((f, r) => f && <i key={`r${r}`} className="tm-shine" style={{ gridArea: `${r + 1} / 1 / ${r + 2} / -1` }} />)}
    </div>
  )
}

/** the time until the next number, as a line that gets shorter (a new `key` starts it again) */
function Clock({ next }: { next: number }) {
  const [ms] = useState(next)
  return <span className="tm-clock" style={{ animationDuration: `${ms}ms`, width: `${Math.min(100, (ms / DRAW_MS) * 100)}%` }} />
}

export default function TombalaRoom({ table, view, isHost, hostGone, onAction, onLeave, myPoints, quiet }: Props) {
  const phase = view?.phase ?? 'lobby'
  const people = view?.people ?? []
  const me = view ? people[view.me] : undefined
  const playing = phase === 'play'
  const drawn = view?.drawn ?? []
  const now = drawn[drawn.length - 1]
  const cost = view && me ? view.price * me.want : 0
  const short = !!view && !view.fun && myPoints < cost
  const inks = tombalaInks()

  const [no, setNo] = useState('')
  useEffect(() => {
    if (!no) return
    const t = window.setTimeout(() => setNo(''), 2500)
    return () => window.clearTimeout(t)
  }, [no])

  // a knock for every new number
  const sound = useRef<DiceSound | null>(null)
  useEffect(() => {
    const s = (sound.current = new DiceSound(() => ({ volume: TOMBALA.volume, pitch: TOMBALA.pitch, body: 1 })))
    return () => s.close()
  }, [])
  const heard = useRef(-1)
  useEffect(() => {
    if (!sound.current) return
    sound.current.quiet = quiet
    if (heard.current >= 0 && drawn.length > heard.current) sound.current.play('table', 0.5, 0)
    heard.current = view ? drawn.length : -1
  }, [drawn.length, quiet, view])

  const nameOf = (pid: string) => (me?.pid === pid ? 'you' : (people.find((p) => p.pid === pid)?.name ?? '…'))
  const calls = view ? view.prizes.reduce((n, z) => n + z.by.length, 0) : 0
  /** prizes called since the last number: others can still join them */
  const fresh = view ? view.prizes.map((z, k) => (z.by.length && !z.closed ? k : -1)).filter((k) => k >= 0) : []

  const mark = (card: number, n: number) => (drawn.includes(n) ? onAction({ a: 'mark', card, n }) : setNo(`${n} is not out yet`))
  const callIt = () => {
    if (!view || !me) return
    const rows = Math.max(0, ...view.cards.map((c, i) => fullRows(c, view.marks[i])))
    if (view.prizes.some((z, k) => !z.closed && rows > k && !z.by.includes(me.pid))) onAction({ a: 'call' })
    else setNo('nothing to call yet')
  }

  const line = !view
    ? ''
    : hostGone
      ? "the table's opener is gone, waiting for them to come back…"
      : no || (fresh.length ? `${view.prizes[fresh[fresh.length - 1]].by.map(nameOf).join(' + ')}: ${PRIZE_NAMES[fresh[fresh.length - 1]]}!` : !drawn.length ? 'the first number comes…' : '')

  /** on auto nobody waits for my check, as long as somebody plays by hand */
  const notAsked = !!me?.auto && people.some((p) => !p.auto && !p.away)

  const autoSwitch = me && (
    <button className={`tm-switch ${me.auto ? 'on' : ''}`} role="switch" aria-checked={me.auto} onClick={() => onAction({ a: 'auto', value: !me.auto })} title="On: numbers are marked for you, and a çinko you did not call is called for you. Off: you do it yourself. Fixed once the game runs.">
      <i aria-hidden="true" />
      auto
    </button>
  )

  const myWin = me && view ? (view.payouts[me.pid] ?? 0) : 0
  const paid = view ? people.filter((p) => view.payouts[p.pid]) : []

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${view.fun ? 'for fun' : phase === 'lobby' ? `${view.price} ~v~ a card` : `prizes ${view.pot} ~v~`}`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <button className="btn ghost" onClick={onLeave}>
          Leave
        </button>
      </div>

      <div className="game-board tm-board" style={tombalaVars() as React.CSSProperties}>
        {!view ? (
          <div className="hand-empty muted">connecting to the table…</div>
        ) : (
          <>
            <div className="opponents">
              {people.map((p) => (
                <div key={p.pid} data-pid={p.pid} className={`opp tm-seat ${playing && p.ready ? 'ready' : ''} ${phase === 'end' && view.prizes[2].by.includes(p.pid) ? 'winner' : ''}`}>
                  <div className="opp-name">{p.name}</div>
                  <small className={phase === 'lobby' && p.inn ? '' : 'muted'}>
                    {phase === 'lobby' ? (p.inn ? `in · ${p.want}` : 'deciding…') : p.away ? 'left · auto' : `${p.left} left${p.auto ? ' · auto' : p.ready ? ' · ✓' : ''}`}
                  </small>
                </div>
              ))}
            </div>

            {phase === 'lobby' ? (
              <>
                <div className="bet-box">
                  {isHost && (
                    <button className="fun-toggle" onClick={() => onAction({ a: 'price', price: view.price, fun: !view.fun })} title={view.fun ? 'Play with points again' : 'Play just for fun: no points'}>
                      {view.fun ? 'bet' : 'for fun'}
                    </button>
                  )}
                  <div className="bet-title">{view.fun ? 'no points · just for fun' : 'price of a card'}</div>
                  {!view.fun && (
                    <div className="bet-row">
                      {isHost && (
                        <button className="btn ghost" aria-label="cheaper" onClick={() => onAction({ a: 'price', price: view.price - (view.price > 10 ? 5 : 1), fun: false })} disabled={view.price <= 1}>
                          -
                        </button>
                      )}
                      <span className="bet-amount">{view.price} ~v~</span>
                      {isHost && (
                        <button className="btn ghost" aria-label="dearer" onClick={() => onAction({ a: 'price', price: view.price + (view.price >= 10 ? 5 : 1), fun: false })} disabled={view.price >= PRICE_MAX}>
                          +
                        </button>
                      )}
                    </div>
                  )}
                  {!view.fun && (
                    <small className="muted" title="1st çinko 2x, 2nd çinko 3x, tombala 5x the price of one card">
                      prizes {view.price * PRIZE_TIMES} ~v~ ({PRIZE_TIMES}x)
                    </small>
                  )}
                  {me ? (
                    <>
                      <div className="bet-title">how many cards</div>
                      <div className="tm-want">
                        {Array.from({ length: MAX_CARDS }, (_, i) => (
                          <button key={i} className={`btn ghost ${me.want === i + 1 ? 'on' : ''}`} aria-pressed={me.want === i + 1} onClick={() => onAction({ a: 'want', cards: i + 1 })}>
                            {i + 1}
                          </button>
                        ))}
                      </div>
                      {autoSwitch}
                      <button className={`btn in-btn ${me.inn ? 'ghost' : ''}`} onClick={() => onAction({ a: 'in', value: !me.inn })} disabled={!me.inn && short}>
                        {me.inn ? 'out' : view.fun ? "I'm in" : `I'm in · ${cost} ~v~`}
                      </button>
                      {!me.inn && short && <small className="warn-text">you have {myPoints} ~v~</small>}
                    </>
                  ) : (
                    <small className="muted">this table is full</small>
                  )}
                  {!view.fun && people.length < 2 && <small className="muted">needs 2 players</small>}
                </div>
                <div aria-hidden="true" />
              </>
            ) : (
              <div className="tm-main">
                <div className="tm-bag">
                  <div className="tm-top">
                    <div key={drawn.length} className="tm-now" aria-live="polite">
                      {now ?? '·'}
                    </div>
                    <div className="tm-prizes">
                      {view.prizes.map((z, k) => (
                        <div key={k} className={z.by.length ? 'got' : ''}>
                          <span>
                            {PRIZE_NAMES[k]} {!view.fun && <small className="muted">{(view.pot * PRIZES[k]) / 100} ~v~</small>}
                          </span>
                          <small>{z.by.map(nameOf).join(', ') || '-'}</small>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="tm-time">{playing && !hostGone && <Clock key={`${view.round}-${drawn.length}-${calls}`} next={view.next} />}</div>
                  <div className="tm-all" aria-label="numbers that are out">
                    {Array.from({ length: NUMBERS }, (_, i) => (
                      <span key={i} className={i + 1 === now ? 'now' : drawn.includes(i + 1) ? 'out' : ''}>
                        {i + 1}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="tm-mine">
                  {view.cards.map((c, i) => (
                    <CardGrid key={`${view.round}-${i}`} card={c} marks={view.marks[i]} ink={inks[i]} onMark={playing && me && !me.auto ? (n) => mark(i, n) : null} />
                  ))}
                  {phase === 'end' ? (
                    <div className="tm-end">
                      <div className="result-title">
                        <b>{view.prizes[2].by.map(nameOf).join(' + ')}</b> · tombala
                      </div>
                      {!view.fun && <small className="muted">{paid.map((p) => `${nameOf(p.pid)} +${view.payouts[p.pid]}`).join(' · ')} ~v~</small>}
                      {!view.fun && me && <div className={myWin ? 'win-amount' : 'lose-amount'}>{myWin ? `+${myWin}` : `-${view.cards.length * view.price}`} ~v~</div>}
                      {me && (
                        <button className="btn ghost again-btn" onClick={() => onAction({ a: 'again' })}>
                          new game
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className={`tm-line ${no ? 'lose-text' : ''}`} aria-live="polite">
                        {line}
                      </div>
                      {me && (
                        <div className="tm-tools">
                          <button className="btn ghost" disabled={hostGone} onClick={callIt} title="A full row, two full rows on one card, or a full card">
                            {fullOf(view) >= 3 ? 'tombala!' : 'çinko!'}
                          </button>
                          <button className={`btn tm-check ${me.ready ? 'ghost' : ''}`} disabled={me.ready || hostGone || notAsked} onClick={() => onAction({ a: 'check', at: drawn.length })} title="When everybody pressed it, the next number comes at once">
                            ✓ check
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/** the most full rows on one of my cards */
const fullOf = (v: TombalaView) => Math.max(0, ...v.cards.map((c, i) => fullRows(c, v.marks[i])))
