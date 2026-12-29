import { it } from 'node:test'
import assert from 'node:assert/strict'

import {
  advanceRisk,
  crossed,
  startRisk,
  type RiskClock,
} from '../src/utils/breakoutRisk'
import { computeOutcomesFromKlines } from '../src/utils/signalAnalytics'
import {
  absorption,
  addTrade,
  minute,
  positioning,
  referenceFor,
  sessionOf,
  updateCoil,
  type CoilTrack,
  type TradeBucket,
} from '../src/utils/observation'
import {
  detectMacroBurstIds,
  groupAlertsForTape,
} from '../src/utils/alertEngine'
import {
  recordOkxPrice,
  marketMove,
  removeOkxSeries,
} from '../src/store/okxRealtimeSeries'
import { replayReference } from '../src/utils/signalBacktest'
import type { OkxKline } from '../src/types/okx'
import {
  loadObservations,
  setObservationEnabled,
  clearObservations,
  recordObservations,
  observationRows,
  coverageRows,
  type Monitor,
} from '../src/store/observationJournal'
const bar = (ts: number, c = 100): OkxKline => [
  String(ts),
  '100',
  String(c + 2),
  String(c - 2),
  String(c),
  '1',
  '1',
  '1',
  '1',
]
it('uses actual moves on the Dec 16 four-contract reversal, never expected or stale direction', () => {
  const at = 1797412708722
  const list = ['BTC', 'NEAR', 'HYPE', 'SNDK'].map((instId, i) => {
    const ts = at + [0, 10146, 11449, 35342][i]
    recordOkxPrice(instId, 100, ts - 5 * minute)
    recordOkxPrice(instId, 100 - [1, 1.23, 1.33, 0.52][i], ts)
    const move = marketMove(instId, ts)
    assert.equal(move.marketDirection, 'down')
    assert.equal(marketMove(instId, ts + 31000).marketDirection, undefined)
    removeOkxSeries(instId)
    return {
      id: instId,
      instId,
      at: ts,
      direction: 'up' as const,
      tier: 'high' as const,
      macroBurst: true,
      ...move,
    }
  })
  const result = detectMacroBurstIds(
    list.map((a) => ({ ...a, direction: a.marketDirection })),
    at + 36000,
    17,
  )
  assert.equal(result.groups.get('down')?.length, 4)
  const [first] = groupAlertsForTape(list.reverse())
  assert.ok(first.kind === 'burst' && first.direction === 'down')
  assert.equal(
    groupAlertsForTape(list.map((a) => ({ ...a, marketDirection: undefined })))
      .length,
    4,
  )
})
it('excludes overlapping candles, detects gaps and favors a closer captured quote', () => {
  const s = { at: 30000, triggerPrice: 100, direction: 'up' as const }
  const bars = Array.from({ length: 6 }, (_, i) =>
    bar(i * minute, i === 0 || i === 5 ? 170 : 101),
  )
  const result = computeOutcomesFromKlines(s, bars, 7 * minute, minute, {
    m5: { price: 102, ts: 329999 },
  }).m5!
  assert.equal(result.observedAt, 329999)
  assert.equal(result.mfe, 3)
  assert.equal(result.ret, 2)
  assert.equal(result.coverage, 'partial')
  assert.equal(
    computeOutcomesFromKlines(
      s,
      bars.filter((_, i) => i !== 2),
      7 * minute,
      minute,
    ).m5,
    undefined,
  )
})
it('freezes previous 24h high and ignores a rolling expiry or disconnected crossing', () => {
  const a = { ts: 1000, last: 98, high: 100, low: 90 }
  assert.equal(crossed(a, { ...a, ts: 2000, last: 99, high: 99 }), undefined)
  assert.equal(crossed(a, { ...a, ts: 30000, last: 101, high: 101 }), undefined)
  assert.equal(crossed(a, { ...a, ts: 2000, last: 101, high: 101 })?.level, 100)
})
for (const side of ['up', 'down'] as const)
  it('confirms one sustained failure after a wick and a gap ' + side, () => {
    let r = startRisk({ level: 100, window: '7d', side }, 1, 0.01)!
    const c: RiskClock = { last: 0 }
    const bad = side === 'up' ? 99 : 101
    const tick = (s: number, p = bad) => {
      r = advanceRisk(r, c, p, s * 1000, 0)
    }
    tick(1)
    tick(10, 100)
    assert.equal(c.since, undefined)
    tick(20)
    tick(60)
    assert.equal(r.state, 'unknown')
    for (let t = 70; t < 130; t += 10) tick(t)
    assert.equal(r.state, 'testing')
    tick(130)
    tick(140)
    assert.equal(r.failedAt, 130000)
  })
