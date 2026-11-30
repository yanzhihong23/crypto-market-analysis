import { Box, Stack, Tooltip, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'

import {
  type FeedSource,
  getLastFeedMessage,
  useConnectionStore,
} from '../store/useConnectionStore'
import {
  isDocumentVisible,
  onVisibilityChange,
} from '../store/uiFrameScheduler'
import { numericFont } from '../fonts'
import { useMessages } from '../i18n'

/** Past this, the feed is up but has stopped saying anything. */
const STALE_AFTER_MS = 10_000

/**
 * On a trading screen, whether the numbers are current is part of the data. The
 * socket reconnects quietly, so without this the page can sit on stale prices
 * that look exactly like live ones.
 *
 * The dot is deliberately not red or green: those two mean price direction
 * everywhere else on the page.
 */
export default function FeedStatus() {
  const { pathname } = useLocation()
  const source: FeedSource = pathname === '/binance' ? 'binance' : 'okx'
  const status = useConnectionStore((state) => state.statuses[source])
  /** Zero while healthy, or rounded stale seconds once past `STALE_AFTER_MS`. */
  const [staleSeconds, setStaleSeconds] = useState(0)
  const t = useMessages()

  useEffect(() => {
    if (status !== 'live') {
      setStaleSeconds(0)
      return
    }
    let interval: ReturnType<typeof setInterval> | null = null

    const tick = () => {
      const last = getLastFeedMessage(source)
      const elapsed = last ? Date.now() - last : 0
      // Holding 0 while healthy avoids a React state change and re-render
      // every second when the feed is live and the label stays identical.
      const next = elapsed > STALE_AFTER_MS ? Math.round(elapsed / 1000) : 0
      setStaleSeconds(next)
    }
    const start = () => {
      if (interval !== null) return
      tick()
      interval = setInterval(tick, 1000)
    }
    const stop = () => {
      if (interval !== null) {
        clearInterval(interval)
        interval = null
      }
    }

    if (isDocumentVisible()) start()
    const unsubscribe = onVisibilityChange((visible) => {
      if (visible) start()
      else stop()
    })

    return () => {
      unsubscribe()
      stop()
    }
  }, [source, status])

  // Nothing is subscribed on this page, so there is nothing to report.
  if (status === 'idle') return null

  const stale = status === 'live' && staleSeconds > 0
  const healthy = status === 'live' && !stale

  const label = {
    connecting: t.feed.connecting,
    reconnecting: t.feed.reconnecting,
    live: stale ? t.feed.stale(staleSeconds) : t.feed.live,
  }[status]

  return (
    <Tooltip title={healthy ? t.feed.healthyTitle : t.feed.staleTitle} arrow>
      <Stack
        direction="row"
        role="status"
        aria-live="polite"
        sx={{
          alignItems: 'center',
          gap: 0.75,
        }}
      >
        <Box
          sx={{
            width: 7,
            height: 7,
            borderRadius: '50%',
            backgroundColor: healthy ? 'primary.main' : 'secondary.main',
          }}
        />
        <Typography
          sx={[
            {
              fontSize: 13,
              color: 'text.secondary',
            },
            stale && numericFont,
          ]}
        >
          {label}
        </Typography>
      </Stack>
    </Tooltip>
  )
}
