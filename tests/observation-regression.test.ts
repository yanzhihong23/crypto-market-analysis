import { it } from 'node:test'
import assert from 'node:assert/strict'

import {
  recordOkxPrice,
  marketMove,
  boardMedianPricePercent,
  removeOkxSeries,
} from '../src/store/okxRealtimeSeries'
import {
  computeOutcomesFromKlines,
  aggregateSamples,
  type SignalSample,
} from '../src/utils/signalAnalytics'
import {
  absorption,
  updateCoil,
  aligned,
  referenceMove,
  validOverride,
  matchSessions,
  comparisonOf,
  type ModelPair,
} from '../src/utils/observation'
import {
  recordObservations,
  clearObservations,
  observationRows,
  type Monitor,
} from '../src/store/observationJournal'
import { summarize } from '../src/utils/observationStats'
import {
  registerRisk,
  useRiskJournal,
  updateRisk,
} from '../src/store/riskJournal'
import { useAlertStore } from '../src/store/useAlertStore'
import {
  trackQuotes,
  observeQuote,
  quotesFor,
} from '../src/store/observedQuotes'
import type { OkxKline } from '../src/types/okx'

it('uses intrabucket reversal and ignores expired peers', () => {
  const ids = Array.from({ length: 9 }, (_, i) => 'x' + i)
  for (const [i, id] of ids.entries()) {
    const t = i < 7 ? 900000 : 300000
    recordOkxPrice(id, 100, t - 300000)
    recordOkxPrice(id, 99, t)
  }
  assert.equal(boardMedianPricePercent(ids, 900000), null)
  recordOkxPrice('x0', 103, 905000)
  const move = marketMove('x0', 905000)
  assert.equal(move.observedMovePct, 3)
  assert.equal(move.observedAt, 905000)
  ids.forEach((id) => removeOkxSeries(id))
})
it('does not count partial extrema or use quotes past the endpoint', () => {
  const s = {
    at: 30000,
    triggerPrice: 100,
    direction: 'up',
    instId: 'X',
    id: '1',
  } as SignalSample
  const b = Array.from(
    { length: 5 },
    (_, i) =>
      [
        String(i * 60000),
        '100',
        '102',
        '99',
        '101',
        '1',
        '1',
        '1',
        '1',
      ] as OkxKline,
  )
  trackQuotes('1', 'X', 30000)
  observeQuote('X', 103, 329900)
  observeQuote('X', 120, 330010)
  const outcomes = computeOutcomesFromKlines(
    s,
    b,
    600000,
    60000,
    quotesFor('1'),
  )
  const stats = aggregateSamples([{ ...s, outcomes }], 'm5')
  assert.equal(outcomes.m5?.ret, 3)
  assert.equal(stats.avgMfe, null)
  assert.equal(stats.avgMae, null)
})
it('does not absorb strong price advancement even at 100x turnover', () => {
  const hist = Array.from({ length: 20 }, (_, i) => ({
    at: (i + 1) * 60000,
    buy: 100,
    sell: 0,
    first: 100,
    last: 100.1,
  }))
  assert.equal(
    absorption(
      [...hist, { at: 1260000, buy: 10000, sell: 0, first: 100, last: 102 }],
      1320000,
    ),
    null,
  )
})
it('re-arms a compression range and handles direct reversal', () => {
  const c = { low: 99, high: 101, oi: 100, volume: 0, at: 0 }
  assert.deepEqual(
    [102, 100, 103, 98].map((price, i) => {
      const r = updateCoil(c, { at: 1000 * i, price, oi: 100, volume: 0 })
      return [r.kind, r.side]
    }),
    [
      ['release', 1],
      ['return', 0],
      ['release', 1],
      ['release', -1],
    ],
  )
})
it('keeps a live risk across 51 other alerts and bell clearing', () => {
  const risk = {
    level: 100,
    tolerance: 1,
    window: '24h',
    side: 'up',
    state: 'watch',
  } as const
  registerRisk({ id: 'test', instId: 'X', at: Date.now(), risk })
  for (let i = 0; i < 51; i++)
    useAlertStore
      .getState()
      .push({ id: String(i), at: i, instId: 'X', headline: '', reasons: [] })
  useAlertStore.getState().clear()
  assert.equal(useRiskJournal.getState().active[0]?.id, 'test')
  updateRisk('test', { ...risk, state: 'expired' })
  assert.equal(useRiskJournal.getState().active.length, 0)
})
it('validates weights, session alignment and quote skew', () => {
  const ids = ['MU-USDT-SWAP', 'SKHYNIX-USDT-SWAP']
  assert.equal(
    validOverride('X', { ids, weights: [1, -1], lookback: 97, version: 2 }),
    false,
  )
  assert.equal(
    referenceMove({ ids, mode: 'mean', weights: [1, 3] }, [1, 3]),
    2.5,
  )
  assert.equal(
    aligned(
      ids,
      new Map([
        [ids[0], 10000],
        [ids[1], 16000],
      ]),
    ),
    false,
  )
  const t = Date.parse('2026-06-02T14:35Z')
  const result = matchSessions(
    ids[0],
    { ids: [ids[1]], mode: 'beta' },
    new Map([
      [
        ids[0],
        new Map([
          [t, 1],
          [t - 12 * 3600000, 2],
        ]),
      ],
    ]),
    t,
  )
  assert.equal(result.get(ids[0])?.size, 1)
})
function sequence(oldSide: number | null, newSide: number | null) {
  clearObservations()
  const pair: ModelPair = {
    oldSide,
    newSide,
    ref: { ids: ['silver'], mode: 'ratio' },
    beta: 1,
  }
  const card: Monitor = {
    flowReady: true,
    status: 'ready',
    session: 'continuous',
    reference: 'ratio silver',
    comparison: comparisonOf(oldSide, newSide),
    pair,
    readings: newSide
      ? [{ kind: 'relative', side: newSide, detail: 'test', window: 5 }]
      : [],
  }
  for (let t = 0; t <= 300; t += 5)
    recordObservations(
      { gold: card },
      new Map([
        ['gold', 100 + t / 600],
        ['silver', 100 + t / 150],
      ]),
      new Map(),
      100000 + t * 1000,
    )
  assert.equal(observationRows().length, 1)
  return summarize(observationRows(), 'm5')
}
it('tracks only-old, only-new and conflicts without double counting', () => {
  assert.equal(sequence(1, 0)[0].model, 'old')
  const newOnly = sequence(0, 1)[0]
  assert.ok(newOnly.ownMean! > 0 && newOnly.mean! < 0)
  assert.ok(Math.abs(newOnly.mean! + 1.470588) < 0.00001)
  const rows = sequence(-1, 1)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].ownMean, -rows[1].ownMean!)
  assert.equal(rows[0].comparison, 'conflict')
})
it('separates forced long and short liquidations in the same window', () => {
  clearObservations()
  for (const flowSide of ['long', 'short'] as const) {
    recordObservations(
      {
        X: {
          status: 'ready',
          flowReady: true,
          session: 'continuous',
          reference: '',
          readings: [
            { kind: 'accelerating', flowSide, side: 0, detail: '', window: 1 },
          ],
        },
      },
      new Map([['X', 100]]),
      new Map(),
      flowSide === 'long' ? 100000 : 105000,
    )
  }
  assert.equal(observationRows().length, 2)
})

