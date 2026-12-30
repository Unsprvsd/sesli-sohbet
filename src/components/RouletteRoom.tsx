import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { RouletteTable, RouletteWheel, drawChip, shadeColor } from '../ascii/scenes/roulette'
import { nameOf, paysOf, keyOf, shadeOf } from '../games/roulette'
import { BET_MS, MAX_ALL_IN, MAX_BET, MAX_TOTAL, RL_MAX_PLAYERS, act, emptyState, isView, running, setSeats, tick, totalOf, viewFor, type Action, type Player, type RouletteState, type RouletteView } from '../games/rouletteTable'
import type { Rules } from '../games/useTable'
import type { TableInfo } from './GameRoom'

/** Roulette table (rules: src/games/rouletteTable.ts): everybody bets at the same time against
 *  the house, then the wheel shows the same number to all. You stay in your voice room. */

export const ROULETTE_RULES: Rules<RouletteState, RouletteView, Action> = {
  kind: 'roulette',
  emptyState,
  running,
  setSeats,
  tick,
  act,
  viewFor,
  isView,
  seated: (s) => s.players,
  paidIn: (v) => (!v.fun && running(v.phase) ? totalOf(v.players[v.me]?.bets ?? []) : 0),
  history: (v) => v.history,
  onPoints: (v, points) => (!v.fun && v.phase === 'bet' && totalOf(v.players[v.me]?.bets ?? []) > points ? { a: 'cap', max: points } : null),
}

type Props = {
  table: TableInfo
  /** the game (null = waiting for the table's host) */
  view: RouletteView | null
  isHost: boolean
  /** nobody runs the table right now */
  hostGone: boolean
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points (= my chips) */
  myPoints: number
  /** I am deafened: no sound */
  quiet: boolean
}

const CHIPS = [1, 5, 10, 25, 100]
/** the players' chips: quiet colours that are not on the table yet */
const SEAT_COLORS = ['#b79be0', '#7fc4c9', '#d9a066', '#d58ab5', '#a9b97a', '#8fa8d8']
export const fontOf = (el: Element) => getComputedStyle(el).fontFamily || 'monospace'

/** a canvas as big as its place; `draw` is called for every picture */
export function useCanvas(draw: (g: CanvasRenderingContext2D, w: number, h: number, dt: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null), live = useRef(draw)
  live.current = draw
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!
    let raf = 0, last = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight, W = Math.round(w * dpr), H = Math.round(h * dpr)
      if (c.width !== W || c.height !== H) {
        c.width = W
        c.height = H
      }
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (!w || !h) return
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, w, h)
      live.current(g, w, h, dt)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])
  return ref
}

function Wheel({ view, quiet, onRest }: { view: RouletteView; quiet: boolean; onRest: (spinNo: number) => void }) {
  const wheel = useRef<RouletteWheel | null>(null), shown = useRef(0), rest = useRef(onRest)
  rest.current = onRest
  const ref = useCanvas((g, w, h, dt) => {
    const o = wheel.current
    if (!o) return
    o.sound.quiet = quiet
    o.step(dt)
    o.draw(g, w / 2, h / 2, Math.min(w, h) * 0.47)
  })
  useEffect(() => {
    const o = new RouletteWheel(fontOf(ref.current!))
    o.onRest = () => rest.current(shown.current)
    wheel.current = o
    return () => {
      o.sound.close()
      wheel.current = null
      shown.current = 0
    }
  }, [ref])
  useEffect(() => {
    if (!view.spin || view.spinNo === shown.current) return
    shown.current = view.spinNo
    // an old one is already over: the ball just lies there
    wheel.current?.spin(view.spin, view.phase === 'spin' ? view.age / 1000 : 60)
  }, [view])
  return <canvas ref={ref} role="img" aria-label="the wheel" />
}

type TableProps = {
  view: RouletteView
  me: Player | undefined
  /** the number that lies in the wheel on my screen, -1 = none */
  result: number
  canBet: boolean
  over: number[] | null
  setOver: (f: (o: number[] | null) => number[] | null) => void
  /** a field was pressed; back = take the chips back */
  onPress: (nums: number[], back: boolean) => void
}
/** the betting table (it only exists once the game is there) */
function Felt({ view, me, result, canBet, over, setOver, onPress }: TableProps) {
  const grid = useRef<RouletteTable | null>(null), time = useRef(0)
  const ref = useCanvas((g, w, h, dt) => {
    time.current += dt
    const t = (grid.current ??= new RouletteTable(fontOf(ref.current!)))
    t.place({ x: 6, y: 6, w: w - 12, h: h - 12 })
    const others = view.players.map((p, i) => ({ bets: p === me ? [] : p.bets, color: SEAT_COLORS[i] })).filter((o) => o.bets.length)
    t.draw(g, me?.bets ?? [], canBet ? over : null, result, 0.5 + 0.5 * Math.cos(time.current * 4), others)
  })
  const at = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return grid.current?.at(e.clientX - r.left, e.clientY - r.top) ?? null
  }
  return (
    <canvas
      ref={ref}
      className="rl-table"
      role="img"
      aria-label="the betting table"
      style={{ cursor: over && canBet ? 'pointer' : undefined }}
      onPointerMove={(e) => {
        const n = canBet ? at(e) : null
        setOver((o) => (o && n && keyOf(o) === keyOf(n) ? o : n))
      }}
      onPointerLeave={() => setOver(() => null)}
      onPointerDown={(e) => {
        const n = at(e)
        if (n && canBet) onPress(n, e.button === 2 || e.shiftKey)
      }}
      onContextMenu={(e) => e.preventDefault()}
    />
  )
}

