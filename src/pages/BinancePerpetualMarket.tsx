import { Box, Button, CircularProgress, Stack, Typography } from '@mui/material'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import BinanceTickerActionBar from '../components/BinanceTickerActionBar'
import BinanceTickerCard from '../components/BinanceTickerCard'
import BinanceTickerCardSkeleton from '../components/BinanceTickerCardSkeleton'
import useBinanceRatioUpdater from '../hooks/useBinanceRatioUpdater'
import useBinanceSymbolUpdater from '../hooks/useBinanceSymbolUpdater'
import { useMessages } from '../i18n'
import {
  getBackgroundMode,
  onBackgroundModeChange,
} from '../store/backgroundMode'
import {
  clearBinanceRealtimeTickers,
  ingestBinanceTickers,
  useBinanceRankedSymbols,
} from '../store/binanceRealtimeTicker'
import { useBinanceTickerStore } from '../store/useBinanceTickerStore'
import {
  markFeedMessage,
  resetFeed,
  setFeedStatus,
} from '../store/useConnectionStore'
import { openOkxDetail } from '../store/useOkxDetailStore'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import type { FullTicker } from '../types'
import { resolveOkxInstId } from '../utils/binanceMarket'

const INITIAL_RECONNECT_DELAY_MS = 1000
const MAX_RECONNECT_DELAY_MS = 30_000
const INITIAL_COUNT = 24
const PAGE_STEP = 24
const SKELETON_COUNT = 12

const nextReconnectDelay = (attempt: number) => {
  const base = Math.min(
    INITIAL_RECONNECT_DELAY_MS * 2 ** attempt,
    MAX_RECONNECT_DELAY_MS,
  )
  return Math.round(base * (0.8 + Math.random() * 0.4))
}

