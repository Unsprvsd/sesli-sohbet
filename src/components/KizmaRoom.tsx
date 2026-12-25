import { useEffect, useRef, useState } from 'react'
import { LudoBoard, colorOf } from '../ascii/scenes/ludo'
import { PAWNS, PICK_MS, SEATS, STAKE_MAX, THROW_MS, act, emptyState, inGoal, isView, legal, running, setSeats, target, tick, viewFor, type Action, type KizmaState, type KizmaView } from '../games/kizma'
import type { Rules } from '../games/useTable'
import type { TableInfo } from './GameRoom'
import DiceTray from './DiceTray'

/** Kızma Birader table (rules: src/games/kizma.ts): the board, my colour bottom left, the die
 *  tray beside it. Free seats are bots. You stay in your voice room. */

export const KIZMA: Rules<KizmaState, KizmaView, Action> = {
  kind: 'kizma',
  emptyState,
  running,
  setSeats,
  tick,
  act,
  viewFor,
  isView,
  seated: (s) => s.seats.filter((p) => !p.bot),
  paidIn: (v) => (!v.fun && running(v.phase) && v.me >= 0 ? v.stake : 0),
  history: (v) => v.history,
  onPoints: (v, points) => (v.phase === 'lobby' && !v.fun && v.seats[v.me]?.inn && points < v.stake ? { a: 'in', value: false } : null),
}

