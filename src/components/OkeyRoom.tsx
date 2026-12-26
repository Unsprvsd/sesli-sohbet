import { useCallback, useEffect, useRef, useState } from 'react'
import { OKEY_COLORS, okeyInk } from '../ascii/scenes/okey'
import { DRAW_MS, DROP_MS, SEATS, act, arrange, emptyState, isOkey, isView, okeyOf, prev, running, setSeats, tick, viewFor, type Action, type OkeyState, type OkeyView, type Tile } from '../games/okey'
import type { Rules } from '../games/useTable'
import type { TableInfo } from './GameRoom'
import OkeyLobby from './OkeyLobby'
import { Rack, TileView, inside, layOut, useDrag, useRack, useTileSize, type Drag } from './OkeyRack'

/** Okey table (rules: src/games/okey.ts): my rack at the bottom, the next player on my right.
 *  I take a tile from the pile or from the left, and throw one to the right. The places of my
 *  tiles on the rack are only mine (this browser). You stay in your voice room. */

export const OKEY_RULES: Rules<OkeyState, OkeyView, Action> = {
  kind: 'okey',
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
  /** the game as I may see it (null = waiting for the table's host) */
  view: OkeyView | null
  isHost: boolean
  /** nobody runs the table right now */
  hostGone: boolean
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points (for the bet box) */
  myPoints: number
}

