// ANT COMBAT — the fight rules, no drawing and no walking (those belong to whoever uses it: the studio
// arena now, the real nest later). Pure TypeScript: positions go in, bites and deaths come out.
//
// How a fight goes (see vault/Research/Ant farm/Combat brainstorm):
//   1. An ant that SEES the bug (within `sight`) is alerted and sends an alarm; every calm ant within
//      `alarmRadius` of it is alerted a moment later (the alarm travels at `alarmSpeed`).
//   2. Alerted ants go to a spot around the bug (`clinchSpot`, each ant its own side) and bite it.
//   3. Everyone bites on a cooldown. The bug bites the nearest ant in reach. hp <= 0 = dead (stays as a corpse).
//   4. Hurt ants (hp below `fleeAt` of their max) run away from the bug.
// All distances are in ANT BODY LENGTHS (`unit` px) so the same numbers work at any zoom.
//
// Settings: COMBAT below (the studio shows them in the "ant fight" scene, values saved in
// src/ascii/final.json under that scene: keys "combat.<name>").

export const COMBAT = {
  // ---- ants ----
  antHp: 3,
  antBite: 0.5, // damage of one bite
  antCooldown: 1.2, // seconds between bites
  antReach: 0.9, // how far from the bug's body an ant can bite (body lengths)
  fleeAt: 0.3, // a hurt ant runs when its hp is below this part of its maximum (0 = never)
  // ---- the beetle ----
  bugHp: 18,
  bugBite: 2,
  bugCooldown: 1.5,
  bugReach: 0.7, // (from its own body edge)
  // ---- alarm ----
  sight: 5, // an ant sees the bug this far (body lengths)
  alarmRadius: 14, // an alarm reaches calm ants this far
  alarmSpeed: 16, // body lengths / s: the alarm travels (a far ant reacts later)
  alertTime: 12, // seconds an ant stays alerted after it last saw the bug
  // ---- feel ----
  biteSpread: 0.3, // random damage +-
}

export type Team = 'ant' | 'bug'

export type Fighter = {
  id: number
  team: Team
  x: number
  y: number
  /** body radius in px (where the bug's body ends: ants bite from there) */
  r: number
  hp: number
  maxHp: number
  alive: boolean
  /** seconds until it may bite again */
  cd: number
  /** ants: seconds of "alerted" left (0 = calm); alertIn = alarm arrives in this many s (-1 = none on its way) */
  alert: number
  alertIn: number
  /** shows red for a moment after a bite (draws fade it) */
  hurt: number
  /** ants: where around the bug it stands (radians, its own side) */
  slot: number
  /** ants: running away */
  fleeing: boolean
  /** has bitten / been bitten lately: the body does a chomp (0..1, fades) */
  chomp: number
  /** war between colonies: which colony this ant belongs to (0 / 1; ant vs bug fights ignore it) */
  colony: number
}

export type FightEvent =
  | { kind: 'bite'; from: number; to: number; dmg: number; x: number; y: number }
  | { kind: 'die'; id: number; x: number; y: number }
  | { kind: 'alarm'; id: number; x: number; y: number }

export const makeFighter = (id: number, team: Team, x: number, y: number, r: number, hp: number): Fighter => ({
  id, team, x, y, r, hp, maxHp: hp, alive: true, cd: Math.random() * 0.6, alert: 0, alertIn: -1, hurt: 0,
  slot: Math.random() * Math.PI * 2, fleeing: false, chomp: 0, colony: 0,
})

const dist = (a: Fighter, b: Fighter) => Math.hypot(a.x - b.x, a.y - b.y)

/** the spot an alerted ant walks to: on its own side of the bug, just outside the body */
export function clinchSpot(ant: Fighter, bug: Fighter, unit: number, C: typeof COMBAT = COMBAT): [number, number] {
  const d = bug.r + C.antReach * unit * 0.45
  return [bug.x + Math.cos(ant.slot) * d, bug.y + Math.sin(ant.slot) * d]
}

/** a spot far from the bug (a hurt ant runs there) */
export function fleeSpot(ant: Fighter, bug: Fighter, unit: number): [number, number] {
  const a = Math.atan2(ant.y - bug.y, ant.x - bug.x)
  return [ant.x + Math.cos(a) * unit * 6, ant.y + Math.sin(a) * unit * 6]
}

