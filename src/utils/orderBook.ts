import type { OkxOrderBook, OkxOrderBookLevel } from '../types/okx'

import { medianOf } from './signals'

export interface DepthLevel {
  price: number
  priceText: string
  /** Quantity in base coin (`contracts * ctVal`). */
  sizeCoin: number
  /** Approximate quote notional (`price * sizeCoin`). */
  notionalUsd: number
  orders: number
  /** Signed distance from mid price in percent (negative for bids, positive for asks). */
  distancePct: number
  /** Running cumulative notional from top of book down to this level. */
  cumulativeUsd: number
  /** Ratio of this level's notional to the book's median level notional. */
  multiple: number
  /** True when this level stands out as a concentrated liquidity wall. */
  isWall: boolean
}

export interface OrderBookPrecisionOption {
  step: number
  label: string
  multiplier: number
}

export interface OrderBookAnalysis {
  ts: number
  bestBid: number
  bestAsk: number
  mid: number
  /** Top-of-book bid/ask spread in basis points (always computed on raw quotes). */
  spreadBps: number
  /** Furthest distance from mid covered by the analyzed depth window (%). */
  coveragePct: number
  bids: DepthLevel[]
  asks: DepthLevel[]
  totalBidUsd: number
  totalAskUsd: number
  /** Share of analyzed depth sitting on the bid side (0–100). */
  bidSharePct: number
  /** Signed depth imbalance in [-1, 1]; positive means bid-heavy. */
  imbalance: number
  /** Top concentrated support walls on the bid side (largest first). */
  bidWalls: DepthLevel[]
  /** Top concentrated resistance walls on the ask side (largest first). */
  askWalls: DepthLevel[]
}

export interface AnalyzeOrderBookOptions {
  /**
   * Price bucket size for client-side aggregation (bids floored, asks ceiled).
   * Omit or pass `null` to keep raw exchange price levels.
   */
  step?: number | null
  /** Maximum number of (aggregated) levels per side included in the analysis. */
  maxLevels?: number
}

const DEFAULT_MAX_LEVELS = 20
/** Minimum multiple over median level size before a price level counts as a wall. */
const WALL_MIN_MULTIPLE = 3.0
/** Minimum share of its own side's analyzed depth so tiny ripples never tag as walls. */
const WALL_MIN_SIDE_SHARE = 0.15
const MAX_HIGHLIGHTED_WALLS = 2
const BUCKET_EPSILON = 1e-9

/**
 * Formats a tick step into a clean decimal string without scientific notation
 * or IEEE-754 trailing artifacts (e.g. `5e-6` -> `"0.000005"`).
 */
export function formatTickStep(step: number): string {
  if (!Number.isFinite(step) || step <= 0) return ''
  const clean = Number(step.toPrecision(10))
  const raw = String(clean)
  if (!raw.includes('e') && !raw.includes('E')) return raw
  const [mantissa, expPart] = raw.toLowerCase().split('e')
  const exp = Number(expPart)
  const [intPart, fracPart = ''] = mantissa.split('.')
  if (exp < 0) {
    const zeros = Math.max(0, Math.abs(exp) - intPart.length)
    return `0.${'0'.repeat(zeros)}${intPart}${fracPart}`.replace(/0+$/, '')
  }
  const digits = intPart + fracPart
  if (exp >= fracPart.length) {
    return digits + '0'.repeat(exp - fracPart.length)
  }
  const splitAt = intPart.length + exp
  return `${digits.slice(0, splitAt)}.${digits.slice(splitAt)}`
}

function stepDecimals(step: number): number {
  const formatted = formatTickStep(step)
  const dot = formatted.indexOf('.')
  return dot === -1 ? 0 : formatted.length - dot - 1
}

/**
 * Infers the contract's base tick size from `instrument.tickSz` when available,
 * falling back to the smallest observed price increment or decimal precision
 * in the order book snapshot.
 */
export function inferBaseTick(
  book: OkxOrderBook | null | undefined,
  tickSz?: string | number | null,
): number | null {
  const parsed = Number(tickSz)
  if (Number.isFinite(parsed) && parsed > 0) {
    return Number(parsed.toPrecision(10))
  }
  if (!book) return null

  const sampleLevels = [...book.bids.slice(0, 10), ...book.asks.slice(0, 10)]
  if (!sampleLevels.length) return null

  let maxDec = 0
  for (const row of sampleLevels) {
    const text = row[0]
    const dot = text.indexOf('.')
    if (dot !== -1) maxDec = Math.max(maxDec, text.length - dot - 1)
  }

  let minDiff = Infinity
  for (const side of [book.bids, book.asks]) {
    const limit = Math.min(side.length, 10)
    for (let i = 1; i < limit; i++) {
      const diff = Math.abs(Number(side[i - 1][0]) - Number(side[i][0]))
      if (diff > 0 && diff < minDiff) minDiff = diff
    }
  }

  if (Number.isFinite(minDiff) && minDiff > 0) {
    return Number(minDiff.toPrecision(6))
  }
  return maxDec > 0 ? Number((10 ** -maxDec).toPrecision(10)) : 1
}

