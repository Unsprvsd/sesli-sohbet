import { SLOTS, isReady } from './tree/tree'
import { useCallback, useEffect, useRef, useState } from 'react'
import { joinRoom, type MessageAction, type UserState } from 'trystero'
import { APP_ID, RELAYS } from './config'
import { SteadyPC } from './rtc'
import {
  loadCachedConfigFor,
  savePasswordTag,
  saveCachedConfig,
  verifyConfig,
  type ServerConfig,
  type SignedConfig,
} from './server'
import type { SignedTank } from './aquarium/tank'
import { isFarm, type Farm } from './antfarm/farm'
import { isUfoMsg, type UfoListener, type UfoMsg } from './games/useUfo'
import { isBjMsg, type BjListener, type BjMsg } from './games/useBlackjack'
import { isPkMsg, type PkListener, type PkMsg } from './games/usePoker'
import { isBtMsg, type BtListener, type BtMsg } from './games/useBatak'
import { isTbMsg, type TbListener, type TbMsg } from './games/useTable'
import { isNestMsg, type NestListener, type NestMsg } from './antfarm/nestMsg'
import { isMusicMsg, type MusicListener, type MusicMsg } from './music/useMusic'
import { isPartyMsg, type PartyMsg } from './watch/party'
import type { WatchListener } from './watch/useWatch'
import type { KukiState } from './useKuki'
import { isAlertMsg, type AlertDataListener, type AlertListener, type AlertMsg } from './alerts/useAlerts'

// What every user shares with everyone else.
export type Presence = {
  name: string
  voiceRoom: string | null
  muted: boolean
  deafened: boolean
  speaking: boolean
  sharing: boolean
  /** Admin proof: signature of my lobby user id ('' if not admin). */
  adminSig: string
  /** Seagulls caught on this server (self-reported, like `speaking`). */
  score?: number
  /** Environment I am in (e.g. 'aquarium'), null = none. Older app versions don't send it. */
  env?: string | null
  /** Game table I sit at (its id, made by whoever opened it), null = none. */
  game?: string | null
  /** kind of game at that table (e.g. 'ufo') and the table's name, so others can list it */
  gameKind?: string | null
  gameName?: string | null
  /** my seat id at the table, and the table whose game runs in MY browser */
  gamePid?: string | null
  gameHost?: string | null
  /** my tab is in the background (its animations are paused): I should not lead the animals */
  away?: boolean
  /** user ids I am connected to: someone who misses one of them knows it (useFindPeople.ts) */
  sees?: string[]
  /** I am somebody's kuki (src/useKuki.ts), null = no */
  kuki?: KukiState | null
}

/**
 * Seagull game messages (lobby action 'gull'):
 * spawn  - the leader sends a new gull (everyone simulates it from the seed)
 * hit    - someone clicked the gull (sent to everyone; the leader decides)
 * caught - the leader's decision: who caught it, and where
 * sp-spawn / sp-hit / sp-caught - the same for the ASCII spider (older app
 * versions don't know these and simply ignore them). sp-spawn `age` = seconds the spider
 * is already on the way (the leader resends live spiders to newcomers); sp-caught `n` =
 * points (a spider at its corner web is worth more)
 * bf-spawn / bf-hit / bf-caught - the same for the ASCII butterfly
 * ct-spawn / ct-hit / ct-caught - the same for the caterpillar (and the butterfly from its cocoon, worth more)
 * (go-state / go-hit / go-caught: the same for the golden goose, src/goose/)
 * go-next - the next golden goose comes in `left` seconds (n = geese cut so far)
 * tr-state / tr-hit / tr-caught - the shared tree (src/tree/): the tree I know (age in seconds, `ready` per
 *          fruit place, `gone` = cut trees) / clicked fruit `f` at place k (k = -1: cut it) / who got it (r = next fruit)
 * flock  - someone bought a seagull flock (id + seed; its gulls are caught with 'hit' / 'caught' like any other)
 * shut   - someone spent points to shut `uid`'s mic for a minute (sender = who paid)
 * kuki   - someone paid to make `uid` their kuki; kuki-open: may `uid` talk to everybody?;
 *          kuki-free: set free early; lash: a whip is heard by everyone, bark: the kuki barks (src/useKuki.ts)
 * gift   - the sender gives `amount` points to `uid` (everyone shows a notice; `uid` adds them)
 * loud   - the sender's mic was very loud: a wave from the left in the aquarium, at the height of
 *          the sender's voice room `r` in the sidebar (y = fallback height 0..1, p = strength 0.5..1.5)
 */
