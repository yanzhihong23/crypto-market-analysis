import {
  Box,
  ButtonBase,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import AddAlertOutlinedIcon from '@mui/icons-material/AddAlertOutlined'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import CloseIcon from '@mui/icons-material/Close'
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined'
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined'
import NotificationsOffOutlinedIcon from '@mui/icons-material/NotificationsOffOutlined'
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'

import useOkxSignals from '../hooks/useOkxSignals'
import useOkxTicker from '../hooks/useOkxTicker'
import useOkxUnwatchedSnapshot, {
  type OkxUnwatchedSnapshot,
} from '../hooks/useOkxUnwatchedSnapshot'
import { okxTickerActions } from '../okx/okxTickerActions'
import {
  getOkxPercentSnapshot,
  getOkxTickerSnapshot,
  subscribeOkxTicker,
} from '../store/okxRealtimeTicker'
import { getOkxSignalScore } from '../store/okxSignalActivity'
import {
  getJournalSamplesByInstId,
  subscribeJournal,
} from '../store/signalJournalDb'
import {
  useAlertStore,
  usePriceRulesForInstId,
  useSymbolAlertMode,
} from '../store/useAlertStore'
import {
  openOkxPriceAlert,
  useOkxDetailStore,
} from '../store/useOkxDetailStore'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { SortBy } from '../types/okx'
import {
  buildKeyLevelLines,
  snapSignalsToPriceSeries,
  syncByTime,
} from '../utils/detailChartHelpers'
import { collectBackdrop } from '../utils/backdrop'
import type { SignalSample } from '../utils/signalAnalytics'
import {
  adjacentInstIds,
  buildWatchlistSections,
} from '../utils/watchlistOrder'
import useOkxTickerDetail, {
  DETAIL_TOOLTIP_FORMAT,
  DetailWindow,
  FUNDING_TICK_FORMAT,
} from '../hooks/useOkxTickerDetail'
import { formatDateTime } from '../utils/dateFormat'
import { compactNumberFormatter, formatNumber } from '../utils'
import { numericFont } from '../fonts'
import { useMessages } from '../i18n'
import type { Messages } from '../i18n/en'

import { ObservationSettings } from './ObservationPanel'
import SegmentedToggle, { SegmentedOption } from './SegmentedToggle'
import OkxMarketMetrics, {
  type MarketMetricsFallback,
} from './OkxMarketMetrics'
import OkxTickerSwitcher from './OkxTickerSwitcher'
import TimeframeGrid from './TimeframeGrid'
import OkxBackdropPanel from './okx-detail/OkxBackdropPanel'
import OkxDetailChartSection from './okx-detail/OkxDetailChartSection'
import OkxOrderBookPanel from './okx-detail/OkxOrderBookPanel'
import OkxTakerFlowChart from './okx-detail/OkxTakerFlowChart'

const windowOptions = (t: Messages): SegmentedOption<DetailWindow>[] => [
  { value: DetailWindow.DAY, label: t.detail.window24h },
  { value: DetailWindow.THREE_DAYS, label: t.detail.window3d },
  { value: DetailWindow.MONTH, label: t.detail.window30d },
]

// Module-level formatters keep stable references across renders so Recharts
// `<YAxis width="auto">` never triggers synchronous `getBBox()` reflows.
const formatTooltipTime = (value: number) =>
  formatDateTime(value, DETAIL_TOOLTIP_FORMAT)
const formatPriceY = (value: number) => formatNumber(value, 6)
const formatRatioY = (value: number) => value.toFixed(2)
const formatCompactY = (value: number) => compactNumberFormatter(value)
const formatFundingX = (value: number) =>
  formatDateTime(value, FUNDING_TICK_FORMAT)
const formatFundingY = (value: number) => value.toFixed(1)
const formatFundingTooltip = (value: number) =>
  `${value > 0 ? '+' : ''}${value.toFixed(2)}‱`

/**
 * Subscribes only to the slowly changing 24h extremes + session open of a
 * symbol, ignoring routine 150ms `last` price ticks so the chart tree stays
 * completely idle while the user inspects tooltips.
 */
function useOkxTickerBounds(instId: string) {
  const subscribe = useCallback(
    (listener: () => void) => subscribeOkxTicker(instId, listener),
    [instId],
  )
  const getSnapshot = useCallback(() => {
    const t = getOkxTickerSnapshot(instId)
    if (!t) return ''
    return `${t.high24h}|${t.low24h}|${t.open}`
  }, [instId])

  const key = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  return useMemo(() => {
    if (!key) return { high24h: 0, low24h: 0, open: 0 }
    const [h, l, o] = key.split('|')
    return { high24h: Number(h), low24h: Number(l), open: Number(o) }
  }, [key])
}

/**
 * Isolated live price readout for the dialog header so 150ms WebSocket price
 * updates only repaint this single row instead of all five Recharts SVGs.
 */
const DetailLivePrice = memo(function DetailLivePrice({
  instId,
  fallback,
}: {
  instId: string
  fallback?: OkxUnwatchedSnapshot | null
}) {
  const ticker = useOkxTicker(instId)
  const active =
    ticker.last !== ''
      ? ticker
      : fallback && fallback.last !== ''
        ? fallback
        : null
  if (!active) return null

  return (
    <>
      <Box
        sx={{
          order: 2,
          alignSelf: 'center',
          flexShrink: 0,
          width: '1px',
          height: 28,
          backgroundColor: 'surface.border',
        }}
      />
      <Stack
        direction="row"
        sx={{
          order: 2,
          alignItems: 'baseline',
          gap: { xs: 0.75, sm: 1 },
          minWidth: 0,
          flexShrink: 1,
        }}
      >
        <Typography
          noWrap
          sx={{
            fontSize: { xs: 18, sm: 22 },
            fontWeight: 600,
            color: active.isUp ? 'market.up' : 'market.down',
            ...numericFont,
          }}
        >
          {active.last}
        </Typography>

        <Typography
          sx={{
            fontSize: { xs: 12, sm: 13 },
            color: active.color,
            flexShrink: 0,
            ...numericFont,
          }}
        >
          {+active.percent > 0 ? '+' : ''}
          {active.percent}%
        </Typography>

        <Typography
          sx={{
            display: { xs: 'none', sm: 'block' },
            fontSize: 12,
            color: active.color,
            flexShrink: 0,
            ...numericFont,
          }}
        >
          ({active.dif})
        </Typography>
      </Stack>
    </>
  )
})

/** Isolated metrics + signals subscription so live ticks never bubble into charts. */
const DetailMetricsStrip = memo(function DetailMetricsStrip({
  instId,
  fallback,
}: {
  instId: string
  fallback?: MarketMetricsFallback | null
}) {
  const { signals } = useOkxSignals(instId)
  return (
    <OkxMarketMetrics
      instId={instId}
      signals={signals}
      variant="labeled"
      fallback={fallback}
    />
  )
})

/**
 * The card is a glance; this is the look that follows it. Every reading the
 * card compresses to a single number — the price, the crowd's positioning, what
 * it is paying, how much of it is open — is here as the series it came from.
 *
 * Price, positioning and open interest run over the chosen window and share a
 * cursor, so a move in one can be read against the others at the same moment.
 * Funding answers to the exchange's settlement schedule instead, so it sits
 * last, below the three the window governs and out of their company.
 */
export default function OkxTickerDetail({
  instId,
  open,
  onSelectInstId,
  onClose,
}: {
  instId: string
  open: boolean
  onSelectInstId?: (nextInstId: string) => void
  onClose: () => void
}) {
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const [detailWindow, setDetailWindow] = useState(DetailWindow.DAY)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [showSignals, setShowSignals] = useState(true)
  const [showLevels, setShowLevels] = useState(false)
  const [journalSamples, setJournalSamples] = useState<SignalSample[]>([])
  const bounds = useOkxTickerBounds(instId)
  const dailyStats = useOkxMarketStore((state) => state.dailyStats[instId])
  const benchmarkDaily = useOkxMarketStore((state) => state.benchmarkDaily)
  // Nothing is fetched until the dialog is open, so a board of thirty cards
  // does not carry thirty sets of history it will never show.
  const detail = useOkxTickerDetail(instId, detailWindow, open)
  const priceRules = usePriceRulesForInstId(instId)
  const alertMode = useSymbolAlertMode(instId)
  const setSymbolAlertMode = useAlertStore((state) => state.setSymbolAlertMode)
  const removePriceRule = useAlertStore((state) => state.removePriceRule)
  const [alertModeAnchor, setAlertModeAnchor] = useState<HTMLElement | null>(
    null,
  )
  const priceAlertOpen = useOkxDetailStore(
    (state) => state.priceAlertInstId !== null,
  )
  const watchlistInstIds = useWatchlistStore((state) => state.instIds)
  const setInstIds = useWatchlistStore((state) => state.setInstIds)
  const pinnedInstIds = useWatchlistStore((state) => state.pinnedInstIds)
  const sortBy = useWatchlistStore((state) => state.sortBy)
  const groups = useWatchlistStore((state) => state.groups)
  const groupOrder = useWatchlistStore((state) => state.groupOrder)
  const symbolGroup = useWatchlistStore((state) => state.symbolGroup)
  const isWatched = watchlistInstIds.includes(instId)
  const unwatched = useOkxUnwatchedSnapshot(instId, open && !isWatched)
  const t = useMessages()
  // Per dialog: two of these open at once would otherwise hand each other a
  // cursor for a symbol the other is not showing.
  const windowSyncId = useId()

  // Snapshot the board's current section and sort order when the dialog opens
  // (or when watchlist/sort/grouping changes) rather than subscribing to every
  // live tick, so stepping through tickers stays predictable mid-browse.
  const watchlistSections = useMemo(() => {
    if (!open) return []
    const { volCcyQuote, ratio, fundingRate } = useOkxMarketStore.getState()
    const scoreOf = (id: string) => {
      if (sortBy === SortBy.VOLUME) return +(volCcyQuote[id] ?? 0)
      if (sortBy === SortBy.RATIO) return +(ratio[id]?.value ?? 0)
      if (sortBy === SortBy.FUNDING) {
        const val = Math.abs(Number(fundingRate[id]))
        return Number.isFinite(val) ? val : 0
      }
      if (sortBy === SortBy.SIGNALS) return getOkxSignalScore(id)
      if (sortBy === SortBy.GAINERS || sortBy === SortBy.LOSERS) {
        return getOkxPercentSnapshot(id)
      }
      return 0
    }
    return buildWatchlistSections({
      instIds: watchlistInstIds,
      pinnedInstIds,
      sortBy,
      groups,
      groupOrder,
      symbolGroup,
      scoreOf,
    })
  }, [
    open,
    watchlistInstIds,
    pinnedInstIds,
    sortBy,
    groups,
    groupOrder,
    symbolGroup,
  ])

  const pinnedSet = useMemo(() => new Set(pinnedInstIds), [pinnedInstIds])
  const flatWatchlistIds = useMemo(
    () => watchlistSections.flatMap((section) => section.instIds),
    [watchlistSections],
  )
  const { prev: prevInstId, next: nextInstId } = useMemo(
    () => adjacentInstIds(flatWatchlistIds, instId),
    [flatWatchlistIds, instId],
  )

  useEffect(() => {
    if (
      !open ||
      pickerOpen ||
      priceAlertOpen ||
      !onSelectInstId ||
      !prevInstId ||
      !nextInstId
    ) {
      return
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      ) {
        return
      }
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        onSelectInstId(prevInstId)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        onSelectInstId(nextInstId)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, pickerOpen, priceAlertOpen, onSelectInstId, prevInstId, nextInstId])

  useEffect(() => {
    if (!open) return
    let active = true
    const windowMs =
      detailWindow === DetailWindow.DAY
        ? 24 * 60 * 60 * 1000
        : detailWindow === DetailWindow.THREE_DAYS
          ? 3 * 24 * 60 * 60 * 1000
          : 30 * 24 * 60 * 60 * 1000
    const load = () => {
      void getJournalSamplesByInstId(instId, Date.now() - windowMs).then(
        (items) => {
          if (active) setJournalSamples(items)
        },
      )
    }
    load()
    const unsubscribe = subscribeJournal(load)
    return () => {
      active = false
      unsubscribe()
    }
  }, [open, instId, detailWindow])

  const alertLines = useMemo(
    () =>
      priceRules.map((rule) => ({
        y: rule.price,
        label: t.priceAlert.ruleShort(
          rule.direction === 'above',
          formatNumber(rule.price, 8),
        ),
      })),
    [priceRules, t],
  )

  const levelLines = useMemo(
    () =>
      buildKeyLevelLines({
        daily: dailyStats ?? unwatched?.dailyStats,
        high24h: bounds.high24h || unwatched?.high24h,
        low24h: bounds.low24h || unwatched?.low24h,
        open: bounds.open || unwatched?.open,
        labels: {
          high30d: t.detail.levelHigh30d,
          low30d: t.detail.levelLow30d,
          high7d: t.detail.levelHigh7d,
          low7d: t.detail.levelLow7d,
          high24h: t.detail.levelHigh24h,
          low24h: t.detail.levelLow24h,
          open: t.detail.levelOpen,
        },
      }),
    [
      dailyStats,
      unwatched?.dailyStats,
      bounds.high24h,
      bounds.low24h,
      bounds.open,
      unwatched?.high24h,
      unwatched?.low24h,
      unwatched?.open,
      t.detail,
    ],
  )

  const metricsFallback = useMemo<MarketMetricsFallback | null>(() => {
    if (!unwatched) return null
    return {
      volCcyQuote: unwatched.volCcyQuote,
      ratio: unwatched.ratio,
      fundingRate: unwatched.fundingRate,
      fundingTime: unwatched.fundingTime,
      openInterest: unwatched.openInterest,
      openInterestOpen: unwatched.openInterestOpen,
      pricePercent: unwatched.percentNum,
    }
  }, [unwatched])

  const fallbackBackdrop = useMemo(() => {
    if (!unwatched?.dailyStats || !(unwatched.lastNum > 0)) return null
    return collectBackdrop(
      {
        last: unwatched.lastNum,
        daily: unwatched.dailyStats,
        benchmark: benchmarkDaily,
        boardExcess30d: null,
      },
      t,
    )
  }, [benchmarkDaily, t, unwatched])

  const handleAddToWatchlist = useCallback(() => {
    const current = useWatchlistStore.getState().instIds
    if (!current.includes(instId)) {
      void okxTickerActions.add(instId)
      setInstIds([...current, instId])
    }
  }, [instId, setInstIds])

  const signalMarkers = useMemo(
    () => snapSignalsToPriceSeries(journalSamples, detail.price),
    [journalSamples, detail.price],
  )

  const symbol = instId.split('-')[0]
  const neutral = theme.vars.palette.primary.main
  const windowOpts = useMemo(() => windowOptions(t), [t])
  const formatWindowTime = useCallback(
    (value: number) => formatDateTime(value, detail.tickFormat),
    [detail.tickFormat],
  )
  const formatVolumeTooltip = useCallback(
    (value: number) => `${compactNumberFormatter(value)} ${symbol}`,
    [symbol],
  )
  const formatOiTooltip = useCallback(
    (value: number) => `${formatNumber(value)} ${symbol}`,
    [symbol],
  )

  const priceHeaderAction = useMemo(
    () => (
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 0.75,
        }}
      >
        {signalMarkers.length > 0 && (
          <ButtonBase
            onClick={() => setShowSignals((prev) => !prev)}
            sx={(th) => ({
              px: 1,
              py: 0.375,
              borderRadius: '8px',
              fontSize: 11,
              fontWeight: 500,
              ...numericFont,
              color: showSignals
                ? th.vars.palette.signal.main
                : th.vars.palette.text.secondary,
              backgroundColor: showSignals
                ? th.vars.palette.signal.surface
                : th.vars.palette.surface.subtle,
              transition: 'background-color 120ms ease',
            })}
          >
            {t.detail.toggleSignals(signalMarkers.length)}
          </ButtonBase>
        )}
        {levelLines.length > 0 && (
          <ButtonBase
            onClick={() => setShowLevels((prev) => !prev)}
            sx={(th) => ({
              px: 1,
              py: 0.375,
              borderRadius: '8px',
              fontSize: 11,
              fontWeight: 500,
              color: showLevels
                ? th.vars.palette.text.primary
                : th.vars.palette.text.secondary,
              backgroundColor: showLevels
                ? th.vars.palette.action.selected
                : th.vars.palette.surface.subtle,
              transition: 'background-color 120ms ease',
            })}
          >
            {t.detail.toggleLevels}
          </ButtonBase>
        )}
        {!fullScreen && (
          <SegmentedToggle
            label={t.detail.window}
            value={detailWindow}
            options={windowOpts}
            onChange={setDetailWindow}
          />
        )}
      </Stack>
    ),
    [
      detailWindow,
      fullScreen,
      levelLines.length,
      showLevels,
      showSignals,
      signalMarkers.length,
      t.detail,
      windowOpts,
    ],
  )

  const ratioHeaderAction = useMemo(
    () =>
      detail.hasTopRatio ? (
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
            <Box
              sx={{
                width: 8,
                height: 2,
                borderRadius: 1,
                backgroundColor: neutral,
              }}
            />
            <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
              {t.detail.ratioLegendCrowd}
            </Typography>
          </Stack>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
            <Box
              sx={(th) => ({
                width: 8,
                height: 0,
                borderTop: `2px dashed ${th.vars.palette.signal.main}`,
              })}
            />
            <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
              {t.detail.ratioLegendTop}
            </Typography>
          </Stack>
        </Stack>
      ) : undefined,
    [
      detail.hasTopRatio,
      neutral,
      t.detail.ratioLegendCrowd,
      t.detail.ratioLegendTop,
    ],
  )

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="md"
      fullScreen={fullScreen}
      slotProps={{
        paper: {
          sx: {
            backgroundImage: 'none',
            // Desktop inset dialog keeps the surface border. Fullscreen must
            // not — a 1px frame on top of theme margin/maxWidth is what made
            // #156 still look like a floating card on a phone.
            ...(fullScreen
              ? {
                  // True viewport cover. Theme used to leave margin:16px and
                  // paperWidthMd maxWidth:680px even with fullScreen={true}.
                  margin: 0,
                  width: '100vw',
                  maxWidth: '100vw',
                  height: '100dvh',
                  maxHeight: '100dvh',
                  borderRadius: 0,
                  border: 'none',
                  // Header chrome stays put; only DialogContent scrolls.
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                }
              : {
                  border: `1px solid ${theme.vars.palette.surface.border}`,
                }),
          },
        },
      }}
    >
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          flexWrap: { xs: 'wrap', sm: 'nowrap' },
          columnGap: { xs: 1.25, sm: 2 },
          rowGap: { xs: 0.75, sm: 0 },
          px: { xs: 2, sm: 3 },
          pt: fullScreen ? 'max(20px, env(safe-area-inset-top, 0px))' : 2.5,
          pb: 1.5,
          flexShrink: 0,
          backgroundColor: 'background.paper',
        }}
      >
        <Box sx={{ order: 1, minWidth: 0, flexShrink: 0 }}>
          <OkxTickerSwitcher
            instId={instId}
            sections={watchlistSections}
            showSectionHeaders={groups.length > 0}
            pinnedSet={pinnedSet}
            fullScreen={fullScreen}
            pickerOpen={pickerOpen}
            onPickerOpenChange={setPickerOpen}
            onSelect={onSelectInstId}
          />
        </Box>

        <DetailLivePrice instId={instId} fallback={unwatched} />

        {/* On mobile, secondary actions sit on a full-width second row aligned
            with the card edges below: prev/next symbol steppers on the left,
            alert & watchlist controls on the right. */}
        <Stack
          direction="row"
          sx={{
            order: { xs: 4, sm: 3 },
            width: { xs: '100%', sm: 'auto' },
            ml: { xs: 0, sm: 'auto' },
            pt: { xs: 1, sm: 0 },
            mt: { xs: 0.25, sm: 0 },
            borderTop: { xs: '1px solid', sm: 'none' },
            borderColor: { xs: 'surface.border', sm: 'transparent' },
            alignItems: 'center',
            justifyContent: { xs: 'space-between', sm: 'flex-end' },
            gap: { xs: 1, sm: 0.5 },
            flexShrink: 0,
          }}
        >
          {onSelectInstId && prevInstId && nextInstId ? (
            <Stack
              direction="row"
              sx={{
                alignItems: 'center',
                gap: { xs: 0.75, sm: 0.25 },
                minWidth: 0,
              }}
            >
              {fullScreen ? (
                <>
                  <ButtonBase
                    aria-label={t.detail.prevTicker(prevInstId.split('-')[0])}
                    onClick={() => onSelectInstId(prevInstId)}
                    sx={(th) => ({
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.25,
                      pl: 0.5,
                      pr: 1,
                      py: 0.5,
                      borderRadius: '8px',
                      fontSize: 12,
                      fontWeight: 500,
                      color: 'text.secondary',
                      backgroundColor: th.vars.palette.surface.subtle,
                      '&:active': {
                        backgroundColor: th.vars.palette.action.hover,
                      },
                    })}
                  >
                    <ChevronLeftRoundedIcon sx={{ fontSize: 17 }} />
                    <Box component="span" sx={numericFont}>
                      {prevInstId.split('-')[0]}
                    </Box>
                  </ButtonBase>
                  <ButtonBase
                    aria-label={t.detail.nextTicker(nextInstId.split('-')[0])}
                    onClick={() => onSelectInstId(nextInstId)}
                    sx={(th) => ({
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 0.25,
                      pl: 1,
                      pr: 0.5,
                      py: 0.5,
                      borderRadius: '8px',
                      fontSize: 12,
                      fontWeight: 500,
                      color: 'text.secondary',
                      backgroundColor: th.vars.palette.surface.subtle,
                      '&:active': {
                        backgroundColor: th.vars.palette.action.hover,
                      },
                    })}
                  >
                    <Box component="span" sx={numericFont}>
                      {nextInstId.split('-')[0]}
                    </Box>
                    <ChevronRightRoundedIcon sx={{ fontSize: 17 }} />
                  </ButtonBase>
                </>
              ) : (
                <>
                  <Tooltip
                    title={t.detail.prevTicker(prevInstId.split('-')[0])}
                    arrow
                  >
                    <IconButton
                      size="small"
                      aria-label={t.detail.prevTicker(prevInstId.split('-')[0])}
                      onClick={() => onSelectInstId(prevInstId)}
                      sx={{ color: 'text.secondary' }}
                    >
                      <ChevronLeftRoundedIcon sx={{ fontSize: 20 }} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip
                    title={t.detail.nextTicker(nextInstId.split('-')[0])}
                    arrow
                  >
                    <IconButton
                      size="small"
                      aria-label={t.detail.nextTicker(nextInstId.split('-')[0])}
                      onClick={() => onSelectInstId(nextInstId)}
                      sx={{ color: 'text.secondary' }}
                    >
                      <ChevronRightRoundedIcon sx={{ fontSize: 20 }} />
                    </IconButton>
                  </Tooltip>
                  <Box
                    aria-hidden
                    sx={{
                      width: '1px',
                      height: 18,
                      mx: 0.5,
                      backgroundColor: 'surface.border',
                    }}
                  />
                </>
              )}
            </Stack>
          ) : (
            <Box sx={{ display: { xs: 'block', sm: 'none' } }} />
          )}

          <Stack
            direction="row"
            sx={{ alignItems: 'center', gap: { xs: 0.75, sm: 0.5 } }}
          >
            {!isWatched && (
              <Tooltip title={t.radar.addToWatchlist} arrow>
                <IconButton
                  size={fullScreen ? 'small' : 'medium'}
                  aria-label={t.radar.addToWatchlist}
                  onClick={handleAddToWatchlist}
                  sx={(th) => ({
                    color: 'primary.main',
                    ...(fullScreen && {
                      borderRadius: '8px',
                      backgroundColor: th.vars.palette.surface.subtle,
                    }),
                  })}
                >
                  <AddRoundedIcon sx={{ fontSize: fullScreen ? 19 : 21 }} />
                </IconButton>
              </Tooltip>
            )}
            <Tooltip title={t.card.alertMode} arrow>
              <IconButton
                size={fullScreen ? 'small' : 'medium'}
                aria-label={t.card.alertMode}
                onClick={(event) => setAlertModeAnchor(event.currentTarget)}
                sx={(th) => ({
                  color:
                    alertMode === 'muted'
                      ? 'text.disabled'
                      : alertMode === 'high-only'
                        ? 'signal.main'
                        : 'text.secondary',
                  ...(fullScreen && {
                    borderRadius: '8px',
                    backgroundColor:
                      alertMode === 'high-only'
                        ? th.vars.palette.signal.surface
                        : th.vars.palette.surface.subtle,
                  }),
                })}
              >
                {alertMode === 'muted' ? (
                  <NotificationsOffOutlinedIcon
                    sx={{ fontSize: fullScreen ? 18 : 20 }}
                  />
                ) : (
                  <NotificationsNoneOutlinedIcon
                    sx={{ fontSize: fullScreen ? 18 : 20 }}
                  />
                )}
              </IconButton>
            </Tooltip>
            <Menu
              anchorEl={alertModeAnchor}
              open={Boolean(alertModeAnchor)}
              onClose={() => setAlertModeAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
              transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              slotProps={{
                paper: {
                  sx: (th) => ({
                    minWidth: 168,
                    borderRadius: '12px',
                    border: `1px solid ${th.vars.palette.surface.border}`,
                    backgroundImage: 'none',
                    boxShadow: th.vars.palette.surface.shadow,
                  }),
                },
              }}
            >
              {(
                [
                  { mode: 'default', label: t.card.alertModeDefault },
                  { mode: 'high-only', label: t.card.alertModeHighOnly },
                  { mode: 'muted', label: t.card.alertModeMuted },
                ] as const
              ).map((option) => {
                const selected = option.mode === alertMode
                return (
                  <MenuItem
                    key={option.mode}
                    dense
                    selected={selected}
                    onClick={() => {
                      setSymbolAlertMode(instId, option.mode)
                      setAlertModeAnchor(null)
                    }}
                    sx={{
                      justifyContent: 'space-between',
                      gap: 1.5,
                      fontWeight: selected ? 600 : 400,
                    }}
                  >
                    {option.label}
                    {selected && (
                      <CheckRoundedIcon
                        sx={{ fontSize: 16, color: 'primary.main' }}
                      />
                    )}
                  </MenuItem>
                )
              })}
            </Menu>
            <Tooltip title={t.priceAlert.action} arrow>
              <IconButton
                size={fullScreen ? 'small' : 'medium'}
                aria-label={t.priceAlert.action}
                onClick={() => openOkxPriceAlert(instId)}
                sx={(th) => ({
                  color: priceRules.length ? 'signal.main' : 'text.secondary',
                  ...(fullScreen && {
                    borderRadius: '8px',
                    backgroundColor: priceRules.length
                      ? th.vars.palette.signal.surface
                      : th.vars.palette.surface.subtle,
                  }),
                })}
              >
                {priceRules.length ? (
                  <NotificationsActiveOutlinedIcon
                    sx={{ fontSize: fullScreen ? 18 : 20 }}
                  />
                ) : (
                  <AddAlertOutlinedIcon
                    sx={{ fontSize: fullScreen ? 18 : 20 }}
                  />
                )}
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>

        <IconButton
          size={fullScreen ? 'small' : 'medium'}
          aria-label={t.common.close}
          onClick={onClose}
          sx={{
            order: { xs: 3, sm: 4 },
            ml: { xs: 'auto', sm: -1.5 },
            flexShrink: 0,
            color: 'text.secondary',
          }}
        >
          <CloseIcon />
        </IconButton>
      </Stack>

      <DialogContent
        sx={{
          px: { xs: 2, sm: 3 },
          pb: fullScreen ? 'max(24px, env(safe-area-inset-bottom, 0px))' : 3,
          pt: 0.5,
          ...(fullScreen && {
            flex: '1 1 auto',
            minHeight: 0,
            overflow: 'auto',
            WebkitOverflowScrolling: 'touch',
          }),
        }}
      >
        <Stack sx={{ gap: 2.5 }}>
          {/* Snapshot & diagnosis card: live labeled metrics on top, multi-
              timeframe ladder and medium-term backdrop side by side below.
              Kept above and independent of the chart window selector so
              switching between 24H / 3D / 30D never blanks out this panel. */}
          <Box
            sx={(th) => ({
              borderRadius: '12px',
              border: `1px solid ${th.vars.palette.surface.border}`,
              overflow: 'hidden',
            })}
          >
            <Box sx={{ px: 2, py: 1.5 }}>
              <DetailMetricsStrip instId={instId} fallback={metricsFallback} />
              <ObservationSettings key={instId} instId={instId} />
            </Box>

            <Divider />

            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              divider={
                <Divider
                  orientation={fullScreen ? 'horizontal' : 'vertical'}
                  flexItem
                />
              }
            >
              <Box sx={{ flex: '0 1 auto', minWidth: 0, p: 2 }}>
                <TimeframeGrid
                  instId={instId}
                  open={open}
                  fallbackBackdrop={fallbackBackdrop}
                />
              </Box>
              <Box sx={{ flex: '1 1 0', minWidth: 0, p: 2 }}>
                <OkxBackdropPanel
                  instId={instId}
                  fallbackBackdrop={fallbackBackdrop}
                />
              </Box>
            </Stack>

            <Divider />
            <OkxOrderBookPanel instId={instId} open={open} />

            {priceRules.length > 0 && (
              <>
                <Divider />
                <Stack
                  direction="row"
                  sx={{
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 0.75,
                    px: 2,
                    py: 1.25,
                  }}
                >
                  <Typography
                    sx={{ fontSize: 12, color: 'text.secondary', mr: 0.25 }}
                  >
                    {t.priceAlert.action}
                  </Typography>
                  {priceRules.map((rule) => {
                    const label = [
                      t.priceAlert.ruleShort(
                        rule.direction === 'above',
                        formatNumber(rule.price, 8),
                      ),
                      rule.note,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                    return (
                      <Chip
                        key={rule.id}
                        size="small"
                        label={label}
                        onDelete={() => removePriceRule(rule.id)}
                        sx={{
                          ...numericFont,
                          backgroundColor: 'signal.surface',
                          color: 'signal.main',
                          fontWeight: 600,
                          '& .MuiChip-deleteIcon': {
                            color: 'signal.main',
                            opacity: 0.7,
                            fontSize: 15,
                            '&:hover': { color: 'signal.main', opacity: 1 },
                          },
                        }}
                      />
                    )
                  })}
                </Stack>
              </>
            )}
          </Box>

          {fullScreen && (
            <SegmentedToggle
              label={t.detail.window}
              value={detailWindow}
              options={windowOpts}
              onChange={setDetailWindow}
            />
          )}

          {detail.loading && !detail.price.length ? (
            <Stack sx={{ gap: 1.5 }}>
              {!fullScreen && (
                <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                  <SegmentedToggle
                    label={t.detail.window}
                    value={detailWindow}
                    options={windowOpts}
                    onChange={setDetailWindow}
                  />
                </Stack>
              )}
              <Stack sx={{ alignItems: 'center', py: 8 }}>
                <CircularProgress size={28} />
              </Stack>
            </Stack>
          ) : detail.failed ? (
            <Stack sx={{ gap: 1.5 }}>
              {!fullScreen && (
                <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
                  <SegmentedToggle
                    label={t.detail.window}
                    value={detailWindow}
                    options={windowOpts}
                    onChange={setDetailWindow}
                  />
                </Stack>
              )}
              <Typography
                sx={{
                  fontSize: 13,
                  color: 'text.secondary',
                  py: 8,
                  textAlign: 'center',
                }}
              >
                {t.detail.failed}
              </Typography>
            </Stack>
          ) : (
            <Stack sx={{ gap: 2.5 }}>
              {/* Desktop keeps the window toggle inline on the right of the
                  first chart it governs; mobile places it above the heading so
                  it never wedges between the Price title and its chart. */}
              <OkxDetailChartSection
                title={t.detail.price}
                note={t.detail.priceNote}
                headerAction={priceHeaderAction}
                data={detail.price}
                failed={detail.failedSeries.price}
                levelLines={showLevels ? levelLines : undefined}
                alertLines={alertLines}
                signalMarkers={showSignals ? signalMarkers : undefined}
                height={220}
                syncId={windowSyncId}
                volumeKey="volume"
                xDataFormatter={formatWindowTime}
                xTooltipFormatter={formatTooltipTime}
                yDataFormatter={formatPriceY}
                volumeFormatter={formatVolumeTooltip}
              />
              <OkxTakerFlowChart
                title={t.detail.takerFlow}
                note={t.detail.takerFlowNote}
                symbol={symbol}
                data={detail.takerFlow}
                failed={detail.failedSeries.takerFlow}
                height={150}
                syncId={windowSyncId}
                syncMethod={syncByTime}
                xDataFormatter={formatWindowTime}
                xTooltipFormatter={formatTooltipTime}
              />
              {/* Everything below is a positioning reading, and none of them is
                  a price move, so none of them takes the price's red and green. */}
              <OkxDetailChartSection
                title={t.detail.ratio}
                note={t.detail.ratioNote}
                headerAction={ratioHeaderAction}
                data={detail.ratio}
                failed={detail.failedSeries.ratio}
                stroke={neutral}
                secondaryKey={detail.hasTopRatio ? 'secondary' : undefined}
                secondaryName={t.chart.topRatio}
                secondaryStroke={theme.vars.palette.signal.main}
                referenceY={1}
                height={150}
                syncId={windowSyncId}
                valueName={t.chart.ratio}
                xDataFormatter={formatWindowTime}
                xTooltipFormatter={formatTooltipTime}
                yDataFormatter={formatRatioY}
              />
              <OkxDetailChartSection
                title={t.detail.openInterest(symbol)}
                data={detail.openInterest}
                failed={detail.failedSeries.openInterest}
                stroke={neutral}
                height={150}
                syncId={windowSyncId}
                valueName={t.chart.openInterest}
                xDataFormatter={formatWindowTime}
                xTooltipFormatter={formatTooltipTime}
                yDataFormatter={formatCompactY}
                tooltipFormatter={formatOiTooltip}
              />
              {/* Last, and on its own: settlements are the exchange's schedule,
                  not the window, so this one covers a different stretch of time
                  from the three above and cannot share their cursor. */}
              <OkxDetailChartSection
                title={t.detail.funding}
                note={t.detail.fundingNote(detail.funding.length)}
                data={detail.funding}
                failed={detail.failedSeries.funding}
                stroke={neutral}
                referenceY={0}
                height={150}
                valueName={t.chart.funding}
                xDataFormatter={formatFundingX}
                yDataFormatter={formatFundingY}
                // Signed, like the rate on the card: which side is paying is
                // most of what a funding reading says, and around zero the sign
                // is the only thing that carries it.
                tooltipFormatter={formatFundingTooltip}
              />
            </Stack>
          )}
        </Stack>
      </DialogContent>
    </Dialog>
  )
}
