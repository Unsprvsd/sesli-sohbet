import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLobby } from '../lobby'
import { useTank } from '../aquarium/useTank'
import { ufoPid, useUfo } from '../games/useUfo'
import { useBlackjack } from '../games/useBlackjack'
import { useBatak } from '../games/useBatak'
import { useTable } from '../games/useTable'
import { usePoker } from '../games/usePoker'
import { LOOK_PRICE, MAX_FISH, fishPrice } from '../aquarium/tank'
import {
  MAX_CHANNEL_NAME,
  MAX_CHANNELS,
  cleanName,
  loadAdminKey,
  newId,
  signConfig,
  signText,
  verifyText,
  type Channel,
  type ServerConfig,
} from '../server'
import { useSameDeviceTabs } from '../sameDevice'
import AsciiStream from './AsciiStream'
import AsciiSnow, { isWinter } from './AsciiSnow'
import AsciiSeagulls from './AsciiSeagulls'
import AsciiTree from './AsciiTree'
import AsciiGoose from './AsciiGoose'
import { useGoose } from '../goose/useGoose'
import { useTree } from '../tree/useTree'
import { MAX_TREES, seedCost } from '../tree/tree'
import AsciiSpider from './AsciiSpider'
import AsciiButterfly from './AsciiButterfly'
import AsciiSnitch from './AsciiSnitch'
import AsciiCaterpillar from './AsciiCaterpillar'
import { keyLabel, useSetting } from '../settings'
import {
  DEFAULT_SCREEN_QUALITY,
  LOUD_LEVEL,
  SCREEN_QUALITIES,
  applyScreenQuality,
  canShareScreen,
  findScreenQuality,
  startScreenShare,
  useVoice,
} from '../voice'
import { APP_NAME, AntIcon, CardsIcon, Crown, FishIcon, LOGO_SMALL, SettingIcon, Speaker, LeaveX } from './Bits'
import { GATE_DEFAULT } from '../audio/mic'
import GameRoom, { GAMES, GAME_GROUPS, MAX_SEATS, toTable, type GameKind, type TableInfo } from './GameRoom'
import BlackjackRoom from './BlackjackRoom'
import BatakRoom from './BatakRoom'
import BarbutRoom, { BARBUT } from './BarbutRoom'
import KizmaRoom, { KIZMA } from './KizmaRoom'
import TombalaRoom, { TOMBALA_RULES } from './TombalaRoom'
import OkeyRoom, { OKEY_RULES } from './OkeyRoom'
import Okey101Room, { RULES_101 } from './Okey101Room'
import RouletteRoom, { ROULETTE_RULES } from './RouletteRoom'
import AviatorRoom, { AVIATOR_RULES } from './AviatorRoom'
import UpDownRoom, { UPDOWN_RULES } from './UpDownRoom'
import PokerRoom from './PokerRoom'
import GiftBox from './GiftBox'
import { useGifts } from '../useGifts'
import Environment, { ENVIRONMENTS, isEnvId, type EnvId } from './Environment'
import Chat from './Chat'
import ScreenView from './ScreenView'
import Settings from './Settings'
import UserName from './UserName'
import { useSnap } from '../useSnap'
import { useKuki, kukiOf, mayShut } from '../useKuki'
import RoomMembers from './RoomMembers'
import Shop from './Shop'
import FishList from './FishList'
import { useLook } from '../aquarium/useLook'
import { useFarm } from '../antfarm/useFarm'
import { useNest } from '../antfarm/useNest'
import { BOOST_PRICE, FOOD_PRICE, QUEEN_PRICE } from '../antfarm/farm'
import { useFindPeople } from '../useFindPeople'
import { useClockCheck } from '../useClockCheck'
import MusicBox from './MusicBox'
import BotAdder from './BotAdder'
import WatchBox from './WatchBox'
import TubeView from './TubeView'
import WatchRemote from './WatchRemote'
import { useWatch } from '../watch/useWatch'
import AlertBox from './AlertBox'
import { useAlerts } from '../alerts/useAlerts'
import ChannelBox, { type ChannelAsk } from './ChannelBox'
import { useMusic } from '../music/useMusic'
import { useRoomSounds } from '../sounds/useRoomSounds'
import { useMessageSound } from '../sounds/useMessageSound'
import { playSound } from '../sounds/play'

type Props = {
  name: string
  serverName: string
  srv: string
  password: string
  onLogout: () => void
  /** Leave with an error shown on the login screen. */
  onFail: (message: string) => void
}

// Voice watchdog: wait this long before rejoining, doubling each try.
const RETRY_BASE_MS = 15_000
const MAX_RETRIES = 3
// Give up looking for an unknown server after this long.
const FIND_TIMEOUT_MS = 45_000
// How long the join log stays visible after the server is found.
const ENTER_DELAY_MS = 900
// Points shop: "shut" closes someone's mic for a minute.
const SHUT_COST = 10
const SHUT_MS = 60_000
// Points shop: a flock of seagulls that flies over everyone's screen.
// Its gulls can be caught (1 point each, first click wins). At most 10 gulls (FLOCK in
// seagull/engine.ts), so nobody earns points by buying flocks alone.
const FLOCK_COST = 10

/** 61_000 ms -> "1:01" */
const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** A "shut" notice (bottom right): who is shut, who paid, until when. */
type ShutNotice = { uid: string; name: string; by: string[]; until: number }

// Shown in the middle when I'm not in a voice room.
const IDLE_ART = String.raw`  ___________
 |  _______  |
 | |       | |
 | |_______| |
 |___________|`

/** the mic-on beep is surely over after this long (it lasts 150 ms) */
const BEEP_MS = 300

