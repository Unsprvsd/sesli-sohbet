import { useEffect, useRef, useState } from 'react'
import { OKEY_COLORS, okeyInk } from '../ascii/scenes/okey'
import { isOkey, okeyOf, prev, SEATS, type Tile } from '../games/okey'
import { DRAW_MS, DROP_MS, HANDS, OPEN_AT, OPEN_PAIRS, act, addTo, bestMelds, checkLay, emptyState, fits, isPair, isView, pairsIn, readMeld, running, setSeats, tick, viewFor, type Action, type Meld, type State101, type View101 } from '../games/okey101'
import type { Rules } from '../games/useTable'
import type { TableInfo } from './GameRoom'
import OkeyLobby from './OkeyLobby'
import { COLS, Rack, TileView, inside, layOut, useDrag, useRack, useTileSize, type Drag, type Places } from './OkeyRack'

/** Okey 101 table (rules: src/games/okey101.ts): the melds of everybody lie in the middle, my
 *  rack at the bottom. What stands next to each other on my rack (with a free place around it)
 *  is read as a meld; one button lays them all. You stay in your voice room. */

export const RULES_101: Rules<State101, View101, Action> = {
  kind: 'okey101',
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
  view: View101 | null
  isHost: boolean
  /** nobody runs the table right now */
  hostGone: boolean
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points (for the bet box) */
  myPoints: number
}

/** melds with a free place around each, then the rest: 22 tiles on 2 x 15 places */
function layMelds(groups: Tile[][], rest: Tile[]): Places {
  const used = [0, 0], out: Places = {}
  for (const g of [...groups].sort((a, b) => b.length - a.length)) {
    const row = used[0] + g.length <= COLS ? 0 : used[1] + g.length <= COLS ? 1 : -1
    if (row < 0) return layOut([...groups, rest])
    g.forEach((t, i) => (out[t.u] = row * COLS + used[row] + i))
    used[row] += g.length + 1
  }
  // the rest fills what is free behind them
  const free = [0, 1].flatMap((row) => Array.from({ length: Math.max(0, COLS - used[row]) }, (_, i) => row * COLS + used[row] + i))
  if (free.length < rest.length) return layOut([...groups, rest])
  rest.forEach((t, i) => (out[t.u] = free[i]))
  return out
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n))

