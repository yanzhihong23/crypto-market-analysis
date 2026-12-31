// P2-A input requirements only. Do not route production backtests through fixtures.
import type { SignalKind } from '../../src/utils/signals'
import type { OutcomeHorizon } from '../../src/utils/signalAnalytics'

export const archiveContract = {
  schema: 'market-archive/v1',
  mappingVersion: '1',
  mergeVersion: '1',
  sampleSha256:
    '64f6ea2f312216535473c3c48e979de3e413a1a167b6c369be09455b2f871beb',
  profile: 'vigil-closed-5m-strict-v1',
  // Conservative fetch budgets, not detector thresholds.
  history: {
    candle5m: 301,
    daily: 120,
    dailyOi: 100,
    oi5m: 102,
    taker5m: 101,
    ratio5m: 101,
    contractRatio5m: 101,
    eliteRatio5m: 101,
    settlement: 101,
  },
  maxAge: {
    grid: 'exact-closed-bucket',
    daily: 'last-closed-session',
    settlement: 'last-scheduled-settlement',
    events: 'unsupported',
  },
  session: { daily: '1Dutc', dailyOi: '1D' },
  benchmark: 'BTC-USDT-SWAP',
  minBoardSymbols: 8,
  stateWarmupMs: 30 * 60_000,
  labelMinutes: { m5: 5, m15: 15, h1: 60, h4: 240 } satisfies Record<
    OutcomeHorizon,
    number
  >,
  labelSource: 'candle1m',
} as const

type Source =
  | keyof typeof archiveContract.history
  | 'board'
  | 'btc5m'
  | 'liquidation-orders'
  | 'open-interest'
  | 'books5'
  | 'trades-all'
  | 'index-tickers'

type Requirement = {
  required: readonly Source[]
  status: 'grid' | 'event-adapter-required'
}
const grid = (...required: Source[]): Requirement => ({
  required,
  status: 'grid',
})
const events = (...required: Source[]): Requirement => ({
  required,
  status: 'event-adapter-required',
})

export const requiredByRule = {
  momentum: grid('candle5m'),
  volatility: grid('candle5m'),
  compression: grid('candle5m'),
  breakout: grid('candle5m', 'daily'),
  'range-break': grid('candle5m', 'daily'),
  rejection: grid('candle5m'),
  strength: grid('candle5m', 'board', 'btc5m'),
  volume: grid('candle5m'),
  taker: grid('taker5m'),
  'open-interest': grid('oi5m', 'candle5m'),
  liquidation: events('liquidation-orders', 'open-interest'),
  ratio: grid('ratio5m'),
  divergence: grid('contractRatio5m', 'eliteRatio5m'),
  funding: grid('settlement'),
  'funding-shift': grid('settlement'),
  basis: events('trades-all', 'index-tickers'),
  spread: events('books5'),
} satisfies Record<SignalKind, Requirement>