/**
 * Builds four instrument-appropriate order book aggregation precisions derived
 * from the contract's `tickSz` and mid price, plus a sensible default step so
 * ultra-fine books like BTC/ETH do not open locked on 0.00% noise.
 */
export function getOrderBookPrecisions(
  baseTick: number | null,
  midPrice: number,
): { options: OrderBookPrecisionOption[]; defaultStep: number | null } {
  if (!baseTick || !Number.isFinite(baseTick) || baseTick <= 0) {
    return { options: [], defaultStep: null }
  }

  const tickBps = midPrice > 0 ? (baseTick / midPrice) * 10_000 : 1
  let multipliers: readonly number[]
  let defaultMultiplier: number

  if (tickBps < 0.25) {
    // Ultra-fine tick (e.g. BTC 0.1, ETH 0.01): widen buckets so structural walls surface.
    multipliers = [1, 10, 50, 100]
    defaultMultiplier = 10
  } else if (tickBps < 1.0) {
    // Mid-fine tick (e.g. SOL 0.01)
    multipliers = [1, 5, 10, 50]
    defaultMultiplier = 5
  } else {
    // Coarser tick already meaningful per tick (e.g. low-priced alts)
    multipliers = [1, 5, 10, 25]
    defaultMultiplier = 1
  }

  const options = multipliers.map((multiplier) => {
    const step = Number((baseTick * multiplier).toPrecision(10))
    return {
      step,
      label: formatTickStep(step),
      multiplier,
    }
  })

  const defaultOption =
    options.find((opt) => opt.multiplier === defaultMultiplier) ?? options[0]
  return { options, defaultStep: defaultOption?.step ?? null }
}

interface ParsedLevel {
  price: number
  priceText: string
  sizeCoin: number
  notionalUsd: number
  orders: number
  distancePct: number
  cumulativeUsd: number
}

function parseRawLevels(
  raw: readonly OkxOrderBookLevel[],
  ctVal: number,
  mid: number,
  maxLevels: number,
): { levels: ParsedLevel[]; totalUsd: number } {
  const parsed: ParsedLevel[] = []
  let cumulative = 0

  for (const row of raw) {
    if (parsed.length >= maxLevels) break
    const price = Number(row[0])
    const contracts = Number(row[1])
    const orders = Number(row[3])
    if (!(price > 0) || !(contracts > 0)) continue

    const sizeCoin = contracts * ctVal
    const notionalUsd = sizeCoin * price
    if (!Number.isFinite(notionalUsd) || !(notionalUsd > 0)) continue

    cumulative += notionalUsd
    const distancePct = mid > 0 ? ((price - mid) / mid) * 100 : 0

    parsed.push({
      price,
      priceText: row[0],
      sizeCoin,
      notionalUsd,
      orders: Number.isFinite(orders) && orders > 0 ? Math.round(orders) : 0,
      distancePct,
      cumulativeUsd: cumulative,
    })
  }

  return { levels: parsed, totalUsd: cumulative }
}

function aggregateLevels(
  raw: readonly OkxOrderBookLevel[],
  ctVal: number,
  mid: number,
  side: 'bid' | 'ask',
  step: number,
  maxLevels: number,
): { levels: ParsedLevel[]; totalUsd: number } {
  const decimals = stepDecimals(step)
  const buckets = new Map<
    number,
    {
      price: number
      priceText: string
      sizeCoin: number
      notionalUsd: number
      orders: number
    }
  >()

  for (const row of raw) {
    const price = Number(row[0])
    const contracts = Number(row[1])
    const orders = Number(row[3])
    if (!(price > 0) || !(contracts > 0)) continue

    const sizeCoin = contracts * ctVal
    const notionalUsd = sizeCoin * price
    if (!Number.isFinite(notionalUsd) || !(notionalUsd > 0)) continue

    const scaled = price / step
    const bucketIdx =
      side === 'bid'
        ? Math.max(1, Math.floor(scaled + BUCKET_EPSILON))
        : Math.max(1, Math.ceil(scaled - BUCKET_EPSILON))

    const existing = buckets.get(bucketIdx)
    const cleanOrders =
      Number.isFinite(orders) && orders > 0 ? Math.round(orders) : 0

    if (existing) {
      existing.sizeCoin += sizeCoin
      existing.notionalUsd += notionalUsd
      existing.orders += cleanOrders
    } else {
      // Stop opening new distant buckets once we have filled maxLevels.
      // Because OKX delivers bids descending and asks ascending, any further
      // levels will either stay in the current edge bucket or move further out.
      if (buckets.size >= maxLevels) break
      const bucketPrice = Number((bucketIdx * step).toPrecision(12))
      buckets.set(bucketIdx, {
        price: bucketPrice,
        priceText: bucketPrice.toFixed(decimals),
        sizeCoin,
        notionalUsd,
        orders: cleanOrders,
      })
    }
  }

  const ordered = [...buckets.values()].sort((a, b) =>
    side === 'bid' ? b.price - a.price : a.price - b.price,
  )

  const parsed: ParsedLevel[] = []
  let cumulative = 0
  for (const bucket of ordered) {
    cumulative += bucket.notionalUsd
    const distancePct = mid > 0 ? ((bucket.price - mid) / mid) * 100 : 0
    parsed.push({
      ...bucket,
      distancePct,
      cumulativeUsd: cumulative,
    })
  }

  return { levels: parsed, totalUsd: cumulative }
}