export default function Lobby({ name, serverName, srv, password, onLogout, onFail }: Props) {
  // --- connection / reconnect -------------------------------------------
  const [online, setOnline] = useState(() => navigator.onLine)
  const [lobbyEpoch, setLobbyEpoch] = useState(0)
  const [voiceEpoch, setVoiceEpoch] = useState(0)

  useEffect(() => {
    const goOnline = () => {
      setOnline(true)
      setLobbyEpoch((e) => e + 1) // rejoin lobby (voice follows, new selfId)
    }
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  const {
    users: rawUsers,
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
    sendAqua,
    onAqua,
    sendUfo,
    onUfo,
    sendBj,
    onBj,
    sendPk,
    onPk,
    sendBt,
    onBt,
    sendTb,
    onTb,
    sendNest,
    onNest,
    sendMusic,
    onMusic,
    sendWatch,
    onWatch,
    sendAlert,
    sendAlertData,
    onAlert,
    onAlertData,
  } = useLobby(name, password, srv, lobbyEpoch)
  // The first connection to the others can fail: then join again (src/useFindPeople.ts)
  const wrongClock = useClockCheck()
  const [heard, setHeard] = useState('')
  const looking = useFindPeople(rawUsers, status, selfId, heard, () => {
    if (import.meta.env.DEV) (window as unknown as { __finds?: number }).__finds = ((window as unknown as { __finds?: number }).__finds ?? 0) + 1
    setLobbyEpoch((e) => e + 1)
  })

  // --- environments (aquarium) ------------------------------------------
  // A live scene in the middle of the screen; you stay in your voice room.
  // Remembered in this browser per server, shared via presence (who is where).
  const envKey = `sesli-sohbet:env:${srv}`
  const [env, setEnvState] = useState<EnvId | null>(() => {
    try {
      const v = localStorage.getItem(envKey)
      return isEnvId(v) ? v : null
    } catch {
      return null
    }
  })
  const setEnv = (v: EnvId | null) => {
    if (v) setGame(null) // one place at a time: a game room OR an environment
    setEnvState(v)
    try {
      if (v) localStorage.setItem(envKey, v)
      else localStorage.removeItem(envKey)
    } catch {
      // private mode: just not remembered
    }
  }
  useEffect(() => {
    updatePresence({ env })
  }, [env, updatePresence])

  // --- game tables ----------------------------------------------------------
  // Like environments: a table in the middle, you stay in your voice room.
  // Anyone opens a table with + (pick a game). A table exists while someone sits
  // at it: everyone sends the table they sit at in their presence.
  const gameKey = `sesli-sohbet:table:${srv}`
  const [game, setGameState] = useState<TableInfo | null>(() => {
    try {
      const v = JSON.parse(localStorage.getItem(gameKey) || 'null')
      return v ? toTable(v.id, v.kind, v.name) : null
    } catch {
      return null
    }
  })
  function setGame(v: TableInfo | null) {
    if (v) setEnvState(null)
    setGameState(v)
    try {
      if (v) localStorage.setItem(gameKey, JSON.stringify(v))
      else localStorage.removeItem(gameKey)
      if (v) localStorage.removeItem(envKey)
    } catch {
      // private mode: just not remembered
    }
  }
  const [pid] = useState(ufoPid)
  useEffect(() => {
    updatePresence({ game: game?.id ?? null, gameKind: game?.kind ?? null, gameName: game?.name ?? null, gamePid: game ? pid : null, ...(game ? {} : { gameHost: null }) })
  }, [game, pid, updatePresence])
  const setHosting = useCallback((table: string | null) => updatePresence({ gameHost: table }), [updatePresence])
  /** the open tables: from everyone's presence (+ mine at once) */
  const tables = useMemo(() => {
    const m = new Map<string, TableInfo>()
    if (game) m.set(game.id, game)
    for (const u of rawUsers) {
      const t = toTable(u.game, u.gameKind, u.gameName)
      if (t && !m.has(t.id)) m.set(t.id, t)
    }
    return [...m.values()]
  }, [rawUsers, game])
  const [gamePicker, setGamePicker] = useState(false)
  /** groups of the game list that I closed (remembered) */
  const [closedGroups, setClosedGroups] = useSetting<string[]>('gameGroupsClosed', [])
  const openTable = (kind: GameKind) => {
    const g = GAMES.find((x) => x.kind === kind)!
    setGamePicker(false)
    const id = 'g-' + newId() + newId()
    updatePresence({ gameHost: id }) // I opened it: the game runs in my browser
    setGame({ id, kind, name: `${g.name} · ${name}`.slice(0, 40) })
  }

  // --- seagull game -------------------------------------------------------
  // My score is kept in this browser (per server) and shared via presence.
  const scoreKey = `sesli-sohbet:gulls:${srv}`
  const [gullScore, setGullScore] = useState(() => {
    try {
      return Math.max(0, Math.floor(Number(localStorage.getItem(scoreKey)) || 0))
    } catch {
      return 0
    }
  })
  useEffect(() => {
    updatePresence({ score: gullScore })
  }, [gullScore, updatePresence])
  // The "leader" spawns gulls / spiders / butterflies and decides catches: the smallest user id
  // of those whose tab is open (a background tab is paused by the browser and would spawn nothing)
  useEffect(() => {
    const onVis = () => updatePresence({ away: document.hidden })
    onVis()
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [updatePresence])
  const gullLeader = useMemo(() => {
    const open = rawUsers.filter((u) => !u.away)
    return (open.length ? open : rawUsers).map((u) => u.id).sort()[0] ?? ''
  }, [rawUsers])
  const nameOf = useCallback((uid: string) => rawUsers.find((u) => u.id === uid)?.name ?? '', [rawUsers])
  const addScore = useCallback(
    (delta: number) =>
      setGullScore((s) => {
        const next = Math.max(0, s + delta)
        try {
          localStorage.setItem(scoreKey, String(next))
        } catch {
          /* storage blocked: score lives only in this tab */
        }
        return next
      }),
    [scoreKey],
  )
  const onGullCaught = useCallback(
    (uid: string, n = 1) => {
      if (uid === selfId) addScore(n)
    },
    [selfId, addScore],
  )

  // --- the card game at my table (src/games/useUfo.ts) -------------------
  const ufo = useUfo({
    srv,
    table: game?.kind === 'ufo' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'ufo' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendUfo,
    listen: onUfo,
    points: gullScore,
    addScore,
    setHosting,
  })
  // --- blackjack at my table (src/games/useBlackjack.ts): same idea, the opener is the house
  const bj = useBlackjack({
    srv,
    table: game?.kind === 'blackjack' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'blackjack' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendBj,
    listen: onBj,
    points: gullScore,
    addScore,
    setHosting,
  })
  // --- poker at my table (src/games/usePoker.ts): the opener deals, each player gets only their own cards
  const pk = usePoker({
    srv,
    table: game?.kind === 'poker' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'poker' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendPk,
    listen: onPk,
    points: gullScore,
    addScore,
    setHosting,
  })

  // --- batak at my table (src/games/useBatak.ts): the opener deals, free seats are bots
  const bt = useBatak({
    srv,
    table: game?.kind === 'batak' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'batak' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendBt,
    listen: onBt,
    points: gullScore,
    addScore,
    setHosting,
  })

  // --- barbut at my table (src/games/barbut.ts): the opener's browser picks the numbers
  const bb = useTable(BARBUT, {
    srv,
    table: game?.kind === 'barbut' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'barbut' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendTb,
    listen: onTb,
    points: gullScore,
    addScore,
    setHosting,
  })

  // --- kızma birader at my table (src/games/kizma.ts)
  const kb = useTable(KIZMA, {
    srv,
    table: game?.kind === 'kizma' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'kizma' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendTb,
    listen: onTb,
    points: gullScore,
    addScore,
    setHosting,
  })

  // --- tombala at my table (src/games/tombala.ts): the opener's browser draws the numbers
  const tm = useTable(TOMBALA_RULES, {
    srv,
    table: game?.kind === 'tombala' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'tombala' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendTb,
    listen: onTb,
    points: gullScore,
    addScore,
    setHosting,
  })

  // --- okey at my table (src/games/okey.ts)
  const ok = useTable(OKEY_RULES, {
    srv,
    table: game?.kind === 'okey' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'okey' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendTb,
    listen: onTb,
    points: gullScore,
    addScore,
    setHosting,
  })

  // --- okey 101 at my table (src/games/okey101.ts)
  const o1 = useTable(RULES_101, {
    srv,
    table: game?.kind === 'okey101' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'okey101' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendTb,
    listen: onTb,
    points: gullScore,
    addScore,
    setHosting,
  })

  // --- roulette at my table (src/games/rouletteTable.ts): the opener's browser picks the number
  const rl = useTable(ROULETTE_RULES, {
    srv,
    table: game?.kind === 'roulette' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'roulette' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendTb,
    listen: onTb,
    points: gullScore,
    addScore,
    setHosting,
  })

  // --- aviator at my table (src/games/aviatorTable.ts): the opener's browser picks the end
  const av = useTable(AVIATOR_RULES, {
    srv,
    table: game?.kind === 'aviator' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'aviator' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendTb,
    listen: onTb,
    points: gullScore,
    addScore,
    setHosting,
  })

  // --- up / down at my table (src/games/updown.ts): the opener's browser picks the piece of the chart
  const ud = useTable(UPDOWN_RULES, {
    srv,
    table: game?.kind === 'updown' ? game.id : null,
    selfId,
    pid,
    seated: game?.kind === 'updown' ? rawUsers.filter((u) => u.game === game.id) : [],
    send: sendTb,
    listen: onTb,
    points: gullScore,
    addScore,
    setHosting,
  })

  // --- points shop: shut ------------------------------------------------
  // Someone pays SHUT_COST points -> lobby message 'shut' -> the target's own app
  // turns their mic off for SHUT_MS (a second shut adds another minute). Everyone
  // sees a notice with a countdown. Kept in localStorage, so reloading doesn't help.
  const shutKey = `sesli-sohbet:shut:${srv}`
  const [shutUntil, setShutUntil] = useState(() => {
    try {
      const v = Number(localStorage.getItem(shutKey)) || 0
      return v > Date.now() ? v : 0
    } catch {
      return 0
    }
  })
  const [notices, setNotices] = useState<ShutNotice[]>([])
  const [now, setNow] = useState(() => Date.now())
  const shutActive = shutUntil > now
  const ticking = shutActive || notices.length > 0
  useEffect(() => {
    if (!ticking) return
    setNow(Date.now())
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [ticking])
  // drop finished notices
  useEffect(() => {
    if (notices.some((n) => n.until <= now)) setNotices((list) => list.filter((n) => n.until > now))
  }, [now, notices])

  const seenShuts = useRef(new Set<string>())
  const rawUsersRef = useRef(rawUsers)
  rawUsersRef.current = rawUsers
  const applyShut = useCallback(
    (id: string, uid: string, byUid: string) => {
      if (seenShuts.current.has(id)) return
      const target = nameOf(uid)
      if (!target) return // not on this server (or already gone)
      const all = rawUsersRef.current
      if (!mayShut(all.find((u) => u.id === byUid), all.find((u) => u.id === uid), all)) return // a kuki somebody above them, or somebody else's kuki
      seenShuts.current.add(id)
      const by = byUid === selfId ? 'you' : nameOf(byUid) || '?'
      const t = Date.now()
      setNow(t)
      setNotices((list) => {
        const old = list.find((n) => n.uid === uid)
        const until = Math.max(old?.until ?? 0, t) + SHUT_MS
        const names = old?.by ?? []
        const next: ShutNotice = { uid, name: target, by: names.includes(by) ? names : [...names, by], until }
        return [...list.filter((n) => n.uid !== uid), next]
      })
      if (uid === selfId) {
        setShutUntil((prev) => {
          const until = Math.max(prev, t) + SHUT_MS
          try {
            localStorage.setItem(shutKey, String(until))
          } catch {
            /* storage blocked */
          }
          return until
        })
      }
    },
    [nameOf, selfId, shutKey],
  )
  useEffect(
    () =>
      onGull((msg, from) => {
        if (msg.t === 'shut') applyShut(msg.id, msg.uid, from)
      }),
    [onGull, applyShut],
  )
  // --- points shop: seagull flock ----------------------------------------
  // I pay FLOCK_COST -> 'flock' message (id + seed) to everyone + play it here too.
  /** how loud the small sounds are now (0 = sound off); set below, where the settings are */
  const soundRef = useRef(0)
  /** not in a background tab: there the birds don't fly, so calls out of nowhere would only confuse */
  const flockSound = useCallback(() => {
    if (document.visibilityState === 'visible') void playSound('flock', soundRef.current)
  }, [])
  const releaseFlockRef = useRef<((id: string, seed: number) => void) | null>(null)
  const buyFlock = () => {
    if (gullScore < FLOCK_COST) return
    const id = 'f' + Math.random().toString(36).slice(2, 10)
    const seed = Math.floor(Math.random() * 4294967296)
    addScore(-FLOCK_COST)
    sendGull({ t: 'flock', id, seed })
    releaseFlockRef.current?.(id, seed)
    flockSound()
  }
  // someone else bought one: I hear it too
  useEffect(
    () =>
      onGull((msg) => {
        if (msg.t === 'flock') flockSound()
      }),
    [onGull, flockSound],
  )

  // --- gifts: click a name in the online list, send them some of my points (src/useGifts.ts)
  const giftSound = useCallback(() => void playSound('gift', soundRef.current), [])
  const gifts = useGifts({ srv, me: name, selfId, nameOf, onGull, sendGull, addScore, onMine: giftSound })
  const [giftTo, setGiftTo] = useState<string | null>(null)
  const closeGift = useCallback(() => setGiftTo(null), [])

  const shutSomeone = (uid: string) => {
    if (gullScore < SHUT_COST || !uid || uid === selfId) return
    if (!mayShut(rawUsers.find((u) => u.self), rawUsers.find((u) => u.id === uid), rawUsers)) return
    const id = 'x' + Math.random().toString(36).slice(2, 10)
    addScore(-SHUT_COST)
    sendGull({ t: 'shut', id, uid })
    applyShut(id, uid, selfId)
  }

  const voiceRooms = config?.voice ?? []
  const textChannels = config?.text ?? []

  // --- admin --------------------------------------------------------------
  // The private key exists only in the browser that created the server.
  const [adminKey, setAdminKey] = useState<CryptoKey | null>(null)
  useEffect(() => {
    let alive = true
    loadAdminKey(srv).then((k) => alive && setAdminKey(k))
    return () => {
      alive = false
    }
  }, [srv])
  const isAdmin = !!adminKey && !!config

  // Prove to others that I'm the admin: sign my lobby user id.
  useEffect(() => {
    if (!adminKey || !selfId) return
    signText(adminKey, selfId).then((adminSig) => updatePresence({ adminSig }))
  }, [adminKey, selfId, updatePresence])

  // Check other people's admin proofs (results cached).
  const [adminIds, setAdminIds] = useState<Set<string>>(new Set())
  const checkedRef = useRef(new Map<string, boolean>())
  useEffect(() => {
    if (!config) return
    let alive = true
    const check = async () => {
      const ids = new Set<string>()
      for (const u of rawUsers) {
        if (!u.adminSig) continue
        const k = `${config.adminKey}|${u.id}|${u.adminSig}`
        let ok = checkedRef.current.get(k)
        if (ok === undefined) {
          ok = await verifyText(config.adminKey, u.id, u.adminSig)
          checkedRef.current.set(k, ok)
        }
        if (ok) ids.add(u.id)
      }
      if (alive) {
        setAdminIds((prev) =>
          prev.size === ids.size && [...ids].every((id) => prev.has(id)) ? prev : ids,
        )
      }
    }
    check()
    return () => {
      alive = false
    }
  }, [rawUsers, config])

  // who is online (changes when someone comes or goes): the spider leader resends live spiders
  const peopleKey = useMemo(() => rawUsers.map((u) => u.id).sort().join(','), [rawUsers])

  // --- the shared trees on the main screen (src/tree/) ---------------------
  const forest = useTree({ srv, selfId, isLeader: !!selfId && gullLeader === selfId, peopleKey, sendGull, onGull, addScore })
  const goose = useGoose({ srv, selfId, isLeader: !!selfId && gullLeader === selfId, peopleKey, sendGull, onGull, addScore })
  const seedPrice = seedCost(forest.trees.length)
  const [planting, setPlanting] = useState(false)
  const stopPlanting = useCallback(() => setPlanting(false), [])

  const users = useMemo(
    () =>
      rawUsers.map((u) => {
        // a kuki who talks only to the master: for the others the volume bars stay still
        const k = kukiOf(u)
        const unheard = u.speaking && !!k && !k.open && !u.self && k.by !== name && rawUsers.some((m) => m.name === k.by && m.voiceRoom === u.voiceRoom)
        return adminIds.has(u.id) || unheard ? { ...u, admin: adminIds.has(u.id) || undefined, speaking: u.speaking && !unheard } : u
      }),
    [rawUsers, adminIds, name],
  )

  // The shared aquarium tank (the admin's browser is the source of truth).
  const { tank, adminOnline, buyFish, feedAt, onFed, ate } = useTank({
    srv,
    adminKey,
    adminPublicKey: config?.adminKey ?? null,
    isAdmin,
    selfId,
    users,
    sendAqua,
    onAqua,
  })
  const fishPriceNow = tank ? fishPrice(tank) : 0
  // Anyone: try a decor seed on my screen only ("new", free), then "keep" = everyone gets it
  // (LOOK_PRICE points, straight to everyone)
  const [previewSeed, setPreviewSeed] = useState<number | null>(null)
  const [lookMsg, setLookMsg] = useState('')
  // paid "new tank" in "$ spend" but not kept yet (kept in this browser, so a reload loses nothing)
  const paidKey = `sesli-sohbet:lookPaid:${srv}`
  const [lookPaid, setLookPaidState] = useState(() => {
    try {
      return localStorage.getItem(paidKey) === '1'
    } catch {
      return false
    }
  })
  const setLookPaid = useCallback(
    (on: boolean) => {
      setLookPaidState(on)
      try {
        if (on) localStorage.setItem(paidKey, '1')
        else localStorage.removeItem(paidKey)
      } catch {
        /* storage blocked: only for this visit */
      }
    },
    [paidKey],
  )
  // the look everyone sees: the newest one someone paid for (no admin needed)
  const { look, setLook } = useLook({ srv, users, sendAqua, onAqua })
  // the ant farm: made with + in Environments, empty until someone buys a queen
  const { farm, create: createFarm, addQueen, addFood, boost } = useFarm({ srv, users, sendAqua, onAqua })
  // the nest itself runs in the admin's browser, everyone else watches it
  useNest({ srv, farm, users, selfId, isAdmin, inside: env === 'antfarm', send: sendNest, listen: onNest })
  const [envPicker, setEnvPicker] = useState(false)
  const openFarm = () => {
    if (!farm.made) createFarm()
    setEnvPicker(false)
    setEnv('antfarm')
  }
  useEffect(() => {
    if (env !== 'aquarium') {
      setPreviewSeed(null)
      setTried([])
      setLookMsg('')
    }
  }, [env])
  // the tanks I tried since paying (new / standard), to go back and forth (< >)
  const [tried, setTried] = useState<number[]>([])
  const tryIndex = previewSeed === null ? -1 : tried.lastIndexOf(previewSeed)
  const showTry = useCallback((seed: number) => {
    setTried((t) => [...t, seed].slice(-30))
    setPreviewSeed(seed)
  }, [])

  // Everyone sees the tank the chooser is looking at (aqua 'peek'); only keep makes it stay.
  const [peek, setPeek] = useState<{ seed: number; by: string; from: string; at: number } | null>(null)
  useEffect(
    () =>
      onAqua((msg, from) => {
        if (msg.type === 'peek') {
          if (msg.seed < 0) setPeek((p) => (p?.from === from ? null : p))
          else setPeek({ seed: msg.seed, by: msg.by, from, at: Date.now() })
        } else if (msg.type === 'look') setPeek((p) => (p?.from === from ? null : p))
      }),
    [onAqua],
  )
  // a chooser who went quiet (left, closed the tab): back to the real tank
  useEffect(() => {
    if (!peek) return
    const t = window.setTimeout(() => setPeek(null), 25000 - (Date.now() - peek.at))
    return () => window.clearTimeout(t)
  }, [peek])
  // I am choosing: tell everyone what I look at now (again every 10 s while choosing)
  const peekOut = useRef(false)
  useEffect(() => {
    if (previewSeed === null) {
      if (peekOut.current) sendAqua({ type: 'peek', seed: -1, by: name })
      peekOut.current = false
      return
    }
    const send = () => sendAqua({ type: 'peek', seed: previewSeed, by: name })
    send()
    peekOut.current = true
    const t = window.setInterval(send, 10000)
    return () => window.clearInterval(t)
  }, [previewSeed, sendAqua, name])

  const tankSeed = look.seed
  const shownSeed = previewSeed ?? peek?.seed ?? tankSeed

  // Shared swimming: of everyone in my environment, the smallest user id leads (sends the fish)
  const envLeader = useMemo(() => {
    if (!env) return false
    const ids = new Set(users.filter((u) => u.env === env).map((u) => u.id))
    ids.add(selfId)
    return [...ids].sort()[0] === selfId
  }, [env, users, selfId])

  // Food in hand: the pointer is a pellet in the aquarium; a click drops it (1 point).
  const [holding, setHolding] = useState(false)
  const stopHolding = useCallback(() => setHolding(false), [])
  useEffect(() => {
    if (env !== 'aquarium') setHolding(false)
  }, [env])
  const scoreNowRef = useRef(gullScore)
  scoreNowRef.current = gullScore
  const dropFood = useCallback(
    async (reqId: string, x: number, y: number) => {
      if (scoreNowRef.current < 1) return { ok: false as const, reason: 'you need 1 point' }
      const r = await feedAt(reqId, x, y)
      if (r.ok) addScore(-1) // paid only when the admin said yes
      return r
    },
    [feedAt, addScore],
  )

  const editConfig = async (change: (c: ServerConfig) => ServerConfig) => {
    if (!adminKey || !config) return
    const next = { ...change(config), ts: Math.max(Date.now(), config.ts + 1) }
    await publishConfig(await signConfig(adminKey, next))
  }

  // Add / rename / delete a room: a small panel beside the sidebar (no browser pop-ups).
  const [ask, setAsk] = useState<ChannelAsk | null>(null)
  const closeAsk = useCallback(() => setAsk(null), [])
  /** the same button again closes the panel */
  const openAsk = (e: React.MouseEvent, what: ChannelAsk['what'], kind: ChannelAsk['kind'], ch?: Channel) => {
    const y = (e.currentTarget.closest('.row') ?? e.currentTarget).getBoundingClientRect().top
    setAsk((a) => (a && a.what === what && a.kind === kind && a.ch?.id === ch?.id ? null : { what, kind, ch, y }))
  }
  const askList = ask?.kind === 'text' ? textChannels : voiceRooms
  const askBlocked =
    ask?.what === 'add' && askList.length >= MAX_CHANNELS
      ? `you can have at most ${MAX_CHANNELS}`
      : ask?.what === 'delete' && askList.length <= 1
        ? 'at least one must stay'
        : undefined
  const doAsk = (typed: string) => {
    if (!ask || askBlocked) return
    const { what, kind, ch } = ask
    const name = cleanName(typed, MAX_CHANNEL_NAME)
    if (what !== 'delete' && !name) return
    setAsk(null)
    editConfig((c) => ({
      ...c,
      [kind]:
        what === 'add'
          ? [...c[kind], { id: newId(), name }]
          : what === 'delete'
            ? c[kind].filter((x) => x.id !== ch?.id)
            : c[kind].map((x) => (x.id === ch?.id ? { ...x, name } : x)),
    }))
  }

  const adminButtons = (kind: 'voice' | 'text', ch: Channel) =>
    isAdmin && (
      <span className="admin-actions">
        <button data-ask onClick={(e) => openAsk(e, 'rename', kind, ch)} title="Rename">
          edit
        </button>
        <button data-ask onClick={(e) => openAsk(e, 'delete', kind, ch)} title="Delete">
          del
        </button>
      </span>
    )

  // --- my state ---------------------------------------------------------
  const [myRoom, setMyRoom] = useState<string | null>(null)
  const [muted, setMuted] = useState(false)
  const [deafened, setDeafened] = useState(false)
  const [showSettings, setShowSettings] = useState(false)

  // --- settings remembered in this browser ------------------------------
  const [deviceId, setDeviceId] = useSetting('micDeviceId', '')
  const [micFilter, setMicFilter] = useSetting('micFilter', true)
  const [micVoiceOnly, setMicVoiceOnly] = useSetting('micVoiceOnly', true)
  const [micBlockPc, setMicBlockPc] = useSetting('micBlockPc', true)
  const [micGate, setMicGate] = useSetting('micGate', GATE_DEFAULT)
  const [soundVolume, setSoundVolume] = useSetting('soundVolume', 1)
  soundRef.current = deafened ? 0 : soundVolume
  const [pttEnabled, setPttEnabled] = useSetting('pttEnabled', false)
  const [pttKey, setPttKey] = useSetting('pttKey', 'KeyV')
  const [snapOn, setSnapOn] = useSetting('snapOn', false)
  const [snapNeed, setSnapNeed] = useSetting('snapNeed', 0)
  // --- kuki: 50 points, 5 minutes, the master decides who hears them (src/useKuki.ts)
  const [snow, setSnow] = useSetting('snow', true)
  const [kukiKey, setKukiKey] = useSetting('kukiKey', 'KeyK')
  // one of the two barks, picked by the bark's id: everybody hears the same one
  const barkSound = useCallback((id: string) => void playSound([...id].reduce((n, c) => n + c.charCodeAt(0), 0) % 2 ? 'bark' : 'bark-2', soundRef.current, true), [])
  const lashSound = useCallback(() => void playSound('lash', soundRef.current, true), [])
  const kuki = useKuki({ srv, me: name, selfId, users: rawUsers, myRoom, points: gullScore, addScore, onGull, sendGull, updatePresence, keyCode: kukiKey, keysOff: showSettings, onLash: lashSound, onBark: barkSound })
  // Text chat is a drawer at the bottom; open or closed is remembered.
  const [chatOpen, setChatOpen] = useSetting('chatOpen', false)
  const [volumeByName, setVolumeByName] = useSetting<Record<string, number>>('volumes', {})

  // --- push-to-talk -----------------------------------------------------
  const [pttDown, setPttDown] = useState(false)

  useEffect(() => {
    if (!pttEnabled) {
      setPttDown(false)
      return
    }
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')
    }
    const down = (e: KeyboardEvent) => {
      if (e.code === pttKey && !e.repeat && !typing(e)) setPttDown(true)
    }
    const up = (e: KeyboardEvent) => {
      if (e.code === pttKey) setPttDown(false)
    }
    const release = () => setPttDown(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', release)
    }
  }, [pttEnabled, pttKey])

  // Deafened also means mic off (like Discord). Shut (points shop) too.
  const micMuted = muted || deafened || shutActive

  // --- finger snap: live <-> quiet ---------------------------------------
  // RULE (user): a snap never touches `muted`. Mic off by the button = nothing listens, only the button opens it.
  const [quiet, setQuiet] = useState(false)
  const quietRef = useRef(quiet)
  quietRef.current = quiet
  /** quiet, but nothing can hear a snap any more: really off, never suddenly live */
  const quietToMuted = useCallback(() => {
    if (!quietRef.current) return
    setMuted(true)
    setQuiet(false)
  }, [])
  useSnap({
    on: snapOn && !!myRoom && !micMuted,
    deviceId,
    need: snapNeed,
    onSnap: () => {
      void playSound(quietRef.current ? 'mic-on' : 'mic-off', soundVolume)
      if (!quietRef.current) return setQuiet(true)
      // live only when my own beep is over, so speakers cannot carry it to the others.
      // The mic button in between sets quiet = false itself (and muted): then this changes nothing.
      window.setTimeout(() => setQuiet(false), soundVolume > 0 ? BEEP_MS : 0)
    },
    onFail: quietToMuted,
  })
  useEffect(() => {
    if (!snapOn) quietToMuted()
  }, [snapOn, quietToMuted])

  const transmit = !micMuted && !quiet && (!pttEnabled || pttDown)

  // --- voice ------------------------------------------------------------
  const volumesById = useMemo(() => {
    const out: Record<string, number> = {}
    for (const u of users) {
      const v = volumeByName[u.name]
      if (v !== undefined) out[u.id] = v / 100
    }
    return out
  }, [users, volumeByName])

  const onSpeaking = useCallback(
    (speaking: boolean) => updatePresence({ speaking }),
    [updatePresence],
  )

  // --- loud voice -> wave from the left in the aquarium (everyone who has it open) ----
  // My mic was very loud: tell everyone ('loud' message) and show it here too. The wave starts
  // at the height of the loud person's voice room in MY sidebar (`clientY`, screen px);
  // null = that row is not on screen -> the random height `y` (0..1 of the water).
  const loudSubs = useRef(new Set<(clientY: number | null, y: number, p: number) => void>())
  const loudFrom = useRef(new Map<string, number>())
  const usersRef = useRef(users)
  usersRef.current = users
  const fireLoud = (room: string | null | undefined, y: number, p: number) => {
    const row = room ? document.querySelector(`[data-voice-room="${CSS.escape(room)}"] .row`) : null
    const r = row?.getBoundingClientRect()
    const clientY = r && r.height > 0 ? r.top + r.height / 2 : null
    loudSubs.current.forEach((fn) => fn(clientY, y, p))
  }
  const myRoomRef = useRef(myRoom)
  myRoomRef.current = myRoom
  const onLoud = useCallback(
    (loudness: number) => {
      const y = 0.25 + Math.random() * 0.5
      // louder = stronger wave (0.6 just over the line .. 1.5 for a real shout)
      const p = Math.min(1.5, 0.6 + (loudness - LOUD_LEVEL) * 6)
      const r = myRoomRef.current ?? undefined
      sendGull({ t: 'loud', id: 'l' + Math.random().toString(36).slice(2, 10), y, p: Math.round(p * 100) / 100, r })
      fireLoud(r, y, p)
    },
    [sendGull],
  )
  useEffect(
    () =>
      onGull((msg, from) => {
        if (msg.t !== 'loud') return
        // one wave per person per second at most (no flood)
        const now = Date.now()
        if (now - (loudFrom.current.get(from) ?? 0) < 1000) return
        loudFrom.current.set(from, now)
        // the sender's room: from the message, else from their presence
        const room = msg.r ?? usersRef.current.find((u) => u.id === from)?.voiceRoom
        fireLoud(room, msg.y, Math.min(1.5, msg.p))
      }),
    [onGull],
  )
  const subscribeLoud = useCallback((fn: (clientY: number | null, y: number, p: number) => void) => {
    loudSubs.current.add(fn)
    return () => {
      loudSubs.current.delete(fn)
    }
  }, [])

  // --- screen sharing ---------------------------------------------------
  const [screen, setScreen] = useState<MediaStream | null>(null)
  // Shared screens: small window bottom-right (true) or big in the middle.
  const [previewMini, setPreviewMini] = useState(true) // my own screen, while I share
  const [watchMini, setWatchMini] = useState(false) // a screen I watch
  const [qualityId, setQualityId] = useSetting('screenQuality', DEFAULT_SCREEN_QUALITY)
  const quality = findScreenQuality(qualityId)
  /** What the browser really sends, e.g. "1280×720 · 30 fps". */
  const [sending, setSending] = useState('')
  const [shareError, setShareError] = useState<string | null>(null)
  const [watchUid, setWatchUid] = useState<string | null>(null)

  const stopShare = useCallback(() => {
    setScreen((s) => {
      s?.getTracks().forEach((t) => t.stop())
      return null
    })
  }, [])

  const toggleShare = async () => {
    if (screen) return stopShare()
    setShareError(null)
    try {
      const s = await startScreenShare(quality)
      const video = s.getVideoTracks()[0]
      if (video) {
        // The browser's own "Stop sharing" bar ends the track.
        video.addEventListener('ended', stopShare)
      }
      setScreen(s)
    } catch (e) {
      // NotAllowedError = user pressed Cancel; that's not an error to show.
      if (!(e instanceof DOMException && e.name === 'NotAllowedError')) {
        setShareError('Could not start screen sharing.')
      }
    }
  }

  // Apply the chosen quality when sharing starts and whenever it changes.
  useEffect(() => {
    if (!screen) {
      setSending('')
      return
    }
    let alive = true
    applyScreenQuality(screen, quality).then((r) => {
      if (alive && r) setSending(`${r.width}×${r.height} · ${r.fps} fps`)
    })
    return () => {
      alive = false
    }
  }, [screen, quality])

  // Leaving the voice room ends my share and my watching.
  useEffect(() => {
    if (!myRoom) {
      stopShare()
      setWatchUid(null)
    }
  }, [myRoom, stopShare])

  // Stop sharing when this screen closes (logout).
  const screenRef = useRef(screen)
  screenRef.current = screen
  useEffect(() => () => screenRef.current?.getTracks().forEach((t) => t.stop()), [])

  // Stop watching if that person stopped sharing or left my room.
  const watched = users.find((u) => u.id === watchUid)
  useEffect(() => {
    if (watchUid && (!watched || !watched.sharing || watched.voiceRoom !== myRoom)) {
      setWatchUid(null)
    }
  }, [watchUid, watched, myRoom])

  const voice = useVoice({
    screen,
    watchUid,
    roomId: myRoom ? `${srv}-${myRoom}` : null,
    password,
    selfId,
    transmit,
    deafened,
    onlyTo: kuki.onlyTo,
    volumes: volumesById,
    deviceId,
    filter: micFilter,
    voiceOnly: micVoiceOnly,
    blockPc: micBlockPc,
    gate: micGate,
    epoch: voiceEpoch,
    onSpeaking,
    onLoud,
  })
  useEffect(() => setHeard(voice.heard), [voice.heard])

  useRoomSounds({ myRoom, ready: voice.ready, users, deafened, volume: soundVolume })

  // Share my room / mute / deafen state with everyone.
  useEffect(() => {
    updatePresence({ voiceRoom: myRoom, muted: micMuted || quiet, deafened, sharing: !!screen })
  }, [myRoom, micMuted, quiet, deafened, screen, updatePresence])

  // The admin deleted my voice room → leave it.
  useEffect(() => {
    if (myRoom && config && !config.voice.some((r) => r.id === myRoom)) setMyRoom(null)
  }, [myRoom, config])

  // If the mic fails, leave the room again.
  useEffect(() => {
    if (voice.error) setMyRoom(null)
  }, [voice.error])

  // Watchdog: someone is in my room but we have no voice link → rejoin.
  const expectedPeers = myRoom
    ? users.filter((u) => !u.self && u.voiceRoom === myRoom).length
    : 0
  const retriesRef = useRef(0)
  useEffect(() => {
    retriesRef.current = 0
  }, [myRoom])
  useEffect(() => {
    if (!myRoom || !voice.ready) return
    if (voice.peerCount >= expectedPeers) {
      retriesRef.current = 0
      return
    }
    if (retriesRef.current >= MAX_RETRIES) return
    const delay = RETRY_BASE_MS * 2 ** retriesRef.current
    const timer = setTimeout(() => {
      retriesRef.current += 1
      setVoiceEpoch((e) => e + 1)
    }, delay)
    return () => clearTimeout(timer)
  }, [myRoom, voice.ready, voice.peerCount, expectedPeers])

  // --- render -----------------------------------------------------------
  const roomName = voiceRooms.find((r) => r.id === myRoom)?.name ?? ''

  // Music bot: one shared queue per voice room (src/music/useMusic.ts)
  const music = useMusic({ selfId, myName: name, myRoom, users, send: sendMusic, listen: onMusic })
  const [musicOpen, setMusicOpen] = useState(false)
  // Watch party (src/watch/): the film plays in its own tab, driven by the extension (extension/)
  const pauseMusic = useRef(() => {})
  pauseMusic.current = () => music.setPlaying(false)
  const watch = useWatch({ selfId, myRoom, users, send: sendWatch, listen: onWatch, onStart: () => pauseMusic.current() })
  const [watchOpen, setWatchOpen] = useState(false)
  const [tubeMini, setTubeMini] = useState(false)
  const closeWatch = useCallback(() => setWatchOpen(false), [])
  // Alert sounds (src/alerts/useAlerts.ts): the bell next to my room's name; same place as the music panel
  const [alertVolume, setAlertVolume] = useSetting('alertVolume', 0.7)
  const alerts = useAlerts({
    srv,
    me: name,
    selfId,
    myRoom,
    users: rawUsers,
    volume: deafened ? 0 : alertVolume,
    points: gullScore,
    addScore,
    send: sendAlert,
    sendData: sendAlertData,
    listen: onAlert,
    listenData: onAlertData,
  })
  const [alertsOpen, setAlertsOpen] = useState(false)
  /** the music bot / watch party I added with the + next to the bell ("<room>:music"): their row
   *  stays when nothing plays, until its × is pressed */
  const [bots, setBots] = useState<string[]>([])
  const closeAlerts = useCallback(() => setAlertsOpen(false), [])
  useEffect(() => {
    if (!myRoom) setMusicOpen(false)
    if (!myRoom) setWatchOpen(false)
    setAlertsOpen(false)
  }, [myRoom])
  const myMusic = music.stateOf(myRoom)
  // dev only: tests add songs from the console (e.g. a broken id to test the error path)
  if (import.meta.env.DEV) (window as unknown as { __musicAdd?: typeof music.add }).__musicAdd = music.add
  if (import.meta.env.DEV) (window as unknown as { __addScore?: typeof addScore }).__addScore = addScore // dev only: tests give themselves points
  const roomMembers = users.filter((u) => u.voiceRoom === myRoom)

  // --- text channels ----------------------------------------------------
  const [savedChannel, setChannel] = useSetting<string>(`textChannel:${srv}`, '')
  const channel: Channel | null =
    textChannels.find((c) => c.id === savedChannel) ?? textChannels[0] ?? null
  const channelId = channel?.id ?? ''
  const channelMessages = useMemo(
    () => messages.filter((m) => m.room === channelId),
    [messages, channelId],
  )

  // Unread counter: messages newer than when I last looked at the channel.
  // Starts at login time, so history received on joining is not "unread".
  const [loginTime] = useState(() => Date.now())
  const [lastSeen, setLastSeen] = useState<Record<string, number>>({})
  // The channel I'm looking at is always "seen".
  useEffect(() => {
    if (channelId && chatOpen) setLastSeen((prev) => ({ ...prev, [channelId]: Date.now() }))
  }, [channelId, chatOpen, channelMessages.length])
  const unread = useMemo(() => {
    const out: Record<string, number> = {}
    for (const m of messages) {
      if (m.name !== name && m.ts > (lastSeen[m.room] ?? loginTime)) {
        out[m.room] = (out[m.room] ?? 0) + 1
      }
    }
    return out
  }, [messages, lastSeen, name, loginTime])
  useMessageSound({
    messages,
    me: name,
    loginTime,
    rooms: textChannels.map((c) => c.id),
    reading: chatOpen ? channelId : null,
    deafened,
    volume: soundVolume,
  })
  const someoneMissing = !!myRoom && voice.ready && voice.peerCount < expectedPeers
  const sameDeviceTab = useSameDeviceTabs(myRoom ? `${srv}-${myRoom}` : null)

  // --- server not found -------------------------------------------------
  // Without our own server, a server "exists" only if this browser already
  // knows it or someone online sends us its channel list.
  useEffect(() => {
    if (config) return
    if (decryptFailed) {
      onFail('Wrong password for this server.')
      return
    }
    const timer = setTimeout(
      () =>
        onFail(
          wrongClock || 'Server not found. Check the name and password. Someone from the server must be online.',
        ),
      FIND_TIMEOUT_MS,
    )
    return () => clearTimeout(timer)
  }, [config, decryptFailed, onFail, wrongClock])

  // Keep the join log on screen a moment after the server is found.
  const [entered, setEntered] = useState(false)
  useEffect(() => {
    if (!config || entered) return
    const timer = setTimeout(() => setEntered(true), ENTER_DELAY_MS)
    return () => clearTimeout(timer)
  }, [config, entered])

  if (!entered) {
    const peers = users.filter((u) => !u.self).length
    const lines: [string, string | null][] = [
      ['connecting to relays', status === 'online' ? 'ok' : null],
      ['room key', `${srv.slice(0, 4)}·${srv.slice(4, 8)}`],
      ['encrypting handshake', 'ok'],
      ['looking for peers', config || peers ? `${peers} found` : null],
    ]
    if (config) {
      lines.push(['admin signature', 'valid'])
      lines.push(['channels', `${config.voice.length} voice · ${config.text.length} text`])
    }
    return (
      <div className="center">
        <div className="joinlog">
          <pre className="logo small" aria-label={APP_NAME}>
            {LOGO_SMALL}
          </pre>
          <div className="joinlog-server">{config?.name ?? serverName}</div>
          <div className="log">
            {lines.map(([label, result], i) => (
              <div key={label} style={{ animationDelay: `${i * 90}ms` }}>
                {result === null ? (
                  <>
                    {label} <span className="spin" />
                  </>
                ) : (
                  <>
                    <span className="ok">{label}</span> · <span className="k">{result}</span>
                  </>
                )}
              </div>
            ))}
            {config && (
              <div className="welcome" style={{ animationDelay: `${lines.length * 90}ms` }}>
                welcome, {name}.
              </div>
            )}
          </div>
          {wrongClock && <div className="warning">{wrongClock}</div>}
          {!config && (
            <button className="btn ghost" onClick={onLogout}>
              Cancel
            </button>
          )}
        </div>
      </div>
    )
  }
  if (!config) return null

  const roomOf = (id: string | null) => voiceRooms.find((r) => r.id === id)?.name

  // My own screen while I share (always muted: no echo). Starts as a small window.
  const previewView = screen && (
    <ScreenView
      key="preview"
      title="Your screen"
      label="Your screen"
      stream={screen}
      muted
      volume={0}
      placeKey="previewPlace"
      mini={previewMini}
      onToggleMini={() => setPreviewMini((m) => !m)}
    />
  )
  // Someone else's screen that I watch. Starts big; can be made small.
  const watchView = watchUid && watched && (
    <ScreenView
      key={`watch-${watchUid}`}
      title={`${watched.name} is sharing their screen`}
      label={`${watched.name}'s screen`}
      stream={voice.screens[watchUid] ?? null}
      muted={deafened}
      volume={volumesById[watchUid] ?? 1}
      placeKey="screenPlace"
      mini={watchMini}
      onToggleMini={() => setWatchMini((m) => !m)}
      onClose={() => setWatchUid(null)}
    />
  )

  /** nothing in the middle: only then the trees are shown */
  const bigView = (!!watchView && !watchMini) || (!!previewView && !previewMini) || (!!watch.tube && !tubeMini)
  const middleFree = !env && !game && !bigView

  return (
    <div className="layout">
      <AsciiStream />
      {snow && isWinter() && <AsciiSnow />}
      {ask && isAdmin && <ChannelBox key={`${ask.what}:${ask.kind}:${ask.ch?.id}`} ask={ask} maxLength={MAX_CHANNEL_NAME} blocked={askBlocked} onOk={doAsk} onClose={closeAsk} />}
      {/* first: its click comes before the other animals */}
      <AsciiSnitch selfId={selfId} isLeader={!!selfId && gullLeader === selfId} sendGull={sendGull} onGull={onGull} nameOf={nameOf} onCaught={onGullCaught} volume={soundRef} />
      <AsciiSeagulls
        selfId={selfId}
        isLeader={!!selfId && gullLeader === selfId}
        sendGull={sendGull}
        onGull={onGull}
        nameOf={nameOf}
        onCaught={onGullCaught}
        releaseRef={releaseFlockRef}
      />
      <AsciiSpider
        selfId={selfId}
        peopleKey={peopleKey}
        isLeader={!!selfId && gullLeader === selfId}
        sendGull={sendGull}
        onGull={onGull}
        nameOf={nameOf}
        onCaught={onGullCaught}
      />
      <AsciiButterfly
        selfId={selfId}
        isLeader={!!selfId && gullLeader === selfId}
        sendGull={sendGull}
        onGull={onGull}
        nameOf={nameOf}
        onCaught={onGullCaught}
      />
      <AsciiCaterpillar
        selfId={selfId}
        peopleKey={peopleKey}
        isLeader={!!selfId && gullLeader === selfId}
        sendGull={sendGull}
        onGull={onGull}
        nameOf={nameOf}
        onCaught={onGullCaught}
      />
      {/* before the tree: its clicks come first */}
      <AsciiGoose
        goose={goose.goose}
        show={middleFree}
        busy={planting}
        hit={goose.hit}
        onEvent={goose.onEvent}
        selfId={selfId}
        nameOf={nameOf}
      />
      <AsciiTree
        trees={forest.trees}
        show={middleFree}
        planting={planting && middleFree && forest.trees.length < MAX_TREES}
        onPlant={(x) => {
          setPlanting(false)
          if (scoreNowRef.current >= seedPrice) forest.plant(x)
        }}
        onStopPlanting={stopPlanting}
        hit={forest.hit}
        onEvent={forest.onEvent}
        selfId={selfId}
        nameOf={nameOf}
      />
      <aside className="sidebar">
        <div className="server-name">
          <span>{config.name}</span>
          {isAdmin && <small title="You are the admin of this server">admin</small>}
        </div>
        <div className="status-line">
          <span className={`dot ${online ? status : 'offline'}`} />
          {!online ? 'no internet' : status !== 'online' ? 'connecting…' : looking ? 'looking for others…' : 'connected'}
        </div>

        <h2 className="section">
          Voice
          {isAdmin && (
            <button className="add" data-ask onClick={(e) => openAsk(e, 'add', 'voice')} title="Add voice room">
              +
            </button>
          )}
        </h2>
        {voiceRooms.map((room) => {
          const members = users.filter((u) => u.voiceRoom === room.id)
          const inside = myRoom === room.id
          // the music bot + watch party have a row while they are used, or after I added them (+ next
          // to the bell) until their × is pressed
          const hasMusic = !!music.stateOf(room.id)?.s.queue[0] || (inside && (musicOpen || bots.includes(`${room.id}:music`)))
          const hasParty = !!watch.stateOf(room.id) || (inside && (watchOpen || bots.includes(`${room.id}:watch`)))
          const addBot = (kind: 'music' | 'watch', open: () => void) => {
            setBots((b) => [...b, `${room.id}:${kind}`])
            open()
          }
          /** ×: gone, and what plays ends for everyone */
          const dropBot = (kind: 'music' | 'watch') => {
            setBots((b) => b.filter((x) => x !== `${room.id}:${kind}`))
            if (kind === 'music') {
              setMusicOpen(false)
              music.clear()
            } else {
              setWatchOpen(false)
              watch.stop()
            }
          }
          const toggleMusic = () => {
            setAlertsOpen(false)
            setWatchOpen(false)
            setMusicOpen((o) => !o)
          }
          const toggleParty = () => {
            setAlertsOpen(false)
            setMusicOpen(false)
            setWatchOpen((o) => !o)
          }
          return (
            <div key={room.id} className={`room ${inside ? 'active' : ''}`} data-voice-room={room.id}>
              <div className="row">
                {inside ? (
                  // I'm in this room: the speaker icon is a leave button (red X on hover).
                  <div className="room-name">
                    <span className="label">
                      <button
                        className="room-leave"
                        onClick={() => setMyRoom(null)}
                        title="Leave room"
                        aria-label={`Leave ${room.name}`}
                      >
                        <Speaker />
                        <LeaveX />
                      </button>
                      {room.name}
                      <button
                        className={`room-alert ${alertsOpen ? 'on' : ''}`}
                        onClick={() => {
                          setMusicOpen(false)
                          setWatchOpen(false)
                          setAlertsOpen((o) => !o)
                        }}
                        title="Alert sounds"
                        aria-label="Alert sounds"
                        aria-expanded={alertsOpen}
                      >
                        <SettingIcon name="bell" />
                      </button>
                      <BotAdder
                        items={[
                          ...(hasMusic ? [] : [{ name: 'music bot', symbol: '♪', onPick: () => addBot('music', toggleMusic) }]),
                          ...(hasParty ? [] : [{ name: 'watch party', symbol: '▷', onPick: () => addBot('watch', toggleParty) }]),
                        ]}
                      />
                    </span>
                    {members.length > 0 && <span className="count">{members.length}</span>}
                  </div>
                ) : (
                  <button
                    className="room-name"
                    onClick={() => setMyRoom(room.id)}
                    title="Join room"
                  >
                    <span className="label">
                      <Speaker />
                      {room.name}
                    </span>
                    {members.length > 0 && <span className="count">{members.length}</span>}
                  </button>
                )}
                {adminButtons('voice', room)}
              </div>
              <RoomMembers
                bot={
                  hasMusic
                    ? {
                        title: music.stateOf(room.id)?.s.queue[0]?.title ?? null,
                        note: music.stateOf(room.id)?.s.note,
                        canOpen: inside,
                        onOpen: toggleMusic,
                        onDrop: () => dropBot('music'),
                      }
                    : null
                }
                party={
                  hasParty
                    ? {
                        title: watch.stateOf(room.id)?.title || null,
                        canOpen: inside,
                        onOpen: toggleParty,
                        onDrop: () => dropBot('watch'),
                      }
                    : null
                }
                members={members}
                inside={inside}
                volumes={volumeByName}
                onVolume={(n, v) => setVolumeByName((prev) => ({ ...prev, [n]: v }))}
                watchUid={watchUid}
                onWatch={setWatchUid}
                shutCost={SHUT_COST}
                myPoints={gullScore}
                onShut={shutSomeone}
                myName={name}
                myMasters={kuki.masters}
                onKuki={kuki.buy}
                onKukiTalk={kuki.toggle}
                onKukiFree={kuki.free}
              />
            </div>
          )
        })}

        <h2 className="section">
          Environments
          <button className="add" onClick={() => setEnvPicker((v) => !v)} title="Make an environment" aria-expanded={envPicker}>
            +
          </button>
        </h2>
        {envPicker && (
          <div className="game-picker">
            <button className="game-pick" onClick={openFarm}>
              <span className="label">
                <AntIcon /> ant farm
              </span>
              <small className="muted">{farm.made ? 'already made: open it' : 'starts empty · queen ~v~ 10, food ~v~ 1, boost ~v~ 5'}</small>
            </button>
            <button className="link" onClick={() => setEnvPicker(false)}>
              cancel
            </button>
          </div>
        )}
        {ENVIRONMENTS.filter((e) => e.id !== 'antfarm' || farm.made > 0).map((e) => {
          const inside = env === e.id
          const members = users.filter((u) => u.env === e.id)
          return (
            <div key={e.id} className={`room env ${inside ? 'active' : ''}`}>
              <div className="row">
                <button
                  className="room-name"
                  onClick={() => setEnv(inside ? null : e.id)}
                  title={inside ? `Leave the ${e.name}` : `Open the ${e.name} (you stay in your voice room)`}
                >
                  <span className="label">
                    {e.id === 'antfarm' ? <AntIcon /> : <FishIcon />}
                    {e.name}
                  </span>
                  {members.length > 0 && <span className="count">{members.length}</span>}
                </button>
              </div>
              <ul>
                {members.map((u) => (
                  <li key={u.id}>
                    <UserName user={u} />
                  </li>
                ))}
              </ul>
            </div>
          )
        })}

        <h2 className="section">
          Games
          <button
            className="add"
            onClick={() => setGamePicker((v) => !v)}
            title="Open a game table"
            aria-expanded={gamePicker}
          >
            +
          </button>
        </h2>
        {gamePicker && (
          <div className="game-picker">
            {GAME_GROUPS.map((group) => {
              const open = !closedGroups.includes(group)
              return (
                <div key={group} className="game-group" role="group" aria-label={group}>
                  <button
                    className="game-group-head"
                    onClick={() => setClosedGroups((c) => (open ? [...c, group] : c.filter((x) => x !== group)))}
                    aria-expanded={open}
                  >
                    {group}
                    <span aria-hidden="true">{open ? '▼' : '▲'}</span>
                  </button>
                  {open &&
                    GAMES.filter((g) => g.group === group).map((g) => (
                      <button key={g.kind} className="game-pick" onClick={() => openTable(g.kind)}>
                        {g.name}
                      </button>
                    ))}
                </div>
              )
            })}
            <button className="link" onClick={() => setGamePicker(false)}>
              cancel
            </button>
          </div>
        )}
        {tables.length === 0 && !gamePicker && <div className="section-empty muted">no tables · press + to open one</div>}
        {tables.map((g) => {
          const inside = game?.id === g.id
          const members = users.filter((u) => u.game === g.id)
          const full = !inside && members.length >= MAX_SEATS
          return (
            <div key={g.id} className={`room env ${inside ? 'active' : ''}`}>
              <div className="row">
                <button
                  className="room-name"
                  onClick={() => setGame(inside ? null : g)}
                  disabled={full}
                  title={inside ? `Leave ${g.name}` : full ? 'This table is full' : `Sit at ${g.name} (you stay in your voice room)`}
                >
                  <span className="label">
                    <CardsIcon />
                    {g.name}
                  </span>
                  {members.length > 0 && <span className="count">{members.length}</span>}
                </button>
              </div>
              <ul>
                {members.map((u) => (
                  <li key={u.id}>
                    <UserName user={u} />
                  </li>
                ))}
              </ul>
            </div>
          )
        })}

        <h2 className="section">
          Text
          {isAdmin && (
            <button className="add" data-ask onClick={(e) => openAsk(e, 'add', 'text')} title="Add text channel">
              +
            </button>
          )}
        </h2>
        {textChannels.map((c) => {
          const active = c.id === channelId
          const count = active && chatOpen ? 0 : (unread[c.id] ?? 0)
          return (
            <div key={c.id} className="row">
              <button
                className={`channel ${active ? 'active' : ''} ${count ? 'unread' : ''}`}
                onClick={() => {
                  setChannel(c.id)
                  setChatOpen(true)
                }}
              >
                <span># {c.name}</span>
                {count > 0 && <span className="badge">{count > 99 ? '99+' : count}</span>}
              </button>
              {adminButtons('text', c)}
            </div>
          )
        })}

        <div className="sidebar-foot">
          <div className="me-row">
            <div className="me-who">
              <span className="me">{name}</span>
              {myRoom && (
                <small className={voice.ready ? '' : 'wait'}>
                  {voice.ready ? roomName : 'voice connecting…'}
                </small>
              )}
            </div>
            <button
              className={`ctl icon ${micMuted || quiet ? 'off' : ''}`}
              onClick={() => {
                // no sound when the click changes nothing I could hear or see (sound off, shut by someone)
                // only on localhost for now: the user does not want the mic sounds on the live site yet
                if (import.meta.env.DEV && !deafened && !shutActive) void playSound(muted ? 'mic-on' : 'mic-off', soundVolume)
                setMuted(!muted)
                setQuiet(false)
              }}
              disabled={deafened || shutActive}
              aria-label={micMuted ? 'Unmute' : 'Mute'}
              title={
                shutActive ? 'Someone spent points to shut your mic' : micMuted ? 'Unmute' : quiet ? 'Snap to talk again, click = mic off' : 'Mute'
              }
            >
              {/* the word only for the two states a crossed out mic cannot tell */}
              {shutActive ? clock(shutUntil - now) : !micMuted && quiet && 'Quiet'}
              <SettingIcon name={micMuted ? 'micOff' : 'mic'} />
            </button>
            <button
              className={`ctl icon ${deafened ? 'off' : ''}`}
              onClick={() => setDeafened((d) => !d)}
              aria-label={deafened ? 'Undeafen' : 'Deafen'}
              title={deafened ? 'Undeafen' : 'Deafen (hear nobody)'}
            >
              <SettingIcon name={deafened ? 'soundOff' : 'sound'} />
            </button>
          </div>
          <div className="controls">
            {myRoom && canShareScreen() && (
              <button
                className={`ctl ${screen ? 'off' : ''}`}
                onClick={toggleShare}
                title={screen ? 'Stop sharing' : 'Share your screen'}
              >
                Screen
              </button>
            )}
            <button className="ctl" onClick={() => setShowSettings(true)} title="Settings">
              Settings
            </button>
            {myRoom && (
              <button className="ctl" onClick={() => setMyRoom(null)} title="Leave room">
                Leave
              </button>
            )}
          </div>
          {myRoom && voice.ready && (
            <small className="muted">connected to {voice.peerCount}</small>
          )}
          {pttEnabled && myRoom && (
            <button
              className="ptt-button"
              onPointerDown={() => setPttDown(true)}
              onPointerUp={() => setPttDown(false)}
              onPointerLeave={() => setPttDown(false)}
              onPointerCancel={() => setPttDown(false)}
              onContextMenu={(e) => e.preventDefault()}
            >
              Hold to talk
            </button>
          )}
          {pttEnabled && myRoom && (
            <small className={`ptt-state ${transmit ? 'on' : ''}`}>
              {micMuted || quiet
                ? 'push-to-talk: mic is muted'
                : transmit
                  ? 'talking…'
                  : `hold ${keyLabel(pttKey)} to talk`}
            </small>
          )}
          <button className="link danger" onClick={onLogout}>
            Log out
          </button>
        </div>
      </aside>

      <main className="content">
        <div className="stage">
          {!online && (
            <div className="warning">
              Internet connection lost. It will reconnect automatically when it is back.
            </div>
          )}
          {warning && <div className="warning">{warning}</div>}
          {wrongClock && <div className="warning">{wrongClock}</div>}
          {voice.error && <div className="warning">{voice.error}</div>}
          {sameDeviceTab && !deafened && (
            <div className="warning">
              Another tab on this PC is in the same room. With speakers this causes ringing
              (feedback): use headphones, or press Sound in one tab to turn its sound off.
            </div>
          )}
          {someoneMissing && (
            <div className="warning">
              Could not connect voice to everyone in the room. Retrying automatically…
            </div>
          )}

          {shareError && <div className="warning">{shareError}</div>}

          {myRoom && alertsOpen && (
            <AlertBox roomName={roomName} alerts={alerts} me={name} isAdmin={isAdmin} points={gullScore} volume={alertVolume} onVolume={setAlertVolume} deafened={deafened} onClose={closeAlerts} />
          )}
          {myRoom && watchOpen && <WatchBox roomName={roomName} watch={watch} users={roomMembers} onClose={closeWatch} />}
          {myRoom && (
            <MusicBox
              roomName={roomName}
              state={myMusic}
              open={musicOpen}
              onOpen={() => setMusicOpen(true)}
              onClose={() => setMusicOpen(false)}
              deafened={deafened}
              onAdd={music.add}
              onSkip={music.skip}
              onRemove={music.remove}
              onPlaying={music.setPlaying}
              onFailed={music.failed}
              reportClock={music.setPlayerClock}
            />
          )}

          {screen && (
            <div className="sharing-bar">
              <span>
                <span className="tag live">LIVE</span> You are sharing your screen
                {sending && <small className="muted"> · {sending}</small>}
              </span>
              <label className="quality">
                <span>Quality</span>
                <select value={quality.id} onChange={(e) => setQualityId(e.target.value)}>
                  {SCREEN_QUALITIES.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.label}
                    </option>
                  ))}
                </select>
              </label>
              <button className="btn ghost" onClick={stopShare}>
                Stop
              </button>
            </div>
          )}

          {/* big screen views (the small ones are in .mini-dock below) */}
          {previewView && !previewMini && previewView}
          {watchView && !watchMini && watchView}
          {watch.tube && <TubeView key={watch.tube} id={watch.tube} watch={watch} muted={deafened} mini={tubeMini} onToggleMini={() => setTubeMini((m) => !m)} />}

          {env && !bigView && (
            <Environment
              env={env}
              tank={tank}
              farm={farm}
              seed={shownSeed}
              adminOnline={adminOnline}
              others={users.filter((u) => u.env === env && u.id !== selfId).map((u) => u.name)}
              onLeave={() => setEnv(null)}
              holding={holding}
              onStopHolding={stopHolding}
              onDrop={dropFood}
              onFed={onFed}
              onAte={ate}
              onLoud={subscribeLoud}
              leader={envLeader}
              sendAqua={sendAqua}
              onAqua={onAqua}
            />
          )}

          {game?.kind === 'barbut' && !bigView && (
            <BarbutRoom table={game} view={bb.view} isHost={bb.isHost} hostGone={bb.hostGone} onAction={bb.doAction} onLeave={() => setGame(null)} myPoints={gullScore} quiet={deafened} />
          )}

          {game?.kind === 'kizma' && !bigView && (
            <KizmaRoom table={game} view={kb.view} isHost={kb.isHost} hostGone={kb.hostGone} onAction={kb.doAction} onLeave={() => setGame(null)} myPoints={gullScore} quiet={deafened} />
          )}

          {game?.kind === 'tombala' && !bigView && (
            <TombalaRoom key={game.id} table={game} view={tm.view} isHost={tm.isHost} hostGone={tm.hostGone} onAction={tm.doAction} onLeave={() => setGame(null)} myPoints={gullScore} quiet={deafened} />
          )}

          {game?.kind === 'okey' && !bigView && (
            <OkeyRoom key={game.id} table={game} view={ok.view} isHost={ok.isHost} hostGone={ok.hostGone} onAction={ok.doAction} onLeave={() => setGame(null)} myPoints={gullScore} />
          )}

          {game?.kind === 'okey101' && !bigView && (
            <Okey101Room key={game.id} table={game} view={o1.view} isHost={o1.isHost} hostGone={o1.hostGone} onAction={o1.doAction} onLeave={() => setGame(null)} myPoints={gullScore} />
          )}

          {game?.kind === 'roulette' && !bigView && (
            <RouletteRoom key={game.id} table={game} view={rl.view} isHost={rl.isHost} hostGone={rl.hostGone} onAction={rl.doAction} onLeave={() => setGame(null)} myPoints={gullScore} quiet={deafened} />
          )}

          {game?.kind === 'aviator' && !bigView && (
            <AviatorRoom key={game.id} table={game} view={av.view} hostGone={av.hostGone} onAction={av.doAction} onLeave={() => setGame(null)} myPoints={gullScore} />
          )}

          {game?.kind === 'updown' && !bigView && (
            <UpDownRoom key={game.id} table={game} view={ud.view} hostGone={ud.hostGone} onAction={ud.doAction} onLeave={() => setGame(null)} myPoints={gullScore} />
          )}

          {game?.kind === 'batak' && !bigView && (
            <BatakRoom table={game} view={bt.view} isHost={bt.isHost} hostGone={bt.hostGone} onAction={bt.doAction} onLeave={() => setGame(null)} myPoints={gullScore} />
          )}

          {game?.kind === 'poker' && !bigView && (
            <PokerRoom
              table={game}
              pid={pid}
              view={pk.view}
              viewAt={pk.viewAt}
              onAction={pk.doAction}
              onLeave={() => setGame(null)}
              myPoints={gullScore}
            />
          )}

          {game?.kind === 'blackjack' && !bigView && (
            <BlackjackRoom
              table={game}
              myName={name}
              pid={pid}
              view={bj.view}
              viewAt={bj.viewAt}
              onAction={bj.doAction}
              onLeave={() => setGame(null)}
              myPoints={gullScore}
            />
          )}

          {game?.kind === 'ufo' && !bigView && (
            <GameRoom
              table={game}
              myName={name}
              pid={pid}
              view={ufo.view}
              isHost={ufo.isHost}
              claimable={ufo.claimable}
              onClaim={ufo.claim}
              onAction={ufo.doAction}
              onLeave={() => setGame(null)}
              myPoints={gullScore}
            />
          )}

          {!myRoom && !watchUid && middleFree && !forest.trees.length && (
            <div className="idle">
              <pre>{IDLE_ART}</pre>
              <p>Join a voice room on the left, or open a text channel.</p>
            </div>
          )}
        </div>

        {channel && (
          <section className={`drawer ${chatOpen ? 'open' : ''}`}>
            <button
              className="drawer-bar"
              onClick={() => setChatOpen((o) => !o)}
              aria-expanded={chatOpen}
              title={chatOpen ? 'Close chat' : 'Open chat'}
            >
              <span className="drawer-title">
                # {channel.name}
                {chatOpen && channelMessages.length > 0 && (
                  <small>
                    {channelMessages.length}{' '}
                    {channelMessages.length === 1 ? 'message' : 'messages'}
                  </small>
                )}
                {!chatOpen && (unread[channel.id] ?? 0) > 0 && (
                  <span className="badge">{unread[channel.id]}</span>
                )}
              </span>
              <span className="arrow" aria-hidden="true">
                {chatOpen ? '▼' : '▲'}
              </span>
            </button>
            {chatOpen && (
              <Chat
                roomName={channel.name}
                messages={channelMessages}
                myName={name}
                prompt={isAdmin ? '#' : '$'}
                onSend={(text) => sendChat(channel.id, text)}
              />
            )}
          </section>
        )}
      </main>

      <aside className="people">
        <div className={`people-top ${env === 'aquarium' && tank ? 'split' : ''}`}>
          <h2>Online · {users.length}</h2>
          <ul className="online">
            {users.map((u) => (
              <li key={u.id} className={giftTo === u.id ? 'gifting' : ''}>
                <div className="online-row">
                  {u.admin ? <Crown /> : <span className="dot online" />}
                  {u.self ? (
                    <UserName user={u} hideYou />
                  ) : (
                    // someone else: click the name to send them points
                    <button
                      className="gift-name"
                      title={`Send points to ${u.name}`}
                      onClick={() => setGiftTo((v) => (v === u.id ? null : u.id))}
                      aria-expanded={giftTo === u.id}
                    >
                      <UserName user={u} hideYou />
                    </button>
                  )}
                  {typeof u.score === 'number' && Number.isFinite(u.score) && u.score > 0 && (
                    <span className="score" title="Points: seagulls, spiders and butterflies caught">
                      ~v~ {Math.min(99999, Math.floor(u.score))}
                    </span>
                  )}
                </div>
                {giftTo === u.id && (
                  <GiftBox
                    name={u.name}
                    points={gullScore}
                    onClose={closeGift}
                    onSend={(amount) => {
                      if (amount > gullScore) return
                      if (gifts.give(u.id, amount)) setGiftTo(null)
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
        {env === 'aquarium' && (
          <FishList
            tank={tank}
            layout={{
              seed: shownSeed,
              by: previewSeed === null ? (peek ? undefined : look.by) : undefined,
              preview: previewSeed !== null,
              choosing: previewSeed === null && peek ? peek.by : undefined,
              hist: previewSeed !== null && tried.length > 1 ? { i: tryIndex, n: tried.length } : undefined,
              paid: lookPaid,
              msg: lookPaid && previewSeed === null ? 'press new to pick a tank, keep = everyone sees it' : lookMsg,
              onNew: () => {
                setLookMsg('')
                showTry(1 + Math.floor(Math.random() * 9999))
              },
              onStandard: () => {
                setLookMsg('')
                showTry(0)
              },
              onPrev: () => {
                if (tryIndex > 0) setPreviewSeed(tried[tryIndex - 1])
              },
              onNext: () => {
                if (tryIndex >= 0 && tryIndex < tried.length - 1) setPreviewSeed(tried[tryIndex + 1])
              },
              onKeep: () => {
                if (!lookPaid || previewSeed === null) return
                setLook(previewSeed, name)
                setLookPaid(false)
                peekOut.current = false // the kept look replaces my preview on every screen
                setPreviewSeed(null)
                setTried([])
                setLookMsg('')
              },
            }}
          />
        )}
        {myRoom && <WatchRemote watch={watch} keysOff={showSettings} talkKey={pttEnabled ? pttKey : null} />}
        <Shop
          points={gullScore}
          flockCost={FLOCK_COST}
          onFlock={buyFlock}
          onLash={kuki.isMaster ? kuki.lash : undefined}
          bark={kuki.bark}
          seed={{
            price: seedPrice,
            whyNot: forest.trees.length >= MAX_TREES
              ? `${MAX_TREES} trees are growing already`
              : !middleFree
                ? 'leave the game first: the tree grows on the main screen'
                : gullScore < seedPrice
                  ? `tree seed: you need ${seedPrice} points (you have ${gullScore})`
                  : '',
            pick: () => setPlanting(true),
          }}
          antfarm={
            env === 'antfarm'
              ? {
                  queen: {
                    price: QUEEN_PRICE,
                    rival: farm.queenAt > 0,
                    whyNot: farm.rivalAt ? 'two colonies live here already' : gullScore < QUEEN_PRICE ? `you need ${QUEEN_PRICE} points (you have ${gullScore})` : '',
                    buy: () => {
                      if (farm.rivalAt || scoreNowRef.current < QUEEN_PRICE) return
                      addScore(-QUEEN_PRICE)
                      addQueen()
                    },
                  },
                  food: {
                    price: FOOD_PRICE,
                    whyNot: !farm.queenAt ? 'buy a queen first' : gullScore < FOOD_PRICE ? `you need ${FOOD_PRICE} point` : '',
                    buy: () => {
                      if (!farm.queenAt || scoreNowRef.current < FOOD_PRICE) return
                      addScore(-FOOD_PRICE)
                      addFood()
                    },
                  },
                  boost: {
                    price: BOOST_PRICE,
                    whyNot: !farm.queenAt ? 'buy a queen first' : !adminOnline ? 'the admin is not here: the colony rests' : gullScore < BOOST_PRICE ? `you need ${BOOST_PRICE} points (you have ${gullScore})` : '',
                    buy: () => {
                      if (!farm.queenAt || scoreNowRef.current < BOOST_PRICE) return
                      addScore(-BOOST_PRICE)
                      boost()
                    },
                  },
                }
              : undefined
          }
          aquarium={
            env === 'aquarium'
              ? {
                  price: fishPriceNow,
                  whyNot: !tank
                    ? 'the aquarium is not ready yet'
                    : tank.fish.length >= MAX_FISH
                      ? 'the tank is full'
                      : !adminOnline
                        ? 'the aquarium opens when the admin is online'
                        : gullScore < fishPriceNow
                          ? `you need ${fishPriceNow} points (you have ${gullScore})`
                          : '',
                  buy: async (kind, name) => {
                    if (gullScore < fishPriceNow) return { ok: false, reason: 'not enough points' }
                    const r = await buyFish(kind, name, fishPriceNow)
                    if (r.ok) addScore(-fishPriceNow)
                    return r
                  },
                  look: {
                    price: LOOK_PRICE,
                    whyNot: lookPaid
                      ? 'already paid: use new / keep above the fish list'
                      : gullScore < LOOK_PRICE
                        ? `you need ${LOOK_PRICE} points (you have ${gullScore})`
                        : '',
                    buy: () => {
                      if (lookPaid || scoreNowRef.current < LOOK_PRICE) return
                      addScore(-LOOK_PRICE)
                      setLookPaid(true)
                      setLookMsg('')
                      showTry(1 + Math.floor(Math.random() * 9999)) // a first new tank to look at
                    },
                  },
                  feed: {
                    whyNot: !tank
                      ? 'the aquarium is not ready yet'
                      : !adminOnline
                        ? 'the aquarium opens when the admin is online'
                        : tank.fish.length === 0
                          ? 'the tank is empty'
                          : gullScore < 1
                            ? 'you need 1 point'
                            : '',
                    pick: () => setHolding(true),
                  },
                }
              : undefined
          }
        />
      </aside>

      {/* bottom-right: "shut" notices, then small screen windows (stacked) */}
      {((previewView && previewMini) || (watchView && watchMini) || notices.length > 0 || kuki.list.length > 0 || kuki.barks.length > 0 || gifts.notes.length > 0 || alerts.note) && (
        <div className="mini-dock">
          {/* an alert sound plays: which one, whose */}
          {alerts.note && (
            <div key={alerts.note.key} className="toast" role="status">
              <span className="alert-note">
                <SettingIcon name="bell" /> <b>{alerts.note.by}</b> {alerts.note.name}
              </span>
            </div>
          )}
          {/* gifts: sent / received / given back */}
          {gifts.notes.map((n) => (
            <div key={n.id} className="toast gift-toast" role="status">
              <span>
                <b>{n.from}</b> sent <b>{n.to}</b> {n.amount} ~v~
              </span>
            </div>
          ))}
          {kuki.barks.map((b) => (
            <div key={b.id} className="toast" role="status">
              <span>
                <b>{b.name}</b> barked
              </span>
            </div>
          ))}
          {/* every kuki: whose, how long, who hears them */}
          {kuki.list.filter((k) => !k.paused || k.self || k.mine).map((k) => {
            const one = k.self ? kuki.onlyTo !== null : !k.open
            const icon = <SettingIcon name={k.paused ? 'pause' : one ? 'one' : 'all'} />
            const tip = k.paused ? `${k.name} is not in a voice room: the clock waits` : one ? `Only ${k.mine ? 'you hear' : `${k.by} hears`} ${k.self ? 'you' : k.name}` : `Everybody hears ${k.self ? 'you' : k.name}`
            return (
              <div key={k.id} className="toast kuki-toast" role="status">
                <span className="kuki-pair" title={`${k.name} is ${k.by}'s kuki`}>
                  <b>{k.by}</b>
                  <i className="kuki-branch" aria-hidden="true" />
                  <b>{k.name}</b>
                </span>
                {k.mine && !k.paused ? (
                  <button className="kuki-ear" onClick={() => kuki.toggle(k.uid)} title={`${tip} · ${keyLabel(kukiKey)} or click: ${one ? 'everybody' : 'only you'}`} aria-label={tip}>
                    {icon}
                    <kbd>{keyLabel(kukiKey)}</kbd>
                  </button>
                ) : (
                  <span className="kuki-ear" title={tip} role="img" aria-label={tip}>
                    {icon}
                  </span>
                )}
                <span className="toast-timer">{clock(k.left)}</span>
              </div>
            )
          })}
          {notices.map((n) => (
            <div key={n.uid} className="toast" role="status">
              <div className="toast-head">
                <span>
                  <b>{n.uid === selfId ? 'you' : n.name}</b> {n.uid === selfId ? 'are' : 'is'} muted
                </span>
                <span className="toast-timer">{clock(n.until - now)}</span>
              </div>
              <small>
                shut by {n.by.join(', ')} · ~v~ {SHUT_COST}
              </small>
            </div>
          ))}
          {watchView && watchMini && watchView}
          {previewView && previewMini && previewView}
        </div>
      )}

      {showSettings && (
        <Settings
          deviceId={deviceId}
          onDeviceId={setDeviceId}
          micFilter={micFilter}
          onMicFilter={setMicFilter}
          micVoiceOnly={micVoiceOnly}
          onMicVoiceOnly={setMicVoiceOnly}
          micBlockPc={micBlockPc}
          onMicBlockPc={setMicBlockPc}
          micGate={micGate}
          onMicGate={setMicGate}
          soundVolume={soundVolume}
          onSoundVolume={setSoundVolume}
          pttEnabled={pttEnabled}
          onPttEnabled={setPttEnabled}
          pttKey={pttKey}
          onPttKey={setPttKey}
          snapOn={snapOn}
          onSnapOn={setSnapOn}
          snapNeed={snapNeed}
          onSnapNeed={setSnapNeed}
          snow={isWinter() ? snow : null}
          onSnow={setSnow}
          kukiKey={kukiKey}
          onKukiKey={setKukiKey}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  )
}
