import { useCallback, useRef, useSyncExternalStore } from 'react'

import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { scheduleUiFlush } from '../store/uiFrameScheduler'
import { SortBy } from '../types/okx'

type MarketState = ReturnType<typeof useOkxMarketStore.getState>
type Listener = () => void

type InstRecordField =
  | 'volCcyQuote'
  | 'ratio'
  | 'takerFlow'
  | 'divergence'
  | 'fundingRate'
  | 'fundingTime'
  | 'fundingBaseline'
  | 'fundingShiftBaseline'
  | 'fundingPrev'
  | 'fundingCarry'
  | 'momentumBaseline'
  | 'coil'
  | 'betaBaseline'
  | 'oiChangeBaseline'
  | 'openInterestOpen'
  | 'klineData'
  | 'dailyStats'
  | 'dailyOiPercentile'

type TopLevelField = 'benchmarkDaily' | 'volCcyQuote' | 'ratio' | 'fundingRate'

const dirtyListeners = new Set<Listener>()
const instFieldListeners = new Map<
  InstRecordField,
  Map<string, Set<Listener>>
>()
const topLevelListeners = new Map<TopLevelField, Set<Listener>>()

let storeUnsubscribe: (() => void) | null = null
let activeSubscriberCount = 0

const flushListeners = () => {
  const batch = [...dirtyListeners]
  dirtyListeners.clear()
  for (const listener of batch) {
    listener()
  }
}

const markDirty = (listener: Listener) => {
  dirtyListeners.add(listener)
  scheduleUiFlush(flushListeners)
}

/**
 * Single shared Zustand subscription for all per-instrument and sort-field
 * hooks.
 *
 * On a 40-card board, registering one `useOkxMarketStore.subscribe` per hook call
 * ran ~1,000+ callbacks synchronously on every store write. Checking only the
 * top-level slices whose references actually changed reduces dispatch work to
 * the handful of cards touched by that write.
 */
const ensureStoreSubscription = () => {
  if (storeUnsubscribe) return
  storeUnsubscribe = useOkxMarketStore.subscribe((state, prevState) => {
    for (const [field, byInst] of instFieldListeners) {
      const nextRec = state[field] as Record<string, unknown>
      const prevRec = prevState[field] as Record<string, unknown>
      if (nextRec === prevRec) continue
      for (const [instId, listeners] of byInst) {
        if (!Object.is(nextRec[instId], prevRec[instId])) {
          listeners.forEach(markDirty)
        }
      }
    }

    for (const [field, listeners] of topLevelListeners) {
      if (!Object.is(state[field], prevState[field])) {
        listeners.forEach(markDirty)
      }
    }
  })
}

const releaseStoreSubscription = () => {
  if (activeSubscriberCount === 0 && storeUnsubscribe) {
    storeUnsubscribe()
    storeUnsubscribe = null
  }
}

const subscribeInstRecord = (
  field: InstRecordField,
  instId: string,
  listener: Listener,
) => {
  let byInst = instFieldListeners.get(field)
  if (!byInst) {
    byInst = new Map()
    instFieldListeners.set(field, byInst)
  }
  let listeners = byInst.get(instId)
  if (!listeners) {
    listeners = new Set()
    byInst.set(instId, listeners)
  }
  listeners.add(listener)
  activeSubscriberCount += 1
  ensureStoreSubscription()

  return () => {
    dirtyListeners.delete(listener)
    listeners?.delete(listener)
    if (listeners?.size === 0) {
      byInst?.delete(instId)
      if (byInst?.size === 0) {
        instFieldListeners.delete(field)
      }
    }
    activeSubscriberCount -= 1
    releaseStoreSubscription()
  }
}

const subscribeTopLevel = (field: TopLevelField, listener: Listener) => {
  let listeners = topLevelListeners.get(field)
  if (!listeners) {
    listeners = new Set()
    topLevelListeners.set(field, listeners)
  }
  listeners.add(listener)
  activeSubscriberCount += 1
  ensureStoreSubscription()

  return () => {
    dirtyListeners.delete(listener)
    listeners?.delete(listener)
    if (listeners?.size === 0) {
      topLevelListeners.delete(field)
    }
    activeSubscriberCount -= 1
    releaseStoreSubscription()
  }
}

