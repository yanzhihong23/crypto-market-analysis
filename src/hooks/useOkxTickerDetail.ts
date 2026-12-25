import { useEffect, useState } from 'react'

import {
  fetchOkxFundingRateHistory,
  fetchOkxKlines,
  fetchOkxOpenInterestHistory,
  fetchOkxRatio,
  fetchOkxTakerVolume,
  fetchOkxTopTraderPositionRatio,
  type RubikPeriod,
} from '../apis'
import { isAbortError } from '../apis/util'
import { Period } from '../types/okx'
import {
  buildTakerFlowSeries,
  mergeRatioWithTopTraders,
  type MergedRatioPoint,
  type TakerFlowPoint,
} from '../utils/detailChartHelpers'

export enum DetailWindow {
  DAY = '24H',
  THREE_DAYS = '3D',
  MONTH = '30D',
}

const HOUR_MS = 1000 * 60 * 60
const DAY_MS = HOUR_MS * 24
const DETAIL_CACHE_TTL_MS = 30_000
const MAX_DETAIL_CACHE_ENTRIES = 24

/**
 * One window covers every series it governs, so those charts are always
 * describing the same stretch of time. Each series is asked for at the finest
 * sampling that covers the window: the statistics endpoints cap at 100 rows
 * whatever is requested, so a longer window has to be asked for coarser rather
 * than simply asked for more of.
 */
const WINDOWS: Record<
  DetailWindow,
  {
    ms: number
    klinePeriod: Period
    klineLimit: number
    ratioPeriod: RubikPeriod
    topRatioPeriod: RubikPeriod
    takerPeriod: RubikPeriod
    openInterestPeriod: RubikPeriod
    /** Axis labels only need what changes across the window. */
    tickFormat: string
  }
> = {
  [DetailWindow.DAY]: {
    ms: DAY_MS,
    klinePeriod: Period.MINUTE_15,
    klineLimit: 96,
    ratioPeriod: '5m',
    topRatioPeriod: '1H',
    takerPeriod: '1H',
    openInterestPeriod: '1H',
    tickFormat: 'HH:mm',
  },
  [DetailWindow.THREE_DAYS]: {
    ms: DAY_MS * 3,
    klinePeriod: Period.HOUR_1,
    klineLimit: 72,
    ratioPeriod: '1H',
    topRatioPeriod: '1H',
    takerPeriod: '1H',
    openInterestPeriod: '1H',
    tickFormat: 'dd HH:mm',
  },
  [DetailWindow.MONTH]: {
    ms: DAY_MS * 30,
    klinePeriod: Period.HOUR_4,
    klineLimit: 180,
    ratioPeriod: '1D',
    topRatioPeriod: '1D',
    takerPeriod: '1D',
    openInterestPeriod: '1D',
    tickFormat: 'MM-dd',
  },
}

/**
 * Funding settles on the exchange's own schedule — every eight hours on most
 * instruments, every four on some — so it is the one series the window does not
 * govern. Thirty settlements is ten days on the slow schedule, which is enough
 * to see whether the current rate is a departure.
 */
const FUNDING_SETTLEMENTS = 30

/** Settlements are far enough apart to name by the hour they landed on. */
export const FUNDING_TICK_FORMAT = 'MM-dd HH:mm'

/**
 * A tooltip names one moment, so it has to say which day as well as which hour
 * — the axis formats above leave the date out on the short windows, where it is
 * a repetition across every tick but the one thing missing from a single point.
 */
export const DETAIL_TOOLTIP_FORMAT = 'MM-dd HH:mm'

export interface SeriesPoint {
  // Recharts is addressed by key name, so the chart's prop type is an index
  // signature; the named fields are what this app's charts actually use.
  // Price also carries `volume` (`volCcy`) for the bars under the stroke.
  [key: string]: number
  /**
   * The raw milliseconds, and the x value itself rather than a label: the three
   * window charts sample at different rates, so a cursor shared between them
   * has to be carried across by time and not by position in the array.
   */
  time: number
  value: number
}

export interface FailedSeries {
  price: boolean
  ratio: boolean
  takerFlow: boolean
  funding: boolean
  openInterest: boolean
}

const NO_FAILED_SERIES: FailedSeries = {
  price: false,
  ratio: false,
  takerFlow: false,
  funding: false,
  openInterest: false,
}