export default function Okey101Room({ table, view, isHost, hostGone, onAction, onLeave, myPoints }: Props) {
  const phase = view?.phase ?? 'lobby'
  const seats = view?.seats ?? []
  const me = view ? seats[view.me] : undefined
  const inGame = running(phase)
  const base = view && view.me >= 0 ? view.me : 0
  const mine = !!view && !!me && view.turn === view.me && (phase === 'draw' || phase === 'drop')
  const canDraw = mine && phase === 'draw', canDrop = mine && phase === 'drop'
  const stake = view?.stake ?? 0
  const sign = view?.sign ?? null
  const okey = sign ? okeyOf(sign) : null
  const due = view?.due ?? -1
  const { board, w } = useTileSize(330)
  const hand = view?.hand ?? []
  const handKey = view ? `${view.round}:${view.handNo}` : ''
  const { R, rackRef, placed, put, moveTo, wanted, slotAt } = useRack(hand, handKey, `sesli-sohbet:101-rack:${table.id}`, w)

  // ---- what lies ready on my rack
  const blocks: Tile[][] = []
  {
    const at = new Map(hand.map((t) => [placed[t.u], t]))
    for (let s = 0; s < COLS * 2; s++) {
      const t = at.get(s)
      if (!t) continue
      if (s % COLS && at.has(s - 1)) blocks[blocks.length - 1].push(t)
      else blocks.push([t])
    }
  }
  const shapes = sign ? blocks.map((b) => readMeld(b, sign)) : []
  const melds = blocks.filter((_, i) => shapes[i]), pairs = sign ? blocks.filter((b) => isPair(b, sign)) : []
  const value = shapes.reduce((n, x) => n + (x?.value ?? 0), 0)
  const ready = (() => {
    if (!me || !sign) return null
    for (const g of me.opened === 'pairs' ? [pairs] : me.opened === 'sets' ? [melds] : [melds, pairs]) if (g.length && checkLay({ hand, opened: me.opened }, g, due, sign)) return g
    return null
  })()
  const good = new Set((me?.opened === 'pairs' || (ready && ready === pairs) ? pairs : melds).flat().map((t) => t.u))

  // ---- taking, laying, throwing
  const [chosen, setChosen] = useState(-1)
  const [no, setNo] = useState('')
  const warned = useRef(-1)
  const throwRef = useRef<HTMLDivElement>(null)
  const sent = useRef(0)
  const once = (a: Action) => {
    if (Date.now() - sent.current < 300) return
    sent.current = Date.now()
    onAction(a)
  }
  const step = `${handKey}:${view?.turn}:${phase}`
  useEffect(() => {
    setNo('')
    setChosen(-1)
    warned.current = -1
  }, [step])
  useEffect(() => {
    if (!no) return
    const t = window.setTimeout(() => setNo(''), 5000)
    return () => window.clearTimeout(t)
  }, [no])
  const throwIt = (u: number) => {
    const t = hand.find((x) => x.u === u)
    if (!canDrop || !t || !sign || !view) return
    if (due >= 0) return setNo('use the tile you took from the left first, or give it back')
    const why = isOkey(t, sign) ? 'this is the okey' : fits(view.melds, t, sign) ? 'this tile fits on the table' : ''
    if (why && hand.length > 1 && warned.current !== u) {
      warned.current = u
      return setNo(`${why}: 101 penalty points. Throw it again if you want that`)
    }
    once({ a: 'drop', u })
  }
  const add = (u: number, m: Meld, low: boolean) => {
    const t = hand.find((x) => x.u === u)
    if (!canDrop || !t || !sign) return
    if (!me?.opened) return setNo('open your hand first')
    if (hand.length < 2) return setNo('the last tile has to be thrown')
    if (!addTo(m, t, sign, low)) return setNo('this tile does not fit there')
    once({ a: 'add', u, meld: m.id, low })
    setChosen(-1)
  }
  const lay = () => ready && once({ a: 'lay', groups: ready.map((g) => g.map((t) => t.u)) })
  const { drag, start: pull } = useDrag((d, x, y) => {
    if (d.from !== 'hand') {
      wanted.current = d.moved ? slotAt(x, y) : -1
      if (!d.moved || wanted.current >= 0) once({ a: 'draw', from: d.from })
      return
    }
    if (!d.moved) return setChosen((c) => (c === d.u ? -1 : d.u))
    const el = document.elementFromPoint(x, y)?.closest('[data-meld]'), m = view?.melds.find((q) => String(q.id) === el?.getAttribute('data-meld'))
    if (m && el) {
      const r = el.getBoundingClientRect()
      return add(d.u, m, x < r.left + r.width / 2)
    }
    if (inside(throwRef.current, x, y)) return throwIt(d.u)
    const s = slotAt(x, y)
    if (s >= 0) moveTo(d.u, s)
  })
  const start = (e: React.PointerEvent, from: Drag['from'], u: number) => (from === 'hand' || canDraw) && pull(e, from, u)
  const sort = (byPairs: boolean) => {
    if (!sign) return
    const b = byPairs ? pairsIn(hand, sign) : bestMelds(hand, sign, 'open')
    put(layMelds(b.groups, b.rest))
  }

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
  const clock = mine && left <= 15 ? ` · ${left}s` : ''

  const fined = view?.fined
  const fineText = fined ? `${fined.seat === view!.me ? 'you' : seats[fined.seat]?.name} threw ${fined.why === 'okey' ? 'the okey' : 'a tile that fits'}: +101` : ''
  const line = !view || !inGame || phase === 'score'
    ? ''
    : hostGone
      ? "the table's opener is gone, waiting for them to come back…"
      : canDraw
        ? `> your turn: take a tile${clock}`
        : canDrop
          ? due >= 0
            ? `> use the tile you took, or give it back${clock}`
            : `> ${me?.opened ? 'lay what you can, then throw a tile' : 'throw a tile to the right'}${clock}`
          : `${seats[view.turn]?.name} ${phase === 'draw' ? 'takes a tile…' : 'is playing…'}`

  const small = Math.max(22, Math.min(38, w * 0.72)), tiny = Math.max(17, Math.min(25, w * 0.5))
  const isMark = (t: Tile) => !!sign && isOkey(t, sign)
  const from = seats[prev(base)]
  const held = drag?.moved ? (drag.from === 'hand' ? hand.find((t) => t.u === drag.u) : drag.from === 'left' ? from?.top : null) : undefined
  /** the tile in my hand right now: the melds it fits on light up */
  const active = canDrop && me?.opened && hand.length > 1 ? hand.find((t) => t.u === (drag?.moved && drag.from === 'hand' ? drag.u : chosen)) : undefined
  const tile = (t: Tile, size: number, cls = '') => <TileView key={t.u} tile={t} w={size} className={`${cls} ${isMark(t) ? 'mark' : ''}`} />

  const low = Math.min(...seats.map((p) => p.score)), first = seats.filter((p) => p.score === low)
  const paid = view ? seats.filter((p) => view.payouts[p.pid]) : []
  const myWin = me && view ? (view.payouts[me.pid] ?? 0) : 0
  const result = view?.result
  const sheet = view && (
    <table className="bt-sheet ok-sheet">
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
              <td key={i}>{signed(n)}</td>
            ))}
          </tr>
        ))}
        <tr className="bt-total">
          <td>total</td>
          {seats.map((p) => (
            <td key={p.pid}>{p.score}</td>
          ))}
        </tr>
      </tbody>
    </table>
  )

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${view.fun ? 'for fun' : inGame || phase === 'end' ? `pot ${view.pot} ~v~` : `${stake} ~v~ each`}`}
            {view && inGame && ` · hand ${view.handNo} of ${view.hands} · the lowest score wins`}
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
            prize="the lowest score"
            onStake={(stake, fun) => onAction({ a: 'stake', stake, fun })}
            onIn={(value) => onAction({ a: 'in', value })}
            rules="21 tiles each. Open your hand with melds worth 101 or more in one turn (3-4 of one number in different colours, or 3+ in a row in one colour; no 12-13-1), or with 5 pairs. Then lay more melds and put single tiles onto any meld on the table. The tile from the left has to be used at once. Throwing the okey or a tile that fits on the table: 101 penalty points. First without tiles: -101. The others: the sum of their tiles (an okey 101, double after pairs), 202 if they never opened."
          >
            {isHost ? (
              <button className="btn ghost" onClick={() => onAction({ a: 'hands', value: HANDS[(HANDS.indexOf(view.hands) + 1) % HANDS.length] })} title="How many hands are played">
                {view.hands} hands
              </button>
            ) : (
              <small className="muted">{view.hands} hands</small>
            )}
          </OkeyLobby>
        ) : (
          <>
            <div className="o1-seats">
              {[3, 2, 1].map((d) => {
                const i = (base + d) % SEATS, p = seats[i]
                return (
                  <div key={p.pid} className="o1-seat">
                    <div data-pid={p.pid} className={`opp ok-seat ${(phase === 'draw' || phase === 'drop') && view.turn === i ? 'turn' : ''}`}>
                      <div className="opp-name">
                        {p.name}
                        {p.away && <small className="muted"> (bot plays)</small>}
                      </div>
                      <small>
                        <b className="bj-num">{p.score}</b> · {p.tiles} tiles{p.opened && <span className="muted"> · open{p.opened === 'pairs' ? ' (pairs)' : ''}</span>}
                        {p.fine > 0 && phase !== 'score' && <span className="lose-text"> +{p.fine}</span>}
                      </small>
                    </div>
                    {d !== 3 && phase !== 'end' && <div className="o1-top">{p.top && tile(p.top, tiny, 'fall')}</div>}
                  </div>
                )
              })}
            </div>

            <div className="o1-middle">
              {phase !== 'end' && phase !== 'score' && (
                <div className="o1-side">
                  <div className="ok-spot">
                    <div
                      className={`ok-thrown by-left ${canDraw && from?.top ? 'take' : ''}`}
                      style={{ minWidth: small * 1.2, minHeight: small * 1.6 }}
                      title={canDraw ? 'take this tile (you have to use it at once)' : undefined}
                      onPointerDown={(e) => from?.top && start(e, 'left', from.top.u)}
                    >
                      {from?.top && !(drag?.moved && drag.from === 'left') && tile(from.top, small, 'fall')}
                    </div>
                    <small className="muted">{from?.name}</small>
                  </div>
                  <div className="ok-spot">
                    <div className={`ok-pile ${canDraw ? 'take' : ''}`} onPointerDown={(e) => start(e, 'pile', -1)} title={canDraw ? 'take a tile' : undefined}>
                      <TileView tile={null} w={small} />
                    </div>
                    <small className="muted">{view.left} left</small>
                  </div>
                </div>
              )}

              {phase === 'score' && result ? (
                <div className="bt-box ok-result">
                  <div className="bet-title">
                    {result.seat < 0 ? (
                      result.why === 'pairs' ? 'everybody opened with pairs: nobody can finish' : 'the pile is empty: nobody finished'
                    ) : (
                      <>
                        <b>{result.seat === view.me ? 'you' : seats[result.seat]?.name}</b> finished{result.direct ? ' in one go' : ''}
                        {result.pairs ? ' with pairs' : ''}
                        {result.okey ? ' and threw the okey' : ''}
                      </>
                    )}
                  </div>
                  {sheet}
                  <small className="muted">{view.handNo >= view.hands ? 'final result in a moment…' : 'next hand in a moment…'}</small>
                </div>
              ) : phase === 'end' ? (
                <div className="bt-box">
                  <div className="result-title">
                    <b>{first.map((p) => p.name).join(' + ')}</b> won
                  </div>
                  {sheet}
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
                <div className="o1-melds">
                  {!view.melds.length && <small className="muted o1-none">nobody has opened yet</small>}
                  {seats.map((p, i) => {
                    const own = view.melds.filter((m) => m.by === i)
                    return own.length ? (
                      <div key={p.pid} className="o1-own">
                        <small className="muted">{p === me ? 'you' : p.name}</small>
                        {own.map((m) => (
                          <span
                            key={m.id}
                            data-meld={m.id}
                            className={`o1-meld ${active && sign && addTo(m, active, sign) ? 'fits' : ''}`}
                            onClick={(e) => {
                              const r = e.currentTarget.getBoundingClientRect()
                              if (chosen >= 0) add(chosen, m, e.clientX < r.left + r.width / 2)
                            }}
                          >
                            {m.tiles.map((t) => tile(t, tiny))}
                          </span>
                        ))}
                      </div>
                    ) : null
                  })}
                </div>
              )}

              {phase !== 'end' && phase !== 'score' && (
                <div className="o1-side">
                  <div className="ok-spot">
                    {sign && <TileView tile={sign} w={small} title="the turned tile" />}
                    <small className="muted">turned</small>
                  </div>
                  <div className="ok-spot">
                    <div
                      ref={throwRef}
                      className={`ok-thrown by-bottom ${canDrop && due < 0 ? 'drop' : ''}`}
                      style={{ minWidth: small * 1.2, minHeight: small * 1.6 }}
                      title={canDrop ? 'pull a tile here to throw it' : undefined}
                      onClick={() => chosen >= 0 && throwIt(chosen)}
                    >
                      {me?.top && tile(me.top, small, 'fall')}
                    </div>
                    <small className="muted">throw</small>
                  </div>
                </div>
              )}
            </div>

            {(line || no) && (
              <div className={`turn-line ${no ? 'lose-text' : mine ? 'mine' : ''}`} aria-live="polite">
                {no || line}
                {!no && fineText && <small className="lose-text o1-fine"> · {fineText}</small>}
              </div>
            )}

            {me && phase !== 'end' && (
              <div className="ok-my">
                <div className="ok-bar">
                  <span>
                    <b>{me.name}</b> <b className="bj-num">{me.score}</b>
                    {me.fine > 0 && phase !== 'score' && <span className="lose-text"> +{me.fine}</span>}
                    {okey && (
                      <small className="muted">
                        {' '}
                        · okey: <span style={{ color: okeyInk(OKEY_COLORS[okey.c]) }}>{OKEY_COLORS[okey.c] === 'black' ? 'white' : OKEY_COLORS[okey.c]} {okey.n}</span>
                      </small>
                    )}
                    {inGame && phase !== 'score' && (
                      <small className={ready ? 'o1-ready' : 'muted'}>
                        {' '}
                        · {me.opened === 'pairs' ? `pairs ready: ${pairs.length}` : me.opened ? `melds ready: ${melds.length}` : `on your rack: ${value} / ${OPEN_AT} · pairs ${pairs.length} / ${OPEN_PAIRS}`}
                      </small>
                    )}
                  </span>
                  <span className="ok-buttons">
                    {canDrop && due >= 0 && (
                      <button className="btn ghost" onClick={() => once({ a: 'back' })} title="Give the tile from the left back and take one from the pile">
                        give back
                      </button>
                    )}
                    {canDrop && ready && (
                      <button className="btn lay-btn" onClick={lay}>
                        {me.opened ? 'lay' : 'open'}
                        {ready === melds && !me.opened ? ` · ${value}` : ''}
                      </button>
                    )}
                    {canDrop && chosen >= 0 && due < 0 && (
                      <button className="btn ghost" onClick={() => throwIt(chosen)}>
                        throw
                      </button>
                    )}
                    <button className="btn ghost" onClick={() => sort(false)} title="Sort into melds">
                      melds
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
                        className={`ok-mine ${chosen === t.u ? 'chosen' : ''} ${view.fresh === t.u ? 'fresh' : ''} ${good.has(t.u) ? 'good' : ''} ${drag?.moved && drag.u === t.u && drag.from === 'hand' ? 'away' : ''}`}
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
