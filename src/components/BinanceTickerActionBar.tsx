import {
  Box,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import { memo } from 'react'

import { numericFont } from '../fonts'
import { useMessages } from '../i18n'
import type { Messages } from '../i18n/en'
import { useBinanceBreadth } from '../store/binanceRealtimeTicker'
import { useBinanceTickerStore } from '../store/useBinanceTickerStore'
import { type BinanceFilter, SortBy } from '../types/binance'

import SegmentedToggle, { type SegmentedOption } from './SegmentedToggle'

const sortOptions = (t: Messages): SegmentedOption<SortBy>[] => [
  { value: SortBy.VOLUME, label: t.binance.sortVolume },
  { value: SortBy.PERCENT, label: t.binance.sortChange },
  { value: SortBy.LOSERS, label: t.binance.sortLosers },
  { value: SortBy.RATIO, label: t.binance.sortRatio },
]

const filterOptions = (t: Messages): SegmentedOption<BinanceFilter>[] => [
  { value: 'all', label: t.binance.filterAll },
  { value: 'anomalous', label: t.binance.filterAnomalous },
]

const BinanceBoardBreadth = memo(function BinanceBoardBreadth() {
  const { up, down, total, median } = useBinanceBreadth()
  const t = useMessages()

  if (total === 0) return null

  const upShare = (up / total) * 100
  const downShare = (down / total) * 100
  const medianColor =
    median > 0 ? 'market.up' : median < 0 ? 'market.down' : 'text.secondary'
  const medianText = `${median > 0 ? '+' : ''}${median.toFixed(2)}%`

  return (
    <Tooltip title={t.binance.breadthHint(total)} arrow>
      <Stack
        direction="row"
        sx={{
          display: { xs: 'none', lg: 'flex' },
          alignItems: 'center',
          gap: 1,
          ml: 'auto',
          flexShrink: 0,
          userSelect: 'none',
        }}
      >
        <Box
          aria-hidden
          sx={{
            position: 'relative',
            width: 48,
            height: 4,
            borderRadius: '999px',
            backgroundColor: 'surface.subtle',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          {up > 0 && (
            <Box
              style={{ width: `${upShare}%` }}
              sx={{
                position: 'absolute',
                left: 0,
                top: 0,
                bottom: 0,
                backgroundColor: 'market.up',
              }}
            />
          )}
          {down > 0 && (
            <Box
              style={{ width: `${downShare}%` }}
              sx={{
                position: 'absolute',
                right: 0,
                top: 0,
                bottom: 0,
                backgroundColor: 'market.down',
              }}
            />
          )}
        </Box>

        <Stack
          direction="row"
          sx={{
            alignItems: 'baseline',
            gap: 0.5,
            fontSize: 13,
            ...numericFont,
          }}
        >
          <Box component="span" sx={{ color: 'market.up', fontWeight: 500 }}>
            {t.toolbar.breadthUp(up)}
          </Box>
          <Box
            component="span"
            aria-hidden
            sx={{ color: 'text.secondary', opacity: 0.45 }}
          >
            /
          </Box>
          <Box component="span" sx={{ color: 'market.down', fontWeight: 500 }}>
            {t.toolbar.breadthDown(down)}
          </Box>
        </Stack>

        <Box
          component="span"
          aria-hidden
          sx={{ fontSize: 13, color: 'text.secondary', opacity: 0.45 }}
        >
          ·
        </Box>

        <Stack direction="row" sx={{ alignItems: 'baseline', gap: 0.5 }}>
          <Typography
            component="span"
            sx={{ fontSize: 13, color: 'text.secondary' }}
          >
            {t.toolbar.breadthMedian}
          </Typography>
          <Typography
            component="span"
            sx={{
              fontSize: 13,
              fontWeight: 600,
              color: medianColor,
              ...numericFont,
            }}
          >
            {medianText}
          </Typography>
        </Stack>
      </Stack>
    </Tooltip>
  )
})

export default function BinanceTickerActionBar() {
  const sortBy = useBinanceTickerStore((state) => state.sortBy)
  const setSortBy = useBinanceTickerStore((state) => state.setSortBy)
  const filter = useBinanceTickerStore((state) => state.filter)
  const setFilter = useBinanceTickerStore((state) => state.setFilter)
  const searchQuery = useBinanceTickerStore((state) => state.searchQuery)
  const setSearchQuery = useBinanceTickerStore((state) => state.setSearchQuery)
  const t = useMessages()

  return (
    <Stack
      direction="row"
      sx={{
        alignItems: 'center',
        columnGap: 2.5,
        rowGap: 1.5,
        flexWrap: 'wrap',
        mb: 2.5,
      }}
    >
      <SegmentedToggle
        label={t.toolbar.sortBy}
        value={sortBy}
        options={sortOptions(t)}
        onChange={setSortBy}
      />

      <SegmentedToggle
        label={t.binance.filterLabel}
        value={filter}
        options={filterOptions(t)}
        onChange={setFilter}
      />

      <TextField
        size="small"
        value={searchQuery}
        onChange={(event) => setSearchQuery(event.target.value)}
        placeholder={t.binance.searchPlaceholder}
        sx={{ width: { xs: '100%', sm: 176 } }}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon
                  sx={{ fontSize: 16, color: 'text.secondary' }}
                />
              </InputAdornment>
            ),
            endAdornment: searchQuery ? (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  edge="end"
                  onClick={() => setSearchQuery('')}
                >
                  <CloseRoundedIcon sx={{ fontSize: 14 }} />
                </IconButton>
              </InputAdornment>
            ) : undefined,
            sx: { height: 34, fontSize: 13 },
          },
        }}
      />

      <BinanceBoardBreadth />
    </Stack>
  )
}
