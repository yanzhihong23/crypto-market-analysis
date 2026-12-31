import { it } from 'node:test'
import assert from 'node:assert/strict'

import 'fake-indexeddb/auto'
import { DEFAULT_COOLDOWN_MS } from '../src/utils/alertEngine'
import {
  aggregateSamples,
  buildAnalyticsReport,
  computeOutcomesFromKlines,
  samplesToCsv,
  type SignalSample,
  type HorizonMetric,
} from '../src/utils/signalAnalytics'
import {
  trackQuotes,
  observeQuote,
  edgesFor,
  quotesFor,
  clearQuoteTracking,
} from '../src/store/observedQuotes'
import type { OkxKline } from '../src/types/okx'

function sample(
  instId: string,
  at: number,
  metric?: HorizonMetric,
): SignalSample {
  return {
    instId,
    at,
    id: instId + '-' + at,
    headline: '',
    tier: 'standard',
    regime: null,
    direction: 'up',
    triggerPrice: 100,
    source: 'live',
    families: [],
    reasons: [],
    kinds: [],
    backdropKinds: [],
    outcomes: metric ? { m5: metric } : {},
  }
}
const entry = (instId: string, at: number) => ({
  instId,
  at,
  sample: sample(instId, at),
})
const old = { ret: 0, mfe: 80, mae: 90 }
const minute = 60000
function bars(n: number, close = 100): OkxKline[] {
  return Array.from({ length: n }, (_, i) => [
    String(i * minute),
    '100',
    '101',
    '99',
    String(close),
    '1',
    '1',
    '1',
    '1',
  ])
}

it('upgrades v3 in place, serializes concurrent tabs and rolls back failed writes', async () => {
  const now = Date.now()
  const legacy = sample('BTC', now - 1000, old)
  const v2 = {
    ...sample('ETH', now - 500, {
      ...old,
      coverage: 'partial',
      source: 'quote',
    }),
    analyticsVersion: 2,
  }
  const historical = { ...sample('SOL', now - 100), source: 'backtest' }
  const initial = [legacy, v2, historical]
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('vigil-signal-journal', 3)
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore('samples', { keyPath: 'id' })
      store.createIndex('at', 'at')
      store.createIndex('source', 'source')
      store.createIndex('instId_at', ['instId', 'at'])
      initial.forEach((s) => store.add(s))
    }
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      req.result.close()
      resolve()
    }
  })
  // Independent module instances each hold their own database connection.
  const tab = (id: string) =>
    import('../src/store/signalJournalDb.ts?tab=' + id) as Promise<
      typeof import('../src/store/signalJournalDb')
    >
  const a = await tab('a'),
    b = await tab('b')
  assert.deepEqual((await a.getAllJournalSamples()).reverse(), initial)
  assert.deepEqual(
    await a.commitLiveAlerts([entry('BTC', now), entry('ETH', now)]),
    [],
  )
  const wins = await Promise.all([
    a.commitLiveAlerts([entry('SOL', now)]),
    b.commitLiveAlerts([entry('SOL', now + 1)]),
  ])
  assert.equal(wins.flat().length, 1)
  const winner = wins.flat()[0]
  assert.equal((await a.getAllJournalSamples()).length, 4)
  const c = await tab('reload')
  assert.equal(
    (
      await c.commitLiveAlerts([
        entry('SOL', winner.at + DEFAULT_COOLDOWN_MS - 1),
      ])
    ).length,
    0,
  )
  assert.equal(
    (await c.commitLiveAlerts([entry('SOL', winner.at + DEFAULT_COOLDOWN_MS)]))
      .length,
    1,
  )
  await b.updateJournalOutcomes({
    [legacy.id]: {
      m5: { ...old, ret: 1 },
      m15: { ...old, metricVersion: 3, coverage: 'partial' },
    },
  })
  const rows = await a.getAllJournalSamples()
  assert.deepEqual(rows.find((r) => r.id === legacy.id)?.outcomes?.m5, old)
  assert.equal(
    rows.find((r) => r.id === legacy.id)?.outcomes?.m15?.metricVersion,
    3,
  )
  assert.deepEqual(
    rows.find((r) => r.id === v2.id),
    v2,
  )
  // Simulate a conflicting sample ID. Neither claim in this batch may survive.
  await assert.rejects(
    a.commitLiveAlerts([
      entry('X', now),
      { instId: 'Y', at: now, sample: legacy },
    ]),
  )
  assert.equal(
    (await b.commitLiveAlerts([entry('X', now), entry('Y', now)])).length,
    2,
  )
  await a.clearJournal()
  assert.deepEqual(await b.commitLiveAlerts([entry('X', now + 1000)]), [])
  assert.equal((await b.commitLiveAlerts([{ instId: 'N', at: now }])).length, 1)
  assert.deepEqual(await a.commitLiveAlerts([entry('N', now + 1)]), [])
})

