import type { OkxRatio, OkxTakerVolumeRow } from '../apis'
import type { SyncMethod } from '../components/BaseAreaChart'

import type { DailyStats } from './klineStats'
import type { SignalSample } from './signalAnalytics'
import type { FlagTier, SignalDirection } from './signals'

/**
 * Syncs cursors across detail charts by timestamp rather than array index,
 * since candles (15m), ratios (5m), taker flow (1H), and open interest (1H)
 * sample at different cadences.
 */
export const syncByTime: SyncMethod = (ticks, { activeLabel }) => {
  const target = Number(activeLabel)
  const n = ticks.length
  if (n < 2 || Number.isNaN(target)) return -1

  // Timestamps are ascending; binary search keeps 4-chart pointer sync O(log N).
  let lo = 0
  let hi = n - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (Number(ticks[mid].value) < target) lo = mid + 1
    else hi = mid
  }

  let nearest = lo
  let distance = Math.abs(Number(ticks[lo].value) - target)
  if (lo > 0) {
    const prevDist = Math.abs(Number(ticks[lo - 1].value) - target)
    if (prevDist < distance) {
      distance = prevDist
      nearest = lo - 1
    }
  }

  const step = Math.abs(Number(ticks[1].value) - Number(ticks[0].value))
  return distance > step ? -1 : nearest
}

export interface TakerFlowPoint {
  [key: string]: number
  time: number
  /** Net taker volume (`buy - sell`) for this bar. */
  net: number
  /** Running cumulative volume delta over the displayed window. */
  cvd: number
  /** Buy share of taker volume, 0 to 100. */
  buyShare: number
  buy: number
  sell: number
}

export interface MergedRatioPoint {
  [key: string]: number | undefined
  time: number
  value?: number
  secondary?: number
}

export interface ChartSignalMarker {
  /** Snapped timestamp matching a row's `time` on the price chart X-axis. */
  x: number
  /** Price on the curve at `x`. */
  y: number
  at: number
  direction: SignalDirection
  tier: FlagTier
  headline: string
  /** Realized +15m return formatted with sign when available. */
  outcome15m?: string
}

export interface KeyLevelLine {
  y: number
  label: string
}

export interface QuickPriceLevel {
  key: string
  label: string
  price: number
  note: string
}

/**
 * Converts newest-first OKX `taker-volume-contract` rows (`[ts, sellVol, buyVol]`)
 * into an oldest-first series with per-bar net flow, buy share, and window CVD.
 */
export function buildTakerFlowSeries(
  rows: readonly OkxTakerVolumeRow[],
  since: number,
): TakerFlowPoint[] {
  const filtered = rows
    .filter((row) => Number(row[0]) >= since)
    .map((row) => ({
      time: Number(row[0]),
      sell: Number(row[1]),
      buy: Number(row[2]),
    }))
    .filter(
      (row) =>
        Number.isFinite(row.time) &&
        Number.isFinite(row.buy) &&
        Number.isFinite(row.sell) &&
        row.buy >= 0 &&
        row.sell >= 0,
    )
    .sort((a, b) => a.time - b.time)

  let cvd = 0
  return filtered.map((row) => {
    const net = row.buy - row.sell
    cvd += net
    const total = row.buy + row.sell
    const buyShare = total > 0 ? (row.buy / total) * 100 : 50
    return {
      time: row.time,
      net,
      cvd,
      buyShare,
      buy: row.buy,
      sell: row.sell,
    }
  })
}

/**
 * Merges crowd account L/S ratio and top-trader position L/S ratio onto one
 * sorted timestamp axis. When crowd samples finer than top traders (e.g. 5m vs
 * 1H in the 24H window), fills intermediate timestamps by linear interpolation
 * between bracketing top-trader samples (and carries the latest reading through
 * the current forming bar) so tooltips and active dots always report both
 * series at every hovered timestamp.
 */
export function mergeRatioWithTopTraders(
  crowdRows: readonly OkxRatio[],
  topRows: readonly OkxRatio[],
  since: number,
): { points: MergedRatioPoint[]; hasTopRatio: boolean } {
  const byTime = new Map<number, MergedRatioPoint>()

  for (const row of crowdRows) {
    const time = Number(row[0])
    const value = Number(row[1])
    if (!Number.isFinite(time) || !Number.isFinite(value) || time < since) {
      continue
    }
    byTime.set(time, { time, value })
  }

  const topPoints: Array<{ time: number; value: number }> = []
  for (const row of topRows) {
    const time = Number(row[0])
    const secondary = Number(row[1])
    if (!Number.isFinite(time) || !Number.isFinite(secondary) || time < since) {
      continue
    }
    topPoints.push({ time, value: secondary })
    const existing = byTime.get(time)
    if (existing) {
      existing.secondary = secondary
    } else {
      byTime.set(time, { time, secondary })
    }
  }

  topPoints.sort((a, b) => a.time - b.time)
  const hasTopRatio = topPoints.length > 0
  const points = [...byTime.values()].sort((a, b) => a.time - b.time)

  if (hasTopRatio) {
    const topStep =
      topPoints.length >= 2
        ? Math.max(topPoints[1].time - topPoints[0].time, 60 * 1000)
        : 60 * 60 * 1000
    let cursor = 0

    for (const point of points) {
      if (point.secondary !== undefined) continue
      const t = point.time
      if (t < topPoints[0].time) continue

      while (cursor + 1 < topPoints.length && topPoints[cursor + 1].time < t) {
        cursor++
      }

      const left = topPoints[cursor]
      const right = topPoints[cursor + 1]
      if (
        right &&
        t >= left.time &&
        t <= right.time &&
        right.time > left.time
      ) {
        const ratio = (t - left.time) / (right.time - left.time)
        point.secondary = left.value + (right.value - left.value) * ratio
      } else if (!right && t - left.time <= topStep) {
        point.secondary = left.value
      }
    }
  }

  return { points, hasTopRatio }
}

