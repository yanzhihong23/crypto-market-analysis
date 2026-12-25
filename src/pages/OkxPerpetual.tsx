import { Box, Button, Stack, Typography } from '@mui/material'
import { Suspense, memo, useMemo } from 'react'

import { SortBy } from '../types/okx'
import {
  getOkxSignalActivity,
  getOkxSignalScore,
  useOkxSignalActivityRevision,
} from '../store/okxSignalActivity'
import { useAlertStore } from '../store/useAlertStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import {
  closeOkxDetail,
  closeOkxPriceAlert,
  openOkxDetail,
  useOkxDetailStore,
} from '../store/useOkxDetailStore'
import { useMessages } from '../i18n'
import { sortWatchlistInstIds } from '../utils/watchlistOrder'
import { lazyPage } from '../utils/lazyPage'
import OkxTickerCard from '../components/OkxTickerCard'
import AddTickerButton from '../components/AddTickerButton'
import OkxMarketToolbar from '../components/OkxMarketToolbar'
import EmptyWatchlist from '../components/EmptyWatchlist'
import useOkxTickerPercents from '../hooks/useOkxTickerPercents'
import { useTickerSortValues } from '../hooks/useTickerField'

/**
 * A stable empty list for the sorts that do not read the live percent, so the
 * subscription is not torn down and rebuilt on every render.
 */
const NO_INST_IDS: string[] = []

const OkxGroupedBoard = lazyPage(() => import('../components/OkxGroupedBoard'))
const OkxTickerDetail = lazyPage(() => import('../components/OkxTickerDetail'))
const OkxPriceAlertDialog = lazyPage(
  () => import('../components/OkxPriceAlertDialog'),
)