export type GullMsg =
  | { t: 'sn-spawn'; id: string; seed: number }
  | { t: 'sn-hit'; id: string; x: number; y: number }
  | { t: 'sn-caught'; id: string; uid: string; x: number; y: number }
  | { t: 'spawn' | 'sp-spawn' | 'bf-spawn' | 'ct-spawn' | 'flock'; id: string; seed: number; age?: number }
  | { t: 'hit' | 'sp-hit' | 'bf-hit' | 'ct-hit'; id: string; x: number; y: number }
  | { t: 'caught' | 'sp-caught' | 'bf-caught' | 'ct-caught'; id: string; uid: string; x: number; y: number; n?: number }
  | { t: 'tr-state' | 'go-state'; id: string; seed: number; x: number; age: number; ready: number[]; gone: string[] }
  | { t: 'tr-hit' | 'go-hit'; id: string; k: number; f: number }
  | { t: 'tr-caught' | 'go-caught'; id: string; uid: string; k: number; f: number; r: number }
  | { t: 'go-next'; id: string; n: number; left: number }
  | { t: 'shut'; id: string; uid: string }
  | { t: 'kuki' | 'kuki-free'; id: string; uid: string }
  | { t: 'kuki-open'; id: string; uid: string; on: boolean }
  | { t: 'lash' | 'bark'; id: string }
  | { t: 'gift'; id: string; uid: string; amount: number }
  | { t: 'loud'; id: string; y: number; p: number; r?: string }

export type GullListener = (msg: GullMsg, fromUserId: string) => void