export interface TickerDetail {
  price: SeriesPoint[]
  ratio: MergedRatioPoint[]
  hasTopRatio: boolean
  takerFlow: TakerFlowPoint[]
  funding: SeriesPoint[]
  openInterest: SeriesPoint[]
  /**
   * The pattern the series in this state are labelled with. It travels with
   * them so a window change cannot label the previous window's data with the
   * new window's format in the moment before the fetch lands.
   */
  tickFormat: string
  loading: boolean
  /** True only when all core series failed; partial failures degrade per chart. */
  failed: boolean
  failedSeries: FailedSeries
}

const EMPTY: TickerDetail = {
  price: [],
  ratio: [],
  hasTopRatio: false,
  takerFlow: [],
  funding: [],
  openInterest: [],
  tickFormat: WINDOWS[DetailWindow.DAY].tickFormat,
  loading: false,
  failed: false,
  failedSeries: NO_FAILED_SERIES,
}

/** Rows arrive newest first everywhere; charts read oldest to newest. */
const toSeries = (
  rows: Array<[ts: string, ...rest: string[]]>,
  valueIndex: number,
  since: number,
) =>
  rows
    .filter((row) => Number(row[0]) >= since)
    .map((row) => ({
      time: Number(row[0]),
      value: Number(row[valueIndex]),
    }))
    .reverse()

/** Close plus coin volume from the same candle, so the price chart can host both. */
const toPriceSeries = (
  rows: Array<[ts: string, ...rest: string[]]>,
  since: number,
) =>
  rows
    .filter((row) => Number(row[0]) >= since)
    .map((row) => ({
      time: Number(row[0]),
      // Close, index 4 of the candle.
      value: Number(row[4]),
      // volCcy — coin, same unit as open interest on this dialog.
      volume: Number(row[6]),
    }))
    .reverse()

interface TickerDetailState extends TickerDetail {
  instId: string | null
}

const EMPTY_STATE: TickerDetailState = {
  ...EMPTY,
  instId: null,
}

interface CachedDetail {
  fetchedAt: number
  state: TickerDetailState
}

const detailCache = new Map<string, CachedDetail>()

const readCachedDetail = (key: string): TickerDetailState | null => {
  const entry = detailCache.get(key)
  if (!entry) return null
  if (Date.now() - entry.fetchedAt > DETAIL_CACHE_TTL_MS) {
    detailCache.delete(key)
    return null
  }
  return entry.state
}

const writeCachedDetail = (key: string, state: TickerDetailState) => {
  if (detailCache.has(key)) detailCache.delete(key)
  detailCache.set(key, { fetchedAt: Date.now(), state })
  while (detailCache.size > MAX_DETAIL_CACHE_ENTRIES) {
    const oldest = detailCache.keys().next().value
    if (oldest === undefined) break
    detailCache.delete(oldest)
  }
}

