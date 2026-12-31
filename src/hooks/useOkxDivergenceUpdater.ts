import { useCallback } from 'react'

import { fetchOkxContractRatio, fetchOkxTopTraderPositionRatio } from '../apis'
import type { OkxRatio } from '../apis'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { baselineOf, deviationFrom } from '../utils/signals'

import { useWatchlistPoller } from './useWatchlistPoller'

const POLL_INTERVAL_MS = 1000 * 60 * 5
const LIGHT_POLL_INTERVAL_MS = 1000 * 60 * 15
const getInstIds = () => useWatchlistStore.getState().instIds

/**
 * How far apart the money and the show of hands are sitting, against how far
 * apart they usually sit (as a difference of log ratios).
 */
export default function useOkxDivergenceUpdater() {
  const setDivergence = useOkxMarketStore((state) => state.setDivergence)

  const fetchItem = useCallback(
    async (instId: string, _ctx: void | undefined, signal: AbortSignal) => {
      const divergence = useOkxMarketStore.getState().divergence
      if (
        divergence[instId]?.updatedAt &&
        divergence[instId].updatedAt > Date.now() - POLL_INTERVAL_MS
      ) {
        return
      }

      // In parallel, and paired by timestamp rather than by position.
      const [crowd, elite] = await Promise.all([
        fetchOkxContractRatio({ instId, period: '5m' }, { signal }),
        fetchOkxTopTraderPositionRatio({ instId, period: '5m' }, { signal }),
      ])
      if (!crowd?.length || !elite?.length) return

      const eliteAt = new Map(elite.map(([ts, ratio]: OkxRatio) => [ts, ratio]))
      const gaps: number[] = []
      let sourceAt: number | undefined
      for (const [ts, crowdRatio] of crowd) {
        const eliteRatio = Number(eliteAt.get(ts))
        if (!(eliteRatio > 0) || !(Number(crowdRatio) > 0)) continue
        if (!gaps.length) sourceAt = Number(ts)
        gaps.push(Math.log(eliteRatio) - Math.log(Number(crowdRatio)))
      }
      if (!gaps.length) return

      const [gap, ...history] = gaps
      const baseline = baselineOf(history)
      setDivergence(instId, gap, deviationFrom(gap, baseline), {
        sourceAt,
        baseline,
      })
    },
    [setDivergence],
  )

  const { runItem } = useWatchlistPoller({
    label: 'okx-divergence',
    getItems: getInstIds,
    intervalMs: POLL_INTERVAL_MS,
    lightIntervalMs: LIGHT_POLL_INTERVAL_MS,
    fetchItem,
  })

  const updateDivergenceByInstId = useCallback(
    (instId: string) => runItem(instId),
    [runItem],
  )

  return { updateDivergenceByInstId }
}
