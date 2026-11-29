/** Game rooms: a table in the middle of the screen. You stay in your voice room.
 *  Step 1 = the room only (who sits at the table). The card game comes next. */
export const GAMES = [{ id: 'table', name: 'card table' }] as const

export type GameId = (typeof GAMES)[number]['id']

export const isGameId = (v: unknown): v is GameId => GAMES.some((g) => g.id === v)

/** max people at one table (the card game will use this too) */
export const MAX_SEATS = 6

type Props = {
  game: GameId
  myName: string
  /** other people at this table (names, in join order) */
  others: string[]
  onLeave: () => void
}

export default function GameRoom({ game, myName, others, onLeave }: Props) {
  const info = GAMES.find((g) => g.id === game)
  // me at the bottom, the others around the table (clockwise from the left)
  const seats = [myName, ...others].slice(0, MAX_SEATS)
  const watching = others.length + 1 - seats.length

  return (
    <div className="env-view game-view">
      <div className="env-bar">
        <span>
          ~ {info?.name}
          <small className="muted">
            {' '}
            · {seats.length}/{MAX_SEATS} at the table
            {watching > 0 && ` · ${watching} watching`}
          </small>
        </span>
        <button className="btn ghost" onClick={onLeave}>
          Leave
        </button>
      </div>
      <div className="game-stage">
        <div className="game-table">
          <div className="game-center">
            {seats.length < 2 ? (
              <>
                <p>waiting for players</p>
                <small className="muted">a game needs 2 or more people at the table</small>
              </>
            ) : (
              <>
                <p>{seats.length} players ready</p>
                <small className="muted">the card game comes in the next step</small>
              </>
            )}
          </div>
        </div>
        {seats.map((n, i) => {
          // evenly around an ellipse, seat 0 (me) at the bottom
          const a = Math.PI / 2 + (i * 2 * Math.PI) / seats.length
          const style = { left: `${50 + 44 * Math.cos(a)}%`, top: `${50 + 42 * Math.sin(a)}%` }
          return (
            <div key={n + i} className={`seat ${i === 0 ? 'me' : ''}`} style={style}>
              {i === 0 ? <b>{n}</b> : n}
            </div>
          )
        })}
      </div>
    </div>
  )
}
