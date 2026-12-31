import { useEffect, useRef, useCallback } from 'react'

import {
  fetchOkxAllIndexTickers,
  fetchOkxAllOpenInterest,
  fetchOkxAllTickers,
} from '../apis'
import { isAbortError } from '../apis/util'
import {
  OkxChannel,
  OkxFundingRate,
  OkxIndexTicker,
  OkxLiquidationOrder,
} from '../types/okx'
import { OkxOpenInterest } from '../types/okx'
import { OkxTicker } from '../types/okx'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import {
  getEmptyTicker,
  getOkxLatestTicker,
  ingestOkxRawTicker,
  reformatAllOkxTickers,
  setOkxOpenInterest,
  updateOkxTicker,
} from '../store/okxRealtimeTicker'
import {
  getOkxIndexPrice,
  indexInstIdOf,
  recordOkxOpenInterest,
  recordOkxPrice,
  setOkxIndexPrice,
} from '../store/okxRealtimeSeries'
import { recordOkxBasis } from '../store/okxRealtimeBasis'
import { recordOkxSpread } from '../store/okxRealtimeSpread'
import { recordOkxLiquidations } from '../store/okxRealtimeLiquidation'
import { recordMarketLiquidations } from '../store/okxMarketRadar'
import {
  getFeedStatus,
  getLastFeedMessage,
  markFeedMessage,
  resetFeed,
  setFeedStatus,
} from '../store/useConnectionStore'
import {
  type BackgroundMode,
  getBackgroundMode,
  onBackgroundModeChange,
} from '../store/backgroundMode'

import useOkxTickerFormat from './useOkxTickerFormat'

const INITIAL_RECONNECT_DELAY_MS = 1000
const MAX_RECONNECT_DELAY_MS = 30_000
const SUBSCRIBE_CHUNK_SIZE = 40
const HEARTBEAT_CHECK_MS = 5_000
const PING_IDLE_MS = 20_000
const PONG_TIMEOUT_MS = 10_000
const WAKE_STALE_MS = 25_000
/** Light background alert polling cadence once the WebSocket is closed. */
const LIGHT_POLL_INTERVAL_MS = 15_000

const detachAndCloseSocket = (ws: WebSocket | null) => {
  if (!ws) return
  if (ws.readyState === WebSocket.CONNECTING) {
    // Defer closing until handshake finishes to avoid StrictMode warnings while
    // dropping every closure reference so WebKit can collect the socket promptly.
    ws.onopen = () => {
      ws.onopen = null
      ws.close()
    }
    ws.onerror = null
    ws.onclose = null
    ws.onmessage = null
  } else {
    ws.onopen = null
    ws.onmessage = null
    ws.onerror = null
    ws.onclose = null
    ws.close()
  }
}

const nextReconnectDelay = (attempt: number) => {
  const base = Math.min(
    INITIAL_RECONNECT_DELAY_MS * 2 ** attempt,
    MAX_RECONNECT_DELAY_MS,
  )
  // +/-20% jitter avoids synchronized reconnect storms after exchange maintenance.
  return Math.round(base * (0.8 + Math.random() * 0.4))
}

interface TickerResponse {
  arg: {
    channel: OkxChannel
    /** Absent on the liquidation channel, which is subscribed for all swaps. */
    instId: string
  }
  data:
    | OkxTicker[]
    | OkxOpenInterest[]
    | OkxFundingRate[]
    | OkxIndexTicker[]
    | OkxLiquidationOrder[]
}

/**
 * The whole exchange's liquidations, on one subscription rather than one per
 * instrument — the channel offers no per-instrument form, and would not be worth
 * one anyway: a symbol can go a day without a single liquidation, and the
 * messages that matter arrive for everything at once.
 *
 * The cost of taking the whole exchange is a filter on the way in, which is the
 * next thing down.
 */
const LIQUIDATION_ARG = {
  channel: OkxChannel.LIQUIDATION_ORDERS,
  instType: 'SWAP',
}

