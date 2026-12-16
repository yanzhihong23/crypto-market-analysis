import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { en } from '../src/i18n/en'
import {
  baselineOf,
  deviationFrom,
  flagStateOf,
  logBaselineOf,
  logDeviationFrom,
  type Signal,
} from '../src/utils/signals'
import { betaBaselineOf, klineStatsOf } from '../src/utils/klineStats'
import {
  basisSignal,
  openInterestSignal,
  strengthSignal,
  volatilitySignal,
  volumeSignal,
} from '../src/utils/detectors'
import {
  getEmptyTicker,
  getOkxLatestTicker,
  removeOkxTicker,
  updateOkxTicker,
} from '../src/store/okxRealtimeTicker'
import {
  evaluateAlertOutcomes,
  memoryOfFlag,
  shouldEmitAlert,
  summarizeAlertOutcomes,
} from '../src/utils/alertEngine'
import {
  getOkxSeriesChange,
  recordOkxOpenInterest,
  recordOkxPrice,
  removeOkxSeries,
  seedOkxOpenInterestSamples,
  seedOkxPriceSamples,
} from '../src/store/okxRealtimeSeries'
import type { OkxKline } from '../src/types/okx'

const BAR_15M = 15 * 60 * 1000
const BAR_5M = 5 * 60 * 1000

function makeKline({
  ts,
  open = 100,
  high = 101,
  low = 99,
  close = 100,
  volQuote = 1000,
  confirm = '1',
}: {
  ts: number
  open?: number
  high?: number
  low?: number
  close?: number
  volQuote?: number
  confirm?: string
}): OkxKline {
  return [
    String(ts),
    String(open),
    String(high),
    String(low),
    String(close),
    '10',
    '10',
    String(volQuote),
    confirm,
  ]
}

describe('robust baselines and kline stats', () => {
  it('resists single-spike masking via 5% winsorisation', () => {
    const steady = Array.from({ length: 40 }, (_, i) =>
      i % 2 === 0 ? 0.2 : -0.2,
    )
    const withOneSpike = [...steady, 12]
    const base = baselineOf(withOneSpike)
    assert.ok(base)
    // Without winsorisation sigma would be ~1.88, hiding a +1.0 move (<1σ).
    // With 5% winsorisation, +1.0 clearly exceeds 3σ.
    const z = deviationFrom(1.0, base)
    assert.ok(z !== null && z > 3, `expected z > 3, got ${z}`)
  })

  it('falls back to raw stats if winsorisation flattens a quantised series', () => {
    // 95% identical values + 2 non-zero ticks
    const quantised = [...Array.from({ length: 38 }, () => 1), 2, 2]
    const base = baselineOf(quantised)
    assert.ok(base && base.sigma > 0)
  })

  it('excludes newest closed bar from klineStatsOf baselines (no self-contamination)', () => {
    const now = 1_700_000_000_000
    // 30 normal closed bars + 1 huge closed bar at the head (newest first)
    const normal = Array.from({ length: 30 }, (_, i) =>
      makeKline({
        ts: now - (i + 2) * BAR_15M,
        high: 100.5 + (i % 3) * 0.05,
        low: 99.5,
        close: 100,
        volQuote: 1000 + (i % 5) * 40,
      }),
    )
    const giantClosed = makeKline({
      ts: now - BAR_15M,
      high: 106,
      low: 99,
      close: 105,
      volQuote: 6000,
    })

    const stats = klineStatsOf([giantClosed, ...normal])
    assert.ok(
      stats && stats.volume && stats.range && stats.logVolume && stats.logRange,
    )
    // Mean volume must reflect only the normal history (~1080), not the 6000 spike.
    assert.ok(
      stats.volume.mean < 1200,
      `expected mean < 1200, got ${stats.volume.mean}`,
    )

    const volSig = volatilitySignal({ stats }, en)
    const flowSig = volumeSignal({ stats, now }, en)
    assert.ok(volSig, 'expected volatilitySignal to fire on giant closed bar')
    assert.ok(flowSig, 'expected volumeSignal to fire on giant closed bar')
  })

  it('fires volume and volatility immediately on forming bar before 20% elapsed', () => {
    const now = 1_700_000_000_000
    // Forming bar opened only 1 minute ago (6.7% elapsed < 20%)
    const formingOpen = now - 60_000
    const history = Array.from({ length: 30 }, (_, i) =>
      makeKline({
        ts: formingOpen - (i + 1) * BAR_15M,
        high: 100.4 + (i % 3) * 0.05,
        low: 99.6,
        close: 100,
        volQuote: 1000 + (i % 4) * 50,
      }),
    )
    const forming = makeKline({
      ts: formingOpen,
      high: 105,
      low: 99.5,
      close: 104.5,
      volQuote: 5000,
      confirm: '0',
    })

    const stats = klineStatsOf([forming, ...history])
    assert.ok(stats)
    assert.ok(
      volumeSignal({ stats, now }, en),
      'raw forming volume should fire immediately',
    )
    assert.ok(
      volatilitySignal({ stats }, en),
      'forming bar range should fire immediately',
    )
  })

  it('scores log-space deviation accurately on right-skewed series', () => {
    const values = Array.from({ length: 30 }, (_, i) => 1000 + (i % 5) * 60)
    const logBase = logBaselineOf(values)
    assert.ok(logBase)
    const z = logDeviationFrom(4000, logBase)
    assert.ok(z !== null && z > 3)
  })
})

