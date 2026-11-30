import type {
  FlagState,
  FlagTier,
  SignalDirection,
  SignalKind,
} from './signals'

export const DEFAULT_COOLDOWN_MS = 1000 * 60 * 30

/** Anti-flap floor for brand-new critical events (`liquidation` / `range-break`). */
export const DEFAULT_CRITICAL_FLOOR_MS = 1000 * 60 * 2

/** Longer floor for routine tier/family escalations to prevent 1-2m burst chaining. */
export const DEFAULT_ESCALATION_FLOOR_MS = 1000 * 60 * 10

/** Floor for substantiated direction flips so oscillations do not ping-pong. */
export const DEFAULT_FLIP_FLOOR_MS = 1000 * 60 * 10

/** Cap on in-cooldown escalations per symbol per cooldown window. */
export const DEFAULT_MAX_ESCALATIONS = 1

const CRITICAL_KINDS = new Set<SignalKind>(['liquidation', 'range-break'])
/** Signals representing a genuine directional price/forcing event (not subtle OI/ratio drift). */
const DIRECTIONAL_EVENT_KINDS = new Set<SignalKind>([
  'momentum',
  'breakout',
  'range-break',
  'liquidation',
  'rejection',
])

export interface AlertMemory {
  at: number
  /** Timestamp of the initial fresh alert that opened this cooldown window. */
  windowStartAt: number
  /** How many escalations have already broken through inside this window. */
  escalationCount: number
  tier: FlagTier
  familiesCount: number
  direction: SignalDirection
  hasDirectionalEvent: boolean
  criticalKinds: SignalKind[]
}

export function memoryOfFlag(
  flag: FlagState,
  at: number,
  previous?: AlertMemory,
  cooldownMs = DEFAULT_COOLDOWN_MS,
): AlertMemory {
  const sameWindow =
    previous !== undefined && at - previous.windowStartAt < cooldownMs
  const currentCritical = flag.reasons
    .map((reason) => reason.kind)
    .filter((kind) => CRITICAL_KINDS.has(kind))
  const criticalKinds = sameWindow
    ? [...new Set([...previous.criticalKinds, ...currentCritical])]
    : currentCritical

  return {
    at,
    windowStartAt: sameWindow ? previous.windowStartAt : at,
    escalationCount: sameWindow ? previous.escalationCount + 1 : 0,
    tier: flag.tier,
    familiesCount: flag.families.length,
    direction: flag.direction,
    hasDirectionalEvent: flag.reasons.some((reason) =>
      DIRECTIONAL_EVENT_KINDS.has(reason.kind),
    ),
    criticalKinds,
  }
}

/**
 * Decides whether a currently ringing flag should emit an alert.
 *
 * Inside the 30m per-symbol cooldown window, allows at most one genuine
 * escalation (brand-new liquidation/range-break after 2m, or tier/family
 * expansion / substantiated direction flip after 10m) so a single 2-minute
 * price burst cannot chain 2–3 redundant alerts at the spike apex.
 */
export function shouldEmitAlert(
  previous: AlertMemory | undefined,
  flag: FlagState,
  now: number,
  {
    wasFlagged,
    cooldownMs = DEFAULT_COOLDOWN_MS,
    criticalFloorMs = DEFAULT_CRITICAL_FLOOR_MS,
    escalationFloorMs = DEFAULT_ESCALATION_FLOOR_MS,
    flipFloorMs = DEFAULT_FLIP_FLOOR_MS,
    maxEscalations = DEFAULT_MAX_ESCALATIONS,
  }: {
    wasFlagged: boolean
    cooldownMs?: number
    criticalFloorMs?: number
    escalationFloorMs?: number
    flipFloorMs?: number
    maxEscalations?: number
  },
): boolean {
  if (!previous) return !wasFlagged

  const elapsed = now - previous.at
  if (now - previous.windowStartAt >= cooldownMs && elapsed >= cooldownMs) {
    return !wasFlagged
  }

  if (previous.escalationCount >= maxEscalations) return false

  const prevCritical = new Set(previous.criticalKinds)
  const newCriticalEvent =
    elapsed >= criticalFloorMs &&
    flag.reasons.some(
      (reason) =>
        CRITICAL_KINDS.has(reason.kind) && !prevCritical.has(reason.kind),
    )

  const tierUpgraded =
    elapsed >= escalationFloorMs &&
    previous.tier !== 'high' &&
    flag.tier === 'high'
  const familiesExpanded =
    elapsed >= escalationFloorMs &&
    flag.families.length > previous.familiesCount

  const currentHasDirectionalEvent = flag.reasons.some((reason) =>
    DIRECTIONAL_EVENT_KINDS.has(reason.kind),
  )
  const directionFlipped =
    elapsed >= flipFloorMs &&
    previous.hasDirectionalEvent &&
    currentHasDirectionalEvent &&
    previous.direction !== 'neutral' &&
    flag.direction !== 'neutral' &&
    previous.direction !== flag.direction

  return (
    newCriticalEvent || tierUpgraded || familiesExpanded || directionFlipped
  )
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