function useInstRecordField<K extends InstRecordField>(
  field: K,
  instId: string,
): MarketState[K][string] {
  const subscribe = useCallback(
    (listener: Listener) => subscribeInstRecord(field, instId, listener),
    [field, instId],
  )
  const getSnapshot = useCallback(
    () => useOkxMarketStore.getState()[field][instId] as MarketState[K][string],
    [field, instId],
  )
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export const useVolCcyQuote = (instId: string) =>
  useInstRecordField('volCcyQuote', instId)

export const useRatio = (instId: string) => useInstRecordField('ratio', instId)

export const useTakerFlow = (instId: string) =>
  useInstRecordField('takerFlow', instId)

export const useDivergence = (instId: string) =>
  useInstRecordField('divergence', instId)

export const useFundingRate = (instId: string) =>
  useInstRecordField('fundingRate', instId)

export const useFundingTime = (instId: string) =>
  useInstRecordField('fundingTime', instId)

export const useFundingBaseline = (instId: string) =>
  useInstRecordField('fundingBaseline', instId)

export const useFundingShiftBaseline = (instId: string) =>
  useInstRecordField('fundingShiftBaseline', instId)

export const useFundingPrev = (instId: string) =>
  useInstRecordField('fundingPrev', instId)

export const useMomentumBaseline = (instId: string) =>
  useInstRecordField('momentumBaseline', instId)

export const useCoil = (instId: string) => useInstRecordField('coil', instId)

export const useOiChangeBaseline = (instId: string) =>
  useInstRecordField('oiChangeBaseline', instId)

export const useOpenInterestOpen = (instId: string) =>
  useInstRecordField('openInterestOpen', instId)

export const useKlineData = (instId: string) =>
  useInstRecordField('klineData', instId)

export const useBetaBaseline = (instId: string) =>
  useInstRecordField('betaBaseline', instId)

export const useDailyStats = (instId: string) =>
  useInstRecordField('dailyStats', instId)

export const useDailyOiPercentile = (instId: string) =>
  useInstRecordField('dailyOiPercentile', instId)

export const useFundingCarry = (instId: string) =>
  useInstRecordField('fundingCarry', instId)

export function useBenchmarkDaily() {
  const subscribe = useCallback(
    (listener: Listener) => subscribeTopLevel('benchmarkDaily', listener),
    [],
  )
  const getSnapshot = useCallback(
    () => useOkxMarketStore.getState().benchmarkDaily,
    [],
  )
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/**
 * Visibility- and frame-gated sort values for `OkxTickerGrid`.
 *
 * The default sort is `SortBy.VOLUME`, which is updated once per symbol every
 * minute by `useOkxKlinesUpdater`. Without frame gating, every single symbol
 * write re-sorted and re-rendered the grid 40 times a minute even in a hidden
 * tab.
 */
export function useTickerSortValues(sortBy: SortBy, instIds: string[]) {
  const snapshotRef = useRef<string[] | null>(null)

  const readValues = useCallback(
    (state: MarketState): string[] | null => {
      if (sortBy === SortBy.VOLUME) {
        return instIds.map((id) => state.volCcyQuote[id] ?? '0')
      }
      if (sortBy === SortBy.RATIO) {
        return instIds.map((id) => state.ratio[id]?.value ?? '0')
      }
      if (sortBy === SortBy.FUNDING) {
        return instIds.map((id) => {
          const val = Math.abs(Number(state.fundingRate[id]))
          return Number.isFinite(val) ? String(val) : '0'
        })
      }
      return null
    },
    [instIds, sortBy],
  )

  const subscribe = useCallback(
    (listener: Listener) => {
      if (sortBy === SortBy.VOLUME) {
        return subscribeTopLevel('volCcyQuote', listener)
      }
      if (sortBy === SortBy.RATIO) {
        return subscribeTopLevel('ratio', listener)
      }
      if (sortBy === SortBy.FUNDING) {
        return subscribeTopLevel('fundingRate', listener)
      }
      return () => {}
    },
    [sortBy],
  )

  const getSnapshot = useCallback(() => {
    const next = readValues(useOkxMarketStore.getState())
    const prev = snapshotRef.current
    if (next === null) {
      snapshotRef.current = null
      return null
    }
    if (
      prev !== null &&
      prev.length === next.length &&
      prev.every((value, index) => value === next[index])
    ) {
      return prev
    }
    snapshotRef.current = next
    return next
  }, [readValues])

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