describe('beta-adjusted strength signal', () => {
  it('prevents high-beta alt from false-firing on normal market-proportional moves', () => {
    const baseTs = 1_700_000_000_000
    // Build 40 matched 5m bars where alt moves ~2x BTC plus tiny noise
    const btcCloses = [100]
    const altCloses = [100]
    for (let i = 1; i <= 40; i++) {
      const btcRet = Math.sin(i * 0.7) * 0.5
      const noise = ((i % 3) - 1) * 0.05
      const altRet = 2.0 * btcRet + noise
      btcCloses.push(btcCloses[i - 1] * (1 + btcRet / 100))
      altCloses.push(altCloses[i - 1] * (1 + altRet / 100))
    }

    const toKlines = (closes: number[]) =>
      closes
        .map((close, i) =>
          makeKline({
            ts: baseTs + i * BAR_5M,
            open: close,
            high: close,
            low: close,
            close,
          }),
        )
        .reverse()

    const betaBase = betaBaselineOf(toKlines(altCloses), toKlines(btcCloses))
    assert.ok(betaBase, 'expected correlated series to produce a beta baseline')
    assert.ok(
      betaBase.beta > 1.8 && betaBase.beta < 2.2,
      `expected beta ~2, got ${betaBase.beta}`,
    )

    // Board +1.0%, alt +2.0% -> exact 2x beta move, excess ~0 -> should NOT fire
    const normalFollow = strengthSignal(
      { pricePercent: 2.0, boardPercent: 1.0, betaBaseline: betaBase },
      en,
    )
    assert.equal(normalFollow, null)

    // Board +1.0%, alt +3.5% -> +1.5% true idiosyncratic excess -> SHOULD fire up
    const genuineOutperform = strengthSignal(
      { pricePercent: 3.5, boardPercent: 1.0, betaBaseline: betaBase },
      en,
    )
    assert.ok(genuineOutperform)
    assert.equal(genuineOutperform.direction, 'up')
  })
})

describe('cold-start seeding for 5m buffers', () => {
  it('immediately produces 5m price and OI changes after seeding historical anchors', () => {
    const instId = 'TEST-SEED-SWAP'
    const now = 1_700_000_000_000
    removeOkxSeries(instId)

    seedOkxPriceSamples(instId, [{ ts: now - 5 * 60_000, value: 100 }], now)
    recordOkxPrice(instId, 102, now)

    seedOkxOpenInterestSamples(
      instId,
      [{ ts: now - 5 * 60_000, value: 1000 }],
      now,
    )
    recordOkxOpenInterest(instId, 1030, now)

    const change = getOkxSeriesChange(instId)
    assert.ok(change)
    assert.equal(Number(change.pricePercent?.toFixed(2)), 2)
    assert.equal(Number(change.oiPercent?.toFixed(2)), 3)

    removeOkxSeries(instId)
  })
})

