import {
  Box,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { useTheme } from '@mui/material/styles'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import CloseIcon from '@mui/icons-material/Close'
import QueryStatsIcon from '@mui/icons-material/QueryStats'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import { useCallback, useEffect, useMemo, useState } from 'react'

import { fetchOkxAllOpenInterest, fetchOkxAllTickers } from '../apis'
import { isAbortError } from '../apis/util'
import { numericFont } from '../fonts'
import { useMessages } from '../i18n'
import type { Messages } from '../i18n/en'
import { okxTickerActions } from '../okx/okxTickerActions'
import {
  getMarketLiquidationSnapshot,
  subscribeMarketRadar,
} from '../store/okxMarketRadar'
import { openOkxDetail } from '../store/useOkxDetailStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import type { OkxOpenInterest, OkxTicker } from '../types/okx'
import { compactNumberFormatter } from '../utils'
import { formatDateTime } from '../utils/dateFormat'
import {
  buildMarketRadarCandidates,
  filterRadarCandidates,
  type RadarCategory,
} from '../utils/marketRadar'

import SegmentedToggle, { type SegmentedOption } from './SegmentedToggle'
import SymbolAvatar from './SymbolAvatar'

const AUTO_REFRESH_MS = 30_000

const categoryOptions = (t: Messages): SegmentedOption<RadarCategory>[] => [
  { value: 'all', label: t.radar.tabAll },
  { value: 'liquidation', label: t.radar.tabLiquidation },
  { value: 'extreme', label: t.radar.tabExtreme },
  { value: 'mover', label: t.radar.tabMover },
]

export default function OkxMarketRadarDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))
  const t = useMessages()
  const instIds = useWatchlistStore((state) => state.instIds)
  const setInstIds = useWatchlistStore((state) => state.setInstIds)

  const [category, setCategory] = useState<RadarCategory>('all')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [tickers, setTickers] = useState<OkxTicker[]>([])
  const [openInterests, setOpenInterests] = useState<OkxOpenInterest[]>([])
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)
  const [liqTick, setLiqTick] = useState(0)
  const [addedIds, setAddedIds] = useState<Set<string>>(() => new Set())

  const watchedSet = useMemo(() => new Set(instIds), [instIds])

  const loadSnapshot = useCallback(async (signal?: AbortSignal) => {
    setLoading(true)
    setFailed(false)
    try {
      const [nextTickers, nextOi] = await Promise.all([
        fetchOkxAllTickers({ signal }),
        fetchOkxAllOpenInterest({ signal }),
      ])
      if (signal?.aborted) return
      setTickers(Array.isArray(nextTickers) ? nextTickers : [])
      setOpenInterests(Array.isArray(nextOi) ? nextOi : [])
      setUpdatedAt(Date.now())
    } catch (error) {
      if (!isAbortError(error)) {
        setFailed(true)
      }
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setAddedIds(new Set())
    const controller = new AbortController()
    void loadSnapshot(controller.signal)

    const timer = setInterval(() => {
      void loadSnapshot(controller.signal)
    }, AUTO_REFRESH_MS)
    const unsubscribeLiq = subscribeMarketRadar(() => {
      setLiqTick((prev) => prev + 1)
    })

    return () => {
      controller.abort()
      clearInterval(timer)
      unsubscribeLiq()
    }
  }, [open, loadSnapshot])

  const allCandidates = useMemo(() => {
    // Include symbols added during this dialog session so rows don't vanish
    // under the user's cursor right after clicking "+".
    const excludeSet = new Set<string>()
    for (const id of watchedSet) {
      if (!addedIds.has(id)) excludeSet.add(id)
    }
    const liquidations = getMarketLiquidationSnapshot()
    return buildMarketRadarCandidates({
      tickers,
      openInterests,
      liquidations,
      watchedInstIds: excludeSet,
    })
    // `liqTick` intentionally triggers recomputation as live liquidations arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tickers, openInterests, watchedSet, addedIds, liqTick])

  const visibleCandidates = useMemo(
    () => filterRadarCandidates(allCandidates, category, query),
    [allCandidates, category, query],
  )

  const handleAdd = useCallback(
    (instId: string) => {
      const current = useWatchlistStore.getState().instIds
      if (!current.includes(instId)) {
        void okxTickerActions.add(instId)
        setInstIds([...current, instId])
      }
      setAddedIds((prev) => new Set(prev).add(instId))
    },
    [setInstIds],
  )

  const handleOpenDetail = useCallback(
    (instId: string) => {
      onClose()
      openOkxDetail(instId)
    },
    [onClose],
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
            ...(fullScreen
              ? {
                  margin: 0,
                  width: '100vw',
                  maxWidth: '100vw',
                  height: '100dvh',
                  maxHeight: '100dvh',
                  borderRadius: 0,
                  border: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                }
              : {
                  border: `1px solid ${theme.vars.palette.surface.border}`,
                  maxHeight: '82vh',
                  display: 'flex',
                  flexDirection: 'column',
                }),
          },
        },
      }}
    >
      <DialogTitle
        sx={{
          px: { xs: 2, sm: 3 },
          pt: fullScreen ? 'max(20px, env(safe-area-inset-top, 0px))' : 2.5,
          pb: 1.5,
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1.5,
          flexShrink: 0,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1 }}>
            <Typography sx={{ fontSize: 17, fontWeight: 600 }}>
              {t.radar.title}
            </Typography>
            {updatedAt && (
              <Typography
                sx={{
                  fontSize: 11,
                  color: 'text.secondary',
                  ...numericFont,
                }}
              >
                {formatDateTime(updatedAt, 'HH:mm:ss')}
              </Typography>
            )}
          </Stack>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>
            {t.radar.subtitle}
          </Typography>
        </Box>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
          <Tooltip title={t.radar.refresh} arrow>
            <span>
              <IconButton
                size="small"
                aria-label={t.radar.refresh}
                disabled={loading}
                onClick={() => void loadSnapshot()}
                sx={{ color: 'text.secondary' }}
              >
                <RefreshRoundedIcon sx={{ fontSize: 19 }} />
              </IconButton>
            </span>
          </Tooltip>
          <IconButton
            size="small"
            aria-label={t.common.close}
            onClick={onClose}
            sx={{ color: 'text.secondary' }}
          >
            <CloseIcon sx={{ fontSize: 19 }} />
          </IconButton>
        </Stack>
      </DialogTitle>

      <Box
        sx={{
          px: { xs: 2, sm: 3 },
          pb: 1.5,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.25,
          flexShrink: 0,
        }}
      >
        <SegmentedToggle
          label={t.radar.filterLabel}
          value={category}
          options={categoryOptions(t)}
          onChange={setCategory}
        />

        <TextField
          size="small"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.radar.searchPlaceholder}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon
                    sx={{ fontSize: 16, color: 'text.secondary' }}
                  />
                </InputAdornment>
              ),
            },
          }}
          sx={(th) => ({
            width: { xs: '100%', sm: 200 },
            '& .MuiOutlinedInput-root': {
              borderRadius: '10px',
              fontSize: 13,
            },
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: th.vars.palette.divider,
            },
          })}
        />
      </Box>

      <DialogContent
        dividers
        sx={{
          px: { xs: 2, sm: 3 },
          py: 1.5,
          flex: '1 1 auto',
          minHeight: 240,
          overflowY: 'auto',
          pb: fullScreen ? 'max(24px, env(safe-area-inset-bottom, 0px))' : 2,
        }}
      >
        {loading && !tickers.length ? (
          <Stack sx={{ alignItems: 'center', py: 8 }}>
            <CircularProgress size={26} />
          </Stack>
        ) : failed && !tickers.length ? (
          <Typography
            sx={{
              fontSize: 13,
              color: 'text.secondary',
              py: 6,
              textAlign: 'center',
            }}
          >
            {t.radar.failed}
          </Typography>
        ) : visibleCandidates.length === 0 ? (
          <Typography
            sx={{
              fontSize: 13,
              color: 'text.secondary',
              py: 6,
              textAlign: 'center',
            }}
          >
            {t.radar.empty}
          </Typography>
        ) : (
          <Stack sx={{ gap: 0.75 }}>
            {visibleCandidates.map((item) => {
              const isAdded = watchedSet.has(item.instId)
              const up = item.percent24h >= 0
              return (
                <Stack
                  key={item.instId}
                  direction="row"
                  sx={(th) => ({
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                    px: 1.5,
                    py: 1,
                    borderRadius: '10px',
                    border: `1px solid ${th.vars.palette.surface.border}`,
                    backgroundColor: 'background.paper',
                    transition: 'background-color 120ms ease',
                    '&:hover': {
                      backgroundColor: th.vars.palette.surface.subtle,
                    },
                  })}
                >
                  <Stack
                    direction="row"
                    sx={{
                      alignItems: 'center',
                      gap: 1.25,
                      minWidth: 0,
                      flex: 1,
                    }}
                  >
                    <SymbolAvatar instId={item.instId} size={24} />
                    <Box sx={{ minWidth: 0 }}>
                      <Stack
                        direction="row"
                        sx={{
                          alignItems: 'center',
                          gap: 0.75,
                          flexWrap: 'wrap',
                        }}
                      >
                        <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
                          {item.symbol}
                        </Typography>
                        {item.liqSharePct !== null &&
                          item.liqLongs !== null && (
                            <Box
                              component="span"
                              sx={{
                                px: 0.75,
                                py: 0.125,
                                borderRadius: '5px',
                                fontSize: 11,
                                fontWeight: 600,
                                color: 'signal.main',
                                backgroundColor: 'signal.surface',
                                ...numericFont,
                              }}
                            >
                              {t.radar.tagLiquidation(
                                `${item.liqSharePct.toFixed(2)}%`,
                                item.liqLongs,
                              )}
                            </Box>
                          )}
                        {item.nearExtreme !== null && (
                          <Box
                            component="span"
                            sx={{
                              px: 0.75,
                              py: 0.125,
                              borderRadius: '5px',
                              fontSize: 11,
                              fontWeight: 500,
                              color:
                                item.nearExtreme === 'high'
                                  ? 'market.up'
                                  : 'market.down',
                              backgroundColor: 'surface.subtle',
                            }}
                          >
                            {t.radar.tagExtreme(item.nearExtreme === 'high')}
                          </Box>
                        )}
                      </Stack>
                      <Typography
                        sx={{
                          fontSize: 11,
                          color: 'text.secondary',
                          mt: 0.125,
                          ...numericFont,
                        }}
                      >
                        {t.radar.metaLine(
                          `$${compactNumberFormatter(item.quoteVol24h)}`,
                          `${item.range24hPct.toFixed(1)}%`,
                          item.liqUsd
                            ? `$${compactNumberFormatter(item.liqUsd)}`
                            : undefined,
                        )}
                      </Typography>
                    </Box>
                  </Stack>

                  <Stack
                    direction="row"
                    sx={{
                      alignItems: 'center',
                      gap: { xs: 1, sm: 2 },
                      flexShrink: 0,
                    }}
                  >
                    <Stack sx={{ alignItems: 'flex-end' }}>
                      <Typography
                        sx={{
                          fontSize: 13,
                          fontWeight: 600,
                          ...numericFont,
                        }}
                      >
                        {item.lastText}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: up ? 'market.up' : 'market.down',
                          ...numericFont,
                        }}
                      >
                        {up ? '+' : ''}
                        {item.percent24h.toFixed(2)}%
                      </Typography>
                    </Stack>

                    <Stack
                      direction="row"
                      sx={{ alignItems: 'center', gap: 0.25 }}
                    >
                      <Tooltip title={t.card.openCharts} arrow>
                        <IconButton
                          size="small"
                          aria-label={t.card.openCharts}
                          onClick={() => handleOpenDetail(item.instId)}
                          sx={{ color: 'text.secondary' }}
                        >
                          <QueryStatsIcon sx={{ fontSize: 19 }} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip
                        title={isAdded ? t.radar.added : t.radar.addToWatchlist}
                        arrow
                      >
                        <span>
                          <IconButton
                            size="small"
                            aria-label={
                              isAdded ? t.radar.added : t.radar.addToWatchlist
                            }
                            disabled={isAdded}
                            onClick={() => handleAdd(item.instId)}
                            sx={{
                              color: isAdded ? 'market.up' : 'text.secondary',
                              '&.Mui-disabled': {
                                color: 'market.up',
                              },
                            }}
                          >
                            {isAdded ? (
                              <CheckRoundedIcon sx={{ fontSize: 19 }} />
                            ) : (
                              <AddRoundedIcon sx={{ fontSize: 19 }} />
                            )}
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Stack>
                  </Stack>
                </Stack>
              )
            })}
          </Stack>
        )}
      </DialogContent>
    </Dialog>
  )
}