const generateSubscribeArgsByInstId = (instId: string, includeIndex = true) => {
  const args = [
    { channel: OkxChannel.TICKERS, instId },
    { channel: OkxChannel.OPEN_INTEREST, instId },
    { channel: OkxChannel.FUNDING_RATE, instId },
  ]
  if (includeIndex) {
    // The contract's own price says nothing about what it is worth; the gap to
    // the index it settles against is the premium being paid for the leverage.
    args.push({
      channel: OkxChannel.INDEX_TICKERS,
      instId: indexInstIdOf(instId),
    })
  }
  return args
}

const generateSubscribeArgsByInstIds = (instIds: string[]) => {
  const seenIndices = new Set<string>()
  return instIds.flatMap((instId) => {
    const indexId = indexInstIdOf(instId)
    const includeIndex = !seenIndices.has(indexId)
    seenIndices.add(indexId)
    return generateSubscribeArgsByInstId(instId, includeIndex)
  })
}

const sendChunkedSubscribe = (
  ws: WebSocket,
  args: Array<Record<string, string>>,
) => {
  for (let i = 0; i < args.length; i += SUBSCRIBE_CHUNK_SIZE) {
    ws.send(
      JSON.stringify({
        op: 'subscribe',
        args: args.slice(i, i + SUBSCRIBE_CHUNK_SIZE),
      }),
    )
  }
}

