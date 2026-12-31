import { Box, Paper, Stack, Typography, useTheme } from '@mui/material'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { useMessages } from '../../i18n'
import type {
  AnalyticsReport,
  SignalDrilldown,
  DailyTrendPoint,
  OutcomeHorizon,
} from '../../utils/signalAnalytics'
import ChartTooltipCard, { type ChartTooltipItem } from '../ChartTooltip'

import {
  LOW_CONFIDENCE_SAMPLES,
  horizonLabel,
  fmtPct,
  signalStatsCardSx,
} from './shared'

export interface RegimeChartDatum {
  key: string
  name: string
  continuation: number
  avgDir: number
  count: number
}

export default function SignalStatsCharts({
  selected,
  onSelect,
  regimeChartData,
  distribution,
  dailyTrend,
  horizon,
}: {
  selected: SignalDrilldown | null
  onSelect: (dimension: SignalDrilldown['dimension'], key: string) => void
  regimeChartData: RegimeChartDatum[]
  distribution: AnalyticsReport['distribution']
  dailyTrend: DailyTrendPoint[]
  horizon: OutcomeHorizon
}) {
  const t = useMessages()
  const theme = useTheme()

  const upColor = theme.vars.palette.market.up
  const downColor = theme.vars.palette.market.down
  const signalColor = theme.vars.palette.signal.main
  const primaryColor = theme.vars.palette.primary.main
  const gridColor = theme.vars.palette.surface.border
  const axisColor = theme.vars.palette.text.secondary

  const dimmed = (dimension: SignalDrilldown['dimension'], key: string) =>
    selected?.dimension === dimension && selected.key !== key
  const hasDistData = distribution.some((bucket) => bucket.count > 0)
  const regimeHeight = Math.max(220, regimeChartData.length * 42 + 32)

  return (
    <Stack sx={{ gap: 2 }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: {
            xs: '1fr',
            lg: 'repeat(2, minmax(0, 1fr))',
          },
          gap: 2,
        }}
      >
        <Paper sx={signalStatsCardSx}>
          <Typography sx={{ fontSize: 14, fontWeight: 600, mb: 1.5 }}>
            {t.signalLab.chartRegimeTitle} ({horizonLabel[horizon]})
          </Typography>
          {regimeChartData.length === 0 ? (
            <Box
              sx={{
                height: 220,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                {t.signalLab.chartNoData}
              </Typography>
            </Box>
          ) : (
            <Box sx={{ height: regimeHeight }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  layout="vertical"
                  data={regimeChartData}
                  margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke={gridColor}
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={126}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ReferenceLine
                    x={50}
                    stroke={axisColor}
                    strokeDasharray="4 4"
                  />
                  <RechartsTooltip
                    isAnimationActive={false}
                    cursor={{
                      fill: theme.vars.palette.surface.subtle,
                      fillOpacity: 0.6,
                    }}
                    wrapperStyle={{ outline: 'none' }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null
                      const datum = payload[0]?.payload as
                        RegimeChartDatum | undefined
                      if (!datum) return null
                      return (
                        <ChartTooltipCard
                          title={`${datum.name} (${t.signalLab.chartSamplesCount(datum.count)})`}
                          items={[
                            {
                              key: 'continuation',
                              label: t.signalLab.colCont,
                              value: `${datum.continuation.toFixed(1)}%`,
                              color:
                                datum.continuation >= 50 ? upColor : downColor,
                              shape: 'bar',
                            },
                            {
                              key: 'avgDir',
                              label: t.signalLab.colAvgDir,
                              value: fmtPct(datum.avgDir, true),
                              color: datum.avgDir >= 0 ? upColor : downColor,
                              shape: 'dot',
                            },
                            {
                              key: 'samples',
                              label: t.signalLab.chartSamples,
                              value: String(datum.count),
                              secondary: true,
                            },
                          ]}
                        />
                      )
                    }}
                  />
                  <Bar
                    dataKey="continuation"
                    cursor="pointer"
                    onClick={(_, i) =>
                      onSelect('regime', regimeChartData[i].key)
                    }
                    radius={[0, 6, 6, 0]}
                    maxBarSize={24}
                  >
                    {regimeChartData.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={entry.continuation >= 50 ? upColor : downColor}
                        fillOpacity={
                          dimmed('regime', entry.key)
                            ? 0.2
                            : entry.count < LOW_CONFIDENCE_SAMPLES
                              ? 0.55
                              : 1
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>

        <Paper sx={signalStatsCardSx}>
          <Typography sx={{ fontSize: 14, fontWeight: 600, mb: 1.5 }}>
            {t.signalLab.chartDistTitle} ({horizonLabel[horizon]})
          </Typography>
          {!hasDistData ? (
            <Box
              sx={{
                height: 220,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                {t.signalLab.chartNoData}
              </Typography>
            </Box>
          ) : (
            <Box sx={{ height: Math.max(220, regimeHeight) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={distribution}
                  margin={{ top: 8, right: 16, left: -16, bottom: 8 }}
                >
                  <CartesianGrid
                    stroke={gridColor}
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <RechartsTooltip
                    isAnimationActive={false}
                    cursor={{
                      fill: theme.vars.palette.surface.subtle,
                      fillOpacity: 0.6,
                    }}
                    wrapperStyle={{ outline: 'none' }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null
                      const entry = payload[0]
                      const bucket = entry?.payload as
                        { min: number; max: number } | undefined
                      const barColor =
                        bucket && bucket.min >= 0
                          ? upColor
                          : bucket && bucket.max <= 0
                            ? downColor
                            : signalColor
                      return (
                        <ChartTooltipCard
                          title={
                            label !== undefined ? String(label) : undefined
                          }
                          items={[
                            {
                              key: 'count',
                              label: t.signalLab.chartSamples,
                              value: String(Number(entry?.value)),
                              color: barColor,
                              shape: 'bar',
                            },
                          ]}
                        />
                      )
                    }}
                  />
                  <Bar
                    cursor="pointer"
                    onClick={(_, i) =>
                      onSelect('bucket', distribution[i].label)
                    }
                    dataKey="count"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={38}
                  >
                    {distribution.map((bucket) => (
                      <Cell
                        key={bucket.label}
                        fillOpacity={dimmed('bucket', bucket.label) ? 0.2 : 1}
                        fill={
                          bucket.min >= 0
                            ? upColor
                            : bucket.max <= 0
                              ? downColor
                              : signalColor
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Box>
          )}
        </Paper>
      </Box>

      {dailyTrend.length >= 2 && (
        <Paper sx={signalStatsCardSx}>
          <Typography sx={{ fontSize: 14, fontWeight: 600, mb: 1.5 }}>
            {t.signalLab.chartTrendTitle} ({horizonLabel[horizon]})
          </Typography>
          <Box sx={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={dailyTrend}
                margin={{ top: 8, right: 8, left: -12, bottom: 4 }}
              >
                <CartesianGrid
                  stroke={gridColor}
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="rate"
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="count"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine
                  yAxisId="rate"
                  y={50}
                  stroke={axisColor}
                  strokeDasharray="4 4"
                />
                <RechartsTooltip
                  isAnimationActive={false}
                  cursor={{
                    fill: theme.vars.palette.surface.subtle,
                    fillOpacity: 0.5,
                  }}
                  wrapperStyle={{ outline: 'none' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const day = payload[0]?.payload as
                      DailyTrendPoint | undefined
                    if (!day) return null
                    const items: ChartTooltipItem[] = [
                      {
                        key: 'triggers',
                        label: t.signalLab.chartTriggers,
                        value: `${day.total} (${t.signalLab.colEval} ${day.evaluated} · ${t.signalLab.colDirN} ${day.directionalCount})`,
                        color: primaryColor,
                        shape: 'bar',
                        secondary: true,
                      },
                    ]
                    if (day.continuationRate !== null) {
                      items.unshift({
                        key: 'continuation',
                        label: t.signalLab.colCont,
                        value: `${day.continuationRate.toFixed(1)}%`,
                        color: day.continuationRate >= 50 ? upColor : downColor,
                        shape: 'dot',
                      })
                    }
                    if (day.avgDirectionalRet !== null) {
                      items.push({
                        key: 'avgDir',
                        label: t.signalLab.colAvgDir,
                        value: fmtPct(day.avgDirectionalRet, true),
                        color: day.avgDirectionalRet >= 0 ? upColor : downColor,
                        shape: 'dot',
                      })
                    }
                    return <ChartTooltipCard title={day.date} items={items} />
                  }}
                />
                <Bar
                  yAxisId="count"
                  dataKey="total"
                  cursor="pointer"
                  onClick={(_, i) => onSelect('date', dailyTrend[i].date)}
                  fill={primaryColor}
                  fillOpacity={0.28}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={26}
                >
                  {dailyTrend.map((day) => (
                    <Cell
                      key={day.date}
                      fillOpacity={
                        selected?.dimension === 'date'
                          ? selected.key === day.date
                            ? 0.9
                            : 0.18
                          : 0.35
                      }
                    />
                  ))}
                </Bar>
                <Line
                  yAxisId="rate"
                  type="monotone"
                  dataKey="continuationRate"
                  stroke={signalColor}
                  strokeWidth={2}
                  connectNulls
                  dot={{ r: 3, strokeWidth: 0, fill: signalColor }}
                  activeDot={{ r: 4.5, strokeWidth: 0, fill: signalColor }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </Box>
        </Paper>
      )}
    </Stack>
  )
}
