import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { FetchLimiter } from '../src/utils/FetchLimit'
import { formatDateTime, formatRelativeTime } from '../src/utils/dateFormat'
import {
  getEmptyTicker,
  getOkxPercentOrNull,
  getOkxPercentSnapshot,
  getOkxTickerSnapshot,
  reformatAllOkxTickers,
  removeOkxTicker,
  subscribeOkxPercentBatch,
  updateOkxTicker,
} from '../src/store/okxRealtimeTicker'
import { useOkxMarketStore } from '../src/store/useOkxMarketStore'
import {
  getFeedStatus,
  getLastFeedMessage,
  markFeedMessage,
  resetFeed,
  setFeedStatus,
} from '../src/store/useConnectionStore'

describe('FetchLimiter priority and abort handling', () => {
  it('dispatches high-priority requests ahead of queued normal requests', async () => {
    const order: string[] = []
    const limiter = new FetchLimiter(async (name: string) => {
      order.push(name)
      return name
    }, 10)

    const p1 = limiter.enqueue(['first'], { priority: 'normal' })
    const p2 = limiter.enqueue(['normal-2'], { priority: 'normal' })
    const p3 = limiter.enqueue(['high-1'], { priority: 'high' })
    const p4 = limiter.enqueue(['high-2'], { priority: 'high' })

    const results = await Promise.all([p1, p2, p3, p4])
    assert.deepEqual(results, ['first', 'normal-2', 'high-1', 'high-2'])
    // `first` starts immediately; while it occupies the slot, high-priority
    // items jump ahead of `normal-2` while preserving FIFO among themselves.
    assert.deepEqual(order, ['first', 'high-1', 'high-2', 'normal-2'])
  })

  it('drops aborted queued requests without invoking the fetcher', async () => {
    const called: string[] = []
    const limiter = new FetchLimiter(async (name: string) => {
      called.push(name)
      return name
    }, 10)

    const controller = new AbortController()
    const p1 = limiter.enqueue(['a'])
    const p2 = limiter.enqueue(['b'], { signal: controller.signal })
    const p3 = limiter.enqueue(['c'])

    controller.abort()

    await assert.rejects(p2, (err: unknown) => {
      return err instanceof Error && err.name === 'AbortError'
    })
    assert.deepEqual(await Promise.all([p1, p3]), ['a', 'c'])
    assert.deepEqual(called, ['a', 'c'])
  })
})

describe('useConnectionStore per-exchange isolation', () => {
  it('keeps okx feed status intact when binance connects and resets', () => {
    resetFeed('okx')
    resetFeed('binance')

    setFeedStatus('live', 'okx')
    markFeedMessage('okx')
    const okxTs = getLastFeedMessage('okx')

    setFeedStatus('live', 'binance')
    markFeedMessage('binance')
    resetFeed('binance')

    assert.equal(getFeedStatus('binance'), 'idle')
    assert.equal(getLastFeedMessage('binance'), 0)
    assert.equal(getFeedStatus('okx'), 'live')
    assert.equal(getLastFeedMessage('okx'), okxTs)

    resetFeed('okx')
  })
})

