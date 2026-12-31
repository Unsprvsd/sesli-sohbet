import { useEffect, useRef, useState } from 'react'
import type { OnlineUser } from '../lobby'
import { LeaveX } from './Bits'
import UserName from './UserName'
import { KUKI_COST, kukiOf } from '../useKuki'
import { kukiTree } from '../kukiTree'

type Props = {
  members: OnlineUser[]
  /** Am I in this room? (screen share "Watch" only works then) */
  inside: boolean
  volumes: Record<string, number> // by user name, 0..100
  onVolume: (name: string, value: number) => void
  watchUid: string | null
  onWatch: (uid: string | null) => void
  /** Points shop: "shut" closes this person's mic for a minute. */
  shutCost: number
  myPoints: number
  onShut: (uid: string) => void
  /** my own name (whose kuki is it?) */
  myName: string
  /** I am a kuki: everybody above me (I can neither shut them nor make them mine) */
  myMasters: string[]
  onKuki: (uid: string) => void
  onKukiTalk: (uid: string) => void
  onKukiFree: (uid: string) => void
  /** the music bot as a member of this room (null = not here): a click opens / closes its panel */
  bot?: { title: string | null; note?: string; canOpen: boolean; onOpen: () => void; onDrop: () => void } | null
  /** the watch party of this room, same kind of row */
  party?: { title: string | null; canOpen: boolean; onOpen: () => void; onDrop: () => void } | null
}

/**
 * People in a voice room, in the sidebar under the room name.
 * Click a person -> volume popup right below them.
 */
