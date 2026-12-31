import {
  Box,
  ButtonBase,
  Collapse,
  IconButton,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material'
import CheckRoundedIcon from '@mui/icons-material/CheckRounded'
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import { memo, useState } from 'react'

import { numericFont } from '../../fonts'
import useOkxOrderBook from '../../hooks/useOkxOrderBook'
import { useMessages } from '../../i18n'
import { compactNumberFormatter } from '../../utils'
import type { DepthLevel } from '../../utils/orderBook'

const LADDER_ROWS = 10

const formatUsd = (value: number) => `$${compactNumberFormatter(value)}`

const formatDistance = (pct: number) => {
  const sign = pct > 0 ? '+' : ''
  const abs = Math.abs(pct)
  const decimals = abs > 0 && abs < 0.01 ? 3 : 2
  return `${sign}${pct.toFixed(decimals)}%`
}

const formatCoverage = (pct: number) =>
  pct > 0 && pct < 0.05 ? pct.toFixed(3) : pct.toFixed(2)

function WallPill({
  wall,
  side,
  symbol,
}: {
  wall: DepthLevel
  side: 'bid' | 'ask'
  symbol: string
}) {
  const t = useMessages()
  const isBid = side === 'bid'
  const tooltip = t.orderBook.wallTooltip(
    wall.orders,
    `${compactNumberFormatter(wall.sizeCoin)} ${symbol}`,
    `${wall.multiple.toFixed(1)}×`,
  )

  return (
    <Tooltip title={tooltip} arrow>
      <Box
        component="span"
        sx={(th) => ({
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          px: 0.875,
          py: 0.25,
          borderRadius: '6px',
          fontSize: 11,
          fontWeight: 500,
          lineHeight: 1.4,
          cursor: 'default',
          color: isBid ? 'market.up' : 'market.down',
          backgroundColor: isBid
            ? th.vars.palette.market.upSurface
            : th.vars.palette.market.downSurface,
          border: `1px solid ${
            isBid
              ? th.vars.palette.market.upBorder
              : th.vars.palette.market.downBorder
          }`,
          ...numericFont,
        })}
      >
        <Box component="span" sx={{ fontWeight: 600 }}>
          {isBid ? t.orderBook.bidWall : t.orderBook.askWall}
        </Box>
        <Box component="span">{wall.priceText}</Box>
        <Box component="span" sx={{ opacity: 0.8 }}>
          ({formatDistance(wall.distancePct)})
        </Box>
        <Box component="span" sx={{ fontWeight: 600 }}>
          {formatUsd(wall.notionalUsd)}
        </Box>
        <Box component="span" sx={{ opacity: 0.75 }}>
          {wall.multiple.toFixed(1)}×
        </Box>
      </Box>
    </Tooltip>
  )
}

function LadderSide({
  levels,
  side,
  maxCumulative,
}: {
  levels: DepthLevel[]
  side: 'bid' | 'ask'
  maxCumulative: number
}) {
  const isBid = side === 'bid'
  return (
    <Stack sx={{ gap: 0.25, minWidth: 0 }}>
      {levels.slice(0, LADDER_ROWS).map((level) => {
        const fillPct =
          maxCumulative > 0
            ? Math.min((level.cumulativeUsd / maxCumulative) * 100, 100)
            : 0
        return (
          <Box
            key={level.priceText}
            sx={{
              position: 'relative',
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) auto auto',
              alignItems: 'center',
              columnGap: 1,
              px: 0.75,
              py: 0.25,
              borderRadius: '4px',
              overflow: 'hidden',
            }}
          >
            <Box
              aria-hidden
              sx={(th) => ({
                position: 'absolute',
                top: 0,
                bottom: 0,
                ...(isBid ? { right: 0 } : { left: 0 }),
                width: `${fillPct}%`,
                backgroundColor: isBid
                  ? th.vars.palette.market.upSurface
                  : th.vars.palette.market.downSurface,
                opacity: level.isWall ? 1 : 0.75,
                pointerEvents: 'none',
              })}
            />
            <Stack
              direction="row"
              sx={{
                position: 'relative',
                alignItems: 'center',
                gap: 0.5,
                minWidth: 0,
              }}
            >
              {level.isWall && (
                <Box
                  aria-hidden
                  sx={{
                    width: 5,
                    height: 5,
                    borderRadius: '50%',
                    backgroundColor: 'signal.main',
                    flexShrink: 0,
                  }}
                />
              )}
              <Typography
                noWrap
                sx={{
                  fontSize: 11,
                  fontWeight: level.isWall ? 700 : 500,
                  color: isBid ? 'market.up' : 'market.down',
                  ...numericFont,
                }}
              >
                {level.priceText}
              </Typography>
            </Stack>
            <Typography
              sx={{
                position: 'relative',
                fontSize: 11,
                fontWeight: level.isWall ? 600 : 400,
                color: level.isWall ? 'text.primary' : 'text.secondary',
                textAlign: 'right',
                ...numericFont,
              }}
            >
              {formatUsd(level.notionalUsd)}
            </Typography>
            <Typography
              sx={{
                position: 'relative',
                fontSize: 10,
                color: 'text.secondary',
                opacity: 0.75,
                textAlign: 'right',
                minWidth: 46,
                ...numericFont,
              }}
            >
              {formatDistance(level.distancePct)}
            </Typography>
          </Box>
        )
      })}
    </Stack>
  )
}

