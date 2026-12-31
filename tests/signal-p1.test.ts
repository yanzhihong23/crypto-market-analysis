import assert from 'node:assert/strict'
import { it } from 'node:test'

import 'fake-indexeddb/auto'
import { en } from '../src/i18n/en'
import type { OkxTicker, OkxTickerFormatted } from '../src/types/okx'
import { useOkxMarketStore } from '../src/store/useOkxMarketStore'
import { readSignalFrame, readSignalInput } from '../src/store/okxSignalInput'
import {
  ingestOkxRawTicker,
  removeOkxTicker,
  getOkxLatestTicker,
} from '../src/store/okxRealtimeTicker'
import {
  recordOkxPrice,
  recordOkxOpenInterest,
  boardMedianPricePercent,
  marketMove,
} from '../src/store/okxRealtimeSeries'
import { collectSignals, type SignalInput } from '../src/utils/detectors'
import { flagStateOf } from '../src/utils/signals'
import { decisionFields, replayDecision } from '../src/utils/signalDecision'
import {
  buildAnalyticsReport,
  samplesToCsv,
  type SignalSample,
} from '../src/utils/signalAnalytics'
import { nonOverlapping, burstIndex } from '../src/utils/signalSampling'
import {
  nextSegment,
  scopeSegments,
  clipSegments,
  monitorSummary,
} from '../src/utils/monitorCoverage'
import {
  getAllJournalSamples,
  commitLiveAlerts,
  getMonitorSegments,
  writeMonitorSegment,
  clearJournal,
} from '../src/store/signalJournalDb'

const sample = (id: string, at: number, ret = 1): SignalSample => ({
  id,
  at,
  instId: id,
  source: 'live',
  triggerPrice: 100,
  headline: '',
  tier: 'standard',
  direction: 'up',
  regime: null,
  reasons: [],
  families: [],
  kinds: [],
  backdropKinds: [],
  outcomes: { m5: { ret, mfe: 1, mae: 1 } },
})

it('uses one intrabucket price window for the alert, card, peers and market move; late ticks cannot rewind the trigger', () => {
  const ids = Array.from({ length: 10 }, (_, i) => 'TEST-' + i)
  const now = 900000
  const push = (id: string, ts: number, last: number) => {
    const tick = {
      instId: id,
      last: String(last),
      ts: String(ts),
      high24h: '130',
      low24h: '70',
    } as OkxTicker
    if (ingestOkxRawTicker(id, tick, () => tick as OkxTickerFormatted))
      recordOkxPrice(id, last, ts)
  }
  try {
    for (const id of ids) {
      push(id, now - 300000, 100)
      push(id, now, 99)
      recordOkxOpenInterest(id, 1000, now - 300000)
      recordOkxOpenInterest(id, 1020, now)
    }
    assert.equal(boardMedianPricePercent(ids, now), -1)
    for (const id of ids) {
      push(id, now + 200, 103)
      push(id, now + 100, 90)
    }
    const id = ids[0]
    useOkxMarketStore.getState().setRatio(id, '1.21', 3.2, {
      sourceAt: now - 10000,
      baseline: { mean: 1, sigma: 0.1 },
    })
    const frame = readSignalFrame(id, { now: now + 200, boardPercent: 0 })
    assert.equal(frame.input.ratioDeviation, 3.2)
    assert.equal(frame.evidence().polls.ratio.sourceAt, now - 10000)
    assert.equal(frame.evidence().polls.ratio.reading, 1.21)
    assert.equal(frame.evidence().polls.ratio.baseline?.sigma, 0.1)
    useOkxMarketStore.getState().clearInstId(id)
    assert.equal(frame.input.pricePercent, 3)
    assert.equal(
      frame.input.pricePercent,
      marketMove(id, now + 200).observedMovePct,
    )
    assert.equal(readSignalInput(id, { now: now + 200 }).pricePercent, 3)
    assert.equal(boardMedianPricePercent(ids, now + 200), 3)
    assert.equal(getOkxLatestTicker(id)?.last, '103')
    assert.equal(frame.input.last, 103)
    assert.equal(frame.tickerAt, now + 200)
    assert.equal(frame.input.oiPercent, 2)
    assert.deepEqual(frame.oiWindow, {
      anchorAt: 600000,
      anchorValue: 1000,
      observedAt: 900000,
      observedValue: 1020,
    })
    const stale = readSignalFrame(id, { now: now + 31000 })
    assert.equal(stale.move.moveUnavailable, 'stale')
    assert.equal(stale.input.pricePercent, null)
    assert.equal(marketMove(id, now - 2000).moveUnavailable, 'future')
  } finally {
    ids.forEach((id) => removeOkxTicker(id))
  }
})

