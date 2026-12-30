import { memo, useCallback } from 'react'
import { Chip, IconButton, Stack, Tooltip, Typography } from '@mui/material'
import BookmarkAddOutlinedIcon from '@mui/icons-material/BookmarkAddOutlined'
import BookmarkAddedRoundedIcon from '@mui/icons-material/BookmarkAddedRounded'
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded'
import QueryStatsIcon from '@mui/icons-material/QueryStats'

import { numericFont } from '../fonts'
import { useMessages } from '../i18n'
import { okxTickerActions } from '../okx/okxTickerActions'
import { useBinanceTicker } from '../store/binanceRealtimeTicker'
import { useBinanceTickerStore } from '../store/useBinanceTickerStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { compactNumberFormatter, formatNumber } from '../utils'
import { binanceBaseAsset } from '../utils/binanceMarket'
import { describeDeviation, isAnomalous } from '../utils/signals'

import BinanceSymbolAvatar from './BinanceSymbolAvatar'
import PriceRange from './PriceRange'
import TickerContainer from './TickerContainer'
import { compactCardActionBarSx } from './cardActionBarSx'
import { metricChipSx, signalChipSx } from './metricChipSx'

function BinanceTickerCard({
  symbol,
  okxInstId,
  onOpenOkxDetail,
}: {
  symbol: string
  okxInstId: string | null
  onOpenOkxDetail: (instId: string) => void
}) {
  const t = useBinanceTicker(symbol)
  const ratio = useBinanceTickerStore((state) => state.ratio[symbol]?.value)
  const ratioDeviation = useBinanceTickerStore(
    (state) => state.ratio[symbol]?.deviation,
  )
  const isWatched = useWatchlistStore((state) =>
    okxInstId ? state.instIds.includes(okxInstId) : false,
  )
  const copy = useMessages()

  const handleOpenDetail = useCallback(() => {
    if (okxInstId) onOpenOkxDetail(okxInstId)
  }, [okxInstId, onOpenOkxDetail])

  const handleAddWatchlist = useCallback(() => {
    if (!okxInstId) return
    const { instIds, setInstIds } = useWatchlistStore.getState()
    if (instIds.includes(okxInstId)) return
    void okxTickerActions.add(okxInstId)
    setInstIds([...instIds, okxInstId])
  }, [okxInstId])

  const handleOpenBinance = useCallback(() => {
    window.open(
      `https://www.binance.com/futures/${encodeURIComponent(symbol)}`,
      '_blank',
      'noopener,noreferrer',
    )
  }, [symbol])

  if (!t) return null

  const up = +t.p > 0
  const priceColor = up ? 'market.up' : 'market.down'
  const ratioUnusual = isAnomalous(ratioDeviation)
  const ratioTitle =
    ratioUnusual && ratioDeviation != null
      ? `${copy.binance.ratio} — ${describeDeviation(ratioDeviation, copy)}`
      : copy.binance.ratio

  return (
    <TickerContainer
      up={up}
      changePercent={+t.P}
      swipeActions
      onFullSwipeRight={okxInstId ? handleOpenDetail : undefined}
    >
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, zIndex: 2 }}>
        <BinanceSymbolAvatar symbol={t.s} />
        <Typography sx={{ fontSize: 17, fontWeight: 600, letterSpacing: 0.2 }}>
          {binanceBaseAsset(t.s)}
        </Typography>
        <Typography
          align="right"
          sx={{
            flex: 1,
            fontSize: 20,
            fontWeight: 600,
            color: priceColor,
            ...numericFont,
          }}
        >
          {+t.P > 0 ? `+${+t.P}` : +t.P}%
        </Typography>
      </Stack>

      <Stack
        direction="row"
        sx={{ alignItems: 'end', justifyContent: 'space-between' }}
      >
        <Typography
          sx={{
            fontSize: 34,
            fontWeight: 600,
            lineHeight: 1.15,
            color: priceColor,
            ...numericFont,
          }}
        >
          {+t.c}{' '}
          <Typography
            component="span"
            sx={{
              fontSize: 14,
              fontWeight: 400,
              color: 'text.secondary',
              ...numericFont,
            }}
          >
            {compactNumberFormatter(+t.Q)}
          </Typography>
        </Typography>
      </Stack>

      <PriceRange
        low={String(+t.l)}
        high={String(+t.h)}
        last={t.c}
        open={String(+t.o)}
        reference={String(+t.w)}
        up={up}
      />

      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 2,
        }}
      >
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
          <Tooltip title={copy.metrics.quoteVolume} arrow>
            <Chip
              size="small"
              aria-label={copy.metrics.quoteVolumeAria}
              sx={metricChipSx}
              label={compactNumberFormatter(+t.q)}
            />
          </Tooltip>
          {!!ratio && (
            <Tooltip title={ratioTitle} arrow>
              <Chip
                size="small"
                aria-label={copy.metrics.ratioAria}
                sx={ratioUnusual ? signalChipSx : metricChipSx}
                label={formatNumber(Number(ratio), 2)}
              />
            </Tooltip>
          )}
        </Stack>

        <Typography sx={{ fontSize: 13, color: priceColor, ...numericFont }}>
          {+t.p > 0 ? `+${+t.p}` : +t.p}
        </Typography>
      </Stack>

      <Stack direction="row" className="actionBar" sx={compactCardActionBarSx}>
        {okxInstId && (
          <Tooltip title={copy.binance.openOkxDetail} arrow>
            <IconButton
              size="small"
              data-leading=""
              data-action="chart"
              aria-label={copy.binance.openOkxDetail}
              onClick={handleOpenDetail}
              sx={{
                color: 'text.secondary',
                '&:hover': { color: 'primary.main' },
              }}
            >
              <QueryStatsIcon />
            </IconButton>
          </Tooltip>
        )}
        {okxInstId && (
          <Tooltip
            title={
              isWatched
                ? copy.binance.inOkxWatchlist
                : copy.binance.addToOkxWatchlist
            }
            arrow
          >
            <span>
              <IconButton
                size="small"
                disabled={isWatched}
                aria-label={
                  isWatched
                    ? copy.binance.inOkxWatchlist
                    : copy.binance.addToOkxWatchlist
                }
                onClick={handleAddWatchlist}
                sx={{
                  color: isWatched ? 'primary.main' : 'text.secondary',
                  '&:hover': { color: 'primary.main' },
                }}
              >
                {isWatched ? (
                  <BookmarkAddedRoundedIcon />
                ) : (
                  <BookmarkAddOutlinedIcon />
                )}
              </IconButton>
            </span>
          </Tooltip>
        )}
        <Tooltip title={copy.binance.openBinanceFutures} arrow>
          <IconButton
            size="small"
            aria-label={copy.binance.openBinanceFutures}
            onClick={handleOpenBinance}
            sx={{
              color: 'text.secondary',
              '&:hover': { color: 'text.primary' },
            }}
          >
            <OpenInNewRoundedIcon />
          </IconButton>
        </Tooltip>
      </Stack>
    </TickerContainer>
  )
}

export default memo(BinanceTickerCard)
