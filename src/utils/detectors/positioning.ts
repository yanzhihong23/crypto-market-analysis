import type { Messages } from '../../i18n/en'
import {
  type Baseline,
  type Signal,
  deviationFrom,
  formatDeviation,
  formatSigmas,
  isAnomalous,
  isAnomalousChange,
} from '../signals'

import { SURGE_MULTIPLE, formatBps, formatPercent } from './shared'

/** Minimum perpetual-vs-index gap (%) before basis is evaluated. */
const MAX_BASIS_PERCENT = 0.15
/** Extreme basis (%) that always fires regardless of the 30m baseline. */
const EXTREME_BASIS_PERCENT = 0.5
/** Minimum basis shift (%) away from this symbol's own 30m mean when not extreme. */
const MIN_BASIS_SHIFT_PERCENT = 0.08
/** Minimum funding step (in ‱, matching card units) before shift fires. */
const MIN_FUNDING_SHIFT = 1

/** Long/short account ratio, whose deviation is computed where polled. */
export function ratioSignal(
  {
    deviation,
  }: {
    deviation?: number | null
  },
  t: Messages,
): Signal | null {
  if (!isAnomalous(deviation)) return null
  return {
    kind: 'ratio',
    deviation: deviation!,
    direction: deviation! > 0 ? 'up' : 'down',
    label: t.signal.ratio(formatSigmas(deviation!, t)),
    detail: t.signal.ratioDetail(formatDeviation(deviation!, t)),
  }
}

/** Elite position ratio diverging from crowd account ratio in log space. */
export function divergenceSignal(
  {
    deviation,
  }: {
    deviation?: number | null
  },
  t: Messages,
): Signal | null {
  if (!isAnomalous(deviation)) return null
  return {
    kind: 'divergence',
    deviation: deviation!,
    direction: deviation! > 0 ? 'up' : 'down',
    label: t.signal.divergence(formatSigmas(deviation!, t), deviation! > 0),
    detail: t.signal.divergenceDetail(
      formatSigmas(deviation!, t),
      deviation! > 0,
    ),
  }
}

/** Live funding rate against this instrument's ~30d settlement distribution. */
export function fundingSignal(
  {
    rate,
    baseline,
  }: {
    rate?: string | number | null
    baseline?: Baseline | null
  },
  t: Messages,
): Signal | null {
  const deviation = deviationFrom(Number(rate), baseline)
  if (!isAnomalous(deviation)) return null
  return {
    kind: 'funding',
    deviation,
    direction: deviation! > 0 ? 'up' : 'down',
    label: t.signal.funding(formatSigmas(deviation!, t)),
    detail: t.signal.fundingDetail(formatDeviation(deviation!, t)),
  }
}

/** Sudden step between live funding rate and the last settled rate. */
export function fundingShiftSignal(
  {
    rate,
    previous,
    baseline,
  }: {
    rate?: string | number | null
    previous?: string | number | null
    baseline?: Baseline | null
  },
  t: Messages,
): Signal | null {
  const current = Number(rate)
  const last = Number(previous)
  if (!Number.isFinite(current) || !Number.isFinite(last)) return null

  const shift = current - last
  const deviation = deviationFrom(shift, baseline)
  if (!isAnomalousChange(deviation, shift, MIN_FUNDING_SHIFT)) return null

  const moved = `${shift > 0 ? '+' : ''}${shift.toFixed(1)}‱`
  return {
    kind: 'funding-shift',
    deviation,
    direction: shift > 0 ? 'up' : 'down',
    label: t.signal.fundingShift(moved),
    detail: t.signal.fundingShiftDetail(moved),
  }
}

/** Perpetual-vs-spot-index basis, filtered against its rolling 30m baseline. */
export function basisSignal(
  {
    last,
    indexPrice,
    basisPercent,
    baseline,
  }: {
    last: number
    indexPrice?: number
    basisPercent?: number | null
    baseline?: Baseline | null
  },
  t: Messages,
): Signal | null {
  const basis =
    basisPercent != null && Number.isFinite(basisPercent)
      ? basisPercent
      : last > 0 && indexPrice && indexPrice > 0
        ? ((last - indexPrice) / indexPrice) * 100
        : null
  if (basis === null || Math.abs(basis) < MAX_BASIS_PERCENT) return null

  let deviation: number | null = null
  if (Math.abs(basis) < EXTREME_BASIS_PERCENT) {
    if (!baseline) return null
    const shift = basis - baseline.mean
    deviation = deviationFrom(basis, baseline)
    if (!isAnomalousChange(deviation, shift, MIN_BASIS_SHIFT_PERCENT)) {
      return null
    }
  }

  const basisLabel = formatPercent(basis, 2)
  return {
    kind: 'basis',
    deviation,
    direction: basis > 0 ? 'up' : 'down',
    label: t.signal.basis(basisLabel),
    detail: t.signal.basisDetail(basisLabel, basis > 0),
  }
}

/** Bid-ask spread widening significantly above this book's rolling 30m norm. */
export function spreadSignal(
  {
    bps,
    baseline,
  }: {
    bps?: number | null
    baseline?: Baseline | null
  },
  t: Messages,
): Signal | null {
  if (bps == null || !baseline) return null

  const deviation = deviationFrom(bps, baseline)
  if (!isAnomalous(deviation) || deviation! < 0) return null

  const multiple = bps / baseline.mean
  if (multiple < SURGE_MULTIPLE) return null

  const spread = formatBps(bps)
  return {
    kind: 'spread',
    deviation: null,
    direction: 'neutral',
    label: t.signal.spread(spread),
    detail: t.signal.spreadDetail(spread, multiple.toFixed(1)),
  }
}