it('round trips a compact decision snapshot, preserving raw event and reversed regime directions', () => {
  const input: SignalInput = {
    now: 600000,
    last: 103,
    high24h: 130,
    low24h: 80,
    pricePercent: 3,
    momentumBaseline: { mean: 0, sigma: 0.5 },
    openInterest: 1000,
    liquidation: { long: 0, short: 50 },
    klines: [['0', '100', '101', '99', '100', '5', '5', '10', '1']],
  }
  const backdrop = { last: 103 }
  const flag = flagStateOf(collectSignals(input, en), en)!
  assert.equal(flag.regime, 'squeeze-cascade')
  assert.equal(flag.eventDirection, 'up')
  assert.equal(flag.direction, 'down')
  const record = {
    ...sample('Z', 600000),
    direction: flag.direction,
    ...decisionFields(flag, input, backdrop, { tickerAt: 599900 }),
  }
  input.momentumBaseline!.mean = 9
  input.klines![0][4] = '200'
  assert.ok(!('klines' in record.detectorSnapshot.input))
  assert.equal(record.detectorSnapshot.input.stats?.closed?.[4], '100')
  assert.equal(record.detectorSnapshot.input.momentumBaseline?.mean, 0)
  assert.ok(record.reasons.every((r) => r.direction === 'up'))
  const exported = JSON.parse(JSON.stringify(record))
  assert.deepEqual(replayDecision(exported, en), flag)
  assert.equal(
    replayDecision({ ...exported, ruleVersion: 'other' }, en),
    undefined,
  )
  assert.equal(replayDecision(sample('legacy', 10), en), undefined)
  assert.match(samplesToCsv([record]), /momentum=up/)
})

it('selects non-overlapping windows chronologically per symbol and source before seeing outcomes', () => {
  const rows = [
    sample('first', 0),
    sample('second', 100),
    sample('boundary', 300000),
    sample('bt', 100),
  ]
  rows.forEach((r) => (r.instId = 'BTC'))
  rows[0].outcomes = {}
  rows[3].source = 'backtest'
  rows.push(sample('ETH', 200))
  rows.reverse()
  assert.deepEqual(
    nonOverlapping(rows, 300000).map((r) => r.id),
    ['first', 'bt', 'ETH', 'boundary'],
  )
  assert.equal(
    buildAnalyticsReport(rows, 'm5').nonOverlapping.directionalCount,
    3,
  )
  assert.equal(buildAnalyticsReport(rows, 'm15').nonOverlapping.total, 3)
  assert.equal(rows[0].id, 'ETH')
})

it('merges only qualifying, intersecting burst windows, with one vote per group and stable IDs after filtering', () => {
  const events = [0, 1000, 2000, 180000, 359000, 360000, 361000, 362000].map(
    (t, i) => ({
      ...sample('A' + i, t, i < 4 ? 1 : -1),
      macroBurst: true,
      marketDirection: 'up' as const,
    }),
  )
  // No cross-boundary window has four symbols before the second burst.
  events[4].at = 359999
  events[5].at = 360001
  events[6].at = 361001
  events.push({
    ...sample('last', 363000, -1),
    macroBurst: true,
    marketDirection: 'up',
  })
  const legacy = { ...sample('old', 100), macroBurst: true }
  const all = [legacy, ...events].reverse()
  const result = buildAnalyticsReport(all, 'm5')
  assert.equal(result.bursts.ungrouped, 1)
  assert.deepEqual(
    result.bursts.groups.map((g) => g.members.length),
    [4, 5],
  )
  assert.equal(result.bursts.equalWeightRet, 0)
  assert.equal(result.bursts.directionalGroups, 2)
  const filtered = buildAnalyticsReport([events[3], events[7]], 'm5', {
    burstIds: burstIndex(all),
  })
  assert.deepEqual(
    filtered.bursts.groups.map((g) => g.id),
    ['A0', 'A4'],
  )
  assert.equal(filtered.macro.total, 2)
  assert.equal(filtered.outsideMacro.total, 0)
  const small = events.slice(0, 3).map((e) => ({ ...e, burstThreshold: 3 }))
  assert.equal(burstIndex(small).size, 3)
  small[1].instId = small[0].instId
  assert.equal(burstIndex(small).size, 0)
})

it('does not bridge sleep, stale or offline periods and counts concurrent tabs only once', () => {
  const start = nextSegment(undefined, 'a', 0, 'active', 'start')
  const one = nextSegment(start, 'a', 15000, 'active', 'heartbeat')
  const wake = nextSegment(one, 'a', 150000, 'active', 'heartbeat')
  assert.equal(wake.event, 'gap')
  assert.equal(wake.start, 150000)
  const stale = nextSegment(wake, 'a', 165000, 'stale', 'heartbeat')
  assert.notEqual(stale.seq, wake.seq)
  const rows = clipSegments(
    [
      one,
      wake,
      stale,
      { ...one, sessionId: 'b', start: 5000, end: 22000, state: 'light' },
      { ...one, state: 'offline', end: 300000 },
    ],
    1000,
    20000,
  )
  const events = [
    { ...sample('x', 10000), sessionId: 'a' },
    { ...sample('y', 18000), sessionId: 'a' },
    sample('legacy', 11000),
  ]
  const stats = monitorSummary(rows, events)
  assert.equal(stats.activeMs, 14000)
  assert.equal(stats.lightMs, 5000)
  assert.equal(stats.onlineMs, 19000)
  assert.equal(stats.counted, 1)
  assert.equal(stats.unverified, 2)
  assert.equal(
    buildAnalyticsReport(events, 'm5', { segments: rows }).alertsPerDay,
    stats.alertsPerDay,
  )
  assert.equal(buildAnalyticsReport(events, 'm5').alertsPerDay, null)
  assert.equal(
    buildAnalyticsReport([events[2]], 'm5', { segments: rows }).alertsPerDay,
    null,
  )
})

