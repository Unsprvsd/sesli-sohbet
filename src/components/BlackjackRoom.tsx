import { useEffect, useRef, useState } from 'react'
import DeckCardView, { deckCardSize } from './DeckCardView'
import { MAX_BET, MIN_BET, total, type Action, type Card, type BjView, type PlayerView } from '../games/blackjack'
import type { TableInfo } from './GameRoom'

/** Blackjack table: you against the house (the dealer). You stay in your voice room.
 *  The game itself runs in the browser of whoever opened the table (src/games/blackjack.ts). */

type Props = {
  table: TableInfo
  myName: string
  /** my seat id at the table */
  pid: string
  /** the game as I may see it (null = waiting for the table's host) */
  view: BjView | null
  /** when that view arrived (ms), for the countdown */
  viewAt: number
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points (for the bets) */
  myPoints: number
}

const CHIPS = [1, 5, 10, 25, 50]
/** time between two dealt cards (ms), and the pause before a dealer blackjack is turned over */
const DEAL_STEP = 260
const HOLD_MS = 900
const BACK = { suit: 'spades', rank: 'back' } as const

/** what the player won or lost on this hand (points, + or -) */
const net = (p: PlayerView) => p.payout - p.bet

function statusOf(p: PlayerView, view: BjView): { text: string; tone: '' | 'win' | 'lose' | 'muted' } {
  if (view.phase === 'bet') return p.ready ? { text: `ready · ${p.bet} ~v~`, tone: '' } : { text: `betting · ${p.bet} ~v~`, tone: 'muted' }
  if (!p.inRound) return { text: 'watching', tone: 'muted' }
  if (view.phase === 'end') {
    const n = net(p)
    switch (p.result) {
      case 'blackjack': return { text: `blackjack +${n} ~v~`, tone: 'win' }
      case 'win': return { text: `won +${n} ~v~`, tone: 'win' }
      case 'push': return { text: 'push · bet back', tone: '' }
      case 'bust': return { text: `bust -${p.bet} ~v~`, tone: 'lose' }
      default: return { text: `lost -${p.bet} ~v~`, tone: 'lose' }
    }
  }
  if (p.result === 'blackjack') return { text: 'blackjack!', tone: 'win' }
  if (p.result === 'bust') return { text: 'bust', tone: 'lose' }
  if (p.stood) return { text: 'stands', tone: 'muted' }
  if (view.turn === p.pid) return { text: 'thinking…', tone: '' }
  return { text: 'waiting', tone: 'muted' }
}

