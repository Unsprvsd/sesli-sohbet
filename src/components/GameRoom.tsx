import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import CardView, { LetterSwatch, cardSize } from './CardView'
import { SUITS } from '../ascii/scenes/cards'
import { viewFrom } from '../games/seats'
import { flyCard } from '../games/fly'
import { MAX_PLAYERS, canPlay, type Action, type Card, type Suit, type UfoView } from '../games/ufo'

/** Game tables: a table in the middle of the screen. You stay in your voice room.
 *  Anyone opens a table with + in the Games section (pick a game); it exists while
 *  someone sits at it (presence `game` / `gameKind` / `gameName`, no server).
 *  The game itself runs in the browser of whoever opened the table (src/games/). */
export const GAMES = [
  { kind: 'ufo', name: 'UFO', group: 'cards' },
  { kind: 'batak', name: 'Batak', group: 'cards' },
  { kind: 'okey', name: 'Okey', group: 'board' },
  { kind: 'okey101', name: '101 Okey', group: 'board' },
  { kind: 'kizma', name: 'Kızma Birader', group: 'board' },
  { kind: 'tombala', name: 'Tombala', group: 'board' },
  { kind: 'poker', name: 'Poker', group: 'casino' },
  { kind: 'blackjack', name: 'Blackjack', group: 'casino' },
  { kind: 'roulette', name: 'Roulette', group: 'casino' },
  { kind: 'aviator', name: 'Aviator', group: 'casino' },
  { kind: 'updown', name: 'Up / Down', group: 'casino' },
  { kind: 'barbut', name: 'Barbut', group: 'casino' },
] as const

/** headings of the game list, in this order */
export const GAME_GROUPS = ['cards', 'board', 'casino'] as const

export type GameKind = (typeof GAMES)[number]['kind']

export const isGameKind = (v: unknown): v is GameKind => GAMES.some((g) => g.kind === v)

/** one open table */
export type TableInfo = { id: string; kind: GameKind; name: string }

/** a table from untrusted data (presence / localStorage), or null */
export function toTable(id: unknown, kind: unknown, name: unknown): TableInfo | null {
  if (typeof id !== 'string' || !/^g-[a-z0-9]{4,32}$/i.test(id) || !isGameKind(kind)) return null
  const n = typeof name === 'string' && name.trim() ? name.trim().slice(0, 40) : GAMES.find((g) => g.kind === kind)!.name
  return { id, kind, name: n }
}

/** max people at one table */
export const MAX_SEATS = MAX_PLAYERS

type Props = {
  table: TableInfo
  myName: string
  /** my seat id at the table */
  pid: string
  /** the game as I may see it (null = waiting for the table's host) */
  view: UfoView | null
  isHost: boolean
  /** I won and have not taken the pot yet */
  claimable: boolean
  onClaim: (round: string) => void
  onAction: (action: Action) => void
  onLeave: () => void
  /** my gull points (for the bet box) */
  myPoints: number
}

const plural = (n: number) => (n === 1 ? 'card' : 'cards')

