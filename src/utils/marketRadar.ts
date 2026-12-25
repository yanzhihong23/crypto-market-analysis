import type { MarketLiquidationSummary } from '../store/okxMarketRadar'
import type { OkxOpenInterest, OkxTicker } from '../types/okx'

export type RadarCategory = 'all' | 'liquidation' | 'extreme' | 'mover'

export interface RadarCandidate {
  instId: string
  symbol: string
  last: number
  lastText: string
  percent24h: number
  range24hPct: number
  quoteVol24h: number
  /** 5-minute liquidated share of open interest (%). */
  liqSharePct: number | null
  /** Approximate USD value liquidated in the last 5 minutes. */
  liqUsd: number | null
  /** True when longs represent the larger side of 5m liquidations. */
  liqLongs: boolean | null
  /** Present when live price is pressed right against its 24h extreme. */
  nearExtreme: 'high' | 'low' | null
  /** Matched radar categories (excluding `'all'`). */
  categories: Exclude<RadarCategory, 'all'>[]
  score: number
}

const MIN_EXTREME_QUOTE_VOL = 1_500_000
const MIN_EXTREME_RANGE_PCT = 2.0
const EXTREME_EDGE_POSITION = 0.04
const EXTREME_MAX_DISTANCE_PCT = 0.35

const MIN_MOVER_QUOTE_VOL = 3_000_000
const MIN_MOVER_ABS_PERCENT = 6.0

/** Minimum 5m liquidation share of OI (%) to surface on the radar. */
const MIN_RADAR_LIQ_SHARE_PCT = 0.03
/** Minimum 5m liquidated USD value so micro-OI illiquid contracts stay quiet. */
const MIN_RADAR_LIQ_USD = 15_000

const MAX_RESULTS_PER_VIEW = 40

/**
 * Scans exchange-wide OKX SWAP tickers + open interest + live 5m liquidations
 * to surface active anomalies on contracts that are NOT yet on the watchlist.
 */
export function buildMarketRadarCandidates({
  tickers,
  openInterests,
  liquidations,
  watchedInstIds,
}: {
  tickers: readonly OkxTicker[]
  openInterests: readonly OkxOpenInterest[]
  liquidations: ReadonlyMap<string, MarketLiquidationSummary>
  watchedInstIds: ReadonlySet<string>
}): RadarCandidate[] {
  const oiByInstId = new Map<string, OkxOpenInterest>()
  for (const row of openInterests) {
    if (row?.instId) oiByInstId.set(row.instId, row)
  }

  const candidates: RadarCandidate[] = []

  for (const ticker of tickers) {
    const instId = ticker.instId
    if (!instId || !instId.endsWith('-USDT-SWAP')) continue
    if (watchedInstIds.has(instId)) continue

    const last = Number(ticker.last)
    const open24h = Number(ticker.open24h)
    const high24h = Number(ticker.high24h)
    const low24h = Number(ticker.low24h)
    const volCcy24h = Number(ticker.volCcy24h)

    if (!(last > 0) || !(open24h > 0)) continue

    const percent24h = ((last - open24h) / open24h) * 100
    const range24hPct =
      high24h > low24h && low24h > 0 ? ((high24h - low24h) / last) * 100 : 0
    const quoteVol24h =
      Number.isFinite(volCcy24h) && volCcy24h > 0 ? volCcy24h * last : 0

    // 1. Live 5m forced liquidations.
    let liqSharePct: number | null = null
    let liqUsd: number | null = null
    let liqLongs: boolean | null = null
    const liq = liquidations.get(instId)
    const oiRow = oiByInstId.get(instId)
    const oiContracts = oiRow ? Number(oiRow.oi) : 0
    const oiUsd = oiRow ? Number(oiRow.oiUsd) : 0

    if (liq && liq.total > 0 && oiContracts > 0) {
      const share = (liq.total / oiContracts) * 100
      const usd = oiUsd > 0 ? (liq.total / oiContracts) * oiUsd : 0
      if (share >= MIN_RADAR_LIQ_SHARE_PCT && usd >= MIN_RADAR_LIQ_USD) {
        liqSharePct = share
        liqUsd = usd
        liqLongs = liq.long >= liq.short
      }
    }

    // 2. Price pressed against its 24h high or low on liquid volume.
    let nearExtreme: 'high' | 'low' | null = null
    if (
      quoteVol24h >= MIN_EXTREME_QUOTE_VOL &&
      range24hPct >= MIN_EXTREME_RANGE_PCT &&
      high24h > low24h
    ) {
      const pos = (last - low24h) / (high24h - low24h)
      const distHighPct = ((high24h - last) / last) * 100
      const distLowPct = ((last - low24h) / last) * 100
      if (
        pos >= 1 - EXTREME_EDGE_POSITION &&
        distHighPct <= EXTREME_MAX_DISTANCE_PCT
      ) {
        nearExtreme = 'high'
      } else if (
        pos <= EXTREME_EDGE_POSITION &&
        distLowPct <= EXTREME_MAX_DISTANCE_PCT
      ) {
        nearExtreme = 'low'
      }
    }

    // 3. Large directional move on liquid 24h turnover.
    const isMover =
      quoteVol24h >= MIN_MOVER_QUOTE_VOL &&
      Math.abs(percent24h) >= MIN_MOVER_ABS_PERCENT

    const categories: Exclude<RadarCategory, 'all'>[] = []
    if (liqSharePct !== null) categories.push('liquidation')
    if (nearExtreme !== null) categories.push('extreme')
    if (isMover) categories.push('mover')

    if (!categories.length) continue

    // Rank liquidations highest (proven highest alpha in live telemetry),
    // then 24h range breakouts weighted by turnover, then large movers.
    let score = 0
    if (liqSharePct !== null) {
      score += 100 + Math.min(liqSharePct * 200, 120)
    }
    if (nearExtreme !== null) {
      score += 40 + Math.min(Math.log10(Math.max(quoteVol24h, 1)) * 4, 36)
    }
    if (isMover) {
      score +=
        Math.min(Math.abs(percent24h) * 2.5, 50) +
        Math.min(Math.log10(Math.max(quoteVol24h, 1)) * 2, 18)
    }

    candidates.push({
      instId,
      symbol: instId.split('-')[0],
      last,
      lastText: ticker.last,
      percent24h,
      range24hPct,
      quoteVol24h,
      liqSharePct,
      liqUsd,
      liqLongs,
      nearExtreme,
      categories,
      score,
    })
  }

  return candidates.sort((a, b) => b.score - a.score)
}

export function filterRadarCandidates(
  candidates: readonly RadarCandidate[],
  category: RadarCategory,
  query = '',
): RadarCandidate[] {
  const q = query.trim().toLowerCase()
  const filtered = candidates.filter((item) => {
    if (category !== 'all' && !item.categories.includes(category)) return false
    if (q && !item.symbol.toLowerCase().includes(q)) return false
    return true
  })

  if (category === 'liquidation') {
    return [...filtered]
      .sort((a, b) => (b.liqSharePct ?? 0) - (a.liqSharePct ?? 0))
      .slice(0, MAX_RESULTS_PER_VIEW)
  }
  if (category === 'extreme') {
    return [...filtered]
      .sort((a, b) => b.quoteVol24h - a.quoteVol24h)
      .slice(0, MAX_RESULTS_PER_VIEW)
  }
  if (category === 'mover') {
    return [...filtered]
      .sort((a, b) => Math.abs(b.percent24h) - Math.abs(a.percent24h))
      .slice(0, MAX_RESULTS_PER_VIEW)
  }
  return filtered.slice(0, MAX_RESULTS_PER_VIEW)
}
