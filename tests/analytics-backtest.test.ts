import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { en } from '../src/i18n/en'
import { zh } from '../src/i18n/zh'
import type { OkxKline } from '../src/types/okx'
import {
  buildAnalyticsReport,
  computeOutcomesFromKlines,
  filterSignalSamples,
  samplesToCsv,
  sortBreakdownRows,
  type SignalSample,
} from '../src/utils/signalAnalytics'
import { replayDecision } from '../src/utils/signalDecision'
import { runBacktest } from '../src/utils/signalBacktest'
import {
  MAX_JOURNAL_SAMPLES,
  clearJournal,
  getAllJournalSamples,
  getJournalSamplesByInstId,
  getJournalSamplesSince,
  putJournalSamples,
  subscribeJournal,
  updateJournalOutcomes,
  type JournalChangeEvent,
} from '../src/store/signalJournalDb'

const BAR_5M = 5 * 60 * 1000

function make5m(
  openTs: number,
  open: number,
  high: number,
  low: number,
  close: number,
  volQuote = 1000,
): OkxKline {
  return [
    String(openTs),
    String(open),
    String(high),
    String(low),
    String(close),
    '10',
    '10',
    String(volQuote),
    '1',
  ]
}

describe('signalAnalytics MFE/MAE and multi-dimensional report', () => {
  it('computes exact ret, MFE and MAE for up and down signals and skips incomplete horizons', () => {
    const t0 = 1_700_000_000_000
    // Three 5m bars covering [t0, t0 + 15m]:
    // bar1: dips to 98 (-2%), closes 101
    // bar2: spikes to 105 (+5%), closes 103
    // bar3: closes 102 (+2%)
    const klines: OkxKline[] = [
      make5m(t0, 100, 101.5, 98, 101),
      make5m(t0 + BAR_5M, 101, 105, 100.5, 103),
      make5m(t0 + 2 * BAR_5M, 103, 103.5, 101.5, 102),
    ]

    const upOutcomes = computeOutcomesFromKlines(
      { at: t0, triggerPrice: 100, direction: 'up' },
      klines,
      t0 + 20 * 60_000,
    )
    const prices = ({
      ret,
      mfe,
      mae,
    }: {
      ret: number
      mfe: number
      mae: number
    }) => ({ ret, mfe, mae })
    assert.equal(upOutcomes.m5?.coverage, 'complete')
    assert.equal(upOutcomes.m5?.barCoverageMs, BAR_5M)
    assert.deepEqual(prices(upOutcomes.m5!), { ret: 1, mfe: 1.5, mae: 2 })
    assert.deepEqual(prices(upOutcomes.m15!), { ret: 2, mfe: 5, mae: 2 })
    // Only 15m of bars exist -> h1 and h4 must stay undefined
    assert.equal(upOutcomes.h1, undefined)
    assert.equal(upOutcomes.h4, undefined)

    // Same price path for a bearish ('down') signal flips MFE and MAE
    const downOutcomes = computeOutcomesFromKlines(
      { at: t0, triggerPrice: 100, direction: 'down' },
      klines,
      t0 + 20 * 60_000,
    )
    assert.deepEqual(prices(downOutcomes.m15!), { ret: 2, mfe: 2, mae: 5 })
  })

  it('aggregates tier lift, regimes, backdrop, session, distribution, and CSV export', () => {
    const asiaTs = Date.UTC(2026, 0, 10, 3, 0)
    const usTs = Date.UTC(2026, 0, 11, 18, 0)
    const samples: SignalSample[] = [
      {
        id: 's1',
        instId: 'BTC-USDT-SWAP',
        at: asiaTs,
        headline: 'Confirmed breakout',
        tier: 'high',
        regime: 'confirmed-breakout',
        direction: 'up',
        families: ['price', 'flow'],
        kinds: ['range-break', 'volume'],
        backdropKinds: ['daily-coil'],
        reasons: [],
        triggerPrice: 100,
        source: 'live',
        outcomes: { m15: { ret: 2.0, mfe: 3.0, mae: 0.5 } },
      },
      {
        id: 's2',
        instId: 'ETH-USDT-SWAP',
        at: usTs,
        headline: 'Trend thrust',
        tier: 'standard',
        regime: 'trend-thrust',
        direction: 'down',
        families: ['price', 'flow'],
        kinds: ['momentum', 'volume'],
        backdropKinds: [],
        reasons: [],
        triggerPrice: 200,
        source: 'backtest',
        outcomes: { m15: { ret: 1.0, mfe: 0.5, mae: 1.5 } },
      },
    ]

    const report = buildAnalyticsReport(samples, 'm15')
    assert.equal(report.overall.total, 2)
    assert.equal(report.overall.continuationRate, 50)
    // Directional returns: +2.0 (up hit) and -1.0 (down miss) -> avg +0.5%
    assert.equal(report.overall.avgDirectionalRet, 0.5)
    assert.equal(report.byTier.high.continuationRate, 100)
    assert.equal(report.byTier.standard.continuationRate, 0)
    assert.equal(report.byBackdrop.length, 2)
    assert.equal(report.bySession.length, 2)

    const csv = samplesToCsv(samples)
    assert.ok(csv.startsWith('id,time_utc,instId,'))
    assert.ok(csv.includes('BTC-USDT-SWAP'))
    assert.ok(csv.includes('daily-coil'))

    // Daily trend sorted chronologically by UTC date
    for (const day of report.dailyTrend) {
      assert.equal(
        filterSignalSamples(samples, {
          drilldown: { dimension: 'date', key: day.date },
        }).length,
        day.total,
      )
    }
    for (const bucket of report.distribution) {
      assert.equal(
        filterSignalSamples(samples, {
          horizon: 'm15',
          drilldown: { dimension: 'bucket', key: bucket.label },
        }).length,
        bucket.count,
      )
    }
    assert.equal(report.dailyTrend.length, 2)
    assert.equal(report.dailyTrend[0].date, '2026-01-10')
    assert.equal(report.dailyTrend[0].label, '01-10')
    assert.equal(report.dailyTrend[0].total, 1)
    assert.equal(report.dailyTrend[0].continuationRate, 100)
    assert.equal(report.dailyTrend[1].date, '2026-01-11')
    assert.equal(report.dailyTrend[1].continuationRate, 0)
  })

  it('filters by tier, macro burst, direction, symbol, and drilldown dimensions', () => {
    const now = Date.UTC(2026, 0, 12, 12, 0)
    const samples: SignalSample[] = [
      {
        id: 'a',
        instId: 'BTC-USDT-SWAP',
        at: now - 2 * 60 * 60 * 1000,
        headline: 'Breakout',
        tier: 'high',
        regime: 'confirmed-breakout',
        direction: 'up',
        families: ['price', 'flow'],
        kinds: ['range-break', 'volume'],
        backdropKinds: ['daily-coil'],
        reasons: [],
        triggerPrice: 100,
        source: 'live',
        macroBurst: false,
        outcomes: { m15: { ret: 2, mfe: 3, mae: 0.5 } },
      },
      {
        id: 'b',
        instId: 'ETH-USDT-SWAP',
        at: now - 3 * 24 * 60 * 60 * 1000,
        headline: 'Burst dump',
        tier: 'standard',
        regime: null,
        direction: 'down',
        families: ['price', 'flow'],
        kinds: ['momentum', 'liquidation'],
        backdropKinds: [],
        reasons: [],
        triggerPrice: 200,
        source: 'backtest',
        macroBurst: true,
        outcomes: { m15: { ret: -1.5, mfe: 2, mae: 0.2 } },
      },
    ]

    assert.deepEqual(
      filterSignalSamples(samples, { tier: 'high' }, now).map((s) => s.id),
      ['a'],
    )
    assert.deepEqual(
      filterSignalSamples(samples, { macro: 'exclude' }, now).map((s) => s.id),
      ['a'],
    )
    assert.deepEqual(
      filterSignalSamples(samples, { macro: 'only' }, now).map((s) => s.id),
      ['b'],
    )
    assert.deepEqual(
      filterSignalSamples(samples, { direction: 'down' }, now).map((s) => s.id),
      ['b'],
    )
    assert.deepEqual(
      filterSignalSamples(samples, { symbolQuery: 'eth' }, now).map(
        (s) => s.id,
      ),
      ['b'],
    )
    assert.deepEqual(
      filterSignalSamples(samples, { window: '24h' }, now).map((s) => s.id),
      ['a'],
    )
    assert.deepEqual(
      filterSignalSamples(
        samples,
        { drilldown: { dimension: 'regime', key: 'other' } },
        now,
      ).map((s) => s.id),
      ['b'],
    )
    assert.deepEqual(
      filterSignalSamples(
        samples,
        { drilldown: { dimension: 'backdrop', key: 'none' } },
        now,
      ).map((s) => s.id),
      ['b'],
    )
    assert.deepEqual(
      filterSignalSamples(
        samples,
        { drilldown: { dimension: 'kind', key: 'volume' } },
        now,
      ).map((s) => s.id),
      ['a'],
    )
  })

  it('sorts breakdown rows with null metrics always last and has complete i18n labels', () => {
    const samples: SignalSample[] = [
      {
        id: 's1',
        instId: 'BTC-USDT-SWAP',
        at: 1_700_000_000_000,
        headline: 'A',
        tier: 'high',
        regime: 'confirmed-breakout',
        direction: 'up',
        families: ['price', 'flow'],
        kinds: ['volume'],
        backdropKinds: [],
        reasons: [],
        triggerPrice: 100,
        source: 'live',
        outcomes: { m15: { ret: 2, mfe: 3, mae: 1 } },
      },
      {
        id: 's2',
        instId: 'ETH-USDT-SWAP',
        at: 1_700_000_000_000,
        headline: 'B',
        tier: 'standard',
        regime: 'trend-thrust',
        direction: 'up',
        families: ['price', 'flow'],
        kinds: ['momentum'],
        backdropKinds: [],
        reasons: [],
        triggerPrice: 100,
        source: 'live',
        outcomes: { m15: { ret: -1, mfe: 0.5, mae: 2 } },
      },
      {
        id: 's3',
        instId: 'SOL-USDT-SWAP',
        at: 1_700_000_000_000,
        headline: 'C',
        tier: 'standard',
        regime: 'crowded-squeeze',
        direction: 'up',
        families: ['price', 'positioning'],
        kinds: ['funding'],
        backdropKinds: [],
        reasons: [],
        triggerPrice: 100,
        source: 'live',
      },
    ]

    const report = buildAnalyticsReport(samples, 'm15')
    const wrapped = report.byRegime.map((row) => ({ label: row.key, row }))

    const desc = sortBreakdownRows(wrapped, 'continuationRate', 'desc')
    assert.deepEqual(
      desc.map((x) => x.label),
      ['confirmed-breakout', 'trend-thrust', 'crowded-squeeze'],
    )

    const asc = sortBreakdownRows(wrapped, 'continuationRate', 'asc')
    assert.deepEqual(
      asc.map((x) => x.label),
      ['trend-thrust', 'confirmed-breakout', 'crowded-squeeze'],
    )

    // Ensure en and zh have matching kind & backdrop label maps
    assert.deepEqual(
      Object.keys(en.signalLab.kinds).sort(),
      Object.keys(zh.signalLab.kinds).sort(),
    )
    assert.deepEqual(
      Object.keys(en.signalLab.backdrops).sort(),
      Object.keys(zh.signalLab.backdrops).sort(),
    )
  })
})