export default function RoomMembers(p: Props) {
  // Which member's volume popup is open (user id), or null.
  const [openId, setOpenId] = useState<string | null>(null)
  const listRef = useRef<HTMLUListElement>(null)

  // Close the popup when clicking outside it or pressing Esc.
  useEffect(() => {
    if (!openId) return
    const onPointer = (e: PointerEvent) => {
      const open = listRef.current?.querySelector('[data-open="true"]')
      if (open && !open.contains(e.target as Node)) setOpenId(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenId(null)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [openId])

  // If that person leaves the room, close their popup.
  useEffect(() => {
    if (openId && !p.members.some((u) => u.id === openId)) setOpenId(null)
  }, [openId, p.members])

  return (
    <ul className="room-members" ref={listRef}>
      {p.bot && (
        <li className="rm-bot">
          <div className="rm-row">
            <button
              className="rm-name clickable"
              onClick={p.bot.canOpen ? p.bot.onOpen : undefined}
              title={p.bot.canOpen ? 'Music bot: click to open / close' : 'Music bot: join this room to use it'}
            >
              <span className="rm-bot-name">music bot</span>
              <small className="muted rm-bot-song" title={p.bot.note}>{p.bot.note || (p.bot.title ? `♪ ${p.bot.title}` : 'idle')}</small>
            </button>
            {p.bot.canOpen && (
              <button className="rm-drop" onClick={p.bot.onDrop} title={p.bot.title ? 'Remove (it ends for everyone)' : 'Remove'} aria-label="Remove the music bot">
                <LeaveX />
              </button>
            )}
          </div>
        </li>
      )}
      {p.party && (
        <li className="rm-bot">
          <div className="rm-row">
            <button
              className="rm-name clickable"
              onClick={p.party.canOpen ? p.party.onOpen : undefined}
              title={p.party.canOpen ? 'Watch party: click to open / close' : 'Watch party: join this room to watch'}
            >
              <span className="rm-bot-name">watch party</span>
              <small className="muted rm-bot-song">{p.party.title ? `▷ ${p.party.title}` : 'idle'}</small>
            </button>
            {p.party.canOpen && (
              <button className="rm-drop" onClick={p.party.onDrop} title={p.party.title ? 'Remove (it ends for everyone)' : 'Remove'} aria-label="Remove the watch party">
                <LeaveX />
              </button>
            )}
          </div>
        </li>
      )}
      {kukiTree(p.members, (u) => kukiOf(u)?.by).map(({ user: u, depth, last, rails }) => {
        const open = openId === u.id
        const volume = p.volumes[u.name] ?? 100
        const kuki = kukiOf(u)
        /** somebody else's kuki: hands off */
        const taken = !!kuki && kuki.by !== p.myName
        const isMyMaster = !u.self && p.myMasters.includes(u.name)
        return (
          <li key={u.id} data-open={open} style={depth ? { paddingLeft: depth * 18 } : undefined}>
            {/* the lines from the master down to their kuki */}
            {rails.map((on, i) => on && <i key={i} className="rm-line" style={{ left: i * 18 + 8 }} aria-hidden="true" />)}
            {depth > 0 && <i className={`rm-line rm-branch ${last ? 'last' : ''}`} style={{ left: (depth - 1) * 18 + 8 }} aria-hidden="true" />}
            <div className="rm-row">
              {u.self ? (
                <span className="rm-name">
                  <UserName user={u} meter />
                </span>
              ) : (
                <button
                  className={`rm-name clickable ${open ? 'open' : ''}`}
                  onClick={() => setOpenId(open ? null : u.id)}
                  aria-expanded={open}
                  title="Set volume"
                >
                  <UserName user={u} meter />
                  {volume !== 100 && <span className="rm-vol">{volume}%</span>}
                </button>
              )}
              {p.inside && u.sharing && !u.self && (
                <button
                  className={`watch ${p.watchUid === u.id ? 'on' : ''}`}
                  onClick={() => p.onWatch(p.watchUid === u.id ? null : u.id)}
                >
                  {p.watchUid === u.id ? 'Stop' : 'Watch'}
                </button>
              )}
            </div>

            {open && (
              <div className="volume-popup" role="dialog" aria-label={`${u.name} volume`}>
                <div className="volume-popup-head">
                  <span>{u.name}</span>
                  <b>{volume}%</b>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={volume}
                  onChange={(e) => p.onVolume(u.name, Number(e.target.value))}
                  autoFocus
                />
                <div className="volume-popup-actions">
                  <button onClick={() => p.onVolume(u.name, volume === 0 ? 100 : 0)}>
                    {volume === 0 ? 'Unmute' : 'Mute'}
                  </button>
                  <button onClick={() => p.onVolume(u.name, 100)} disabled={volume === 100}>
                    Reset
                  </button>
                </div>
                <button
                  className="shut-btn"
                  disabled={isMyMaster || taken || p.myPoints < p.shutCost}
                  title={
                    isMyMaster
                      ? `${u.name} is your master`
                      : taken
                      ? `${u.name} is ${kuki.by}'s kuki`
                      : p.myPoints < p.shutCost
                      ? `You need ${p.shutCost} points (you have ${p.myPoints})`
                      : `Spend ${p.shutCost} points: ${u.name}'s mic is off for 1 minute`
                  }
                  onClick={() => {
                    p.onShut(u.id)
                    setOpenId(null)
                  }}
                >
                  <span>shut</span>
                  <span className="cost">~v~ {p.shutCost}</span>
                </button>
                {kuki?.by === p.myName ? (
                  <div className="volume-popup-actions">
                    <button onClick={() => p.onKukiTalk(u.id)} title={kuki.open ? `Then only you hear ${u.name}` : `Then everybody hears ${u.name}`}>
                      {kuki.open ? 'only me' : 'let talk'}
                    </button>
                    <button
                      onClick={() => {
                        p.onKukiFree(u.id)
                        setOpenId(null)
                      }}
                      title="End it now (the points do not come back)"
                    >
                      set free
                    </button>
                  </div>
                ) : (
                  p.inside && (
                    <button
                      className="shut-btn"
                      disabled={isMyMaster || !!kuki || p.myPoints < KUKI_COST}
                      title={
                        isMyMaster
                          ? `${u.name} is your master`
                          : kuki
                          ? `${u.name} is ${kuki.by}'s kuki now`
                          : p.myPoints < KUKI_COST
                            ? `You need ${KUKI_COST} points (you have ${p.myPoints})`
                            : `Spend ${KUKI_COST} points: ${u.name} is your kuki for 5 minutes. Only you hear them until you let them talk`
                      }
                      onClick={() => {
                        p.onKuki(u.id)
                        setOpenId(null)
                      }}
                    >
                      <span>kuki</span>
                      <span className="cost">~v~ {KUKI_COST}</span>
                    </button>
                  )
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
