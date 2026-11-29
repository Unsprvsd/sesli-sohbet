import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import CardView, { LetterSwatch, cardSize } from './CardView'
import { SUITS, type CardFace, type CardKind } from '../ascii/scenes/cards'
import { viewFrom, type Seat } from '../games/seats'
import { flyCard } from '../games/fly'

/** Game tables: a table in the middle of the screen. You stay in your voice room.
 *  Anyone opens a table with + in the Games section (pick a game); it exists while
 *  someone sits at it (presence `game` / `gameKind` / `gameName`, no server).
 *  The UFO screen is still a DESIGN PREVIEW with demo cards (no real game yet). */
export const GAMES = [{ kind: 'ufo', name: 'UFO', note: 'card game · 2–6 players' }] as const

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
export const MAX_SEATS = 6

type Props = {
  table: TableInfo
  myName: string
  /** everyone at this table, me included (lobby id + name) */
  seats: Seat[]
  /** my lobby id */
  selfId: string
  onLeave: () => void
  /** my gull points (for the bet box) */
  myPoints: number
}

// ---------------------------------------------------------------- demo data

const KINDS: CardKind[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2']
const randomFace = (): CardFace =>
  Math.random() < 0.08
    ? { color: 'wild', kind: Math.random() < 0.5 ? 'wild' : 'draw4' }
    : { color: SUITS[Math.floor(Math.random() * 4)], kind: KINDS[Math.floor(Math.random() * KINDS.length)] }

/** can `c` go on top of `top` (current colour `color`)? */
const canPlay = (c: CardFace, top: CardFace, color: string) =>
  c.color === 'wild' || c.color === color || c.kind === top.kind

/** a card in my hand: its face + an id of its own */
type HandCard = CardFace & { uid: number }
let nextUid = 1
const newCard = (): HandCard => ({ ...randomFace(), uid: nextUid++ })

const DEMO_NAMES = ['demo-ayse', 'demo-mert', 'demo-can']

/** cards you must draw when you are caught with 1 card without calling "final card" */
export const FINAL_PENALTY = 2

export default function GameRoom({ table, myName, seats, selfId, onLeave, myPoints }: Props) {
  const [phase, setPhase] = useState<'bet' | 'play' | 'end'>('play')
  /** who won (game over), and did I (the winner) take the pot already */
  const [winner, setWinner] = useState<string | null>(null)
  const [claimed, setClaimed] = useState(false)
  /** short red note after a penalty */
  const [caught, setCaught] = useState('')

  // the others in MY view of the shared seat order: the player after me first,
  // the one before me last (src/games/seats.ts). Demo players fill the preview.
  const opponents = useMemo(() => {
    const names = viewFrom(seats, selfId).slice(0, MAX_SEATS - 1).map((s) => s.name)
    for (const d of DEMO_NAMES) if (names.length < 3) names.push(d)
    return names.map((name, i) => {
      const last = i === names.length - 1
      return { name, cards: last ? 1 : 3 + ((i * 5 + 4) % 6), bet: 10, inn: i !== 1, final: last }
    })
  }, [seats, selfId])

  // --- demo game state (only in this browser)
  // every card in my hand has its own id, so its canvas stays with it when others leave the hand
  const [hand, setHand] = useState<HandCard[]>(() => Array.from({ length: 7 }, newCard))
  const [top, setTop] = useState<CardFace>({ color: 'red', kind: '7' })
  const [color, setColor] = useState<string>('red')
  const [drawLeft, setDrawLeft] = useState(64)
  const [turn, setTurn] = useState(-1) // -1 = me, else opponent index
  const [dir, setDir] = useState<1 | -1>(1) // 1 = left to right over the players, -1 = back
  const [stake, setStake] = useState(10)
  const [imIn, setImIn] = useState(false)
  /** 'for fun': no stake, no pot, no points needed */
  const [noPot, setNoPot] = useState(false)
  /** I called "final card" (only possible with 1 card in my hand) */
  const [finalCalled, setFinalCalled] = useState(false)
  useEffect(() => {
    if (hand.length !== 1) setFinalCalled(false) // more cards again (drew one) = the call is gone
  }, [hand.length])
  // the latest values, for the timers below
  const live = useRef({ hand: hand.length, called: finalCalled })
  live.current = { hand: hand.length, called: finalCalled }

  /** caught with 1 card and no "final card" call: draw FINAL_PENALTY cards (one after another) */
  const penalty = () => {
    setCaught(`caught! no "final card" call · +${FINAL_PENALTY} cards`)
    window.setTimeout(() => setCaught(''), 3000)
    for (let k = 0; k < FINAL_PENALTY; k++)
      window.setTimeout(() => {
        flyIn.current = true
        setHand((h) => [...h, newCard()])
        setDrawLeft((n) => n - 1)
      }, 350 * k)
  }
  /** game over: `name` won */
  const endGame = (name: string) => {
    setWinner(name)
    setClaimed(false)
    setPicking(null)
    setPhase('end')
  }
  /** a new round (demo): fresh cards, back to the bet box */
  const newRound = () => {
    setHand(Array.from({ length: 7 }, newCard))
    setTop({ color: 'red', kind: '7' })
    setColor('red')
    setDrawLeft(64)
    setTurn(-1)
    setDir(1)
    setWinner(null)
    setClaimed(false)
    setImIn(false)
    setPhase('bet')
  }
  const short = !noPot && myPoints < stake

  /** a wild / +4 card waiting for its colour (index in my hand), null = none */
  const [picking, setPicking] = useState<number | null>(null)
  useEffect(() => {
    if (picking === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPicking(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [picking])

  /** click on a card in my hand: wild cards first ask for the colour */
  const play = (i: number) => {
    const c = hand[i]
    if (turn !== -1 || !canPlay(c, top, color)) return
    if (c.color === 'wild') {
      setPicking((p) => (p === i ? null : i))
      return
    }
    playCard(i, c.color)
  }
  /** put card i on the pile; `next` = the colour that counts from now on */
  const playCard = (i: number, next: string) => {
    const c = hand[i]
    setPicking(null)
    // fly the card from my hand to the pile; it becomes the top card when it lands
    const el = handRef.current?.children[i] as HTMLElement | undefined
    const target = discardRef.current
    const flight =
      el && target ? flyCard(el.querySelector('canvas'), el.getBoundingClientRect(), target.getBoundingClientRect()) : Promise.resolve()
    setHand((h) => h.filter((_, j) => j !== i))
    setColor(next)
    if (hand.length === 1) {
      // that was my last card: I won
      setTurn(0)
      flight.then(() => {
        setTop(c)
        endGame(myName)
      })
      return
    }
    flight.then(() => setTop(c))
    if (c.kind === 'reverse') setDir((d) => (d === 1 ? -1 : 1))
    // demo: the turn walks along the arrow over the others, then comes back to me
    const newDir = c.kind === 'reverse' ? (dir === 1 ? -1 : 1) : dir
    const order = opponents.map((_, k) => k)
    if (newDir === -1) order.reverse()
    // the turn leaves me AT ONCE (same update as the click): otherwise the card that slides under
    // the mouse is still "playable" for a moment and lifts up (hover) while the played card flies
    order.forEach((k, step) => (step === 0 ? setTurn(k) : window.setTimeout(() => setTurn(k), 700 * step)))
    window.setTimeout(() => {
      setTurn(-1)
      // back to me with 1 card and no call: the others caught me
      if (live.current.hand === 1 && !live.current.called) penalty()
    }, 700 * order.length)
  }
  /** I may draw only when it's my turn and NO card in my hand can be played */
  const hasPlayable = hand.some((c) => canPlay(c, top, color))
  const canDraw = turn === -1 && !hasPlayable && drawLeft > 0
  const drawTitle = hasPlayable ? 'You have a card you can play' : 'Draw a card'
  const draw = () => {
    if (!canDraw) return
    flyIn.current = true
    setHand((h) => [...h, newCard()])
    setDrawLeft((n) => n - 1)
  }

  // --- card flights (src/games/fly.ts)
  const handRef = useRef<HTMLDivElement>(null)
  const drawRef = useRef<HTMLButtonElement>(null)
  const discardRef = useRef<HTMLDivElement>(null)
  const flyIn = useRef(false)
  // after a draw: hide the new card, fly a card back from the pile to its place, then show it
  useLayoutEffect(() => {
    if (!flyIn.current) return
    flyIn.current = false
    const el = handRef.current?.lastElementChild as HTMLElement | null
    const pile = drawRef.current
    if (!el || !pile) return
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    el.style.visibility = 'hidden'
    flyCard(pile.querySelector('canvas'), pile.getBoundingClientRect(), el.getBoundingClientRect(), 260).then(() => {
      el.style.visibility = ''
    })
  }, [hand.length])

  const players = opponents.length + 1
  // the game only starts when EVERYONE at the table is in, so the prize = stake x all players
  const pot = stake * players
  const inCount = opponents.filter((o) => o.inn).length + (imIn ? 1 : 0)

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {table.name}
          <small className="muted">
            {' '}
            · {players}/{MAX_SEATS} players · {noPot ? 'for fun' : `pot ${pot} ~v~`}
          </small>
        </span>
        <span className="game-bar-right">
          <span className="seg" title="Design preview: switch between the screens">
            <button className={phase === 'bet' ? 'on' : ''} onClick={() => setPhase('bet')}>
              before start
            </button>
            <button className={phase === 'play' ? 'on' : ''} onClick={() => setPhase('play')}>
              in game
            </button>
            <button className={phase === 'end' ? 'on' : ''} onClick={() => endGame(opponents[opponents.length - 1]?.name ?? 'someone')}>
              game over
            </button>
          </span>
          <button className="btn ghost" onClick={onLeave}>
            Leave
          </button>
        </span>
      </div>

      <div className="game-board">
        {/* the others, across the top, with a long arrow over them: which way the turn goes */}
        <div className="top-zone">
          {phase === 'play' && (
            <div className="dir-row" title={dir === 1 ? 'Turn goes left to right' : 'Turn goes right to left'}>
              <div className={`dir-arrow ${dir === 1 ? 'right' : 'left'}`} />
              <small className="muted">direction</small>
            </div>
          )}
          <div className="opponents">
          {opponents.map((o, i) => (
            <div key={o.name + i} className={`opp ${phase === 'play' && turn === i ? 'turn' : ''} ${phase === 'end' && o.name === winner ? 'winner' : ''}`}>
              {phase === 'play' && o.final && <div className="stamp">final card</div>}
              <div className="opp-name">
                {phase === 'play' && turn === i && <span className="turn-mark">&gt; </span>}
                {o.name}
              </div>
              {phase === 'play' ? (
                <>
                  <div className="mini-hand">
                    {Array.from({ length: Math.min(o.cards, 8) }, (_, k) => (
                      <CardView key={k} face={{ color: 'wild', kind: 'back' }} scale={0.22} />
                    ))}
                  </div>
                  <small className="muted">
                    {o.cards} {o.cards === 1 ? 'card' : 'cards'}{noPot ? '' : ` · bet ${o.bet}`}
                  </small>
                </>
              ) : phase === 'end' ? (
                o.name === winner ? (
                  <small>won</small>
                ) : (
                  <small className={noPot ? 'muted' : 'lose-text'}>{noPot ? 'lost' : `-${stake} ~v~`}</small>
                )
              ) : (
                <small className={o.inn ? '' : 'muted'}>{o.inn ? (noPot ? 'in' : `in · ${stake} ~v~`) : 'deciding…'}</small>
              )}
            </div>
          ))}
          </div>
        </div>

        {/* the middle: piles (in game) or the bet box (before start) */}
        {phase === 'play' ? (
          <div className="piles">
            <div className="pile">
              <button ref={drawRef} className="pile-stack" onClick={draw} disabled={!canDraw} title={drawTitle}>
                <CardView face={{ color: 'wild', kind: 'back' }} scale={0.62} />
              </button>
              <small className="muted">draw · {drawLeft}</small>
            </div>
            <div className="pile">
              <div className="pile-top">
                <div ref={discardRef}>
                  <CardView face={top} scale={0.62} />
                </div>
                {/* wild / +4: the player who plays it picks the next colour, next to the card */}
                {picking !== null && (
                  <div className="color-pick" aria-label="Pick a colour">
                    <small className="muted">pick one</small>
                    {SUITS.map((c) => (
                      // 4 boxes from the top edge of the card to its bottom edge (gap 5 px)
                      <LetterSwatch key={c} suit={c} w={40} h={Math.floor((cardSize(0.62).h - 15) / 4)} onClick={() => playCard(picking, c)} title={c} />
                    ))}
                  </div>
                )}
              </div>
              <small>
                colour <span className={`swatch s-${color}`} /> {color}
              </small>
            </div>
          </div>
        ) : phase === 'end' ? (
          <div className="result-box">
            <div className="result-title">
              <b>{winner}</b> won
            </div>
            {!noPot &&
              (winner === myName ? (
                claimed ? (
                  <div className="win-amount">+{pot} ~v~</div>
                ) : (
                  <button className="btn" onClick={() => setClaimed(true)} title="Take the pot">
                    claim +{pot} ~v~
                  </button>
                )
              ) : (
                <div className="lose-amount">-{stake} ~v~</div>
              ))}
            {winner === myName && claimed && <small className="muted">(design preview: no real points yet)</small>}
            <button className="btn ghost" onClick={newRound}>
              new round
            </button>
          </div>
        ) : (
          <div className="bet-box">
            <button
              className={`fun-toggle ${noPot ? 'on' : ''}`}
              onClick={() => setNoPot((v) => !v)}
              disabled={imIn}
              title={noPot ? 'Play with a pot again' : 'Play just for fun: no stake, no pot'}
            >
              for fun
            </button>
            {noPot ? (
              <div className="bet-title">no stake · just for fun</div>
            ) : (
              <>
                <div className="bet-title">stake per player</div>
                <div className="bet-row">
                  <button className="btn ghost" onClick={() => setStake((s) => Math.max(1, s - (s > 10 ? 5 : 1)))} disabled={imIn}>
                    -
                  </button>
                  <span className="bet-amount">{stake} ~v~</span>
                  <button className="btn ghost" onClick={() => setStake((s) => Math.min(Math.max(1, myPoints), s + (s >= 10 ? 5 : 1)))} disabled={imIn}>
                    +
                  </button>
                </div>
                <small className="muted">
                  you have {myPoints} ~v~ · winner takes {pot} ~v~
                </small>
              </>
            )}
            <small className="muted">
              {inCount} of {players} in
            </small>
            <button
              className={`btn ${imIn ? 'ghost' : ''}`}
              onClick={() => setImIn((v) => !v)}
              disabled={!imIn && short}
              title={!imIn && short ? 'Not enough points: catch some gulls first' : undefined}
            >
              {imIn ? 'out' : "I'm in"}
            </button>
            {!imIn && short && <small className="warn-text">not enough points for this stake</small>}
            <small className="muted">the game starts when everyone at the table is in</small>
          </div>
        )}

        {/* my hand, at the bottom */}
        <div className={`my-area ${phase === 'play' && turn === -1 ? 'turn' : ''}`} data-hand={hand.length}>
          <div className="my-line">
            <span>
              {phase === 'play' && turn === -1 && <span className="turn-mark">&gt; </span>}
              <b>{myName}</b>
              <small className="muted">
                {' '}
                {phase === 'play' ? ` · ${hand.length} ${hand.length === 1 ? 'card' : 'cards'}${turn === -1 ? ' · your turn' : ''}` : phase === 'bet' && imIn ? ' · in' : ''}
              </small>
              {phase === 'end' && (winner === myName ? <small> · won</small> : !noPot && <small className="lose-text"> · -{stake} ~v~</small>)}
              {phase === 'play' && caught && <small className="lose-text"> · {caught}</small>}
            </span>
            {phase === 'play' && (
              <span className="my-buttons">
                {hand.length === 1 && !finalCalled && (
                  <button className="btn final-btn" onClick={() => setFinalCalled(true)} title="Call it before the others catch you!">
                    final card!
                  </button>
                )}
                <button className="btn ghost" onClick={draw} disabled={!canDraw} title={drawTitle}>
                  draw
                </button>
              </span>
            )}
          </div>
          {phase === 'play' && finalCalled && <div className="stamp mine">final card</div>}
          {phase === 'bet' && <div className="hand-empty muted">your cards are dealt when the game starts</div>}
          <div className="hand" ref={handRef}>
            {phase === 'play' && hand.map((c, i) => {
              const ok = phase === 'play' && turn === -1 && canPlay(c, top, color)
              return (
                <CardView
                  key={c.uid}
                  face={c}
                  scale={0.62}
                  className={ok ? 'playable' : 'blocked'}
                  title={ok ? 'Play this card' : undefined}
                  onClick={() => play(i)}
                />
              )
            })}
          </div>
        </div>
      </div>
      <div className="design-note">design preview · demo cards, no real game yet</div>
    </div>
  )
}