it('reuses a single socket across shared references, dropping only the last subscription', async () => {
  const { observationFeed } = await import('../src/store/observationFeed')
  const original = globalThis.WebSocket,
    fetch = globalThis.fetch
  const log: { op: string; args: { instId: string; channel: string }[] }[] = []
  const sockets: Socket[] = []
  class Socket {
    static OPEN = 1
    readyState = 1
    onopen?: () => void
    constructor() {
      sockets.push(this)
    }
    send(s: string) {
      log.push(JSON.parse(s))
    }
    close() {}
  }
  globalThis.WebSocket = Socket as unknown as typeof WebSocket
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ code: '0', data: [] }))
  const feed = observationFeed(['ETH', 'SOL'], ['BTC'], new Map(), new Map())
  try {
    sockets[0].onopen!()
    feed.configure(['ETH'], ['BTC'], new Map(), false)
    assert.equal(
      log
        .filter((x) => x.op === 'unsubscribe')
        .flatMap((x) => x.args)
        .some((x) => x.instId === 'BTC'),
      false,
    )
    feed.configure(['ETH'], [], new Map(), false)
    assert.equal(sockets.length, 1)
    assert.deepEqual(
      log.flatMap((x) =>
        x.args.filter((y) => y.instId === 'BTC').map(() => x.op),
      ),
      ['subscribe', 'unsubscribe'],
    )
  } finally {
    feed.stop()
    globalThis.WebSocket = original
    globalThis.fetch = fetch
  }
})
