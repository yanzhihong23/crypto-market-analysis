import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import type { OkxTicker, OkxTickerFormatted } from '../src/types/okx'
import {
  getEmptyTicker,
  getOkxLatestTicker,
  getOkxOpenInterestSnapshot,
  getOkxTickerSnapshot,
  ingestOkxRawTicker,
  removeOkxTicker,
  setOkxOpenInterest,
  subscribeOkxLivePrice,
  subscribeOkxOpenInterest,
  subscribeOkxTicker,
} from '../src/store/okxRealtimeTicker'
import {
  getOkxIndexPrice,
  recordOkxPrice,
  setOkxIndexPrice,
  subscribeOkxIndexPrice,
  subscribeOkxSeries,
} from '../src/store/okxRealtimeSeries'
import {
  getOkxBasis,
  recordOkxBasis,
  subscribeOkxBasis,
} from '../src/store/okxRealtimeBasis'
import {
  getOkxSpread,
  recordOkxSpread,
  subscribeOkxSpread,
} from '../src/store/okxRealtimeSpread'
import { useOkxMarketStore } from '../src/store/useOkxMarketStore'

interface MockEnv {
  setHidden: (hidden: boolean) => void
  flushFrames: () => void
  restore: () => void
}

function installVisibilityAndRafMock(initialHidden: boolean): MockEnv {
  const prevDoc = globalThis.document
  const prevRaf = globalThis.requestAnimationFrame
  const prevCancelRaf = globalThis.cancelAnimationFrame

  let visibilityState: DocumentVisibilityState = initialHidden
    ? 'hidden'
    : 'visible'
  const listeners = new Set<() => void>()
  const frames = new Map<number, FrameRequestCallback>()
  let nextFrameId = 1

  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      get visibilityState() {
        return visibilityState
      },
      addEventListener(event: string, listener: () => void) {
        if (event === 'visibilitychange') listeners.add(listener)
      },
      removeEventListener(event: string, listener: () => void) {
        if (event === 'visibilitychange') listeners.delete(listener)
      },
    },
  })

  globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
    const id = nextFrameId++
    frames.set(id, cb)
    return id
  }
  globalThis.cancelAnimationFrame = (id: number) => {
    frames.delete(id)
  }

  return {
    setHidden(hidden: boolean) {
      visibilityState = hidden ? 'hidden' : 'visible'
      listeners.forEach((listener) => listener())
    },
    flushFrames() {
      const pending = [...frames.entries()]
      frames.clear()
      for (const [, cb] of pending) {
        cb(Date.now())
      }
    },
    restore() {
      if (prevDoc === undefined) {
        delete (globalThis as Record<string, unknown>).document
      } else {
        Object.defineProperty(globalThis, 'document', {
          configurable: true,
          value: prevDoc,
        })
      }
      globalThis.requestAnimationFrame = prevRaf
      globalThis.cancelAnimationFrame = prevCancelRaf
    },
  }
}

function makeRawTicker(instId: string, last: string, ts: string): OkxTicker {
  return {
    instType: 'SWAP',
    instId,
    last,
    lastSz: '1',
    askPx: last,
    askSz: '10',
    bidPx: last,
    bidSz: '10',
    open24h: '100',
    high24h: '110',
    low24h: '90',
    volCcy24h: '1000',
    vol24h: '1000',
    sodUtc0: '100',
    sodUtc8: '100',
    ts,
  }
}

