import { useEffect } from 'react'

import { fetchBinanceRatio } from '../apis'
import { isAbortError } from '../apis/util'
import { useBinanceTickerStore } from '../store/useBinanceTickerStore'
import { baselineOf, deviationFrom } from '../utils/signals'
import { settleWithConcurrency } from '../utils/settleWithConcurrency'

/**
 * Two days of hourly samples, matching the window OKX cards use.
 */
const RATIO_PERIOD = '1h'
const RATIO_WINDOW = 48
const POLL_INTERVAL_MS = 1000 * 60 * 5
const RATIO_CONCURRENCY = 5

export default function useBinanceRatioUpdater() {
  const hasSymbols = useBinanceTickerStore((state) => state.symbols.length > 0)

  useEffect(() => {
    if (!hasSymbols) return

    const controller = new AbortController()
    const { signal } = controller
    let timer: ReturnType<typeof setTimeout> | null = null

    const updateOne = async (symbol: string) => {
      if (signal.aborted) return
      const { ratio, setRatio } = useBinanceTickerStore.getState()
      if (
        ratio[symbol]?.updatedAt &&
        ratio[symbol].updatedAt > Date.now() - POLL_INTERVAL_MS
      ) {
        return
      }

      try {
        const res = await fetchBinanceRatio(
          {
            symbol,
            period: RATIO_PERIOD,
            limit: RATIO_WINDOW,
          },
          signal,
        )
        if (signal.aborted || !res?.length) return

        // Binance returns oldest first, opposite of OKX.
        const latest = res[res.length - 1]?.longShortRatio ?? null
        if (!latest) return
        const history = res
          .slice(0, -1)
          .map((row) => Number(row.longShortRatio))
        setRatio(
          symbol,
          latest,
          deviationFrom(Number(latest), baselineOf(history)),
        )
      } catch (error) {
        if (signal.aborted || isAbortError(error)) return
        console.error(`[binance-ratio] Failed for ${symbol}:`, error)
      }
    }

    const runPass = async () => {
      if (signal.aborted) return
      const symbols = useBinanceTickerStore.getState().symbols
      await settleWithConcurrency(
        symbols.map((symbol) => () => updateOne(symbol)),
        RATIO_CONCURRENCY,
      )
      if (signal.aborted) return
      timer = setTimeout(() => {
        timer = null
        void runPass()
      }, POLL_INTERVAL_MS)
    }

    void runPass()

    return () => {
      controller.abort()
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    }
  }, [hasSymbols])
}