/**
 * Self-contained on-demand order book depth imbalance & liquidity-wall panel.
 * Memoized and owns its own 5s polling subscription so depth updates never
 * trigger re-renders in `OkxTickerDetail` or the five Recharts SVGs below it.
 */
function OkxOrderBookPanel({
  instId,
  open,
}: {
  instId: string
  open: boolean
}) {
  const t = useMessages()
  const {
    book,
    precisions,
    selectedPrecision,
    setStep,
    loading,
    failed,
    refresh,
  } = useOkxOrderBook(instId, open)
  const [expanded, setExpanded] = useState(false)
  const [precisionAnchor, setPrecisionAnchor] = useState<HTMLElement | null>(
    null,
  )
  const symbol = instId.split('-')[0]

  const bidPct = book ? Math.round(book.bidSharePct) : 50
  const askPct = 100 - bidPct
  const hasWalls = Boolean(
    book && (book.bidWalls.length > 0 || book.askWalls.length > 0),
  )
  const maxCumulative = book
    ? Math.max(
        book.bids[Math.min(LADDER_ROWS, book.bids.length) - 1]?.cumulativeUsd ??
          0,
        book.asks[Math.min(LADDER_ROWS, book.asks.length) - 1]?.cumulativeUsd ??
          0,
      )
    : 0

  return (
    <Box sx={{ px: 2, py: 1.5, contain: 'layout style' }}>
      <Stack
        direction="row"
        sx={{
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          rowGap: 0.75,
          columnGap: 1,
          mb: 1,
        }}
      >
        <Stack
          direction="row"
          sx={{ flexWrap: 'wrap', alignItems: 'baseline', columnGap: 1 }}
        >
          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
            {t.orderBook.title}
          </Typography>
          {book && (
            <Typography
              sx={{
                fontSize: 11,
                color: 'text.secondary',
                ...numericFont,
              }}
            >
              {t.orderBook.spread(book.spreadBps.toFixed(1))}
              {book.coveragePct > 0
                ? ` · ${t.orderBook.coverage(formatCoverage(book.coveragePct))}`
                : ''}
            </Typography>
          )}
        </Stack>

        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            gap: 0.5,
            flexWrap: 'wrap',
            '& .MuiButtonBase-root': {
              minHeight: { xs: 36, sm: 0 },
              minWidth: { xs: 36, sm: 0 },
            },
          }}
        >
          {book && selectedPrecision && precisions.length > 1 && (
            <>
              <Tooltip title={t.orderBook.precision} arrow>
                <ButtonBase
                  aria-label={t.orderBook.precisionAria}
                  aria-haspopup="menu"
                  aria-expanded={Boolean(precisionAnchor)}
                  onClick={(e) => setPrecisionAnchor(e.currentTarget)}
                  sx={(th) => ({
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.25,
                    px: 0.75,
                    py: 0.25,
                    borderRadius: '6px',
                    fontSize: 11,
                    fontWeight: 500,
                    color: 'text.primary',
                    backgroundColor: th.vars.palette.surface.subtle,
                    border: `1px solid ${th.vars.palette.surface.border}`,
                    ...numericFont,
                    '&:hover': {
                      borderColor: th.vars.palette.text.secondary,
                    },
                  })}
                >
                  {selectedPrecision.label}
                  <ExpandMoreRoundedIcon
                    sx={{ fontSize: 14, color: 'text.secondary' }}
                  />
                </ButtonBase>
              </Tooltip>
              <Menu
                anchorEl={precisionAnchor}
                open={Boolean(precisionAnchor)}
                onClose={() => setPrecisionAnchor(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{
                  paper: {
                    sx: { minWidth: 96, mt: 0.5 },
                  },
                }}
              >
                {precisions.map((option) => {
                  const active = option.step === selectedPrecision.step
                  return (
                    <MenuItem
                      key={option.label}
                      dense
                      selected={active}
                      onClick={() => {
                        setStep(option.step)
                        setPrecisionAnchor(null)
                      }}
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 1.5,
                        fontSize: 12,
                        fontWeight: active ? 600 : 400,
                        ...numericFont,
                      }}
                    >
                      <span>{option.label}</span>
                      {active && (
                        <CheckRoundedIcon
                          sx={{ fontSize: 14, color: 'primary.main' }}
                        />
                      )}
                    </MenuItem>
                  )
                })}
              </Menu>
            </>
          )}

          {book && (
            <ButtonBase
              aria-expanded={expanded}
              onClick={() => setExpanded((prev) => !prev)}
              sx={(th) => ({
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.25,
                px: 0.875,
                py: 0.25,
                borderRadius: '6px',
                fontSize: 11,
                fontWeight: 500,
                color: 'text.secondary',
                backgroundColor: th.vars.palette.surface.subtle,
                '&:hover': { color: 'text.primary' },
              })}
            >
              {expanded ? t.orderBook.hideLevels : t.orderBook.showLevels}
              <ExpandMoreRoundedIcon
                sx={{
                  fontSize: 15,
                  transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 160ms ease',
                }}
              />
            </ButtonBase>
          )}
          <Tooltip title={t.orderBook.refresh} arrow>
            <span>
              <IconButton
                size="small"
                aria-label={t.orderBook.refresh}
                disabled={loading}
                onClick={refresh}
                sx={{ color: 'text.secondary', p: 0.375 }}
              >
                <RefreshRoundedIcon sx={{ fontSize: 15 }} />
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      </Stack>

      {!book ? (
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {failed ? t.orderBook.failed : t.orderBook.loading}
        </Typography>
      ) : (
        <Stack sx={{ gap: 1 }}>
          {/* Bid vs Ask depth imbalance gauge */}
          <Stack sx={{ gap: 0.5 }}>
            <Stack
              direction="row"
              sx={{
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: 1,
              }}
            >
              <Typography
                sx={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'market.up',
                  ...numericFont,
                }}
              >
                {t.orderBook.bidsSummary(bidPct, formatUsd(book.totalBidUsd))}
              </Typography>
              <Typography
                sx={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'market.down',
                  ...numericFont,
                }}
              >
                {t.orderBook.asksSummary(askPct, formatUsd(book.totalAskUsd))}
              </Typography>
            </Stack>

            <Box
              sx={(th) => ({
                position: 'relative',
                display: 'flex',
                height: 6,
                borderRadius: 99,
                overflow: 'hidden',
                backgroundColor: th.vars.palette.surface.subtle,
              })}
            >
              <Box
                sx={{
                  width: `${book.bidSharePct}%`,
                  backgroundColor: 'market.up',
                  transition: 'width 200ms ease',
                }}
              />
              <Box
                sx={{
                  flex: 1,
                  backgroundColor: 'market.down',
                }}
              />
              {/* 50% midpoint marker */}
              <Box
                aria-hidden
                sx={{
                  position: 'absolute',
                  left: '50%',
                  top: 0,
                  bottom: 0,
                  width: '1.5px',
                  transform: 'translateX(-50%)',
                  backgroundColor: 'background.paper',
                  opacity: 0.85,
                }}
              />
            </Box>
          </Stack>

          {/* Concentrated support / resistance wall callouts */}
          {hasWalls ? (
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
              {book.bidWalls.map((wall) => (
                <WallPill
                  key={`b-${wall.priceText}`}
                  wall={wall}
                  side="bid"
                  symbol={symbol}
                />
              ))}
              {book.askWalls.map((wall) => (
                <WallPill
                  key={`a-${wall.priceText}`}
                  wall={wall}
                  side="ask"
                  symbol={symbol}
                />
              ))}
            </Stack>
          ) : (
            <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
              {t.orderBook.noWalls}
            </Typography>
          )}

          {/* Expandable top-10 side-by-side depth ladder */}
          <Collapse in={expanded} unmountOnExit>
            <Box
              sx={(th) => ({
                mt: 0.5,
                pt: 1,
                borderTop: `1px solid ${th.vars.palette.surface.border}`,
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(2, minmax(0, 1fr))',
                },
                gap: 1.5,
              })}
            >
              <Box>
                <Typography
                  sx={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: 'text.secondary',
                    mb: 0.5,
                    px: 0.75,
                  }}
                >
                  {t.orderBook.bidsHeader}
                </Typography>
                <LadderSide
                  levels={book.bids}
                  side="bid"
                  maxCumulative={maxCumulative}
                />
              </Box>
              <Box>
                <Typography
                  sx={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: 'text.secondary',
                    mb: 0.5,
                    px: 0.75,
                  }}
                >
                  {t.orderBook.asksHeader}
                </Typography>
                <LadderSide
                  levels={book.asks}
                  side="ask"
                  maxCumulative={maxCumulative}
                />
              </Box>
            </Box>
          </Collapse>
        </Stack>
      )}
    </Box>
  )
}

export default memo(OkxOrderBookPanel)
