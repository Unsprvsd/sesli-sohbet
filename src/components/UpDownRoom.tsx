import { useEffect, useRef, useState } from 'react'
import { CandleChart, dirColor, moveOf, priceAt } from '../ascii/scenes/candles'
import { NEXT } from '../games/coins'
import { BET_MS, CANDLE_MS, MAX_BET, RUN_MS, act, emptyState, isView, priceOf, running, setSeats, tick, viewFor, wayOf, type Action, type Dir, type UpDownState, type UpDownView } from '../games/updown'
import type { Rules } from '../games/useTable'
import { ChipButton, fontOf, useCanvas } from './RouletteRoom'
import type { TableInfo } from './GameRoom'

/** Up / Down table (rules: src/games/updown.ts): will the coin be higher or lower after the next
 *  candles? Everybody sees the same chart. You stay in your voice room. */

export const UPDOWN_RULES: Rules<UpDownState, UpDownView, Action> = {
  kind: 'updown',
  emptyState,
  running,
  setSeats,
  tick,
  act,
  viewFor,
  isView,
  seated: (s) => s.players,
  paidIn: (v) => (running(v.phase) ? (v.players[v.me]?.bet?.amount ?? 0) : 0),
  history: (v) => v.history,
  onPoints: (v, points) => (v.phase === 'bet' && (v.players[v.me]?.bet?.amount ?? 0) > points ? { a: 'cap', max: Math.max(0, points) } : null),
}

type Props = {
  table: TableInfo
  /** the game (null = waiting for the table's host) */
  view: UpDownView | null
  /** nobody runs the table right now */
  hostGone: boolean
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points */
  myPoints: number
}

const CHIPS = [1, 5, 10, 25, 100]
const STAKE_KEY = 'sesli-sohbet:updown'
const SIGN: Record<Dir, string> = { up: '▲', down: '▼' }

type Clock = React.RefObject<{ at: number }>
/** how many new candles MY screen shows */
const doneOf = (v: UpDownView, at: number) => (v.phase === 'bet' ? 0 : v.phase === 'end' ? NEXT : Math.min(NEXT, Math.max(0, Date.now() - at) / CANDLE_MS))

/** the picture (it only exists once the game is there) */
function Chart({ view, clock }: { view: UpDownView; clock: Clock }) {
  const chart = useRef<CandleChart | null>(null)
  const ref = useCanvas((g, w, h, dt) => {
    const p = view.piece
    if (!p) return
    const c = (chart.current ??= new CandleChart(fontOf(ref.current!)))
    const done = doneOf(view, clock.current.at)
    c.draw(g, w, h, { piece: p, done, key: view.no }, dt)
    if (view.phase === 'bet') c.number(g, w, h, String(Math.max(0, Math.ceil((BET_MS - (Date.now() - clock.current.at)) / 1000))), '#ededed', p.coin)
    else {
      const m = moveOf(priceOf(p), priceAt(p, done))
      c.number(g, w, h, m.text, m.color, done >= NEXT ? `${p.coin} · ${new Date(p.at).toLocaleDateString()}` : p.coin)
    }
  })
  return <canvas ref={ref} className="av-sky" role="img" aria-label="the price chart" />
}