/** one tick of the fight. `unit` = one ant body length in px. Returns what happened. */
export function stepCombat(fs: Fighter[], dt: number, unit: number, rand: () => number = Math.random, C: typeof COMBAT = COMBAT): FightEvent[] {
  const ev: FightEvent[] = []
  const bugs = fs.filter((f) => f.team === 'bug' && f.alive)
  const ants = fs.filter((f) => f.team === 'ant' && f.alive)
  for (const f of fs) {
    f.cd = Math.max(0, f.cd - dt)
    f.hurt = Math.max(0, f.hurt - dt * 3)
    f.chomp = Math.max(0, f.chomp - dt * 2.5)
  }
  const nearestBug = (a: Fighter) => {
    let best: Fighter | null = null, bd = Infinity
    for (const b of bugs) { const d = dist(a, b); if (d < bd) { bd = d; best = b } }
    return best
  }

  // ---- alarm: seeing the bug, hearing the alarm, calming down
  const alert = (a: Fighter) => {
    if (a.alert <= 0) ev.push({ kind: 'alarm', id: a.id, x: a.x, y: a.y })
    a.alert = C.alertTime
    a.alertIn = -1
    // tell the calm ants around: they react after the alarm has travelled to them
    for (const o of ants) {
      if (o === a || o.alert > 0) continue
      const d = dist(a, o)
      if (d > C.alarmRadius * unit) continue
      const t = d / Math.max(0.1, C.alarmSpeed * unit)
      if (o.alertIn < 0 || t < o.alertIn) o.alertIn = t
    }
  }
  for (const a of ants) {
    const b = nearestBug(a)
    if (!b) { a.alert = Math.max(0, a.alert - dt * 4); a.fleeing = false; continue }
    const d = dist(a, b) - b.r
    if (d < C.sight * unit) {
      if (a.alert <= 0 || a.alert < C.alertTime * 0.5) alert(a)
      else a.alert = C.alertTime
    }
    if (a.alertIn >= 0) {
      a.alertIn -= dt
      if (a.alertIn < 0 && a.alert <= 0) alert(a)
      else if (a.alertIn < 0) a.alertIn = -1
    }
    if (a.alert > 0 && d >= C.sight * unit) a.alert = Math.max(0, a.alert - dt)
    a.fleeing = C.fleeAt > 0 && a.hp < a.maxHp * C.fleeAt && a.alert > 0 // (only while the alarm lasts: a calm hurt ant goes home)
  }

  // ---- bites
  const hit = (from: Fighter, to: Fighter, dmg: number) => {
    const real = dmg * (1 + (rand() * 2 - 1) * C.biteSpread)
    to.hp -= real
    to.hurt = 1
    from.chomp = 1
    to.chomp = Math.max(to.chomp, 0.5)
    ev.push({ kind: 'bite', from: from.id, to: to.id, dmg: real, x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 })
    if (to.hp <= 0 && to.alive) {
      to.alive = false
      to.hp = 0
      ev.push({ kind: 'die', id: to.id, x: to.x, y: to.y })
    }
  }
  for (const a of ants) {
    if (!a.alive || a.fleeing || a.alert <= 0 || a.cd > 0) continue
    const b = nearestBug(a)
    if (!b) continue
    if (dist(a, b) - b.r <= C.antReach * unit) {
      hit(a, b, C.antBite)
      a.cd = C.antCooldown * (0.85 + rand() * 0.3)
    }
  }
  for (const b of bugs) {
    if (!b.alive || b.cd > 0) continue
    let best: Fighter | null = null, bd = Infinity
    for (const a of ants) {
      if (!a.alive) continue
      const d = dist(a, b) - b.r
      if (d < bd) { bd = d; best = a }
    }
    if (best && bd <= C.bugReach * unit) {
      hit(b, best, C.bugBite)
      b.cd = C.bugCooldown * (0.9 + rand() * 0.2)
    }
  }
  return ev
}

/** is any ant in the bug's reach right now (the bug stops to fight instead of walking on) */
export function bugBusy(bug: Fighter, fs: Fighter[], unit: number, C: typeof COMBAT = COMBAT): Fighter | null {
  let best: Fighter | null = null, bd = Infinity
  for (const a of fs) {
    if (a.team !== 'ant' || !a.alive) continue
    const d = dist(a, bug) - bug.r
    if (d < C.bugReach * unit * 1.4 && d < bd) { bd = d; best = a }
  }
  return best
}

