import type { OkxKline } from '../../types/okx'
import type { Messages } from '../../i18n/en'
import {
  type BetaBaseline,
  type Coil,
  type DailyStats,
  type KlineStats,
  barRangePercent,
} from '../klineStats'
import {
  type Baseline,
  type Signal,
  deviationFrom,
  formatSigmas,
  isAnomalous,
  isAnomalousChange,
  logDeviationFrom,
} from '../signals'

import { SURGE_MULTIPLE, formatPercent } from './shared'

/** Minimum five-minute move before momentum/strength fires regardless of sigma. */
const MIN_MOVE_PERCENT = 0.3
/** How much of a bar has to be shadow before the bar is a rejection. */
const WICK_SHARE = 0.6
/** Minimum range width before a breakout/range-break is meaningful. */
const MIN_BREAKOUT_RANGE_PERCENT = 0.5
/** Bottom-tenth percentile threshold for two-hour range compression (coil). */
const COIL_PERCENTILE = 0.9
/** Maximum ratio of recent 2h range to typical 2h range for compression. */
const MAX_COIL_SHARE = 0.8

/**
 * The five-minute move, against the spread of this instrument's own five-minute
 * moves.
 */
export function momentumSignal(
  {
    pricePercent,
    baseline,
  }: {
    pricePercent?: number | null
    baseline?: Baseline | null
  },
  t: Messages,
): Signal | null {
  if (pricePercent == null) return null
  const deviation = deviationFrom(pricePercent, baseline)
  if (!isAnomalousChange(deviation, pricePercent, MIN_MOVE_PERCENT)) return null

  const move = formatPercent(pricePercent)
  return {
    kind: 'momentum',
    deviation,
    direction: pricePercent > 0 ? 'up' : 'down',
    label: t.signal.momentum(move),
    detail: t.signal.momentumDetail(move, formatSigmas(deviation!, t)),
  }
}

/**
 * Checks the forming bar first (high-low range is monotonic inside a candle),
 * falling back to the newest closed bar.
 */
export function volatilitySignal(
  {
    stats,
  }: {
    stats?: KlineStats | null
  },
  t: Messages,
): Signal | null {
  if (!stats?.range) return null

  const evaluateBar = (bar: OkxKline | null) => {
    if (!bar) return null
    const range = barRangePercent(bar)
    if (range === null) return null
    const deviation = stats.logRange
      ? logDeviationFrom(range, stats.logRange)
      : deviationFrom(range, stats.range)
    if (!isAnomalous(deviation) || deviation! < 0) return null
    if (range < stats.range!.mean * SURGE_MULTIPLE) return null
    return { range, deviation: deviation! }
  }

  const hit = evaluateBar(stats.forming) ?? evaluateBar(stats.closed)
  if (!hit) return null

  const rangeLabel = `${hit.range.toFixed(2)}%`
  return {
    kind: 'volatility',
    deviation: hit.deviation,
    direction: 'neutral',
    label: t.signal.volatility(rangeLabel),
    detail: t.signal.volatilityDetail(
      rangeLabel,
      formatSigmas(hit.deviation, t),
    ),
  }
}

/** Two-hour range compression (coil) ahead of an eventual expansion. */
export function compressionSignal(
  {
    coil,
  }: {
    coil?: Coil | null
  },
  t: Messages,
): Signal | null {
  if (!coil) return null
  if (coil.quieterThan < COIL_PERCENTILE) return null

  const share = coil.recent / coil.typical
  if (share > MAX_COIL_SHARE) return null

  const shareLabel = share.toFixed(1)
  return {
    kind: 'compression',
    deviation: null,
    direction: 'neutral',
    label: t.signal.compression(shareLabel),
    detail: t.signal.compressionDetail(
      shareLabel,
      Math.round(coil.quieterThan * 100),
    ),
  }
}

const rangeBreakOf = (last: number, daily?: DailyStats | null) => {
  if (!daily || !(last > 0)) return null
  if (
    ((daily.high30d - daily.low30d) / last) * 100 <
    MIN_BREAKOUT_RANGE_PERCENT
  )
    return null

  if (last >= daily.high30d) return { days: 30, high: true }
  if (last <= daily.low30d) return { days: 30, high: false }
  if (last >= daily.high7d) return { days: 7, high: true }
  if (last <= daily.low7d) return { days: 7, high: false }
  return null
}