export default function useOkxTickerDetail(
  instId: string,
  detailWindow: DetailWindow,
  enabled: boolean,
): TickerDetail {
  const [detail, setDetail] = useState<TickerDetailState>(EMPTY_STATE)

  useEffect(() => {
    if (!enabled) return

    const cacheKey = `${instId}:${detailWindow}`
    const cached = readCachedDetail(cacheKey)
    if (cached) {
      setDetail(cached)
      return
    }

    const config = WINDOWS[detailWindow]
    const since = Date.now() - config.ms
    const controller = new AbortController()
    const requestOptions = {
      signal: controller.signal,
      priority: 'high' as const,
    }

    // Keep the previous window's charts on screen while refetching a new
    // window for the same symbol, but drop them immediately when switching
    // symbols so another instrument's series never flashes under the new title.
    setDetail((previous) =>
      previous.instId === instId
        ? {
            ...previous,
            loading: true,
            failed: false,
            failedSeries: NO_FAILED_SERIES,
          }
        : {
            ...EMPTY,
            instId,
            tickFormat: config.tickFormat,
            loading: true,
            failed: false,
            failedSeries: NO_FAILED_SERIES,
          },
    )

    // In parallel and settled independently: an error on one statistics path
    // (such as a newly listed contract lacking ratio history or a transient
    // proxy 502) degrades only that chart instead of blanking the whole modal.
    void Promise.allSettled([
      fetchOkxKlines(
        {
          instId,
          period: config.klinePeriod,
          limit: config.klineLimit,
        },
        requestOptions,
      ),
      fetchOkxRatio(
        { coin: instId.split('-')[0], period: config.ratioPeriod },
        requestOptions,
      ),
      fetchOkxTopTraderPositionRatio(
        { instId, period: config.topRatioPeriod },
        requestOptions,
      ),
      fetchOkxTakerVolume(
        { instId, period: config.takerPeriod, limit: 100 },
        requestOptions,
      ),
      fetchOkxFundingRateHistory(
        { instId, limit: FUNDING_SETTLEMENTS },
        requestOptions,
      ),
      fetchOkxOpenInterestHistory(
        {
          instId,
          period: config.openInterestPeriod,
        },
        requestOptions,
      ),
    ]).then(
      ([klinesRes, ratioRes, topRatioRes, takerRes, fundingRes, oiRes]) => {
        if (controller.signal.aborted) return

        const failedSeries: FailedSeries = {
          price: klinesRes.status === 'rejected',
          ratio:
            ratioRes.status === 'rejected' && topRatioRes.status === 'rejected',
          takerFlow: takerRes.status === 'rejected',
          funding: fundingRes.status === 'rejected',
          openInterest: oiRes.status === 'rejected',
        }

        for (const result of [
          klinesRes,
          ratioRes,
          topRatioRes,
          takerRes,
          fundingRes,
          oiRes,
        ]) {
          if (result.status === 'rejected' && !isAbortError(result.reason)) {
            console.error(
              'Failed to fetch ticker detail series:',
              result.reason,
            )
          }
        }

        const allFailed =
          failedSeries.price &&
          failedSeries.ratio &&
          failedSeries.takerFlow &&
          failedSeries.funding &&
          failedSeries.openInterest

        if (allFailed) {
          setDetail({
            ...EMPTY,
            instId,
            tickFormat: config.tickFormat,
            failed: true,
            failedSeries,
          })
          return
        }

        const klines = klinesRes.status === 'fulfilled' ? klinesRes.value : []
        const ratio = ratioRes.status === 'fulfilled' ? ratioRes.value : []
        const topRatio =
          topRatioRes.status === 'fulfilled' ? topRatioRes.value : []
        const taker = takerRes.status === 'fulfilled' ? takerRes.value : []
        const funding =
          fundingRes.status === 'fulfilled' ? fundingRes.value : []
        const openInterest = oiRes.status === 'fulfilled' ? oiRes.value : []

        const mergedRatio = mergeRatioWithTopTraders(
          Array.isArray(ratio) ? ratio : [],
          Array.isArray(topRatio) ? topRatio : [],
          since,
        )

        const nextState: TickerDetailState = {
          instId,
          price: toPriceSeries(Array.isArray(klines) ? klines : [], since),
          ratio: mergedRatio.points,
          hasTopRatio: mergedRatio.hasTopRatio,
          takerFlow: buildTakerFlowSeries(
            Array.isArray(taker) ? taker : [],
            since,
          ),
          // Settlements are their own window, and in the unit the card shows.
          funding: (Array.isArray(funding) ? funding : [])
            .map((row) => ({
              time: Number(row.fundingTime),
              value: Number(row.realizedRate || row.fundingRate) * 10000,
            }))
            .reverse(),
          // Coin rather than USD: a notional series rises with the price even
          // when not one contract has changed hands.
          openInterest: toSeries(
            Array.isArray(openInterest) ? openInterest : [],
            2,
            since,
          ),
          tickFormat: config.tickFormat,
          loading: false,
          failed: false,
          failedSeries,
        }

        const anyFailed =
          failedSeries.price ||
          failedSeries.ratio ||
          failedSeries.takerFlow ||
          failedSeries.funding ||
          failedSeries.openInterest
        if (!anyFailed) {
          writeCachedDetail(cacheKey, nextState)
        }
        setDetail(nextState)
      },
    )

    return () => {
      controller.abort()
    }
  }, [instId, detailWindow, enabled])

  if (detail.instId !== instId) {
    return {
      ...EMPTY,
      tickFormat: WINDOWS[detailWindow].tickFormat,
      loading: enabled,
    }
  }

  return detail
}
