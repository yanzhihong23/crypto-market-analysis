import {
  type OkxFundingRate,
  type OkxIndexTicker,
  type OkxInstrument,
  type OkxKline,
  type OkxOpenInterest,
  type OkxOrderBook,
  type OkxTicker,
  Period,
} from '../types/okx'
import { FetchLimiter } from '../utils/FetchLimit'
import {
  adjustOpenInterestForSplits,
  extractCompletedSplits,
  type OkxCorporateActionEvent,
  type SplitAdjustment,
} from '../utils/corporateActions'

import { okxGet, okxProxyGet, type RequestOptions } from './util'

const EQUITY_INST_CATEGORY = '3'
const SPLIT_CACHE_TTL_MS = 1000 * 60 * 60 * 6
// `/public/corporate-actions` carries a tighter rate limit than `/market/candles`
// (rapid consecutive requests return 50011), so pace per-symbol lookups safely.
const CORPORATE_ACTIONS_INTERVAL_MS = 1200

interface CorporateActionsPage {
  events?: OkxCorporateActionEvent[]
}

/**
 * Known equity/stock perpetuals populated once `/public/instruments` lands.
 * Keeps corporate-action lookups off crypto and commodity contracts altogether.
 */
let equityInstIds: Set<string> | null = null
const splitCache = new Map<
  string,
  { splits: SplitAdjustment[]; fetchedAt: number }
>()
const splitInFlight = new Map<string, Promise<SplitAdjustment[]>>()
const corporateActionsLimiter = new FetchLimiter(
  (instId: string) => okxGet('/public/corporate-actions', { instId }),
  CORPORATE_ACTIONS_INTERVAL_MS,
)

/**
 * Completed stock splits for one instrument, cached in memory for six hours.
 * Returns an empty list for non-equity contracts or if the endpoint is
 * temporarily unavailable, so open-interest callers never fail on its account.
 */
export async function fetchOkxSplits(
  instId: string,
): Promise<SplitAdjustment[]> {
  if (equityInstIds !== null && !equityInstIds.has(instId)) {
    return []
  }

  const cached = splitCache.get(instId)
  if (cached && Date.now() - cached.fetchedAt < SPLIT_CACHE_TTL_MS) {
    return cached.splits
  }

  const pending = splitInFlight.get(instId)
  if (pending) return pending

  const request = (async () => {
    try {
      const data = (await corporateActionsLimiter.fetchWithLimit(instId)) as
        CorporateActionsPage[] | undefined
      if (!Array.isArray(data)) return []
      const splits = extractCompletedSplits(data[0]?.events)
      splitCache.set(instId, { splits, fetchedAt: Date.now() })
      return splits
    } catch {
      return []
    } finally {
      splitInFlight.delete(instId)
    }
  })()

  splitInFlight.set(instId, request)
  return request
}

/** The three sample sizes every rubik statistics endpoint is cut to. */
export type RubikPeriod = '5m' | '1H' | '1D'

export type OkxRatio = [ts: string, ratio: string]

export const fetchOkxRatio = (
  {
    coin,
    period = '5m',
  }: {
    coin: string
    period: RubikPeriod
  },
  options?: RequestOptions,
): Promise<OkxRatio[]> =>
  okxProxyGet(
    '/rubik/stat/contracts/long-short-account-ratio',
    {
      ccy: coin.toUpperCase(),
      period,
    },
    options,
  )

/**
 * Everyone holding this contract, longs over shorts, counted by account.
 *
 * The `ccy` endpoint the card's chip reads hands one figure to every contract on
 * a coin, and caps at a hundred rows where that one runs to two days. Both of
 * those are wrong for a divergence: the crowd has to be the crowd in *this*
 * contract, and it has to be stamped with the same bars the elite series is.
 */
export const fetchOkxContractRatio = (
  {
    instId,
    period = '5m',
  }: {
    instId: string
    period?: RubikPeriod
  },
  options?: RequestOptions,
): Promise<OkxRatio[]> =>
  okxProxyGet(
    '/rubik/stat/contracts/long-short-account-ratio-contract',
    {
      instId,
      period,
    },
    options,
  )

/**
 * The top traders' positions, longs over shorts, weighted by size.
 *
 * Weighted rather than counted, which is what makes it worth putting next to the
 * one above: the crowd figure is a show of hands and this one is a show of
 * money, so the two disagreeing is a real disagreement and not two views of the
 * same accounts.
 */
