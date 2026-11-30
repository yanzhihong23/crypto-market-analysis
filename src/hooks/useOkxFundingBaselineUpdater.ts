import { useCallback } from 'react'

import { fetchOkxFundingRateHistory } from '../apis'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { baselineOf } from '../utils/signals'
import { fundingCarryOf } from '../utils/funding'

import { useWatchlistPoller } from './useWatchlistPoller'

const STALE_AFTER_MS = 1000 * 60 * 60 * 6
const POLL_INTERVAL_MS = 1000 * 60 * 30
const getInstIds = () => useWatchlistStore.getState().instIds

/** The next settlement off the live channel, or 0 where there is not one yet. */
const settlementAhead = (instId: string) => {
  const at = Number(useOkxMarketStore.getState().fundingTime[instId])
  return Number.isFinite(at) && at > Date.now() ? at : 0
}

export default function useOkxFundingBaselineUpdater() {
  const setFundingBaseline = useOkxMarketStore(
    (state) => state.setFundingBaseline,
  )

  const fetchItem = useCallback(
    async (instId: string, _ctx: void | undefined, signal: AbortSignal) => {
      const state = useOkxMarketStore.getState()
      const fetchedAt = state.fundingBaselineAt[instId]

      // Refetch once the previously known settlement has landed, even before
      // the six-hour backstop expires, so `fundingPrev` stays exact.
      const settlesAt = state.fundingSettlesAt[instId] ?? 0
      const settled =
        settlesAt > 0 ? Date.now() >= settlesAt : settlementAhead(instId) > 0

      if (!settled && fetchedAt && fetchedAt > Date.now() - STALE_AFTER_MS) {
        return
      }

      const res = await fetchOkxFundingRateHistory({ instId }, { signal })
      if (!res?.length) return

      const rates = res.map(
        (row) => Number(row.realizedRate || row.fundingRate) * 10000,
      )
      const steps = rates
        .slice(0, -1)
        .map((rate, index) => rate - rates[index + 1])

      setFundingBaseline(
        instId,
        baselineOf(rates),
        baselineOf(steps),
        rates[0].toFixed(1),
        fundingCarryOf(res),
        settlementAhead(instId),
      )
    },
    [setFundingBaseline],
  )

  const { runItem } = useWatchlistPoller({
    label: 'okx-funding-baseline',
    getItems: getInstIds,
    intervalMs: POLL_INTERVAL_MS,
    fetchItem,
  })

  const updateFundingBaselineByInstId = useCallback(
    (instId: string) => runItem(instId),
    [runItem],
  )

  return { updateFundingBaselineByInstId }
}
