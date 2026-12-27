import type { FullTicker } from '../types'
import { type BinanceFilter, SortBy } from '../types/binance'

import { isAnomalous } from './signals'

export interface BinanceRatioEntry {
  value: string
  deviation: number | null
  updatedAt?: number
}

export interface BinanceBreadthSnapshot {
  up: number
  down: number
  total: number
  median: number
}

export const EMPTY_BINANCE_BREADTH: BinanceBreadthSnapshot = {
  up: 0,
  down: 0,
  total: 0,
  median: 0,
}

export function binanceBaseAsset(symbol: string): string {
  return symbol.replace(/USDT$/, '')
}

export function isActiveUsdtPerpetual(info: {
  symbol: string
  contractType?: string
  status?: string
}): boolean {
  if (!info.symbol.endsWith('USDT')) return false
  if (info.contractType && info.contractType !== 'PERPETUAL') return false
  if (info.status && info.status !== 'TRADING') return false
  return true
}

/**
 * Resolves a Binance USDT perpetual symbol (e.g. `BTCUSDT`, `1000PEPEUSDT`)
 * to its matching OKX swap `instId` when present in OKX's instrument list.
 */
export function resolveOkxInstId(
  binanceSymbol: string,
  okxInstIds: ReadonlySet<string>,
): string | null {
  if (!okxInstIds.size) return null
  const base = binanceBaseAsset(binanceSymbol).toUpperCase()
  if (!base) return null

  const exact = `${base}-USDT-SWAP`
  if (okxInstIds.has(exact)) return exact

  if (base.startsWith('1000') && base.length > 4) {
    const stripped = `${base.slice(4)}-USDT-SWAP`
    if (okxInstIds.has(stripped)) return stripped
  }

  return null
}

export function computeBinanceBreadth(
  tickers: readonly FullTicker[],
): BinanceBreadthSnapshot {
  const values: number[] = []
  let up = 0
  let down = 0

  for (const ticker of tickers) {
    const pct = Number(ticker.P)
    if (!Number.isFinite(pct)) continue
    values.push(pct)
    if (pct > 0) up += 1
    else if (pct < 0) down += 1
  }

  const total = values.length
  if (total === 0) return EMPTY_BINANCE_BREADTH

  values.sort((a, b) => a - b)
  const mid = Math.floor(total / 2)
  const rawMedian =
    total % 2 === 1 ? values[mid] : (values[mid - 1] + values[mid]) / 2
  const median = Math.round(rawMedian * 100) / 100

  return { up, down, total, median }
}

export interface RankBinanceOptions {
  sortBy: SortBy
  filter: BinanceFilter
  query: string
  ratios: Readonly<Record<string, BinanceRatioEntry | undefined>>
  count: number
}

export interface RankedBinanceResult {
  symbols: string[]
  /** Matches after search and filter, before slicing to `count`. */
  total: number
  /** Total USDT perpetuals loaded in memory from the feed. */
  marketTotal: number
}

export function rankAndFilterBinanceTickers(
  tickers: readonly FullTicker[],
  options: RankBinanceOptions,
): RankedBinanceResult {
  const { sortBy, filter, query, ratios, count } = options
  const q = query.trim().toUpperCase()

  const filtered = tickers.filter((ticker) => {
    if (q) {
      const sym = ticker.s.toUpperCase()
      const base = binanceBaseAsset(sym)
      if (!sym.includes(q) && !base.includes(q)) return false
    }
    if (filter === 'anomalous') {
      return isAnomalous(ratios[ticker.s]?.deviation)
    }
    return true
  })

  filtered.sort((a, b) => {
    if (sortBy === SortBy.PERCENT) {
      return Number(b.P) - Number(a.P)
    }
    if (sortBy === SortBy.LOSERS) {
      return Number(a.P) - Number(b.P)
    }
    if (sortBy === SortBy.RATIO) {
      const ra = ratios[a.s]
      const rb = ratios[b.s]
      const devA =
        ra?.deviation !== null && ra?.deviation !== undefined
          ? Math.abs(ra.deviation)
          : -1
      const devB =
        rb?.deviation !== null && rb?.deviation !== undefined
          ? Math.abs(rb.deviation)
          : -1
      if (devA !== devB) return devB - devA
      const valA = ra ? Number(ra.value) : -1
      const valB = rb ? Number(rb.value) : -1
      if (valA !== valB) return valB - valA
    }
    return Number(b.q) - Number(a.q)
  })

  return {
    symbols: filtered.slice(0, count).map((t) => t.s),
    total: filtered.length,
    marketTotal: tickers.length,
  }
}

/**
 * Orders ratio REST polling so symbols currently on screen are always fetched
 * first, followed by top-volume leaders up to a bounded cap instead of walking
 * all 350+ illiquid tail contracts every poll cycle.
 */
export function prioritizeRatioSymbols(
  visibleSymbols: readonly string[],
  topVolumeSymbols: readonly string[],
  maxCount = 60,
): string[] {
  const seen = new Set<string>()
  const result: string[] = []

  for (const sym of visibleSymbols) {
    if (!sym || seen.has(sym)) continue
    seen.add(sym)
    result.push(sym)
  }

  for (const sym of topVolumeSymbols) {
    if (result.length >= maxCount) break
    if (!sym || seen.has(sym)) continue
    seen.add(sym)
    result.push(sym)
  }

  return result
}
