import type { OkxKline } from '../types/okx'

import { sessionExceptions } from './sessionExceptions'
import { baselineOf, medianOf } from './signals'

export const minute = 60000
const btc = 'BTC-USDT-SWAP'
const storage = ['SNDK', 'MU', 'SKHYNIX'].map((s) => s + '-USDT-SWAP')
const majors = new Set([
  'BTC',
  'ETH',
  'SOL',
  'XRP',
  'HYPE',
  'WLD',
  'PUMP',
  'NEAR',
  'ZEC',
])

export type Reference = {
  weights?: number[]
  lookback?: number
  version?: 2
  ids: string[]
  mode: 'median' | 'beta' | 'mean' | 'ratio'
}

export type Override =
  string | { version: 2; ids: string[]; weights: number[]; lookback: number }

export function validOverride(id: string, raw: unknown): raw is Override {
  const valid = (x: unknown) =>
    typeof x === 'string' && x !== id && /^[A-Z0-9]+-USDT-SWAP$/.test(x)
  if (typeof raw === 'string') return valid(raw)
  const o = raw as Exclude<Override, string>
  return (
    o?.version === 2 &&
    Array.isArray(o.ids) &&
    o.ids.length > 0 &&
    o.ids.length <= 8 &&
    new Set(o.ids).size === o.ids.length &&
    o.ids.every(valid) &&
    Array.isArray(o.weights) &&
    o.weights.length === o.ids.length &&
    o.weights.every((x) => Number.isFinite(x) && x > 0 && x <= 10000) &&
    Number.isInteger(o.lookback) &&
    o.lookback >= 30 &&
    o.lookback <= 240
  )
}

export function referenceFor(
  id: string,
  ids: string[],
  manual: Record<string, Override>,
  categories: Map<string, string | undefined>,
): Reference | null {
  const custom = manual[id]
  if (validOverride(id, custom))
    return typeof custom === 'string'
      ? { ids: [custom], mode: 'beta' }
      : { ...custom, mode: custom.ids.length > 1 ? 'mean' : 'beta' }
  if (storage.includes(id))
    return { ids: storage.filter((x) => x !== id), mode: 'mean' }
  if (id === 'XAU-USDT-SWAP' || id === 'XAG-USDT-SWAP')
    return {
      ids: [id.startsWith('XAU-') ? 'XAG-USDT-SWAP' : 'XAU-USDT-SWAP'],
      mode: 'ratio',
    }
  const crypto = (x: string) =>
    categories.has(x) && categories.get(x)
      ? categories.get(x) === '1'
      : majors.has(x.split('-')[0])
  if (!crypto(id)) return null
  if (id !== btc) return { ids: [btc], mode: 'beta' }
  const peers = ids.filter((x) => x !== id && crypto(x)).sort()
  return peers.length >= 8 ? { ids: peers, mode: 'median' } : null
}
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length

export function referenceMove(ref: Reference, values: number[]) {
  if (
    !values.length ||
    values.length !== ref.ids.length ||
    !values.every(Number.isFinite)
  )
    return null
  if (ref.weights) {
    const w = ref.weights
    if (
      w.length !== values.length ||
      !w.every((x) => Number.isFinite(x) && x > 0)
    )
      return null
    return (
      values.reduce((a, v, i) => a + v * w[i], 0) / w.reduce((a, v) => a + v, 0)
    )
  }
  return ref.mode === 'median' ? medianOf(values) : mean(values)
}

export function returnsByTime(rows: OkxKline[], before: number) {
  const result = new Map<number, number>()
  const sorted = rows
    .filter((r) => r[8] === '1' && +r[0] + 5 * minute <= before)
    .sort((a, b) => +a[0] - +b[0])
  for (let i = 1; i < sorted.length; i++) {
    const a = sorted[i - 1],
      b = sorted[i]
    if (+b[0] - +a[0] === 5 * minute && +a[4] > 0 && +b[4] > 0)
      result.set(+b[0], (+b[4] / +a[4] - 1) * 100)
  }
  return result
}

