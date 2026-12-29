import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  detectMacroBurstIds,
  groupAlertsForTape,
  macroBurstThreshold,
} from '../src/utils/alertEngine'
import {
  buildKeyLevelLines,
  buildQuickPriceLevels,
  buildTakerFlowSeries,
  mergeRatioWithTopTraders,
  snapSignalsToPriceSeries,
} from '../src/utils/detailChartHelpers'
import {
  buildMarketRadarCandidates,
  filterRadarCandidates,
} from '../src/utils/marketRadar'
import {
  analyzeOrderBook,
  formatTickStep,
  getOrderBookPrecisions,
  inferBaseTick,
} from '../src/utils/orderBook'
import {
  clearMarketLiquidations,
  getMarketLiquidationSnapshot,
  recordMarketLiquidations,
} from '../src/store/okxMarketRadar'
import {
  clearJournal,
  getJournalSamplesByInstId,
  markJournalMacroBurst,
  putJournalSamples,
} from '../src/store/signalJournalDb'
import type { OkxOpenInterest, OkxTicker } from '../src/types/okx'
import type { SignalSample } from '../src/utils/signalAnalytics'

describe('macro burst detection and tape aggregation', () => {
  it('flags synchronized same-direction symbols within the rolling window', () => {
    const now = 1_700_000_000_000
    assert.equal(macroBurstThreshold(10), 3)
    assert.equal(macroBurstThreshold(16), 4)

    const candidates = [
      {
        id: 'btc-1',
        instId: 'BTC-USDT-SWAP',
        at: now - 60_000,
        direction: 'down' as const,
        tier: 'standard' as const,
      },
      {
        id: 'eth-1',
        instId: 'ETH-USDT-SWAP',
        at: now - 30_000,
        direction: 'down' as const,
        tier: 'high' as const,
      },
      {
        id: 'sol-1',
        instId: 'SOL-USDT-SWAP',
        at: now,
        direction: 'down' as const,
        tier: 'standard' as const,
      },
      {
        id: 'xau-1',
        instId: 'XAU-USDT-SWAP',
        at: now,
        direction: 'up' as const,
        tier: 'standard' as const,
      },
    ]

    const smallBoard = detectMacroBurstIds(candidates, now, 10)
    assert.deepEqual([...smallBoard.burstIds].sort(), [
      'btc-1',
      'eth-1',
      'sol-1',
    ])
    assert.equal(smallBoard.groups.has('down'), true)
    assert.equal(smallBoard.groups.has('up'), false)

    // 16-symbol board requires 4 distinct symbols, so 3 down symbols stay isolated.
    const largeBoard = detectMacroBurstIds(candidates, now, 16)
    assert.equal(largeBoard.burstIds.size, 0)
  })

  it('collapses macro-burst alerts on the tape while keeping isolated entries intact', () => {
    const t0 = 1_700_000_000_000
    const alerts = [
      {
        id: 'a4',
        instId: 'SOL-USDT-SWAP',
        at: t0,
        direction: 'down' as const,
        tier: 'standard' as const,
        marketDirection: 'down' as const,
        macroBurst: true,
      },
      {
        id: 'a3',
        instId: 'XAU-USDT-SWAP',
        at: t0 - 10_000,
        direction: 'up' as const,
        tier: 'standard' as const,
        macroBurst: false,
      },
      {
        id: 'a2',
        instId: 'ETH-USDT-SWAP',
        at: t0 - 20_000,
        direction: 'down' as const,
        tier: 'high' as const,
        marketDirection: 'down' as const,
        macroBurst: true,
      },
      {
        id: 'a1',
        instId: 'BTC-USDT-SWAP',
        at: t0 - 30_000,
        direction: 'down' as const,
        tier: 'standard' as const,
        marketDirection: 'down' as const,
        macroBurst: true,
      },
    ]

    const grouped = groupAlertsForTape(alerts)
    assert.equal(grouped.length, 2)
    assert.equal(grouped[0].kind, 'burst')
    if (grouped[0].kind === 'burst') {
      assert.equal(grouped[0].direction, 'down')
      assert.equal(grouped[0].alerts.length, 3)
      // High-tier ETH becomes the lead symbol for click-through.
      assert.equal(grouped[0].lead.instId, 'ETH-USDT-SWAP')
      assert.equal(grouped[0].hasHigh, true)
    }
    assert.equal(grouped[1].kind, 'single')
    if (grouped[1].kind === 'single') {
      assert.equal(grouped[1].alert.instId, 'XAU-USDT-SWAP')
    }
  })

  it('retroactively tags journal samples as macro bursts and filters by instId', async () => {
    await clearJournal()
    const base: SignalSample = {
      id: 's1',
      instId: 'BTC-USDT-SWAP',
      at: 1_700_000_000_000,
      headline: 'Move with flow',
      tier: 'standard',
      regime: 'trend-thrust',
      direction: 'down',
      families: ['price', 'flow'],
      kinds: ['momentum', 'volume'],
      backdropKinds: [],
      reasons: [],
      triggerPrice: 90000,
      source: 'live',
    }
    await putJournalSamples([
      base,
      { ...base, id: 's2', instId: 'ETH-USDT-SWAP', at: base.at + 5000 },
    ])
    const updated = await markJournalMacroBurst(['s1'])
    assert.equal(updated, 1)

    const btcSamples = await getJournalSamplesByInstId('BTC-USDT-SWAP', 0)
    assert.equal(btcSamples.length, 1)
    assert.equal(btcSamples[0].macroBurst, true)
    await clearJournal()
  })
})