export const fetchOkxTopTraderPositionRatio = (
  {
    instId,
    period = '5m',
  }: {
    instId: string
    period?: RubikPeriod
  },
  options?: RequestOptions,
): Promise<OkxRatio[]> =>
  okxProxyGet(
    '/rubik/stat/contracts/long-short-position-ratio-contract-top-trader',
    { instId, period },
    options,
  )

/**
 * `[ts, sellVol, buyVol]`, newest first, stamped with the bar's open. Sell
 * before buy is the exchange's order and not a typo — it is checked against the
 * candles for the same bars, where the second column is the one that moves with
 * the return.
 */
export type OkxTakerVolumeRow = [ts: string, sellVol: string, buyVol: string]

/**
 * Which side the market orders were on, per bar. The candle series says how much
 * changed hands and the price says which way it went, but neither says who was
 * crossing the spread to make it happen — a bar that rose on seventy percent
 * sell-side takers is somebody being absorbed, not somebody buying.
 *
 * Contract-level rather than the `ccy` endpoint next to it, so a USDT perpetual
 * and a USDC one are not handed the same reading. The head row is the bar
 * currently forming; 100 rows of five minutes is a little over eight hours,
 * which is the same window the momentum baseline is taken over.
 */
export const fetchOkxTakerVolume = (
  {
    instId,
    period = '5m',
    limit = 100,
  }: {
    instId: string
    period?: RubikPeriod
    limit?: number
  },
  options?: RequestOptions,
): Promise<OkxTakerVolumeRow[]> =>
  okxProxyGet(
    '/rubik/stat/taker-volume-contract',
    { instId, period, limit },
    options,
  )

type OkxFundingRateHistoryRow = {
  instId: string
  fundingRate: string
  realizedRate: string
  fundingTime: string
}

/**
 * Realised funding, newest first. The live channel only carries the current
 * rate, so this is what says whether that rate is normal for this instrument:
 * 100 rows at one settlement every eight hours is roughly a month.
 */
export const fetchOkxFundingRateHistory = (
  {
    instId,
    limit = 100,
  }: {
    instId: string
    limit?: number
  },
  options?: RequestOptions,
): Promise<OkxFundingRateHistoryRow[]> =>
  okxGet<OkxFundingRateHistoryRow[]>(
    '/public/funding-rate-history',
    { instId, limit },
    options,
  )

/** `[ts, oi, oiCcy, oiUsd]`, newest first. */
export type OkxOpenInterestHistoryRow = [
  ts: string,
  oi: string,
  oiCcy: string,
  oiUsd: string,
]

/**
 * Open interest per settlement bar, newest first. The live channel carries only
 * the current figure, and a level on its own says nothing — it is the change
 * across the session that says whether a price move is new money or an exit.
 *
 * Hourly, because the reference point is a session open and every open the
 * board offers falls on the hour. 100 rows is a little over four days, which
 * covers the longest window (24h) with room for a gap in the series.
 *
 * The endpoint caps at 100 rows whatever is asked for, so a window longer than
 * 100 bars of the requested period has to be asked for at a coarser one.
 */
export const fetchOkxOpenInterestHistory = async (
  {
    instId,
    period = '1H',
    limit = 100,
  }: {
    instId: string
    period?: RubikPeriod
    limit?: number
  },
  options?: RequestOptions,
): Promise<OkxOpenInterestHistoryRow[]> => {
  const [rows, splits] = await Promise.all([
    okxProxyGet<OkxOpenInterestHistoryRow[]>(
      '/rubik/stat/contracts/open-interest-history',
      {
        instId,
        period,
        limit,
      },
      options,
    ),
    fetchOkxSplits(instId),
  ])
  if (!Array.isArray(rows) || !splits.length) return rows
  return adjustOpenInterestForSplits(rows, period, splits)
}

export const fetchOkxInstruments = async (
  options?: RequestOptions,
): Promise<OkxInstrument[]> => {
  const instruments = await okxGet<OkxInstrument[]>(
    '/public/instruments',
    { instType: 'SWAP' },
    options,
  )
  if (Array.isArray(instruments)) {
    equityInstIds = new Set(
      instruments
        .filter((inst) => inst.instCategory === EQUITY_INST_CATEGORY)
        .map((inst) => inst.instId),
    )
  }
  return instruments
}

/**
 * Shared pacing for `/market/candles` across the 1m board poller, 30m momentum
 * baseline, 60m daily stats, 5m journal backfill, and interactive detail
 * dialogs. OKX allows 40 req/2s per IP; a 60ms spacing (~16 req/s) keeps cold
 * starts well below the ceiling while `priority: 'high'` lets interactive
 * detail views jump ahead of background loops.
 */
