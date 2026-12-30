import { useEffect, useRef, useState } from 'react'
import { AviatorSky, cameColor } from '../ascii/scenes/aviator'
import { MAX_X, multAt, payOf, showX, timeOf } from '../games/aviator'
import { BET_MS, DELAY_MS, GRACE_MS, MAX_BET, MIN_X, act, emptyState, isView, running, setSeats, tick, viewFor, wonOf, type Action, type AviatorState, type AviatorView } from '../games/aviatorTable'
import type { Rules } from '../games/useTable'
import { ChipButton, fontOf, useCanvas } from './RouletteRoom'
import type { TableInfo } from './GameRoom'

/** Aviator table (rules: src/games/aviatorTable.ts): everybody watches the same plane and takes
 *  their money before it flies away. You stay in your voice room. */

export const AVIATOR_RULES: Rules<AviatorState, AviatorView, Action> = {
  kind: 'aviator',
  emptyState,
  running,
  setSeats,
  tick,
  act,
  viewFor,
  isView,
  seated: (s) => s.players,
  paidIn: (v) => (!v.fun && running(v.phase) ? (v.players[v.me]?.bet?.amount ?? 0) : 0),
  history: (v) => v.history,
  onPoints: (v, points) => {
    if (v.fun || running(v.phase)) return null
    const p = v.players[v.me], b = v.phase === 'bet' ? p?.bet : p?.next
    return b && b.amount > points ? { a: 'cap', max: Math.max(0, points) } : null
  },
}

type Props = {
  table: TableInfo
  /** the game (null = waiting for the table's host) */
  view: AviatorView | null
  isHost: boolean
  /** nobody runs the table right now */
  hostGone: boolean
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points */
  myPoints: number
}

const CHIPS = [1, 5, 10, 25, 100]
const STAKE_KEY = 'sesli-sohbet:aviator'
function saved(): { stake: number; auto: string } {
  try {
    const o = JSON.parse(localStorage.getItem(STAKE_KEY) || 'null')
    return { stake: Number.isInteger(o?.stake) && o.stake >= 0 && o.stake <= MAX_BET ? o.stake : 10, auto: typeof o?.auto === 'string' ? o.auto.slice(0, 6) : '' }
  } catch {
    return { stake: 10, auto: '' }
  }
}

/** what MY screen shows: a little behind the host's clock, so that nobody loses by a slow line */
function shownOf(v: AviatorView, since: number): { phase: 'bet' | 'fly' | 'gone'; t: number } {
  const age = (Date.now() - since) / 1000
  if (v.phase === 'bet') return { phase: 'bet', t: age }
  const t = Math.max(0, age - DELAY_MS / 1000)
  const T = v.end ? timeOf(v.end) : Infinity
  return t >= T ? { phase: 'gone', t: t - T } : { phase: 'fly', t }
}

/** the picture (it only exists once the game is there); `since` = when the phase started */
function Sky({ view, since }: { view: AviatorView; since: React.RefObject<{ at: number }> }) {
  const sky = useRef<AviatorSky | null>(null)
  const ref = useCanvas((g, w, h, dt) => {
    sky.current ??= new AviatorSky(fontOf(ref.current!))
    const now = shownOf(view, since.current.at)
    const x = now.phase === 'fly' ? multAt(now.t) : view.end
    const marks = now.phase === 'bet' ? [] : view.players.filter((p) => p.out && p.out <= x).map((p) => ({ name: p.name, x: p.out, me: p === view.players[view.me] }))
    sky.current.draw(g, w, h, { phase: now.phase, t: now.t, end: view.end, marks, wait: BET_MS / 1000 }, dt)
  })
  return <canvas ref={ref} className="av-sky" role="img" aria-label="the plane" />
}