describe('causal offline backtester', () => {
  it('triggers on a genuine breakout + volume surge without look-ahead and records future outcomes', () => {
    const startTs = Date.UTC(2026, 0, 1, 0, 0)
    // Build 420 five-minute bars (35 hours): quiet oscillation, then a sharp breakout + volume spike at bar 380,
    // followed by +3% continuation over the next 3 bars (15m).
    const klines5m: OkxKline[] = []
    for (let i = 0; i < 420; i++) {
      const ts = startTs + i * BAR_5M
      if (i < 380) {
        const base = 100 + Math.sin(i * 0.4) * 0.4
        const vol = 1000 + (i % 5) * 40
        klines5m.push(make5m(ts, base, base + 0.15, base - 0.15, base, vol))
      } else if (i === 380) {
        // Sudden +2.5% 5m jump with 12x quote volume
        klines5m.push(make5m(ts, 100.2, 103.0, 100.2, 102.8, 12000))
      } else {
        // Post-signal drift higher to ~105.5
        const step = Math.min(i - 380, 10)
        const px = 102.8 + step * 0.4
        klines5m.push(make5m(ts, px - 0.1, px + 0.3, px - 0.2, px, 1500))
      }
    }

    const fromTs = startTs + 360 * BAR_5M
    const samples = runBacktest([{ instId: 'SOL-USDT-SWAP', klines5m }], en, {
      fromTs,
    })

    assert.ok(samples.length >= 1, 'expected at least one backtest sample')
    const hit = samples.find(
      (s) => s.at === startTs + 381 * BAR_5M && s.direction === 'up',
    )
    assert.ok(hit, 'expected alert right at the close of spike bar 380')
    const replay = replayDecision(JSON.parse(JSON.stringify(hit)), en)
    assert.equal(replay?.tier, hit.tier)
    assert.equal(replay?.regime, hit.regime)
    assert.equal(replay?.direction, hit.direction)
    assert.deepEqual(
      replay?.reasons.map((r) => r.kind),
      hit.kinds,
    )
    assert.ok(hit.outcomes?.m15, 'expected +15m outcome to be computed')
    assert.ok(
      hit.outcomes!.m15!.ret > 0.5,
      `expected positive 15m follow-through, got ${hit.outcomes!.m15!.ret}`,
    )
    assert.ok(hit.outcomes!.m15!.mfe >= hit.outcomes!.m15!.ret)
  })
})

