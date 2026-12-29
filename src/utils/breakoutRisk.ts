import type { DailyStats } from './klineStats'

export type Side = 'up' | 'down'

export interface Boundary {
  level: number
  side: Side
  window: '24h' | '7d' | '30d'
}

export interface Risk extends Boundary {
  tolerance: number
  state: 'watch' | 'holding' | 'testing' | 'unknown' | 'failed' | 'expired'
  failedAt?: number
  noticeAttempts?: number
  recoveredAt?: number
  invalidSince?: number
}

export interface RiskClock {
  last: number
  since?: number
  held?: number
}

export const CONFIRM_MS = 60000

export const TRACK_MS = 30 * 60000

export const GAP_MS = 15000
type Price = { ts: number; high: number; low: number; last: number }

export function crossed(
  prev: Price | undefined,
  next: Price,
): Boundary | undefined {
  if (!prev || next.ts <= prev.ts || next.ts - prev.ts > GAP_MS) return
  if (
    prev.high > 0 &&
    next.last > prev.high &&
    next.high >= next.last &&
    prev.last <= prev.high
  )
    return { level: prev.high, side: 'up', window: '24h' }
  if (
    prev.low > 0 &&
    next.last < prev.low &&
    next.low <= next.last &&
    prev.last >= prev.low
  )
    return { level: prev.low, side: 'down', window: '24h' }
}

export function structuralBoundary(
  last: number,
  d: DailyStats | null | undefined,
): Boundary | undefined {
  if (!d || !(last > 0)) return
  for (const [window, high, low] of [
    ['30d', d.high30d, d.low30d],
    ['7d', d.high7d, d.low7d],
  ] as const) {
    if (last >= high) return { level: high, side: 'up', window }
    if (last <= low) return { level: low, side: 'down', window }
  }
}

export function startRisk(
  b: Boundary,
  sigmaPct: number,
  tick: number,
): Risk | undefined {
  if (!(
    sigmaPct > 0 &&
    Number.isFinite(sigmaPct) &&
    b.level > 0 &&
    Number.isFinite(tick) &&
    tick > 0
  ))
    return
  // Initial calibration: half a 5m standard deviation, at least two ticks.
  return {
    ...b,
    tolerance: Math.max(tick * 2, (b.level * sigmaPct) / 200),
    state: 'watch',
  }
}

export function advanceRisk(
  r: Risk,
  c: RiskClock,
  price: number,
  ts: number,
  started: number,
): Risk {
  if (r.state === 'failed') {
    if (
      !r.recoveredAt &&
      r.failedAt &&
      ts > r.failedAt &&
      ts - started < TRACK_MS &&
      price > 0 &&
      (price - r.level) * (r.side === 'up' ? 1 : -1) > r.tolerance
    )
      return { ...r, recoveredAt: ts }
    return r
  }
  if (r.state === 'expired' || ts <= c.last || ts < started) return r
  if (ts - started >= TRACK_MS) return { ...r, state: 'expired' }
  if (ts - c.last > GAP_MS || !(price > 0)) {
    c.since = c.held = undefined
    c.last = ts
    return r.state === 'unknown' ? r : { ...r, state: 'unknown' }
  }
  c.last = ts
  const distance = (price - r.level) * (r.side === 'up' ? 1 : -1)
  if (distance < -r.tolerance) {
    c.held = undefined
    c.since ??= ts
    if (ts - c.since >= CONFIRM_MS)
      return { ...r, state: 'failed', failedAt: ts, invalidSince: c.since }
    return r.state === 'testing' ? r : { ...r, state: 'testing' }
  }
  c.since = undefined
  if (distance > r.tolerance) c.held ??= ts
  else c.held = undefined
  const state =
    c.held !== undefined && ts - c.held >= CONFIRM_MS ? 'holding' : 'watch'
  return state === r.state ? r : { ...r, state }
}
