import { useEffect, useRef, useState } from 'react'
import DeckCardView, { deckCardSize } from './DeckCardView'
import { BIG_BLIND, BUY_MAX, BUY_MIN, SMALL_BLIND, STREET_NAMES, madeCards, type Action, type Card, type PkView, type PlayerView } from '../games/poker'
import type { TableInfo } from './GameRoom'

/** Poker table (Texas Hold'em): everyone around an oval table, the shared cards and the pot
 *  in the middle, my own two cards at the bottom with fold / check / call / raise next to them.
 *  You stay in your voice room. The game runs in the browser of whoever opened the table
 *  (src/games/poker.ts); each player only receives their own cards. */

type Props = {
  table: TableInfo
  /** my seat id at the table */
  pid: string
  /** the game as I may see it (null = waiting for the table's host) */
  view: PkView | null
  /** when that view arrived (ms), for the countdown */
  viewAt: number
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points (= my chips) */
  myPoints: number
}

const BACK = { suit: 'spades', rank: 'back' } as const
const BUY_CHIPS = [1, 5, 10, 20, 50]

/** where a seat sits on the oval: me at the bottom, the others clockwise after me.
 *  dx / dy = where its bet lies: a little way from the seat, towards the middle (px) */
function seatSpot(k: number, n: number) {
  const a = Math.PI / 2 + (2 * Math.PI * k) / n
  const cos = Math.cos(a), sin = Math.sin(a)
  return { x: 50 + 50 * cos, y: 50 + 50 * sin, dx: -cos * 90, dy: -sin * 62 }
}

function statusOf(p: PlayerView, view: PkView): { text: string; tone: '' | 'win' | 'lose' | 'muted' } {
  if (view.phase === 'end' && p.inHand) {
    if (p.won > 0) return { text: `wins ${p.won}${p.best ? ` · ${p.best}` : ''}`, tone: 'win' }
    if (p.folded) return { text: 'fold', tone: 'muted' }
    return { text: p.best || 'lost', tone: 'lose' }
  }
  if (view.phase === 'play' && p.inHand) {
    if (p.folded) return { text: p.last || 'fold', tone: 'muted' }
    if (view.turn === p.pid) return { text: 'thinking…', tone: '' }
    return { text: p.allIn ? 'all-in' : p.last, tone: p.allIn ? 'win' : 'muted' }
  }
  if (!p.sitting) return { text: p.stack > 0 ? 'sitting out' : 'not seated', tone: 'muted' }
  return { text: view.phase === 'play' ? 'next hand' : 'ready', tone: 'muted' }
}

