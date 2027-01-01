import { useEffect, useRef, useState } from 'react'
import { Birds, Sprout } from './Bits'
import { MAX_FISH_NAME, type FishKind } from '../aquarium/tank'
import { cleanName } from '../server'

/** rival = a second queen: her ants are the enemies of the first colony */
type AntItem = { price: number; whyNot: string; buy: () => void; rival?: boolean }

type Props = {
  /** my points (caught gulls / spiders / butterflies) */
  points: number
  flockCost: number
  /** buy a seagull flock (flies over everyone's screen, everybody can catch the gulls) */
  onFlock: () => void
  /** I have a kuki: crack the whip */
  onLash?: () => void
  /** I am a kuki: bark, it earns `pay` points, or (pay 0) cuts my time by `cut` seconds; `no` = why not now, `wait` = ms until the next one */
  bark?: { go: () => void; no: string; wait: number; pay: number; cut: number }
  /** a seed for the shared tree on the main screen: taken in hand, paid when it is planted */
  seed: { price: number; whyNot: string; pick: () => void }
  /** set while I am in the ant farm: the panel then sells a queen, food and a boost */
  antfarm?: {
    queen: AntItem
    food: AntItem
    boost: AntItem
  }
  /** set while I am in the aquarium: the panel then sells fish instead */
  aquarium?: {
    /** price of the next fish */
    price: number
    /** why buying is not possible right now ('' = it is possible) */
    whyNot: string
    buy: (kind: FishKind, name: string) => Promise<{ ok: true } | { ok: false; reason: string }>
    /** a new tank look: pay once, then new / keep above the fish list */
    look: {
      price: number
      whyNot: string
      buy: () => void
    }
    /** food in hand (1 point per drop) */
    feed: {
      whyNot: string
      /** take food in hand (the panel closes) */
      pick: () => void
    }
  }
}

const AQUARIUM_ITEMS: { kind: FishKind; label: string }[] = [
  { kind: 'rainbow', label: 'rainbowfish' },
  { kind: 'angel', label: 'angelfish' },
  { kind: 'clown', label: 'clownfish' },
  { kind: 'tang', label: 'blue tang' },
  { kind: 'betta', label: 'betta' },
]

/**
 * Points shop: "$ spend" button at the bottom of the online list (bottom right).
 * Click -> a small panel opens above it with what points can buy.
 * ("shut" is not here: it is in the volume popup of a voice room.)
 */
