import { type Baseline, baselineOf, medianOf } from '../utils/signals'

import { scheduleUiFlush } from './uiFrameScheduler'

type Listener = () => void
type AnyListener = (instIds: readonly string[]) => void

interface Sample {
  ts: number
  value: number
}

export interface RollingBaselineOptions<TRead> {
  windowMs: number
  sampleIntervalMs: number
  currentSamples: number
  baselineRecomputeEvery: number
  minHistorySamples?: number
  anyFlushMs: number
  toRead: (current: number, baseline: Baseline | null) => TRead
}

/**
 * Shared rolling-window store for live series that build their own baseline
 * from arriving websocket samples (perpetual basis and bid-ask spread).
 *
 * Keeps stable snapshot object identity for `useSyncExternalStore`, gates UI
 * notifications on `uiFrameScheduler` so hidden tabs do zero React work, and
 * coalesces whole-board alert notifications on a separate timer.
 */
export function createRollingBaselineStore<TRead>({
  windowMs,
  sampleIntervalMs,
  currentSamples,
  baselineRecomputeEvery,
  minHistorySamples = 20,
  anyFlushMs,
  toRead,
}: RollingBaselineOptions<TRead>) {
  const retainMs = windowMs + sampleIntervalMs
  const samples = new Map<string, Sample[]>()
  const reads = new Map<string, TRead>()
  const baselineTicks = new Map<string, number>()
  const baselineCache = new Map<string, Baseline | null>()
  const listeners = new Map<string, Set<Listener>>()
  const anyListeners = new Set<AnyListener>()
  const dirtyUi = new Set<string>()
  const dirtyAny = new Set<string>()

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

  const scheduleAnyNotify = (instId: string) => {
    dirtyAny.add(instId)
    if (anyFlushTimer) return
    anyFlushTimer = setTimeout(() => {
      anyFlushTimer = undefined
      const batch = [...dirtyAny]
      dirtyAny.clear()
      anyListeners.forEach((listener) => listener(batch))
    }, anyFlushMs)
  }

  const recompute = (instId: string) => {
    const buffer = samples.get(instId)
    if (!buffer?.length) return

    const currentStart = Math.max(0, buffer.length - currentSamples)
    const currentValues: number[] = []
    for (let i = currentStart; i < buffer.length; i++) {
      currentValues.push(buffer[i].value)
    }

    const current = medianOf(currentValues)
    if (current === null) return

    const prevBaseline = baselineCache.get(instId) ?? null
    const ticks = (baselineTicks.get(instId) ?? 0) + 1
    let baseline: Baseline | null = prevBaseline

    if (currentStart < minHistorySamples) {
      baseline = null
      baselineTicks.set(instId, 0)
    } else if (baseline === null || ticks >= baselineRecomputeEvery) {
      const historyValues: number[] = []
      for (let i = 0; i < currentStart; i++) {
        historyValues.push(buffer[i].value)
      }
      baseline = baselineOf(historyValues)
      baselineTicks.set(instId, 0)
    } else {
      baselineTicks.set(instId, ticks)
    }

    baselineCache.set(instId, baseline)
    reads.set(instId, toRead(current, baseline))
    scheduleUiNotify(instId)
    scheduleAnyNotify(instId)
  }

  const recordSample = (instId: string, value: number, ts: number) => {
    if (!Number.isFinite(value) || !Number.isFinite(ts)) return

    let buffer = samples.get(instId)
    if (!buffer) {
      buffer = []
      samples.set(instId, buffer)
    }

    const latest = buffer[buffer.length - 1]
    if (latest && ts - latest.ts < sampleIntervalMs) return

    buffer.push({ ts, value })

    const cutoff = ts - retainMs
    while (buffer.length > 1 && buffer[0].ts < cutoff) buffer.shift()

    recompute(instId)
  }

  const get = (instId: string) => reads.get(instId)

  const subscribe = (instId: string, listener: Listener) => {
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

  const subscribeAny = (listener: AnyListener) => {
    anyListeners.add(listener)
    return () => {
      anyListeners.delete(listener)
    }
  }

  const remove = (instId: string) => {
    samples.delete(instId)
    reads.delete(instId)
    baselineTicks.delete(instId)
    baselineCache.delete(instId)
    dirtyUi.delete(instId)
    dirtyAny.delete(instId)
    listeners.get(instId)?.forEach((listener) => listener())
  }

  return { recordSample, get, subscribe, subscribeAny, remove }
}
