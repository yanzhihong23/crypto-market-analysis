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
import { useAlertStore } from '../src/store/useAlertStore'
import {
  isDocumentVisible,
  onVisibilityChange,
  resetUiVisibilityForTests,
} from '../src/store/uiFrameScheduler'
import {
  BACKGROUND_GRACE_MS,
  type BackgroundMode,
  getBackgroundMode,
  onBackgroundModeChange,
  resetBackgroundModeForTests,
} from '../src/store/backgroundMode'

interface MockEnv {
  setHidden: (hidden: boolean) => void
  dispatchWindow: (event: string) => void
  flushFrames: () => void
  restore: () => void
}

function installVisibilityAndRafMock(initialHidden: boolean): MockEnv {
  const prevDoc = globalThis.document
  const prevWin = globalThis.window
  const prevRaf = globalThis.requestAnimationFrame
  const prevCancelRaf = globalThis.cancelAnimationFrame

  let visibilityState: DocumentVisibilityState = initialHidden
    ? 'hidden'
    : 'visible'
  const docListeners = new Map<string, Set<() => void>>()
  const winListeners = new Map<string, Set<() => void>>()
  const frames = new Map<number, FrameRequestCallback>()
  let nextFrameId = 1

  const addTo = (
    map: Map<string, Set<() => void>>,
    event: string,
    listener: () => void,
  ) => {
    let set = map.get(event)
    if (!set) {
      set = new Set()
      map.set(event, set)
    }
    set.add(listener)
  }

  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      get visibilityState() {
        return visibilityState
      },
      addEventListener(event: string, listener: () => void) {
        addTo(docListeners, event, listener)
      },
      removeEventListener(event: string, listener: () => void) {
        docListeners.get(event)?.delete(listener)
      },
    },
  })

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      addEventListener(event: string, listener: () => void) {
        addTo(winListeners, event, listener)
      },
      removeEventListener(event: string, listener: () => void) {
        winListeners.get(event)?.delete(listener)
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

  resetUiVisibilityForTests()

  return {
    setHidden(hidden: boolean) {
      visibilityState = hidden ? 'hidden' : 'visible'
      docListeners.get('visibilitychange')?.forEach((listener) => listener())
    },
    dispatchWindow(event: string) {
      winListeners.get(event)?.forEach((listener) => listener())
    },
    flushFrames() {
      const pending = [...frames.entries()]
      frames.clear()
      for (const [, cb] of pending) {
        cb(Date.now())
      }
    },
    restore() {
      resetBackgroundModeForTests()
      resetUiVisibilityForTests()
      if (prevDoc === undefined) {
        delete (globalThis as Record<string, unknown>).document
      } else {
        Object.defineProperty(globalThis, 'document', {
          configurable: true,
          value: prevDoc,
        })
      }
      if (prevWin === undefined) {
        delete (globalThis as Record<string, unknown>).window
      } else {
        Object.defineProperty(globalThis, 'window', {
          configurable: true,
          value: prevWin,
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

  it('skips UI ticker notifications when heartbeat ticks leave displayed fields unchanged', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
    const env = installVisibilityAndRafMock(false)
    const instId = 'MEM-NOOP-TICK-SWAP'
    removeOkxTicker(instId)

    let uiNotifications = 0
    const format = ({ ticker }: { ticker: OkxTicker }): OkxTickerFormatted => ({
      ...getEmptyTicker(ticker.instId),
      ...ticker,
      percent: '0.00',
      dif: '0',
      vol: '',
      color: 'market.down',
      open: '100',
    })

    const unsub = subscribeOkxTicker(instId, () => uiNotifications++)

    try {
      ingestOkxRawTicker(
        instId,
        makeRawTicker(instId, '100', '1700000000001'),
        format,
      )
      t.mock.timers.tick(350)
      env.flushFrames()
      assert.equal(uiNotifications, 1)

      // Heartbeat tick with identical displayed fields (only `ts` moved) must not wake UI.
      ingestOkxRawTicker(
        instId,
        makeRawTicker(instId, '100', '1700000000999'),
        format,
      )
      t.mock.timers.tick(350)
      env.flushFrames()
      assert.equal(uiNotifications, 1)

      // A real price move notifies the UI normally.
      ingestOkxRawTicker(
        instId,
        makeRawTicker(instId, '101', '1700000001500'),
        format,
      )
      t.mock.timers.tick(350)
      env.flushFrames()
      assert.equal(uiNotifications, 2)
      assert.equal(getOkxTickerSnapshot(instId)?.last, '101')
    } finally {
      unsub()
      removeOkxTicker(instId)
      env.restore()
      t.mock.timers.reset()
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

  it('detects occluded macOS fullscreen Spaces when blur stops rAF despite visible state', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
    const env = installVisibilityAndRafMock(false)
    const transitions: boolean[] = []
    const unsub = onVisibilityChange((visible) => transitions.push(visible))

    try {
      assert.equal(isDocumentVisible(), true)

      // Simulate switching away from a macOS fullscreen Safari window where
      // visibilityState stays 'visible' but rAF stops firing.
      env.dispatchWindow('blur')
      t.mock.timers.tick(2600)

      assert.equal(isDocumentVisible(), false)
      assert.deepEqual(transitions, [false])

      // Painting a frame on return (or focusing the window) wakes immediately.
      env.flushFrames()
      assert.equal(isDocumentVisible(), true)
      assert.deepEqual(transitions, [false, true])
    } finally {
      unsub()
      env.restore()
      t.mock.timers.reset()
    }
  })

  it('transitions between active, light, and hibernated modes after the grace period', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] })
    const env = installVisibilityAndRafMock(false)
    const prevNotify = useAlertStore.getState().notificationsEnabled
    const prevSound = useAlertStore.getState().soundEnabled
    const seen: BackgroundMode[] = []
    const unsub = onBackgroundModeChange((mode) => seen.push(mode))

    try {
      // 1. Notifications & sound OFF -> hibernates after grace period.
      useAlertStore.setState({
        notificationsEnabled: false,
        soundEnabled: false,
      })
      assert.equal(getBackgroundMode(), 'active')

      env.setHidden(true)
      t.mock.timers.tick(BACKGROUND_GRACE_MS - 1000)
      assert.equal(getBackgroundMode(), 'active')

      t.mock.timers.tick(1000)
      assert.equal(getBackgroundMode(), 'hibernated')

      // Enabling sound while backgrounded upgrades hibernated -> light.
      useAlertStore.setState({ soundEnabled: true })
      assert.equal(getBackgroundMode(), 'light')

      // Returning to foreground immediately restores active mode.
      env.setHidden(false)
      assert.equal(getBackgroundMode(), 'active')

      // 2. Notifications ON -> enters light mode after grace period.
      useAlertStore.setState({
        notificationsEnabled: true,
        soundEnabled: false,
      })
      env.setHidden(true)
      t.mock.timers.tick(BACKGROUND_GRACE_MS)
      assert.equal(getBackgroundMode(), 'light')

      env.setHidden(false)
      assert.equal(getBackgroundMode(), 'active')

      assert.deepEqual(seen, [
        'hibernated',
        'light',
        'active',
        'light',
        'active',
      ])
    } finally {
      unsub()
      useAlertStore.setState({
        notificationsEnabled: prevNotify,
        soundEnabled: prevSound,
      })
      env.restore()
      t.mock.timers.reset()
    }
  })
})
