import { useCallback } from 'react'

import { fetchOkxRatio } from '../apis'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { baselineOf, deviationFrom } from '../utils/signals'

import { useWatchlistPoller } from './useWatchlistPoller'

const POLL_INTERVAL_MS = 1000 * 60 * 5
const LIGHT_POLL_INTERVAL_MS = 1000 * 60 * 15
const getInstIds = () => useWatchlistStore.getState().instIds

export default function useOkxRatioUpdater() {
  const setRatio = useOkxMarketStore((state) => state.setRatio)

  const fetchItem = useCallback(
    async (instId: string, _ctx: void | undefined, signal: AbortSignal) => {
      const ratio = useOkxMarketStore.getState().ratio
      if (
        ratio[instId]?.updatedAt &&
        ratio[instId].updatedAt > Date.now() - POLL_INTERVAL_MS
      ) {
        return
      }
      const res = await fetchOkxRatio(
        {
          coin: instId.split('-')[0],
          period: '5m',
        },
        { signal },
      )
      if (!res?.length) return

      // Newest first, so the head is the current reading and the tail is what
      // counts as normal for this coin.
      const [ts, latest] = res[0]
      const history = res.slice(1).map(([, value]) => Number(value))
      const baseline = baselineOf(history)
      setRatio(instId, latest, deviationFrom(Number(latest), baseline), {
        sourceAt: Number(ts),
        baseline,
      })
    },
    [setRatio],
  )

  const { runItem } = useWatchlistPoller({
    label: 'okx-ratio',
    getItems: getInstIds,
    intervalMs: POLL_INTERVAL_MS,
    lightIntervalMs: LIGHT_POLL_INTERVAL_MS,
    fetchItem,
  })

  const updateRatioByInstId = useCallback(
    (instId: string) => runItem(instId),
    [runItem],
  )

  return { updateRatioByInstId }
}