const OkxTickerGrid = memo(function OkxTickerGrid() {
  const sortBy = useWatchlistStore((state) => state.sortBy)
  const boardFilter = useWatchlistStore((state) => state.boardFilter)
  const setBoardFilter = useWatchlistStore((state) => state.setBoardFilter)
  const instIds = useWatchlistStore((state) => state.instIds)
  const pinnedInstIds = useWatchlistStore((state) => state.pinnedInstIds)
  const compact = useWatchlistStore((state) => state.compactCard)
  const hasGroups = useWatchlistStore((state) => state.groups.length > 0)
  const priceRules = useAlertStore((state) => state.priceRules)
  const t = useMessages()

  const needsSignals = sortBy === SortBy.SIGNALS || boardFilter === 'active'
  const signalRevision = useOkxSignalActivityRevision(needsSignals)
  const sortValues = useTickerSortValues(sortBy, instIds)
  const byChange = sortBy === SortBy.GAINERS || sortBy === SortBy.LOSERS
  const percentValues = useOkxTickerPercents(byChange ? instIds : NO_INST_IDS)

  const priceAlertInstSet = useMemo(() => {
    if (boardFilter !== 'alerts') return null
    return new Set(priceRules.map((rule) => rule.instId))
  }, [boardFilter, priceRules])

  const visibleInstIds = useMemo(() => {
    if (boardFilter === 'all') return instIds
    if (boardFilter === 'alerts') {
      return instIds.filter((id) => priceAlertInstSet?.has(id))
    }
    // `signalRevision` triggers recomputation when an instrument's signal state changes.
    void signalRevision
    return instIds.filter((id) => {
      const activity = getOkxSignalActivity(id)
      return Boolean(activity && activity.count > 0)
    })
  }, [boardFilter, instIds, priceAlertInstSet, signalRevision])

  const sortIndexByInstId = useMemo(() => {
    // Scored up front: the comparator used to call indexOf on every comparison,
    // which walked the whole watchlist to place each pair.
    void signalRevision
    const score = new Map<string, number>()
    instIds.forEach((instId, index) => {
      if (sortBy === SortBy.SIGNALS) {
        score.set(instId, getOkxSignalScore(instId))
      } else {
        score.set(
          instId,
          sortValues ? +(sortValues[index] ?? 0) : (percentValues[index] ?? 0),
        )
      }
    })

    const finalOrder = sortWatchlistInstIds(
      instIds,
      pinnedInstIds,
      sortBy,
      (id) => score.get(id) ?? 0,
    )

    const map = new Map<string, number>()
    finalOrder.forEach((id, index) => map.set(id, index))
    return map
  }, [
    instIds,
    percentValues,
    pinnedInstIds,
    signalRevision,
    sortBy,
    sortValues,
  ])

  if (!instIds.length && !hasGroups) {
    return <EmptyWatchlist />
  }

  if (boardFilter !== 'all' && visibleInstIds.length === 0) {
    return (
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
          {boardFilter === 'active'
            ? t.toolbar.filterEmptyActive
            : t.toolbar.filterEmptyAlerts}
        </Typography>
        <Button
          size="small"
          variant="outlined"
          onClick={() => setBoardFilter('all')}
        >
          {t.toolbar.filterReset}
        </Button>
      </Stack>
    )
  }

  // Zero custom groups: render the flat board with no section-header chrome
  // and without loading `@dnd-kit/core`.
  if (!hasGroups) {
    return (
      <Box
        sx={{
          display: 'grid',
          // Column count follows the available width instead of six hardcoded
          // breakpoints, which used to stretch cards past 400px on wide screens.
          //
          // The minimum in full mode is what the chip row needs to stay on one
          // line: four chips come to about 217px and the card spends 20px of
          // padding a side. Compact cards drop that row and tighten their
          // padding, so more columns fit across wide screens without squeezing
          // long prices.
          gridTemplateColumns: compact
            ? 'repeat(auto-fill, minmax(224px, 1fr))'
            : 'repeat(auto-fill, minmax(264px, 1fr))',
          gap: compact ? 1.5 : 2,
        }}
      >
        {visibleInstIds.map((instId) => (
          <Box
            key={instId}
            sx={{
              // Grid auto-placement follows order-modified document order, so
              // the cards can be re-sorted visually while their DOM order stays
              // fixed and the subscribed cards are never torn down and remounted.
              order: sortIndexByInstId.get(instId) ?? 0,
              minWidth: 0,
              height: '100%',
              contain: 'layout',
            }}
          >
            <OkxTickerCard instId={instId} />
          </Box>
        ))}
        {/* Ordered past every card so it holds the end of the grid. It used to be
            a floating button pinned to the corner of the viewport, which sat on
            top of the last row once the cards filled the page. */}
        {boardFilter === 'all' && (
          <Box sx={{ order: instIds.length, minWidth: 0, height: '100%' }}>
            <AddTickerButton compact={compact} />
          </Box>
        )}
      </Box>
    )
  }

  return (
    <Suspense fallback={null}>
      <OkxGroupedBoard
        instIds={visibleInstIds}
        compact={compact}
        filtering={boardFilter !== 'all'}
        sortIndexByInstId={sortIndexByInstId}
      />
    </Suspense>
  )
})

/**
 * One dialog for the whole board, mounted only while a symbol is open. Driven
 * by `useOkxDetailStore` so a card's chart button, an alert in the bell or
 * tape, and a desktop notification all land on the same dialog.
 *
 * Kept mounted across symbol switches (no `key={instId}`) so stepping between
 * tickers does not flash the dialog backdrop or reset the active chart window.
 * Live ticker & signal subscriptions stay isolated inside leaf components of
 * `OkxTickerDetail` so 150ms price ticks never re-render the five Recharts SVGs.
 */
function OkxDetailHost() {
  const instId = useOkxDetailStore((state) => state.instId)
  if (!instId) return null
  return (
    <Suspense fallback={null}>
      <OkxTickerDetail
        instId={instId}
        open
        onSelectInstId={openOkxDetail}
        onClose={closeOkxDetail}
      />
    </Suspense>
  )
}

function OkxPriceAlertHost() {
  const instId = useOkxDetailStore((state) => state.priceAlertInstId)
  if (!instId) return null
  return (
    <Suspense fallback={null}>
      <OkxPriceAlertDialog
        key={instId}
        instId={instId}
        open
        onClose={closeOkxPriceAlert}
      />
    </Suspense>
  )
}

export default function OkxPerpetual() {
  return (
    <Box>
      <OkxMarketToolbar />
      <OkxTickerGrid />
      <OkxDetailHost />
      <OkxPriceAlertHost />
    </Box>
  )
}
