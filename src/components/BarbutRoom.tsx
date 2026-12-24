import { useEffect, useRef, useState } from 'react'
import { BB_MAX_PLAYERS, BUY_MAX, BUY_MIN, CALL_MS, BET_MS, FUN_CHIPS, TURN_MS, act, canPlay, emptyState, isView, maxBet, outcomeOf, running, setSeats, tick, viewFor, type Action, type BarbutState, type BarbutView } from '../games/barbut'
import type { Rules } from '../games/useTable'
import type { TableInfo } from './GameRoom'
import ChipStack from './ChipStack'
import DiceTray from './DiceTray'

/** Barbut table (rules: src/games/barbut.ts): sit in with chips; every hand one player says the
 *  bet, the others call or pass, the chips lie in the middle, then the dice decide. */

export const BARBUT: Rules<BarbutState, BarbutView, Action> = {
  kind: 'barbut',
  emptyState,
  running: (p) => p !== 'wait' && p !== 'end',
  setSeats,
  tick,
  act,
  viewFor,
  isView,
  seated: (s) => s.players.filter((p) => !p.bot),
  paidIn: (v) => (!v.fun && running(v.phase) ? (v.players[v.me]?.put ?? 0) : 0),
  history: (v) => v.history,
  onPoints: (v, points) => {
    const me = v.players[v.me]
    return !v.fun && me && me.stack > points && !(running(v.phase) && me.put > 0) ? { a: 'cap', max: points } : null
  },
}

const CHIPS = [1, 5, 10, 20, 50, 100]

type Props = {
  table: TableInfo
  /** the game as I see it (null = waiting for the table's host) */
  view: BarbutView | null
  isHost: boolean
  /** nobody runs the table right now */
  hostGone: boolean
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points (= my chips) */
  myPoints: number
  /** I am deafened: no dice sound */
  quiet: boolean
}

/** pick an amount: type it or press a chip */
function Amount({ value, set, min, max, label }: { value: number; set: (n: number) => void; min: number; max: number; label: string }) {
  return (
    <div className="bb-amount">
      <input
        className="bet-input"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value || ''}
        aria-label={label}
        onChange={(e) => set(Math.max(0, Math.min(max, Math.floor(Number(e.target.value) || 0))))}
      />
      {CHIPS.filter((c) => c >= min).map((c) => (
        <button key={c} className="btn ghost chip" onClick={() => set(c)} disabled={c > max || c === value}>
          {c}
        </button>
      ))}
      <button className="btn ghost chip" onClick={() => set(max)} disabled={max < min || max === value}>
        max
      </button>
    </div>
  )
}

