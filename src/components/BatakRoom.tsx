import { useEffect, useRef, useState } from 'react'
import DeckCardView from './DeckCardView'
import { HANDS, MAX_BID, MIN_BID, SEATS, SUITS, TURN_MS, power, running, winning, type Action, type BatakView, type Card, type Suit } from '../games/batak'
import type { TableInfo } from './GameRoom'

/** Batak table (rules: src/games/batak.ts): me at the bottom, the next player on my right,
 *  the trick in the middle. Free seats are bots. You stay in your voice room. */

type Props = {
  table: TableInfo
  /** the game as I may see it (null = waiting for the table's host) */
  view: BatakView | null
  isHost: boolean
  /** nobody runs the table right now */
  hostGone: boolean
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points (for the bet box) */
  myPoints: number
}

const SIGN: Record<Suit, string> = { spades: '♠', hearts: '♥', clubs: '♣', diamonds: '♦' }
const Sign = ({ suit }: { suit: Suit }) => (
  <span className={`bt-sign ${suit}`} aria-label={suit}>
    {SIGN[suit]}
  </span>
)
const PLACES = ['bottom', 'right', 'top', 'left'] as const
const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

/** my cards: by suit (black / red in turns, the trump first), high to low */
function sortHand(hand: Card[], trump: Suit | null) {
  const order = trump ? [...SUITS.slice(SUITS.indexOf(trump)), ...SUITS.slice(0, SUITS.indexOf(trump))] : SUITS
  return [...hand].sort((a, b) => order.indexOf(a.suit) - order.indexOf(b.suit) || power(b) - power(a))
}