it('selects reference sets and respects manual overrides', () => {
  const id = 'MU-USDT-SWAP'
  assert.deepEqual(referenceFor(id, [], {}, new Map())?.ids, [
    'SNDK-USDT-SWAP',
    'SKHYNIX-USDT-SWAP',
  ])
  assert.deepEqual(
    referenceFor(id, [], { [id]: 'ETH-USDT-SWAP' }, new Map())?.ids,
    ['ETH-USDT-SWAP'],
  )
  assert.equal(referenceFor('NVDA-USDT-SWAP', [], {}, new Map()), null)
  assert.equal(referenceFor('XAU-USDT-SWAP', [], {}, new Map())?.mode, 'ratio')
})
it('replays a synchronized pair without reading future returns', () => {
  const make = (instId: string, n: number) => ({
    instId,
    klines5m: Array.from({ length: 60 }, (_, i) =>
      bar(i * 5 * minute, 100 + Math.sin(i * n) + (i === 49 ? n : 0)),
    ),
  })
  const h = [make('a', 8), make('b', 1)]
  const ref = { mode: 'ratio' as const, ids: ['b'] }
  const a = replayReference(h, 'a', ref, 250 * minute)
  assert.equal(a?.side, 1)
  h[0].klines5m[50][4] = '10'
  assert.deepEqual(replayReference(h, 'a', ref, 250 * minute), a)
})
it('distinguishes a persistent OI build from a single jump or missing data', () => {
  const rows = Array.from({ length: 61 }, (_, i) => ({
    at: i * 30000,
    price: 100,
    oi: 100 + i * 0.025,
    volume: 100,
  }))
  assert.equal(positioning(rows)[0]?.kind, 'build')
  assert.deepEqual(
    positioning(rows.map((p, i) => ({ ...p, oi: i ? 102 : 100 }))),
    [],
  )
  assert.deepEqual(positioning(rows.filter((_, i) => i % 4 !== 0)), [])
})
it('deduces low impact only on continuous closed trade minutes for either side', () => {
  for (const side of ['buy', 'sell']) {
    const bars: TradeBucket[] = []
    for (let i = 1; i <= 22; i++)
      for (const px of ['100', i === 22 ? '100' : '101'])
        addTrade(
          bars,
          {
            px,
            side,
            ts: String(i * minute),
            sz: i === 22 ? '10' : '1',
            tradeId: String(i),
          },
          1,
        )
    assert.equal(absorption(bars, 23 * minute)?.kind, 'absorb')
    bars.at(-1)!.last = 130
    assert.equal(absorption(bars, 23 * minute), null)
    bars.splice(10, 1)
    bars.at(-1)!.last = 100
    assert.equal(absorption(bars, 23 * minute), null)
  }
})
it('retains compression bounds across release and re-entry', () => {
  const c: CoilTrack = { low: 99, high: 101, at: 1, oi: 100, volume: 0 }
  assert.equal(
    updateCoil(c, { at: 1000, price: 102, oi: 101, volume: 30 }).kind,
    'release',
  )
  assert.equal(
    updateCoil(c, { at: 2000, price: 100, oi: 102, volume: 40 }).kind,
    'return',
  )
  assert.equal(c.volume, 70)
})
it('matches local market hours through US daylight saving', () => {
  assert.equal(
    sessionOf('MU-USDT-SWAP', Date.parse('2026-06-02T13:35:00Z')),
    'open',
  )
  assert.equal(
    sessionOf('MU-USDT-SWAP', Date.parse('2026-12-01T14:35:00Z')),
    'open',
  )
  assert.equal(sessionOf('ANTHROPIC-USDT-SWAP', Date.now()), null)
})
it('deduplicates candidate episodes and separates comparison coverage and clearing', async () => {
  await loadObservations()
  const card: Monitor = {
    session: 'regular',
    status: 'ready',
    flowReady: true,
    comparison: 'unavailable',
    reference: 'beta BTC',
    readings: [{ kind: 'relative', side: 1, window: 5, detail: '1%' }],
  }
  for (let i = 0; i < 2; i++)
    recordObservations(
      { a: card },
      new Map([['a', 100]]),
      new Map(),
      100000 + i * 5000,
    )
  assert.equal(observationRows().length, 1)
  assert.equal(coverageRows().at(-1)?.counts.unavailable, 1)
  clearObservations()
  assert.equal(observationRows().length, 0)
})

