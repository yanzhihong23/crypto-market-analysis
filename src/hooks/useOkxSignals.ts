import { useRef } from 'react'

import { readSignalInput } from '../store/okxSignalInput'
import { readBackdrop } from '../store/okxBackdropInput'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { collectSignals } from '../utils/detectors'
import { type FlagState, type Signal, flagStateOf } from '../utils/signals'
import type { Backdrop } from '../utils/backdrop'
import { useMessages } from '../i18n'

import { useOkxIndexPrice, useOkxSeriesChange } from './useOkxSeries'
import { useOkxBasisRead } from './useOkxBasis'
import { useOkxSpreadRead } from './useOkxSpread'
import { useOkxLiquidationRead } from './useOkxLiquidation'
import { useOkxOpenInterest } from './useOkxOpenInterest'
import useOkxTicker from './useOkxTicker'
import {
  useBenchmarkDaily,
  useBetaBaseline,
  useCoil,
  useDailyOiPercentile,
  useDailyStats,
  useDivergence,
  useFundingBaseline,
  useFundingCarry,
  useFundingPrev,
  useFundingRate,
  useFundingShiftBaseline,
  useKlineData,
  useMomentumBaseline,
  useOiChangeBaseline,
  useRatio,
  useTakerFlow,
} from './useTickerField'

const EMPTY_SIGNALS: Signal[] = []

const sameSignals = (a: Signal[], b: Signal[]): boolean => {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    const x = a[i]
    const y = b[i]
    if (
      x.kind !== y.kind ||
      x.label !== y.label ||
      x.detail !== y.detail ||
      x.deviation !== y.deviation ||
      x.direction !== y.direction
    ) {
      return false
    }
  }
  return true
}

const sameFlag = (a: FlagState | null, b: FlagState | null): boolean => {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.headline === b.headline &&
    a.tier === b.tier &&
    a.regime === b.regime &&
    a.direction === b.direction &&
    sameSignals(a.reasons, b.reasons)
  )
}

const sameBackdrop = (a: Backdrop, b: Backdrop): boolean => {
  if (a === b) return true
  if (a.rangePosition !== b.rangePosition) return false
  if (
    a.relative?.excess30d !== b.relative?.excess30d ||
    a.relative?.excess7d !== b.relative?.excess7d
  ) {
    return false
  }
  if (a.readings.length !== b.readings.length) return false
  for (let i = 0; i < a.readings.length; i++) {
    const x = a.readings[i]
    const y = b.readings[i]
    if (x.kind !== y.kind || x.label !== y.label || x.detail !== y.detail) {
      return false
    }
  }
  return true
}

/**
 * Everything unusual about one instrument, its medium-term backdrop, and
 * whether the signals add up to a ring.
 *
 * The calls below are subscriptions and nothing else — their values are read
 * back off the store by `readSignalInput` and `readBackdrop`, which is also how
 * the alert pass gets them. Assembling the inputs in one place is what keeps
 * the ring and the alert from being two implementations of the same rule.
 *
 * Outputs are referentially stabilized against the previous render so memoized
 * card children (`OkxMarketMetrics`, `SignalPulse`) skip re-rendering on
 * routine 150ms ticker ticks that did not change any signal.
 */
export default function useOkxSignals(instId: string) {
  const t = useMessages()

  const ticker = useOkxTicker(instId)
  useOkxIndexPrice(instId)
  useDailyStats(instId)
  useDailyOiPercentile(instId)
  useFundingCarry(instId)
  useBenchmarkDaily()
  useKlineData(instId)
  useRatio(instId)
  useDivergence(instId)
  useTakerFlow(instId)
  useFundingRate(instId)
  useFundingBaseline(instId)
  useFundingShiftBaseline(instId)
  useFundingPrev(instId)
  useMomentumBaseline(instId)
  useBetaBaseline(instId)
  useCoil(instId)
  useOiChangeBaseline(instId)
  useOkxSeriesChange(instId)
  useOkxBasisRead(instId)
  useOkxSpreadRead(instId)
  useOkxLiquidationRead(instId)
  useOkxOpenInterest(instId)
  // Recompute relative strength when a card moves to another peer group.
  useWatchlistStore((state) => state.symbolGroup[instId])
  useWatchlistStore((state) => state.groups)

  const prevRef = useRef<{
    instId: string
    signals: Signal[]
    flag: FlagState | null
    backdrop: Backdrop
  } | null>(null)

  const rawSignals = collectSignals(readSignalInput(instId), t)
  const nextSignals = rawSignals.length ? rawSignals : EMPTY_SIGNALS
  const nextBackdrop = readBackdrop(instId, t)
  const nextFlag = flagStateOf(nextSignals, t, nextBackdrop.readings)

  const prev = prevRef.current
  if (prev && prev.instId === instId) {
    const signals = sameSignals(prev.signals, nextSignals)
      ? prev.signals
      : nextSignals
    const backdrop = sameBackdrop(prev.backdrop, nextBackdrop)
      ? prev.backdrop
      : nextBackdrop
    const flag = sameFlag(prev.flag, nextFlag) ? prev.flag : nextFlag
    prevRef.current = { instId, signals, flag, backdrop }
    return { ticker, signals, flag, backdrop }
  }

  prevRef.current = {
    instId,
    signals: nextSignals,
    flag: nextFlag,
    backdrop: nextBackdrop,
  }
  return {
    ticker,
    signals: nextSignals,
    flag: nextFlag,
    backdrop: nextBackdrop,
  }
}