export default function UpDownRoom({ table, view, hostGone, onAction, onLeave, myPoints }: Props) {
  const [stake, setStake] = useState(() => {
    try {
      const n = Number(localStorage.getItem(STAKE_KEY) ?? 10)
      return Number.isInteger(n) && n >= 0 && n <= MAX_BET ? n : 10
    } catch {
      return 10
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(STAKE_KEY, String(stake))
    } catch {
      /* storage blocked */
    }
  }, [stake])

  // when this phase started on the host's clock; the earliest answer is the best one
  const clock = useRef({ key: '', at: 0 })
  if (view) {
    const key = `${view.no}:${view.phase}`, at = Date.now() - view.age
    if (clock.current.key !== key) clock.current = { key, at }
    else clock.current.at = Math.min(clock.current.at, at)
  }
  const phase = view?.phase ?? 'bet'
  // draw once more when my candles are done: then the result is told
  const [, setBeat] = useState(0)
  useEffect(() => {
    if (phase !== 'run') return
    const t = window.setTimeout(() => setBeat((b) => b + 1), Math.max(0, clock.current.at + RUN_MS - Date.now()) + 20)
    return () => window.clearTimeout(t)
  }, [phase, view?.no])

  const players = view?.players ?? []
  const me = view ? players[view.me] : undefined
  const over = !!view && phase !== 'bet' && doneOf(view, clock.current.at) >= NEXT
  const way = over && view?.piece ? wayOf(view.piece) : null
  const most = Math.max(0, Math.min(MAX_BET, me ? myPoints : 0))
  const amount = Math.min(stake, most)
  const canBet = !!me && !!view?.piece && phase === 'bet' && !hostGone

  const change = (n: number) => {
    setStake(n)
    if (me?.bet && canBet) onAction({ a: 'bet', amount: n, dir: me.bet.dir })
  }
  const press = (dir: Dir) => onAction({ a: 'bet', amount: me?.bet?.dir === dir ? 0 : amount, dir })
  const result = (b: { amount: number; dir: Dir }) => (b.dir === way ? `+${b.amount}` : `-${b.amount}`)

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">{view && !me && ' · watching'}</small>
        </span>
        <span className="game-bar-right">
          <button className="btn ghost" onClick={onLeave}>
            Leave
          </button>
        </span>
      </div>

      <div className="game-board av-board">
        {!view?.piece ? (
          <div className="hand-empty muted">{view ? 'loading the prices…' : 'connecting to the table…'}</div>
        ) : (
          <>
            <div className="av-came" aria-label="the last rounds">
              {(phase === 'end' && !over ? view.came.slice(1) : view.came).map((d, i) => (
                <span key={i} style={{ color: dirColor(d), opacity: i ? 0.6 : 1 }}>
                  {SIGN[d]}
                </span>
              ))}
            </div>
            {players.length > 1 && (
              <div className="opponents">
                {players.map((p) => (
                  <div key={p.pid} data-pid={p.pid} className="opp rl-seat">
                    <div className="opp-name">{p.name}</div>
                    <small className={way && p.bet ? (p.bet.dir === way ? '' : 'lose-text') : 'muted'}>
                      {p.bet ? (
                        <>
                          <span style={{ color: dirColor(p.bet.dir) }}>{SIGN[p.bet.dir]}</span> {way ? result(p.bet) : p.bet.amount}
                        </>
                      ) : (
                        '…'
                      )}
                    </small>
                  </div>
                ))}
              </div>
            )}
            <Chart view={view} clock={clock} />
            <div className="rl-line">
              <span className={way && me?.bet ? (me.bet.dir === way ? 'win' : 'lose-text') : ''} aria-live="polite">
                {hostGone ? "the table's opener is gone, waiting for them to come back…" : !me ? 'this table is full: you are watching' : way && me.bet ? `${result(me.bet)} ~v~` : ''}
              </span>
              {me && <span className="muted">{myPoints} ~v~</span>}
            </div>
            {me && (
              <div className="av-tools">
                <span className="rl-chips">
                  {CHIPS.map((c) => (
                    <ChipButton key={c} value={c} on={false} off={!canBet || amount + c > most} onClick={() => change(amount + c)} />
                  ))}
                  <button className="btn ghost" disabled={!canBet || !stake} onClick={() => change(0)}>
                    clear
                  </button>
                </span>
                <span className="ud-buttons">
                  {(['up', 'down'] as const).map((d) => {
                    const on = me.bet?.dir === d
                    return (
                      <button
                        key={d}
                        className={`btn ghost ud-dir ${on ? 'on' : ''}`}
                        style={{ '--dir': dirColor(d) } as React.CSSProperties}
                        disabled={!canBet || (!on && amount < 1)}
                        aria-pressed={on}
                        onClick={() => press(d)}
                        title={on ? 'Take the bet back' : `Bet ${amount}: right pays ${amount * 2}`}
                      >
                        {SIGN[d]} {on ? me.bet!.amount : phase === 'bet' ? amount : ''}
                      </button>
                    )
                  })}
                </span>
              </div>
            )}
            {me && myPoints < 1 && !me.bet && <small className="warn-text">no points: catch some gulls first</small>}
          </>
        )}
      </div>
    </div>
  )
}
