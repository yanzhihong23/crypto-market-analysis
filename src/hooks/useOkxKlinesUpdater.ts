import { useCallback, useEffect, useRef } from 'react'

import { fetchOkxKlines } from '../apis'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { OkxKline, OpenTime } from '../types/okx'
import { sessionKlines } from '../utils/session'

import { useWatchlistPoller } from './useWatchlistPoller'

const POLL_INTERVAL_MS = 1000 * 60
const LIGHT_POLL_INTERVAL_MS = 1000 * 60 * 5

/**
 * Quarter hours held per symbol. Twenty-five hours, which covers any of the
 * three sessions in full — each is at most a day long — with a bar of margin at
 * the boundary.
 */
const BARS = 100

/** What has changed hands since the session opened, in the quote currency. */
const sessionVolumeOf = (klines: OkxKline[], openTime: OpenTime) =>
  sessionKlines(klines, openTime)
    .reduce((sum, kline) => sum + Number(kline[7]), 0)
    .toString()

const getInstIds = () => useWatchlistStore.getState().instIds

export default function useOkxKlinesUpdater() {
  const instIds = useWatchlistStore((state) => state.instIds)
  const openTime = useWatchlistStore((state) => state.openTime)
  const setKlines = useOkxMarketStore((state) => state.setKlines)

  const openTimeRef = useRef(openTime)
  openTimeRef.current = openTime

  const fetchItem = useCallback(
    async (instId: string, _ctx: void | undefined, signal: AbortSignal) => {
      const kline = await fetchOkxKlines({ instId, limit: BARS }, { signal })
      if (!Array.isArray(kline)) return
      setKlines(instId, kline, sessionVolumeOf(kline, openTimeRef.current))
    },
    [setKlines],
  )

  const { runItem } = useWatchlistPoller({
    label: 'okx-klines',
    getItems: getInstIds,
    intervalMs: POLL_INTERVAL_MS,
    lightIntervalMs: LIGHT_POLL_INTERVAL_MS,
    fetchItem,
  })

  const updateKlinesByInstId = useCallback(
    (instId: string) => runItem(instId),
    [runItem],
  )

  const prevInstIdsRef = useRef<string[]>([])
  const firstPassRef = useRef(true)

  // Newly added symbols only, so they draw a chart without waiting out the
  // poll. The first run is the mount, where the loop's own opening pass covers
  // the whole watchlist.
  useEffect(() => {
    const prevInstIds = prevInstIdsRef.current
    const addedInstIds = instIds.filter((id) => !prevInstIds.includes(id))
    prevInstIdsRef.current = instIds

    if (firstPassRef.current) {
      firstPassRef.current = false
      return
    }
    if (!addedInstIds.length) return

    void Promise.all(addedInstIds.map((id) => updateKlinesByInstId(id)))
  }, [instIds, updateKlinesByInstId])

  // A session change re-slices what is already held rather than refetching it.
  const firstSliceRef = useRef(true)

  useEffect(() => {
    if (firstSliceRef.current) {
      firstSliceRef.current = false
      return
    }

    const state = useOkxMarketStore.getState()
    const updates: Record<string, string> = {}
    for (const [instId, klines] of Object.entries(state.klineData)) {
      if (klines?.length) {
        updates[instId] = sessionVolumeOf(klines, openTime)
      }
    }
    state.setVolCcyQuotes(updates)
  }, [openTime])

  return { updateKlinesByInstId }
}
