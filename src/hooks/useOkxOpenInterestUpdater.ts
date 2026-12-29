import { useCallback, useRef } from 'react'

import { fetchOkxOpenInterestHistory } from '../apis'
import {
  cacheOiHistory,
  seedOkxOpenInterestSamples,
} from '../store/okxRealtimeSeries'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { sessionStartMs } from '../utils/session'
import { baselineOf } from '../utils/signals'

import { useWatchlistPoller } from './useWatchlistPoller'

const POLL_INTERVAL_MS = 1000 * 60 * 30
const STALE_AFTER_MS = 1000 * 60 * 30
const getInstIds = () => useWatchlistStore.getState().instIds

/** Percent moves bar to bar, off a series that arrives newest first. */
const changesOf = (values: number[]) =>
  values
    .slice(0, -1)
    .map((value, index) => {
      const previous = values[index + 1]
      return previous > 0 ? ((value - previous) / previous) * 100 : NaN
    })
    .filter((value) => Number.isFinite(value))

export default function useOkxOpenInterestUpdater() {
  const setOpenInterestOpen = useOkxMarketStore(
    (state) => state.setOpenInterestOpen,
  )
  const setOiChangeBaseline = useOkxMarketStore(
    (state) => state.setOiChangeBaseline,
  )
  const openTime = useWatchlistStore((state) => state.openTime)

  const openTimeRef = useRef(openTime)
  openTimeRef.current = openTime

  const fetchItem = useCallback(
    async (instId: string, _ctx: void | undefined, signal: AbortSignal) => {
      const session = openTimeRef.current
      const stored = useOkxMarketStore.getState().openInterestOpen[instId]
      if (
        stored?.openTime === session &&
        stored.fetchedAt > Date.now() - STALE_AFTER_MS
      ) {
        return
      }

      const res = await fetchOkxOpenInterestHistory({ instId }, { signal })
      if (res?.length) {
        const start = sessionStartMs(session)
        const openRow =
          res.find(([ts]) => Number(ts) <= start) ?? res[res.length - 1]

        setOpenInterestOpen(instId, openRow[1], session)
      }

      const short = await fetchOkxOpenInterestHistory(
        {
          instId,
          period: '5m',
          limit: 100,
        },
        { signal },
      )
      if (short?.length) {
        cacheOiHistory(
          instId,
          short.map(([ts, oi]) => ({ ts: +ts, value: +oi })),
        )
        seedOkxOpenInterestSamples(
          instId,
          short.slice(0, 3).map(([ts, oi]) => ({
            ts: Number(ts),
            value: Number(oi),
          })),
        )
      }
      setOiChangeBaseline(
        instId,
        short?.length
          ? baselineOf(changesOf(short.map((row) => Number(row[1]))))
          : null,
      )
    },
    [setOpenInterestOpen, setOiChangeBaseline],
  )

  const { runItem } = useWatchlistPoller({
    label: 'okx-open-interest',
    getItems: getInstIds,
    intervalMs: POLL_INTERVAL_MS,
    resetKey: openTime,
    fetchItem,
  })

  const updateOpenInterestOpenByInstId = useCallback(
    (instId: string) => runItem(instId),
    [runItem],
  )

  return { updateOpenInterestOpenByInstId }
}
