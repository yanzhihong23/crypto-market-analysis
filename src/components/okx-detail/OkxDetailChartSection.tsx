import { Box, Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'

import type { SeriesPoint } from '../../hooks/useOkxTickerDetail'
import { useMessages } from '../../i18n'
import BaseAreaChart, { type SyncMethod } from '../BaseAreaChart'

/**
 * Syncs cursors across detail charts by timestamp rather than array index,
 * since candles (15m), ratios (5m), and open interest (1H) sample at different
 * cadences.
 */
const syncByTime: SyncMethod = (ticks, { activeLabel }) => {
  const target = Number(activeLabel)
  if (ticks.length < 2 || Number.isNaN(target)) return -1

  let nearest = -1
  let distance = Infinity
  ticks.forEach((tick, index) => {
    const gap = Math.abs(Number(tick.value) - target)
    if (gap < distance) {
      distance = gap
      nearest = index
    }
  })

  const step = Math.abs(Number(ticks[1].value) - Number(ticks[0].value))
  return distance > step ? -1 : nearest
}

export default function OkxDetailChartSection({
  title,
  note,
  headerAction,
  data,
  failed = false,
  stroke,
  referenceY,
  alertLines,
  height,
  syncId,
  volumeKey,
  valueName,
  xDataFormatter,
  xTooltipFormatter,
  yDataFormatter,
  tooltipFormatter,
  volumeFormatter,
}: {
  title: string
  note?: string
  headerAction?: ReactNode
  data: SeriesPoint[]
  failed?: boolean
  stroke?: string
  referenceY?: number
  alertLines?: { y: number; label: string }[]
  height: number
  syncId?: string
  volumeKey?: string
  valueName?: string
  xDataFormatter: (value: number) => string
  xTooltipFormatter?: (value: number) => string
  yDataFormatter?: (value: number) => string
  tooltipFormatter?: (value: number) => string
  volumeFormatter?: (value: number) => string
}) {
  const t = useMessages()

  return (
    <Box>
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1,
          mb: 0.75,
        }}
      >
        <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1 }}>
          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
            {title}
          </Typography>
          {note && (
            <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
              {note}
            </Typography>
          )}
        </Stack>
        {headerAction}
      </Stack>
      {data.length ? (
        <BaseAreaChart
          data={data}
          xKey="time"
          yKey="value"
          volumeKey={volumeKey}
          valueName={valueName}
          height={height}
          stroke={stroke}
          referenceY={referenceY}
          alertLines={alertLines}
          syncId={syncId}
          syncMethod={syncByTime}
          xDataFormatter={xDataFormatter}
          xTooltipFormatter={xTooltipFormatter}
          yDataFormatter={yDataFormatter}
          tooltipFormatter={tooltipFormatter}
          volumeFormatter={volumeFormatter}
        />
      ) : (
        <Typography
          sx={{
            fontSize: 13,
            color: 'text.secondary',
            py: 4,
            textAlign: 'center',
          }}
        >
          {failed ? t.detail.failed : t.detail.empty}
        </Typography>
      )}
    </Box>
  )
}