it('upgrades v4 without losing cooldowns or historical metrics and persists monitor intervals separately', async () => {
  const now = Date.now()
  const row = sample('old', now - 1000)
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('vigil-signal-journal', 4)
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore('samples', { keyPath: 'id' })
      store.createIndex('at', 'at')
      store.createIndex('source', 'source')
      store.createIndex('instId_at', ['instId', 'at'])
      store.add(row)
      req.result.createObjectStore('liveCooldowns').put(now - 2000, 'BTC')
    }
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      req.result.close()
      resolve()
    }
  })
  assert.deepEqual(await getAllJournalSamples(), [row])
  assert.deepEqual(await commitLiveAlerts([{ instId: 'BTC', at: now }]), [])
  const start = nextSegment(undefined, 'online', now, 'active', 'start')
  const extended = nextSegment(
    start,
    'online',
    now + 15000,
    'active',
    'heartbeat',
  )
  await writeMonitorSegment(start)
  await writeMonitorSegment(extended)
  await clearJournal()
  assert.deepEqual(await getMonitorSegments(), [extended])
  assert.deepEqual(await getMonitorSegments(now + 16000), [])
})

it('clips online time to the selected UTC session and day without counting boundary instants', () => {
  const day = 86400000
  const row = {
    ...nextSegment(undefined, 's', 0, 'active', 'start'),
    end: 2 * day,
  }
  const session = scopeSegments([row], { dimension: 'session', key: 'europe' })
  assert.equal(monitorSummary(session, []).onlineMs, (2 * day) / 3)
  assert.equal(
    monitorSummary(
      scopeSegments([row], { dimension: 'date', key: '1970-01-02' }),
      [],
    ).onlineMs,
    day,
  )
  assert.equal(
    monitorSummary(
      [row].map((r) => ({ ...r, end: 0 })),
      [{ ...sample('empty', 0), sessionId: 's' }],
    ).counted,
    0,
  )
})

it('tracks page suspension, offline, recovery and cleanup without counting a socket with no ticker', async (t) => {
  const { startOkxMonitor } = await import('../src/store/okxMonitor')
  const { setFeedStatus } = await import('../src/store/useConnectionStore')
  const { resetBackgroundModeForTests } =
    await import('../src/store/backgroundMode')
  const { resetUiVisibilityForTests } =
    await import('../src/store/uiFrameScheduler')
  const { useWatchlistStore } = await import('../src/store/useWatchlistStore')
  const previous = ['window', 'navigator', 'document'].map(
    (key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const,
  )
  const win = new EventTarget()
  const nav = { onLine: true }
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const original = useWatchlistStore.getState().instIds
  const id = 'P1-LIFECYCLE'
  const now = Date.now()
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now })
  try {
    for (const [key, value] of Object.entries({
      window: win,
      navigator: nav,
      document: doc,
    }))
      Object.defineProperty(globalThis, key, { value, configurable: true })
    useWatchlistStore.setState({ instIds: [id] })
    setFeedStatus('live', 'okx')
    const monitor = startOkxMonitor(now, 0)
    const raw = { instId: id, ts: String(now), last: '101' } as OkxTicker
    ingestOkxRawTicker(id, raw, () => raw as OkxTickerFormatted)
    t.mock.timers.tick(15000)
    t.mock.timers.tick(15000)
    win.dispatchEvent(new Event('pagehide'))
    t.mock.timers.tick(15000)
    win.dispatchEvent(new Event('pageshow'))
    nav.onLine = false
    win.dispatchEvent(new Event('offline'))
    nav.onLine = true
    win.dispatchEvent(new Event('online'))
    setFeedStatus('reconnecting', 'okx')
    monitor.stop()
    win.dispatchEvent(new Event('offline'))
    const rows = (await getMonitorSegments())
      .filter((s) => s.sessionId === monitor.sessionId)
      .sort((a, b) => a.seq - b.seq)
    assert.deepEqual(
      rows.map((r) => r.state),
      [
        'stale',
        'active',
        'hidden',
        'stale',
        'offline',
        'stale',
        'disconnected',
        'stopped',
      ],
    )
    assert.equal(monitorSummary(rows, []).onlineMs, 15000)
  } finally {
    resetBackgroundModeForTests()
    resetUiVisibilityForTests()
    removeOkxTicker(id)
    useWatchlistStore.setState({ instIds: original })
    setFeedStatus('idle', 'okx')
    t.mock.timers.reset()
    for (const [k, desc] of previous) {
      if (desc) Object.defineProperty(globalThis, k, desc)
      else Reflect.deleteProperty(globalThis, k)
    }
  }
})