export default function BlackjackRoom({ table, myName, pid, view, viewAt, onAction, onLeave, myPoints }: Props) {
  const players = view?.players ?? []
  const me = players.find((p) => p.pid === pid)
  const phase = view?.phase ?? 'bet'
  const myTurn = phase === 'play' && view?.turn === pid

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

  // the more people at the table, the smaller their cards, so everybody fits on the screen
  const seatScale = players.length <= 2 ? 0.5 : players.length === 3 ? 0.44 : 0.36
  const seatOverlap = -Math.round(deckCardSize(seatScale).w * 0.45)
  const bet = me?.bet ?? 0
  const short = !!me && myPoints < bet
  const setBet = (n: number) => onAction({ a: 'bet', amount: Math.max(MIN_BET, Math.min(MAX_BET, n)) })
  const readyCount = players.filter((p) => p.ready).length
  // the typed text of the bet box (so it can be empty while typing); follows the real bet when that changes
  const [betText, setBetText] = useState(String(bet))
  useEffect(() => setBetText(String(bet)), [bet])
  const canBet = Math.min(MAX_BET, Math.max(myPoints, MIN_BET))

  // ---- dealing animation: the first two cards fly in one by one (players in turn, then the dealer, twice)
  const dealt = players.filter((p) => p.inRound)
  const dealDelay = (seat: number, cardIndex: number) => (cardIndex < 2 ? (cardIndex * (dealt.length + 1) + seat) * DEAL_STEP : 0)
  const dealMs = 2 * (dealt.length + 1) * DEAL_STEP + 400

  // dealer blackjack ends the hand at once: keep the second card face down until the dealing is over, then turn it
  const seenRound = useRef('')
  const hold = useRef({ round: '', until: 0 })
  if (view && view.round !== seenRound.current) {
    seenRound.current = view.round
    if (view.phase === 'end' && view.dealer.length === 2 && view.dealer.every((c) => c !== null)) {
      hold.current = { round: view.round, until: Date.now() + dealMs + HOLD_MS }
    }
  }
  const [, setTick] = useState(0)
  const holdUntil = view && hold.current.round === view.round ? hold.current.until : 0
  useEffect(() => {
    if (!holdUntil) return
    const wait = holdUntil - Date.now()
    if (wait <= 0) return
    const t = window.setTimeout(() => setTick((n) => n + 1), wait + 20)
    return () => window.clearTimeout(t)
  }, [holdUntil])
  const holding = holdUntil > Date.now()

  const message = !view
    ? ''
    : phase === 'bet'
      ? readyCount === 0
        ? 'place your bets'
        : `${readyCount} of ${players.length} ready${left ? ` · deal in ${left}s` : ''}`
      : phase === 'play'
        ? view.turn
          ? `${players.find((p) => p.pid === view.turn)?.name ?? ''}'s turn${left ? ` · ${left}s` : ''}`
          : 'dealer plays…'
        : holding
          ? 'dealer turns the card…'
          : `next bets in ${left}s`

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${players.length} ${players.length === 1 ? 'player' : 'players'} · against the house`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <span className="game-bar-right">
          <button className="btn ghost" onClick={onLeave}>
            Leave
          </button>
        </span>
      </div>

      <div className="game-board bj-board">
        {!view ? (
          <div className="hand-empty muted">connecting to the table…</div>
        ) : (
          <>
            {/* the dealer */}
            <div className="bj-dealer">
              <div className="bj-label">
                dealer
                {view.dealer.length > 0 && (
                  <small className="muted">
                    {' · '}
                    <b className="bj-num">{holding ? total(view.dealer.slice(0, 1) as Card[]) : view.dealerTotal}</b>
                    {(holding || view.dealer.some((c) => c === null)) && ' + ?'}
                  </small>
                )}
              </div>
              <div className="bj-hand">
                {view.dealer.length === 0 ? (
                  <div className="bj-slot-empty" />
                ) : (
                  view.dealer.map((c0, i) => {
                    const c = holding && i === 1 ? null : c0 // held back: still face down
                    // a card that is turned over (2nd card) flips, every other new card flies in
                    const flip = !!c && i === 1
                    return (
                      <DeckCardView
                        key={c ? c.uid : `h${i}`}
                        face={c ?? BACK}
                        scale={0.6}
                        className={flip ? 'flip-in' : 'deal-in dealer-in'}
                        style={{ ['--d' as string]: `${flip ? 0 : dealDelay(dealt.length, i)}ms` }}
                      />
                    )
                  })
                )}
              </div>
            </div>

            <div className="bj-message">{message}</div>

            {/* my controls */}
            {me ? (
              <div className={`bj-controls ${myTurn ? 'turn' : ''}`}>
                {phase === 'bet' && (
                  <>
                    <div className="bet-title">your bet</div>
                    <div className="bet-row">
                      <input
                        className="bet-input"
                        inputMode="numeric"
                        value={betText}
                        disabled={me.ready}
                        aria-label="bet amount"
                        onChange={(e) => {
                          const t = e.target.value.replace(/\D/g, '').slice(0, 4)
                          setBetText(t)
                          if (t) setBet(Number(t))
                        }}
                        onBlur={() => setBetText(String(bet))}
                      />
                      <span className="bet-amount">~v~</span>
                    </div>
                    <div className="bj-chips">
                      {CHIPS.map((c) => (
                        <button key={c} className="btn ghost chip" onClick={() => setBet(c)} disabled={me.ready || c > canBet || bet === c}>
                          {c}
                        </button>
                      ))}
                      {myPoints >= MIN_BET && (
                        <button className="btn ghost chip" onClick={() => setBet(canBet)} disabled={me.ready || bet === canBet}>
                          max
                        </button>
                      )}
                    </div>
                    <small className="muted">
                      you have <b className="bj-num">{myPoints}</b> ~v~ · a win pays 1:1, blackjack 3:2
                    </small>
                    <button
                      className={`btn in-btn ${me.ready ? 'ghost' : ''}`}
                      onClick={() => onAction({ a: 'ready', value: !me.ready })}
                      disabled={!me.ready && (short || myPoints < MIN_BET)}
                      title={!me.ready && (short || myPoints < MIN_BET) ? 'Not enough points: catch some gulls first' : undefined}
                    >
                      {me.ready ? 'cancel' : 'deal me in'}
                    </button>
                    {!me.ready && (short || myPoints < MIN_BET) && <small className="warn-text">not enough points for this bet</small>}
                  </>
                )}
                {phase === 'play' && (
                  <>
                    <div className="bet-title">
                      {me.inRound ? (
                        <>
                          you have <b className="bj-num">{me.total}</b>
                        </>
                      ) : (
                        'you join the next hand'
                      )}
                    </div>
                    {myTurn ? (
                      <div className="bj-actions">
                        <button className="btn" onClick={() => onAction({ a: 'hit' })}>
                          hit
                        </button>
                        <button className="btn ghost" onClick={() => onAction({ a: 'stand' })}>
                          stand
                        </button>
                      </div>
                    ) : (
                      <small className="muted">{me.inRound ? (me.stood ? 'waiting for the others…' : 'wait for your turn') : 'watching this hand'}</small>
                    )}
                  </>
                )}
                {phase === 'end' && !holding && (
                  <>
                    {me.inRound ? (
                      <div className={net(me) > 0 ? 'win-amount' : net(me) < 0 ? 'lose-amount' : 'bet-title'}>
                        {net(me) > 0 ? `+${net(me)} ~v~` : net(me) < 0 ? `${net(me)} ~v~` : 'push · bet back'}
                      </div>
                    ) : (
                      <div className="bet-title">you join the next hand</div>
                    )}
                    <button className="btn ghost again-btn" onClick={() => onAction({ a: 'again' })}>
                      next hand
                    </button>
                  </>
                )}
              </div>
            ) : (
              <small className="muted bj-full">this table is full: you are watching</small>
            )}

            {/* the players */}
            <div className="bj-seats">
              {players.map((p) => {
                const st = holding && p.inRound ? { text: 'waiting', tone: 'muted' as const } : statusOf(p, view)
                const seat = dealt.findIndex((d) => d.pid === p.pid)
                return (
                  <div
                    key={p.pid}
                    className={`bj-seat ${view.turn === p.pid ? 'turn' : ''} ${p.pid === pid ? 'me' : ''} ${p.inRound ? '' : 'out'}`}
                  >
                    <div className="opp-name">
                      {view.turn === p.pid && <span className="turn-mark">&gt; </span>}
                      {p.pid === pid ? <b className="bj-you">you</b> : p.name}
                      {p.inRound && p.hand.length > 0 && <small className="muted"> · {p.total}</small>}
                    </div>
                    <div className="bj-hand small" style={{ ['--ov' as string]: `${seatOverlap}px` }}>
                      {p.inRound &&
                        p.hand.map((c, i) => (
                          <DeckCardView
                            key={c.uid}
                            face={c}
                            scale={seatScale}
                            className="deal-in"
                            style={{ ['--d' as string]: `${dealDelay(seat, i)}ms` }}
                          />
                        ))}
                    </div>
                    <small className={st.tone === 'win' ? 'win-text' : st.tone === 'lose' ? 'lose-text' : st.tone === 'muted' ? 'muted' : ''}>{st.text}</small>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
