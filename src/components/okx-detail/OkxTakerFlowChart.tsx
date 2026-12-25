import { Box, Stack, Typography, useMediaQuery } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import { memo, useCallback, useMemo } from 'react'
import {
  Bar,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { useMessages } from '../../i18n'
import { compactNumberFormatter } from '../../utils'
import type { TakerFlowPoint } from '../../utils/detailChartHelpers'
import type { SyncMethod } from '../BaseAreaChart'
import ChartTooltipCard, { type ChartTooltipItem } from '../ChartTooltip'

const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)'
const CHART_MARGIN = { top: 10, right: 10, left: 0, bottom: 4 } as const
const TOOLTIP_WRAPPER_STYLE = { outline: 'none', zIndex: 10 } as const

const formatSignedCompact = (value: number, unit?: string) => {
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''
  const core = `${sign}${compactNumberFormatter(Math.abs(value))}`
  return unit ? `${core} ${unit}` : core
}

const formatCvdAxis = (value: number) => formatSignedCompact(Number(value))

/**
 * Synced Taker Net Volume + Cumulative Volume Delta (CVD) chart for the OKX
 * detail dialog. Bars show per-bar net aggressive buy/sell volume; the line
 * tracks cumulative net taker flow across the selected window so price-vs-CVD
 * absorption divergences stand out immediately.
 */
function OkxTakerFlowChart({
  title,
  note,
  symbol,
  data,
  failed = false,
  height = 150,
  syncId,
  syncMethod,
  xDataFormatter,
  xTooltipFormatter,
}: {
  title: string
  note?: string
  symbol: string
  data: TakerFlowPoint[]
  failed?: boolean
  height?: number
  syncId?: string
  syncMethod?: SyncMethod
  xDataFormatter: (value: number) => string
  xTooltipFormatter?: (value: number) => string
}) {
  const theme = useTheme()
  const t = useMessages()
  const finePointer = useMediaQuery(FINE_POINTER_QUERY)
  const compactTooltip = useMediaQuery(theme.breakpoints.down('sm'))

  const upColor = theme.vars.palette.market.upChart
  const downColor = theme.vars.palette.market.downChart
  const cvdColor = theme.vars.palette.primary.main
  const axisColor = theme.vars.palette.text.secondary
  const labelFormatter = xTooltipFormatter ?? xDataFormatter

  const tickStyle = useMemo(
    () => ({ fill: axisColor, fontSize: 11 }),
    [axisColor],
  )
  const cursorStyle = useMemo(
    () => ({
      stroke: theme.vars.palette.surface.marker,
      strokeWidth: 1,
      strokeDasharray: '3 3',
    }),
    [theme.vars.palette.surface.marker],
  )
  const activeDotStyle = useMemo(
    () => ({
      r: 3.5,
      strokeWidth: 1.5,
      stroke: theme.vars.palette.background.paper,
      fill: cvdColor,
    }),
    [cvdColor, theme.vars.palette.background.paper],
  )

  const barCells = useMemo(
    () =>
      data.map((entry) => (
        <Cell
          key={entry.time}
          fill={entry.net >= 0 ? upColor : downColor}
          fillOpacity={0.5}
        />
      )),
    [data, downColor, upColor],
  )

  const tooltipContent = useCallback(
    ({
      active,
      payload,
      label: rawLabel,
    }: {
      active?: boolean
      payload?: ReadonlyArray<{ payload?: unknown }>
      label?: string | number
    }) => {
      if (!active || !payload?.length) return null
      const row = payload[0]?.payload as TakerFlowPoint | undefined
      if (!row) return null
      const titleText =
        rawLabel === undefined ? undefined : labelFormatter(Number(rawLabel))

      const items: ChartTooltipItem[] = [
        {
          key: 'cvd',
          label: t.chart.cvd,
          value: formatSignedCompact(row.cvd, symbol),
          color: cvdColor,
          shape: 'dot',
        },
        {
          key: 'net',
          label: t.chart.takerNet,
          value: formatSignedCompact(row.net, symbol),
          color: row.net >= 0 ? upColor : downColor,
          shape: 'bar',
        },
        {
          key: 'buyShare',
          label: t.chart.takerBuyShare,
          value: `${row.buyShare.toFixed(1)}%`,
          secondary: true,
        },
      ]

      return (
        <ChartTooltipCard
          title={titleText}
          items={items}
          compact={compactTooltip}
        />
      )
    },
    [
      compactTooltip,
      cvdColor,
      downColor,
      labelFormatter,
      symbol,
      t.chart.cvd,
      t.chart.takerBuyShare,
      t.chart.takerNet,
      upColor,
    ],
  )

  // Concrete symmetric bounds for the hidden net-bar axis so bars occupy the
  // central band without fighting the CVD line's scale.
  const netDomain = useMemo((): [number, number] | undefined => {
    if (!data.length) return undefined
    let peak = 0
    for (const row of data) {
      const abs = Math.abs(row.net)
      if (Number.isFinite(abs) && abs > peak) peak = abs
    }
    const bound = (peak || 1) * 2.4
    return [-bound, bound]
  }, [data])

  return (
    <Box sx={{ contain: 'layout style' }}>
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
      </Stack>

      {data.length ? (
        <ResponsiveContainer width="99%" height={height}>
          <ComposedChart
            data={data}
            syncId={syncId}
            syncMethod={syncMethod}
            margin={CHART_MARGIN}
          >
            <XAxis
              dataKey="time"
              stroke={axisColor}
              tick={tickStyle}
              tickFormatter={xDataFormatter}
            />
            <YAxis
              yAxisId="cvd"
              type="number"
              domain={['auto', 'auto']}
              tickFormatter={formatCvdAxis}
              stroke={axisColor}
              tick={tickStyle}
              width="auto"
            />
            {netDomain && (
              <YAxis
                yAxisId="net"
                orientation="right"
                domain={netDomain}
                allowDataOverflow
                hide
              />
            )}
            <Tooltip
              trigger={finePointer ? 'hover' : 'click'}
              isAnimationActive={false}
              offset={14}
              cursor={cursorStyle}
              wrapperStyle={TOOLTIP_WRAPPER_STYLE}
              content={tooltipContent}
            />
            <ReferenceLine
              yAxisId="cvd"
              y={0}
              stroke={theme.vars.palette.surface.marker}
              strokeDasharray="3 3"
            />
            <Bar
              yAxisId="net"
              dataKey="net"
              isAnimationActive={false}
              maxBarSize={10}
            >
              {barCells}
            </Bar>
            <Line
              yAxisId="cvd"
              type="monotone"
              dataKey="cvd"
              stroke={cvdColor}
              strokeWidth={1.75}
              dot={false}
              activeDot={activeDotStyle}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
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

export default memo(OkxTakerFlowChart)
