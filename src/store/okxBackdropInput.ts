/**
 * One instrument's medium-term state, gathered the way `okxSignalInput` gathers
 * its short-term one, and for the same reason: a caller that had to know which
 * half was polled and which is live is a caller that could get it wrong.
 *
 * The halves here are further apart than they are over there. The yardstick is
 * an hour old at worst and describes a month, so it comes out of the persisted
 * store; the price it is read against is off the ticker feed and current to the
 * second. Putting them together is the whole of this file.
 */

import {
  type Backdrop,
  collectBackdrop,
  type BackdropInput,
} from '../utils/backdrop'
import type { DailyStats } from '../utils/klineStats'
import { MIN_BOARD_SYMBOLS, medianOf } from '../utils/signals'
import type { Messages } from '../i18n/en'

import { getOkxLatestTicker } from './okxRealtimeTicker'
import { useOkxMarketStore } from './useOkxMarketStore'
import { peerInstIdsOf, useWatchlistStore } from './useWatchlistStore'

/**
 * Cached per peer-group key and invalidated automatically whenever the hourly
 * `dailyStats` record or `benchmarkDaily` reference updates. Avoids re-filtering
 * and re-sorting the peer list on every 150ms ticker flush across all cards.
 */
let excessCache:
  | {
      dailyStatsRef: Record<string, DailyStats | null>
      benchmarkRef: DailyStats | null
      values: Map<string, number | null>
    }
  | undefined

/**
 * The middle of the board's excess returns over the benchmark, in points.
 *
 * The daily counterpart of `boardMedianPricePercent`, and it does the same job
 * one horizon up: subtracting it is what separates "everything is behind BTC
 * this month" from "this one is". A median rather than a mean, because the one
 * symbol that halved would otherwise drag the middle down with it.
 *
 * Exported so a caller walking the whole board can take it once rather than
 * once per symbol, which is the same bargain the signal input offers.
 */
export function boardExcess30d(instIds: string[]) {
  const state = useOkxMarketStore.getState()
  const benchmark = state.benchmarkDaily
  if (!benchmark) return null

  if (
    !excessCache ||
    excessCache.dailyStatsRef !== state.dailyStats ||
    excessCache.benchmarkRef !== benchmark
  ) {
    excessCache = {
      dailyStatsRef: state.dailyStats,
      benchmarkRef: benchmark,
      values: new Map(),
    }
  }

  const key = instIds.join(',')
  if (excessCache.values.has(key)) {
    return excessCache.values.get(key) ?? null
  }

  const excesses = instIds
    .map((instId) => state.dailyStats[instId])
    .filter((daily): daily is NonNullable<typeof daily> => !!daily)
    .map((daily) => daily.return30d - benchmark.return30d)

  const value = excesses.length >= MIN_BOARD_SYMBOLS ? medianOf(excesses) : null
  excessCache.values.set(key, value)
  return value
}

export function readBackdropInput(
  instId: string,
  { boardExcess }: { boardExcess?: number | null } = {},
): BackdropInput {
  const state = useOkxMarketStore.getState()
  const watchlist = useWatchlistStore.getState()
  const ticker = getOkxLatestTicker(instId)

  return {
    last: Number(ticker?.last),
    daily: state.dailyStats[instId],
    oiPercentile: state.dailyOiPercentile[instId],
    // Off the funding poller rather than the daily one, which is where the
    // history it is summed from was already being fetched.
    fundingCarry: state.fundingCarry[instId],
    benchmark: state.benchmarkDaily,
    boardExcess30d:
      boardExcess ?? boardExcess30d(peerInstIdsOf(instId, watchlist)),
  }
}

export function readBackdrop(
  instId: string,
  t: Messages,
  options?: { boardExcess?: number | null },
): Backdrop {
  return collectBackdrop(readBackdropInput(instId, options), t)
}
