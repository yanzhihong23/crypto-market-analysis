import { Stack, Typography } from '@mui/material'
import { memo } from 'react'

import { numericFont } from '../fonts'

/**
 * Monospace figures have a fixed advance width, so a long price would overflow
 * a 236px card at a single fixed size. The steps below keep the price plus the
 * trade size on one line down to the narrowest column the grid will produce.
 */
function priceFontSize(last: string, compact: boolean) {
  if (compact) {
    if (last.length <= 7) return 26
    if (last.length <= 9) return 22
    return 19
  }
  if (last.length <= 7) return 32
  if (last.length <= 9) return 26
  return 22
}

const rowSx = {
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: 1,
  flexWrap: 'nowrap',
} as const

const priceBaseSx = {
  fontWeight: 600,
  lineHeight: 1.15,
  ...numericFont,
  whiteSpace: 'nowrap',
} as const

const PRICE_SX = {
  up: {
    19: { ...priceBaseSx, fontSize: 19, color: 'market.up' },
    22: { ...priceBaseSx, fontSize: 22, color: 'market.up' },
    26: { ...priceBaseSx, fontSize: 26, color: 'market.up' },
    32: { ...priceBaseSx, fontSize: 32, color: 'market.up' },
  },
  down: {
    19: { ...priceBaseSx, fontSize: 19, color: 'market.down' },
    22: { ...priceBaseSx, fontSize: 22, color: 'market.down' },
    26: { ...priceBaseSx, fontSize: 26, color: 'market.down' },
    32: { ...priceBaseSx, fontSize: 32, color: 'market.down' },
  },
} as const

const sizeDefaultSx = {
  fontSize: 13,
  color: 'text.secondary',
  ...numericFont,
  whiteSpace: 'nowrap',
} as const

const sizeCompactSx = {
  fontSize: 12,
  color: 'text.secondary',
  ...numericFont,
  whiteSpace: 'nowrap',
} as const

function LastPrice({
  last,
  lastSz,
  up,
  compact = false,
}: {
  last: string
  lastSz: string
  /**
   * The last tick's direction, not the 24h one: whether this print landed above
   * or below the previous one, which is as close to buy/sell pressure as the
   * OKX tickers channel gets — it carries no side. The 24h reading is on the
   * change percent, the card border and the range bar, so the two never have to
   * share this number.
   */
  up?: boolean
  compact?: boolean
}) {
  const size = priceFontSize(last, compact)

  return (
    <Stack direction="row" sx={rowSx}>
      <Typography sx={PRICE_SX[up ? 'up' : 'down'][size]}>{last}</Typography>
      <Typography sx={compact ? sizeCompactSx : sizeDefaultSx}>
        {lastSz}
      </Typography>
    </Stack>
  )
}

export default memo(LastPrice)