export default function PokerRoom({ table, pid, view, viewAt, onAction, onLeave, myPoints }: Props) {
  const players = view?.players ?? []
  const meIndex = players.findIndex((p) => p.pid === pid)
  const me = meIndex >= 0 ? players[meIndex] : undefined
  const phase = view?.phase ?? 'wait'
  const myTurn = !!view && phase === 'play' && view.turn === pid
  // me first, then the others in seat order (clockwise around the table)
  const ring = meIndex >= 0 ? [...players.slice(meIndex), ...players.slice(0, meIndex)] : players

  // the countdown runs on this computer, from the moment the view arrived
  const [now, setNow] = useState(() => Date.now())
  const counting = !!view && view.waitMs > 0
  useEffect(() => {
    if (!counting) return
    setNow(Date.now())
    const t = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(t)
  }, [counting, viewAt])
  const left = view ? Math.max(0, Math.ceil((view.waitMs - (now - viewAt)) / 1000)) : 0

  // ---- my numbers for the buttons
  const owe = me && view ? Math.max(0, view.toCall - me.bet) : 0
  const most = me ? me.bet + me.stack : 0
  const allBets = players.reduce((n, p) => n + p.bet, 0)
  const potNow = (view?.pot ?? 0) + allBets
  const minTo = view ? Math.min(most, view.toCall + view.minRaise) : 0
  const canRaise = !!me && most > (view?.toCall ?? 0)
  const [raiseTo, setRaiseTo] = useState(0)
  const [raiseText, setRaiseText] = useState('')
  // a new turn: the raise box starts at the smallest raise
  const turnKey = `${view?.hand}:${view?.street}:${view?.toCall}:${myTurn}`
  useEffect(() => {
    setRaiseTo(minTo)
    setRaiseText(String(minTo))
  }, [turnKey, minTo])
  const setRaise = (n: number) => {
    const v = Math.max(minTo, Math.min(most, Math.round(n)))
    setRaiseTo(v)
    setRaiseText(String(v))
  }
  const potRaise = (part: number) => (view ? view.toCall + Math.round((potNow + owe) * part) : 0)
  const betWord = view && view.toCall === 0 ? 'bet' : 'raise to'

  // ---- buy-in box
  const canBuy = Math.min(BUY_MAX, myPoints)
  const [buy, setBuy] = useState(() => Math.max(BUY_MIN, Math.min(20, canBuy)))
  useEffect(() => {
    if (buy > canBuy && canBuy >= BUY_MIN) setBuy(canBuy)
  }, [buy, canBuy])

  const nameOf = (id: string | null) => players.find((p) => p.pid === id)?.name ?? ''
  const seatedCount = players.filter((p) => p.sitting && p.stack > 0).length
  const winners = players.filter((p) => p.won > 0)

  const message = !view
    ? ''
    : phase === 'wait'
      ? seatedCount < 2
        ? 'waiting for players · 2–6 needed'
        : `next hand in ${left}s`
      : phase === 'play' && (view.runout || view.pause)
        ? `${view.runout ? 'all-in · ' : ''}${view.street === 0 ? 'the flop is coming…' : view.street === 1 ? 'the turn is coming…' : view.street === 2 ? 'the river is coming…' : 'showdown…'}`
        : phase === 'play'
        ? `${STREET_NAMES[view.street]} · ${view.turn === pid ? 'your turn' : `${nameOf(view.turn)}'s turn`}${left ? ` · ${left}s` : ''}`
        : winners.length
          ? winners.map((w) => `${w.pid === pid ? 'you' : w.name} ${w.pid === pid ? 'win' : 'wins'} ${w.won}${w.best ? ` · ${w.best}` : ''}`).join(' · ')
          : 'hand over'

  const best = new Set(phase === 'end' && view?.showdown ? winners.flatMap((w) => w.bestCards) : [])
  /** board cards: the winning five stay bright, the rest fade; players' own cards never fade */
  // my hand so far: the cards that make it (my two + the board) get a yellow outline
  const myHole = (me?.cards ?? []).filter((c): c is Card => !!c)
  const made = me && me.inHand && !me.folded && myHole.length ? madeCards(myHole, view?.board ?? []) : { name: '', uids: [], onBoard: false }
  const mine = new Set(made.uids)
  // the mouse is on one of my cards: it lifts (CSS), and so do the middle cards that go with it
  // (the same pair / trips, or the whole straight / flush / full house)
  const [hoverUid, setHoverUid] = useState<number | null>(null)
  const FIVE = ['straight', 'flush', 'full house', 'straight flush', 'royal flush']
  const rankOf = new Map([...myHole, ...(view?.board ?? [])].map((c) => [c.uid, c.rank]))
  const lifted = new Set(
    hoverUid !== null && mine.has(hoverUid)
      ? made.uids.filter((u) => FIVE.includes(made.name) || rankOf.get(u) === rankOf.get(hoverUid))
      : [],
  )
  const cardClass = (uid: number, board = false) =>
    [
      mine.has(uid) ? 'pk-mine' : '',
      board && lifted.has(uid) ? 'pk-lift' : '',
      best.size ? (best.has(uid) ? 'pk-best' : board ? 'pk-dim' : '') : '',
    ].join(' ')

  // ---- the middle cards grow with the table: as big as fits (5 cards across ~60 % of its width)
  const tableRef = useRef<HTMLDivElement>(null)
  const [tableSize, setTableSize] = useState({ w: 700, h: 360 })
  useEffect(() => {
    const el = tableRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setTableSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [!!view])
  const one = deckCardSize(1)
  const boardScale = Math.max(0.3, Math.min(0.85, (tableSize.w * 0.62 - 40) / (5 * one.w), (tableSize.h * 0.46) / one.h))
  const slot = deckCardSize(boardScale)
  /** an opponent's cards once they are turned over: big enough to read (face down they stay small) */
  const openScale = Math.max(0.46, boardScale * 0.72)

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${players.length} ${players.length === 1 ? 'player' : 'players'} · blinds ${SMALL_BLIND}/${BIG_BLIND} ~v~`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <span className="game-bar-right">
          <button className="btn ghost" onClick={onLeave}>
            Leave
          </button>
        </span>
      </div>

      <div className="game-board pk-board">
        {!view ? (
          <div className="hand-empty muted">connecting to the table…</div>
        ) : (
          <>
            <div className="pk-main">
            {/* the table: an oval with the seats on its edge */}
            <div className="pk-table-wrap">
              <div className="pk-table" ref={tableRef}>
                <div className="pk-center">
                  <div className="pk-board-cards">
                    {Array.from({ length: 5 }, (_, i) => {
                      const c = view.board[i]
                      return c ? (
                        <DeckCardView
                          key={c.uid}
                          face={c}
                          scale={boardScale}
                          className={`deal-in ${cardClass(c.uid, true)}`}
                          style={{ ['--d' as string]: `${i < 3 ? i * 260 : 0}ms` }}
                        />
                      ) : (
                        <div key={`e${i}`} className="pk-slot" style={{ width: slot.w, height: slot.h }} />
                      )
                    })}
                  </div>
                  <div className="pk-pot">
                    pot <b className="bj-num">{potNow}</b> ~v~
                  </div>
                </div>

                {ring.map((p, k) => {
                  const spot = seatSpot(k, ring.length)
                  const st = statusOf(p, view)
                  const isMe = p.pid === pid
                  return (
                    <div key={p.pid} className="pk-spot" style={{ left: `${spot.x}%`, top: `${spot.y}%` }}>
                      {/* this round's bet, in front of the seat */}
                      {p.bet > 0 && (
                        <div className="pk-bet" style={{ transform: `translate(calc(-50% + ${spot.dx}px), calc(-50% + ${spot.dy}px))` }}>
                          {p.bet}
                          {view.sb === p.pid && view.street === 0 && p.last === 'small blind' ? ' · sb' : ''}
                          {view.bb === p.pid && view.street === 0 && p.last === 'big blind' ? ' · bb' : ''}
                        </div>
                      )}
                      <div
                        className={`pk-seat ${view.turn === p.pid ? 'turn' : ''} ${isMe ? 'me' : ''} ${p.folded || !p.inHand ? 'out' : ''} ${p.won > 0 && phase === 'end' ? 'winner' : ''}`}
                      >
                        <div className="opp-name">
                          {view.turn === p.pid && <span className="turn-mark">&gt; </span>}
                          {isMe ? <b className="bj-you">you</b> : p.name}
                          {view.button === p.pid && (
                            <span className="pk-dealer" title="dealer button">
                              D
                            </span>
                          )}
                        </div>
                        <small>
                          <b className="bj-num">{p.stack}</b> ~v~
                        </small>
                        {!isMe && p.cards.length > 0 && (
                          <div className={`pk-mini ${p.cards.some(Boolean) ? 'open' : ''}`}>
                            {p.cards.map((c, i) => (
                              <DeckCardView
                                key={c ? c.uid : `b${view.hand}${i}`}
                                face={c ?? BACK}
                                scale={c ? openScale : 0.3}
                                className={c ? `flip-in ${cardClass(c.uid)}` : 'deal-in'}
                                style={{ ['--d' as string]: `${(i * ring.length + k) * 90}ms` }}
                              />
                            ))}
                          </div>
                        )}
                        {st.text && (
                          <small className={st.tone === 'win' ? 'win-text' : st.tone === 'lose' ? 'lose-text' : st.tone === 'muted' ? 'muted' : ''}>{st.text}</small>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="bj-message">{message}</div>
            </div>

            {/* me: my two cards + the buttons next to them */}
            {me ? (
              <div className={`pk-me ${myTurn ? 'turn' : ''}`}>
                <div className="pk-hand">
                  <div className="pk-hole">
                    {me.cards.length > 0 ? (
                      me.cards.map((c, i) =>
                        c ? (
                          <div key={c.uid} className="pk-hole-slot" onMouseEnter={() => setHoverUid(c.uid)} onMouseLeave={() => setHoverUid(null)}>
                            <DeckCardView face={c} scale={0.62} className={`deal-in ${cardClass(c.uid)}`} style={{ ['--d' as string]: `${i * 200}ms` }} />
                          </div>
                        ) : null,
                      )
                    ) : (
                      <>
                        <div className="pk-slot big" />
                        <div className="pk-slot big" />
                      </>
                    )}
                  </div>
                  {/* what I have right now, in the same yellow as the outlines */}
                  <div className={`pk-made ${made.onBoard ? 'muted' : ''}`}>{made.name && (made.onBoard ? `${made.name} (on the board)` : made.name)}</div>
                </div>

                <div className="pk-actions">
                  {phase === 'play' && me.inHand && !me.folded ? (
                    me.allIn ? (
                      <div className="bet-title">you are all-in · waiting for the cards</div>
                    ) : (
                      <>
                        <div className="bet-title">
                          {myTurn ? (
                            owe > 0 ? (
                              <>
                                <b className="bj-num">{owe}</b> to call
                              </>
                            ) : (
                              'your turn'
                            )
                          ) : (
                            'wait for your turn'
                          )}
                        </div>
                        <div className="pk-buttons">
                          <button className="btn ghost" disabled={!myTurn} onClick={() => onAction({ a: 'fold' })}>
                            fold
                          </button>
                          {owe > 0 ? (
                            <button className="btn" disabled={!myTurn} onClick={() => onAction({ a: 'call' })}>
                              {owe >= me.stack ? `call all-in ${me.stack}` : `call ${owe}`}
                            </button>
                          ) : (
                            <button className="btn" disabled={!myTurn} onClick={() => onAction({ a: 'check' })}>
                              check
                            </button>
                          )}
                          {canRaise && (
                            <button
                              className="btn"
                              disabled={!myTurn}
                              onClick={() => onAction(raiseTo >= most ? { a: 'allin' } : { a: 'raise', to: raiseTo })}
                            >
                              {raiseTo >= most ? `all-in ${most}` : `${betWord} ${raiseTo}`}
                            </button>
                          )}
                        </div>
                        {canRaise && minTo < most && (
                          <div className="pk-raise">
                            <input
                              type="range"
                              min={minTo}
                              max={most}
                              value={Math.max(minTo, Math.min(most, raiseTo))}
                              disabled={!myTurn}
                              onChange={(e) => setRaise(Number(e.target.value))}
                              aria-label="raise amount"
                            />
                            <input
                              className="bet-input pk-raise-input"
                              inputMode="numeric"
                              value={raiseText}
                              disabled={!myTurn}
                              aria-label="raise to"
                              onChange={(e) => {
                                const t = e.target.value.replace(/\D/g, '').slice(0, 5)
                                setRaiseText(t)
                                if (t) setRaiseTo(Math.max(minTo, Math.min(most, Number(t))))
                              }}
                              onBlur={() => setRaise(raiseTo)}
                            />
                            <div className="bj-chips">
                              <button className="btn ghost chip" disabled={!myTurn} onClick={() => setRaise(minTo)}>
                                min
                              </button>
                              <button className="btn ghost chip" disabled={!myTurn} onClick={() => setRaise(potRaise(0.5))}>
                                ½ pot
                              </button>
                              <button className="btn ghost chip" disabled={!myTurn} onClick={() => setRaise(potRaise(1))}>
                                pot
                              </button>
                              <button className="btn ghost chip" disabled={!myTurn} onClick={() => setRaise(most)}>
                                all-in
                              </button>
                            </div>
                          </div>
                        )}
                      </>
                    )
                  ) : phase === 'play' && me.inHand ? (
                    <div className="bet-title">you folded · next hand soon</div>
                  ) : phase === 'end' && me.inHand ? (
                    <div className={me.won - me.total > 0 ? 'win-amount' : me.won - me.total < 0 ? 'lose-amount' : 'bet-title'}>
                      {me.won - me.total > 0 ? `+${me.won - me.total} ~v~` : me.won - me.total < 0 ? `${me.won - me.total} ~v~` : 'even'}
                    </div>
                  ) : me.sitting ? (
                    <>
                      <div className="bet-title">
                        {phase === 'wait' ? 'you are in for the next hand' : 'you join the next hand'} · <b className="bj-num">{me.stack}</b> ~v~ chips
                      </div>
                      <button className="btn ghost" onClick={() => onAction({ a: 'sit', value: false })}>
                        sit out
                      </button>
                    </>
                  ) : me.stack > 0 ? (
                    <>
                      <div className="bet-title">
                        sitting out · <b className="bj-num">{me.stack}</b> ~v~ chips
                      </div>
                      <div className="pk-buttons">
                        <button className="btn" onClick={() => onAction({ a: 'sit', value: true })}>
                          sit back in
                        </button>
                        <button className="btn ghost" onClick={() => onAction({ a: 'sit', value: false })}>
                          stand up
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="bet-title">buy in · your chips for this table</div>
                      <div className="bet-row">
                        <input
                          className="bet-input"
                          inputMode="numeric"
                          value={buy}
                          aria-label="buy-in"
                          onChange={(e) => setBuy(Number(e.target.value.replace(/\D/g, '').slice(0, 4)) || 0)}
                        />
                        <span className="bet-amount">~v~</span>
                      </div>
                      <div className="bj-chips">
                        {BUY_CHIPS.map((c) => (
                          <button key={c} className="btn ghost chip" onClick={() => setBuy(c)} disabled={c > canBuy || buy === c}>
                            {c}
                          </button>
                        ))}
                        {canBuy >= BUY_MIN && (
                          <button className="btn ghost chip" onClick={() => setBuy(canBuy)} disabled={buy === canBuy}>
                            max
                          </button>
                        )}
                      </div>
                      <small className="muted">
                        you have <b className="bj-num">{myPoints}</b> ~v~ · {BUY_MIN}–{BUY_MAX} · blinds {SMALL_BLIND}/{BIG_BLIND}
                      </small>
                      <button
                        className="btn in-btn"
                        disabled={buy < BUY_MIN || buy > canBuy}
                        onClick={() => onAction({ a: 'sit', value: true, buyIn: buy })}
                        title={canBuy < BUY_MIN ? 'Not enough points: catch some gulls first' : undefined}
                      >
                        sit in
                      </button>
                      {canBuy < BUY_MIN && <small className="warn-text">you need at least {BUY_MIN} ~v~ to sit in</small>}
                    </>
                  )}
                </div>
              </div>
            ) : (
              <small className="muted bj-full">this table is full: you are watching</small>
            )}
          </>
        )}
      </div>
    </div>
  )
}
