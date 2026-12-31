import type { OkxKline } from '../../types/okx'
import type { BetaBaseline, Coil, DailyStats, KlineStats } from '../klineStats'
import type { Baseline } from '../signals'

export const formatPercent = (value: number, digits = 2) =>
  `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`

/**
 * Two significant figures rather than a fixed decimal place, because a spread
 * spans three orders of magnitude across one board.
 */
export const formatBps = (bps: number) => `${Number(bps.toPrecision(2))}bp`

/**
 * How much of its usual a flow/volatility/spread reading has to be, on top of
 * clearing three sigma.
 */
export const SURGE_MULTIPLE = 1.5

/**
 * Everything one instrument can be seen through at one moment. Flat and plain
 * on purpose: whoever assembles it — a card rendering, or the pass that walks
 * the whole board looking for something to announce — hands over the same
 * shape, so the ring and the alert are one computation rather than two.
 */
export interface SignalInput {
  last: number
  high24h: number
  low24h: number
  /** Session candles, already held for the sparkline. */
  klines?: OkxKline[]
  stats?: KlineStats | null
  /** Five-minute move off the live buffer, in percent. */
  pricePercent?: number | null
  /** Five-minute open interest move, in percent. */
  oiPercent?: number | null
  /** Contracts closed out by the exchange in the last five minutes, by side. */
  liquidation?: { long: number; short: number } | null
  /** Open contracts, which is what the above is only meaningful against. */
  openInterest?: number | null
  /** The middle of the board's five-minute moves, to net the market out. */
  boardPercent?: number | null
  momentumBaseline?: Baseline | null
  /** Rolling 5m beta and residual volatility against BTC, for `strength`. */
  betaBaseline?: BetaBaseline | null
  /** How quiet the last two hours have been off the uncut 5m candles. */
  coil?: Coil | null
  /** A month and a week of daily bars, for medium-term range breaks. */
  daily?: DailyStats | null
  oiChangeBaseline?: Baseline | null
  /** Already a deviation: the ratio arrives with its own history. */
  ratioDeviation?: number | null
  /** The same, for the gap between the elite and crowd ratios. */
  divergenceDeviation?: number | null
  /** Signed share of the bar's market orders, +1 all buying, -1 all selling. */
  takerImbalance?: number | null
  /** Also already a deviation: the split is polled with its own history. */
  takerDeviation?: number | null
  /** Best ask over best bid as a share of the mid, in basis points. */
  spreadBps?: number | null
  spreadBaseline?: Baseline | null
  fundingRate?: string
  fundingBaseline?: Baseline | null
  fundingShiftBaseline?: Baseline | null
  fundingPrev?: string
  /** Spot index the contract settles against. */
  indexPrice?: number
  /** Smoothed basis off the 30m rolling basis buffer, in percent. */
  basisPercent?: number | null
  /** Rolling 30m basis baseline for suppressing chronic steady-state discounts. */
  basisBaseline?: Baseline | null
  now?: number
}