function isGullMsg(m: unknown): m is GullMsg {
  if (!m || typeof m !== 'object') return false
  const x = m as Record<string, unknown>
  if (typeof x.id !== 'string' || x.id.length > 16) return false
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  if (x.t === 'spawn' || x.t === 'sp-spawn' || x.t === 'bf-spawn' || x.t === 'ct-spawn' || x.t === 'flock')
    return num(x.seed) && (x.age === undefined || (num(x.age) && (x.age as number) >= 0 && (x.age as number) <= 86400))
  if (x.t === 'hit' || x.t === 'sp-hit' || x.t === 'bf-hit' || x.t === 'ct-hit') return num(x.x) && num(x.y)
  if (x.t === 'sn-spawn') return num(x.seed)
  if (x.t === 'sn-hit') return num(x.x) && num(x.y)
  if (x.t === 'sn-caught') return typeof x.uid === 'string' && x.uid.length <= 128 && num(x.x) && num(x.y)
  if (x.t === 'loud') return (x.r === undefined || (typeof x.r === 'string' && x.r.length <= 64)) && num(x.y) && (x.y as number) >= 0 && (x.y as number) <= 1 && num(x.p) && (x.p as number) >= 0 && (x.p as number) <= 2
  const whole = (v: unknown, a: number, b: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= b
  if (x.t === 'tr-state' || x.t === 'go-state')
    return num(x.seed) && num(x.x) && (x.x as number) >= 0 && (x.x as number) <= 1 && num(x.age) && (x.age as number) >= 0 && (x.age as number) <= 1e9 &&
      (x.id === '' || isReady(x.ready)) && Array.isArray(x.gone) && x.gone.length <= 20 && x.gone.every((g) => typeof g === 'string' && g.length <= 16)
  if (x.t === 'tr-hit' || x.t === 'tr-caught' || x.t === 'go-hit' || x.t === 'go-caught')
    return whole(x.k, -1, SLOTS - 1) && whole(x.f, 0, 1e9) &&
      (x.t === 'tr-hit' || x.t === 'go-hit' || (typeof x.uid === 'string' && x.uid.length <= 128 && whole(x.r, 0, 1e9)))
  if (x.t === 'go-next') return whole(x.n, 0, 1e6) && whole(x.left, 0, 8 * 3600)
  if (x.t === 'lash' || x.t === 'bark') return true
  if (x.t === 'kuki-open') return typeof x.uid === 'string' && x.uid.length <= 128 && typeof x.on === 'boolean'
  if (x.t === 'shut' || x.t === 'kuki' || x.t === 'kuki-free') return typeof x.uid === 'string' && x.uid.length <= 128
  if (x.t === 'gift')
    return typeof x.uid === 'string' && x.uid.length <= 128 && Number.isInteger(x.amount) && (x.amount as number) >= 1 && (x.amount as number) <= 100000
  if (x.t === 'caught' || x.t === 'sp-caught' || x.t === 'bf-caught' || x.t === 'ct-caught')
    return typeof x.uid === 'string' && x.uid.length <= 128 && num(x.x) && num(x.y) &&
      (x.n === undefined || (Number.isInteger(x.n) && (x.n as number) >= 1 && (x.n as number) <= 10))
  return false
}

/** Aquarium messages (lobby action 'aqua'). More types will come later. */
export type AquaMsg =
  | { type: 'tank'; signed: SignedTank }
  // buyer -> everyone: I want to buy a fish
  | { type: 'buy'; reqId: string; kind: 'rainbow' | 'angel' | 'clown' | 'tang' | 'betta'; name: string; price: number }
  // anyone -> everyone: the tank's look (decor seed); newest `ts` wins (see aquarium/useLook.ts)
  | { type: 'look'; seed: number; by: string; ts: number }
  // admin -> everyone: answer for the buyer `to`
  | { type: 'buy-ok'; reqId: string; to: string; price: number }
  | { type: 'buy-no'; reqId: string; to: string; reason: string }
  // dropper -> everyone: I drop food here (x, y = 0..1 of the tank)
  | { type: 'feed'; reqId: string; x: number; y: number }
  // admin -> everyone: food is in the water; `to` = the dropper (pays 1 point)
  | { type: 'fed'; reqId: string; x: number; y: number; fishId: string; to: string }
  // dropper -> admin: this fish got to my food first
  | { type: 'ate'; reqId: string; fishId: string }
  // admin -> everyone: that fish ate the food (it is full now)
  | { type: 'eaten'; reqId: string; fishId: string }
  | { type: 'feed-no'; reqId: string; to: string; reason: string }
  // the leading screen in the aquarium -> everyone: where the fish are (a few times a second)
  | { type: 'swim'; f: (string | number)[][] }
  // someone holding food -> everyone: their pointer pellet (0..1 of the tank; x = -1: put away)
  | { type: 'lure'; x: number; y: number }
  // a double-click wave (0..1 of the tank) -> everyone
  | { type: 'wave'; x: number; y: number }
  // someone who paid "new tank" is trying tanks: everyone sees the one they look at now
  // (seed -1 = stopped); only "look" (keep) makes it the tank
  | { type: 'peek'; seed: number; by: string }
  // ant farm: what is bought so far (everyone merges, see antfarm/farm.ts)
  | { type: 'farm'; farm: Farm }

export type AquaListener = (msg: AquaMsg, fromUserId: string) => void

function isAquaMsg(m: unknown): m is AquaMsg {
  if (!m || typeof m !== 'object') return false
  const x = m as Record<string, unknown>
  if (x.type === 'ate' || x.type === 'eaten')
    return typeof x.reqId === 'string' && x.reqId.length <= 64 && typeof x.fishId === 'string' && x.fishId.length <= 64
  if (x.type === 'tank') {
    const s = x.signed as Record<string, unknown> | null
    return (
      !!s &&
      typeof s === 'object' &&
      typeof s.body === 'string' &&
      s.body.length <= 20_000 &&
      typeof s.sig === 'string' &&
      s.sig.length <= 200
    )
  }
  const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
  const short = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max
  if (x.type === 'buy') {
    return (
      short(x.reqId, 40) &&
      (x.kind === 'rainbow' || x.kind === 'angel' || x.kind === 'clown' || x.kind === 'tang' || x.kind === 'betta') &&
      typeof x.name === 'string' &&
      x.name.length <= 60 &&
      num(x.price)
    )
  }
  if (x.type === 'look') return Number.isInteger(x.seed) && (x.seed as number) >= 0 && (x.seed as number) <= 999_999 && typeof x.by === 'string' && x.by.length <= 40 && num(x.ts)
  if (x.type === 'buy-ok') return short(x.reqId, 40) && short(x.to, 128) && num(x.price)
  if (x.type === 'buy-no') return short(x.reqId, 40) && short(x.to, 128) && typeof x.reason === 'string' && x.reason.length <= 100
  const unit = (v: unknown) => num(v) && (v as number) >= 0 && (v as number) <= 1
  if (x.type === 'feed') return short(x.reqId, 80) && unit(x.x) && unit(x.y)
  if (x.type === 'fed') return short(x.reqId, 80) && unit(x.x) && unit(x.y) && typeof x.fishId === 'string' && x.fishId.length <= 40 && short(x.to, 128)
  if (x.type === 'swim')
    return (
      Array.isArray(x.f) &&
      x.f.length <= 20 &&
      x.f.every((e: unknown) => Array.isArray(e) && e.length === 11 && typeof e[0] === 'string' && e[0].length <= 40 && e.slice(1).every((v) => num(v) && Math.abs(v as number) < 1e4))
    )
  if (x.type === 'lure') return num(x.x) && num(x.y) && (x.x === -1 || (unit(x.x) && unit(x.y)))
  if (x.type === 'wave') return unit(x.x) && unit(x.y)
  if (x.type === 'farm') return isFarm(x.farm)
  if (x.type === 'peek') return Number.isInteger(x.seed) && (x.seed as number) >= -1 && (x.seed as number) <= 999_999 && typeof x.by === 'string' && x.by.length <= 40
  if (x.type === 'feed-no') return short(x.reqId, 80) && short(x.to, 128) && typeof x.reason === 'string' && x.reason.length <= 100
  return false
}

export type OnlineUser =Presence & { id: string; self: boolean; admin?: boolean }

export type LobbyStatus = 'connecting' | 'online'

export type ChatMessage = {
  id: string
  room: string
  from: string
  name: string
  text: string
  ts: number
}

export const MAX_MESSAGE_LENGTH = 500
const MAX_PER_ROOM = 200
const HISTORY_SENT_TO_NEWCOMERS = 100

/** Everybody also says who they are with a plain message this often. (The library's own shared
 *  state is stamped with the PC's clock: it silently throws away what comes from a PC whose
 *  clock is some seconds wrong, so two friends could hear but not see each other.) */
const WHO_MS = 15_000
const isWho = (p: unknown): p is Presence => !!p && typeof p === 'object' && typeof (p as Presence).name === 'string' && (p as Presence).name.length > 0 && (p as Presence).name.length <= 40

const initialPresence = (name: string): Presence => ({
  name,
  voiceRoom: null,
  muted: false,
  deafened: false,
  speaking: false,
  sharing: false,
  adminSig: '',
  score: 0,
  env: null,
  game: null,
  gameKind: null,
  gameName: null,
  gamePid: null,
  gameHost: null,
  away: typeof document !== 'undefined' && document.hidden,
})

function isValidMessage(m: unknown): m is ChatMessage {
  if (!m || typeof m !== 'object') return false
  const x = m as Record<string, unknown>
  return (
    typeof x.id === 'string' &&
    x.id.length <= 64 &&
    typeof x.room === 'string' &&
    typeof x.from === 'string' &&
    typeof x.name === 'string' &&
    x.name.length <= 24 &&
    typeof x.text === 'string' &&
    x.text.length > 0 &&
    x.text.length <= MAX_MESSAGE_LENGTH &&
    typeof x.ts === 'number'
  )
}

/** Keeps only the newest MAX_PER_ROOM messages of each room. */
function capPerRoom(sorted: ChatMessage[]): ChatMessage[] {
  const counts = new Map<string, number>()
  const kept: ChatMessage[] = []
  for (let i = sorted.length - 1; i >= 0; i--) {
    const m = sorted[i]
    const c = counts.get(m.room) ?? 0
    if (c < MAX_PER_ROOM) {
      kept.push(m)
      counts.set(m.room, c + 1)
    }
  }
  return kept.reverse()
}

/**
 * Joins the shared "lobby" room. Everyone who has the same password
 * ends up here and can see each other's presence and chat messages.
 * Changing `epoch` leaves and joins again (used for reconnecting).
 * `srv` is the server key: each server has its own lobby room.
 */
export function useLobby(name: string, password: string, srv: string, epoch: number) {
  const [users, setUsers] = useState<OnlineUser[]>([])
  const [status, setStatus] = useState<LobbyStatus>('connecting')
  const [warning, setWarning] = useState<string | null>(null)
  // Someone here could not read our messages → probably a different password.
  const [decryptFailed, setDecryptFailed] = useState(false)
  const [selfId, setSelfId] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [config, setConfig] = useState<ServerConfig | null>(null)
  const signedRef = useRef<SignedConfig | null>(null)

  const presenceRef = useRef<UserState<Presence> | null>(null)
  const chatRef = useRef<MessageAction<ChatMessage[]> | null>(null)
  const configActionRef = useRef<MessageAction<SignedConfig> | null>(null)
  const gullActionRef = useRef<MessageAction<GullMsg> | null>(null)
  const gullListenersRef = useRef(new Set<GullListener>())
  const aquaActionRef = useRef<MessageAction<AquaMsg> | null>(null)
  const aquaListenersRef = useRef(new Set<AquaListener>())
  const ufoActionRef = useRef<MessageAction<UfoMsg> | null>(null)
  const ufoListenersRef = useRef(new Set<UfoListener>())
  const bjActionRef = useRef<MessageAction<BjMsg> | null>(null)
  const bjListenersRef = useRef(new Set<BjListener>())
  const pkActionRef = useRef<MessageAction<PkMsg> | null>(null)
  const pkListenersRef = useRef(new Set<PkListener>())
  const btActionRef = useRef<MessageAction<BtMsg> | null>(null)
  const btListenersRef = useRef(new Set<BtListener>())
  const tbActionRef = useRef<MessageAction<TbMsg> | null>(null)
  const tbListenersRef = useRef(new Set<TbListener>())
  const nestActionRef = useRef<MessageAction<NestMsg> | null>(null)
  const nestListenersRef = useRef(new Set<NestListener>())
  const musicActionRef = useRef<MessageAction<MusicMsg> | null>(null)
  const musicListenersRef = useRef(new Set<MusicListener>())
  const watchActionRef = useRef<MessageAction<PartyMsg> | null>(null)
  const watchListenersRef = useRef(new Set<WatchListener>())
  const alertActionRef = useRef<MessageAction<AlertMsg> | null>(null)
  const alertListenersRef = useRef(new Set<AlertListener>())
  const alertPcmRef = useRef<MessageAction<Uint8Array<ArrayBuffer>> | null>(null)
  const alertPcmListenersRef = useRef(new Set<AlertDataListener>())
  /** lobby user id → their connections (peer ids), for messages to one person only */
  const peersOfRef = useRef<(userId: string) => string[]>(() => [])
  const refreshRef = useRef<() => void>(() => {})
  /** tell the others my presence as it is now (made new with every join) */
  const tellRef = useRef<() => void>(() => {})
  const messagesRef = useRef<ChatMessage[]>([])
  // Survives reconnects, so my state is restored after rejoining.
  const lastPresenceRef = useRef<Presence>(initialPresence(name))

  const addMessages = useCallback((incoming: unknown[]) => {
    const known = new Set(messagesRef.current.map((m) => m.id))
    const fresh: ChatMessage[] = []
    for (const m of incoming) {
      if (isValidMessage(m) && !known.has(m.id)) {
        fresh.push(m)
        known.add(m.id)
      }
    }
    if (!fresh.length) return
    const next = capPerRoom([...messagesRef.current, ...fresh].sort((a, b) => a.ts - b.ts))
    messagesRef.current = next
    setMessages(next)
  }, [])

  /** Accepts a signed config if it is valid and newer than mine. */
  const acceptConfig = useCallback(
    async (signed: unknown): Promise<boolean> => {
      const before = signedRef.current
      const next = await verifyConfig(signed, before ? JSON.parse(before.body).adminKey : null)
      if (!next) return false
      // Check again: another config may have arrived while verifying.
      const current = signedRef.current
      if (current) {
        const cur = JSON.parse(current.body) as ServerConfig
        if (cur.adminKey !== next.adminKey || cur.ts >= next.ts) return false
      }
      signedRef.current = signed as SignedConfig
      saveCachedConfig(srv, signed as SignedConfig)
      // It came through the password-encrypted room (or our own saved copy),
      // so this password is the right one for this server.
      savePasswordTag(srv, password)
      setConfig(next)
      return true
    },
    [srv, password],
  )

  // Load the config this browser already knows for this server,
  // but only with the same password as before.
  useEffect(() => {
    let stop = false
    signedRef.current = null
    setConfig(null)
    loadCachedConfigFor(srv, password).then((cached) => {
      if (cached && !stop) acceptConfig(cached)
    })
    return () => {
      stop = true
    }
  }, [srv, password, acceptConfig])

  useEffect(() => {
    setStatus('connecting')
    setWarning(null)

    // identity: 'none' → a fresh identity per tab, so two tabs = two users.
    const room = joinRoom({ appId: APP_ID, password, identity: 'none', rtcPolyfill: SteadyPC, relayConfig: RELAYS }, `s-${srv}-lobby`)
    const presence = room.makeUserState<Presence>('presence', {
      ...lastPresenceRef.current,
      name,
    })
    const chat = room.makeAction<ChatMessage[]>('chat')
    const configAction = room.makeAction<SignedConfig>('config')
    const gullAction = room.makeAction<GullMsg>('gull')
    const aquaAction = room.makeAction<AquaMsg>('aqua')
    aquaActionRef.current = aquaAction
    const ufoAction = room.makeAction<UfoMsg>('ufo')
    ufoActionRef.current = ufoAction
    const bjAction = room.makeAction<BjMsg>('bj')
    bjActionRef.current = bjAction
    const pkAction = room.makeAction<PkMsg>('pk')
    pkActionRef.current = pkAction
    const btAction = room.makeAction<BtMsg>('bt')
    btActionRef.current = btAction
    const tbAction = room.makeAction<TbMsg>('tb')
    tbActionRef.current = tbAction
    const nestAction = room.makeAction<NestMsg>('nest')
    nestActionRef.current = nestAction
    const musicAction = room.makeAction<MusicMsg>('music')
    musicActionRef.current = musicAction
    const watchAction = room.makeAction<PartyMsg>('watch')
    watchActionRef.current = watchAction
    const alertAction = room.makeAction<AlertMsg>('alert')
    alertActionRef.current = alertAction
    const alertPcm = room.makeAction<Uint8Array<ArrayBuffer>>('alertpcm')
    alertPcmRef.current = alertPcm
    const whoAction = room.makeAction<Presence>('who')
    peersOfRef.current = (userId) => room.getUsers()[userId]?.peerIds ?? []
    presenceRef.current = presence
    chatRef.current = chat
    configActionRef.current = configAction
    gullActionRef.current = gullAction

    let selfUserId = ''
    let sees: string[] = []
    /** what the others told me about themselves, by user id */
    const told = new Map<string, Presence>()
    const mine = (): Presence => ({ ...lastPresenceRef.current, name, sees })
    const tell = (peerId?: string) => {
      whoAction.send(mine(), peerId ? { target: peerId } : undefined).catch(() => {})
    }
    tellRef.current = tell

    const refresh = () => {
      const online = new Set(Object.keys(room.getUsers()))
      const all = presence.getAll()
      const list: OnlineUser[] = []

      for (const id of online) {
        // (the library's state is only for friends with an older version of the app)
        const p = told.get(id) ?? all[id]
        if (id === selfUserId || !p?.name) continue
        list.push({ ...p, id, self: false })
      }
      if (selfUserId) list.push({ ...mine(), id: selfUserId, self: true })

      list.sort((a, b) => a.name.localeCompare(b.name, 'tr'))
      setUsers(list)
    }
    refreshRef.current = refresh
    /** somebody came or went: tell the others whom I see now */
    const people = () => {
      refresh()
      sees = Object.keys(room.getUsers()).filter((id) => id !== selfUserId).slice(0, 30)
      tell()
      presence.set((prev) => ({ ...prev, sees })).catch(() => {})
    }

    const offs = [
      presence.onChange(refresh),
      room.onUserJoin(people),
      room.onUserLeave(({ userId }) => {
        told.delete(userId)
        people()
      }),
      whoAction.onMessage((data, ctx) => {
        if (!isWho(data)) return
        told.set(ctx.userId, data)
        refresh()
      }),
      // Give newcomers the recent chat history.
      room.onPeerJoin(({ peerId }) => {
        tell(peerId)
        // Give newcomers the newest channel list I know.
        if (signedRef.current) configAction.send(signedRef.current, { target: peerId }).catch(() => {})
        const history = messagesRef.current.slice(-HISTORY_SENT_TO_NEWCOMERS)
        if (history.length) chat.send(history, { target: peerId }).catch(() => {})
      }),
      configAction.onMessage((data) => {
        acceptConfig(data)
      }),
      chat.onMessage((data) => {
        if (Array.isArray(data)) addMessages(data)
      }),
      gullAction.onMessage((data, ctx) => {
        if (!isGullMsg(data)) return
        for (const fn of gullListenersRef.current) fn(data, ctx.userId)
      }),
      aquaAction.onMessage((data, ctx) => {
        if (!isAquaMsg(data)) return
        for (const fn of aquaListenersRef.current) fn(data, ctx.userId)
      }),
      ufoAction.onMessage((data, ctx) => {
        if (!isUfoMsg(data)) return
        for (const fn of ufoListenersRef.current) fn(data, ctx.userId)
      }),
      bjAction.onMessage((data, ctx) => {
        if (!isBjMsg(data)) return
        for (const fn of bjListenersRef.current) fn(data, ctx.userId)
      }),
      musicAction.onMessage((data, ctx) => {
        if (!isMusicMsg(data)) return
        for (const fn of musicListenersRef.current) fn(data, ctx.userId)
      }),
      watchAction.onMessage((data, ctx) => {
        if (!isPartyMsg(data)) return
        for (const fn of watchListenersRef.current) fn(data, ctx.userId)
      }),
      alertAction.onMessage((data, ctx) => {
        if (!isAlertMsg(data)) return
        for (const fn of alertListenersRef.current) fn(data, ctx.userId)
      }),
      alertPcm.onMessage((data: unknown, ctx) => {
        const id = (ctx.metadata as { id?: unknown } | undefined)?.id
        const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data
        if (typeof id !== 'string' || !(bytes instanceof Uint8Array)) return
        for (const fn of alertPcmListenersRef.current) fn(id, bytes, ctx.userId)
      }),
      pkAction.onMessage((data, ctx) => {
        if (!isPkMsg(data)) return
        for (const fn of pkListenersRef.current) fn(data, ctx.userId)
      }),
      btAction.onMessage((data, ctx) => {
        if (!isBtMsg(data)) return
        for (const fn of btListenersRef.current) fn(data, ctx.userId)
      }),
      tbAction.onMessage((data, ctx) => {
        if (!isTbMsg(data)) return
        for (const fn of tbListenersRef.current) fn(data, ctx.userId)
      }),
      nestAction.onMessage((data, ctx) => {
        if (!isNestMsg(data)) return
        for (const fn of nestListenersRef.current) fn(data, ctx.userId)
      }),
      room.onError((e) => {
        if (e.code === 'decrypt-failed') {
          setDecryptFailed(true)
          setWarning('Someone on this server uses a different password. Check your password.')
        } else if (e.code === 'relay-failed') {
          setWarning('Could not reach the signaling network. Check your internet connection.')
        } else console.warn(`lobby: ${e.code} - ${e.message}`)
      }),
    ]

    room.getSelf().then((self) => {
      selfUserId = self.userId
      setSelfId(self.userId)
      refresh()
    })

    room.ready.then(() => {
      setStatus('online')
      // Announce myself, keeping any changes made while connecting.
      presence
        .set((prev) => ({ ...lastPresenceRef.current, ...prev, name }))
        .then(refresh, refresh)
      tell()
    })
    const whoTimer = window.setInterval(() => tell(), WHO_MS)

    return () => {
      offs.forEach((off) => off())
      window.clearInterval(whoTimer)
      tellRef.current = () => {}
      presenceRef.current = null
      chatRef.current = null
      configActionRef.current = null
      gullActionRef.current = null
      aquaActionRef.current = null
      ufoActionRef.current = null
      btActionRef.current = null
      tbActionRef.current = null
      nestActionRef.current = null
      musicActionRef.current = null
      watchActionRef.current = null
      alertActionRef.current = null
      alertPcmRef.current = null
      room.leave()
    }
  }, [name, password, srv, epoch, addMessages, acceptConfig])

  /** Admin only: share a new signed config with everyone. */
  const publishConfig = useCallback(
    async (signed: SignedConfig) => {
      if (await acceptConfig(signed)) configActionRef.current?.send(signed).catch(() => {})
    },
    [acceptConfig],
  )

  // Change part of my own presence (e.g. which voice room I'm in).
  const updatePresence = useCallback(async (patch: Partial<Presence>) => {
    lastPresenceRef.current = { ...lastPresenceRef.current, ...patch }
    const presence = presenceRef.current
    if (!presence) return
    tellRef.current()
    refreshRef.current()
    await presence.set((prev) => ({ ...prev, ...patch })).catch(() => {})
  }, [])

  const sendChat = useCallback(
    (room: string, text: string) => {
      const clean = text.trim().slice(0, MAX_MESSAGE_LENGTH)
      if (!clean || !selfId) return
      const msg: ChatMessage = {
        id: crypto.randomUUID(),
        room,
        from: selfId,
        name,
        text: clean,
        ts: Date.now(),
      }
      addMessages([msg])
      chatRef.current?.send([msg]).catch(() => {})
    },
    [selfId, name, addMessages],
  )

  /** Seagull game: send a message to everyone in the lobby. */
  const sendGull = useCallback((msg: GullMsg) => {
    gullActionRef.current?.send(msg).catch(() => {})
  }, [])

  /** Seagull game: listen for messages from others. Returns "stop listening". */
  const onGull = useCallback((fn: GullListener) => {
    gullListenersRef.current.add(fn)
    return () => {
      gullListenersRef.current.delete(fn)
    }
  }, [])

  /** Aquarium: send a message to everyone in the lobby. */
  const sendAqua = useCallback((msg: AquaMsg) => {
    aquaActionRef.current?.send(msg).catch(() => {})
  }, [])

  /** Aquarium: listen for messages from others. Returns "stop listening". */
  const onAqua = useCallback((fn: AquaListener) => {
    aquaListenersRef.current.add(fn)
    return () => {
      aquaListenersRef.current.delete(fn)
    }
  }, [])

  /** Card game: send a message (to everyone; views name their receiver). */
  const sendUfo = useCallback((msg: UfoMsg) => {
    ufoActionRef.current?.send(msg).catch(() => {})
  }, [])

  /** Card game: listen for messages from others. Returns "stop listening". */
  const onUfo = useCallback((fn: UfoListener) => {
    ufoListenersRef.current.add(fn)
    return () => {
      ufoListenersRef.current.delete(fn)
    }
  }, [])

  /** Blackjack: send a message (to everyone; views name their receiver). */
  const sendBj = useCallback((msg: BjMsg) => {
    bjActionRef.current?.send(msg).catch(() => {})
  }, [])

  /** Blackjack: listen for messages from others. Returns "stop listening". */
  const onBj = useCallback((fn: BjListener) => {
    bjListenersRef.current.add(fn)
    return () => {
      bjListenersRef.current.delete(fn)
    }
  }, [])

  /** Poker: send a message. With `to` (a lobby user id) only that person gets it (their cards). */
  const sendPk = useCallback((msg: PkMsg, to?: string) => {
    if (to) {
      const peers = peersOfRef.current(to)
      if (!peers.length) return
      pkActionRef.current?.send(msg, { target: peers }).catch(() => {})
    } else pkActionRef.current?.send(msg).catch(() => {})
  }, [])

  /** Poker: listen for messages from others. Returns "stop listening". */
  const onPk = useCallback((fn: PkListener) => {
    pkListenersRef.current.add(fn)
    return () => {
      pkListenersRef.current.delete(fn)
    }
  }, [])

  /** Batak: send a message. With `to` (a lobby user id) only that person gets it (their cards). */
  const sendBt = useCallback((msg: BtMsg, to?: string) => {
    if (to) {
      const peers = peersOfRef.current(to)
      if (!peers.length) return
      btActionRef.current?.send(msg, { target: peers }).catch(() => {})
    } else btActionRef.current?.send(msg).catch(() => {})
  }, [])

  /** Batak: listen for messages from others. Returns "stop listening". */
  const onBt = useCallback((fn: BtListener) => {
    btListenersRef.current.add(fn)
    return () => {
      btListenersRef.current.delete(fn)
    }
  }, [])

  /** Game tables (useTable): send a message. With `to` (a lobby user id) only that person gets it (their cards). */
  const sendTb = useCallback((msg: TbMsg, to?: string) => {
    if (to) {
      const peers = peersOfRef.current(to)
      if (!peers.length) return
      tbActionRef.current?.send(msg, { target: peers }).catch(() => {})
    } else tbActionRef.current?.send(msg).catch(() => {})
  }, [])

  /** Game tables (useTable): listen for messages from others. Returns "stop listening". */
  const onTb = useCallback((fn: TbListener) => {
    tbListenersRef.current.add(fn)
    return () => {
      tbListenersRef.current.delete(fn)
    }
  }, [])

  /** Ant farm nest: send a message. With `to` (a lobby user id) only that person gets it (their cards). */
  const sendNest = useCallback((msg: NestMsg, to?: string) => {
    if (to) {
      const peers = peersOfRef.current(to)
      if (!peers.length) return
      nestActionRef.current?.send(msg, { target: peers }).catch(() => {})
    } else nestActionRef.current?.send(msg).catch(() => {})
  }, [])

  /** Ant farm nest: listen for messages from others. Returns "stop listening". */
  const onNest = useCallback((fn: NestListener) => {
    nestListenersRef.current.add(fn)
    return () => {
      nestListenersRef.current.delete(fn)
    }
  }, [])

  /** Music bot: send a room's music state to everyone. */
  const sendMusic = useCallback((msg: MusicMsg) => {
    musicActionRef.current?.send(msg).catch(() => {})
  }, [])

  /** Music bot: listen for music states. Returns "stop listening". */
  const onMusic = useCallback((fn: MusicListener) => {
    musicListenersRef.current.add(fn)
    return () => {
      musicListenersRef.current.delete(fn)
    }
  }, [])

  /** Watch party (src/watch/): send to everyone / listen (returns "stop listening"). */
  const sendWatch = useCallback((msg: PartyMsg) => {
    watchActionRef.current?.send(msg).catch(() => {})
  }, [])
  const onWatch = useCallback((fn: WatchListener) => {
    watchListenersRef.current.add(fn)
    return () => {
      watchListenersRef.current.delete(fn)
    }
  }, [])

  /** Alert sounds: a message to one person / the samples of a sound to one person. */
  const sendAlert = useCallback((msg: AlertMsg, to: string) => {
    const peers = peersOfRef.current(to)
    if (peers.length) alertActionRef.current?.send(msg, { target: peers }).catch(() => {})
  }, [])
  const sendAlertData = useCallback((id: string, bytes: Uint8Array<ArrayBuffer>, to: string) => {
    const peers = peersOfRef.current(to)
    if (peers.length) alertPcmRef.current?.send(bytes, { target: peers, metadata: { id } }).catch(() => {})
  }, [])

  /** Alert sounds: listen. Both return "stop listening". */
  const onAlert = useCallback((fn: AlertListener) => {
    alertListenersRef.current.add(fn)
    return () => {
      alertListenersRef.current.delete(fn)
    }
  }, [])
  const onAlertData = useCallback((fn: AlertDataListener) => {
    alertPcmListenersRef.current.add(fn)
    return () => {
      alertPcmListenersRef.current.delete(fn)
    }
  }, [])

  return {
    sendAlert,
    sendAlertData,
    onAlert,
    onAlertData,
    sendMusic,
    onMusic,
    sendWatch,
    onWatch,
    sendPk,
    onPk,
    sendBt,
    onBt,
    sendTb,
    onTb,
    sendNest,
    onNest,
    sendUfo,
    onUfo,
    sendBj,
    onBj,
    sendAqua,
    onAqua,
    users,
    status,
    warning,
    decryptFailed,
    selfId,
    messages,
    config,
    updatePresence,
    sendChat,
    publishConfig,
    sendGull,
    onGull,
  }
}