type Props = {
  table: TableInfo
  /** the game (null = waiting for the table's host) */
  view: KizmaView | null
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

function Board({ view, picking, showNumber, onPick }: { view: KizmaView; picking: boolean; showNumber: boolean; onPick: (pawn: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const board = useRef<LudoBoard | null>(null)
  const me = view.seats[view.me]
  const value = view.last?.values[0] ?? 0

  useEffect(() => {
    const c = ref.current!
    const b = new LudoBoard(c)
    board.current = b
    const ro = new ResizeObserver(() => b.resize())
    ro.observe(c)
    b.resize()
    let raf = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      b.draw(now)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [])

  // a new game (or my first look at it): the pawns are just there, later they walk
  const round = useRef('')
  useEffect(() => {
    const b = board.current!
    b.face(me?.color ?? 3)
    b.set(view.seats, performance.now(), round.current !== view.round)
    round.current = view.round
    b.myColor = me?.color ?? -1
    b.choices = new Map(picking && me ? legal(me, value).map((i) => [i, target(me, i, value)!]) : [])
    if (!b.choices.has(b.hover)) b.hover = -1
    b.number = showNumber ? value : 0
    b.numberColor = view.seats[view.turn]?.color ?? 0
  }, [view, me, picking, showNumber, value])

  const at = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return board.current!.pick(e.clientX - r.left, e.clientY - r.top)
  }
  return (
    <canvas
      ref={ref}
      className="kb-canvas"
      role="img"
      aria-label="the board"
      onPointerMove={(e) => {
        const b = board.current!
        b.hover = at(e)
        e.currentTarget.style.cursor = b.hover >= 0 ? 'pointer' : ''
      }}
      onPointerLeave={() => (board.current!.hover = -1)}
      onPointerDown={(e) => {
        const pawn = e.button ? -1 : at(e)
        if (pawn >= 0) onPick(pawn)
      }}
    />
  )
}

export default function KizmaRoom({ table, view, isHost, hostGone, onAction, onLeave, myPoints, quiet }: Props) {
  /** the throw whose die already stopped on MY screen */
  const [rested, setRested] = useState(0)
  const phase = view?.phase ?? 'lobby'
  const seats = view?.seats ?? []
  const me = view ? seats[view.me] : undefined
  const inGame = running(phase)
  const turn = seats[view?.turn ?? 0]
  const mine = !!me && turn === me && inGame
  const people = seats.filter((p) => !p.bot)
  const stake = view?.stake ?? 0
  const short = !!view && !view.fun && myPoints < stake
  const setStake = (v: number, fun = view?.fun ?? false) => onAction({ a: 'stake', stake: v, fun })
  const picking = mine && phase === 'pick'
  const mustAct = picking || (mine && phase === 'throw')

  // countdown for my own step, shown for the last seconds only
  const [, setBeat] = useState(0)
  const deadline = useRef({ key: '', at: 0 })
  const stepKey = `${view?.round}:${phase}:${view?.turn}:${view?.throwNo}`
  if (view && deadline.current.key !== stepKey) deadline.current = { key: stepKey, at: Date.now() + (phase === 'pick' ? PICK_MS : THROW_MS) - view.age }
  useEffect(() => {
    if (!mustAct) return
    const t = window.setInterval(() => setBeat((b) => b + 1), 1000)
    return () => window.clearInterval(t)
  }, [mustAct])
  const left = Math.max(0, Math.ceil((deadline.current.at - Date.now()) / 1000))
  const clock = mustAct && left <= 10 ? ` · ${left}s` : ''

  const value = view?.last?.values[0] ?? 0
  const who = mine ? 'you' : (turn?.name ?? '…')
  let line = ''
  if (view && inGame) {
    const hit = view.move?.hit
    if (hostGone) line = "the table's opener is gone, waiting for them to come back…"
    else if (phase === 'throw') {
      const more = view.tries > 1 ? ` · ${view.tries} tries` : ''
      line = mine ? (view.holding ? 'let go to throw' : `> your turn: hold the die, shake, let go${more}${clock}`) : `${who} ${view.holding ? 'shakes the die…' : 'has the die'}`
    } else if (phase === 'pick') line = mine ? `> ${value}: click the pawn to move${clock}` : `${who} picks a pawn…`
    else if (phase === 'move' && hit) line = `${who} ${mine ? 'send' : 'sends'} ${view.seats[hit.seat] === me ? 'you' : view.seats[hit.seat].name} home!`
  }

  const winner = view && phase === 'end' ? seats[view.winner] : undefined
  const paid = view ? seats.filter((p) => view.payouts[p.pid]) : []
  const myWin = me && view ? (view.payouts[me.pid] ?? 0) : 0
  const corner = (color: number) => ['tl', 'tr', 'br', 'bl'][(color + 3 - (me?.color ?? 3) + 4) % 4]

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${view.fun ? 'for fun' : inGame || phase === 'end' ? `pot ${view.pot} ~v~` : `${stake} ~v~ each`}`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <button className="btn ghost" onClick={onLeave}>
          Leave
        </button>
      </div>

      <div className="game-board kb-board">
        {!view ? (
          <div className="hand-empty muted">connecting to the table…</div>
        ) : phase === 'lobby' ? (
          <>
            <div className="opponents">
              {Array.from({ length: SEATS }, (_, i) => (
                <div key={i} className="opp">
                  <div className="opp-name">{seats[i]?.name ?? (view.fill ? 'bot' : '-')}</div>
                  <small className={seats[i]?.inn ? '' : 'muted'}>{seats[i] ? (seats[i].inn ? 'in' : 'deciding…') : 'free seat'}</small>
                </div>
              ))}
            </div>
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
                      <button className="btn ghost stake-up" onClick={() => setStake(stake + (stake >= 10 ? 5 : 1))} disabled={stake >= STAKE_MAX}>
                        +
                      </button>
                    )}
                  </div>
                  <small className="muted">
                    you have {myPoints} ~v~ · the winner takes {stake * people.length} ~v~
                  </small>
                  {!isHost && <small className="muted">the table's opener sets the stake</small>}
                </>
              )}
              {isHost && (
                <button className="btn ghost" onClick={() => onAction({ a: 'fill', value: !view.fill })} title="Should bots take the free seats?">
                  bots: {view.fill ? 'on' : 'off'}
                </button>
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
                starts when everyone at the table is in
                {people.length < SEATS && view.fill ? ` · bots take the free seats (${SEATS - people.length})` : ''}
                {people.length < 2 && !view.fill ? ' · needs 2 players' : ''}
              </small>
            </div>
            <div className="bt-rules muted">
              A 6 brings a pawn out and throws again. Land on another colour: that pawn goes home. Nobody out yet: 3 tries. The goal needs the exact number. First
              with all {PAWNS} pawns in the goal wins{view.fun ? '' : '; if that is a bot, the person who is furthest takes the pot'}.
            </div>
          </>
        ) : (
          <div className="kb-table">
            <div className="kb-square">
              <Board view={view} picking={picking} showNumber={!!value && rested === view.throwNo && phase !== 'roll'} onPick={(pawn) => onAction({ a: 'pick', pawn })} />
              {seats.map((p) => (
                <div key={p.pid} data-pid={p.pid} className={`kb-name ${corner(p.color)} ${inGame && p === turn ? 'turn' : ''}`} style={{ color: colorOf(p.color) }}>
                  <b title={p.name}>{p.name}</b>
                  <small className="muted">
                    {p.away ? 'bot plays · ' : ''}
                    {inGoal(p)} of {PAWNS} in
                  </small>
                </div>
              ))}
            </div>
            <div className="kb-side">
              <div className="kb-rules muted">
                <span>
                  <b>6</b> pawn out, throw again
                </span>
                <span>
                  <b>hit</b> the other goes home
                </span>
                <span>
                  <b>goal</b> exact number
                </span>
              </div>
              <div className="bb-tray kb-tray">
                <DiceTray
                  count={1}
                  last={view.last}
                  throwNo={view.throwNo}
                  age={phase === 'roll' ? view.age : 99999}
                  mine={mine && phase === 'throw'}
                  shaking={phase === 'throw' && !mine && view.holding}
                  onHold={(value) => onAction({ a: 'hold', value })}
                  onThrow={(how) => onAction({ a: 'throw', ...how })}
                  onRest={setRested}
                  quiet={quiet}
                />
              </div>
              <div className="kb-line">
                {winner ? (
                  <>
                    <div className="result-title">
                      <b>{winner.name}</b> won
                    </div>
                    {!view.fun && paid.length > 0 && (
                      <small className="muted">
                        {winner.bot && 'bots win no points · '}
                        pot: {paid.map((p) => `${p.name} +${view.payouts[p.pid]} ~v~`).join(', ')}
                      </small>
                    )}
                    {!view.fun && me && <div className={myWin ? 'win-amount' : 'lose-amount'}>{myWin ? `+${myWin}` : `-${stake}`} ~v~</div>}
                    {me && (
                      <button className="btn ghost again-btn" onClick={() => onAction({ a: 'again' })}>
                        new game
                      </button>
                    )}
                  </>
                ) : (
                  line && (
                    <div className={`turn-line ${mustAct ? 'mine' : ''}`} aria-live="polite">
                      {line}
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