export default function GameRoom({ table, myName, pid, view, isHost, claimable, onClaim, onAction, onLeave, myPoints }: Props) {
  const players = view?.players ?? []
  const me = players.find((p) => p.pid === pid)
  const phase = view?.phase ?? 'lobby'
  const hand = view?.hand ?? []
  const myTurn = phase === 'play' && view?.turn === pid
  // the others from my seat: the player after me first, the one before me last
  const opponents = me
    ? viewFrom(players.map((p) => ({ id: p.pid, name: p.name })), pid).map((s) => players.find((p) => p.pid === s.id)!)
    : players
  const short = !!view && !view.fun && myPoints < view.stake
  const inCount = players.filter((p) => p.inn).length

  const playable = (c: Card) => myTurn && !!view && canPlay(c, view.top, view.color) && (view.drawn === null || view.drawn === c.uid)
  const hasPlayable = !!view && hand.some((c) => canPlay(c, view.top, view.color))
  const canDraw = myTurn && !hasPlayable && view?.drawn === null && (view?.drawLeft ?? 0) > 0
  const drawTitle = !myTurn ? 'Not your turn' : hasPlayable ? 'You have a card you can play' : 'Draw a card'
  const draw = () => {
    if (canDraw) onAction({ a: 'draw' })
  }

  /** a wild / +4 card waiting for its colour (card uid), null = none */
  const [picking, setPicking] = useState<number | null>(null)
  const pickGone = picking !== null && (!myTurn || !hand.some((c) => c.uid === picking))
  useEffect(() => {
    if (picking === null) return
    if (pickGone) setPicking(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicking(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [picking, pickGone])

  // --- card flights (src/games/fly.ts)
  const handRef = useRef<HTMLDivElement>(null)
  const drawRef = useRef<HTMLButtonElement>(null)
  const discardRef = useRef<HTMLDivElement>(null)
  /** one click = one card sent (the answer takes a moment) */
  const sent = useRef(0)

  const playCard = (c: Card, color?: Suit) => {
    if (Date.now() - sent.current < 400) return
    sent.current = Date.now()
    setPicking(null)
    const el = handRef.current?.querySelector<HTMLElement>(`[data-uid="${c.uid}"]`)
    const target = discardRef.current
    if (el && target) flyCard(el.querySelector('canvas'), el.getBoundingClientRect(), target.getBoundingClientRect())
    onAction({ a: 'play', uid: c.uid, color })
  }
  const click = (c: Card) => {
    if (!playable(c)) return
    if (c.color === 'wild') setPicking((p) => (p === c.uid ? null : c.uid))
    else playCard(c)
  }

  // new cards in my hand fly in from the draw pile
  const known = useRef<Set<number>>(new Set())
  const handKey = hand.map((c) => c.uid).join(',')
  useLayoutEffect(() => {
    const before = known.current
    known.current = new Set(hand.map((c) => c.uid))
    const pile = drawRef.current
    if (!before.size || !pile) return // first deal: they just appear
    let k = 0
    for (const c of hand) {
      if (before.has(c.uid)) continue
      const el = handRef.current?.querySelector<HTMLElement>(`[data-uid="${c.uid}"]`)
      if (!el) continue
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      el.style.visibility = 'hidden'
      flyCard(pile.querySelector('canvas'), pile.getBoundingClientRect(), el.getBoundingClientRect(), 260 + 120 * k++).then(() => {
        el.style.visibility = ''
      })
    }
  }, [handKey])

  // the others' moves fly too: a card they play goes from their box to the pile,
  // cards they draw go from the draw pile to their box
  const boardRef = useRef<HTMLDivElement>(null)
  const lastSeen = useRef<{ top: number | null; turn: string | null; phase: string; counts: Map<string, number> } | null>(null)
  const topUid = view?.top?.uid ?? null
  const countsKey = players.map((p) => `${p.pid}:${p.count}`).join(',')
  useLayoutEffect(() => {
    const prev = lastSeen.current
    const counts = new Map(players.map((p) => [p.pid, p.count]))
    lastSeen.current = { top: topUid, turn: view?.turn ?? null, phase, counts }
    if (!prev || prev.phase !== 'play' || phase !== 'play') return // the deal: cards just appear
    const box = (p: string) => boardRef.current?.querySelector<HTMLElement>(`.opp[data-pid="${p}"]`)
    const miniRect = (p: string) => {
      const b = box(p)
      const card = b?.querySelector<HTMLElement>('.mini-hand .ufo-card:last-child') ?? b?.querySelector<HTMLElement>('.mini-hand')
      return (card ?? b)?.getBoundingClientRect()
    }
    let played = ''
    // someone else put a new card on the pile
    if (topUid !== null && topUid !== prev.top) {
      const shrunk = players.find((p) => p.pid !== pid && p.count < (prev.counts.get(p.pid) ?? 0))
      played = prev.turn && prev.turn !== pid ? prev.turn : (shrunk?.pid ?? '')
      const target = discardRef.current
      const from = played ? miniRect(played) : undefined
      const src = target?.querySelector('canvas')
      if (target && from && src) {
        target.style.visibility = 'hidden'
        flyCard(src, from, target.getBoundingClientRect(), 420).then(() => {
          target.style.visibility = ''
        })
      }
    }
    // someone else got new cards (drew, or a penalty)
    const pile = drawRef.current
    if (!pile) return
    for (const p of players) {
      if (p.pid === pid) continue
      const more = p.count - (prev.counts.get(p.pid) ?? p.count)
      const to = more > 0 ? miniRect(p.pid) : undefined
      if (!to) continue
      for (let k = 0; k < Math.min(more, 4); k++) flyCard(pile.querySelector('canvas'), pile.getBoundingClientRect(), to, 320 + 120 * k)
    }
  }, [topUid, countsKey, phase])

  // a short red note after a penalty
  const note = view?.note
  const [shownNote, setShownNote] = useState(0)
  useEffect(() => {
    if (!note) return
    setShownNote(note.id)
    const t = window.setTimeout(() => setShownNote(0), 3500)
    return () => window.clearTimeout(t)
  }, [note?.id])
  const noteFor = (p: string) => (note && note.pid === p && shownNote === note.id ? note.text : '')

  const stake = view?.stake ?? 0
  const setStake = (v: number, fun = view?.fun ?? false) => onAction({ a: 'stake', stake: v, fun })

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {view && ` · ${players.length}/${MAX_SEATS} players · ${view.fun ? 'for fun' : phase === 'lobby' ? `${stake} ~v~ each` : `pot ${view.pot} ~v~`}`}
            {view && !me && ' · watching'}
          </small>
        </span>
        <span className="game-bar-right">
          <button className="btn ghost" onClick={onLeave}>
            Leave
          </button>
        </span>
      </div>

      <div className="game-board" ref={boardRef}>
        {!view ? (
          <div className="hand-empty muted">connecting to the table…</div>
        ) : (
          <>
            {/* the others, across the top, with a long arrow over them: which way the turn goes */}
            <div className="top-zone">
              {phase === 'play' && opponents.length > 0 && (
                <div className="dir-row" title={view.dir === 1 ? 'Turn goes left to right' : 'Turn goes right to left'}>
                  <div className={`dir-arrow ${view.dir === 1 ? 'right' : 'left'}`} />
                  <small className="muted">direction</small>
                </div>
              )}
              <div className="opponents">
                {opponents.map((o) => (
                  <div
                    key={o.pid}
                    data-pid={o.pid}
                    className={`opp ${view.turn === o.pid ? 'turn' : ''} ${phase === 'end' && o.pid === view.winner ? 'winner' : ''}`}
                  >
                    {phase === 'play' && o.final && <div className="stamp">final card</div>}
                    {phase === 'play' && view.turn === o.pid && <div className="turn-tag">playing</div>}
                    <div className="opp-name">
                      {view.turn === o.pid && <span className="turn-mark">&gt; </span>}
                      {o.name}
                    </div>
                    {phase === 'play' ? (
                      <>
                        <div className="mini-hand">
                          {Array.from({ length: Math.min(o.count, 8) }, (_, k) => (
                            <CardView key={k} face={{ color: 'wild', kind: 'back' }} scale={0.22} />
                          ))}
                        </div>
                        <small className="muted">
                          {o.count} {plural(o.count)}
                        </small>
                        {noteFor(o.pid) && <small className="lose-text">{noteFor(o.pid)}</small>}
                      </>
                    ) : phase === 'end' ? (
                      o.pid === view.winner ? (
                        <small>won</small>
                      ) : (
                        <small className={view.fun ? 'muted' : 'lose-text'}>{view.fun ? 'lost' : `-${stake} ~v~`}</small>
                      )
                    ) : (
                      <small className={o.inn ? '' : 'muted'}>{o.inn ? 'in' : 'deciding…'}</small>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* the middle: piles (in game), the result, or the bet box (before start) */}
            {phase === 'play' && (
              <div className={`turn-line ${myTurn ? 'mine' : ''}`} aria-live="polite">
                {myTurn ? '> your turn' : `${players.find((p) => p.pid === view.turn)?.name ?? '…'}'s turn`}
              </div>
            )}
            {phase === 'play' ? (
              <div className="piles">
                <div className="pile">
                  <button ref={drawRef} className="pile-stack" onClick={draw} disabled={!canDraw} title={drawTitle}>
                    <CardView face={{ color: 'wild', kind: 'back' }} scale={0.62} />
                  </button>
                  <small className="muted">draw · {view.drawLeft}</small>
                </div>
                <div className="pile">
                  <div className="pile-top">
                    <div ref={discardRef}>{view.top && <CardView face={view.top} scale={0.62} />}</div>
                    {/* wild / +4: the player who plays it picks the next colour, next to the card */}
                    {picking !== null && (
                      <div className="color-pick" aria-label="Pick a colour">
                        <small className="muted">pick one</small>
                        {SUITS.map((s) => (
                          // 4 boxes from the top edge of the card to its bottom edge (gap 5 px)
                          <LetterSwatch
                            key={s}
                            suit={s}
                            w={40}
                            h={Math.floor((cardSize(0.62).h - 15) / 4)}
                            onClick={() => {
                              const c = hand.find((x) => x.uid === picking)
                              if (c) playCard(c, s)
                            }}
                            title={s}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <small>
                    colour <span className={`swatch s-${view.color}`} /> {view.color}
                  </small>
                </div>
              </div>
            ) : phase === 'end' ? (
              <div className="result-box">
                <div className="result-title">
                  <b>{view.winnerName || 'nobody'}</b> won
                </div>
                {!view.fun &&
                  me &&
                  (view.winner === pid ? (
                    claimable ? (
                      <button className="btn claim-btn" onClick={() => onClaim(view.round)} title="Take the pot">
                        claim +{view.pot} ~v~
                      </button>
                    ) : (
                      <div className="win-amount">+{view.pot} ~v~</div>
                    )
                  ) : (
                    <div className="lose-amount">-{stake} ~v~</div>
                  ))}
                {me && (
                  <button className="btn ghost again-btn" onClick={() => onAction({ a: 'again' })}>
                    new round
                  </button>
                )}
              </div>
            ) : (
              <div className="bet-box">
                {isHost && (
                  <button
                    className="fun-toggle"
                    onClick={() => setStake(stake, !view.fun)}
                    title={view.fun ? 'Play with a pot again' : 'Play just for fun: no stake, no pot'}
                  >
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
                <small className="muted">
                  {inCount} of {players.length} in
                </small>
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
                  {players.length < 2 ? 'waiting for another player (2–6)' : 'the game starts when everyone at the table is in'}
                </small>
              </div>
            )}

            {/* my hand, at the bottom */}
            {me && (
              <div className={`my-area ${myTurn ? 'turn' : ''}`} data-hand={hand.length}>
                <div className="my-line">
                  <span>
                    {myTurn && <span className="turn-mark">&gt; </span>}
                    <b>{myName}</b>
                    <small className="muted">
                      {phase === 'play' ? ` · ${hand.length} ${plural(hand.length)}${myTurn ? ' · your turn' : ''}` : phase === 'lobby' && me.inn ? ' · in' : ''}
                    </small>
                    {phase === 'end' && (view.winner === pid ? <small> · won</small> : !view.fun && <small className="lose-text"> · -{stake} ~v~</small>)}
                    {phase === 'play' && noteFor(pid) && <small className="lose-text"> · {noteFor(pid)}</small>}
                  </span>
                  {phase === 'play' && (
                    <span className="my-buttons">
                      {hand.length === 1 && !me.final && (
                        <button className="btn final-btn" onClick={() => onAction({ a: 'final' })} title="Call it before your turn comes back!">
                          final card!
                        </button>
                      )}
                      <button className="btn ghost draw-btn" onClick={draw} disabled={!canDraw} title={drawTitle}>
                        draw
                      </button>
                    </span>
                  )}
                </div>
                {phase === 'play' && me.final && <div className="stamp mine">final card</div>}
                {phase === 'lobby' && <div className="hand-empty muted">your cards are dealt when the game starts</div>}
                <div className="hand" ref={handRef}>
                  {phase === 'play' &&
                    hand.map((c) => (
                      <div key={c.uid} data-uid={c.uid} className="hand-slot">
                        <CardView
                          face={c}
                          scale={0.62}
                          className={playable(c) ? 'playable' : 'blocked'}
                          title={playable(c) ? 'Play this card' : undefined}
                          onClick={() => click(c)}
                        />
                      </div>
                    ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
