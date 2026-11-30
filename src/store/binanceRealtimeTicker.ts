import { useCallback, useRef, useSyncExternalStore } from 'react'

import type { FullTicker } from '../types'
import { SortBy } from '../types/binance'

import { isDocumentVisible, scheduleUiFlush } from './uiFrameScheduler'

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

interface RankedSymbolsSnapshot {
  symbols: string[]
  total: number
}

const EMPTY_RANKED: RankedSymbolsSnapshot = { symbols: [], total: 0 }

const sameRanked = (
  a: RankedSymbolsSnapshot,
  b: RankedSymbolsSnapshot,
): boolean => {
  if (a.total !== b.total || a.symbols.length !== b.symbols.length) return false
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
  count: number,
): RankedSymbolsSnapshot {
  const snapshotRef = useRef<RankedSymbolsSnapshot>(EMPTY_RANKED)

  const getSnapshot = useCallback(() => {
    const all = [...tickers.values()]
    all.sort((a, b) => (sortBy === SortBy.PERCENT ? +b.P - +a.P : +b.q - +a.q))
    const next: RankedSymbolsSnapshot = {
      symbols: all.slice(0, count).map((t) => t.s),
      total: all.length,
    }
    if (sameRanked(snapshotRef.current, next)) {
      return snapshotRef.current
    }
    snapshotRef.current = next
    return next
  }, [sortBy, count])

  return useSyncExternalStore(subscribeOrder, getSnapshot, getSnapshot)
}