describe('okxRealtimeTicker batch percent and reformatAllOkxTickers', () => {
  it('reformats cached tickers immediately and fires percent batch once', async () => {
    const idA = 'REFORMAT-A-USDT-SWAP'
    const idB = 'REFORMAT-B-USDT-SWAP'
    removeOkxTicker(idA)
    removeOkxTicker(idB)

    let batchCalls = 0
    const unsub = subscribeOkxPercentBatch(() => {
      batchCalls += 1
    })

    try {
      updateOkxTicker(idA, {
        ...getEmptyTicker(idA),
        last: '110',
        open24h: '100',
        sodUtc0: '105',
        percent: '10.00',
        open: '100',
      })
      updateOkxTicker(idB, {
        ...getEmptyTicker(idB),
        last: '230',
        open24h: '200',
        sodUtc0: '200',
        percent: '15.00',
        open: '200',
      })
      // Second tick lower than 230 sets isUp = false on idB.
      updateOkxTicker(idB, {
        ...getEmptyTicker(idB),
        last: '220',
        open24h: '200',
        sodUtc0: '210',
        percent: '10.00',
        open: '200',
      })

      await new Promise((resolve) => setTimeout(resolve, 340))

      batchCalls = 0
      reformatAllOkxTickers(({ ticker }) => {
        const open = Number(ticker.sodUtc0)
        const pct = (((Number(ticker.last) - open) / open) * 100).toFixed(2)
        return {
          ...getEmptyTicker(ticker.instId),
          ...ticker,
          open: ticker.sodUtc0,
          percent: pct,
        }
      })

      assert.equal(getOkxTickerSnapshot(idA)?.open, '105')
      assert.equal(getOkxPercentSnapshot(idA), 4.76)
      assert.equal(getOkxPercentSnapshot(idB), 4.76)
      assert.equal(getOkxTickerSnapshot(idA)?.isUp, true)
      assert.equal(getOkxTickerSnapshot(idB)?.isUp, false)
      assert.equal(batchCalls, 1)
    } finally {
      unsub()
      removeOkxTicker(idA)
      removeOkxTicker(idB)
    }
  })

  it('keeps getOkxPercentOrNull as null for unloaded placeholder tickers', () => {
    const id = 'COLD-PLACEHOLDER-USDT-SWAP'
    removeOkxTicker(id)
    try {
      updateOkxTicker(id, getEmptyTicker(id))
      assert.equal(getOkxPercentOrNull(id), null)
      assert.equal(getOkxPercentSnapshot(id), 0)
    } finally {
      removeOkxTicker(id)
    }
  })
})

describe('dateFormat native replacement', () => {
  it('formats fixed local patterns used by clocks and charts', () => {
    const sample = new Date(2026, 4, 7, 9, 5, 3)
    assert.equal(formatDateTime(sample, 'HH:mm:ss'), '09:05:03')
    assert.equal(formatDateTime(sample, 'HH:mm'), '09:05')
    assert.equal(formatDateTime(sample, 'dd HH:mm'), '07 09:05')
    assert.equal(formatDateTime(sample, 'MM-dd'), '05-07')
    assert.equal(formatDateTime(sample, 'MM-dd HH:mm'), '05-07 09:05')
    assert.equal(formatDateTime(Number.NaN, 'HH:mm:ss'), '')
  })

  it('formats relative timestamps in en and zh without date-fns', () => {
    const now = 1_700_000_000_000
    assert.equal(formatRelativeTime(now - 30_000, 'en', now), '30 seconds ago')
    assert.equal(formatRelativeTime(now - 120_000, 'en', now), '2 minutes ago')
    assert.equal(formatRelativeTime(now - 7_200_000, 'en', now), '2 hours ago')
    assert.match(formatRelativeTime(now - 120_000, 'zh', now), /2分钟前/)
  })
})

describe('useOkxMarketStore setVolCcyQuotes batching', () => {
  it('commits multiple session volume updates in one store notification', () => {
    const idA = 'VOL-BATCH-A-USDT-SWAP'
    const idB = 'VOL-BATCH-B-USDT-SWAP'
    let notifications = 0
    const unsub = useOkxMarketStore.subscribe(() => {
      notifications += 1
    })
    try {
      useOkxMarketStore.getState().setVolCcyQuotes({
        [idA]: '1000',
        [idB]: '2500',
      })
      assert.equal(notifications, 1)
      assert.equal(useOkxMarketStore.getState().volCcyQuote[idA], '1000')
      assert.equal(useOkxMarketStore.getState().volCcyQuote[idB], '2500')

      // Identical values are a no-op with zero notifications.
      useOkxMarketStore.getState().setVolCcyQuotes({
        [idA]: '1000',
        [idB]: '2500',
      })
      assert.equal(notifications, 1)
    } finally {
      unsub()
      useOkxMarketStore.getState().clearInstId(idA)
      useOkxMarketStore.getState().clearInstId(idB)
    }
  })
})