describe('background tab visibility gating and memory hygiene', () => {
  it('defers ticker formatting and UI notifications while hidden, keeping alerts live', () => {
    const env = installVisibilityAndRafMock(true)
    const instId = 'MEM-HIDDEN-SWAP'
    removeOkxTicker(instId)

    let formatCalls = 0
    let uiNotifications = 0
    const livePrices: number[] = []

    const format = ({ ticker }: { ticker: OkxTicker }): OkxTickerFormatted => {
      formatCalls++
      return {
        ...getEmptyTicker(ticker.instId),
        ...ticker,
        percent: '5.00',
        dif: '+5',
        vol: '100K',
        color: 'market.up',
        open: '100',
      }
    }

    const unsubUi = subscribeOkxTicker(instId, () => uiNotifications++)
    const unsubLive = subscribeOkxLivePrice((id, price) => {
      if (id === instId) livePrices.push(price)
    })

    try {
      // Simulate 50 arriving websocket ticks while the tab is hidden.
      for (let i = 1; i <= 50; i++) {
        ingestOkxRawTicker(
          instId,
          makeRawTicker(instId, String(100 + i), String(1_700_000_000_000 + i)),
          format,
        )
      }

      // Zero display formatting and zero React notifications while hidden.
      assert.equal(formatCalls, 0)
      assert.equal(uiNotifications, 0)
      assert.equal(getOkxTickerSnapshot(instId), undefined)

      // Background signal/alert readers still see every latest price immediately.
      assert.equal(getOkxLatestTicker(instId)?.last, '150')
      assert.equal(livePrices.length, 50)
      assert.equal(livePrices[livePrices.length - 1], 150)

      // Returning to foreground flushes once on the next animation frame.
      env.setHidden(false)
      env.flushFrames()

      assert.equal(formatCalls, 1)
      assert.equal(uiNotifications, 1)
      assert.equal(getOkxTickerSnapshot(instId)?.last, '150')
      assert.equal(getOkxTickerSnapshot(instId)?.isUp, true)
    } finally {
      unsubUi()
      unsubLive()
      removeOkxTicker(instId)
      env.restore()
    }
  })

  it('holds OI, index, series, basis, and spread UI listeners silent while hidden', () => {
    const env = installVisibilityAndRafMock(true)
    const instId = 'MEM-STREAM-SWAP'
    const indexId = 'MEM-STREAM'
    removeOkxTicker(instId)

    let oiUi = 0
    let indexUi = 0
    let seriesUi = 0
    let basisUi = 0
    let spreadUi = 0

    const unsubs = [
      subscribeOkxOpenInterest(instId, () => oiUi++),
      subscribeOkxIndexPrice(indexId, () => indexUi++),
      subscribeOkxSeries(instId, () => seriesUi++),
      subscribeOkxBasis(instId, () => basisUi++),
      subscribeOkxSpread(instId, () => spreadUi++),
    ]

    try {
      const t0 = 1_700_000_000_000
      for (let i = 0; i < 10; i++) {
        const ts = t0 + i * 10_000
        setOkxOpenInterest(instId, String(5000 + i))
        setOkxIndexPrice(indexId, 100 + i * 0.1)
        recordOkxPrice(instId, 100 + i * 0.2, ts)
        recordOkxBasis(instId, 100 + i * 0.2, 100 + i * 0.1, ts)
        recordOkxSpread(instId, 100, 100.05 + i * 0.01, ts)
      }

      // Snapshots stay live for background alerts...
      assert.equal(getOkxOpenInterestSnapshot(instId), '5009')
      assert.equal(getOkxIndexPrice(indexId), 100.9)
      assert.ok(getOkxBasis(instId))
      assert.ok(getOkxSpread(instId))

      // ...but React UI listeners were not woken once while hidden.
      assert.equal(oiUi, 0)
      assert.equal(indexUi, 0)
      assert.equal(seriesUi, 0)
      assert.equal(basisUi, 0)
      assert.equal(spreadUi, 0)

      // Returning to foreground coalesces all 10 updates into one frame.
      env.setHidden(false)
      env.flushFrames()

      assert.equal(oiUi, 1)
      assert.equal(indexUi, 1)
      assert.equal(seriesUi, 1)
      assert.equal(basisUi, 1)
      assert.equal(spreadUi, 1)
    } finally {
      unsubs.forEach((unsub) => unsub())
      removeOkxTicker(instId)
      env.restore()
    }
  })

  it('does not trigger store updates when setFunding receives unchanged values', () => {
    const instId = 'MEM-FUNDING-SWAP'
    let storeUpdates = 0
    const unsub = useOkxMarketStore.subscribe(() => storeUpdates++)

    try {
      useOkxMarketStore.getState().setFunding(instId, '1.0', '1700000000000')
      assert.equal(storeUpdates, 1)

      // Repeating the same rounded funding rate and settlement time is a no-op.
      useOkxMarketStore.getState().setFunding(instId, '1.0', '1700000000000')
      useOkxMarketStore.getState().setFunding(instId, '1.0', '1700000000000')
      assert.equal(storeUpdates, 1)

      // A genuine rate change still updates the store.
      useOkxMarketStore.getState().setFunding(instId, '1.2', '1700000000000')
      assert.equal(storeUpdates, 2)
    } finally {
      unsub()
      useOkxMarketStore.getState().clearInstId(instId)
    }
  })
})
