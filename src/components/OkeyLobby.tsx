import { SEATS, STAKE_MAX } from '../games/okey'

type Person = { pid: string; name: string; bot: boolean; inn: boolean }
type Props = {
  seats: Person[]
  me: Person | undefined
  isHost: boolean
  fun: boolean
  stake: number
  myPoints: number
  /** who takes the pot, for the text */
  prize: string
  rules: string
  onStake: (stake: number, fun: boolean) => void
  onIn: (value: boolean) => void
  /** settings of this game */
  children: React.ReactNode
}

/** Before an okey / 101 game: who sits here, the stake, the rules in short. */
export default function OkeyLobby({ seats, me, isHost, fun, stake, myPoints, prize, rules, onStake, onIn, children }: Props) {
  const free = SEATS - seats.length, short = !fun && myPoints < stake
  return (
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
          <button className="fun-toggle" onClick={() => onStake(stake, !fun)} title={fun ? 'Play with a pot again' : 'Play just for fun: no stake, no pot'}>
            {fun ? 'bet' : 'for fun'}
          </button>
        )}
        {fun ? (
          <div className="bet-title">no stake · just for fun</div>
        ) : (
          <>
            <div className="bet-title">stake per player</div>
            <div className="bet-row">
              {isHost && (
                <button className="btn ghost stake-down" onClick={() => onStake(stake - (stake > 10 ? 5 : 1), fun)} disabled={stake <= 1}>
                  -
                </button>
              )}
              <span className="bet-amount">{stake} ~v~</span>
              {isHost && (
                <button className="btn ghost stake-up" onClick={() => onStake(stake + (stake >= 10 ? 5 : 1), fun)} disabled={stake >= STAKE_MAX}>
                  +
                </button>
              )}
            </div>
            <small className="muted">
              you have {myPoints} ~v~ · {prize} takes {stake * seats.length} ~v~
            </small>
            {!isHost && <small className="muted">the table's opener sets the stake</small>}
          </>
        )}
        {children}
        {me ? (
          <button className={`btn in-btn ${me.inn ? 'ghost' : ''}`} onClick={() => onIn(!me.inn)} disabled={!me.inn && short} title={!me.inn && short ? 'Not enough points: catch some gulls first' : undefined}>
            {me.inn ? 'out' : "I'm in"}
          </button>
        ) : (
          <small className="muted">this table is full</small>
        )}
        {me && !me.inn && short && <small className="warn-text">not enough points for this stake</small>}
        <small className="muted">
          starts when everyone at the table is in{free > 0 ? ` · bots take the free seats (${free})` : ''}
        </small>
      </div>
      <div className="bt-rules muted">{rules}</div>
    </>
  )
}