const PLACES = ['bottom', 'right', 'top', 'left'] as const
export default function OkeyRoom({ table, view, isHost, hostGone, onAction, onLeave, myPoints }: Props) {
  const phase = view?.phase ?? 'lobby'
  const seats = view?.seats ?? []
  const me = view ? seats[view.me] : undefined
  const inGame = running(phase)
  const base = view && view.me >= 0 ? view.me : 0
  const place = (seat: number) => PLACES[(seat - base + SEATS) % SEATS]
  const mine = !!view && !!me && view.turn === view.me && (phase === 'draw' || phase === 'drop')
  const stake = view?.stake ?? 0
  const sign = view?.sign ?? null
  const okey: Tile | null = sign ? { u: -1, ...okeyOf(sign) } : null

  const { board, w } = useTileSize(290)
  const hand = view?.hand ?? []
  const handKey = view ? `${view.round}:${view.handNo}` : ''
  const { R, rackRef, placed, put, moveTo, wanted, slotAt } = useRack(hand, handKey, `sesli-sohbet:okey-rack:${table.id}`, w)

  // ---- taking, throwing, dragging
  const [chosen, setChosen] = useState(-1)
  const [no, setNo] = useState('')
  const throwRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const sent = useRef(0)
  /** one action at a time (the answer takes a moment) */
  const once = (a: Action) => {
    if (Date.now() - sent.current < 350) return
    sent.current = Date.now()
    onAction(a)
  }
  const step = `${handKey}:${view?.turn}:${phase}`
  useEffect(() => {
    setNo('')
    setChosen(-1)
  }, [step])
  useEffect(() => {
    if (!no) return
    const t = window.setTimeout(() => setNo(''), 3500)
    return () => window.clearTimeout(t)
  }, [no])
  const canDraw = mine && phase === 'draw', canDrop = mine && phase === 'drop'
  const throwIt = (u: number) => canDrop && once({ a: 'drop', u })
  const finish = (u: number) => {
    if (!canDrop) return
    once({ a: 'finish', u })
    // (the host checks it; nothing happens when the groups are not complete)
    window.setTimeout(() => setNo((n) => n || '?'), 900)
  }
  // '?' = no answer yet: still my turn after a moment = it was not a finished hand
  const noText = no === '?' ? (canDrop ? 'not finished yet: all 14 other tiles must stand in groups or in 7 pairs' : '') : no

  const { drag, start: pull } = useDrag((d, x, y) => {
    if (d.from !== 'hand') {
      wanted.current = d.moved ? slotAt(x, y) : -1
      if (!d.moved || wanted.current >= 0) once({ a: 'draw', from: d.from })
    } else if (!d.moved) setChosen((c) => (c === d.u ? -1 : d.u))
    else if (inside(throwRef.current, x, y)) throwIt(d.u)
    else if (inside(endRef.current, x, y)) finish(d.u)
    else {
      const s = slotAt(x, y)
      if (s >= 0) moveTo(d.u, s)
    }
  })
  const start = (e: React.PointerEvent, from: Drag['from'], u: number) => (from === 'hand' || canDraw) && pull(e, from, u)
  const sort = useCallback((pairs: boolean) => sign && put(layOut(arrange(hand, sign, pairs))), [hand, sign, handKey])

  // ---- countdown for my own step, shown for the last seconds
  const [, setBeat] = useState(0)
  const deadline = useRef({ key: '', at: 0 })
  if (view && deadline.current.key !== step) deadline.current = { key: step, at: Date.now() + (phase === 'draw' ? DRAW_MS : DROP_MS) - view.age }
  useEffect(() => {
    if (!mine) return
    const t = window.setInterval(() => setBeat((b) => b + 1), 1000)
    return () => window.clearInterval(t)
  }, [mine])
  const left = Math.max(0, Math.ceil((deadline.current.at - Date.now()) / 1000))
  const clock = mine && left <= 12 ? ` · ${left}s` : ''

  const result = view?.result ?? null
  const line = !view || !inGame
    ? ''
    : hostGone
      ? "the table's opener is gone, waiting for them to come back…"
      : phase === 'score'
        ? ''
        : canDraw
          ? `> your turn: take a tile from the pile or from the left${clock}`
          : canDrop
            ? `> throw a tile to the right${clock}`
            : `${seats[view.turn]?.name} ${phase === 'draw' ? 'takes a tile…' : 'throws a tile…'}`

  const top = Math.max(...seats.map((p) => p.points)), first = seats.filter((p) => p.points === top)
  const paid = view ? seats.filter((p) => view.payouts[p.pid]) : []
  const myWin = me && view ? (view.payouts[me.pid] ?? 0) : 0
  const small = Math.max(22, Math.min(40, w * 0.8))
  const isMark = (t: Tile) => !!sign && isOkey(t, sign)
  const held = drag?.moved ? (drag.from === 'hand' ? hand.find((t) => t.u === drag.u) : drag.from === 'left' ? seats[prev(base)]?.top : null) : undefined

  /** the tiles a player threw lie between them and the next one */
  const thrown = (seat: number) => {
    const p = seats[seat], at = place(seat), mineToTake = canDraw && seat === prev(base) && !!p?.top
    return (
      <div
        key={`t${p.pid}`}
        ref={at === 'bottom' ? throwRef : undefined}
        className={`ok-thrown by-${at} ${mineToTake ? 'take' : ''} ${at === 'bottom' && canDrop ? 'drop' : ''}`}
        style={{ minWidth: small * 1.2, minHeight: small * 1.6 }}
        title={mineToTake ? 'take this tile' : at === 'bottom' && canDrop ? 'pull a tile here to throw it' : undefined}
        onPointerDown={(e) => mineToTake && start(e, 'left', p.top!.u)}
        onClick={() => at === 'bottom' && canDrop && chosen >= 0 && throwIt(chosen)}
      >
        {p.top && !(drag?.moved && drag.from === 'left' && mineToTake) && <TileView key={p.top.u} tile={p.top} w={small} className={`fall ${isMark(p.top) ? 'mark' : ''}`} />}
      </div>
    )
  }

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${view.fun ? 'for fun' : inGame || phase === 'end' ? `pot ${view.pot} ~v~` : `${stake} ~v~ each`}`}
            {view && inGame && ` · hand ${view.handNo}`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <button className="btn ghost" onClick={onLeave}>
          Leave
        </button>
      </div>

      <div className="game-board ok-board" ref={board}>
        {!view ? (
          <div className="hand-empty muted">connecting to the table…</div>
        ) : phase === 'lobby' ? (
          <OkeyLobby
            seats={seats}
            me={me}
            isHost={isHost}
            fun={view.fun}
            stake={stake}
            myPoints={myPoints}
            prize="the best player"
            onStake={(stake, fun) => onAction({ a: 'stake', stake, fun })}
            onIn={(value) => onAction({ a: 'in', value })}
            rules="The tile one higher than the turned one is the okey: it stands for any tile (the star stands for the okey's own number). Finish with groups of 3+ (one number in different colours, or a row in one colour) or with 7 pairs. The others lose 2 points, 4 with pairs or when you finish with the okey, 8 with both. The turned tile's twin in your first turn: show it, the others lose 1. Somebody at 0 ends the game."
          >
            {isHost ? (
              <button className="btn ghost" onClick={() => onAction({ a: 'from', value: view.from === 20 ? 10 : 20 })} title="How many points everybody starts with">
                {view.from === 20 ? '20 points · about 9 hands' : '10 points · about 5 hands'}
              </button>
            ) : (
              <small className="muted">everybody starts with {view.from} points</small>
            )}
          </OkeyLobby>
        ) : (
          <>
            <div className="ok-table">
              {seats.map((p, i) =>
                i === view.me ? null : (
                  <div key={p.pid} data-pid={p.pid} className={`opp ok-seat ${place(i)} ${(phase === 'draw' || phase === 'drop') && view.turn === i ? 'turn' : ''}`}>
                    <div className="opp-name">
                      {p.name}
                      {p.away && <small className="muted"> (bot plays)</small>}
                    </div>
                    <small>
                      <b className="bj-num">{p.points}</b> pts{p.shown && <span className="muted"> · showed</span>}
                    </small>
                  </div>
                ),
              )}
              {phase !== 'end' && seats.map((_, i) => thrown(i))}

              <div className="ok-middle">
                {phase === 'score' && result ? (
                  <div className="bt-box ok-result">
                    <div className="bet-title">
                      {result.seat < 0 ? (
                        'the pile is empty: nobody finished'
                      ) : (
                        <>
                          <b>{result.seat === view.me ? 'you' : seats[result.seat]?.name}</b> finished{result.pairs ? ' with 7 pairs' : ''}
                          {result.okey ? ' and threw the okey' : ''} · the others -{result.cost}
                        </>
                      )}
                    </div>
                    <div className="ok-groups">
                      {result.groups.map((g, k) => (
                        <span key={k} className="ok-group">
                          {g.map((t) => (
                            <TileView key={t.u} tile={t} w={Math.min(28, w)} className={isMark(t) ? 'mark' : ''} />
                          ))}
                        </span>
                      ))}
                    </div>
                    <small className="muted">{seats.some((p) => p.points <= 0) ? 'final result in a moment…' : 'next hand in a moment…'}</small>
                  </div>
                ) : phase === 'end' ? (
                  <div className="bt-box">
                    <div className="result-title">
                      <b>{first.map((p) => p.name).join(' + ')}</b> won
                    </div>
                    <small className="muted">{[...seats].sort((a, b) => b.points - a.points).map((p) => `${p.name} ${p.points}`).join(' · ')}</small>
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
                ) : (
                  <>
                    <div className="ok-spot">
                      {sign && <TileView tile={sign} w={small} title="the turned tile" />}
                      <small className="muted">turned</small>
                    </div>
                    <div className="ok-spot">
                      <div className={`ok-pile ${canDraw ? 'take' : ''}`} onPointerDown={(e) => start(e, 'pile', -1)} title={canDraw ? 'take a tile' : `${view.left} tiles left`}>
                        <TileView tile={null} w={small} />
                      </div>
                      <small className="muted">{view.left} left</small>
                    </div>
                    <div className="ok-spot">
                      <div
                        ref={endRef}
                        className={`ok-end ${canDrop ? 'drop' : ''}`}
                        style={{ width: small * 1.13, height: small * 1.55 }}
                        title="pull your last tile here to finish the hand"
                        onClick={() => canDrop && chosen >= 0 && finish(chosen)}
                      />
                      <small className="muted">finish</small>
                    </div>
                  </>
                )}
              </div>
            </div>

            {(line || noText) && (
              <div className={`turn-line ${noText ? 'lose-text' : mine ? 'mine' : ''}`} aria-live="polite">
                {noText || line}
              </div>
            )}

            {me && phase !== 'end' && (
              <div className="ok-my">
                <div className="ok-bar">
                  <span>
                    <b>{me.name}</b> <b className="bj-num">{me.points}</b> pts
                    {okey && (
                      <small className="muted">
                        {' '}
                        · okey: <span style={{ color: okeyInk(OKEY_COLORS[okey.c]) }}>{OKEY_COLORS[okey.c] === 'black' ? 'white' : OKEY_COLORS[okey.c]} {okey.n}</span>
                      </small>
                    )}
                  </span>
                  <span className="ok-buttons">
                    {view.canShow && (
                      <button className="btn ghost" onClick={() => once({ a: 'show' })} title="You hold the turned tile's twin: the others lose 1 point">
                        show · others -1
                      </button>
                    )}
                    {canDrop && chosen >= 0 && (
                      <>
                        <button className="btn ghost" onClick={() => throwIt(chosen)}>
                          throw
                        </button>
                        <button className="btn ghost" onClick={() => finish(chosen)}>
                          finish
                        </button>
                      </>
                    )}
                    <button className="btn ghost" onClick={() => sort(false)} title="Sort into groups and rows">
                      groups
                    </button>
                    <button className="btn ghost" onClick={() => sort(true)} title="Sort into pairs">
                      pairs
                    </button>
                  </span>
                </div>
                <div className={`ok-rack ${mine ? 'turn' : ''}`} ref={rackRef} style={{ width: R.W, height: R.H }}>
                  <Rack w={w} />
                  {hand.map((t) => {
                    const [x, y] = R.at(placed[t.u] ?? 0)
                    return (
                      <div
                        key={t.u}
                        data-u={t.u}
                        className={`ok-mine ${chosen === t.u ? 'chosen' : ''} ${view.fresh === t.u ? 'fresh' : ''} ${drag?.moved && drag.u === t.u && drag.from === 'hand' ? 'away' : ''}`}
                        style={{ left: x, top: y }}
                        onPointerDown={(e) => start(e, 'hand', t.u)}
                      >
                        <TileView tile={t} w={w} className={isMark(t) ? 'mark' : ''} title={isMark(t) ? 'the okey: stands for any tile' : undefined} />
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      {drag?.moved && held !== undefined && (
        <div className="ok-drag" style={{ left: drag.x - Math.min(drag.dx, w), top: drag.y - Math.min(drag.dy, w * 1.4) }}>
          <TileView tile={held} w={w} className={held && isMark(held) ? 'mark' : ''} />
        </div>
      )}
    </div>
  )
}
