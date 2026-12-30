import { useEffect, useRef, useState } from 'react'
import { CandleChart, dirColor, moveOf, priceAt } from '../ascii/scenes/candles'
import { payOf } from '../games/aviator'
import { NEXT, payFor } from '../games/coins'
import { BET_MS, CANDLE_MS, MAX_BET, RUN_MS, act, emptyState, isRight, isView, lineOf, linePrice, priceOf, running, setSeats, tick, viewFor, type Action, type Bet, type Dir, type UpDownState, type UpDownView } from '../games/updown'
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

/** a line on the chart (0 = only the direction) */
type Line = { dir: Dir; line: number }
/** levels up to this one (13x) always fit in the picture; further out: pull the line over the edge */
const ROOM = 10
const pct = (l: Line) => `${l.dir === 'up' ? '+' : '-'}${(l.line * 100).toFixed(2)}%`

type ChartProps = {
  view: UpDownView
  clock: Clock
  canBet: boolean
  /** a line was put there */
  onLine: (l: Line) => void
}
/** the picture (it only exists once the game is there): press or pull = my line */
function Chart({ view, clock, canBet, onLine }: ChartProps) {
  const chart = useRef<CandleChart | null>(null)
  /** where my pointer is; down = I pull a line */
  const hand = useRef<{ y: number; down: boolean } | null>(null)
  /** just put there: shown until the host has it */
  const sent = useRef<{ l: Line; until: number } | null>(null)
  const p = view.piece!
  const from = priceOf(p)
  const lineAt = (y: number): Line => {
    const move = (chart.current!.priceAtY(y) - from) / from, dir: Dir = move >= 0 ? 'up' : 'down', far = p.far[dir]
    const line = Math.min(far[far.length - 1], Math.abs(move))
    return { dir, line: line <= far[0] ? 0 : lineOf(line) }
  }
  const ref = useCanvas((g, w, h, dt) => {
    const c = (chart.current ??= new CandleChart(fontOf(ref.current!)))
    const done = doneOf(view, clock.current.at)
    const show = (l: Line, x: number) => `${l.line ? `${pct(l)} · ` : ''}${x}x`
    const at = hand.current, look = canBet && at ? lineAt(at.y) : null
    if (sent.current && (Date.now() > sent.current.until || view.phase !== 'bet')) sent.current = null
    const pulled = at?.down && look ? look : (sent.current?.l ?? null)
    const lines: NonNullable<Parameters<CandleChart['draw']>[3]['lines']> = []
    view.players.forEach((q, i) => {
      const b = q.bet, mine = i === view.me
      if (!b || !b.line || (mine && pulled)) return
      lines.push({ price: linePrice(from, b), dir: b.dir, text: mine ? show(b, b.x) : `${q.name} ${b.x}x`, kind: mine ? 'me' : 'other' })
    })
    if (pulled) lines.push({ price: linePrice(from, pulled), dir: pulled.dir, text: show(pulled, payFor(p.far[pulled.dir], pulled.line)), kind: 'me' })
    else if (look) lines.push({ price: linePrice(from, look), dir: look.dir, text: show(look, payFor(p.far[look.dir], look.line)), kind: 'look' })
    c.draw(g, w, h, { piece: p, done, key: view.no, lines, room: [from * (1 + p.far.up[ROOM]), from * (1 - p.far.down[ROOM])], hold: !!at?.down }, dt)
    if (view.phase === 'bet') c.number(g, w, h, String(Math.max(0, Math.ceil((BET_MS - (Date.now() - clock.current.at)) / 1000))), '#ededed', p.coin)
    else {
      const m = moveOf(from, priceAt(p, done))
      c.number(g, w, h, m.text, m.color, done >= NEXT ? `${p.coin} · ${new Date(p.at).toLocaleDateString()}` : p.coin)
    }
  })
  const yOf = (e: React.PointerEvent) => e.clientY - ref.current!.getBoundingClientRect().top
  return (
    <canvas
      ref={ref}
      className="av-sky"
      role="img"
      aria-label="the price chart"
      style={{ cursor: canBet ? 'ns-resize' : undefined, touchAction: canBet ? 'none' : undefined }}
      onPointerDown={(e) => {
        if (!canBet || e.button !== 0) return
        ref.current!.setPointerCapture(e.pointerId)
        hand.current = { y: yOf(e), down: true }
      }}
      onPointerMove={(e) => (hand.current = { y: yOf(e), down: !!hand.current?.down })}
      onPointerUp={(e) => {
        const at = hand.current
        hand.current = e.pointerType === 'mouse' ? { y: yOf(e), down: false } : null
        if (!at?.down || !canBet || !chart.current) return
        const l = lineAt(yOf(e))
        sent.current = { l, until: Date.now() + 900 }
        onLine(l)
      }}
      onPointerCancel={() => (hand.current = null)}
      onPointerLeave={() => {
        if (!hand.current?.down) hand.current = null
      }}
    />
  )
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
  const piece = over ? view?.piece : null
  const right = (b: Bet) => !!piece && isRight(b, piece)
  const most = Math.max(0, Math.min(MAX_BET, me ? myPoints : 0))
  const amount = Math.min(stake, most)
  const canBet = !!me && !!view?.piece && phase === 'bet' && !hostGone

  const change = (n: number) => {
    setStake(n)
    if (me?.bet && canBet) onAction({ a: 'bet', amount: n, dir: me.bet.dir, line: me.bet.line })
  }
  const press = (dir: Dir) => onAction({ a: 'bet', amount: me?.bet?.dir === dir ? 0 : amount, dir, line: 0 })
  const putLine = (l: Line) => {
    if (amount > 0) onAction({ a: 'bet', amount, ...l })
  }
  const result = (b: Bet) => (right(b) ? `+${payOf(b.amount, b.x) - b.amount}` : `-${b.amount}`)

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
                    <small className={piece && p.bet ? (right(p.bet) ? '' : 'lose-text') : 'muted'}>
                      {p.bet ? (
                        <>
                          <span style={{ color: dirColor(p.bet.dir) }}>{SIGN[p.bet.dir]}</span> {piece ? result(p.bet) : p.bet.amount} <span className="muted">{p.bet.x}x</span>
                        </>
                      ) : (
                        '…'
                      )}
                    </small>
                  </div>
                ))}
              </div>
            )}
            <Chart view={view} clock={clock} canBet={canBet && amount > 0} onLine={putLine} />
            <div className="rl-line">
              <span className={piece && me?.bet ? (right(me.bet) ? 'win' : 'lose-text') : ''} aria-live="polite">
                {hostGone ? "the table's opener is gone, waiting for them to come back…" : !me ? 'this table is full: you are watching' : piece && me.bet ? `${result(me.bet)} ~v~ · ${me.bet.x}x` : ''}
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
                        title={on ? 'Take the bet back' : 'Only the direction: 2x · further on the chart pays more'}
                      >
                        {SIGN[d]} {on ? `${me.bet!.amount} · ${me.bet!.x}x` : phase === 'bet' ? `${amount} · 2x` : ''}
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
