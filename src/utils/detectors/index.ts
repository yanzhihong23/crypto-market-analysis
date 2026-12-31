import type { Messages } from '../../i18n/en'
import { klineStatsOf } from '../klineStats'
import type { Signal } from '../signals'

import {
  liquidationSignal,
  openInterestSignal,
  takerFlowSignal,
  volumeSignal,
} from './flow'
import {
  basisSignal,
  divergenceSignal,
  fundingShiftSignal,
  fundingSignal,
  ratioSignal,
  spreadSignal,
} from './positioning'
import {
  breakoutSignal,
  compressionSignal,
  momentumSignal,
  rangeBreakSignal,
  rejectionSignal,
  strengthSignal,
  volatilitySignal,
} from './price'
import type { SignalInput } from './shared'

export type { SignalInput } from './shared'

export {
  breakoutSignal,
  compressionSignal,
  momentumSignal,
  rangeBreakSignal,
  rejectionSignal,
  strengthSignal,
  volatilitySignal,
} from './price'

export {
  liquidationSignal,
  openInterestSignal,
  takerFlowSignal,
  volumeSignal,
} from './flow'

export {
  basisSignal,
  divergenceSignal,
  fundingShiftSignal,
  fundingSignal,
  ratioSignal,
  spreadSignal,
} from './positioning'

/**
 * Every reading that is currently out of range, in the order they are worth
 * reading in. Nothing here weighs them — `flagStateOf` does that — so a caller
 * that only wants to colour one chip can look for one kind and ignore the rest.
 */
export function collectSignals(input: SignalInput, t: Messages): Signal[] {
  const stats = input.stats ?? klineStatsOf(input.klines)

  return [
    momentumSignal(
      {
        pricePercent: input.pricePercent,
        baseline: input.momentumBaseline,
      },
      t,
    ),
    volatilitySignal({ stats }, t),
    compressionSignal({ coil: input.coil }, t),
    rangeBreakSignal({ last: input.last, daily: input.daily }, t),
    breakoutSignal(
      {
        last: input.last,
        high24h: input.high24h,
        low24h: input.low24h,
        daily: input.daily,
      },
      t,
    ),
    rejectionSignal({ stats }, t),
    strengthSignal(
      {
        pricePercent: input.pricePercent,
        boardPercent: input.boardPercent,
        baseline: input.momentumBaseline,
        betaBaseline: input.betaBaseline,
      },
      t,
    ),
    volumeSignal({ stats, now: input.now }, t),
    takerFlowSignal(
      {
        imbalance: input.takerImbalance,
        deviation: input.takerDeviation,
      },
      t,
    ),
    liquidationSignal(
      {
        liquidation: input.liquidation,
        openInterest: input.openInterest,
      },
      t,
    ),
    openInterestSignal(
      {
        oiPercent: input.oiPercent,
        pricePercent: input.pricePercent,
        baseline: input.oiChangeBaseline,
        liquidation: input.liquidation,
        openInterest: input.openInterest,
      },
      t,
    ),
    ratioSignal({ deviation: input.ratioDeviation }, t),
    divergenceSignal({ deviation: input.divergenceDeviation }, t),
    fundingSignal(
      {
        rate: input.fundingRate,
        baseline: input.fundingBaseline,
      },
      t,
    ),
    fundingShiftSignal(
      {
        rate: input.fundingRate,
        previous: input.fundingPrev,
        baseline: input.fundingShiftBaseline,
      },
      t,
    ),
    basisSignal(
      {
        last: input.last,
        indexPrice: input.indexPrice,
        basisPercent: input.basisPercent,
        baseline: input.basisBaseline,
      },
      t,
    ),
    spreadSignal({ bps: input.spreadBps, baseline: input.spreadBaseline }, t),
  ].filter((signal): signal is Signal => signal !== null)
}

/** The one that owns a chip, when it is firing. */
export function signalOf(signals: Signal[], kind: Signal['kind']) {
  return signals.find((signal) => signal.kind === kind)
}
