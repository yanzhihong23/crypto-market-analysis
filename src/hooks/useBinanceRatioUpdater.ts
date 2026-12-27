import { useEffect, useRef } from 'react'

import { fetchBinanceRatio } from '../apis'
import { isAbortError } from '../apis/util'
import {
  getBackgroundMode,
  onBackgroundModeChange,
} from '../store/backgroundMode'
import { getBinanceTopVolumeSymbols } from '../store/binanceRealtimeTicker'
import { useBinanceTickerStore } from '../store/useBinanceTickerStore'
import { prioritizeRatioSymbols } from '../utils/binanceMarket'
import { settleWithConcurrency } from '../utils/settleWithConcurrency'
import { baselineOf, deviationFrom } from '../utils/signals'

/**
 * Two days of hourly samples, matching the window OKX cards use.
 */
const RATIO_PERIOD = '1h'
const RATIO_WINDOW = 48
const POLL_INTERVAL_MS = 1000 * 60 * 5
const RATIO_CONCURRENCY = 5
const MAX_RATIO_SYMBOLS = 60
const VISIBLE_DEBOUNCE_MS = 250

/**
 * Polls Binance long/short ratios strictly while the page is in active
 * foreground mode, prioritizing currently visible cards plus top-volume
 * leaders instead of walking all 350+ illiquid tail contracts.
 */
export default function useBinanceRatioUpdater(
  visibleSymbols: readonly string[],
) {
  const hasSymbols = useBinanceTickerStore((state) => state.symbols.length > 0)
  const visibleRef = useRef<readonly string[]>(visibleSymbols)
  visibleRef.current = visibleSymbols

  const visibleKey = visibleSymbols.join(',')
  const triggerRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!hasSymbols) return

    let activeController: AbortController | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    let inFlight = false
    let pendingRerun = false
    let disposed = false

    const clearTimer = () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    }

    const abortInFlight = () => {
      if (activeController) {
        activeController.abort()
        activeController = null
      }
    }

    const updateOne = async (symbol: string, signal: AbortSignal) => {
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
      if (disposed || getBackgroundMode() !== 'active') return
      if (inFlight) {
        pendingRerun = true
        return
      }

      clearTimer()
      inFlight = true
      pendingRerun = false

      const controller = new AbortController()
      activeController = controller
      const { signal } = controller

      try {
        const validSet = new Set(useBinanceTickerStore.getState().symbols)
        const topVol = getBinanceTopVolumeSymbols(MAX_RATIO_SYMBOLS)
        const targets = prioritizeRatioSymbols(
          visibleRef.current,
          topVol.length ? topVol : useBinanceTickerStore.getState().symbols,
          MAX_RATIO_SYMBOLS,
        ).filter((sym) => validSet.has(sym))

        await settleWithConcurrency(
          targets.map((symbol) => () => updateOne(symbol, signal)),
          RATIO_CONCURRENCY,
        )
      } finally {
        if (activeController === controller) activeController = null
        inFlight = false
      }

      if (disposed || getBackgroundMode() !== 'active') return

      if (pendingRerun) {
        pendingRerun = false
        void runPass()
        return
      }

      timer = setTimeout(() => {
        timer = null
        void runPass()
      }, POLL_INTERVAL_MS)
    }

    triggerRef.current = () => {
      if (disposed || getBackgroundMode() !== 'active') return
      void runPass()
    }

    const unsubscribeMode = onBackgroundModeChange((mode) => {
      if (disposed) return
      if (mode === 'active') {
        void runPass()
      } else {
        clearTimer()
        abortInFlight()
      }
    })

    if (getBackgroundMode() === 'active') {
      void runPass()
    }

    return () => {
      disposed = true
      triggerRef.current = null
      unsubscribeMode()
      clearTimer()
      abortInFlight()
    }
  }, [hasSymbols])

  // When the user scrolls or searches into new symbols, fetch uncached ratios
  // for those newly visible cards without waiting for the 5-minute poll timer.
  useEffect(() => {
    if (!hasSymbols || !visibleKey || getBackgroundMode() !== 'active') return
    const ratioMap = useBinanceTickerStore.getState().ratio
    const cutoff = Date.now() - POLL_INTERVAL_MS
    const hasMissing = visibleRef.current.some(
      (sym) => !ratioMap[sym]?.updatedAt || ratioMap[sym].updatedAt <= cutoff,
    )
    if (!hasMissing) return

    const id = setTimeout(() => {
      triggerRef.current?.()
    }, VISIBLE_DEBOUNCE_MS)
    return () => clearTimeout(id)
  }, [hasSymbols, visibleKey])
}