it('separates endpoint quality and path coverage; edge ticks improve estimates only', () => {
  const r = sample('Q', 30000)
  trackQuotes(r.id, r.instId, r.at)
  for (const [ts, p] of [
    [29999, 500],
    [31000, 110],
    [300010, 85],
    [329990, 100.004],
    [330001, 800],
  ])
    observeQuote('Q', p, ts)
  const outcome = computeOutcomesFromKlines(
    r,
    bars(6),
    360000,
    minute,
    quotesFor(r.id),
    edgesFor(r.id),
  )
  const m = outcome.m5!
  assert.equal(m.source, 'quote')
  assert.equal(m.targetAt! - m.observedAt!, 10)
  assert.equal(m.coverage, 'partial')
  assert.equal(m.barCoverageMs, 240000)
  assert.equal(m.startGapMs, 30000)
  assert.equal(m.endGapMs, 30000)
  assert.equal(m.sampledEdges, 2)
  assert.equal(m.mfe, 10)
  assert.equal(m.mae, 15)
  assert.ok(Math.abs(m.ret - 0.004) < 1e-12)
  assert.equal(
    computeOutcomesFromKlines(
      r,
      bars(6).filter((_, i) => i !== 3),
      360000,
      minute,
      quotesFor(r.id),
      edgesFor(r.id),
    ).m5,
    undefined,
  )
  const fallback = computeOutcomesFromKlines(r, bars(6), 360000, minute).m5!
  assert.equal(fallback.source, 'candle')
  assert.equal(fallback.coverage, 'partial')
  assert.equal(fallback.sampledEdges, 0)
  assert.equal(fallback.observedAt, 300000)
  clearQuoteTracking()
})

it('separates old unknown paths, estimates, complete excursions and directional denominators', () => {
  const tiny = computeOutcomesFromKlines(
    sample('A', 0),
    bars(5, 100.004),
    300000,
    minute,
  ).m5!
  const partial = computeOutcomesFromKlines(
    sample('B', 30000),
    bars(6, 100.004),
    360000,
    minute,
    { m5: { ts: 329950, price: 100.004 } },
  ).m5!
  const list: SignalSample[] = [
    sample('A', 0, tiny),
    { ...sample('B', 30000, partial), direction: 'down' },
    sample('C', 0, old),
    {
      ...sample('D', 0, { ...old, coverage: 'partial', mfe: 3, mae: 1 }),
      direction: 'neutral',
    },
    sample('E', 0),
  ]
  const report = buildAnalyticsReport(list, 'm5')
  const g = report.overall
  assert.equal(g.total, 5)
  assert.equal(g.evaluated, 4)
  assert.deepEqual(
    [g.quoteCount, g.candleCount, g.unknownEndpointCount],
    [1, 1, 2],
  )
  assert.deepEqual(
    [
      g.directionalCount,
      g.continuationCount,
      g.reversionCount,
      g.flatCount,
      g.roundedZeroCount,
    ],
    [3, 1, 1, 1, 1],
  )
  assert.deepEqual(
    [g.continuationRate, g.reversionRate, g.flatRate],
    [33.33, 33.33, 33.33],
  )
  assert.deepEqual(
    [g.excursionCount, g.partialCount, g.unknownCoverageCount],
    [1, 2, 1],
  )
  assert.equal(g.avgMfe, 1)
  assert.equal(g.partialAvgMfe, 2)
  assert.equal(g.mfeMaeRatio, 1)
  assert.equal(report.byTier.standard.directionalCount, 3)
  assert.equal(report.byTier.high.flatRate, null)
  assert.equal(report.bySymbol.find((x) => x.key === 'C')?.stats.avgMfe, null)
  assert.equal(aggregateSamples([list[3]], 'm5').reversionRate, null)
  const flat = computeOutcomesFromKlines(
    sample('F', 0),
    bars(5),
    300000,
    minute,
  ).m5!
  const zero = aggregateSamples([sample('F', 0, flat)], 'm5')
  assert.equal(zero.flatRate, 100)
  assert.equal(zero.reversionRate, 0)
  assert.equal(zero.roundedZeroCount, 0)
  const csv = samplesToCsv(list)
  assert.match(csv, /m5_barCoverageMs/)
  assert.ok(csv.includes(String(tiny.ret)))
})

it('resumes old quote endpoints and merges boundary samples without losing a newer tab quote', async () => {
  const at = Math.floor(Date.now() / minute) * minute + 30000
  const values = new Map<string, string>()
  const oldKey = 'vigil-quote-endpoints-v2'
  const key = 'vigil-quote-row-v3:resume'
  const ts = at + 300000
  values.set(
    oldKey,
    JSON.stringify([
      [
        'resume',
        { instId: 'X', at, quotes: { m5: { price: 102, ts: ts - 100 } } },
      ],
    ]),
  )
  const storage = {
    get length() {
      return values.size
    },
    key: (i: number) => [...values.keys()][i],
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  }
  const events = new EventTarget()
  const globals = ['window', 'localStorage'].map(
    (k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const,
  )
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
    })
    Object.defineProperty(globalThis, 'window', {
      value: events,
      configurable: true,
    })
    const open = (tab: string) =>
      import('../src/store/observedQuotes.ts?tab=' + tab) as Promise<
        typeof import('../src/store/observedQuotes')
      >
    const a = await open('resume')
    assert.equal(a.quotesFor('resume')?.m5?.price, 102)
    a.observeQuote('X', 101, ts - 200)
    const other = {
      instId: 'X',
      at,
      quotes: { m5: { price: 104, ts: ts - 30 } },
      edges: { m5: { first: ts - 30, last: ts - 30, high: 104, low: 104 } },
    }
    events.dispatchEvent(
      Object.assign(new Event('storage'), {
        key,
        newValue: JSON.stringify(other),
      }),
    )
    events.dispatchEvent(new Event('pagehide'))
    const b = await open('reload')
    assert.equal(b.quotesFor('resume')?.m5?.price, 104)
    assert.equal(b.edgesFor('resume')?.m5?.low, 101)
    assert.equal(b.edgesFor('resume')?.m5?.high, 104)
    b.clearQuoteTracking()
    assert.equal(values.size, 0)
  } finally {
    for (const [k, descriptor] of globals) {
      if (descriptor) Object.defineProperty(globalThis, k, descriptor)
      else Reflect.deleteProperty(globalThis, k)
    }
  }
})
