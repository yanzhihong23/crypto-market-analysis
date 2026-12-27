import { useCallback, useRef, useSyncExternalStore } from 'react'

import type { FullTicker } from '../types'
import { type BinanceFilter, SortBy } from '../types/binance'
import {
  type BinanceBreadthSnapshot,
  computeBinanceBreadth,
  EMPTY_BINANCE_BREADTH,
  rankAndFilterBinanceTickers,
  type RankedBinanceResult,
} from '../utils/binanceMarket'

import { isDocumentVisible, scheduleUiFlush } from './uiFrameScheduler'
import { useBinanceTickerStore } from './useBinanceTickerStore'

type Listener = () => void

const tickers = new Map<string, FullTicker>()
const pendingTickers = new Map<string, FullTicker>()
const symbolListeners = new Map<string, Set<Listener>>()
const orderListeners = new Set<Listener>()

const TICKER_FLUSH_MS = 350
const ORDER_FLUSH_MS = 2000

let tickerTimer: ReturnType<typeof setTimeout> | undefined
let orderTimer: ReturnType<typeof setTimeout> | undefined
let orderDirty = false

const notifyOrder = () => {
  if (!orderDirty) return
  orderDirty = false
  orderListeners.forEach((listener) => listener())
}

const scheduleOrderFlush = () => {
  orderDirty = true
  if (!isDocumentVisible()) {
    if (orderTimer) {
      clearTimeout(orderTimer)
      orderTimer = undefined
    }
    scheduleUiFlush(notifyOrder)
    return
  }
  if (orderTimer) return
  orderTimer = setTimeout(() => {
    orderTimer = undefined
    if (orderDirty) scheduleUiFlush(notifyOrder)
  }, ORDER_FLUSH_MS)
}

const flushTickers = () => {
  if (!pendingTickers.size) return
  const batch = [...pendingTickers]
  pendingTickers.clear()

  for (const [symbol, next] of batch) {
    tickers.set(symbol, next)
    symbolListeners.get(symbol)?.forEach((listener) => listener())
  }
  scheduleOrderFlush()
}

const scheduleTickerFlush = () => {
  if (!isDocumentVisible()) {
    if (tickerTimer) {
      clearTimeout(tickerTimer)
      tickerTimer = undefined
    }
    scheduleUiFlush(flushTickers)
    return
  }
  if (tickerTimer) return
  tickerTimer = setTimeout(() => {
    tickerTimer = undefined
    if (pendingTickers.size) scheduleUiFlush(flushTickers)
  }, TICKER_FLUSH_MS)
}

/**
 * Ingests a `!ticker@arr` WebSocket batch without mutating React state arrays
 * or waking hidden tabs. Only USDT perpetuals are retained.
 */
export function ingestBinanceTickers(batch: FullTicker[]) {
  let changed = false
  const firstFill = tickers.size === 0 && pendingTickers.size === 0

  for (const ticker of batch) {
    if (!ticker?.s || !ticker.s.endsWith('USDT')) continue
    pendingTickers.set(ticker.s, ticker)
    changed = true
  }

  if (!changed) return
  if (firstFill && isDocumentVisible()) {
    flushTickers()
    notifyOrder()
  } else {
    scheduleTickerFlush()
  }
}

export function clearBinanceRealtimeTickers() {
  tickers.clear()
  pendingTickers.clear()
  orderDirty = false
  if (tickerTimer) {
    clearTimeout(tickerTimer)
    tickerTimer = undefined
  }
  if (orderTimer) {
    clearTimeout(orderTimer)
    orderTimer = undefined
  }
}

export function getBinanceTopVolumeSymbols(limit: number): string[] {
  return [...tickers.values()]
    .sort((a, b) => Number(b.q) - Number(a.q))
    .slice(0, limit)
    .map((t) => t.s)
}

const subscribeSymbol = (symbol: string, listener: Listener) => {
  let set = symbolListeners.get(symbol)
  if (!set) {
    set = new Set()
    symbolListeners.set(symbol, set)
  }
  set.add(listener)
  return () => {
    set?.delete(listener)
    if (set?.size === 0) symbolListeners.delete(symbol)
  }
}

const subscribeOrder = (listener: Listener) => {
  orderListeners.add(listener)
  return () => {
    orderListeners.delete(listener)
  }
}

export function useBinanceTicker(symbol: string): FullTicker | undefined {
  const subscribe = useCallback(
    (listener: Listener) => subscribeSymbol(symbol, listener),
    [symbol],
  )
  const getSnapshot = useCallback(() => tickers.get(symbol), [symbol])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

const EMPTY_RANKED: RankedBinanceResult = {
  symbols: [],
  total: 0,
  marketTotal: 0,
}

const sameRanked = (
  a: RankedBinanceResult,
  b: RankedBinanceResult,
): boolean => {
  if (
    a.total !== b.total ||
    a.marketTotal !== b.marketTotal ||
    a.symbols.length !== b.symbols.length
  ) {
    return false
  }
  for (let i = 0; i < a.symbols.length; i++) {
    if (a.symbols[i] !== b.symbols[i]) return false
  }
  return true
}

/**
 * Visibility- and throttle-gated ranking for `BinancePerpetualMarket`.
 * Returns symbol names only, so individual `BinanceTickerCard` instances update
 * independently via `useBinanceTicker(symbol)` without re-rendering the grid.
 */
export function useBinanceRankedSymbols(
  sortBy: SortBy,
  filter: BinanceFilter,
  searchQuery: string,
  count: number,
): RankedBinanceResult {
  const snapshotRef = useRef<RankedBinanceResult>(EMPTY_RANKED)
  const needsRatios = sortBy === SortBy.RATIO || filter === 'anomalous'
  const ratios = useBinanceTickerStore((state) =>
    needsRatios ? state.ratio : EMPTY_RATIOS,
  )

  const getSnapshot = useCallback(() => {
    const next = rankAndFilterBinanceTickers([...tickers.values()], {
      sortBy,
      filter,
      query: searchQuery,
      ratios,
      count,
    })
    if (sameRanked(snapshotRef.current, next)) {
      return snapshotRef.current
    }
    snapshotRef.current = next
    return next
  }, [sortBy, filter, searchQuery, ratios, count])

  return useSyncExternalStore(subscribeOrder, getSnapshot, getSnapshot)
}

const EMPTY_RATIOS: Record<
  string,
  { value: string; deviation: number | null; updatedAt: number }
> = {}

/**
 * Throttled whole-market breadth readout across all loaded Binance USDT
 * perpetual contracts (350+ symbols).
 */
export function useBinanceBreadth(): BinanceBreadthSnapshot {
  const snapshotRef = useRef<BinanceBreadthSnapshot>(EMPTY_BINANCE_BREADTH)

  const getSnapshot = useCallback(() => {
    const next = computeBinanceBreadth([...tickers.values()])
    const prev = snapshotRef.current
    if (
      prev.up === next.up &&
      prev.down === next.down &&
      prev.total === next.total &&
      prev.median === next.median
    ) {
      return prev
    }
    snapshotRef.current = next
    return next
  }, [])

  return useSyncExternalStore(subscribeOrder, getSnapshot, getSnapshot)
}