export function fitReference(
  id: string,
  ref: Reference,
  series: Map<string, Map<number, number>>,
) {
  const x: number[] = [],
    y: number[] = []
  for (const [at, v] of [...(series.get(id) ?? [])].slice(
    -(ref.lookback ?? 97),
  )) {
    const bench = referenceMove(
      ref,
      ref.ids.map((i) => series.get(i)?.get(at) ?? NaN),
    )
    if (bench != null) {
      x.push(bench)
      y.push(v)
    }
  }
  if (x.length < 30) return null
  let beta = 1
  if (ref.mode === 'beta') {
    const mx = mean(x),
      my = mean(y)
    const cov = mean(x.map((a, i) => (a - mx) * (y[i] - my)))
    const vx = mean(x.map((a) => (a - mx) ** 2)),
      vy = mean(y.map((a) => (a - my) ** 2))
    if (!(vx > 0 && vy > 0 && cov / Math.sqrt(vx * vy) >= 0.3)) return null
    beta = cov / vx
  }
  const residual = (v: number, b: number) =>
    ref.mode === 'ratio' ? 100 * ((100 + v) / (100 + b) - 1) : v - beta * b
  const base = baselineOf(y.map((v, i) => residual(v, x[i])))
  if (!base?.sigma) return null
  return {
    beta,
    base,
    score: (own: number, bench: number) => {
      const excess = residual(own, bench),
        z = (excess - base.mean) / base.sigma
      return {
        excess,
        z,
        side:
          Math.abs(z) >= 3 && Math.abs(excess) >= 0.3 ? Math.sign(excess) : 0,
      }
    },
  }
}

export type Point = { at: number; price: number; oi: number; volume: number }

export type Kind =
  | 'relative'
  | 'build'
  | 'exit'
  | 'divergence'
  | 'absorb'
  | 'burst'
  | 'relapse'
  | 'accelerating'
  | 'fading'
  | 'reclaim'
  | 'coil'
  | 'release'
  | 'return'
  | 'session'

// Keep the unrounded inputs for display. Never infer a hit from the detail string.
export interface Reading {
  evidence?:
    | {
        type: 'session'
        volume: number
        width: number
        z?: number
        samples: number
      }
    | {
        type: 'position'
        oi: number
        move: number
        range: number
        oiLimit: number
        priceLimit: number
        volumeRatio?: number
      }
    | {
        type: 'absorb'
        net: number
        multiple: number
        move: number
        share: number
        impact: number
      }
    | { type: 'pace'; before: number; recent: number; minimum: number }
    | { type: 'level'; level: number; price: number }
    | { type: 'coil'; low: number; high: number; price: number; amount: number }
    | { type: 'relative'; excess: number; z: number; ratio: boolean }

  flowSide?: 'buy' | 'sell' | 'long' | 'short'
  origin?: number
  coilStart?: number
  coilVolume?: number
  coilOiPct?: number
  kind: Kind
  side: number
  detail: string
  window: number
}