/** Through the high or low of a week or a month of closed daily bars. */
export function rangeBreakSignal(
  {
    last,
    daily,
  }: {
    last: number
    daily?: DailyStats | null
  },
  t: Messages,
): Signal | null {
  const broken = rangeBreakOf(last, daily)
  if (!broken) return null

  return {
    kind: 'range-break',
    deviation: null,
    direction: broken.high ? 'up' : 'down',
    label: t.signal.rangeBreak(broken.days, broken.high),
    detail: t.signal.rangeBreakDetail(broken.days, broken.high),
  }
}

/** At the edge of the 24h range (stands down when `range-break` already fires). */
export function breakoutSignal(
  {
    last,
    high24h,
    low24h,
    daily,
  }: {
    last: number
    high24h: number
    low24h: number
    daily?: DailyStats | null
  },
  t: Messages,
): Signal | null {
  if (!(last > 0) || !(high24h > 0) || !(low24h > 0)) return null
  if (((high24h - low24h) / last) * 100 < MIN_BREAKOUT_RANGE_PERCENT)
    return null
  if (rangeBreakOf(last, daily)) return null

  if (last >= high24h) {
    return {
      kind: 'breakout',
      deviation: null,
      direction: 'up',
      label: t.signal.breakoutHigh,
      detail: t.signal.breakoutHighDetail,
    }
  }
  if (last <= low24h) {
    return {
      kind: 'breakout',
      deviation: null,
      direction: 'down',
      label: t.signal.breakoutLow,
      detail: t.signal.breakoutLowDetail,
    }
  }
  return null
}

/** Long upper or lower wick on an above-average closed candle. */
export function rejectionSignal(
  {
    stats,
  }: {
    stats?: KlineStats | null
  },
  t: Messages,
): Signal | null {
  if (!stats?.closed || !stats.range) return null

  const bar = stats.closed
  const [, openPx, highPx, lowPx, closePx] = bar.map(Number)
  const range = highPx - lowPx
  if (!(range > 0)) return null

  const rangePercent = barRangePercent(bar)
  if (rangePercent === null || rangePercent < stats.range.mean) return null

  const body = Math.max(openPx, closePx)
  const upper = (highPx - body) / range
  const lower = (Math.min(openPx, closePx) - lowPx) / range

  if (upper >= WICK_SHARE) {
    return {
      kind: 'rejection',
      deviation: null,
      direction: 'down',
      label: t.signal.upperWick,
      detail: t.signal.upperWickDetail(Math.round(upper * 100)),
    }
  }
  if (lower >= WICK_SHARE) {
    return {
      kind: 'rejection',
      deviation: null,
      direction: 'up',
      label: t.signal.lowerWick,
      detail: t.signal.lowerWickDetail(Math.round(lower * 100)),
    }
  }
  return null
}

/**
 * Beta-adjusted relative strength against peer median when correlated 5m beta
 * is available, falling back to raw excess over peers otherwise.
 */
export function strengthSignal(
  {
    pricePercent,
    boardPercent,
    baseline,
    betaBaseline,
  }: {
    pricePercent?: number | null
    boardPercent?: number | null
    baseline?: Baseline | null
    betaBaseline?: BetaBaseline | null
  },
  t: Messages,
): Signal | null {
  if (pricePercent == null || boardPercent == null) return null

  const beta = betaBaseline ? betaBaseline.beta : 1
  const sigma = betaBaseline ? betaBaseline.sigma : baseline?.sigma
  if (!sigma || !(sigma > 0)) return null

  const excess = pricePercent - beta * boardPercent
  const deviation = excess / sigma
  if (!isAnomalousChange(deviation, excess, MIN_MOVE_PERCENT)) return null

  const excessLabel = formatPercent(excess)
  return {
    kind: 'strength',
    deviation,
    direction: excess > 0 ? 'up' : 'down',
    label: t.signal.strength(excessLabel),
    detail: t.signal.strengthDetail(excessLabel, formatSigmas(deviation, t)),
  }
}
