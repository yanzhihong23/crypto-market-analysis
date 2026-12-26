import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { fetchOkxOrderBook } from '../apis'
import { isAbortError } from '../apis/util'
import {
  isDocumentVisible,
  onVisibilityChange,
} from '../store/uiFrameScheduler'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import type { OkxOrderBook } from '../types/okx'
import {
  analyzeOrderBook,
  getOrderBookPrecisions,
  inferBaseTick,
  type OrderBookAnalysis,
  type OrderBookPrecisionOption,
} from '../utils/orderBook'

/**
 * Fetch up to 400 raw levels (OKX `/market/books` max) so coarse client-side
 * price-tick aggregation still spans meaningful distance on deep books like
 * BTC/ETH without extra requests when switching precision.
 */
const ORDER_BOOK_RAW_LEVELS = 400
const ORDER_BOOK_REFRESH_MS = 5000

export interface OkxOrderBookState {
  book: OrderBookAnalysis | null
  precisions: OrderBookPrecisionOption[]
  selectedPrecision: OrderBookPrecisionOption | null
  setStep: (step: number) => void
  loading: boolean
  failed: boolean
  refresh: () => void
}

/**
 * On-demand order book poller for `OkxTickerDetail`.
 * Only fetches while the dialog is open and the document is visible; aborts
 * cleanly on close or symbol switch. Price-precision switching re-aggregates
 * the cached 400-level snapshot synchronously with zero extra network calls.
 */
export default function useOkxOrderBook(
  instId: string,
  enabled: boolean,
): OkxOrderBookState {
  const instruments = useOkxMarketStore((state) => state.instruments)
  const instrument = useMemo(
    () => instruments.find((item) => item.instId === instId),
    [instruments, instId],
  )
  const ctVal = useMemo(() => {
    const parsed = Number(instrument?.ctVal)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1
  }, [instrument])

  const [state, setState] = useState<{
    instId: string | null
    rawBook: OkxOrderBook | null
    loading: boolean
    failed: boolean
  }>({
    instId: null,
    rawBook: null,
    loading: false,
    failed: false,
  })

  // Scoped to instId so switching symbols naturally reverts to that contract's default step.
  const [manualStep, setManualStep] = useState<{
    instId: string
    step: number
  } | null>(null)

  const refreshFnRef = useRef<() => void>(() => {})

  useEffect(() => {
    if (!enabled) return

    let disposed = false
    let timer: ReturnType<typeof setInterval> | null = null
    let controller: AbortController | null = null

    const fetchOnce = async () => {
      if (disposed || !isDocumentVisible()) return
      controller?.abort()
      const nextController = new AbortController()
      controller = nextController

      setState((prev) =>
        prev.instId === instId
          ? { ...prev, loading: true }
          : { instId, rawBook: null, loading: true, failed: false },
      )

      try {
        const rows = await fetchOkxOrderBook(instId, ORDER_BOOK_RAW_LEVELS, {
          signal: nextController.signal,
          priority: 'high',
        })
        if (disposed || nextController.signal.aborted) return
        const nextRaw = Array.isArray(rows) ? (rows[0] ?? null) : null
        setState({
          instId,
          rawBook: nextRaw,
          loading: false,
          failed: false,
        })
      } catch (error) {
        if (disposed || nextController.signal.aborted || isAbortError(error)) {
          return
        }
        setState((prev) => ({
          instId,
          rawBook: prev.instId === instId ? prev.rawBook : null,
          loading: false,
          failed: true,
        }))
      }
    }

    refreshFnRef.current = () => {
      void fetchOnce()
    }

    const startPolling = () => {
      if (timer) return
      void fetchOnce()
      timer = setInterval(() => {
        void fetchOnce()
      }, ORDER_BOOK_REFRESH_MS)
    }

    const stopPolling = () => {
      if (timer) {
        clearInterval(timer)
        timer = null
      }
      controller?.abort()
      controller = null
    }

    if (isDocumentVisible()) startPolling()
    const unsubscribeVisibility = onVisibilityChange((visible) => {
      if (visible) startPolling()
      else stopPolling()
    })

    return () => {
      disposed = true
      refreshFnRef.current = () => {}
      unsubscribeVisibility()
      stopPolling()
    }
  }, [instId, enabled])

  const refresh = useCallback(() => {
    refreshFnRef.current()
  }, [])

  const setStep = useCallback(
    (step: number) => {
      setManualStep({ instId, step })
    },
    [instId],
  )

  const rawBook = state.instId === instId ? state.rawBook : null

  const { options: precisions, defaultStep } = useMemo(() => {
    if (!rawBook?.bids?.length || !rawBook?.asks?.length) {
      return { options: [] as OrderBookPrecisionOption[], defaultStep: null }
    }
    const bestBid = Number(rawBook.bids[0]?.[0])
    const bestAsk = Number(rawBook.asks[0]?.[0])
    const mid = bestBid > 0 && bestAsk > 0 ? (bestBid + bestAsk) / 2 : 0
    const baseTick = inferBaseTick(rawBook, instrument?.tickSz)
    return getOrderBookPrecisions(baseTick, mid)
  }, [rawBook, instrument?.tickSz])

  const selectedPrecision = useMemo(() => {
    if (!precisions.length) return null
    const chosenStep =
      manualStep?.instId === instId ? manualStep.step : defaultStep
    return (
      precisions.find((opt) => opt.step === chosenStep) ??
      precisions.find((opt) => opt.step === defaultStep) ??
      precisions[0]
    )
  }, [precisions, manualStep, instId, defaultStep])

  const book = useMemo(() => {
    if (!rawBook) return null
    const step =
      selectedPrecision && selectedPrecision.multiplier > 1
        ? selectedPrecision.step
        : null
    return analyzeOrderBook(rawBook, ctVal, { step })
  }, [rawBook, ctVal, selectedPrecision])

  if (state.instId !== instId) {
    return {
      book: null,
      precisions: [],
      selectedPrecision: null,
      setStep,
      loading: enabled,
      failed: false,
      refresh,
    }
  }

  return {
    book,
    precisions,
    selectedPrecision,
    setStep,
    loading: state.loading,
    failed: state.failed,
    refresh,
  }
}