describe('flagStateOf priority, coupling guard, regimes, and tiering', () => {
  it('suppresses mechanically coupled volatility + spread alone', () => {
    const signals: Signal[] = [
      {
        kind: 'volatility',
        deviation: 3.5,
        direction: 'neutral',
        label: 'range',
        detail: 'range',
      },
      {
        kind: 'spread',
        deviation: null,
        direction: 'neutral',
        label: 'spread',
        detail: 'spread',
      },
    ]
    assert.equal(flagStateOf(signals, en), null)
  })

  it('ranks structural liquidation ahead of routine sigma signals, marks high tier, and flips direction to snapback', () => {
    const signals: Signal[] = [
      {
        kind: 'momentum',
        deviation: -4.2,
        direction: 'down',
        label: '-2%',
        detail: '5m -2%',
      },
      {
        kind: 'volume',
        deviation: 5.5,
        direction: 'neutral',
        label: '3x',
        detail: 'vol 3x',
      },
      {
        kind: 'liquidation',
        deviation: null,
        direction: 'down',
        label: 'liq',
        detail: 'liq longs',
      },
    ]
    const flag = flagStateOf(signals, en)
    assert.ok(flag)
    assert.equal(flag.tier, 'high')
    assert.equal(flag.regime, 'squeeze-cascade')
    // Non-breakout liquidation climax flips tradeable direction to snapback while keeping liquidation-side headline
    assert.equal(flag.direction, 'up')
    assert.equal(flag.headline, en.headline.longLiquidation)
    // Inside flow family, liquidation (priority 4) must precede volume (priority 1)
    const flowKinds = flag.reasons
      .filter((r) => r.kind === 'liquidation' || r.kind === 'volume')
      .map((r) => r.kind)
    assert.deepEqual(flowKinds, ['liquidation', 'volume'])
  })

  it('classifies liquidation + range-break as confirmed-breakout and preserves breakout direction', () => {
    const signals: Signal[] = [
      {
        kind: 'range-break',
        deviation: null,
        direction: 'down',
        label: '7d low',
        detail: '7d low',
      },
      {
        kind: 'liquidation',
        deviation: null,
        direction: 'down',
        label: 'liq',
        detail: 'liq longs',
      },
    ]
    const flag = flagStateOf(signals, en)
    assert.ok(flag)
    assert.equal(flag.tier, 'high')
    assert.equal(flag.regime, 'confirmed-breakout')
    assert.equal(flag.direction, 'down')
    assert.equal(flag.headline, en.headline.confirmedBreakout)
  })

  it('restricts high tier to proven alpha regimes and daily-coil confluence', () => {
    const signals: Signal[] = [
      {
        kind: 'momentum',
        deviation: 3.3,
        direction: 'up',
        label: '+1%',
        detail: '5m +1%',
      },
      {
        kind: 'volume',
        deviation: 3.2,
        direction: 'neutral',
        label: '2x',
        detail: 'vol 2x',
      },
    ]
    const standard = flagStateOf(signals, en, [])
    assert.ok(standard)
    assert.equal(standard.tier, 'standard')

    // oi-percentile and non-breakout range-position should NOT dilute high tier
    const oiBackdrop = flagStateOf(signals, en, [
      { kind: 'oi-percentile', label: 'OI high', detail: 'OI high' },
    ])
    assert.ok(oiBackdrop)
    assert.equal(oiBackdrop.tier, 'standard')

    const rangeBackdrop = flagStateOf(signals, en, [
      { kind: 'range-position', label: 'near high', detail: 'near high' },
    ])
    assert.ok(rangeBackdrop)
    assert.equal(rangeBackdrop.tier, 'standard')

    // Generic 3-family convergence without breakout/liquidation/daily-coil stays standard
    const threeFamily = flagStateOf(
      [
        ...signals,
        {
          kind: 'funding',
          deviation: 3.5,
          direction: 'up',
          label: '+5bp',
          detail: 'funding +5bp',
        },
      ],
      en,
      [],
    )
    assert.ok(threeFamily)
    assert.equal(threeFamily.families.length, 3)
    assert.equal(threeFamily.tier, 'standard')

    // daily-coil + price + flow DOES elevate to high tier
    const amplified = flagStateOf(signals, en, [
      { kind: 'daily-coil', label: '3d coil', detail: '3d coil' },
    ])
    assert.ok(amplified)
    assert.equal(amplified.tier, 'high')

    // compression + momentum + flow without an actual breakout stays standard trend-thrust
    const coilMom = flagStateOf(
      [
        {
          kind: 'compression',
          deviation: null,
          direction: 'neutral',
          label: 'coil',
          detail: '2h coil',
        },
        ...signals,
      ],
      en,
      [],
    )
    assert.ok(coilMom)
    assert.equal(coilMom.regime, 'trend-thrust')
    assert.equal(coilMom.tier, 'standard')

    // range-break + open-interest ONLY (no volume/taker/liquidation) stays standard trend-thrust
    const oiOnlyBreak = flagStateOf(
      [
        {
          kind: 'range-break',
          deviation: null,
          direction: 'up',
          label: '7d high',
          detail: '7d high',
        },
        {
          kind: 'open-interest',
          deviation: 4.1,
          direction: 'up',
          label: 'OI +0.8%',
          detail: 'OI +0.8%',
        },
      ],
      en,
      [],
    )
    assert.ok(oiOnlyBreak)
    assert.equal(oiOnlyBreak.regime, 'trend-thrust')
    assert.equal(oiOnlyBreak.tier, 'standard')

    // range-break + taker DOES confirm breakout and elevate to high tier
    const takerBreak = flagStateOf(
      [
        {
          kind: 'range-break',
          deviation: null,
          direction: 'up',
          label: '7d high',
          detail: '7d high',
        },
        {
          kind: 'taker',
          deviation: 3.6,
          direction: 'up',
          label: 'buy 68%',
          detail: 'buy 68%',
        },
      ],
      en,
      [],
    )
    assert.ok(takerBreak)
    assert.equal(takerBreak.regime, 'confirmed-breakout')
    assert.equal(takerBreak.tier, 'high')
  })

  it('aligns absorption-reversal direction with rejection wick even when higher-priority trend signals oppose it', () => {
    const spring: Signal[] = [
      {
        kind: 'range-break',
        deviation: null,
        direction: 'down',
        label: '30d low',
        detail: '30d low',
      },
      {
        kind: 'momentum',
        deviation: -3.8,
        direction: 'down',
        label: '-1.8%',
        detail: '5m -1.8%',
      },
      {
        kind: 'rejection',
        deviation: null,
        direction: 'up',
        label: 'lower wick',
        detail: 'lower wick 70%',
      },
      {
        kind: 'open-interest',
        deviation: -3.5,
        direction: 'down',
        label: 'OI -0.9%',
        detail: 'OI -0.9%',
      },
    ]
    const flag = flagStateOf(spring, en)
    assert.ok(flag)
    assert.equal(flag.regime, 'absorption-reversal')
    assert.equal(flag.headline, en.headline.absorptionReversal)
    assert.equal(flag.direction, 'up')
  })

  it('suppresses sub-0.30% OI noise, keeps openInterestSignal neutral on sub-0.15% price jitter, and exposes latest ticker before rAF', () => {
    const base = { mean: 0, sigma: 0.05 }
    assert.equal(
      openInterestSignal(
        { oiPercent: 0.22, pricePercent: -0.5, baseline: base },
        en,
      ),
      null,
    )

    const jitter = openInterestSignal(
      { oiPercent: 0.35, pricePercent: 0.02, baseline: base },
      en,
    )
    assert.ok(jitter)
    assert.equal(jitter.direction, 'neutral')

    const realMove = openInterestSignal(
      { oiPercent: 0.35, pricePercent: -0.25, baseline: base },
      en,
    )
    assert.ok(realMove)
    assert.equal(realMove.direction, 'down')

    // Background tab regression: getOkxLatestTicker must reflect pending updates before rAF
    const instId = 'TEST-BG-SWAP'
    removeOkxTicker(instId)
    const tick = { ...getEmptyTicker(instId), last: '61234.5', percent: '1.2' }
    updateOkxTicker(instId, tick)
    assert.equal(getOkxLatestTicker(instId)?.last, '61234.5')
    removeOkxTicker(instId)
  })

  it('suppresses chronic steady basis discount while catching blowouts and extremes', () => {
    const steadyDiscount = { mean: -0.17, sigma: 0.015 }
    // Steady -0.18% discount (shift only -0.01%) -> suppressed
    assert.equal(
      basisSignal(
        {
          last: 99.82,
          indexPrice: 100,
          basisPercent: -0.18,
          baseline: steadyDiscount,
        },
        en,
      ),
      null,
    )
    // Sudden blowout to -0.32% (shift -0.15%, -10σ) -> fires
    const blowout = basisSignal(
      {
        last: 99.68,
        indexPrice: 100,
        basisPercent: -0.32,
        baseline: steadyDiscount,
      },
      en,
    )
    assert.ok(blowout)
    assert.equal(blowout.direction, 'down')

    // Extreme +0.55% basis fires even without a warmed-up baseline
    const extreme = basisSignal(
      { last: 100.55, indexPrice: 100, basisPercent: 0.55, baseline: null },
      en,
    )
    assert.ok(extreme)
    assert.equal(extreme.direction, 'up')
  })
})

