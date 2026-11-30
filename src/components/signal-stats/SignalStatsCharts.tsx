import { Box, Paper, Typography, useTheme } from '@mui/material'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { useMessages } from '../../i18n'
import type {
  AnalyticsReport,
  OutcomeHorizon,
} from '../../utils/signalAnalytics'
import ChartTooltipCard from '../ChartTooltip'

import { signalStatsCardSx } from './shared'

export interface RegimeChartDatum {
  name: string
  continuation: number
  avgDir: number
  count: number
}

export default function SignalStatsCharts({
  regimeChartData,
  distribution,
  horizon,
}: {
  regimeChartData: RegimeChartDatum[]
  distribution: AnalyticsReport['distribution']
  horizon: OutcomeHorizon
}) {
  const t = useMessages()
  const theme = useTheme()

  const upColor = theme.vars.palette.market.up
  const downColor = theme.vars.palette.market.down
  const signalColor = theme.vars.palette.signal.main
  const gridColor = theme.vars.palette.surface.border
  const axisColor = theme.vars.palette.text.secondary

  return (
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
          {t.signalLab.chartRegimeTitle} ({horizon})
        </Typography>
        <Box sx={{ height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={regimeChartData}
              margin={{ top: 8, right: 16, left: -12, bottom: 8 }}
            >
              <CartesianGrid
                stroke={gridColor}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: axisColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fill: axisColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                unit="%"
              />
              <ReferenceLine y={50} stroke={axisColor} strokeDasharray="4 4" />
              <RechartsTooltip
                isAnimationActive={false}
                cursor={{
                  fill: theme.vars.palette.surface.subtle,
                  fillOpacity: 0.6,
                }}
                wrapperStyle={{ outline: 'none' }}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null
                  const val = Number(payload[0]?.value)
                  return (
                    <ChartTooltipCard
                      title={label !== undefined ? String(label) : undefined}
                      items={[
                        {
                          key: 'continuation',
                          label: t.signalLab.colCont,
                          value: `${val.toFixed(1)}%`,
                          color: val >= 50 ? upColor : downColor,
                          shape: 'bar',
                        },
                      ]}
                    />
                  )
                }}
              />
              <Bar dataKey="continuation" radius={[6, 6, 0, 0]} maxBarSize={38}>
                {regimeChartData.map((entry) => (
                  <Cell
                    key={entry.name}
                    fill={entry.continuation >= 50 ? upColor : downColor}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Box>
      </Paper>

      <Paper sx={signalStatsCardSx}>
        <Typography sx={{ fontSize: 14, fontWeight: 600, mb: 1.5 }}>
          {t.signalLab.chartDistTitle} ({horizon})
        </Typography>
        <Box sx={{ height: 240 }}>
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
                      title={label !== undefined ? String(label) : undefined}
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
              <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={38}>
                {distribution.map((bucket) => (
                  <Cell
                    key={bucket.label}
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
      </Paper>
    </Box>
  )
}
