import type { Messages } from '../../i18n/en'
import { type KlineStats, projectedVolume } from '../klineStats'
import {
  MIN_SHORT_OI_PERCENT,
  describeSqueeze,
  squeezeRead,
} from '../openInterest'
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

/** Stricter raw-volume multiple before a forming bar reaches 20% elapsed. */
const FORMING_RAW_SURGE_MULTIPLE = 2.2
/** Minimum taker signed share (~57/43 split) before flow imbalance fires. */
const MIN_TAKER_IMBALANCE = 0.15
/**
 * Minimum share of open interest liquidated within five minutes (%).
 * Raised from 0.05% to 0.12% to filter thin-OI perpetuals (equity/metal perps)
 * that otherwise dominate liquidation alerts on tiny absolute liquidations.
 */
const MIN_LIQUIDATED_SHARE = 0.12
/** Minimum 5m price move before OI spike claims a directional lean. */
const MIN_OI_DIRECTION_PRICE_PERCENT = 0.15

/**
 * Checks raw forming volume first (minute 1–2 surge), then projected volume
 * past 20% elapsed, otherwise falls back to the newest closed bar.
 */
export function volumeSignal(
  {
    stats,
    now = Date.now(),
  }: {
    stats?: KlineStats | null
    now?: number
  },
  t: Messages,
): Signal | null {
  if (!stats?.volume || !(stats.volume.mean > 0)) return null

  const evaluateVolume = (volume: number, minMultiple = SURGE_MULTIPLE) => {
    if (!Number.isFinite(volume) || !(volume > 0)) return null
    const deviation = stats.logVolume
      ? logDeviationFrom(volume, stats.logVolume)
      : deviationFrom(volume, stats.volume)
    if (!isAnomalous(deviation) || deviation! < 0) return null
    const multiple = volume / stats.volume!.mean
    if (multiple < minMultiple) return null
    return { multiple, deviation: deviation! }
  }

  const rawForming = Number(stats.forming?.[7])
  const projected = projectedVolume(stats, now)
  const hit =
    evaluateVolume(rawForming, FORMING_RAW_SURGE_MULTIPLE) ??
    (projected !== null
      ? evaluateVolume(projected)
      : evaluateVolume(Number(stats.closed?.[7])))
  if (!hit) return null

  const multipleLabel = hit.multiple.toFixed(1)
  return {
    kind: 'volume',
    deviation: hit.deviation,
    direction: 'neutral',
    label: t.signal.volume(multipleLabel),
    detail: t.signal.volumeDetail(
      multipleLabel,
      formatSigmas(hit.deviation, t),
    ),
  }
}

/** One-sided market-order dominance against this contract's usual split. */
export function takerFlowSignal(
  {
    imbalance,
    deviation,
  }: {
    imbalance?: number | null
    deviation?: number | null
  },
  t: Messages,
): Signal | null {
  if (imbalance == null || !Number.isFinite(imbalance)) return null
  if (!isAnomalousChange(deviation, imbalance, MIN_TAKER_IMBALANCE)) return null

  const share = `${Math.round(((1 + Math.abs(imbalance)) / 2) * 100)}%`
  return {
    kind: 'taker',
    deviation: deviation!,
    direction: imbalance > 0 ? 'up' : 'down',
    label: t.signal.taker(share, imbalance > 0),
    detail: t.signal.takerDetail(
      share,
      imbalance > 0,
      formatSigmas(deviation!, t),
    ),
  }
}

const liquidatedShareOf = (
  liquidation?: { long: number; short: number } | null,
  openInterest?: number | null,
) => {
  if (!liquidation || !openInterest || !(openInterest > 0)) return null
  return ((liquidation.long + liquidation.short) / openInterest) * 100
}

const hasObservedLiquidation = (
  liquidation?: { long: number; short: number } | null,
  openInterest?: number | null,
) => {
  const share = liquidatedShareOf(liquidation, openInterest)
  return share !== null && share >= MIN_LIQUIDATED_SHARE
}

/** Forced exchange liquidations as a percentage of live open interest. */
export function liquidationSignal(
  {
    liquidation,
    openInterest,
  }: {
    liquidation?: { long: number; short: number } | null
    openInterest?: number | null
  },
  t: Messages,
): Signal | null {
  const share = liquidatedShareOf(liquidation, openInterest)
  if (share === null || share < MIN_LIQUIDATED_SHARE || !liquidation)
    return null

  const longs = liquidation.long >= liquidation.short
  const shareLabel = `${share.toFixed(2)}%`
  return {
    kind: 'liquidation',
    deviation: null,
    // Longs being liquidated pushes price down; shorts squeezes price up.
    direction: longs ? 'down' : 'up',
    label: t.signal.liquidation(shareLabel, longs),
    detail: t.signal.liquidationDetail(shareLabel, longs),
  }
}

/**
 * Unusual five-minute open interest change, annotated with price-OI quadrant
 * inference unless observed exchange liquidations already explain the forcing.
 */
export function openInterestSignal(
  {
    oiPercent,
    pricePercent,
    baseline,
    liquidation,
    openInterest,
  }: {
    oiPercent?: number | null
    pricePercent?: number | null
    baseline?: Baseline | null
    liquidation?: { long: number; short: number } | null
    openInterest?: number | null
  },
  t: Messages,
): Signal | null {
  if (oiPercent == null) return null

  const deviation = deviationFrom(oiPercent, baseline)
  if (!isAnomalousChange(deviation, oiPercent, MIN_SHORT_OI_PERCENT))
    return null

  const read =
    pricePercent == null || hasObservedLiquidation(liquidation, openInterest)
      ? null
      : squeezeRead(pricePercent, oiPercent)
  const change = formatPercent(oiPercent)
  const detail = t.signal.openInterestDetail(
    change,
    formatSigmas(deviation!, t),
  )

  return {
    kind: 'open-interest',
    deviation,
    direction:
      pricePercent != null &&
      Math.abs(pricePercent) >= MIN_OI_DIRECTION_PRICE_PERCENT
        ? pricePercent > 0
          ? 'up'
          : 'down'
        : 'neutral',
    label: t.signal.openInterest(change),
    detail: read ? `${detail} · ${describeSqueeze(read, t)}` : detail,
  }
}