export default function Market() {
  const t = useMessages()
  const navigate = useNavigate()
  const [count, setCount] = useState(INITIAL_COUNT)
  const sortBy = useBinanceTickerStore((state) => state.sortBy)
  const filter = useBinanceTickerStore((state) => state.filter)
  const searchQuery = useBinanceTickerStore((state) => state.searchQuery)
  const setFilter = useBinanceTickerStore((state) => state.setFilter)
  const setSearchQuery = useBinanceTickerStore((state) => state.setSearchQuery)
  const okxInstruments = useOkxMarketStore((state) => state.instruments)

  const okxInstIdSet = useMemo(
    () => new Set(okxInstruments.map((inst) => inst.instId)),
    [okxInstruments],
  )

  const {
    symbols: visibleSymbols,
    total,
    marketTotal,
  } = useBinanceRankedSymbols(sortBy, filter, searchQuery, count)

  const [sentinel, setSentinel] = useState<Element | null>(null)
  const [isIntersecting, setIsIntersecting] = useState(false)

  useEffect(() => {
    setCount(INITIAL_COUNT)
  }, [sortBy, filter, searchQuery])

  useEffect(() => {
    if (!sentinel) {
      setIsIntersecting(false)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setIsIntersecting(Boolean(entries[0]?.isIntersecting))
      },
      { rootMargin: '320px 0px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [sentinel])

  useBinanceSymbolUpdater()
  useBinanceRatioUpdater(visibleSymbols)

  const loadMore = useCallback(() => {
    setCount((prevCount) => prevCount + PAGE_STEP)
  }, [])

  // Keep loading pages while the sentinel stays in view until the viewport
  // fills or every matching contract is rendered.
  useEffect(() => {
    if (!isIntersecting || visibleSymbols.length >= total) return
    const timeoutId = setTimeout(loadMore, 120)
    return () => clearTimeout(timeoutId)
  }, [isIntersecting, visibleSymbols.length, total, loadMore])

  const handleOpenOkxDetail = useCallback(
    (instId: string) => {
      openOkxDetail(instId)
      void navigate('/')
    },
    [navigate],
  )

  const handleResetFilter = useCallback(() => {
    setFilter('all')
    setSearchQuery('')
  }, [setFilter, setSearchQuery])

  useEffect(() => {
    let socket: WebSocket | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let reconnectAttempt = 0
    let disposed = false

    const detachAndClose = (ws: WebSocket | null) => {
      if (!ws) return
      if (ws.readyState === WebSocket.CONNECTING) {
        // Defer closing until handshake finishes to avoid Chrome's StrictMode
        // "closed before the connection is established" warning & error event.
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

    const disconnect = () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
      const ws = socket
      socket = null
      detachAndClose(ws)
    }

    const connect = () => {
      if (disposed || getBackgroundMode() !== 'active') return

      const ws = new WebSocket(
        'wss://fstream.binance.com/market/ws/!ticker@arr',
      )
      socket = ws

      // A replaced socket keeps emitting events; acting on them would let a
      // dead connection schedule a reconnect over the live one.
      const isCurrent = () => socket === ws

      ws.onopen = () => {
        if (!isCurrent()) {
          ws.close()
          return
        }
        reconnectAttempt = 0
        setFeedStatus('live', 'binance')
      }

      ws.onclose = () => {
        if (!isCurrent() || disposed || getBackgroundMode() !== 'active') return
        socket = null
        setFeedStatus('reconnecting', 'binance')
        const delay = nextReconnectDelay(reconnectAttempt)
        reconnectAttempt += 1
        reconnectTimer = setTimeout(connect, delay)
      }

      ws.onerror = (error) => {
        if (!isCurrent()) return
        console.error('Binance WebSocket error:', error)
        ws.close()
      }

      ws.onmessage = (event: MessageEvent) => {
        if (!isCurrent()) return
        markFeedMessage('binance')
        try {
          const data = JSON.parse(event.data) as
            { ping?: unknown } | FullTicker[]
          if (!Array.isArray(data)) {
            if (data?.ping) {
              ws.send(JSON.stringify({ pong: Date.now() }))
            }
            return
          }
          if (data.length) {
            ingestBinanceTickers(data)
          }
        } catch (error) {
          console.error('Failed to parse Binance WebSocket message:', error)
        }
      }
    }

    const handleOnline = () => {
      if (disposed || getBackgroundMode() !== 'active') return
      if (socket || !reconnectTimer) return
      clearTimeout(reconnectTimer)
      reconnectTimer = null
      reconnectAttempt = 0
      connect()
    }

    // Binance has no background alert pipeline: close its 350-symbol firehose
    // whenever the page leaves active foreground mode and reconnect on return.
    const unsubscribeMode = onBackgroundModeChange((mode) => {
      if (disposed) return
      if (mode === 'active') {
        if (!socket) {
          if (reconnectTimer) {
            clearTimeout(reconnectTimer)
            reconnectTimer = null
          }
          reconnectAttempt = 0
          setFeedStatus('connecting', 'binance')
          connect()
        }
      } else {
        disconnect()
      }
    })

    window.addEventListener('online', handleOnline)
    if (getBackgroundMode() === 'active') {
      setFeedStatus('connecting', 'binance')
      connect()
    }

    return () => {
      disposed = true
      unsubscribeMode()
      window.removeEventListener('online', handleOnline)
      disconnect()
      clearBinanceRealtimeTickers()
      resetFeed('binance')
    }
  }, [])

  return (
    <Box>
      <BinanceTickerActionBar />

      {marketTotal === 0 ? (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 2,
          }}
        >
          {Array.from({ length: SKELETON_COUNT }, (_, idx) => (
            <BinanceTickerCardSkeleton key={idx} />
          ))}
        </Box>
      ) : total === 0 ? (
        <Stack
          sx={(theme) => ({
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1.25,
            py: 8,
            px: 2,
            borderRadius: '14px',
            border: `1px dashed ${theme.vars.palette.surface.border}`,
            textAlign: 'center',
          })}
        >
          <Typography sx={{ fontSize: 14, color: 'text.secondary' }}>
            {t.binance.emptyFiltered}
          </Typography>
          <Button size="small" variant="outlined" onClick={handleResetFilter}>
            {t.binance.resetFilter}
          </Button>
        </Stack>
      ) : (
        <>
          <Box
            sx={{
              display: 'grid',
              // space-evenly on a wrapping flex row left ragged gaps between fixed
              // width cards; the grid distributes the leftover width instead.
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 2,
            }}
          >
            {visibleSymbols.map((symbol) => (
              <BinanceTickerCard
                key={symbol}
                symbol={symbol}
                okxInstId={resolveOkxInstId(symbol, okxInstIdSet)}
                onOpenOkxDetail={handleOpenOkxDetail}
              />
            ))}
          </Box>

          {visibleSymbols.length < total && (
            <Stack
              direction="row"
              sx={{
                alignItems: 'center',
                justifyContent: 'center',
                width: '100%',
                p: 2,
              }}
            >
              <CircularProgress size="24px" ref={setSentinel} />
            </Stack>
          )}
        </>
      )}
    </Box>
  )
}