describe('market-wide un-watched anomaly radar', () => {
  it('prunes expired liquidations lazily and ranks un-watched anomalies', () => {
    clearMarketLiquidations()
    const now = 1_700_000_000_000
    recordMarketLiquidations(
      'WIF-USDT-SWAP',
      [
        { ts: now - 10 * 60_000, sz: 500, long: true }, // expired
        { ts: now - 30_000, sz: 120, long: true },
        { ts: now - 10_000, sz: 30, long: false },
      ],
      now,
    )

    const snapshot = getMarketLiquidationSnapshot(now)
    assert.equal(snapshot.get('WIF-USDT-SWAP')?.long, 120)
    assert.equal(snapshot.get('WIF-USDT-SWAP')?.short, 30)

    const mkTicker = (
      instId: string,
      last: number,
      open24h: number,
      high24h: number,
      low24h: number,
      volCcy24h: number,
    ): OkxTicker => ({
      instType: 'SWAP',
      instId,
      last: String(last),
      lastSz: '1',
      askPx: String(last),
      askSz: '1',
      bidPx: String(last),
      bidSz: '1',
      open24h: String(open24h),
      high24h: String(high24h),
      low24h: String(low24h),
      volCcy24h: String(volCcy24h),
      vol24h: String(volCcy24h),
      sodUtc0: String(open24h),
      sodUtc8: String(open24h),
      ts: String(now),
    })

    const tickers: OkxTicker[] = [
      // Already watched -> excluded
      mkTicker('BTC-USDT-SWAP', 95000, 88000, 95100, 87000, 10000),
      // Un-watched liquidation spike
      mkTicker('WIF-USDT-SWAP', 2.0, 2.02, 2.1, 1.95, 2_000_000),
      // Un-watched near 24h high + big mover
      mkTicker('SUI-USDT-SWAP', 4.0, 3.5, 4.005, 3.45, 5_000_000),
      // Quiet un-watched contract -> excluded
      mkTicker('QUIET-USDT-SWAP', 1.0, 1.0, 1.01, 0.99, 500_000),
    ]
    const openInterests: OkxOpenInterest[] = [
      {
        instType: 'SWAP',
        instId: 'WIF-USDT-SWAP',
        oi: '100000',
        oiCcy: '100000',
        oiUsd: '20000000',
        ts: String(now),
      },
    ]

    const candidates = buildMarketRadarCandidates({
      tickers,
      openInterests,
      liquidations: snapshot,
      watchedInstIds: new Set(['BTC-USDT-SWAP']),
    })

    assert.equal(candidates.length, 2)
    // Liquidation spike ranks above non-liquidation mover/extreme.
    assert.equal(candidates[0].instId, 'WIF-USDT-SWAP')
    assert.equal(candidates[0].liqLongs, true)
    assert.equal(candidates[1].instId, 'SUI-USDT-SWAP')
    assert.equal(candidates[1].nearExtreme, 'high')

    const extremesOnly = filterRadarCandidates(candidates, 'extreme')
    assert.deepEqual(
      extremesOnly.map((c) => c.instId),
      ['SUI-USDT-SWAP'],
    )
    clearMarketLiquidations()
  })
})