const CANDLES_INTERVAL_MS = 60
const candlesLimiter = new FetchLimiter(
  (
    params: Record<string, string | number | boolean | undefined>,
    signal?: AbortSignal,
  ) => okxGet<OkxKline[]>('/market/candles', params, { signal }),
  CANDLES_INTERVAL_MS,
)

/**
 * Candles, newest first, the newest of them still forming.
 *
 * Always requested with `adjust=forward` so stock perpetuals stay continuous
 * across stock splits (pre-split OHLC divided by split ratio, coin volume
 * scaled up proportionally). Non-equity contracts ignore the flag cleanly.
 *
 * No session cut. It used to take an `openTime` and paginate from that
 * session's open, which made the series a different length at every hour of the
 * day — and the statistics read off it need a fixed number of bars, not a
 * fixed starting point. Whoever wants a session slices for one.
 */
export const fetchOkxKlines = (
  {
    instId,
    period = Period.MINUTE_15,
    limit = 96,
    after,
    before,
  }: {
    instId: string
    period?: Period
    /** Capped at 300 by the endpoint. */
    limit?: number
    after?: string
    before?: string
  },
  options?: RequestOptions,
): Promise<OkxKline[]> =>
  candlesLimiter.enqueue(
    [
      {
        instId,
        bar: period,
        limit,
        adjust: 'forward',
        ...(after ? { after } : {}),
        ...(before ? { before } : {}),
      },
      options?.signal,
    ],
    options,
  )

/** Historical candles for windows older than `/market/candles` holds. */
export const fetchOkxHistoryKlines = (
  {
    instId,
    period = Period.MINUTE_5,
    limit = 300,
    after,
    before,
  }: {
    instId: string
    period?: Period
    limit?: number
    after?: string
    before?: string
  },
  options?: RequestOptions,
): Promise<OkxKline[]> =>
  okxGet<OkxKline[]>(
    '/market/history-candles',
    {
      instId,
      bar: period,
      limit,
      adjust: 'forward',
      ...(after ? { after } : {}),
      ...(before ? { before } : {}),
    },
    options,
  )

/** Single-instrument live order book depth snapshot (top N levels per side). */
export const fetchOkxOrderBook = (
  instId: string,
  sz = 20,
  options?: RequestOptions,
): Promise<OkxOrderBook[]> =>
  okxGet<OkxOrderBook[]>('/market/books', { instId, sz }, options)

/** Single-instrument live ticker snapshot for on-demand un-watched detail views. */
export const fetchOkxTicker = (
  instId: string,
  options?: RequestOptions,
): Promise<OkxTicker[]> =>
  okxGet<OkxTicker[]>('/market/ticker', { instId }, options)

/** Single-instrument current funding rate & next settlement timestamp. */
export const fetchOkxFundingRate = (
  instId: string,
  options?: RequestOptions,
): Promise<OkxFundingRate[]> =>
  okxGet<OkxFundingRate[]>('/public/funding-rate', { instId }, options)

/** Single-instrument live open interest snapshot. */
export const fetchOkxOpenInterest = (
  instId: string,
  options?: RequestOptions,
): Promise<OkxOpenInterest[]> =>
  okxGet<OkxOpenInterest[]>(
    '/public/open-interest',
    { instType: 'SWAP', instId },
    options,
  )

/**
 * Single-request snapshot of every SWAP ticker on OKX. Used by light background
 * alert mode so hidden/sleeping Safari tabs can close the high-frequency
 * WebSocket while still evaluating price-level and signal alerts every 15s.
 */
export const fetchOkxAllTickers = (
  options?: RequestOptions,
): Promise<OkxTicker[]> =>
  okxGet<OkxTicker[]>('/market/tickers', { instType: 'SWAP' }, options)

/** Single-request snapshot of every SWAP contract's live open interest. */
export const fetchOkxAllOpenInterest = (
  options?: RequestOptions,
): Promise<OkxOpenInterest[]> =>
  okxGet<OkxOpenInterest[]>(
    '/public/open-interest',
    { instType: 'SWAP' },
    options,
  )

/** Single-request snapshot of every USDT spot index price. */
export const fetchOkxAllIndexTickers = (
  options?: RequestOptions,
): Promise<OkxIndexTicker[]> =>
  okxGet<OkxIndexTicker[]>(
    '/market/index-tickers',
    { quoteCcy: 'USDT' },
    options,
  )
