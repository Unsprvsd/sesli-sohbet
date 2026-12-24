import { useEffect, useState } from 'react'
import { BB_MAX_PLAYERS, act, emptyState, isView, outcomeOf, running, setSeats, tick, viewFor, type Action, type BarbutState, type BarbutView } from '../games/barbut'
import type { Rules } from '../games/useTable'
import type { TableInfo } from './GameRoom'
import DiceTray from './DiceTray'

/** Barbut table (rules: src/games/barbut.ts): the players on top, the dice tray in the middle.
 *  Whoever has the turn shakes and throws; everyone sees the same dice. */

export const BARBUT: Rules<BarbutState, BarbutView, Action> = {
  kind: 'barbut',
  emptyState,
  running,
  setSeats,
  tick,
  act,
  viewFor,
  isView,
  seated: (s) => s.players.filter((p) => !p.bot && !p.out),
  amIn: (v) => !!v.players[v.me]?.inn,
}

type Props = {
  table: TableInfo
  /** the game as I see it (null = waiting for the table's host) */
  view: BarbutView | null
  isHost: boolean
  /** nobody runs the table right now */
  hostGone: boolean
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points (for the bet box) */
  myPoints: number
  /** I am deafened: no dice sound */
  quiet: boolean
}

export default function BarbutRoom({ table, view, isHost, hostGone, onAction, onLeave, myPoints, quiet }: Props) {
  /** the throw whose dice already stopped on MY screen: the result is not told earlier */
  const [rested, setRested] = useState(0)
  const round = view?.round ?? ''
  useEffect(() => setRested(0), [round])

  const phase = view?.phase ?? 'lobby'
  const players = view?.players ?? []
  const me = view ? players[view.me] : undefined
  const inGame = running(phase)
  const stopped = !!view && rested === view.throwNo
  const myTurn = !!view && phase === 'throw' && view.turn === view.me
  const thrower = view ? players[view.turn] : undefined
  const stake = view?.stake ?? 0
  const short = !!view && !view.fun && myPoints < stake
  const setStake = (v: number, fun = view?.fun ?? false) => onAction({ a: 'stake', stake: v, fun })

  let line = ''
  let tone = ''
  if (view && inGame) {
    const who = view.turn === view.me ? 'you' : (thrower?.name ?? '…')
    if (hostGone) line = "the table's opener is gone, waiting for them to come back…"
    else if (phase === 'throw') {
      line = myTurn ? (view.holding ? 'let go to throw' : '> your turn: hold the dice, shake, let go') : `${who} ${view.holding ? 'shakes the dice…' : 'has the dice'}`
      tone = myTurn ? 'mine' : ''
    } else if (stopped && view.last) {
      const o = outcomeOf(view.last.values)
      const you = who === 'you'
      line = o === 'win' ? `${who} ${you ? 'win' : 'wins'}!` : o === 'lose' ? `${who} ${you ? 'are' : 'is'} out` : 'nothing · next player'
      tone = o === 'win' ? 'bb-win' : o === 'lose' ? 'lose-text' : ''
    }
  }
  const winner = view ? players.find((p) => p.pid === view.winner) : undefined
  const myWin = me && view ? (view.payouts[me.pid] ?? 0) : 0

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${view.fun ? 'for fun' : phase === 'lobby' ? `${stake} ~v~ each` : `pot ${view.pot} ~v~`}`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <button className="btn ghost" onClick={onLeave}>
          Leave
        </button>
      </div>

      <div className="game-board bb-board">
        {!view ? (
          <div className="hand-empty muted">connecting to the table…</div>
        ) : (
          <>
            {/* the rules, always there, top left */}
            <div className="bb-rules muted">
              <span>
                <b>wins</b> 3-3 5-5 6-6 6-5
              </span>
              <span>
                <b className="lose-text">out</b> 1-1 2-2 4-4 2-1
              </span>
              <span>
                <b className="muted">else</b> next player
              </span>
            </div>
            <div className="opponents">
              {players.map((p, i) => (
                <div key={p.pid} data-pid={p.pid} className={`opp bb-seat ${inGame && view.turn === i ? 'turn' : ''} ${p.out ? 'gone' : ''} ${phase === 'end' && p.pid === view.winner ? 'winner' : ''}`}>
                  <div className="opp-name">{p.name}</div>
                  <small className={p.out ? 'lose-text' : phase === 'lobby' && !p.inn ? 'muted' : ''}>
                    {phase === 'lobby' ? (p.inn ? 'in' : 'deciding…') : phase === 'end' ? (p.pid === view.winner ? 'won' : view.fun ? 'lost' : `-${stake} ~v~`) : p.out ? 'out' : view.turn === i ? 'throws' : 'waits'}
                  </small>
                </div>
              ))}
            </div>

            {phase === 'lobby' ? (
              <div className="bet-box">
                {isHost && (
                  <button className="fun-toggle" onClick={() => setStake(stake, !view.fun)} title={view.fun ? 'Play with a pot again' : 'Play just for fun: no stake, no pot'}>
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
                      you have {myPoints} ~v~ · winner takes {stake * players.length} ~v~
                    </small>
                    {!isHost && <small className="muted">the table's opener sets the stake</small>}
                  </>
                )}
                {me ? (
                  <button className={`btn in-btn ${me.inn ? 'ghost' : ''}`} onClick={() => onAction({ a: 'in', value: !me.inn })} disabled={!me.inn && short}>
                    {me.inn ? 'out' : "I'm in"}
                  </button>
                ) : (
                  <small className="muted">this table is full</small>
                )}
                {me && !me.inn && short && <small className="warn-text">not enough points for this stake</small>}
                <small className="muted">
                  {players.length > 1
                    ? 'the game starts when everyone at the table is in'
                    : view.fun
                      ? 'alone: a bot plays with you'
                      : `waiting for another player (2–${BB_MAX_PLAYERS}) · alone: press "for fun" to play a bot`}
                </small>
              </div>
            ) : (
              <>
                <div className="bb-tray">
                  <DiceTray
                    key={round}
                    count={2}
                    last={view.last}
                    throwNo={view.throwNo}
                    age={phase === 'roll' ? view.age : 99999}
                    mine={myTurn}
                    shaking={phase === 'throw' && !myTurn && view.holding}
                    onHold={(value) => onAction({ a: 'hold', value })}
                    onThrow={(how) => onAction({ a: 'throw', ...how })}
                    onRest={setRested}
                    quiet={quiet}
                  />
                </div>
                {phase === 'end' ? (
                  // under the tray, so the last throw stays visible
                  <div className="bb-result">
                    <span className="result-title">
                      <b>{winner?.name ?? 'nobody'}</b> won
                    </span>
                    {!view.fun && me && <span className={myWin ? 'win-amount' : 'lose-amount'}>{myWin ? `+${myWin}` : `-${stake}`} ~v~</span>}
                    {me && (
                      <button className="btn ghost again-btn" onClick={() => onAction({ a: 'again' })}>
                        new game
                      </button>
                    )}
                  </div>
                ) : (
                  <div className={`turn-line bb-line ${tone}`} aria-live="polite">
                    {line}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}