// ------------------------------------------------------------------------------------------------
// WAR: two colonies, ant against ant. The same rules, but both sides are ants: everybody has enemies
// (the other colony) and an alarm only spreads inside its own colony.

/** may ant a see enemy b at all (the nest: not through the soil)? Left out = always */
export type Sees = (a: Fighter, b: Fighter) => boolean
/** the nearest living ant of another colony (null = none) */
export function nearestEnemy(a: Fighter, fs: Fighter[], sees?: Sees): Fighter | null {
  let best: Fighter | null = null, bd = Infinity
  for (const o of fs) {
    if (!o.alive || o.colony === a.colony) continue
    const d = dist(a, o)
    if (d < bd && (!sees || sees(a, o))) { bd = d; best = o }
  }
  return best
}

/** one tick of a war. `C` = the rules to use (a war scene keeps its own copy of COMBAT). */
export function stepWar(fs: Fighter[], dt: number, unit: number, C: typeof COMBAT = COMBAT, rand: () => number = Math.random, sees?: Sees): FightEvent[] {
  const ev: FightEvent[] = []
  const ants = fs.filter((f) => f.alive)
  const colonies = new Set(ants.map((f) => f.colony)).size
  for (const f of fs) {
    f.cd = Math.max(0, f.cd - dt)
    f.hurt = Math.max(0, f.hurt - dt * 3)
    f.chomp = Math.max(0, f.chomp - dt * 2.5)
  }
  const alert = (a: Fighter) => {
    if (a.alert <= 0) ev.push({ kind: 'alarm', id: a.id, x: a.x, y: a.y })
    a.alert = C.alertTime
    a.alertIn = -1
    for (const o of ants) {
      if (o === a || o.colony !== a.colony || o.alert > 0) continue
      const d = dist(a, o)
      if (d > C.alarmRadius * unit) continue
      const t = d / Math.max(0.1, C.alarmSpeed * unit)
      if (o.alertIn < 0 || t < o.alertIn) o.alertIn = t
    }
  }
  for (const a of ants) {
    if (colonies < 2) { a.alert = Math.max(0, a.alert - dt * 4); a.fleeing = false; continue }
    const e = nearestEnemy(a, ants, sees)
    const d = e ? dist(a, e) : Infinity // (nobody in sight: it may still have heard the alarm)
    if (d < C.sight * unit) {
      if (a.alert <= 0 || a.alert < C.alertTime * 0.5) alert(a)
      else a.alert = C.alertTime
    }
    if (a.alertIn >= 0) {
      a.alertIn -= dt
      if (a.alertIn < 0 && a.alert <= 0) alert(a)
      else if (a.alertIn < 0) a.alertIn = -1
    }
    if (a.alert > 0 && d >= C.sight * unit) a.alert = Math.max(0, a.alert - dt)
    a.fleeing = C.fleeAt > 0 && a.hp < a.maxHp * C.fleeAt && a.alert > 0 // (only while the alarm lasts: a calm hurt ant goes home)
  }
  for (const a of ants) {
    if (!a.alive || a.fleeing || a.alert <= 0 || a.cd > 0) continue
    const e = nearestEnemy(a, ants, sees)
    if (!e || dist(a, e) > C.antReach * unit) continue
    const dmg = C.antBite * (1 + (rand() * 2 - 1) * C.biteSpread)
    e.hp -= dmg
    e.hurt = 1
    a.chomp = 1
    e.chomp = Math.max(e.chomp, 0.5)
    // a bitten ant raises the alarm too (it knows now)
    if (e.alert <= 0) alert(e)
    ev.push({ kind: 'bite', from: a.id, to: e.id, dmg, x: (a.x + e.x) / 2, y: (a.y + e.y) / 2 })
    a.cd = C.antCooldown * (0.85 + rand() * 0.3)
    if (e.hp <= 0 && e.alive) {
      e.alive = false
      e.hp = 0
      ev.push({ kind: 'die', id: e.id, x: e.x, y: e.y })
    }
  }
  return ev
}