export function positioning(
  rows: Point[],
  sigma5m?: number,
  oiSigma?: number,
): Reading[] {
  const last = rows[rows.length - 1]
  if (!last) return []
  const found = new Map<Kind, Reading>()
  for (const span of [15, 30, 60]) {
    const r = rows.filter((x) => x.at >= last.at - span * minute)
    const first = r[0]
    if (
      last.at - first.at < span * minute - 30000 ||
      r.some(
        (x, i) =>
          !(x.price > 0 && x.oi > 0) || (i > 0 && x.at - r[i - 1].at > 45000),
      )
    )
      continue
    const delta = r.slice(1).map((x, i) => ((x.oi - r[i].oi) / first.oi) * 100)
    const oi = 100 * (last.oi / first.oi - 1),
      move = 100 * (last.price / first.price - 1)
    const range =
      (100 *
        (Math.max(...r.map((x) => x.price)) -
          Math.min(...r.map((x) => x.price)))) /
      first.price
    const nonzero = delta.filter((x) => x !== 0)
    const oiLimit = Math.max(1, 2 * (oiSigma ?? 0) * Math.sqrt(span / 5))
    if (
      Math.abs(oi) < oiLimit ||
      nonzero.length < 6 ||
      nonzero.filter((x) => x * oi > 0).length < 0.65 * nonzero.length ||
      Math.max(...delta.map(Math.abs)) > Math.abs(oi) * 0.55
    )
      continue
    const detail =
      span + 'm · OI ' + oi.toFixed(2) + '% · Δ ' + move.toFixed(2) + '%'
    const half = Math.floor(r.length / 2)

    const scale =
      sigma5m && sigma5m > 0
        ? Math.min(4, Math.max(0.25, (sigma5m * Math.sqrt(span / 5)) / 0.6))
        : 1
    const add = (kind: Kind, priceLimit: number, volumeRatio?: number) =>
      found.set(kind, {
        kind,
        window: span,
        side: 0,
        detail,
        evidence: {
          type: 'position',
          oi,
          move,
          range,
          oiLimit,
          priceLimit,
          volumeRatio,
        },
      })
    if (oi > 0 && range <= 0.6 * scale) add('build', 0.6 * scale)
    if (oi < 0 && range <= 0.8 * scale) {
      const before = r.slice(0, half).reduce((n, x) => n + x.volume, 0)
      const after = r.slice(half).reduce((n, x) => n + x.volume, 0)
      if (after < before * 0.8) add('exit', 0.8 * scale, after / before)
    }
    if (oi < 0 && Math.abs(move) >= 0.6 * scale) add('divergence', 0.6 * scale)
  }
  return [...found.values()]
}

export interface Trade {
  ts: string
  px: string
  sz: string
  side: string
  tradeId: string
}

export type TradeBucket = {
  at: number
  buy: number
  sell: number
  first: number
  last: number
}

export function addTrade(bars: TradeBucket[], t: Trade, ctVal: number) {
  const px = +t.px,
    amount = px * +t.sz * ctVal,
    at = Math.floor(+t.ts / minute) * minute
  if (
    !(px > 0 && amount > 0 && Number.isFinite(amount) && at > 0) ||
    !['buy', 'sell'].includes(t.side)
  )
    return
  let b = bars[bars.length - 1]
  if (b && at < b.at) return
  if (!b || b.at !== at) {
    b = { at, buy: 0, sell: 0, first: px, last: px }
    bars.push(b)
    if (bars.length > 65) bars.shift()
  }
  if (t.side === 'buy') b.buy += amount
  else b.sell += amount
  b.last = px
}

export function absorption(bars: TradeBucket[], now: number): Reading | null {
  const closed = bars.filter((b) => b.at + minute <= now)
  const b = closed.pop()
  if (
    !b ||
    now - b.at >= 2 * minute ||
    closed.length < 20 ||
    closed.some((x, i) => b.at - x.at !== (closed.length - i) * minute)
  )
    return null
  const total = b.buy + b.sell,
    net = b.buy - b.sell
  const impact = (r: TradeBucket) =>
    Math.abs(r.last / r.first - 1) / Math.max(1, Math.abs(r.buy - r.sell))
  const displacement = Math.abs(b.last / b.first - 1)
  const normalMove = medianOf(closed.map((x) => Math.abs(x.last / x.first - 1)))
  if (!normalMove || displacement > normalMove || displacement > 0.005)
    return null
  const typical = medianOf(closed.map((r) => r.buy + r.sell)),
    normalImpact = medianOf(closed.map(impact))
  if (
    !typical ||
    !normalImpact ||
    total < 2 * typical ||
    Math.abs(net) / total < 0.4 ||
    impact(b) > normalImpact * 0.35
  )
    return null
  return {
    kind: 'absorb',
    evidence: {
      type: 'absorb',
      net,
      multiple: total / typical,
      move: 100 * (b.last / b.first - 1),
      share: (100 * Math.abs(net)) / total,
      impact: impact(b) / normalImpact,
    },
    flowSide: net > 0 ? 'buy' : 'sell',
    side: 0,
    window: 1,
    detail:
      '1m · Δ$ ' +
      Math.round(net) +
      ' · ' +
      (total / typical).toFixed(1) +
      '× · ' +
      (100 * (b.last / b.first - 1)).toFixed(2) +
      '%',
  }
}

