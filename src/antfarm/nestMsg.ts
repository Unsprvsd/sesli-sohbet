// Messages of the shared nest (lobby action 'nest'). The admin's browser runs the nest and sends:
// 'full' (the whole nest, to someone who asks) and 'delta' (what changed, a few times a second,
// only to people who are in the ant farm). `run` = one run of the admin's nest, `seq` counts its deltas.

import type { NestDelta, NestSave } from './nestSave'

export type NestMsg =
  | { t: 'ask' }
  // (any: plain data, checked in isNestMsg; the message type needs a JSON shape)
  | { t: 'full'; run: string; seq: number; nest: any }
  | { t: 'delta'; run: string; seq: number; d: any }
export type NestListener = (msg: NestMsg, fromUserId: string) => void

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const cells = (v: unknown) => Array.isArray(v) && v.length <= 200_000 && v.every((i) => Number.isInteger(i) && i >= 0)
const ants = (v: unknown) =>
  Array.isArray(v) && v.length <= 300 &&
  v.every((a: any) => a && num(a.x) && num(a.y) && Array.isArray(a.up) && num(a.up[0]) && num(a.up[1]) && num(a.grow) && typeof a.is === 'string' && a.is.length <= 20 && (a.id === undefined || num(a.id)))

export function isNest(n: any): n is NestSave {
  return (
    !!n && n.v === 1 && [n.w, n.h, n.cw].every((v) => num(v) && v > 0 && v < 10_000) && Number.isInteger(n.cols) && Number.isInteger(n.rows) &&
    n.cols > 1 && n.rows > 1 && n.cols * n.rows <= 1_000_000 && typeof n.open === 'string' && typeof n.water === 'string' && ants(n.ants) && !!n.tw && typeof n.tw === 'object'
  )
}
const isDelta = (d: any): d is NestDelta => !!d && cells(d.o) && cells(d.w) && ants(d.a) && (d.tw === undefined || (!!d.tw && typeof d.tw === 'object'))

export function isNestMsg(m: unknown): m is NestMsg {
  if (!m || typeof m !== 'object') return false
  const x = m as Record<string, any>
  if (x.t === 'ask') return true
  if (typeof x.run !== 'string' || x.run.length > 20 || !Number.isInteger(x.seq)) return false
  return x.t === 'full' ? isNest(x.nest) : x.t === 'delta' && isDelta(x.d)
}