describe('detail chart helpers (CVD, top-trader overlay, markers, levels)', () => {
  it('computes net taker flow, buy share, and cumulative CVD oldest-first', () => {
    const series = buildTakerFlowSeries(
      [
        ['3000', '40', '60'], // newest: net +20
        ['2000', '70', '30'], // net -40
        ['1000', '20', '80'], // oldest: net +60
      ],
      1000,
    )
    assert.equal(series.length, 3)
    assert.deepEqual(
      series.map((p) => p.net),
      [60, -40, 20],
    )
    assert.deepEqual(
      series.map((p) => p.cvd),
      [60, 20, 40],
    )
    assert.equal(series[0].buyShare, 80)
  })

  it('merges 5m crowd ratio and 1H top-trader ratio cleanly on one axis', () => {
    const merged = mergeRatioWithTopTraders(
      [
        ['4200000', '1.85'],
        ['3600000', '1.8'],
        ['1800000', '1.7'],
        ['0', '1.6'],
      ],
      [
        ['3600000', '1.1'],
        ['0', '1.2'],
      ],
      0,
    )
    assert.equal(merged.hasTopRatio, true)
    assert.equal(merged.points.length, 4)
    assert.deepEqual(merged.points[0], { time: 0, value: 1.6, secondary: 1.2 })
    // Midpoint between 1.2 and 1.1 interpolates to 1.15 so tooltips show both series.
    assert.equal(merged.points[1].time, 1800000)
    assert.equal(merged.points[1].value, 1.7)
    assert.equal(Number(merged.points[1].secondary?.toFixed(2)), 1.15)
    assert.deepEqual(merged.points[2], {
      time: 3600000,
      value: 1.8,
      secondary: 1.1,
    })
    // Current partial bar after latest 1H sample carries forward 1.1.
    assert.deepEqual(merged.points[3], {
      time: 4200000,
      value: 1.85,
      secondary: 1.1,
    })
  })

  it('snaps historical signal samples onto nearest price candle and deduplicates key levels', () => {
    const price = [
      { time: 1000 * 60 * 0, value: 100 },
      { time: 1000 * 60 * 15, value: 102 },
      { time: 1000 * 60 * 30, value: 105 },
    ]
    const sample: SignalSample = {
      id: 'm1',
      instId: 'SOL-USDT-SWAP',
      at: 1000 * 60 * 16,
      headline: 'Confirmed breakout',
      tier: 'high',
      regime: 'confirmed-breakout',
      direction: 'up',
      families: ['price', 'flow'],
      kinds: ['range-break', 'volume'],
      backdropKinds: [],
      reasons: [],
      triggerPrice: 102.5,
      source: 'live',
      outcomes: { m15: { ret: 1.25, mfe: 1.5, mae: 0.2 } },
    }

    const markers = snapSignalsToPriceSeries([sample], price)
    assert.equal(markers.length, 1)
    assert.equal(markers[0].x, 1000 * 60 * 15)
    assert.equal(markers[0].y, 102)
    assert.equal(markers[0].outcome15m, '+1.25%')

    const levels = buildKeyLevelLines({
      daily: {
        high30d: 120,
        low30d: 80,
        high7d: 120.02, // within 0.08% of 30D high -> deduplicated
        low7d: 95,
        range7d: 4,
        range30d: 5,
        return7d: 5,
        return30d: 10,
        coil: null,
      },
      high24h: 110,
      low24h: 98,
      open: 101,
      labels: {
        high30d: '30D H',
        low30d: '30D L',
        high7d: '7D H',
        low7d: '7D L',
        high24h: '24H H',
        low24h: '24H L',
        open: 'Open',
      },
    })
    assert.deepEqual(
      levels.map((l) => l.label),
      ['30D H', '30D L', '7D L', '24H H', '24H L', 'Open'],
    )

    const quickLevels = buildQuickPriceLevels({
      daily: {
        high30d: 120,
        low30d: 80,
        high7d: 120,
        low7d: 95,
        range7d: 4,
        range30d: 5,
        return7d: 5,
        return30d: 10,
        coil: null,
      },
      high24h: 110,
      low24h: 98,
      labels: {
        high24h: '24H high',
        low24h: '24H low',
        high7d: '7D high',
        low7d: '7D low',
        high30d: '30D high',
        low30d: '30D low',
      },
    })
    assert.equal(quickLevels.length, 5)
  })
})