const zones = new Map<string, Intl.DateTimeFormat>()

export function sessionOf(id: string, ts: number) {
  const kr = id.startsWith('SKHYNIX-')
  if (!kr && !/^(NVDA|SNDK|MU)-/.test(id)) return null
  const zone = kr ? 'Asia/Seoul' : 'America/New_York'
  if (!zones.has(zone))
    zones.set(
      zone,
      new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    )
  const parts = zones.get(zone)!.formatToParts(ts)
  const value = (k: string) => parts.find((p) => p.type === k)?.value ?? ''
  if (['Sat', 'Sun'].includes(value('weekday'))) return 'weekend'
  const date = value('year') + value('month') + value('day')
  if (date < '20240101' || date > '20281231') return 'unknown'
  const exception = sessionExceptions[kr ? 'XKRX' : 'XNYS'][date]
  if (exception?.length === 0) return 'holiday'
  const m = Number(value('hour')) * 60 + Number(value('minute')),
    open = exception?.[0] ?? (kr ? 540 : 570),
    close = exception?.[1] ?? (kr ? 930 : 960)
  return m < open || m >= close ? 'off' : m < open + 30 ? 'open' : 'regular'
}

// Use only completed 5m returns predating the observation, in both paths.
export function compareReference(
  id: string,
  ref: Reference,
  series: Map<string, Map<number, number>>,
  moves: Map<string, number>,
) {
  const current = moves.get(id),
    bench = referenceMove(
      ref,
      ref.ids.map((x) => moves.get(x) ?? NaN),
    )
  if (current == null || bench == null) return null
  const fit = fitReference(id, ref, series)
  return fit ? { ...fit.score(current, bench), beta: fit.beta } : null
}

export interface CoilTrack {
  at: number
  high: number
  low: number
  oi: number
  volume: number
  direction?: number
  brokenAt?: number
  returned?: number
  baselineVolume?: number
  baselineOi?: number
}

export function updateCoil(c: CoilTrack, point: Point): Reading {
  const delta = point.price > c.high ? 1 : point.price < c.low ? -1 : 0
  c.volume += point.volume
  if (delta && (!c.direction || c.returned != null || delta !== c.direction)) {
    c.returned = undefined
    c.direction = delta
    c.brokenAt = point.at
  } else if (c.direction && delta !== c.direction) c.returned ??= point.at
  return {
    origin: c.brokenAt ?? c.at,
    coilStart: c.at,
    evidence: {
      type: 'coil',
      low: c.low,
      high: c.high,
      price: point.price,
      amount: c.volume,
    },
    coilVolume: c.baselineVolume,
    coilOiPct: c.baselineOi ? 100 * (point.oi / c.baselineOi - 1) : undefined,
    kind: c.returned ? 'return' : c.direction ? 'release' : 'coil',
    window: Math.floor((point.at - c.at) / minute),
    side: c.returned ? 0 : (c.direction ?? 0),
    detail:
      c.low +
      '–' +
      c.high +
      ' · 2h $' +
      (c.baselineVolume == null ? '—' : Math.round(c.baselineVolume)) +
      ' · OI ' +
      (c.baselineOi
        ? (100 * (point.oi / c.baselineOi - 1)).toFixed(2) + '%'
        : '—') +
      ' · Δ$' +
      Math.round(c.volume),
  }
}

