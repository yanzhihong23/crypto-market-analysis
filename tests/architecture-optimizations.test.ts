import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { FetchLimiter } from '../src/utils/FetchLimit'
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