export default function AviatorRoom({ table, view, isHost, hostGone, onAction, onLeave, myPoints }: Props) {
  const first = useRef(saved())
  const [stake, setStake] = useState(first.current.stake)
  const [auto, setAuto] = useState(first.current.auto)
  /** the flight I pressed "take" in, and the number I saw */
  const [asked, setAsked] = useState({ flight: 0, x: 0 })
  const [, setBeat] = useState(0)

  // when this phase started on the host's clock ('fly' and 'end' are one flight); a late message
  // makes it look later than it was: the earliest answer is the best one
  const clock = useRef({ key: '', at: 0 })
  if (view) {
    const key = `${view.flight}:${view.phase === 'bet' ? 'bet' : 'fly'}`, at = Date.now() - view.age
    if (clock.current.key !== key) clock.current = { key, at: view.phase === 'end' ? at - (timeOf(view.end) * 1000 + GRACE_MS) : at }
    else if (view.phase !== 'end') clock.current.at = Math.min(clock.current.at, at)
  }

  const phase = view?.phase ?? 'bet'
  useEffect(() => {
    if (phase !== 'fly') return
    const t = window.setInterval(() => setBeat((b) => b + 1), 80) // the amount on the button
    return () => window.clearInterval(t)
  }, [phase])
  useEffect(() => {
    try {
      localStorage.setItem(STAKE_KEY, JSON.stringify({ stake, auto }))
    } catch {
      /* storage blocked */
    }
  }, [stake, auto])

  const players = view?.players ?? []
  const me = view ? players[view.me] : undefined
  const now = view ? shownOf(view, clock.current.at) : { phase: 'bet' as const, t: 0 }
  const flying = now.phase === 'fly', gone = now.phase === 'gone'
  const x = flying ? multAt(now.t) : gone && view ? view.end : 1
  const unit = view?.fun ? 'chips' : '~v~'
  const purse = me && view ? (view.fun ? me.chips : myPoints) : 0
  /** the bet the buttons are about: this flight's, or the next one's when the plane is up */
  const mine = phase === 'bet' ? me?.bet : me?.next
  const free = phase === 'bet' || !view?.fun ? purse : MAX_BET
  const most = Math.max(0, Math.min(MAX_BET, free))
  const amount = Math.min(stake, most)

  const autoX = auto.trim() ? Math.round(Number(auto.replace(',', '.')) * 100) / 100 : 0
  const autoOk = autoX === 0 || (autoX >= MIN_X && autoX <= MAX_X)
  const place = (n: number, a = autoOk ? autoX : 0) => onAction({ a: 'bet', amount: n, auto: a })
  // the bet already lies there: changes go straight to the host
  const change = (n: number) => {
    setStake(n)
    if (mine) place(n)
  }
  const changeAuto = (text: string) => {
    setAuto(text)
    const a = text.trim() ? Math.round(Number(text.replace(',', '.')) * 100) / 100 : 0
    if (mine && (a === 0 || (a >= MIN_X && a <= MAX_X))) place(mine.amount, a)
  }

  /** still in the plane (as far as my screen knows) */
  const took = !!view && asked.flight === view.flight && asked.x > 0
  const seenOut = me?.out && me.out <= x ? me.out : 0
  const inPlane = flying && !!me?.bet && !seenOut && !took
  const take = () => {
    if (!view || !inPlane || x < MIN_X) return
    setAsked({ flight: view.flight, x })
    onAction({ a: 'take', x })
  }

  const profit = (p: NonNullable<typeof me>) => wonOf(p) - (p.bet?.amount ?? 0)
  const signed = (n: number) => (n > 0 ? `+${n}` : n === 0 ? '±0' : String(n))
  const status = (p: NonNullable<typeof me>) => {
    if (now.phase !== 'bet' && p.bet && p.out && p.out <= x) return `${showX(p.out)} ${signed(profit(p))}`
    if (gone && p.bet) return `-${p.bet.amount}`
    if (p.bet) return `bets ${p.bet.amount}`
    return p.next ? `next ${p.next.amount}` : '…'
  }
  const line = hostGone
    ? "the table's opener is gone, waiting for them to come back…"
    : !me
      ? 'this table is full: you are watching'
      : me.bet && now.phase !== 'bet' && seenOut
        ? `${showX(seenOut)} · ${signed(profit(me))} ${unit}`
        : took && flying
          ? showX(asked.x)
          : me.bet && gone
            ? `-${me.bet.amount} ${unit}`
            : me.bet && flying
              ? `${me.bet.amount} ${unit} in the plane${me.bet.auto ? ` · auto ${showX(me.bet.auto)}` : ''}`
              : ''

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${view.fun ? 'for fun, play chips' : 'points'}`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <span className="game-bar-right">
          {isHost && view && (
            <button className="btn ghost" onClick={() => onAction({ a: 'fun', value: !view.nextFun })} title="From the next flight on">
              {view.nextFun ? 'play with points' : 'for fun'}
            </button>
          )}
          <button className="btn ghost" onClick={onLeave}>
            Leave
          </button>
        </span>
      </div>

      <div className="game-board av-board">
        {!view ? (
          <div className="hand-empty muted">connecting to the table…</div>
        ) : (
          <>
            <div className="av-came" aria-label="the last flights">
              {(phase === 'end' && !gone ? view.came.slice(1) : view.came).map((n, i) => (
                <span key={`${view.came.length}-${i}`} style={{ color: cameColor(n) }}>
                  {showX(n)}
                </span>
              ))}
            </div>
            {players.length > 1 && (
              <div className="opponents">
                {players.map((p) => (
                  <div key={p.pid} data-pid={p.pid} className="opp rl-seat">
                    <div className="opp-name">{p.name}</div>
                    <small className={gone && p.bet && !p.out ? 'lose-text' : now.phase !== 'bet' && p.out && p.out <= x ? '' : 'muted'}>{status(p)}</small>
                  </div>
                ))}
              </div>
            )}
            <Sky view={view} since={clock} />
            <div className="rl-line">
              <span className={seenOut || (took && flying) ? 'win' : gone && me?.bet ? 'lose-text' : ''} aria-live="polite">
                {line}
              </span>
              {me && (
                <span className="muted">
                  {purse} {unit}
                </span>
              )}
            </div>
            {me && (
              <div className="av-tools">
                <span className="rl-chips">
                  {CHIPS.map((c) => (
                    <ChipButton key={c} value={c} on={false} off={amount + c > most} onClick={() => change(amount + c)} />
                  ))}
                  <button className="btn ghost" disabled={!stake} onClick={() => { setStake(0); if (mine) place(0) }}>
                    clear
                  </button>
                </span>
                {inPlane ? (
                  <button className="btn av-main av-take" onClick={take} disabled={x < MIN_X || hostGone}>
                    take {payOf(me.bet!.amount, x)}
                  </button>
                ) : (
                  <button className={`btn av-main ${mine ? 'ghost' : ''}`} disabled={hostGone || (!mine && amount < 1)} onClick={() => (mine ? place(0) : place(amount))} title={mine ? 'Take the bet back' : `At most ${MAX_BET}`}>
                    {phase === 'bet' ? '' : 'next: '}
                    {mine ? `${mine.amount} ✓` : `bet ${amount}`}
                  </button>
                )}
                <label className="av-auto" title="Take the money by itself at this number">
                  auto
                  <input className={autoOk ? '' : 'bad'} inputMode="decimal" maxLength={6} placeholder="off" value={auto} onChange={(e) => changeAuto(e.target.value)} />x
                </label>
              </div>
            )}
            {me && !view.fun && purse < 1 && !me.bet && <small className="warn-text">no points: catch some gulls first, or play for fun</small>}
          </>
        )}
      </div>
    </div>
  )
}
