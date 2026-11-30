import { useEffect, useId, useMemo, useState } from 'react'
import { useMediaQuery } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import {
  ResponsiveContainer,
  AreaChart,
  ComposedChart,
  Area,
  Bar,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
  Label,
} from 'recharts'
import type { LabelProps, TickItem } from 'recharts'

import { useMessages } from '../i18n'

import ChartTooltipCard, { type ChartTooltipItem } from './ChartTooltip'

/**
 * Same gate as `TickerContainer`: true hover with a mouse / trackpad — not a
 * finger that leaves sticky :hover while the dialog scrolls.
 */
const FINE_POINTER_QUERY = '(hover: hover) and (pointer: fine)'

/**
 * Recharts does not export the type; this is the shape of the callback form,
 * narrowed to the one field of the source chart's state a caller here needs.
 */
export type SyncMethod = (
  ticks: ReadonlyArray<TickItem>,
  data: { activeLabel: string | number | undefined },
) => number

export default function BaseAreaChart({
  data,
  xKey,
  yKey,
  volumeKey,
  label,
  syncId,
  syncMethod,
  xDataFormatter,
  xTooltipFormatter,
  yDataFormatter,
  tooltipFormatter,
  volumeFormatter,
  valueName,
  stroke,
  referenceY,
  alertLines,
  width = '99%',
  height = 300,
}: {
  data: { [key: string]: number | string }[]
  xKey: string
  yKey: string
  /** When set, volume rides under the series as bars on a hidden axis. */
  volumeKey?: string
  label?: string
  /** For an x value that is not already what the axis should read, e.g. a raw
   * timestamp. It labels the tooltip too, unless `xTooltipFormatter` says
   * otherwise. */
  xDataFormatter?: (val: number) => string
  /**
   * How the tooltip names the moment, when the axis's own reading leaves out
   * what a single point needs. Axis labels only have to say what changes across
   * the window, so a day of quarter-hour candles is ticked `22:00` — which is
   * an hour, not a date, the moment the cursor is on one of them.
   */
  xTooltipFormatter?: (val: number) => string
  yDataFormatter?: (val: number) => string
  /**
   * How the tooltip reads a value, when the axis's own reading is too coarse
   * for a single figure — a compact scale says `31.2k` whether open interest
   * moved by a hundred contracts or not at all. Defaults to the axis's.
   */
  tooltipFormatter?: (val: number) => string
  /** How the tooltip reads volume when `volumeKey` is set. */
  volumeFormatter?: (val: number) => string
  /**
   * What the tooltip calls the series. Without one it falls back to the data
   * key, and a chart of open interest reads `value : 31,881.69` — the shape of
   * the row this app happens to hand recharts, not the reading.
   */
  valueName?: string
  /**
   * Overrides the red/green the series would otherwise take from its own
   * direction. Anything that is not a price has to pass one: on this palette
   * red and green mean the market moved, and a rising long/short ratio is not
   * the market moving.
   */
  stroke?: string
  /** A level the series is read against, e.g. zero for a funding rate. */
  referenceY?: number
  /** User-set target price lines; drawn only when inside the visible Y range. */
  alertLines?: { y: number; label: string }[]
  width?: number | `${number}%`
  height?: number | `${number}%`
  syncId?: string
  /** How a synced chart finds the point the cursor is on. Defaults to the
   * position in the array, which only holds when the series line up row for
   * row. */
  syncMethod?: SyncMethod
}) {
  const [isUp, setIsUp] = useState(true)
  const theme = useTheme()
  const t = useMessages()
  // Hover tooltip only where a fine pointer can leave again. Touch scroll over
  // the chart otherwise sticks the crosshair and the box the way sticky :hover
  // stuck the card action bar — recharts' click trigger reads a separate
  // interaction slot, so a finger drag that never clicks never opens it.
  const finePointer = useMediaQuery(FINE_POINTER_QUERY)
  // Narrow viewport: the default recharts box eats a third of a phone chart.
  const compactTooltip = useMediaQuery(theme.breakpoints.down('sm'))
  // Unique per instance: a fixed id makes every chart on the page resolve to
  // the first one's <defs>.
  const gradientId = `area-${useId().replace(/:/g, '')}`
  const color =
    stroke ??
    (isUp
      ? theme.vars.palette.market.upChart
      : theme.vars.palette.market.downChart)
  const axisColor = theme.vars.palette.text.secondary
  // Not `surface.marker`, which is pitched to stay visible on the subtle fill
  // and all but vanishes on the chart's own background — and recharts colours
  // the tooltip's volume row by this same value, where a hairline grey is not
  // a colour a number can be read in.
  const volumeColor = theme.vars.palette.text.secondary
  const valueFormatter = tooltipFormatter ?? yDataFormatter
  const labelFormatter = xTooltipFormatter ?? xDataFormatter
  // Axes are chrome, not data. At the inherited size a sub-cent price needs
  // more than a fifth of a small chart's width just to print its own scale.
  const tickStyle = { fill: axisColor, fontSize: 11 }

  // Concrete numbers only: a domain callback that recharts re-invokes on every
  // layout pass was enough to hang the renderer when the price chart hosted
  // volume bars (Chrome error code 5 / OOM).
  const volumeDomain = useMemo((): [number, number] | undefined => {
    if (!volumeKey || !data.length) return undefined
    let peak = 0
    for (const row of data) {
      const n = Number(row[volumeKey])
      if (Number.isFinite(n) && n > peak) peak = n
    }
    return [0, (peak || 1) * 4]
  }, [data, volumeKey])

  const renderLabel = ({
    index,
    value,
    x,
    y,
  }: LabelProps & { index?: number }) => {
    if (index === data.length - 1) {
      return (
        <text x={x} y={y} dx={-66} dy={-10} fill={color}>
          {yDataFormatter ? yDataFormatter(Number(value)) : value}
        </text>
      )
    }
  }

  useEffect(() => {
    if (!data?.length) return
    setIsUp(Number(data[data.length - 1][yKey]) > Number(data[0][yKey]))
  }, [data, yKey])

  const Chart = volumeKey ? ComposedChart : AreaChart

  return (
    <ResponsiveContainer width={width} height={height}>
      <Chart
        data={data}
        syncId={syncId}
        syncMethod={syncMethod}
        // The bottom margin is the caption's room, and only the caption's: the
        // axis reserves its own height. Charts that pass no `label` were each
        // holding thirty empty pixels under their ticks, which on a dialog
        // stacking four of them read as the sections having drifted apart.
        margin={{ top: 10, right: 10, left: 0, bottom: label ? 30 : 4 }}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={color} stopOpacity={0.35} />
            <stop offset="95%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        {/* Recharts defaults its axes to a fixed grey that all but disappears
            against the dark scheme's background. */}
        <XAxis
          dataKey={xKey}
          stroke={axisColor}
          tick={tickStyle}
          tickFormatter={xDataFormatter}
        >
          <Label value={label} offset={10} position="bottom" fill={axisColor} />
        </XAxis>
        <YAxis
          yAxisId={volumeKey ? 'value' : undefined}
          type="number"
          domain={['auto', 'auto']}
          tickFormatter={yDataFormatter}
          stroke={axisColor}
          tick={tickStyle}
          // Measure the rendered tick labels instead of reserving a fixed slot
          // wide enough for an 8-digit sub-cent price on every chart, which
          // left 40–55px of empty margin beside short scales like `34k` or `3.15`.
          width="auto"
        />
        {/* Hidden scale: bars sit in the bottom quarter so they never crowd the
            price stroke. Four times the peak keeps that ratio without a second
            visible axis. */}
        {volumeKey && volumeDomain && (
          <YAxis
            yAxisId="volume"
            orientation="right"
            domain={volumeDomain}
            allowDataOverflow
            hide
          />
        )}
        <Tooltip
          // Fine pointer: hover. Touch: tap to inspect — scroll never arms it.
          trigger={finePointer ? 'hover' : 'click'}
          // Instant cursor tracking: Recharts' 400ms default tween makes
          // three synced charts feel sluggish as the pointer moves across them.
          isAnimationActive={false}
          offset={14}
          cursor={{
            stroke: theme.vars.palette.surface.marker,
            strokeWidth: 1,
            strokeDasharray: '3 3',
          }}
          wrapperStyle={{ outline: 'none', zIndex: 10 }}
          content={({ active, payload, label: rawLabel }) => {
            if (!active || !payload?.length) return null
            const title =
              rawLabel === undefined
                ? undefined
                : labelFormatter
                  ? labelFormatter(Number(rawLabel))
                  : String(rawLabel)

            // Keep the primary series above volume regardless of SVG paint
            // order (Bar sits before Area so the price line draws on top).
            const ordered = [...payload].sort((a, b) => {
              const aIsVol = Boolean(volumeKey && a.dataKey === volumeKey)
              const bIsVol = Boolean(volumeKey && b.dataKey === volumeKey)
              return Number(aIsVol) - Number(bIsVol)
            })

            const items: ChartTooltipItem[] = []
            for (const entry of ordered) {
              const rawVal = entry.value
              if (rawVal === undefined || rawVal === null) continue
              const n = Number(rawVal)
              const isVolume = Boolean(volumeKey && entry.dataKey === volumeKey)
              if (isVolume) {
                items.push({
                  key: String(entry.dataKey ?? 'volume'),
                  label: t.chart.volume,
                  value: volumeFormatter ? volumeFormatter(n) : String(rawVal),
                  color: volumeColor,
                  shape: 'bar',
                  secondary: true,
                })
              } else {
                items.push({
                  key: String(entry.dataKey ?? yKey),
                  label:
                    valueName ??
                    (volumeKey ? t.chart.price : String(entry.name ?? yKey)),
                  value: valueFormatter ? valueFormatter(n) : String(rawVal),
                  color,
                  shape: 'dot',
                })
              }
            }

            return (
              <ChartTooltipCard
                title={title}
                items={items}
                compact={compactTooltip}
              />
            )
          }}
        />
        {/* Declared before the area so the stroke crosses over it. */}
        {referenceY !== undefined && (
          <ReferenceLine
            yAxisId={volumeKey ? 'value' : undefined}
            y={referenceY}
            stroke={theme.vars.palette.surface.marker}
            strokeDasharray="3 3"
          />
        )}
        {alertLines?.map((line) => (
          <ReferenceLine
            key={`${line.y}-${line.label}`}
            yAxisId={volumeKey ? 'value' : undefined}
            y={line.y}
            ifOverflow="hidden"
            stroke={theme.vars.palette.signal.main}
            strokeDasharray="4 3"
            label={{
              value: line.label,
              position: 'insideTopRight',
              fill: theme.vars.palette.signal.main,
              fontSize: 11,
            }}
          />
        ))}
        {volumeKey && (
          <Bar
            yAxisId="volume"
            dataKey={volumeKey}
            fill={volumeColor}
            fillOpacity={0.55}
            isAnimationActive={false}
            maxBarSize={8}
          />
        )}
        <Area
          yAxisId={volumeKey ? 'value' : undefined}
          type="monotone"
          dataKey={yKey}
          stroke={color}
          fillOpacity={1}
          fill={`url(#${gradientId})`}
          activeDot={{
            r: 3.5,
            strokeWidth: 1.5,
            stroke: theme.vars.palette.background.paper,
            fill: color,
          }}
          label={renderLabel}
          isAnimationActive={!volumeKey}
        />
      </Chart>
    </ResponsiveContainer>
  )
}
