/**
 * Rolling 30-minute memory of perpetual-vs-spot-index basis, in percent.
 *
 * A fixed 0.15% band works well on BTC/ETH/SOL, but permanently flags thin
 * alts whose steady-state discount sits around -0.17% and off-hours stock/metal
 * perpetuals whose spot index is stationary over weekends. Measuring basis
 * against its own recent 30-minute baseline suppresses chronic steady discounts
 * while still catching sudden basis blowouts.
 */

import { type Baseline, baselineOf, medianOf } from '../utils/signals'

import { scheduleUiFlush } from './uiFrameScheduler'

export const BASIS_WINDOW_MS = 1000 * 60 * 30
const SAMPLE_INTERVAL_MS = 5000
const CURRENT_SAMPLES = 6
/** Recompute the 30-minute rolling baseline every ~30s instead of every 5s. */
const BASELINE_RECOMPUTE_EVERY = 6
const RETAIN_MS = BASIS_WINDOW_MS + SAMPLE_INTERVAL_MS

type Listener = () => void

interface Sample {
  ts: number
  value: number
}

export interface BasisRead {
  /** Median perpetual-vs-index basis over the last ~30s, in percent. */
  percent: number
  /** Rolling 30-minute baseline excluding the newest `CURRENT_SAMPLES`. */
  baseline: Baseline | null
}

const samples = new Map<string, Sample[]>()
const reads = new Map<string, BasisRead>()
const baselineTicks = new Map<string, number>()
const listeners = new Map<string, Set<Listener>>()
const anyListeners = new Set<Listener>()
const dirtyUi = new Set<string>()

const ANY_FLUSH_MS = 2000
let anyFlushTimer: ReturnType<typeof setTimeout> | undefined

const flushUi = () => {
  const batch = [...dirtyUi]
  dirtyUi.clear()
  for (const instId of batch) {
    listeners.get(instId)?.forEach((listener) => listener())
  }
}

const scheduleUiNotify = (instId: string) => {
  dirtyUi.add(instId)
  scheduleUiFlush(flushUi)
}

const scheduleAnyNotify = () => {
  if (anyFlushTimer) return
  anyFlushTimer = setTimeout(() => {
    anyFlushTimer = undefined
    anyListeners.forEach((listener) => listener())
  }, ANY_FLUSH_MS)
}

const recompute = (instId: string) => {
  const buffer = samples.get(instId)
  if (!buffer?.length) return

  const currentStart = Math.max(0, buffer.length - CURRENT_SAMPLES)
  const currentValues: number[] = []
  for (let i = currentStart; i < buffer.length; i++) {
    currentValues.push(buffer[i].value)
  }

  const percent = medianOf(currentValues)
  if (percent === null) return

  const prevRead = reads.get(instId)
  const ticks = (baselineTicks.get(instId) ?? 0) + 1
  const historyLen = currentStart
  let baseline: Baseline | null = prevRead?.baseline ?? null

  if (historyLen < 20) {
    baseline = null
    baselineTicks.set(instId, 0)
  } else if (baseline === null || ticks >= BASELINE_RECOMPUTE_EVERY) {
    const historyValues: number[] = []
    for (let i = 0; i < currentStart; i++) {
      historyValues.push(buffer[i].value)
    }
    baseline = baselineOf(historyValues)
    baselineTicks.set(instId, 0)
  } else {
    baselineTicks.set(instId, ticks)
  }

  reads.set(instId, { percent, baseline })
  scheduleUiNotify(instId)
  scheduleAnyNotify()
}

export const recordOkxBasis = (
  instId: string,
  last: number,
  indexPrice: number,
  ts: number,
) => {
  if (!(last > 0) || !(indexPrice > 0) || !Number.isFinite(ts)) return

  const basis = ((last - indexPrice) / indexPrice) * 100
  if (!Number.isFinite(basis)) return

  let buffer = samples.get(instId)
  if (!buffer) {
    buffer = []
    samples.set(instId, buffer)
  }

  const latest = buffer[buffer.length - 1]
  if (latest && ts - latest.ts < SAMPLE_INTERVAL_MS) return

  buffer.push({ ts, value: basis })

  const cutoff = ts - RETAIN_MS
  while (buffer.length > 1 && buffer[0].ts < cutoff) buffer.shift()

  recompute(instId)
}

export const getOkxBasis = (instId: string) => reads.get(instId)

export const subscribeOkxBasis = (instId: string, listener: Listener) => {
  let set = listeners.get(instId)
  if (!set) {
    set = new Set()
    listeners.set(instId, set)
  }
  set.add(listener)
  return () => {
    set?.delete(listener)
    if (set?.size === 0) listeners.delete(instId)
  }
}

export const subscribeOkxBasisAny = (listener: Listener) => {
  anyListeners.add(listener)
  return () => {
    anyListeners.delete(listener)
  }
}

export const removeOkxBasis = (instId: string) => {
  samples.delete(instId)
  reads.delete(instId)
  baselineTicks.delete(instId)
  dirtyUi.delete(instId)
  listeners.get(instId)?.forEach((listener) => listener())
}