describe('order book depth imbalance and liquidity wall analysis', () => {
  it('computes spread, ctVal-scaled depth share, and detects concentrated walls', () => {
    // 10 bids & 10 asks; bid level #3 has a 6x concentrated wall, ask levels are uniform.
    const bids: Array<[string, string, string, string]> = [
      ['100.00', '100', '0', '4'],
      ['99.90', '100', '0', '3'],
      ['99.80', '700', '0', '12'], // concentrated support wall
      ['99.70', '100', '0', '2'],
      ['99.60', '100', '0', '2'],
      ['99.50', '100', '0', '2'],
      ['99.40', '100', '0', '2'],
      ['99.30', '100', '0', '2'],
      ['99.20', '100', '0', '2'],
      ['99.10', '100', '0', '2'],
    ]
    const asks: Array<[string, string, string, string]> = [
      ['100.10', '100', '0', '4'],
      ['100.20', '100', '0', '3'],
      ['100.30', '100', '0', '3'],
      ['100.40', '100', '0', '2'],
      ['100.50', '100', '0', '2'],
      ['100.60', '100', '0', '2'],
      ['100.70', '100', '0', '2'],
      ['100.80', '100', '0', '2'],
      ['100.90', '100', '0', '2'],
      ['101.00', '100', '0', '2'],
    ]

    const result = analyzeOrderBook({ bids, asks, ts: '1700000000000' }, 0.1)
    assert.ok(result)
    assert.equal(Number(result.spreadBps.toFixed(1)), 10.0)
    // Bid total ~15,961 USD vs Ask total ~10,055 USD -> bid-heavy (~61.4%).
    assert.ok(result.bidSharePct > 60)
    assert.ok(result.imbalance > 0.2)
    assert.equal(result.bidWalls.length, 1)
    assert.equal(result.bidWalls[0].priceText, '99.80')
    assert.equal(result.bidWalls[0].orders, 12)
    assert.ok(result.bidWalls[0].multiple >= 6)
    // Uniform asks produce zero false walls.
    assert.equal(result.askWalls.length, 0)
  })

  it('derives clean tick precision options and aggregates bids (floor) / asks (ceil)', () => {
    assert.equal(formatTickStep(1e-6), '0.000001')
    assert.equal(formatTickStep(0.000001 * 5), '0.000005')
    assert.equal(formatTickStep(0.1 * 10), '1')

    // BTC-like ultra-fine book defaults to 10x aggregation (0.1 -> 1).
    const btcPrec = getOrderBookPrecisions(0.1, 70_000)
    assert.deepEqual(
      btcPrec.options.map((o) => o.label),
      ['0.1', '1', '5', '10'],
    )
    assert.equal(btcPrec.defaultStep, 1)

    // Low-priced alt with coarse tick stays on 1x by default.
    const altPrec = getOrderBookPrecisions(0.000001, 0.0031)
    assert.deepEqual(
      altPrec.options.map((o) => o.label),
      ['0.000001', '0.000005', '0.00001', '0.000025'],
    )
    assert.equal(altPrec.defaultStep, 0.000001)

    // Split orders around 69990.x merge into one concentrated bid wall at step=5,
    // while raw top-of-book spread stays true to 70000.0 / 70000.1.
    const bids: Array<[string, string, string, string]> = [
      ['70000.0', '10', '0', '2'],
      ['69999.5', '10', '0', '2'],
      ['69995.8', '10', '0', '2'],
      ['69995.2', '10', '0', '2'],
      ['69990.4', '90', '0', '5'],
      ['69990.2', '90', '0', '4'],
      ['69990.0', '90', '0', '3'],
      ['69985.5', '10', '0', '2'],
      ['69980.5', '10', '0', '2'],
    ]
    const asks: Array<[string, string, string, string]> = [
      ['70000.1', '10', '0', '2'],
      ['70004.9', '10', '0', '2'],
      ['70005.2', '10', '0', '2'],
      ['70010.5', '10', '0', '2'],
      ['70015.5', '10', '0', '2'],
      ['70020.5', '10', '0', '2'],
    ]

    const rawBook = { bids, asks, ts: '1700000000000' }
    assert.equal(inferBaseTick(rawBook, '0.1'), 0.1)

    const agg = analyzeOrderBook(rawBook, 0.01, { step: 5 })
    assert.ok(agg)
    // True top-of-book spread preserved (0.1 / 70000.05 * 10000 ≈ 0.014 bps).
    assert.equal(agg.bestBid, 70000)
    assert.equal(agg.bestAsk, 70000.1)
    assert.ok(agg.spreadBps < 0.05)

    // Bids floored: 70000.0 -> 70000, 69999.5 -> 69995, 69990.x -> 69990.
    assert.equal(agg.bids[0].priceText, '70000')
    assert.equal(agg.bids[1].priceText, '69995')
    // Asks ceiled: 70000.1 & 70004.9 both merge into 70005.
    assert.equal(agg.asks[0].priceText, '70005')
    assert.equal(agg.asks[0].orders, 4)

    // The split 69990.x orders aggregate into a single 69990 bid wall.
    assert.equal(agg.bidWalls.length, 1)
    assert.equal(agg.bidWalls[0].priceText, '69990')
    assert.equal(agg.bidWalls[0].orders, 12)
    assert.ok(agg.coveragePct > 0.02)
  })
})
