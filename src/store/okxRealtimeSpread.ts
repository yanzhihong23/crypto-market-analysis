/**
 * What the book is charging to cross it, and what this instrument's book
 * usually charges over the last 30 minutes.
 */

import type { Baseline } from '../utils/signals'

import { createRollingBaselineStore } from './createRollingBaselineStore'

export const SPREAD_WINDOW_MS = 1000 * 60 * 30

export interface SpreadRead {
  /** Ask over bid as a share of the mid, in basis points. */
  bps: number
  /**
   * What this instrument's book has been charging over the window, excluding
   * the newest samples the current reading is made of.
   */
  baseline: Baseline | null
}

const store = createRollingBaselineStore<SpreadRead>({
  windowMs: SPREAD_WINDOW_MS,
  sampleIntervalMs: 5000,
  currentSamples: 6,
  baselineRecomputeEvery: 6,
  anyFlushMs: 2000,
  toRead: (bps, baseline) => ({ bps, baseline }),
})

export const recordOkxSpread = (
  instId: string,
  bid: number,
  ask: number,
  ts: number,
) => {
  // A crossed or half-quoted book is a mid-update snapshot, not a wide book.
  if (!(bid > 0) || !(ask > 0) || ask < bid || !Number.isFinite(ts)) return
  const mid = (ask + bid) / 2
  const bps = ((ask - bid) / mid) * 10000
  store.recordSample(instId, bps, ts)
}

export const getOkxSpread = store.get

export const subscribeOkxSpread = store.subscribe

export const subscribeOkxSpreadAny = store.subscribeAny

export const removeOkxSpread = store.remove
