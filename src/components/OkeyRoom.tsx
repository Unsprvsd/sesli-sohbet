import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { OKEY, OKEY_COLORS, OkeyPainter, type OkeyFace } from '../ascii/scenes/okey'
import { DRAW_MS, DROP_MS, SEATS, STAKE_MAX, act, arrange, emptyState, isOkey, isView, okeyOf, prev, running, setSeats, tick, viewFor, type Action, type OkeyState, type OkeyView, type Tile } from '../games/okey'
import type { Rules } from '../games/useTable'
import type { TableInfo } from './GameRoom'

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
const COLS = 15
const faceOf = (t: Tile): OkeyFace => (t.c === 4 ? 'joker' : { color: OKEY_COLORS[t.c], n: t.n })
const nameOf = (t: Tile) => (t.c === 4 ? 'false joker' : `${OKEY_COLORS[t.c]} ${t.n}`)

let painter: OkeyPainter | null = null
const paint = (c: HTMLCanvasElement) => (painter ??= new OkeyPainter(getComputedStyle(c).fontFamily || 'monospace'))
const PAD = 10

/** one tile (null = the back); w = its width */
function TileView({ tile, w, className = '', title }: { tile: Tile | null; w: number; className?: string; title?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const T = OkeyPainter.size(w), W = T.w + T.d, H = T.h + T.d, key = tile ? `${tile.c}:${tile.n}` : 'back'
  useLayoutEffect(() => {
    const c = ref.current!, dpr = window.devicePixelRatio || 1, g = c.getContext('2d')!
    c.width = Math.ceil((W + PAD * 2) * dpr)
    c.height = Math.ceil((H + PAD * 2) * dpr)
    g.scale(dpr, dpr)
    paint(c).draw(g, tile ? faceOf(tile) : 'back', PAD, PAD, w)
  }, [key, w, W, H])
  return (
    <span className={`ok-tile ${className}`} style={{ width: W, height: H }} title={title} role="img" aria-label={tile ? nameOf(tile) : 'tile, face down'}>
      <canvas ref={ref} style={{ left: -PAD, top: -PAD, width: W + PAD * 2, height: H + PAD * 2 }} />
    </span>
  )
}

/** the rack as a picture; tells where every place is */
function rackPlaces(w: number) {
  const T = OkeyPainter.size(w), step = w + T.d + 3, m = w * 0.35, row = T.h + T.d + w * 0.44
  return { W: COLS * step + m * 2, H: m * 0.6 + 2 * row, step, at: (slot: number): [number, number] => [m + (slot % COLS) * step, m * 0.6 + Math.floor(slot / COLS) * row] }
}
function Rack({ w }: { w: number }) {
  const ref = useRef<HTMLCanvasElement>(null), R = rackPlaces(w)
  useLayoutEffect(() => {
    const c = ref.current!, dpr = window.devicePixelRatio || 1, g = c.getContext('2d')!
    c.width = Math.ceil((R.W + PAD * 2) * dpr)
    c.height = Math.ceil((R.H + PAD * 2) * dpr)
    g.scale(dpr, dpr)
    paint(c).rack(g, PAD, PAD, COLS, w)
  }, [w, R.W, R.H])
  return <canvas ref={ref} className="ok-rack-pic" style={{ left: -PAD, top: -PAD, width: R.W + PAD * 2, height: R.H + PAD * 2 }} />
}

type Places = Record<number, number>
/** put groups on the rack with a free place between them; without the gaps if there is no room */
function layOut(groups: Tile[][]): Places {
  for (const gap of [1, 0]) {
    const out: Places = {}
    let slot = 0, fits = true
    for (const g of groups) {
      // a group stays in one row
      if (gap && g.length <= COLS && (slot % COLS) + g.length > COLS) slot = Math.ceil(slot / COLS) * COLS
      for (const t of g) out[t.u] = slot++
      if (slot > COLS * 2) fits = false
      if (gap && slot % COLS) slot++
    }
    if (fits) return out
  }
  return {}
}

type Drag = { from: 'hand' | 'pile' | 'left'; u: number; x: number; y: number; sx: number; sy: number; dx: number; dy: number; moved: boolean }

export default function OkeyRoom({ table, view, isHost, hostGone, onAction, onLeave, myPoints }: Props) {
  const phase = view?.phase ?? 'lobby'
  const seats = view?.seats ?? []
  const me = view ? seats[view.me] : undefined
  const inGame = running(phase)
  const base = view && view.me >= 0 ? view.me : 0
  const place = (seat: number) => PLACES[(seat - base + SEATS) % SEATS]
  const mine = !!view && !!me && view.turn === view.me && (phase === 'draw' || phase === 'drop')
  const people = seats.filter((p) => !p.bot)
  const stake = view?.stake ?? 0
  const short = !!view && !view.fun && myPoints < stake
  const setStake = (v: number, fun = view?.fun ?? false) => onAction({ a: 'stake', stake: v, fun })
  const sign = view?.sign ?? null
  const okey: Tile | null = sign ? { u: -1, ...okeyOf(sign) } : null

  // ---- how big a tile is: 15 have to fit next to each other
  const board = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(OKEY.size)
  useLayoutEffect(() => {
    const el = board.current
    if (!el) return
    const fit = () => {
      const T = OkeyPainter.size(1)
      const wide = (el.clientWidth - 14 - COLS * 3) / (COLS * (1 + T.d) + 0.7)
      // (on a wide screen the table above needs its height too)
      const tall = el.clientWidth > 700 ? (el.clientHeight - 290) / (2 * (T.h + T.d + 0.44) + 0.21) : 99
      setW(Math.round(Math.max(17, Math.min(OKEY.size, wide, Math.max(30, tall))) * 2) / 2)
    }
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    fit()
    return () => ro.disconnect()
  }, [])
  const R = rackPlaces(w)

  // ---- where my tiles stand
  const hand = view?.hand ?? []
  const handKey = view ? `${view.round}:${view.handNo}` : ''
  const store = `sesli-sohbet:okey-rack:${table.id}`
  const [places, setPlaces] = useState<Places>(() => {
    try {
      const s = JSON.parse(sessionStorage.getItem(store) || 'null')
      return s && typeof s.places === 'object' ? { ...s.places, key: s.key } : {}
    } catch {
      return {}
    }
  })
  /** the place a tile was pulled to before the host answered */
  const wanted = useRef(-1)
  const placed = useMemo(() => {
    const out: Places = {}, taken = new Set<number>(), same = (places as Record<string, unknown>).key === handKey
    const fresh: Tile[] = []
    for (const t of hand) {
      const s = same ? places[t.u] : undefined
      if (typeof s === 'number' && s >= 0 && s < COLS * 2 && !taken.has(s)) {
        out[t.u] = s
        taken.add(s)
      } else fresh.push(t)
    }
    // a new hand lies there by colour; a new tile goes where I pulled it, or to the first free place
    if (fresh.length === hand.length) return layOut([[...hand].sort((a, b) => a.c - b.c || a.n - b.n)])
    for (const t of fresh) {
      let s = wanted.current
      if (s < 0 || taken.has(s)) {
        s = COLS * 2 - 1
        while (taken.has(s)) s--
      }
      out[t.u] = s
      taken.add(s)
    }
    return out
  }, [hand, places, handKey])
  const placedKey = JSON.stringify(placed)
  useEffect(() => {
    if (!hand.length) return
    wanted.current = -1
    setPlaces((p) => (JSON.stringify({ ...placed, key: handKey }) === JSON.stringify(p) ? p : ({ ...placed, key: handKey } as unknown as Places)))
    try {
      sessionStorage.setItem(store, JSON.stringify({ key: handKey, places: placed }))
    } catch {
      /* storage blocked */
    }
  }, [placedKey, handKey, store])
  const put = (next: Places) => setPlaces({ ...next, key: handKey } as unknown as Places)

  /** to a free place, or between two tiles: the others move towards the next gap */
  const moveTo = (u: number, slot: number) => {
    const next = { ...placed }, who = new Map(Object.entries(next).filter(([k]) => Number(k) !== u).map(([k, s]) => [s, Number(k)]))
    delete next[u]
    if (who.has(slot)) {
      const row = Math.floor(slot / COLS)
      for (const dir of [1, -1]) {
        let gap = slot
        while (Math.floor(gap / COLS) === row && gap >= 0 && who.has(gap)) gap += dir
        if (gap < 0 || Math.floor(gap / COLS) !== row) continue
        for (let s = gap; s !== slot; s -= dir) next[who.get(s - dir)!] = s
        break
      }
    }
    next[u] = slot
    put(next)
  }

  // ---- taking, throwing, dragging
  const [chosen, setChosen] = useState(-1)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [no, setNo] = useState('')
  const rackRef = useRef<HTMLDivElement>(null)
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

  const slotAt = (x: number, y: number): number => {
    const r = rackRef.current?.getBoundingClientRect()
    if (!r) return -1
    const px = x - r.left, py = y - r.top, row = py < R.H / 2 ? 0 : 1
    if (px < -R.step || px > R.W + R.step || py < -20 || py > R.H + 30) return -1
    return row * COLS + Math.max(0, Math.min(COLS - 1, Math.floor((px - w * 0.35) / R.step)))
  }
  const inside = (el: HTMLElement | null, x: number, y: number) => {
    const r = el?.getBoundingClientRect()
    return !!r && x > r.left - 14 && x < r.right + 14 && y > r.top - 14 && y < r.bottom + 14
  }
  const start = (e: React.PointerEvent, from: Drag['from'], u: number) => {
    if (e.button || (from !== 'hand' && !canDraw)) return
    e.preventDefault()
    const r = e.currentTarget.getBoundingClientRect()
    setDrag({ from, u, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false })
  }
  const dragRef = useRef(drag)
  dragRef.current = drag
  const drop = useRef((_x: number, _y: number) => {})
  drop.current = (x, y) => {
    const d = dragRef.current
    setDrag(null)
    if (!d) return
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
  }
  const dragging = !!drag
  useEffect(() => {
    if (!dragging) return
    const move = (e: PointerEvent) => setDrag((d) => d && { ...d, x: e.clientX, y: e.clientY, moved: d.moved || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5 })
    const up = (e: PointerEvent) => drop.current(e.clientX, e.clientY)
    const stop = () => setDrag(null)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', stop)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', stop)
    }
  }, [dragging])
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
          <>
            <div className="opponents">
              {Array.from({ length: SEATS }, (_, i) => (
                <div key={i} className="opp">
                  <div className="opp-name">{seats[i]?.name ?? 'bot'}</div>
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
                    you have {myPoints} ~v~ · the best player takes {stake * people.length} ~v~
                  </small>
                  {!isHost && <small className="muted">the table's opener sets the stake</small>}
                </>
              )}
              {isHost ? (
                <button className="btn ghost" onClick={() => onAction({ a: 'from', value: view.from === 20 ? 10 : 20 })} title="How many points everybody starts with">
                  {view.from === 20 ? '20 points · about 9 hands' : '10 points · about 5 hands'}
                </button>
              ) : (
                <small className="muted">everybody starts with {view.from} points</small>
              )}
              {me ? (
                <button className={`btn in-btn ${me.inn ? 'ghost' : ''}`} onClick={() => onAction({ a: 'in', value: !me.inn })} disabled={!me.inn && short} title={!me.inn && short ? 'Not enough points: catch some gulls first' : undefined}>
                  {me.inn ? 'out' : "I'm in"}
                </button>
              ) : (
                <small className="muted">this table is full</small>
              )}
              {me && !me.inn && short && <small className="warn-text">not enough points for this stake</small>}
              <small className="muted">
                starts when everyone at the table is in{people.length < SEATS ? ` · bots take the free seats (${SEATS - people.length})` : ''}
              </small>
            </div>
            <div className="bt-rules muted">
              The tile one higher than the turned one is the okey: it stands for any tile (the star stands for the okey's own number). Finish with groups of 3+ (one
              number in different colours, or a row in one colour) or with 7 pairs. The others lose 2 points, 4 with pairs or when you finish with the okey, 8 with
              both. The turned tile's twin in your first turn: show it, the others lose 1. Somebody at 0 ends the game.
            </div>
          </>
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
                        · okey: <span style={{ color: OKEY[OKEY_COLORS[okey.c]] }}>{OKEY_COLORS[okey.c] === 'black' ? 'white' : OKEY_COLORS[okey.c]} {okey.n}</span>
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