const MAX_SIGNAL_MARKERS = 24

/**
 * Snaps historical journal signal samples onto the nearest discrete candle
 * timestamp on the price chart so `<ReferenceDot>` aligns cleanly with the
 * Recharts X-axis and tooltips surface signal details on hover.
 */
export function snapSignalsToPriceSeries(
  samples: readonly SignalSample[],
  priceSeries: ReadonlyArray<{ time: number; value: number }>,
): ChartSignalMarker[] {
  if (!samples.length || !priceSeries.length) return []

  const firstTime = priceSeries[0].time
  const lastTime = priceSeries[priceSeries.length - 1].time
  const barStep =
    priceSeries.length > 1
      ? Math.abs(priceSeries[1].time - priceSeries[0].time)
      : 15 * 60 * 1000
  const maxSnapGap = Math.max(barStep * 1.5, 15 * 60 * 1000)

  const inWindow = samples
    .filter(
      (sample) =>
        sample.at >= firstTime - maxSnapGap &&
        sample.at <= lastTime + maxSnapGap,
    )
    .slice(-MAX_SIGNAL_MARKERS)

  const markers: ChartSignalMarker[] = []
  for (const sample of inWindow) {
    // Binary search for nearest candle timestamp.
    let lo = 0
    let hi = priceSeries.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (priceSeries[mid].time < sample.at) lo = mid + 1
      else hi = mid
    }

    let bestIdx = lo
    if (lo > 0) {
      const distRight = Math.abs(priceSeries[lo].time - sample.at)
      const distLeft = Math.abs(priceSeries[lo - 1].time - sample.at)
      if (distLeft < distRight) bestIdx = lo - 1
    }

    const snapped = priceSeries[bestIdx]
    if (Math.abs(snapped.time - sample.at) > maxSnapGap) continue

    const m15 = sample.outcomes?.m15?.ret
    const outcome15m =
      m15 !== undefined && Number.isFinite(m15)
        ? `${m15 > 0 ? '+' : ''}${m15.toFixed(2)}%`
        : undefined

    markers.push({
      x: snapped.time,
      y: snapped.value,
      at: sample.at,
      direction: sample.direction,
      tier: sample.tier,
      headline: sample.headline,
      outcome15m,
    })
  }

  return markers
}

/** Merge two levels when they sit within 0.08% of each other to avoid overlapping labels. */
const LEVEL_DEDUP_RATIO = 0.0008

export function buildKeyLevelLines({
  daily,
  high24h,
  low24h,
  open,
  labels,
}: {
  daily?: DailyStats | null
  high24h?: number | null
  low24h?: number | null
  open?: number | null
  labels: {
    high30d: string
    low30d: string
    high7d: string
    low7d: string
    high24h: string
    low24h: string
    open: string
  }
}): KeyLevelLine[] {
  // Ordered highest timeframe first so deduplication preserves the more
  // significant structural level when e.g. 7D high equals 30D high.
  const raw: Array<{ y: number | null | undefined; label: string }> = [
    { y: daily?.high30d, label: labels.high30d },
    { y: daily?.low30d, label: labels.low30d },
    { y: daily?.high7d, label: labels.high7d },
    { y: daily?.low7d, label: labels.low7d },
    { y: high24h, label: labels.high24h },
    { y: low24h, label: labels.low24h },
    { y: open, label: labels.open },
  ]

  const kept: KeyLevelLine[] = []
  for (const item of raw) {
    if (item.y == null || !Number.isFinite(item.y) || !(item.y > 0)) continue
    const duplicate = kept.some(
      (existing) =>
        Math.abs(existing.y - item.y!) / item.y! < LEVEL_DEDUP_RATIO,
    )
    if (!duplicate) {
      kept.push({ y: item.y, label: item.label })
    }
  }
  return kept
}

export function buildQuickPriceLevels({
  daily,
  high24h,
  low24h,
  labels,
}: {
  daily?: DailyStats | null
  high24h?: number | null
  low24h?: number | null
  labels: {
    high24h: string
    low24h: string
    high7d: string
    low7d: string
    high30d: string
    low30d: string
  }
}): QuickPriceLevel[] {
  const candidates: Array<{
    key: string
    label: string
    price: number | null | undefined
  }> = [
    { key: '24h-h', label: labels.high24h, price: high24h },
    { key: '24h-l', label: labels.low24h, price: low24h },
    { key: '7d-h', label: labels.high7d, price: daily?.high7d },
    { key: '7d-l', label: labels.low7d, price: daily?.low7d },
    { key: '30d-h', label: labels.high30d, price: daily?.high30d },
    { key: '30d-l', label: labels.low30d, price: daily?.low30d },
  ]

  const kept: QuickPriceLevel[] = []
  for (const item of candidates) {
    if (
      item.price == null ||
      !Number.isFinite(item.price) ||
      !(item.price > 0)
    ) {
      continue
    }
    const duplicate = kept.some(
      (existing) =>
        Math.abs(existing.price - item.price!) / item.price! <
        LEVEL_DEDUP_RATIO,
    )
    if (!duplicate) {
      kept.push({
        key: item.key,
        label: item.label,
        price: item.price,
        note: item.label,
      })
    }
  }
  return kept
}
