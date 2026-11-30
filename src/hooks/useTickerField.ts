import { useCallback, useRef, useSyncExternalStore } from 'react'

import { useTickerStore } from '../store/useTickerStore'
import { scheduleUiFlush } from '../store/uiFrameScheduler'
import { SortBy } from '../types/okx'

const dirtyListeners = new Set<() => void>()

const flushListeners = () => {
  const batch = [...dirtyListeners]
  dirtyListeners.clear()
  for (const listener of batch) {
    listener()
  }
}

const subscribeInstField = <T>(
  read: (state: ReturnType<typeof useTickerStore.getState>) => T,
) => {
  return (listener: () => void) => {
    const unsub = useTickerStore.subscribe((state, prevState) => {
      if (!Object.is(read(state), read(prevState))) {
        dirtyListeners.add(listener)
        scheduleUiFlush(flushListeners)
      }
    })
    return () => {
      dirtyListeners.delete(listener)
      unsub()
    }
  }
}

const getInstFieldSnapshot = <T>(
  read: (state: ReturnType<typeof useTickerStore.getState>) => T,
) => read(useTickerStore.getState())

export function useVolCcyQuote(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.volCcyQuote[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useRatio(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) => state.ratio[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useTakerFlow(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.takerFlow[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useDivergence(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.divergence[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useFundingRate(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.fundingRate[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useFundingTime(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.fundingTime[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useFundingBaseline(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.fundingBaseline[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useFundingShiftBaseline(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.fundingShiftBaseline[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useFundingPrev(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.fundingPrev[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useMomentumBaseline(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.momentumBaseline[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useCoil(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) => state.coil[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useOiChangeBaseline(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.oiChangeBaseline[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useOpenInterestOpen(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.openInterestOpen[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useKlineData(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.klineData[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useBetaBaseline(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.betaBaseline[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useDailyStats(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.dailyStats[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useDailyOiPercentile(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.dailyOiPercentile[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useFundingCarry(instId: string) {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) =>
      state.fundingCarry[instId],
    [instId],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function useBenchmarkDaily() {
  const read = useCallback(
    (state: ReturnType<typeof useTickerStore.getState>) => state.benchmarkDaily,
    [],
  )
  const subscribe = useCallback(
    (listener: () => void) => subscribeInstField(read)(listener),
    [read],
  )
  const getSnapshot = useCallback(() => getInstFieldSnapshot(read), [read])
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
    (state: ReturnType<typeof useTickerStore.getState>): string[] | null => {
      if (sortBy === SortBy.VOLUME) {
        return instIds.map((id) => state.volCcyQuote[id] ?? '0')
      }
      if (sortBy === SortBy.RATIO) {
        return instIds.map((id) => state.ratio[id]?.value ?? '0')
      }
      return null
    },
    [instIds, sortBy],
  )

  const subscribe = useCallback(
    (listener: () => void) => {
      if (sortBy !== SortBy.VOLUME && sortBy !== SortBy.RATIO) {
        return () => {}
      }
      const unsub = useTickerStore.subscribe((state, prevState) => {
        const changed =
          sortBy === SortBy.VOLUME
            ? state.volCcyQuote !== prevState.volCcyQuote
            : state.ratio !== prevState.ratio
        if (changed) {
          dirtyListeners.add(listener)
          scheduleUiFlush(flushListeners)
        }
      })
      return () => {
        dirtyListeners.delete(listener)
        unsub()
      }
    },
    [sortBy],
  )

  const getSnapshot = useCallback(() => {
    const next = readValues(useTickerStore.getState())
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