it('handles US holidays, shortened sessions and dates outside the calendar', () => {
  const session = (stamp: string) =>
    sessionOf('MU-USDT-SWAP', Date.parse(stamp))
  assert.equal(session('2026-12-25T15:00Z'), 'holiday')
  assert.equal(session('2026-11-27T17:59Z'), 'regular')
  assert.equal(session('2026-11-27T18:00Z'), 'off')
  assert.equal(session('2029-01-03T15:00Z'), 'unknown')
})
it('retains the first failure and records only the first recovery within the tracking window', () => {
  const risk = startRisk({ side: 'down', window: '24h', level: 100 }, 0.1, 0.1)!
  assert.equal(risk.tolerance, 0.2)
  const c = { last: 0 }
  const r = { ...risk, state: 'failed' as const, failedAt: 65000 }
  const recovered = advanceRisk(r, c, 99, 90000, 0)
  assert.equal(recovered.recoveredAt, 90000)
  assert.equal(advanceRisk(recovered, c, 99, 95000, 0), recovered)
  assert.equal(advanceRisk(r, c, 99, 1800000, 0), r)
  assert.equal(advanceRisk(risk, c, 99, 1800000, 0).state, 'expired')
})
it('keeps pre-gap horizons and stops sampling while paused', () => {
  const card: Monitor = {
    status: 'ready',
    flowReady: true,
    reference: '',
    session: 'regular',
    readings: [{ kind: 'build', side: 0, window: 15, detail: 'test' }],
  }
  const sample = (sec: number) =>
    recordObservations(
      { a: card },
      new Map([['a', 100 + sec / 100]]),
      new Map(),
      100000 + sec * 1000,
    )
  for (let s = 0; s <= 300; s += 5) sample(s)
  const first = observationRows()[0]
  assert.ok(first.outcomes.m5)
  setObservationEnabled(false)
  sample(305)
  assert.equal(first.lastAt, 400000)
  assert.equal(first.endedAt, 400000)
  setObservationEnabled(true)
  sample(400)
  assert.equal(observationRows().length, 2)
  assert.ok(first.gapAt! > first.outcomes.m5!.targetAt!)
  clearObservations()
})

it('resumes after an overnight gap without replacing a captured endpoint', () => {
  const at = Date.parse('2026-12-15T23:57:30Z')
  const s = { at, triggerPrice: 100, direction: 'down' as const }
  const bars = Array.from({ length: 241 }, (_, i) =>
    bar(at - 30000 + i * minute, 99),
  )
  const m5 = computeOutcomesFromKlines(s, bars, at + 6 * minute, minute, {
    m5: { ts: at + 300000 - 500, price: 98 },
  }).m5!
  const results = computeOutcomesFromKlines(
    { ...s, outcomes: { m5 } },
    bars,
    at + 20 * 3600000,
    minute,
  )
  assert.equal(results.m5?.ret, -2)
  assert.equal(results.m5?.source, 'quote')
  for (const k of ['m15', 'h1', 'h4'] as const) {
    assert.equal(results[k]?.ret, -1)
    assert.equal(results[k]!.targetAt! - results[k]!.observedAt!, 30000)
  }
})