describe('signalJournalDb fallback persistence', () => {
  it('stores, updates outcomes, filters clear by source, and retrieves newest-first', async () => {
    await clearJournal()
    const base: Omit<SignalSample, 'id' | 'at' | 'source'> = {
      instId: 'BTC-USDT-SWAP',
      headline: 'Move',
      tier: 'high',
      regime: 'confirmed-breakout',
      direction: 'up',
      families: ['price', 'flow'],
      kinds: ['momentum', 'volume'],
      backdropKinds: [],
      reasons: [],
      triggerPrice: 50000,
    }
    await putJournalSamples([
      { ...base, id: 'live-1', at: 1000, source: 'live' },
      { ...base, id: 'bt-1', at: 2000, source: 'backtest' },
    ])

    await updateJournalOutcomes({
      'live-1': { m15: { ret: 1.5, mfe: 2.1, mae: 0.3 } },
    })

    const all = await getAllJournalSamples()
    assert.equal(all.length, 2)
    assert.equal(all[0].id, 'bt-1')
    assert.deepEqual(all[1].outcomes?.m15, { ret: 1.5, mfe: 2.1, mae: 0.3 })

    await clearJournal('backtest')
    const remaining = await getAllJournalSamples()
    assert.equal(remaining.length, 1)
    assert.equal(remaining[0].id, 'live-1')

    await clearJournal()
  })

  it('supports time-bounded and instrument queries and emits typed change events', async () => {
    assert.equal(MAX_JOURNAL_SAMPLES, 10000)
    await clearJournal()

    const events: JournalChangeEvent[] = []
    const unsubscribe = subscribeJournal((event) => events.push(event))
    try {
      const base: Omit<SignalSample, 'id' | 'instId' | 'at' | 'source'> = {
        headline: 'Move',
        tier: 'high',
        regime: 'confirmed-breakout',
        direction: 'up',
        families: ['price', 'flow'],
        kinds: ['momentum', 'volume'],
        backdropKinds: [],
        reasons: [],
        triggerPrice: 50000,
      }

      await putJournalSamples([
        {
          ...base,
          id: 'btc-old',
          instId: 'BTC-USDT-SWAP',
          at: 1000,
          source: 'live',
        },
        {
          ...base,
          id: 'eth-mid',
          instId: 'ETH-USDT-SWAP',
          at: 2000,
          source: 'live',
        },
        {
          ...base,
          id: 'btc-new',
          instId: 'BTC-USDT-SWAP',
          at: 3000,
          source: 'live',
        },
      ])

      const since = await getJournalSamplesSince(2000)
      assert.deepEqual(
        since.map((sample) => sample.id),
        ['btc-new', 'eth-mid'],
      )

      const btc = await getJournalSamplesByInstId('BTC-USDT-SWAP', 1000)
      assert.deepEqual(
        btc.map((sample) => sample.id),
        ['btc-old', 'btc-new'],
      )

      const btcRecent = await getJournalSamplesByInstId('BTC-USDT-SWAP', 2000)
      assert.deepEqual(
        btcRecent.map((sample) => sample.id),
        ['btc-new'],
      )

      await updateJournalOutcomes({
        'btc-new': { m5: { ret: 0.4, mfe: 0.6, mae: 0.1 } },
      })
      await clearJournal('live')

      assert.deepEqual(events, [
        { kind: 'put', minAt: 1000 },
        { kind: 'update' },
        { kind: 'clear', source: 'live' },
      ])
    } finally {
      unsubscribe()
      await clearJournal()
    }
  })
})