export default function BatakRoom({ table, view, isHost, hostGone, onAction, onLeave, myPoints }: Props) {
  const phase = view?.phase ?? 'lobby'
  const seats = view?.seats ?? []
  const me = view ? seats[view.me] : undefined
  const base = view && view.me >= 0 ? view.me : 0
  const place = (seat: number) => PLACES[(seat - base + SEATS) % SEATS]
  const inGame = running(phase)
  const myTurn = !!view && view.me >= 0 && view.turn === view.me && (phase === 'bid' || phase === 'trump' || phase === 'play')
  const people = seats.filter((p) => !p.bot)
  const stake = view?.stake ?? 0
  const short = !!view && !view.fun && myPoints < stake
  const setStake = (v: number, fun = view?.fun ?? false) => onAction({ a: 'stake', stake: v, fun })

  /** one click = one card sent (the answer takes a moment) */
  const sent = useRef(0)
  const play = (c: Card) => {
    if (!view?.legal.includes(c.uid) || Date.now() - sent.current < 400) return
    sent.current = Date.now()
    onAction({ a: 'play', uid: c.uid })
  }

  // countdown for my own move, shown for the last seconds only
  const [, setBeat] = useState(0)
  const deadline = useRef({ key: '', at: 0 })
  const stepKey = view ? `${view.round}:${view.handNo}:${phase}:${view.turn}:${view.trick.length}:${view.hand.length}:${seats.map((p) => p.bid).join()}` : ''
  if (view && deadline.current.key !== stepKey) deadline.current = { key: stepKey, at: Date.now() + TURN_MS - view.age }
  useEffect(() => {
    if (!myTurn) return
    const t = window.setInterval(() => setBeat((b) => b + 1), 1000)
    return () => window.clearInterval(t)
  }, [myTurn])
  const left = Math.max(0, Math.ceil((deadline.current.at - Date.now()) / 1000))

  const turnName = view ? (seats[view.turn]?.name ?? '…') : ''
  const what = phase === 'bid' ? 'bid' : phase === 'trump' ? 'pick the trump' : 'play a card'
  const line =
    !view || !inGame
      ? ''
      : hostGone
        ? "the table's opener is gone, waiting for them to come back…"
      : phase === 'trick'
        ? `${view.took === view.me ? 'you take' : `${seats[view.took]?.name} takes`} the trick`
        : phase === 'score'
          ? ''
          : myTurn
            ? `> your turn: ${what}${left <= 15 ? ` · ${left}s` : ''}`
            : `${turnName} ${phase === 'bid' ? 'is bidding' : phase === 'trump' ? 'picks the trump' : 'is playing'}…`

  /** the small text in a player's box */
  const status = (i: number) => {
    const p = seats[i]
    if (phase === 'bid') return p.bid === null ? '…' : p.bid ? `bid ${p.bid}` : 'pass'
    return i === view!.bidder && phase !== 'trump' ? `${p.tricks} of ${view!.high}` : phase === 'trump' ? (i === view!.bidder ? `bid ${view!.high}` : 'pass') : `${p.tricks} ${p.tricks === 1 ? 'trick' : 'tricks'}`
  }

  /** the score board: always there during a game, top left */
  const sheet = view && (
    <table className="bt-sheet">
      <thead>
        <tr>
          <th>hand</th>
          {seats.map((p) => (
            <th key={p.pid} className={p === me ? 'mine' : ''} title={p.name}>
              {p.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {view.sheet.map((row, k) => (
          <tr key={k} className={phase === 'score' && k === view.sheet.length - 1 ? 'new' : ''}>
            <td className="muted">{k + 1}</td>
            {row.map((n, i) => (
              <td key={i} className={n < 0 ? 'lose-text' : ''}>
                {signed(n)}
              </td>
            ))}
          </tr>
        ))}
        <tr className="bt-total">
          <td>total</td>
          {seats.map((p) => (
            <td key={p.pid}>{p.total}</td>
          ))}
        </tr>
      </tbody>
    </table>
  )

  const top = Math.max(...seats.map((p) => p.total))
  const first = seats.filter((p) => p.total === top)
  const paid = view ? seats.filter((p) => view.payouts[p.pid]) : []
  const myWin = me && view ? (view.payouts[me.pid] ?? 0) : 0

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${view.fun ? 'for fun' : inGame || phase === 'end' ? `pot ${view.pot} ~v~` : `${stake} ~v~ each`}`}
            {view && inGame && ` · hand ${view.handNo} of ${HANDS}`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <button className="btn ghost" onClick={onLeave}>
          Leave
        </button>
      </div>

      <div className="game-board bt-board">
        {!view ? (
          <div className="hand-empty muted">connecting to the table…</div>
        ) : phase === 'lobby' ? (
          <>
            <div className="opponents">
              {Array.from({ length: SEATS }, (_, i) => (
                <div key={i} className="opp">
                  <div className="opp-name">{seats[i]?.name ?? 'bot'}</div>
                  <small className={seats[i]?.inn ? '' : 'muted'}>{seats[i] ? (seats[i].inn ? 'in' : 'deciding…') : 'free seat'}</small>
                </div>
              ))}
            </div>
            <div className="bet-box">
              {isHost && (
                <button
                  className="fun-toggle"
                  onClick={() => setStake(stake, !view.fun)}
                  title={view.fun ? 'Play with a pot again' : 'Play just for fun: no stake, no pot'}
                >
                  {view.fun ? 'bet' : 'for fun'}
                </button>
              )}
              {view.fun ? (
                <div className="bet-title">no stake · just for fun</div>
              ) : (
                <>
                  <div className="bet-title">stake per player</div>
                  <div className="bet-row">
                    {isHost && (
                      <button className="btn ghost stake-down" onClick={() => setStake(stake - (stake > 10 ? 5 : 1))} disabled={stake <= 1}>
                        -
                      </button>
                    )}
                    <span className="bet-amount">{stake} ~v~</span>
                    {isHost && (
                      <button className="btn ghost stake-up" onClick={() => setStake(stake + (stake >= 10 ? 5 : 1))}>
                        +
                      </button>
                    )}
                  </div>
                  <small className="muted">
                    you have {myPoints} ~v~ · the best player takes {stake * people.length} ~v~
                  </small>
                  {!isHost && <small className="muted">the table's opener sets the stake</small>}
                </>
              )}
              {me ? (
                <button
                  className={`btn in-btn ${me.inn ? 'ghost' : ''}`}
                  onClick={() => onAction({ a: 'in', value: !me.inn })}
                  disabled={!me.inn && short}
                  title={!me.inn && short ? 'Not enough points: catch some gulls first' : undefined}
                >
                  {me.inn ? 'out' : "I'm in"}
                </button>
              ) : (
                <small className="muted">this table is full</small>
              )}
              {me && !me.inn && short && <small className="warn-text">not enough points for this stake</small>}
              <small className="muted">
                {HANDS} hands · starts when everyone at the table is in{people.length < SEATS ? ` · bots take the free seats (${SEATS - people.length})` : ''}
              </small>
            </div>
            <div className="bt-rules muted">
              Bid how many tricks you will take ({MIN_BID}-{MAX_BID}); the highest bid picks the trump and leads. Follow the suit and beat it if you can; no
              card of that suit: play a trump. Bid reached = your tricks as points, not reached = minus the bid. The others get their tricks, but no trick at
              all = minus the bid.
            </div>
          </>
        ) : (
          <>
            <div className="bt-table">
              {sheet}
              {seats.map((p, i) => (
                <div key={p.pid} data-pid={p.pid} className={`opp bt-seat ${place(i)} ${phase !== 'end' && phase !== 'score' && phase !== 'trick' && view.turn === i ? 'turn' : ''}`}>
                  <div className="opp-name">
                    {p.name}
                    {p.away && <small className="muted"> (bot plays)</small>}
                  </div>
                  <small>
                    {phase === 'end' ? '' : `${status(i)} · `}
                    <span className={p.total < 0 ? 'lose-text' : 'muted'}>{p.total} pts</span>
                  </small>
                  {i === view.bidder && view.trump && phase !== 'end' && (
                    <span className="bt-trump" title={`${p.name} bid ${view.high}, trump: ${view.trump}`}>
                      {view.high} <Sign suit={view.trump} />
                    </span>
                  )}
                </div>
              ))}

              <div className="bt-middle">
                {(phase === 'play' || phase === 'trick') &&
                  view.trick.map((t, k) => (
                    <div
                      key={t.card.uid}
                      className={`bt-played ${place(t.seat)} ${phase === 'trick' ? `take to-${place(view.took)} ${t.seat === view.took ? 'best' : ''}` : ''} ${t.card.suit === view.trump ? 'trump' : ''}`}
                    >
                      {/* gold (the poker outline) = the card that wins now, silver = every other trump */}
                      <DeckCardView
                        face={t.card}
                        scale={0.41}
                        sharp
                        className={k === winning(view.trick, view.trump) ? 'pk-mine' : t.card.suit === view.trump ? 'bt-silver' : ''}
                      />
                    </div>
                  ))}
                {phase === 'bid' && (
                  <div className="bt-box">
                    <div className="bet-title">{view.high ? `highest bid: ${view.high} (${seats[view.bidder]?.name})` : 'no bid yet'}</div>
                    {myTurn ? (
                      <>
                        <div className="bt-bids">
                          {Array.from({ length: MAX_BID - MIN_BID + 1 }, (_, k) => k + MIN_BID).map((n) => (
                            <button key={n} className="btn ghost" disabled={n <= view.high} onClick={() => onAction({ a: 'bid', n })}>
                              {n}
                            </button>
                          ))}
                        </div>
                        <button className="btn" onClick={() => onAction({ a: 'bid', n: 0 })}>
                          pass
                        </button>
                        {view.dealer === view.me && !view.high && <small className="muted">you are the dealer: if everyone passes, you play {MIN_BID}</small>}
                      </>
                    ) : null}
                  </div>
                )}
                {phase === 'trump' && (
                  <div className="bt-box">
                    <div className="bet-title">{myTurn ? `you play ${view.high} · pick the trump` : `${turnName} plays ${view.high}`}</div>
                    {myTurn && (
                      <div className="bt-bids">
                        {SUITS.map((suit) => (
                          <button key={suit} className="btn ghost bt-suit" onClick={() => onAction({ a: 'trump', suit })} title={suit}>
                            <Sign suit={suit} /> {view.hand.filter((c) => c.suit === suit).length}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {phase === 'score' && (
                  <div className="bt-box">
                    <div className="bet-title">
                      {seats[view.bidder]?.name} bid {view.high} and took {seats[view.bidder]?.tricks}
                    </div>
                    <small className="muted">{view.handNo < HANDS ? 'next hand in a moment…' : 'final result in a moment…'}</small>
                  </div>
                )}
                {phase === 'end' && (
                  <div className="bt-box">
                    <div className="result-title">
                      <b>{first.map((p) => p.name).join(' + ')}</b> won
                    </div>
                    {!view.fun && paid.length > 0 && (
                      <small className="muted">
                        {first.some((p) => p.bot) && 'bots win no points · '}
                        pot: {paid.map((p) => `${p.name} +${view.payouts[p.pid]} ~v~`).join(', ')}
                      </small>
                    )}
                    {!view.fun && me && <div className={myWin ? 'win-amount' : 'lose-amount'}>{myWin ? `+${myWin}` : `-${stake}`} ~v~</div>}
                    {me && (
                      <button className="btn ghost again-btn" onClick={() => onAction({ a: 'again' })}>
                        new game
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {line && (
              <div className={`turn-line ${myTurn ? 'mine' : ''}`} aria-live="polite">
                {line}
              </div>
            )}
            {me && inGame && phase !== 'score' && (
              <div className={`my-area ${myTurn ? 'turn' : ''}`}>
                {view.trump && (
                  <div className="bt-big-trump">
                    <Sign suit={view.trump} />
                    <small className="muted">trump</small>
                  </div>
                )}
                <div className="hand bt-hand">
                  {sortHand(view.hand, view.trump).map((c) => {
                    const ok = view.legal.includes(c.uid)
                    return (
                      <button
                        key={c.uid}
                        className={`hand-slot bt-card ${ok ? 'playable' : ''} ${myTurn && phase === 'play' && !ok ? 'blocked' : ''}`}
                        onClick={() => play(c)}
                        aria-disabled={!ok}
                        aria-label={`${c.rank} of ${c.suit}`}
                      >
                        <DeckCardView face={c} scale={0.6} />
                        <span className="bt-tag">
                          <Sign suit={c.suit} />
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