export function ChipButton({ value, on, off, onClick }: { value: number; on: boolean; off: boolean; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = ref.current!, dpr = window.devicePixelRatio || 1, g = c.getContext('2d')!
    c.width = c.height = 38 * dpr
    g.scale(dpr, dpr)
    drawChip(g, 19, 19, 16.5, value, fontOf(c))
  }, [value])
  return (
    <button className={`rl-chip ${on ? 'on' : ''}`} onClick={onClick} disabled={off} aria-label={`chip ${value}`} aria-pressed={on}>
      <canvas ref={ref} />
    </button>
  )
}

export default function RouletteRoom({ table, view, isHost, hostGone, onAction, onLeave, myPoints, quiet }: Props) {
  /** the spin whose ball already lies on MY screen: the result is not told earlier */
  const [rested, setRested] = useState(0)
  const [chip, setChip] = useState(5)
  /** "all in" is picked: the next field gets everything I have left */
  const [allIn, setAllIn] = useState(false)
  const [over, setOver] = useState<number[] | null>(null)
  const phase = view?.phase ?? 'bet'
  const players = view?.players ?? []
  const me = view ? players[view.me] : undefined
  const bets = me?.bets ?? []
  const total = totalOf(bets)
  const canBet = !!me && phase === 'bet' && !hostGone
  const purse = me && view ? (view.fun ? me.chips : myPoints) : 0
  /** what I can still put down (points are taken when the wheel starts) */
  const free = phase === 'bet' ? Math.max(0, Math.min(MAX_TOTAL, purse) - total) : 0
  const rest = canBet ? Math.max(0, Math.min(MAX_ALL_IN, purse) - total) : 0
  const lies = !!view && !!view.spin && rested === view.spinNo && phase !== 'bet'
  const result = lies ? view!.spin!.number : -1
  const unit = view?.fun ? 'chips' : '~v~'

  const [no, setNo] = useState('')
  useEffect(() => {
    if (!no) return
    const t = window.setTimeout(() => setNo(''), 3000)
    return () => window.clearTimeout(t)
  }, [no])
  const press = (nums: number[], takeBack: boolean) => {
    if (takeBack) return onAction({ a: 'unbet', nums })
    if (allIn) {
      setAllIn(false) // once: the next chip is a normal one again
      return rest < 1 ? setNo(`no ${unit} left`) : onAction({ a: 'allin', nums, amount: rest })
    }
    const amount = Math.min(chip, free), old = bets.find((b) => keyOf(b.nums) === keyOf(nums))?.amount ?? 0
    if (amount < 1) return setNo(total >= MAX_TOTAL ? `at most ${MAX_TOTAL} on the table` : `no ${unit} left`)
    if (old + amount > MAX_BET) return setNo(`at most ${MAX_BET} on one field`)
    onAction({ a: 'bet', nums, amount })
  }

  // ---- the clock
  const anyBet = players.some((p) => p.bets.length > 0)
  const [, setBeat] = useState(0)
  const deadline = useRef({ key: '', at: 0 })
  const clockKey = `${view?.spinNo}:${phase}:${anyBet}`
  if (view && deadline.current.key !== clockKey) deadline.current = { key: clockKey, at: Date.now() + BET_MS - view.age }
  useEffect(() => {
    if (phase !== 'bet' || !anyBet) return
    const t = window.setInterval(() => setBeat((b) => b + 1), 500)
    return () => window.clearInterval(t)
  }, [phase, anyBet])
  const left = Math.max(0, Math.ceil((deadline.current.at - Date.now()) / 1000))
  useEffect(() => {
    if (phase === 'bet') return
    setOver(null)
    setAllIn(false)
  }, [phase])

  const back = me?.back ?? 0
  const shade = result >= 0 ? shadeOf(result) : 'green'
  const line = !view
    ? ''
    : hostGone
      ? "the table's opener is gone, waiting for them to come back…"
      : result >= 0
        ? `${result}${shade === 'green' ? '' : ` ${shade}`}${total ? (phase === 'end' ? (back ? ` · you get ${back} ${unit}` : ' · nothing this time') : '') : ''}`
        : phase === 'spin' || phase === 'end'
          ? 'no more bets…'
          : no || (over && canBet ? `${allIn ? `all in: ${rest} ${unit} on ` : ''}${nameOf(over)} · pays ${paysOf(over)} to 1` : !me ? 'this table is full: you are watching' : anyBet ? `place your bets · ${left}s` : 'put chips on the table (on a line = both fields)')

  const status = (p: (typeof players)[number]) => {
    const put = totalOf(p.bets)
    if (phase === 'end' && lies && put) return p.back > put ? `+${p.back - put}` : p.back === put ? '±0' : `-${put - p.back}`
    return put ? `bets ${put}` : p.ready ? 'waits' : phase === 'bet' ? '…' : 'no bet'
  }
  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${view.fun ? 'for fun, play chips' : 'chips = points'}`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <span className="game-bar-right">
          {isHost && view && phase === 'bet' && (
            <button className="btn ghost" onClick={() => onAction({ a: 'fun', value: !view.fun })} title={view.fun ? 'Bet with points again' : 'Play chips, no points'}>
              {view.fun ? 'play with points' : 'for fun'}
            </button>
          )}
          <button className="btn ghost" onClick={onLeave}>
            Leave
          </button>
        </span>
      </div>

      <div className="game-board rl-board">
        {!view ? (
          <div className="hand-empty muted">connecting to the table…</div>
        ) : (
          <>
            {players.length > 1 && (
              <div className="opponents">
                {players.map((p, i) => (
                  <div key={p.pid} data-pid={p.pid} className={`opp rl-seat ${p.ready ? 'ready' : ''}`}>
                    <div className="opp-name">
                      <span className="rl-dot" style={{ color: p === me ? 'var(--strong)' : SEAT_COLORS[i] }} />
                      {p.name}
                    </div>
                    <small className={phase === 'end' && lies && totalOf(p.bets) > p.back ? 'lose-text' : phase === 'end' && lies && p.back > totalOf(p.bets) ? '' : 'muted'}>{status(p)}</small>
                  </div>
                ))}
              </div>
            )}
            <div className="rl-main">
              <div className="rl-wheel">
                <Wheel view={view} quiet={quiet} onRest={setRested} />
              </div>
              <div className="rl-side">
                <div className="rl-came" aria-label="the last numbers">
                  {(phase === 'end' && !lies ? view.came.slice(1) : view.came).map((n, i) => (
                    <span key={`${view.spinNo}-${i}`} style={{ color: shadeColor(shadeOf(n)), filter: i ? undefined : 'brightness(1.5)' }}>
                      {n}
                    </span>
                  ))}
                  {!view.came.length && <small className="muted">no numbers yet · up to {RL_MAX_PLAYERS} players</small>}
                </div>
                <div className="rl-line" aria-live="polite">
                  <span className={no ? 'lose-text' : phase === 'end' && lies && back > total ? 'win' : ''}>{line}</span>
                  {me && (
                    <span className="muted">
                      {phase === 'bet' && !view.fun ? purse - total : phase === 'bet' ? me.chips - total : purse} {unit}
                      {total > 0 && ` · ${total} on the table`}
                    </span>
                  )}
                </div>
                <Felt view={view} me={me} result={result} canBet={canBet} over={over} setOver={setOver} onPress={press} />
                {me && (
                  <div className="rl-tools">
                    <span className="rl-chips">
                      {CHIPS.map((c) => (
                        <ChipButton key={c} value={c} on={c === chip && !allIn} off={c > purse} onClick={() => { setChip(c); setAllIn(false) }} />
                      ))}
                      <button className={`btn ghost rl-allin ${allIn ? 'on' : ''}`} disabled={rest < 1} aria-pressed={allIn} onClick={() => setAllIn((a) => !a)} title={`Then press a field: all your ${rest} ${unit} go there`}>
                        all in
                      </button>
                    </span>
                    <span className="ok-buttons">
                      <button className="btn ghost" disabled={!canBet || !bets.length} onClick={() => onAction({ a: 'clear' })}>
                        clear
                      </button>
                      <button className="btn ghost" disabled={!canBet || !me.last.length || totalOf(me.last) > purse} onClick={() => onAction({ a: 'again' })} title="The bets of the last round">
                        same again
                      </button>
                      <button className={`btn spin-btn ${me.ready ? 'ghost' : ''}`} disabled={!canBet || (!me.ready && !anyBet)} onClick={() => onAction({ a: 'ready', value: !me.ready })} title="The wheel turns when everybody is ready, or when the time is over">
                        {players.length === 1 ? 'spin' : me.ready ? 'wait' : bets.length ? 'ready' : 'skip'}
                      </button>
                    </span>
                  </div>
                )}
                {me && !view.fun && purse < 1 && phase === 'bet' && <small className="warn-text">you have no points: catch some gulls first, or play for fun</small>}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
