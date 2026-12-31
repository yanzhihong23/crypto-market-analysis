import type { Messages } from '../i18n/en'

import { collectBackdrop, type BackdropInput } from './backdrop'
import { collectSignals, type SignalInput } from './detectors'
import { klineStatsOf } from './klineStats'
import { flagStateOf, type FlagState, type Baseline } from './signals'

// Bump when changing detector inputs, thresholds, direction or classification.
// This is independent of the journal schema and the outcome algorithm.
export const SIGNAL_RULE_VERSION = 'okx-1'

export interface PollEvidence {
  sourceAt?: number
  baseline?: Baseline | null
}

export interface DetectorSnapshot {
  polls?: Partial<
    Record<
      'ratio' | 'divergence' | 'taker',
      PollEvidence & { updatedAt: number; reading: number }
    >
  >
  baselineUpdatedAt?: { momentum?: number; daily?: number; funding?: number }
  input: Omit<SignalInput, 'klines'>
  backdrop: BackdropInput
  tickerAt?: number
  oiWindow?: {
    anchorAt: number
    anchorValue: number
    observedAt: number
    observedValue: number
  }
}

export function decisionFields(
  flag: FlagState,
  input: SignalInput,
  backdrop: BackdropInput,
  extra: Omit<DetectorSnapshot, 'input' | 'backdrop'> = {},
) {
  const { klines, ...values } = input
  // Store the exact sufficient statistics consumed by detectors, not 100 bars.
  const snapshot: DetectorSnapshot = {
    input: { ...values, stats: values.stats ?? klineStatsOf(klines) },
    backdrop,
    ...extra,
  }
  return {
    ruleVersion: SIGNAL_RULE_VERSION,
    eventDirection: flag.eventDirection,
    detectorSnapshot:
      typeof structuredClone === 'function'
        ? structuredClone(snapshot)
        : (JSON.parse(JSON.stringify(snapshot)) as DetectorSnapshot),
    reasons: flag.reasons.map(
      ({ kind, label, detail, deviation, direction }) => ({
        kind,
        label,
        detail,
        deviation,
        direction: direction ?? ('neutral' as const),
      }),
    ),
  }
}

export function replayDecision(
  record: { ruleVersion?: string; detectorSnapshot?: DetectorSnapshot },
  t: Messages,
) {
  if (record.ruleVersion !== SIGNAL_RULE_VERSION || !record.detectorSnapshot)
    return undefined
  const { input, backdrop } = record.detectorSnapshot
  return flagStateOf(
    collectSignals(input, t),
    t,
    collectBackdrop(backdrop, t).readings,
  )
}
