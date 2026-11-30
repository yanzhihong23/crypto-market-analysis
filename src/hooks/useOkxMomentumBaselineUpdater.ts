import { useCallback, useRef } from 'react'

import { fetchOkxKlines } from '../apis'
import { seedOkxPriceSamples } from '../store/okxRealtimeSeries'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { OkxKline, Period } from '../types/okx'
import { barReturnsOf, betaBaselineOf, coilOf } from '../utils/klineStats'
import { baselineOf } from '../utils/signals'

import { useWatchlistPoller } from './useWatchlistPoller'

const BARS = 100
const BAR_MS = 1000 * 60 * 5
const BENCHMARK_INST_ID = 'BTC-USDT-SWAP'
const STALE_AFTER_MS = 1000 * 60 * 30
const POLL_INTERVAL_MS = 1000 * 60 * 30
const getInstIds = () => useWatchlistStore.getState().instIds

const seedPriceFromKlines = (instId: string, klines: OkxKline[]) => {
  const points: Array<{ ts: number; value: number }> = []
  for (const bar of klines.slice(0, 3)) {
    const openTs = Number(bar[0])
    const openPx = Number(bar[1])
    const closePx = Number(bar[4])
    if (openTs > 0 && openPx > 0) points.push({ ts: openTs, value: openPx })
    if (bar[8] === '1' && openTs > 0 && closePx > 0) {
      points.push({ ts: openTs + BAR_MS, value: closePx })
    }
  }
  seedOkxPriceSamples(instId, points)
}

export default function useOkxMomentumBaselineUpdater() {
  const setMomentumBaseline = useOkxMarketStore(
    (state) => state.setMomentumBaseline,
  )
  const benchmarkRef = useRef<{ klines: OkxKline[]; fetchedAt: number } | null>(
    null,
  )

  const getBenchmarkKlines = useCallback(async (signal?: AbortSignal) => {
    const cached = benchmarkRef.current
    if (cached && cached.fetchedAt > Date.now() - STALE_AFTER_MS) {
      return cached.klines
    }
    const res = await fetchOkxKlines(
      {
        instId: BENCHMARK_INST_ID,
        period: Period.MINUTE_5,
        limit: BARS,
      },
      { signal },
    )
    if (res?.length) {
      benchmarkRef.current = { klines: res, fetchedAt: Date.now() }
      return res
    }
    return cached?.klines ?? null
  }, [])

  const fetchItem = useCallback(
    async (
      instId: string,
      benchmarkKlines: OkxKline[] | null | undefined,
      signal: AbortSignal,
    ) => {
      const state = useOkxMarketStore.getState()
      const fetchedAt = state.momentumBaselineAt[instId]
      const hasBetaEntry = instId in state.betaBaseline
      if (
        fetchedAt &&
        fetchedAt > Date.now() - STALE_AFTER_MS &&
        hasBetaEntry
      ) {
        return
      }

      const res =
        instId === BENCHMARK_INST_ID && benchmarkKlines?.length
          ? benchmarkKlines
          : await fetchOkxKlines(
              {
                instId,
                period: Period.MINUTE_5,
                limit: BARS,
              },
              { signal },
            )
      if (!res?.length) return

      seedPriceFromKlines(instId, res)

      const closed = res.filter((kline) => kline[8] === '1')
      if (!closed.length) return

      const bench =
        instId === BENCHMARK_INST_ID
          ? null
          : (benchmarkKlines ?? (await getBenchmarkKlines(signal)))
      const beta = bench ? betaBaselineOf(closed, bench) : null

      setMomentumBaseline(
        instId,
        baselineOf(barReturnsOf(closed)),
        coilOf(closed),
        beta,
      )
    },
    [getBenchmarkKlines, setMomentumBaseline],
  )

  const { runItem } = useWatchlistPoller<OkxKline[] | null>({
    label: 'okx-momentum-baseline',
    getItems: getInstIds,
    intervalMs: POLL_INTERVAL_MS,
    beforePass: getBenchmarkKlines,
    fetchItem,
  })

  const updateMomentumBaselineByInstId = useCallback(
    (instId: string) => runItem(instId),
    [runItem],
  )

  return { updateMomentumBaselineByInstId }
}
