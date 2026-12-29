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

/** Rolling window inside which synchronized multi-symbol alerts form a macro burst. */
export const MACRO_BURST_WINDOW_MS = 1000 * 60 * 3

/**
 * Minimum distinct same-direction symbols firing inside `MACRO_BURST_WINDOW_MS`
 * before they are treated as a board-wide macro burst rather than independent
 * single-symbol anomalies. Scales gently from 3 on compact boards to 4 on
 * fuller watchlists.
 */
export function macroBurstThreshold(boardSize: number): number {
  return boardSize >= 12 ? 4 : 3
}

export interface MacroBurstCandidate {
  id: string
  instId: string
  at: number
  direction: SignalDirection
  tier: FlagTier
}

export interface MacroBurstDetection {
  /** IDs of all candidates belonging to an active same-direction burst. */
  burstIds: Set<string>
  /** Grouped candidates by direction for every direction that met the threshold. */
  groups: Map<'up' | 'down', MacroBurstCandidate[]>
}

/**
 * Identifies board-wide synchronized bursts among recent signal alerts.
 * Only directional (`up` / `down`) alerts participate; distinct symbols are
 * counted so one symbol cannot trigger a macro burst on its own.
 */
export function detectMacroBurstIds(
  candidates: readonly MacroBurstCandidate[],
  now: number,
  boardSize: number,
  windowMs = MACRO_BURST_WINDOW_MS,
): MacroBurstDetection {
  const cutoff = now - windowMs
  const threshold = macroBurstThreshold(boardSize)
  const byDir = new Map<'up' | 'down', MacroBurstCandidate[]>()

  for (const item of candidates) {
    if (item.at < cutoff || item.at > now + 1000) continue
    if (item.direction !== 'up' && item.direction !== 'down') continue
    const list = byDir.get(item.direction)
    if (list) list.push(item)
    else byDir.set(item.direction, [item])
  }

  const burstIds = new Set<string>()
  const groups = new Map<'up' | 'down', MacroBurstCandidate[]>()

  for (const [dir, list] of byDir) {
    const distinctSymbols = new Set(list.map((item) => item.instId))
    if (distinctSymbols.size < threshold) continue
    groups.set(dir, list)
    for (const item of list) burstIds.add(item.id)
  }

  return { burstIds, groups }
}

export interface TapeAlertLike {
  id: string
  instId: string
  at: number
  tier?: FlagTier
  direction?: SignalDirection
  marketDirection?: SignalDirection
  macroBurst?: boolean
}

export type TapeDisplayEntry<T extends TapeAlertLike> =
  | { kind: 'single'; alert: T }
  | {
      kind: 'burst'
      id: string
      direction: 'up' | 'down'
      at: number
      alerts: T[]
      /** Lead symbol opened when clicking the collapsed burst entry. */
      lead: T
      hasHigh: boolean
    }

/**
 * Collapses same-direction macro-burst alerts firing within `windowMs` into a
 * single concise tape entry so a BTC-led sweep does not flood the bottom strip
 * while isolated single-symbol alerts keep their full detail.
 *
 * Input alerts are expected newest-first (matching `useAlertStore.alerts`).
 */
export function groupAlertsForTape<T extends TapeAlertLike>(
  alerts: readonly T[],
  windowMs = MACRO_BURST_WINDOW_MS,
): TapeDisplayEntry<T>[] {
  const result: TapeDisplayEntry<T>[] = []
  const consumed = new Set<string>()

  for (let i = 0; i < alerts.length; i++) {
    const current = alerts[i]
    if (consumed.has(current.id)) continue

    if (
      !current.macroBurst ||
      (current.marketDirection !== 'up' && current.marketDirection !== 'down')
    ) {
      consumed.add(current.id)
      result.push({ kind: 'single', alert: current })
      continue
    }

    const dir = current.marketDirection
    const group: T[] = [current]
    consumed.add(current.id)
    const seenSymbols = new Set<string>([current.instId])

    for (let j = i + 1; j < alerts.length; j++) {
      const peer = alerts[j]
      if (consumed.has(peer.id)) continue
      if (!peer.macroBurst || peer.marketDirection !== dir) continue
      if (Math.abs(current.at - peer.at) > windowMs) continue
      consumed.add(peer.id)
      if (!seenSymbols.has(peer.instId)) {
        seenSymbols.add(peer.instId)
        group.push(peer)
      }
    }

    if (group.length < 2) {
      result.push({ kind: 'single', alert: current })
      continue
    }

    const lead =
      group.find((item) => item.tier === 'high') ??
      group.find((item) => item.instId.startsWith('BTC-')) ??
      group[0]

    result.push({
      kind: 'burst',
      id: `burst-${dir}-${current.at}-${group.length}`,
      direction: dir,
      at: current.at,
      alerts: group,
      lead,
      hasHigh: group.some((item) => item.tier === 'high'),
    })
  }

  return result
}

export type SymbolAlertMode = 'default' | 'high-only' | 'muted'

export interface SymbolAlertPolicy {
  /** Whether the alert should be pushed to the bell log & bottom tape. */
  recordAlert: boolean
  /** Whether desktop notification & sound are permitted for this symbol/tier. */
  notifyUser: boolean
}

/**
 * Resolves per-symbol notification/logging policy against the global
 * `highPriorityOnly` toggle.
 * - `muted`: silences bell/tape entries and desktop/sound alerts for noisy symbols
 *   (card rings still render live on the board).
 * - `high-only`: records alerts normally, but restricts desktop/sound to `high` tier.
 * - `default`: follows the global `highPriorityOnly` setting.
 */
export function resolveSymbolAlertPolicy(
  mode: SymbolAlertMode | undefined,
  tier: FlagTier,
  globalHighPriorityOnly: boolean,
): SymbolAlertPolicy {
  if (mode === 'muted') {
    return { recordAlert: false, notifyUser: false }
  }
  const requireHigh = mode === 'high-only' || globalHighPriorityOnly
  return {
    recordAlert: true,
    notifyUser: !requireHigh || tier === 'high',
  }
}

/** Computes a sortable activity score for a symbol's live signals & ring state. */
export function scoreSignalActivity(
  signals: ReadonlyArray<{ deviation: number | null }>,
  flag: { tier: FlagTier } | null,
): number {
  if (!signals.length && !flag) return 0
  let maxSigma = 0
  for (const signal of signals) {
    const abs = Math.abs(signal.deviation ?? 0)
    if (abs > maxSigma) maxSigma = abs
  }
  const clampedSigma = Math.min(maxSigma, 9.9)
  if (flag) {
    return (
      (flag.tier === 'high' ? 300 : 200) + signals.length * 10 + clampedSigma
    )
  }
  return signals.length * 10 + clampedSigma
}