/**
 * Analyzes an OKX order book snapshot into bid/ask depth imbalance,
 * cumulative depth curves, coverage span, and statistically concentrated
 * support/resistance liquidity walls relative to the book's own median level.
 */
export function analyzeOrderBook(
  book: OkxOrderBook | null | undefined,
  ctVal = 1,
  options?: AnalyzeOrderBookOptions,
): OrderBookAnalysis | null {
  if (!book?.bids?.length || !book?.asks?.length) return null

  const resolvedCtVal = Number.isFinite(ctVal) && ctVal > 0 ? ctVal : 1
  const bestBid = Number(book.bids[0]?.[0])
  const bestAsk = Number(book.asks[0]?.[0])
  if (!(bestBid > 0) || !(bestAsk > 0) || bestAsk < bestBid) return null

  const mid = (bestBid + bestAsk) / 2
  const spreadBps = ((bestAsk - bestBid) / mid) * 10_000
  const maxLevels = Math.max(1, options?.maxLevels ?? DEFAULT_MAX_LEVELS)
  const step =
    options?.step && Number.isFinite(options.step) && options.step > 0
      ? options.step
      : null

  const bidData = step
    ? aggregateLevels(book.bids, resolvedCtVal, mid, 'bid', step, maxLevels)
    : parseRawLevels(book.bids, resolvedCtVal, mid, maxLevels)
  const askData = step
    ? aggregateLevels(book.asks, resolvedCtVal, mid, 'ask', step, maxLevels)
    : parseRawLevels(book.asks, resolvedCtVal, mid, maxLevels)

  const totalBookUsd = bidData.totalUsd + askData.totalUsd
  if (!(totalBookUsd > 0)) return null

  const allNotionals = [
    ...bidData.levels.map((l) => l.notionalUsd),
    ...askData.levels.map((l) => l.notionalUsd),
  ]
  const canDetectWalls = allNotionals.length >= 4
  const typicalLevel =
    medianOf(allNotionals) ?? totalBookUsd / Math.max(allNotionals.length, 1)

  const annotate = (
    levels: ParsedLevel[],
    sideTotalUsd: number,
  ): DepthLevel[] =>
    levels.map((level) => {
      const multiple = typicalLevel > 0 ? level.notionalUsd / typicalLevel : 0
      const sideShare = sideTotalUsd > 0 ? level.notionalUsd / sideTotalUsd : 0
      const isWall =
        canDetectWalls &&
        multiple >= WALL_MIN_MULTIPLE &&
        sideShare >= WALL_MIN_SIDE_SHARE
      return {
        ...level,
        multiple,
        isWall,
      }
    })

  const bids = annotate(bidData.levels, bidData.totalUsd)
  const asks = annotate(askData.levels, askData.totalUsd)

  const bidWalls = bids
    .filter((level) => level.isWall)
    .sort((a, b) => b.notionalUsd - a.notionalUsd)
    .slice(0, MAX_HIGHLIGHTED_WALLS)
  const askWalls = asks
    .filter((level) => level.isWall)
    .sort((a, b) => b.notionalUsd - a.notionalUsd)
    .slice(0, MAX_HIGHLIGHTED_WALLS)

  const bidSharePct = (bidData.totalUsd / totalBookUsd) * 100
  const imbalance = (bidData.totalUsd - askData.totalUsd) / totalBookUsd

  const bidSpanPct =
    bids.length > 0 ? Math.abs(bids[bids.length - 1].distancePct) : 0
  const askSpanPct =
    asks.length > 0 ? Math.abs(asks[asks.length - 1].distancePct) : 0
  const coveragePct = Math.max(bidSpanPct, askSpanPct)

  return {
    ts: Number(book.ts) || Date.now(),
    bestBid,
    bestAsk,
    mid,
    spreadBps,
    coveragePct,
    bids,
    asks,
    totalBidUsd: bidData.totalUsd,
    totalAskUsd: askData.totalUsd,
    bidSharePct,
    imbalance,
    bidWalls,
    askWalls,
  }
}