export function sessionReading(
  bars: OkxKline[],
  basis: number | undefined,
  bases: number[],
): Reading | null {
  const [latest, ...prior] = bars
  if (!latest || prior.length < 20) return null
  const range = (r: OkxKline) => (+r[2] - +r[3]) / +r[4]
  const v = medianOf(prior.map((r) => +r[7])),
    d = medianOf(prior.map(range))
  if (!v || !d) return null
  const volume = +latest[7] / v,
    width = range(latest) / d
  const base = baselineOf(bases)
  const z =
    base?.sigma && basis != null ? (basis - base.mean) / base.sigma : undefined
  if (volume < 3 && width < 3 && Math.abs(z ?? 0) < 3) return null
  return {
    kind: 'session',
    evidence: { type: 'session', volume, width, z, samples: prior.length },
    side: 0,
    window: 15,
    detail:
      'Vol ' +
      volume.toFixed(1) +
      '× · Δ ' +
      width.toFixed(1) +
      '× · ' +
      (z != null ? z.toFixed(1) + 'σ' : '—'),
  }
}

export interface ModelPair {
  oldSide: number | null
  newSide: number | null
  ref: Reference
  beta: number
  z?: number
  excess?: number
  oldExcess?: number
  oldBeta?: number
  oldPeers?: string[]
  sessions?: string[]
  daily?: number
  oldDaily?: number
}

export function comparisonOf(old: number | null, next: number | null) {
  if (next == null) return 'missing'
  if (old == null) return 'unavailable'
  if (old && next) return old === next ? 'both' : 'conflict'
  return old ? 'old' : next ? 'new' : 'neither'
}

export function aligned(
  ids: string[],
  times: Map<string, number>,
  tolerance = 5000,
) {
  const stamps = ids.map((id) => times.get(id) ?? NaN)
  return Math.max(...stamps) - Math.min(...stamps) <= tolerance
}

export function benchmarkOutcome(
  pair: ModelPair,
  entry: number[],
  exit: number[],
  own: number,
) {
  const returns = exit.map((p, i) =>
    p > 0 && entry[i] > 0 ? 100 * (p / entry[i] - 1) : NaN,
  )
  const benchmark = referenceMove(pair.ref, returns)
  if (benchmark == null) return
  const excess = own - pair.beta * benchmark
  const ratio = 100 * ((100 + own) / (100 + benchmark) - 1)
  return {
    benchmark,
    excess,
    ratio,
    relative: pair.ref.mode === 'ratio' ? ratio : excess,
  }
}

// Match the joint trading state of all legs, including the US/Korea time difference.
const sessionKeys = new Map<number, string>()

export function sessionSignature(ids: string[], ts: number) {
  return ids
    .map((x) => {
      if (!/^(MU|SNDK|NVDA|SKHYNIX)-/.test(x)) return 'continuous'
      const key = Math.floor(ts / minute) * 2 + Number(x.startsWith('SKHYNIX-'))
      if (sessionKeys.size > 40000) sessionKeys.clear()
      if (!sessionKeys.has(key))
        sessionKeys.set(key, sessionOf(x, ts) ?? 'unknown')
      return sessionKeys.get(key)
    })
    .join('/')
}

export function matchSessions(
  id: string,
  ref: Reference,
  series: Map<string, Map<number, number>>,
  at: number,
) {
  const ids = [id, ...ref.ids]
  const signature = sessionSignature(ids, at)
  if (signature.includes('unknown'))
    return new Map<string, Map<number, number>>()
  if (!ids.some((x) => sessionOf(x, at))) return series
  const result = new Map(series)
  const matches: [number, number][] = []
  for (const item of [...(series.get(id) ?? [])].reverse()) {
    if (sessionSignature(ids, item[0]) === signature) matches.push(item)
    if (matches.length >= (ref.lookback ?? 97)) break
  }
  matches.reverse()
  result.set(id, new Map(matches))
  return result
}
