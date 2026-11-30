import { useCallback, useRef } from 'react'

import { fetchOkxKlines, fetchOkxOpenInterestHistory } from '../apis'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { dailyStatsOf } from '../utils/klineStats'
import { dailyBarOf } from '../utils/session'
import { oiPercentileOf } from '../utils/openInterest'

import { useWatchlistPoller } from './useWatchlistPoller'

const BARS = 300
const OI_DAYS = 100
const STALE_AFTER_MS = 1000 * 60 * 60
const POLL_INTERVAL_MS = 1000 * 60 * 60
/** Give fast 1m/5m series a brief head start on cold boot before walking 300d bars. */
const FIRST_PASS_DELAY_MS = 1000 * 10
const BENCHMARK_INST_ID = 'BTC-USDT-SWAP'
const getInstIds = () => useWatchlistStore.getState().instIds

/**
 * The yardstick everything medium term is measured against, refreshed hourly.
 *
 * Daily candles are discarded once reduced to `DailyStats` so the persisted
 * store holds only the compact summary.
 */
export default function useOkxDailyStatsUpdater() {
  const setDailyStats = useOkxMarketStore((state) => state.setDailyStats)
  const openTime = useWatchlistStore((state) => state.openTime)

  const openTimeRef = useRef(openTime)
  openTimeRef.current = openTime

  const updateBenchmark = useCallback(async (signal: AbortSignal) => {
    const session = openTimeRef.current
    const { benchmarkDailyAt, benchmarkDailyOpenTime, setBenchmarkDaily } =
      useOkxMarketStore.getState()
    if (
      benchmarkDailyOpenTime === session &&
      benchmarkDailyAt > Date.now() - STALE_AFTER_MS
    ) {
      return
    }

    const res = await fetchOkxKlines(
      {
        instId: BENCHMARK_INST_ID,
        period: dailyBarOf(session),
        limit: BARS,
      },
      { signal },
    )
    if (!res?.length) return

    setBenchmarkDaily(dailyStatsOf(res), session)
  }, [])

  const fetchItem = useCallback(
    async (instId: string, _ctx: void | undefined, signal: AbortSignal) => {
      const session = openTimeRef.current
      const { dailyStatsAt, dailyStatsOpenTime } = useOkxMarketStore.getState()
      const fetchedAt = dailyStatsAt[instId]
      if (
        dailyStatsOpenTime[instId] === session &&
        fetchedAt &&
        fetchedAt > Date.now() - STALE_AFTER_MS
      ) {
        return
      }

      const [klinesRes, oiRes] = await Promise.allSettled([
        fetchOkxKlines(
          { instId, period: dailyBarOf(session), limit: BARS },
          { signal },
        ),
        fetchOkxOpenInterestHistory(
          { instId, period: '1D', limit: OI_DAYS },
          { signal },
        ),
      ])
      if (signal.aborted) return

      if (klinesRes.status === 'rejected') {
        throw klinesRes.reason
      }
      const klines = klinesRes.value
      if (!klines?.length) return

      const openInterest = oiRes.status === 'fulfilled' ? oiRes.value : []

      setDailyStats(
        instId,
        dailyStatsOf(klines),
        oiPercentileOf(openInterest),
        session,
      )
    },
    [setDailyStats],
  )

  const { runItem } = useWatchlistPoller({
    label: 'okx-daily-stats',
    getItems: getInstIds,
    intervalMs: POLL_INTERVAL_MS,
    initialDelayMs: FIRST_PASS_DELAY_MS,
    resetKey: openTime,
    beforePass: updateBenchmark,
    fetchItem,
  })

  const updateDailyStatsByInstId = useCallback(
    (instId: string) => runItem(instId),
    [runItem],
  )

  return { updateDailyStatsByInstId }
}
