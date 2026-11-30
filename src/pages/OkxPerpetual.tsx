import { Box } from '@mui/material'
import { Suspense, memo, useMemo } from 'react'

import { SortBy } from '../types/okx'
import { useWatchlistStore } from '../store/useWatchlistStore'
import {
  closeOkxDetail,
  closeOkxPriceAlert,
  openOkxDetail,
  useOkxDetailStore,
} from '../store/useOkxDetailStore'
import { sortWatchlistInstIds } from '../utils/watchlistOrder'
import { lazyPage } from '../utils/lazyPage'
import OkxTickerCard from '../components/OkxTickerCard'
import AddTickerButton from '../components/AddTickerButton'
import OkxMarketToolbar from '../components/OkxMarketToolbar'
import EmptyWatchlist from '../components/EmptyWatchlist'
import useOkxSignals from '../hooks/useOkxSignals'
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
  const instIds = useWatchlistStore((state) => state.instIds)
  const pinnedInstIds = useWatchlistStore((state) => state.pinnedInstIds)
  const compact = useWatchlistStore((state) => state.compactCard)
  const hasGroups = useWatchlistStore((state) => state.groups.length > 0)

  const sortValues = useTickerSortValues(sortBy, instIds)
  const byChange = sortBy === SortBy.GAINERS || sortBy === SortBy.LOSERS
  const percentValues = useOkxTickerPercents(byChange ? instIds : NO_INST_IDS)

  const sortIndexByInstId = useMemo(() => {
    // Scored up front: the comparator used to call indexOf on every comparison,
    // which walked the whole watchlist to place each pair.
    const score = new Map<string, number>()
    instIds.forEach((instId, index) => {
      score.set(
        instId,
        sortValues ? +(sortValues[index] ?? 0) : (percentValues[index] ?? 0),
      )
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
  }, [instIds, percentValues, pinnedInstIds, sortBy, sortValues])

  if (!instIds.length && !hasGroups) {
    return <EmptyWatchlist />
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
        {instIds.map((instId) => (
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
        <Box sx={{ order: instIds.length, minWidth: 0, height: '100%' }}>
          <AddTickerButton compact={compact} />
        </Box>
      </Box>
    )
  }

  return (
    <Suspense fallback={null}>
      <OkxGroupedBoard
        instIds={instIds}
        compact={compact}
        sortIndexByInstId={sortIndexByInstId}
      />
    </Suspense>
  )
})

function OkxDetailDialog({
  instId,
  onSelectInstId,
  onClose,
}: {
  instId: string
  onSelectInstId: (nextInstId: string) => void
  onClose: () => void
}) {
  const { signals } = useOkxSignals(instId)
  return (
    <Suspense fallback={null}>
      <OkxTickerDetail
        instId={instId}
        open
        onSelectInstId={onSelectInstId}
        onClose={onClose}
        signals={signals}
      />
    </Suspense>
  )
}

/**
 * One dialog for the whole board, mounted only while a symbol is open. Driven
 * by `useOkxDetailStore` so a card's chart button, an alert in the bell or
 * tape, and a desktop notification all land on the same dialog.
 *
 * Kept mounted across symbol switches (no `key={instId}`) so stepping between
 * tickers does not flash the dialog backdrop or reset the active chart window.
 */
function OkxDetailHost() {
  const instId = useOkxDetailStore((state) => state.instId)
  if (!instId) return null
  return (
    <OkxDetailDialog
      instId={instId}
      onSelectInstId={openOkxDetail}
      onClose={closeOkxDetail}
    />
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
