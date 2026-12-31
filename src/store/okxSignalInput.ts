/**
 * One instrument's readings, gathered from the three places they live.
 *
 * They live in three places for good reasons — the fast ones stay out of the
 * persisted store, the slow yardsticks stay in it, the five-minute buffer is its
 * own thing — and a caller that had to know which was which would be a caller
 * that could get it wrong. Both callers there are come through here instead, so
 * the ring a card draws and the alert that interrupts you are computed from
 * identical inputs by definition rather than by review.
 */

import type { SignalInput } from '../utils/detectors'

import {
  boardMedianPricePercent,
  getOkxIndexPrice,
  getOkxSeriesChange,
  indexInstIdOf,
  marketMove,
} from './okxRealtimeSeries'
import { getOkxLiquidation } from './okxRealtimeLiquidation'
import { getOkxBasis } from './okxRealtimeBasis'
import { getOkxSpread } from './okxRealtimeSpread'
import {
  getOkxLatestTicker,
  getOkxOpenInterestSnapshot,
} from './okxRealtimeTicker'
import { useOkxMarketStore } from './useOkxMarketStore'
import { peerInstIdsOf, useWatchlistStore } from './useWatchlistStore'

export function readSignalFrame(
  instId: string,
  {
    boardPercent,
    now = Date.now(),
  }: { boardPercent?: number | null; now?: number } = {},
) {
  const state = useOkxMarketStore.getState()
  const watchlist = useWatchlistStore.getState()
  const ticker = getOkxLatestTicker(instId)
  const change = getOkxSeriesChange(instId)
  const basis = getOkxBasis(instId)
  const spread = getOkxSpread(instId)

  const price = marketMove(instId, now)
  const move =
    price.observedPrice !== undefined &&
    (price.observedPrice !== Number(ticker?.last) ||
      price.observedAt !== Number(ticker?.ts))
      ? { moveUnavailable: 'mismatch' as const, marketDirection: undefined }
      : price
  const input: SignalInput = {
    last: Number(ticker?.last),
    high24h: Number(ticker?.high24h),
    low24h: Number(ticker?.low24h),
    klines: state.klineData[instId],
    pricePercent: 'observedMovePct' in move ? move.observedMovePct : null,
    oiPercent: change?.oiPercent,
    liquidation: getOkxLiquidation(instId),
    // The live figure off the socket rather than the session open the chip is
    // drawn against: what was closed out is being sized against what is open
    // now, not against what was open this morning.
    openInterest: Number(getOkxOpenInterestSnapshot(instId)),
    // Measured against peers in the same watchlist group so crypto majors are
    // not compared against commodities or stock perpetuals.
    boardPercent:
      boardPercent === undefined
        ? boardMedianPricePercent(peerInstIdsOf(instId, watchlist), now)
        : boardPercent,
    momentumBaseline: state.momentumBaseline[instId],
    betaBaseline: state.betaBaseline[instId],
    coil: state.coil[instId],
    daily: state.dailyStats[instId],
    oiChangeBaseline: state.oiChangeBaseline[instId],
    ratioDeviation: state.ratio[instId]?.deviation,
    divergenceDeviation: state.divergence[instId]?.deviation,
    takerImbalance: state.takerFlow[instId]?.imbalance,
    takerDeviation: state.takerFlow[instId]?.deviation,
    spreadBps: spread?.bps,
    spreadBaseline: spread?.baseline,
    fundingRate: state.fundingRate[instId],
    fundingBaseline: state.fundingBaseline[instId],
    fundingShiftBaseline: state.fundingShiftBaseline[instId],
    fundingPrev: state.fundingPrev[instId],
    indexPrice: getOkxIndexPrice(indexInstIdOf(instId)),
    basisPercent: basis?.percent,
    basisBaseline: basis?.baseline,
    now,
  }
  const ratio = state.ratio[instId]
  const taker = state.takerFlow[instId]
  const divergence = state.divergence[instId]
  return {
    evidence: () => ({
      polls: {
        ratio: ratio && { ...ratio, reading: Number(ratio.value) },
        taker: taker && { ...taker, reading: taker.imbalance },
        divergence: divergence && { ...divergence, reading: divergence.gap },
      },
      baselineUpdatedAt: {
        momentum: state.momentumBaselineAt[instId],
        daily: state.dailyStatsAt[instId],
        funding: state.fundingBaselineAt[instId],
      },
    }),
    input,
    move,
    tickerAt: ticker?.ts ? Number(ticker.ts) : undefined,
    oiWindow: change?.oiWindow,
  }
}

export function readSignalInput(
  instId: string,
  options?: Parameters<typeof readSignalFrame>[1],
): SignalInput {
  return readSignalFrame(instId, options).input
}
