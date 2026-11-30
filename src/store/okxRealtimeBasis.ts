/**
 * Rolling 30-minute memory of perpetual-vs-spot-index basis, in percent.
 *
 * A fixed 0.15% band works well on BTC/ETH/SOL, but permanently flags thin
 * alts whose steady-state discount sits around -0.17% and off-hours stock/metal
 * perpetuals whose spot index is stationary over weekends. Measuring basis
 * against its own recent 30-minute baseline suppresses chronic steady discounts
 * while still catching sudden basis blowouts.
 */

import type { Baseline } from '../utils/signals'

import { createRollingBaselineStore } from './createRollingBaselineStore'

export const BASIS_WINDOW_MS = 1000 * 60 * 30

export interface BasisRead {
  /** Median perpetual-vs-index basis over the last ~30s, in percent. */
  percent: number
  /** Rolling 30-minute baseline excluding the newest current window. */
  baseline: Baseline | null
}

const store = createRollingBaselineStore<BasisRead>({
  windowMs: BASIS_WINDOW_MS,
  sampleIntervalMs: 5000,
  currentSamples: 6,
  baselineRecomputeEvery: 6,
  anyFlushMs: 2000,
  toRead: (percent, baseline) => ({ percent, baseline }),
})

export const recordOkxBasis = (
  instId: string,
  last: number,
  indexPrice: number,
  ts: number,
) => {
  if (!(last > 0) || !(indexPrice > 0) || !Number.isFinite(ts)) return
  const basis = ((last - indexPrice) / indexPrice) * 100
  store.recordSample(instId, basis, ts)
}

export const getOkxBasis = store.get

export const subscribeOkxBasis = store.subscribe

export const subscribeOkxBasisAny = store.subscribeAny

export const removeOkxBasis = store.remove