export default function Shop(p: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Close when clicking outside or pressing Esc.
  useEffect(() => {
    if (!open) return
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const aq = p.aquarium
  const af = p.antfarm
  const [kind, setKind] = useState<FishKind | null>(null)
  const [name, setName] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')

  const cancelBuy = () => {
    setKind(null)
    setName('')
    setError('')
  }

  const submit = async () => {
    if (!aq || !kind || waiting) return
    const clean = cleanName(name, MAX_FISH_NAME)
    if (!clean) return
    setWaiting(true)
    setError('')
    const r = await aq.buy(kind, clean)
    setWaiting(false)
    if (r.ok) {
      cancelBuy()
      setOpen(false)
    } else {
      setError(r.reason)
    }
  }

  const poor = p.points < p.flockCost
  /** only for a master (src/useKuki.ts); the panel stays open: once more */
  const bark = p.bark && (
    <button className="shop-item" onClick={p.bark.go} disabled={!!p.bark.no} title={p.bark.no || `bark: everyone hears it, ${p.bark.pay ? `and you get ${p.bark.pay} points` : `and you are free ${p.bark.cut} seconds sooner (right after your master's whip: 5 points instead)`}`}>
      <span>bark</span>
      <span className="cost">{p.bark.wait > 0 ? `${Math.ceil(p.bark.wait / 1000)}s` : p.bark.pay ? `+${p.bark.pay} ~v~` : `-${p.bark.cut}s`}</span>
    </button>
  )
  const lash = p.onLash && (
    <button className="shop-item" onClick={p.onLash} title="lash: everyone hears your whip">
      <span>lash</span>
      <span className="cost">~v~ 0</span>
    </button>
  )
  return (
    <div className="shop" ref={ref}>
      {open && aq && (
        <div className="shop-popup" role="dialog" aria-label="Spend points">
          <div className="shop-head">
            <span>aquarium</span>
            <b>~v~ {p.points}</b>
          </div>
          {lash}
          {bark}
          <button
            className="shop-item"
            disabled={!!aq.feed.whyNot || waiting}
            aria-label="feed"
            title={aq.feed.whyNot || 'feed: take food in hand, click in the tank to drop it'}
            onClick={() => {
              aq.feed.pick()
              cancelBuy()
              setOpen(false)
            }}
          >
            <span>feed</span>
            <span className="cost">~v~ 1</span>
          </button>
          <button
            className="shop-item"
            disabled={!!aq.look.whyNot || waiting}
            aria-label="new tank"
            title={aq.look.whyNot || 'a new look for the tank: then press new (as often as you like) and keep above the fish list'}
            onClick={() => {
              aq.look.buy()
              cancelBuy()
              setOpen(false)
            }}
          >
            <span>new tank</span>
            <span className="cost">~v~ {aq.look.price}</span>
          </button>
          {AQUARIUM_ITEMS.map((it) => (
            <button
              key={it.kind}
              className={`shop-item ${kind === it.kind ? 'picked' : ''}`}
              disabled={!!aq.whyNot || waiting}
              aria-label={it.label}
              title={aq.whyNot || `buy a ${it.label}`}
              onClick={() => {
                setKind(it.kind)
                setError('')
              }}
            >
              <span>{it.label}</span>
              <span className="cost">~v~ {aq.price}</span>
            </button>
          ))}
          {kind && (
            <form
              className="shop-buy"
              onSubmit={(e) => {
                e.preventDefault()
                void submit()
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  cancelBuy()
                }
              }}
            >
              <input
                autoFocus
                value={name}
                maxLength={MAX_FISH_NAME}
                placeholder="name"
                disabled={waiting}
                onChange={(e) => setName(e.target.value)}
              />
              <button type="submit" disabled={waiting || !cleanName(name, MAX_FISH_NAME) || !!aq.whyNot}>
                buy
              </button>
              <button type="button" onClick={cancelBuy} disabled={waiting}>
                cancel
              </button>
            </form>
          )}
          {waiting && <div className="shop-note">waiting for the admin…</div>}
          {!waiting && error && <div className="shop-note">{error}</div>}
        </div>
      )}
      {open && af && (
        <div className="shop-popup" role="dialog" aria-label="Spend points">
          <div className="shop-head">
            <span>ant farm</span>
            <b>~v~ {p.points}</b>
          </div>
          {lash}
          {bark}
          {(
            [
              af.queen.rival
                ? ['enemy queen', af.queen, 'a second queen: she comes in at the other end and founds a RED colony. The two colonies are enemies and fight when they meet']
                : ['queen', af.queen, 'a queen: she comes in at the surface with one egg; workers come out one by one and dig the nest'],
              ['food', af.food, 'food: a pile appears at a random spot above the ground'],
              ['boost', af.boost, 'boost: everything in the nest runs 2x faster for 30 seconds'],
            ] as [string, AntItem, string][]
          ).map(([label, it, tip]) => (
            <button
              key={label}
              className="shop-item"
              disabled={!!it.whyNot}
              aria-label={label}
              title={it.whyNot || tip}
              onClick={() => {
                it.buy()
                if (it === af.queen) setOpen(false)
              }}
            >
              <span>{label}</span>
              <span className="cost">~v~ {it.price}</span>
            </button>
          ))}
        </div>
      )}
      {open && !aq && !af && (
        <div className="shop-popup" role="dialog" aria-label="Spend points">
          <div className="shop-head">
            <span>spend</span>
            <b>~v~ {p.points}</b>
          </div>
          {lash}
          {bark}
          <button
            className="shop-item"
            disabled={poor}
            aria-label="seagull flock"
            title={
              poor
                ? `seagull flock: you need ${p.flockCost} points (you have ${p.points})`
                : 'seagull flock: 6–10 gulls fly over everyone\'s screen, catch them: 1 point each'
            }
            onClick={() => {
              p.onFlock()
              setOpen(false)
            }}
          >
            <Birds />
            <span className="cost">~v~ {p.flockCost}</span>
          </button>
          <button
            className="shop-item"
            disabled={!!p.seed.whyNot}
            aria-label="tree seed"
            title={p.seed.whyNot || 'tree seed: click in the middle to plant it. It grows for everyone and gives fruit; when it shines, cut it at its foot'}
            onClick={() => {
              p.seed.pick()
              setOpen(false)
            }}
          >
            <Sprout />
            <span className="cost">~v~ {p.seed.price}</span>
          </button>
        </div>
      )}
      <button
        className={`shop-btn ${open ? 'open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span>$ spend</span>
        <span className="cost">~v~ {p.points}</span>
      </button>
    </div>
  )
}
