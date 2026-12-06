import type { FlagState, FlagTier, SignalDirection } from './signals'

export const DEFAULT_COOLDOWN_MS = 1000 * 60 * 30

export interface AlertMemory {
  at: number
  tier: FlagTier
  familiesCount: number
  direction: SignalDirection
}

export function memoryOfFlag(flag: FlagState, at: number): AlertMemory {
  return {
    at,
    tier: flag.tier,
    familiesCount: flag.families.length,
    direction: flag.direction,
  }
}

/**
 * Decides whether a currently ringing flag should emit an alert.
 *
 * Enforces a hard 30m per-symbol cooldown with no in-cooldown escalations:
 * live telemetry across both flat and trending markets showed that even
 * brand-new `range-break` alerts firing inside a symbol's 30m cooldown
 * consistently underperform fresh alerts on both long and short sides.
 */
export function shouldEmitAlert(
  previous: AlertMemory | undefined,
  _flag: FlagState,
  now: number,
  {
    wasFlagged,
    cooldownMs = DEFAULT_COOLDOWN_MS,
  }: {
    wasFlagged: boolean
    cooldownMs?: number
  },
): boolean {
  if (!previous) return !wasFlagged
  return now - previous.at >= cooldownMs && !wasFlagged
}

export interface AlertOutcomes {
  /** Percent price change measured ~5 minutes after the alert fired. */
  m5?: number
  /** Percent price change measured ~15 minutes after the alert fired. */
  m15?: number
  /** Percent price change measured ~1 hour after the alert fired. */
  h1?: number
}

export interface TrackableAlert {
  id: string
  instId: string
  at: number
  direction?: SignalDirection
  triggerPrice?: number
  outcomes?: AlertOutcomes
}

const OUTCOME_HORIZONS: Array<{
  key: keyof AlertOutcomes
  delayMs: number
  maxAgeMs: number
}> = [
  { key: 'm5', delayMs: 5 * 60 * 1000, maxAgeMs: 12 * 60 * 1000 },
  { key: 'm15', delayMs: 15 * 60 * 1000, maxAgeMs: 30 * 60 * 1000 },
  { key: 'h1', delayMs: 60 * 60 * 1000, maxAgeMs: 95 * 60 * 1000 },
]

/**
 * Computes any newly matured 5m / 15m / 1h realized returns for recent alerts.
 * Bounded by `maxAgeMs` per horizon so reopening a tab hours later does not
 * stamp a stale multi-hour move as a 5-minute outcome.
 */
export function evaluateAlertOutcomes(
  alerts: TrackableAlert[],
  getPrice: (instId: string) => number | null | undefined,
  now = Date.now(),
): Record<string, AlertOutcomes> {
  const updates: Record<string, AlertOutcomes> = {}

  for (const alert of alerts) {
    if (!alert.triggerPrice || !(alert.triggerPrice > 0)) continue
    const age = now - alert.at
    if (age < OUTCOME_HORIZONS[0].delayMs) continue

    const live = getPrice(alert.instId)
    if (!live || !(live > 0)) continue

    let next: AlertOutcomes | null = null
    for (const horizon of OUTCOME_HORIZONS) {
      if (alert.outcomes?.[horizon.key] !== undefined) continue
      if (age < horizon.delayMs || age > horizon.maxAgeMs) continue
      const move = ((live - alert.triggerPrice) / alert.triggerPrice) * 100
      if (!Number.isFinite(move)) continue
      next = {
        ...(next ?? alert.outcomes),
        [horizon.key]: Number(move.toFixed(2)),
      }
    }

    if (next) updates[alert.id] = next
  }

  return updates
}

export interface OutcomeSummary {
  count: number
  /** Percentage (0-100) of directional alerts that continued in their direction at 15m. */
  hitRate: number
  /** Mean directional return at 15m, in percent (+ means follow-through). */
  avgDirectionalMove: number
}

const MIN_SUMMARY_SAMPLE = 3

/**
 * Summarises realized 15m directional follow-through across tracked alerts so
 * the user can see live signal effectiveness directly in the alert drawer.
 */
export function summarizeAlertOutcomes(
  alerts: TrackableAlert[],
): OutcomeSummary | null {
  const samples: number[] = []
  for (const alert of alerts) {
    const move = alert.outcomes?.m15
    if (move === undefined || !Number.isFinite(move)) continue
    if (!alert.direction || alert.direction === 'neutral') continue
    samples.push(alert.direction === 'down' ? -move : move)
  }

  if (samples.length < MIN_SUMMARY_SAMPLE) return null

  const hits = samples.filter((value) => value > 0).length
  const avg = samples.reduce((sum, value) => sum + value, 0) / samples.length
  return {
    count: samples.length,
    hitRate: Math.round((hits / samples.length) * 100),
    avgDirectionalMove: avg,
  }
}