describe('escalation cooldown and outcome tracking', () => {
  const makeFlag = (
    overrides: Partial<ReturnType<typeof flagStateOf> & {}> = {},
  ) => ({
    families: ['price', 'flow'] as Array<'price' | 'flow' | 'positioning'>,
    reasons: [
      {
        kind: 'momentum' as const,
        deviation: 3.5,
        direction: 'up' as const,
        label: '+1%',
        detail: '+1%',
      },
      {
        kind: 'volume' as const,
        deviation: 3.5,
        direction: 'neutral' as const,
        label: '2x',
        detail: '2x',
      },
    ],
    headline: 'Move',
    tier: 'standard' as const,
    regime: 'trend-thrust' as const,
    direction: 'up' as const,
    ...overrides,
  })

  it('enforces a hard 30m per-symbol cooldown with no in-cooldown escalations', () => {
    const t0 = 1_700_000_000_000
    const initial = makeFlag()
    const memory = memoryOfFlag(initial, t0)

    // Same flag 12 minutes later -> suppressed
    assert.equal(
      shouldEmitAlert(memory, initial, t0 + 12 * 60_000, { wasFlagged: false }),
      false,
    )

    // Tier upgrade, family expansion, direction flip, liquidation, and range-break all wait 30m
    const upgraded = makeFlag({ tier: 'high' })
    assert.equal(
      shouldEmitAlert(memory, upgraded, t0 + 15 * 60_000, { wasFlagged: true }),
      false,
    )
    const expanded = makeFlag({
      families: ['price', 'flow', 'positioning'],
    })
    assert.equal(
      shouldEmitAlert(memory, expanded, t0 + 15 * 60_000, { wasFlagged: true }),
      false,
    )
    const flipped = makeFlag({ direction: 'down' })
    assert.equal(
      shouldEmitAlert(memory, flipped, t0 + 15 * 60_000, { wasFlagged: true }),
      false,
    )
    const rangeBreakFlag = makeFlag({
      tier: 'high',
      regime: 'confirmed-breakout',
      reasons: [
        ...initial.reasons,
        {
          kind: 'range-break',
          deviation: null,
          direction: 'up',
          label: '7d high',
          detail: '7d high',
        },
      ],
    })
    assert.equal(
      shouldEmitAlert(memory, rangeBreakFlag, t0 + 29 * 60_000, {
        wasFlagged: false,
      }),
      false,
    )

    // After full 30m cooldown, a continuous ring stays quiet while a fresh ring emits
    assert.equal(
      shouldEmitAlert(memory, rangeBreakFlag, t0 + 30 * 60_000, {
        wasFlagged: true,
      }),
      false,
    )
    assert.equal(
      shouldEmitAlert(memory, rangeBreakFlag, t0 + 30 * 60_000, {
        wasFlagged: false,
      }),
      true,
    )
  })

  it('tracks +5m/+15m outcomes and summarizes directional continuation', () => {
    const t0 = 1_700_000_000_000
    const alerts = [
      {
        id: 'a1',
        instId: 'BTC-USDT-SWAP',
        at: t0,
        direction: 'up' as const,
        triggerPrice: 100,
      },
      {
        id: 'a2',
        instId: 'ETH-USDT-SWAP',
        at: t0,
        direction: 'down' as const,
        triggerPrice: 100,
      },
      {
        id: 'a3',
        instId: 'SOL-USDT-SWAP',
        at: t0,
        direction: 'up' as const,
        triggerPrice: 100,
      },
    ]
    const prices: Record<string, number> = {
      'BTC-USDT-SWAP': 102,
      'ETH-USDT-SWAP': 97,
      'SOL-USDT-SWAP': 99,
    }
    const updates5m = evaluateAlertOutcomes(
      alerts,
      (id) => prices[id],
      t0 + 6 * 60_000,
    )
    assert.equal(updates5m.a1.m5, 2)
    assert.equal(updates5m.a2.m5, -3)

    const withM15 = alerts.map((alert) => ({
      ...alert,
      outcomes: evaluateAlertOutcomes(
        [alert],
        (id) => prices[id],
        t0 + 16 * 60_000,
      )[alert.id],
    }))
    const summary = summarizeAlertOutcomes(withM15)
    assert.ok(summary)
    assert.equal(summary.count, 3)
    // BTC (+2 up -> hit), ETH (-3 down -> hit), SOL (-1 up -> miss) => 67%
    assert.equal(summary.hitRate, 67)
    // Directional returns: +2, +3, -1 => avg +1.33%
    assert.equal(Number(summary.avgDirectionalMove.toFixed(2)), 1.33)
  })
})
