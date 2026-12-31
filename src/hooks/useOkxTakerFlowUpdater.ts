import { useCallback } from 'react'

import { fetchOkxTakerVolume } from '../apis'
import type { OkxTakerVolumeRow } from '../apis'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { baselineOf, deviationFrom, medianOf } from '../utils/signals'

import { useWatchlistPoller } from './useWatchlistPoller'

const POLL_INTERVAL_MS = 1000 * 60 * 5
const LIGHT_POLL_INTERVAL_MS = 1000 * 60 * 15

/**
 * How much of a normal bar's takers the forming bar has to have seen before its
 * split is worth reading.
 */
const MIN_FORMING_SHARE = 0.2

/** Signed share of the bar's market orders: +1 all buying, -1 all selling. */
const imbalanceOf = ([, sell, buy]: OkxTakerVolumeRow) => {
  const total = Number(sell) + Number(buy)
  return total > 0 ? (Number(buy) - Number(sell)) / total : NaN
}

const totalOf = ([, sell, buy]: OkxTakerVolumeRow) => Number(sell) + Number(buy)
const getInstIds = () => useWatchlistStore.getState().instIds

export default function useOkxTakerFlowUpdater() {
  const setTakerFlow = useOkxMarketStore((state) => state.setTakerFlow)

  const fetchItem = useCallback(
    async (instId: string, _ctx: void | undefined, signal: AbortSignal) => {
      const takerFlow = useOkxMarketStore.getState().takerFlow
      if (
        takerFlow[instId]?.updatedAt &&
        takerFlow[instId].updatedAt > Date.now() - POLL_INTERVAL_MS
      ) {
        return
      }

      const res = await fetchOkxTakerVolume(
        { instId, period: '5m' },
        { signal },
      )
      if (!res?.length) return

      const typical = medianOf(res.slice(1).map(totalOf))
      const index =
        typical !== null && totalOf(res[0]) >= typical * MIN_FORMING_SHARE
          ? 0
          : 1

      const reading = res[index]
      if (!reading) return

      const imbalance = imbalanceOf(reading)
      if (!Number.isFinite(imbalance)) return

      const history = res.slice(index + 1).map(imbalanceOf)
      const baseline = baselineOf(history)
      setTakerFlow(instId, imbalance, deviationFrom(imbalance, baseline), {
        sourceAt: Number(reading[0]),
        baseline,
      })
    },
    [setTakerFlow],
  )

  const { runItem } = useWatchlistPoller({
    label: 'okx-taker-flow',
    getItems: getInstIds,
    intervalMs: POLL_INTERVAL_MS,
    lightIntervalMs: LIGHT_POLL_INTERVAL_MS,
    fetchItem,
  })

  const updateTakerFlowByInstId = useCallback(
    (instId: string) => runItem(instId),
    [runItem],
  )

  return { updateTakerFlowByInstId }
}