export default function BarbutRoom({ table, view, isHost, hostGone, onAction, onLeave, myPoints, quiet }: Props) {
  /** the throw whose dice already stopped on MY screen: the result is not told earlier */
  const [rested, setRested] = useState(0)
  const canBuy = Math.min(BUY_MAX, myPoints)
  const [buy, setBuy] = useState(20)
  const [bet, setBet] = useState(5)

  const phase = view?.phase ?? 'wait'
  const players = view?.players ?? []
  const me = view ? players[view.me] : undefined
  const fun = !!view?.fun
  const stopped = !!view && rested === view.throwNo
  const turn = players.find((p) => p.pid === view?.turn)
  const mine = !!me && turn === me
  const myThrow = phase === 'throw' && mine
  const most = me ? maxBet(players, me.pid) : 0
  const myBet = Math.max(1, Math.min(bet, most))
  const unit = fun ? '' : ' ~v~'

  // the countdown of my own decision, shown for the last seconds
  const [, setBeat] = useState(0)
  const mustAct = !!me && ((phase === 'bet' && mine) || (phase === 'call' && canPlay(me) && !me.said) || myThrow)
  const limit = phase === 'bet' ? BET_MS : phase === 'call' ? CALL_MS : TURN_MS
  const stepKey = `${view?.round}:${phase}:${view?.turn}:${view?.throwNo}`
  const deadline = useRef({ key: '', at: 0 })
  if (view && deadline.current.key !== stepKey) deadline.current = { key: stepKey, at: Date.now() + limit - view.age }
  useEffect(() => {
    if (!mustAct) return
    const t = window.setInterval(() => setBeat((b) => b + 1), 1000)
    return () => window.clearInterval(t)
  }, [mustAct])
  const left = Math.max(0, Math.ceil((deadline.current.at - Date.now()) / 1000))
  const clock = mustAct && left <= 10 ? ` · ${left}s` : ''

  const who = mine ? 'you' : (turn?.name ?? '…')
  let line = ''
  let tone = ''
  if (view) {
    if (hostGone) line = "the table's opener is gone, waiting for them to come back…"
    else if (phase === 'wait') line = me?.sitting ? 'waiting for another player to sit in…' : ''
    else if (phase === 'bet') line = mine ? `> your dice: how much do you bet?${clock}` : `${who} ${turn?.bot ? 'is' : 'is'} choosing the bet…`
    else if (phase === 'call') line = mustAct ? `> ${turn?.name} bets ${view.stake}${unit}${clock}` : 'waiting for the others…'
    else if (phase === 'throw') line = myThrow ? (view.holding ? 'let go to throw' : `> your turn: hold the dice, shake, let go${clock}`) : `${who} ${view.holding ? 'shakes the dice…' : 'has the dice'}`
    else if (phase === 'roll' && stopped && view.last) {
      const o = outcomeOf(view.last.values)
      line = o === 'win' ? `${who} ${mine ? 'win' : 'wins'}!` : o === 'lose' ? `${who} ${mine ? 'are' : 'is'} out` : 'nothing · next player'
      tone = o === 'win' ? 'bb-win' : o === 'lose' ? 'lose-text' : ''
    } else if (phase === 'end') {
      const w = players.find((p) => p.pid === view.winner)
      line = w ? `${w === me ? 'you take' : `${w.name} takes`} ${view.pot}${unit}` : 'nobody takes the pot'
      tone = me && me.put > 0 && w !== me ? 'lose-text' : 'bb-win'
    }
    if (mustAct) tone = 'mine'
  }

  const status = (p: (typeof players)[number]): [string, string] => {
    if (!p.sitting && !p.put) return [p.stack ? 'sits out' : 'not in', 'muted']
    if (phase === 'end' && p.put > 0) return p.pid === view!.winner ? [`+${view!.pot - p.put}`, ''] : [`-${p.put}`, 'lose-text']
    if (running(phase)) return p.out ? ['out', 'lose-text'] : p.put ? [`bet ${p.put}`, ''] : ['passes', 'muted']
    if (phase === 'call') return p.said === 'bet' ? [`bets ${view!.stake}`, ''] : p.said === 'call' ? ['calls', ''] : p.said === 'pass' ? ['passes', 'muted'] : ['thinking…', 'muted']
    if (phase === 'bet' && p === turn) return ['bets', '']
    return ['ready', 'muted']
  }

  const canStand = !!me && (me.sitting || me.stack > 0) && !(running(phase) && me.put > 0)

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${fun ? 'for fun, play chips' : 'chips = points'}`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <span className="game-bar-right">
          {isHost && view && !running(phase) && (
            <button className="btn ghost" onClick={() => onAction({ a: 'fun', value: !fun })} title={fun ? 'Play with points again (everyone sits in again)' : 'Play chips, no points; alone you play a bot'}>
              {fun ? 'play with points' : 'for fun'}
            </button>
          )}
          {canStand && (
            <button className="btn ghost" onClick={() => onAction({ a: 'sit', value: false })} title="Leave the game, keep watching">
              stand up
            </button>
          )}
          <button className="btn ghost" onClick={onLeave}>
            Leave
          </button>
        </span>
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
              {players.map((p) => {
                const [text, look] = status(p)
                const active = (phase === 'bet' || running(phase)) && p === turn
                return (
                  <div key={p.pid} data-pid={p.pid} className={`opp bb-seat ${active ? 'turn' : ''} ${(running(phase) && !p.put) || p.out || !p.sitting ? 'gone' : ''} ${phase === 'end' && p.pid === view.winner ? 'winner' : ''}`}>
                    <div className="opp-name">{p.name}</div>
                    <small>
                      <b className="bj-num">{p.stack}</b> · <span className={look}>{text}</span>
                    </small>
                  </div>
                )
              })}
            </div>

            <div className="bb-tray">
              <DiceTray
                count={2}
                last={view.last}
                throwNo={view.throwNo}
                age={phase === 'roll' ? view.age : 99999}
                mine={myThrow}
                shaking={phase === 'throw' && !myThrow && view.holding}
                onHold={(value) => onAction({ a: 'hold', value })}
                onThrow={(how) => onAction({ a: 'throw', ...how })}
                onRest={setRested}
                quiet={quiet}
              />
              {view.pot > 0 && phase !== 'end' && (
                <div className="bb-pot" aria-label={`pot ${view.pot}`}>
                  <ChipStack amount={view.pot} />
                  <span>
                    pot <b className="bj-num">{view.pot}</b>
                  </span>
                </div>
              )}
            </div>

            <div className="bb-panel">
              {line && (
                <div className={`turn-line ${tone}`} aria-live="polite">
                  {line}
                </div>
              )}
              {!me ? (
                <small className="muted">this table is full: you are watching</small>
              ) : !me.sitting && !(running(phase) && me.put > 0) ? (
                me.stack > 0 ? (
                  <button className="btn" onClick={() => onAction({ a: 'sit', value: true })}>
                    back in ({me.stack}
                    {unit})
                  </button>
                ) : fun ? (
                  <button className="btn in-btn" onClick={() => onAction({ a: 'sit', value: true })}>
                    sit in · {FUN_CHIPS} play chips
                  </button>
                ) : canBuy < BUY_MIN ? (
                  <small className="warn-text">you need at least {BUY_MIN} ~v~ to sit in</small>
                ) : (
                  <div className="bb-row">
                    <Amount value={Math.min(buy, canBuy)} set={setBuy} min={BUY_MIN} max={canBuy} label="chips to sit in with" />
                    <button className="btn in-btn" disabled={Math.min(buy, canBuy) < BUY_MIN} onClick={() => onAction({ a: 'sit', value: true, buyIn: Math.min(buy, canBuy) })}>
                      sit in
                    </button>
                    <small className="muted">
                      you have {myPoints} ~v~ · 2–{BB_MAX_PLAYERS} players
                    </small>
                  </div>
                )
              ) : phase === 'bet' && mine ? (
                <div className="bb-row">
                  <Amount value={bet > most ? most : bet} set={setBet} min={1} max={most} label="my bet" />
                  <button className="btn bet-btn" disabled={!bet || most < 1} onClick={() => onAction({ a: 'bet', amount: myBet })}>
                    bet {myBet}
                  </button>
                </div>
              ) : phase === 'call' && canPlay(me) && !me.said ? (
                <div className="bb-row">
                  <button className="btn call-btn" onClick={() => onAction({ a: 'call', value: true })}>
                    call {view.stake}
                  </button>
                  <button className="btn ghost pass-btn" onClick={() => onAction({ a: 'call', value: false })}>
                    pass
                  </button>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