export const useOkxTickers = () => {
  /**
   * Whether the board is watching anything at all, and nothing finer than that.
   * The socket used to be torn down and rebuilt whenever the *number* of
   * symbols changed, so adding or removing one dropped the whole feed and
   * resubscribed every other symbol on the board to arrive back where it was.
   */
  const watching = useWatchlistStore((state) => state.instIds.length > 0)
  const setFunding = useOkxMarketStore((state) => state.setFunding)
  const { formatTicker } = useOkxTickerFormat()
  const wsRef = useRef<WebSocket | null>(null)
  const mountedRef = useRef(true)
  const reconnectAttemptRef = useRef(0)
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const pongTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lightAbortRef = useRef<AbortController | null>(null)
  const lastActivityAtRef = useRef(0)
  const watchedRef = useRef<{
    instIds: string[]
    set: Set<string>
    indexSet: Set<string>
  } | null>(null)
  const formatTickerRef = useRef(formatTicker)
  const setFundingRef = useRef(setFunding)
  const firstFormatRef = useRef(true)

  formatTickerRef.current = formatTicker
  setFundingRef.current = setFunding

  useEffect(() => {
    if (firstFormatRef.current) {
      firstFormatRef.current = false
      return
    }
    reformatAllOkxTickers(formatTicker)
  }, [formatTicker])

  const getWatchedCache = () => {
    const instIds = useWatchlistStore.getState().instIds
    if (watchedRef.current?.instIds === instIds) return watchedRef.current
    const set = new Set(instIds)
    const indexSet = new Set(instIds.map(indexInstIdOf))
    watchedRef.current = { instIds, set, indexSet }
    return watchedRef.current
  }

  const getWatchedSet = () => getWatchedCache().set

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current)
      reconnectTimerRef.current = null
    }
  }, [])

  const clearPongTimer = useCallback(() => {
    if (pongTimerRef.current) {
      clearTimeout(pongTimerRef.current)
      pongTimerRef.current = null
    }
  }, [])

  const clearPingTimer = useCallback(() => {
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current)
      heartbeatTimerRef.current = null
    }
    clearPongTimer()
  }, [clearPongTimer])

  const sendPingWithDeadline = (ws: WebSocket) => {
    if (ws.readyState !== WebSocket.OPEN) return
    ws.send('ping')
    if (pongTimerRef.current) clearTimeout(pongTimerRef.current)
    pongTimerRef.current = setTimeout(() => {
      pongTimerRef.current = null
      if (wsRef.current === ws && ws.readyState === WebSocket.OPEN) {
        // Half-open socket (common after macOS/iOS display sleep): force a
        // close so `onclose` drives the normal reconnect path.
        ws.close()
      }
    }, PONG_TIMEOUT_MS)
  }

  const disconnectSocket = useCallback(() => {
    clearReconnectTimer()
    clearPingTimer()
    const previous = wsRef.current
    wsRef.current = null
    detachAndCloseSocket(previous)
  }, [clearPingTimer, clearReconnectTimer])

  const stopLightPoll = useCallback(() => {
    if (lightTimerRef.current) {
      clearTimeout(lightTimerRef.current)
      lightTimerRef.current = null
    }
    if (lightAbortRef.current) {
      lightAbortRef.current.abort()
      lightAbortRef.current = null
    }
  }, [])

  const startLightPoll = useCallback(() => {
    stopLightPoll()
    const controller = new AbortController()
    lightAbortRef.current = controller
    const { signal } = controller
    let tickCount = 0

    const runTick = async () => {
      if (signal.aborted || !mountedRef.current) return
      const includeSecondary = tickCount % 2 === 0
      tickCount += 1

      try {
        const { set: watched, indexSet: watchedIndices } = getWatchedCache()
        if (watched.size === 0) return

        if (includeSecondary) {
          const [tickersRes, oiRes, indexRes] = await Promise.allSettled([
            fetchOkxAllTickers({ signal }),
            fetchOkxAllOpenInterest({ signal }),
            fetchOkxAllIndexTickers({ signal }),
          ])
          if (signal.aborted) return

          if (
            indexRes.status === 'fulfilled' &&
            Array.isArray(indexRes.value)
          ) {
            for (const row of indexRes.value) {
              if (!watchedIndices.has(row.instId)) continue
              setOkxIndexPrice(row.instId, Number(row.idxPx))
            }
          }

          if (oiRes.status === 'fulfilled' && Array.isArray(oiRes.value)) {
            for (const row of oiRes.value) {
              if (!watched.has(row.instId)) continue
              setOkxOpenInterest(row.instId, row.oi)
              recordOkxOpenInterest(row.instId, Number(row.oi), Number(row.ts))
            }
          }

          if (
            tickersRes.status === 'fulfilled' &&
            Array.isArray(tickersRes.value)
          ) {
            markFeedMessage('okx')
            for (const ticker of tickersRes.value) {
              if (!watched.has(ticker.instId)) continue
              if (
                !ingestOkxRawTicker(
                  ticker.instId,
                  ticker,
                  formatTickerRef.current,
                )
              )
                continue
              const lastNum = Number(ticker.last)
              const tsNum = Number(ticker.ts)
              recordOkxPrice(ticker.instId, lastNum, tsNum)
              recordOkxSpread(
                ticker.instId,
                Number(ticker.bidPx),
                Number(ticker.askPx),
                tsNum,
              )
              const idxPx = getOkxIndexPrice(indexInstIdOf(ticker.instId))
              if (idxPx) {
                recordOkxBasis(ticker.instId, lastNum, idxPx, tsNum)
              }
            }
          }
        } else {
          const tickers = await fetchOkxAllTickers({ signal })
          if (signal.aborted || !Array.isArray(tickers)) return
          markFeedMessage('okx')
          for (const ticker of tickers) {
            if (!watched.has(ticker.instId)) continue
            if (
              !ingestOkxRawTicker(
                ticker.instId,
                ticker,
                formatTickerRef.current,
              )
            )
              continue
            const lastNum = Number(ticker.last)
            const tsNum = Number(ticker.ts)
            recordOkxPrice(ticker.instId, lastNum, tsNum)
            recordOkxSpread(
              ticker.instId,
              Number(ticker.bidPx),
              Number(ticker.askPx),
              tsNum,
            )
            const idxPx = getOkxIndexPrice(indexInstIdOf(ticker.instId))
            if (idxPx) {
              recordOkxBasis(ticker.instId, lastNum, idxPx, tsNum)
            }
          }
        }
      } catch (error) {
        if (!signal.aborted && !isAbortError(error)) {
          console.error('[okx-light-poll] Failed background refresh:', error)
        }
      } finally {
        if (!signal.aborted && mountedRef.current) {
          lightTimerRef.current = setTimeout(() => {
            lightTimerRef.current = null
            void runTick()
          }, LIGHT_POLL_INTERVAL_MS)
        }
      }
    }

    // First light check waits one interval since the WS was just active.
    lightTimerRef.current = setTimeout(() => {
      lightTimerRef.current = null
      void runTick()
    }, LIGHT_POLL_INTERVAL_MS)
  }, [stopLightPoll])

  const connectRef = useRef<() => void>(() => {})

  connectRef.current = () => {
    if (!mountedRef.current || getBackgroundMode() !== 'active') return

    // Detached before closing, so the outgoing socket already fails the
    // identity check and releases all closure references immediately.
    const previous = wsRef.current
    wsRef.current = null
    detachAndCloseSocket(previous)
    clearPingTimer()

    setFeedStatus(
      getFeedStatus('okx') === 'idle' ? 'connecting' : 'reconnecting',
      'okx',
    )

    const ws = new WebSocket('wss://ws.okx.com:8443/ws/v5/public')
    wsRef.current = ws

    /**
     * A socket that has already been replaced must not touch shared state. Its
     * events keep arriving after the swap, and acting on them meant a dead
     * socket's close scheduled a reconnect that then tore down the healthy
     * socket which had replaced it, forever, every three seconds.
     */
    const isCurrent = () => wsRef.current === ws

    ws.onopen = () => {
      if (!mountedRef.current || !isCurrent()) {
        ws.close()
        return
      }
      reconnectAttemptRef.current = 0
      lastActivityAtRef.current = Date.now()
      clearPingTimer()
      heartbeatTimerRef.current = setInterval(() => {
        if (!isCurrent() || ws.readyState !== WebSocket.OPEN) return
        if (
          !pongTimerRef.current &&
          Date.now() - lastActivityAtRef.current >= PING_IDLE_MS
        ) {
          sendPingWithDeadline(ws)
        }
      }, HEARTBEAT_CHECK_MS)
      setFeedStatus('live', 'okx')
      // The liquidation feed rides along on the same socket and is not part
      // of the per-instrument set, so it is subscribed here and never
      // unsubscribed — adding or removing a symbol does not change what this
      // channel sends, only which of it we keep.
      // Read off the store rather than closed over so every reconnect
      // subscribes the current watchlist, chunked to stay well under per-frame
      // arg limits.
      sendChunkedSubscribe(ws, [
        ...generateSubscribeArgsByInstIds(useWatchlistStore.getState().instIds),
        LIQUIDATION_ARG,
      ])
    }

    ws.onmessage = ({ data }: { data: string }) => {
      if (!isCurrent()) return
      markFeedMessage('okx')
      lastActivityAtRef.current = Date.now()
      clearPongTimer()

      if (data === 'pong') return
      let res: TickerResponse
      try {
        res = JSON.parse(data) as TickerResponse
      } catch (error) {
        console.error('Failed to parse OKX WebSocket message:', error)
        return
      }
      if (!res?.data || !res.arg) return

      const instId = res.arg.instId

      if (res.arg.channel === OkxChannel.LIQUIDATION_ORDERS) {
        // The only channel here whose instrument is in the payload rather than
        // on the arg, and the only one that arrives for symbols nobody is
        // watching: this is the whole exchange, so it is filtered down to the
        // board before anything is kept.
        const watched = getWatchedSet()
        for (const order of res.data as OkxLiquidationOrder[]) {
          // A row without an instrument is a back-reference. The exchange's
          // serialiser collapses a repeated object into `{"$ref": "$.data[0]"}`
          // — fifteen of the sixteen rows on a REST reply for one underlying
          // are that — and whatever it points at is another row of this same
          // message, which is already being counted. Skipping them is what
          // keeps a liquidation from being counted twice, not a gap.
          if (!order?.instId) continue
          const details = (order.details ?? []).map((detail) => ({
            sz: Number(detail.sz),
            long: detail.posSide === 'long',
            ts: Number(detail.ts),
          }))
          if (order.instId.endsWith('-USDT-SWAP')) {
            recordMarketLiquidations(order.instId, details)
          }
          if (!watched.has(order.instId)) continue
          recordOkxLiquidations(order.instId, details)
        }
        return
      }

      if (res.arg.channel === OkxChannel.TICKERS) {
        const ticker = res.data[0] as OkxTicker
        if (!ingestOkxRawTicker(ticker.instId, ticker, formatTickerRef.current))
          return
        // The card only ever needed the newest price; a five-minute move needs
        // to know what it was five minutes ago, and this is the only place that
        // sees each one before it is overwritten.
        recordOkxPrice(ticker.instId, Number(ticker.last), Number(ticker.ts))
        // Best bid and best ask ride along on the same message and were being
        // thrown away with it. What the book charges to cross it is the one
        // reading here that describes the conditions rather than the event.
        recordOkxSpread(
          ticker.instId,
          Number(ticker.bidPx),
          Number(ticker.askPx),
          Number(ticker.ts),
        )
        const idxPx = getOkxIndexPrice(indexInstIdOf(ticker.instId))
        if (idxPx) {
          recordOkxBasis(
            ticker.instId,
            Number(ticker.last),
            idxPx,
            Number(ticker.ts),
          )
        }
      } else if (res.arg.channel === OkxChannel.OPEN_INTEREST) {
        const { oi, ts } = res.data[0] as OkxOpenInterest
        setOkxOpenInterest(instId, oi)
        recordOkxOpenInterest(instId, Number(oi), Number(ts))
      } else if (res.arg.channel === OkxChannel.INDEX_TICKERS) {
        const { idxPx, ts } = res.data[0] as OkxIndexTicker
        const indexNum = Number(idxPx)
        setOkxIndexPrice(instId, indexNum)
        const swapInstId = `${instId}-SWAP`
        const last = Number(getOkxLatestTicker(swapInstId)?.last)
        if (last > 0) {
          recordOkxBasis(swapInstId, last, indexNum, Number(ts) || Date.now())
        }
      } else if (res.arg.channel === OkxChannel.FUNDING_RATE) {
        const { fundingRate, fundingTime } = res.data[0] as OkxFundingRate
        setFundingRef.current(
          instId,
          (Number(fundingRate) * 10000).toFixed(1),
          fundingTime,
        )
      }
    }

    ws.onerror = (error) => {
      if (!isCurrent()) return
      console.error('WebSocket error:', error)
      clearPingTimer()
      ws.close()
    }

    ws.onclose = () => {
      if (!isCurrent()) return
      wsRef.current = null
      clearPingTimer()

      if (!mountedRef.current || getBackgroundMode() !== 'active') return

      setFeedStatus('reconnecting', 'okx')
      clearReconnectTimer()
      const delay = nextReconnectDelay(reconnectAttemptRef.current)
      reconnectAttemptRef.current += 1
      reconnectTimerRef.current = setTimeout(() => {
        reconnectTimerRef.current = null
        connectRef.current()
      }, delay)
    }
  }

  /**
   * One symbol's channels, on the socket the board already holds.
   *
   * A no-op while that socket is down, rather than something to wait for: the
   * next one to open subscribes the whole watchlist off the store, which by
   * then is the watchlist this symbol has just joined or left. This used to
   * poll for an open socket and resolve only once it had one, which on a feed
   * that never came up left the promise pending forever — and the caller waits
   * on it before fetching the new symbol's ratio, funding and daily stats, so
   * a symbol added while the feed was down got none of them until a reload.
   */
  const sendSubscription = useCallback(
    (op: 'subscribe' | 'unsubscribe', instId: string) => {
      const ws = wsRef.current
      if (ws?.readyState !== WebSocket.OPEN) return
      let includeIndex = true
      if (op === 'unsubscribe') {
        const indexId = indexInstIdOf(instId)
        const sharedByOther = useWatchlistStore
          .getState()
          .instIds.some(
            (other) => other !== instId && indexInstIdOf(other) === indexId,
          )
        includeIndex = !sharedByOther
      }
      ws.send(
        JSON.stringify({
          op,
          args: generateSubscribeArgsByInstId(instId, includeIndex),
        }),
      )
    },
    [],
  )

  const add = useCallback(
    async (instId: string) => {
      sendSubscription('subscribe', instId)
    },
    [sendSubscription],
  )

  const remove = useCallback(
    async (instId: string) => {
      sendSubscription('unsubscribe', instId)
    },
    [sendSubscription],
  )

  // The placeholder every card is drawn from until its first message lands.
  // Mount only: this used to run again whenever the watchlist changed, so
  // adding or removing one symbol emptied the ticker held for every *other*
  // symbol and the whole board dropped back to skeletons until the feed refilled
  // it a moment later.
  useEffect(() => {
    useWatchlistStore.getState().instIds.forEach((instId) => {
      updateOkxTicker(instId, getEmptyTicker(instId))
    })
  }, [])

  // A board with nothing on it has nothing to listen for, and the liquidation
  // channel is the whole exchange — worth closing rather than filtering to an
  // empty watchlist. Anything short of emptying the board leaves the socket
  // alone; `add` and `remove` carry the difference over the one that is up.
  useEffect(() => {
    if (!watching) return

    mountedRef.current = true

    const applyBackgroundMode = (mode: BackgroundMode) => {
      if (!mountedRef.current) return
      if (mode === 'active') {
        stopLightPoll()
        const ws = wsRef.current
        if (!ws) {
          clearReconnectTimer()
          reconnectAttemptRef.current = 0
          connectRef.current()
          return
        }
        if (ws.readyState === WebSocket.OPEN) {
          const last = getLastFeedMessage('okx')
          if (last && Date.now() - last >= WAKE_STALE_MS) {
            sendPingWithDeadline(ws)
          }
        }
        return
      }

      // In both `light` and `hibernated` modes, close the high-frequency
      // WebSocket cleanly so Safari's backgrounded WebContent process never
      // accumulates WebSocket IPC / MessageEvent memory across sleep or
      // inactive fullscreen Spaces.
      disconnectSocket()
      if (mode === 'light') {
        startLightPoll()
      } else {
        stopLightPoll()
      }
    }

    applyBackgroundMode(getBackgroundMode())

    const handleOnline = () => {
      if (getBackgroundMode() !== 'active') return
      const ws = wsRef.current
      if (!ws) {
        if (reconnectTimerRef.current) {
          clearReconnectTimer()
          reconnectAttemptRef.current = 0
          connectRef.current()
        }
        return
      }
      if (ws.readyState === WebSocket.OPEN) {
        const last = getLastFeedMessage('okx')
        if (last && Date.now() - last >= WAKE_STALE_MS) {
          sendPingWithDeadline(ws)
        }
      }
    }

    const unsubscribeMode = onBackgroundModeChange(applyBackgroundMode)
    window.addEventListener('online', handleOnline)

    return () => {
      mountedRef.current = false
      unsubscribeMode()
      window.removeEventListener('online', handleOnline)
      stopLightPoll()
      disconnectSocket()
      resetFeed('okx')
    }
  }, [
    watching,
    clearReconnectTimer,
    disconnectSocket,
    startLightPoll,
    stopLightPoll,
  ])

  return {
    add,
    remove,
  }
}
