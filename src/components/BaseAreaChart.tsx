import { memo, useCallback, useId, useMemo } from 'react'
import { useMediaQuery } from '@mui/material'
import { useTheme } from '@mui/material/styles'
import {
  ResponsiveContainer,
  AreaChart,
  ComposedChart,
  Area,
  Bar,
  Line,
  ReferenceDot,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
  Label,
} from 'recharts'
import type { LabelProps, TickItem } from 'recharts'

import { useMessages } from '../i18n'
import type { ChartSignalMarker } from '../utils/detailChartHelpers'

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

const MARGIN_DEFAULT = { top: 10, right: 10, left: 0, bottom: 4 } as const
const MARGIN_LABELED = { top: 10, right: 10, left: 0, bottom: 30 } as const
const TOOLTIP_WRAPPER_STYLE = { outline: 'none', zIndex: 10 } as const

function BaseAreaChart({
  data,
  xKey,
  yKey,
  volumeKey,
  secondaryKey,
  secondaryName,
  secondaryStroke,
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
  levelLines,
  alertLines,
  signalMarkers,
  width = '99%',
  height = 300,
}: {
  data: { [key: string]: number | string | undefined }[]
  xKey: string
  yKey: string
  /** When set, volume rides under the series as bars on a hidden axis. */
  volumeKey?: string
  /** Optional second line overlaid on the same Y-axis (e.g. top-trader L/S). */
  secondaryKey?: string
  secondaryName?: string
  secondaryStroke?: string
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
  /** Structural price levels (30D/7D/24H extremes, open); muted reference lines. */
  levelLines?: { y: number; label: string }[]
  /** User-set target price lines; drawn only when inside the visible Y range. */
  alertLines?: { y: number; label: string }[]
  /** Historical signal firing markers snapped onto the chart's X timestamps. */
  signalMarkers?: ChartSignalMarker[]
  width?: number | `${number}%`
  height?: number | `${number}%`
  syncId?: string
  /** How a synced chart finds the point the cursor is on. Defaults to the
   * position in the array, which only holds when the series line up row for
   * row. */
  syncMethod?: SyncMethod
}) {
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

  const isUp = useMemo(() => {
    if (!data?.length) return true
    const first = data.find((row) => row[yKey] !== undefined)?.[yKey]
    let last: number | string | undefined
    for (let i = data.length - 1; i >= 0; i--) {
      if (data[i][yKey] !== undefined) {
        last = data[i][yKey]
        break
      }
    }
    return first !== undefined && last !== undefined
      ? Number(last) > Number(first)
      : true
  }, [data, yKey])

  const color =
    stroke ??
    (isUp
      ? theme.vars.palette.market.upChart
      : theme.vars.palette.market.downChart)
  const resolvedSecondaryStroke =
    secondaryStroke ?? theme.vars.palette.signal.main
  const axisColor = theme.vars.palette.text.secondary
  const volumeColor = theme.vars.palette.text.secondary
  const valueFormatter = tooltipFormatter ?? yDataFormatter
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
  const primaryActiveDot = useMemo(
    () => ({
      r: 3.5,
      strokeWidth: 1.5,
      stroke: theme.vars.palette.background.paper,
      fill: color,
    }),
    [color, theme.vars.palette.background.paper],
  )
  const secondaryActiveDot = useMemo(
    () => ({
      r: 3,
      strokeWidth: 1.5,
      stroke: theme.vars.palette.background.paper,
      fill: resolvedSecondaryStroke,
    }),
    [resolvedSecondaryStroke, theme.vars.palette.background.paper],
  )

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

  const markersByTime = useMemo(() => {
    if (!signalMarkers?.length) return null
    const map = new Map<number, ChartSignalMarker[]>()
    for (const marker of signalMarkers) {
      const bucket = map.get(marker.x)
      if (bucket) bucket.push(marker)
      else map.set(marker.x, [marker])
    }
    return map
  }, [signalMarkers])

  const renderLabel = useCallback(
    ({ index, value, x, y }: LabelProps & { index?: number }) => {
      if (index === data.length - 1 && value !== undefined && value !== null) {
        return (
          <text x={x} y={y} dx={-66} dy={-10} fill={color}>
            {yDataFormatter ? yDataFormatter(Number(value)) : value}
          </text>
        )
      }
    },
    [color, data.length, yDataFormatter],
  )

  const tooltipContent = useCallback(
    ({
      active,
      payload,
      label: rawLabel,
    }: {
      active?: boolean
      payload?: ReadonlyArray<{
        dataKey?: unknown
        name?: unknown
        value?: unknown
      }>
      label?: string | number
    }) => {
      if (!active || !payload?.length) return null
      const title =
        rawLabel === undefined
          ? undefined
          : labelFormatter
            ? labelFormatter(Number(rawLabel))
            : String(rawLabel)

      // Keep the primary series above secondary and volume regardless of
      // SVG paint order (Bar sits before Area so the price line draws on top).
      const rankOf = (key: unknown) => {
        if (volumeKey && key === volumeKey) return 2
        if (secondaryKey && key === secondaryKey) return 1
        return 0
      }
      const ordered = [...payload].sort(
        (a, b) => rankOf(a.dataKey) - rankOf(b.dataKey),
      )

      const items: ChartTooltipItem[] = []
      for (const entry of ordered) {
        const rawVal = entry.value
        if (rawVal === undefined || rawVal === null) continue
        const n = Number(rawVal)
        const isVolume = Boolean(volumeKey && entry.dataKey === volumeKey)
        const isSecondary = Boolean(
          secondaryKey && entry.dataKey === secondaryKey,
        )
        if (isVolume) {
          items.push({
            key: String(entry.dataKey ?? 'volume'),
            label: t.chart.volume,
            value: volumeFormatter ? volumeFormatter(n) : String(rawVal),
            color: volumeColor,
            shape: 'bar',
            secondary: true,
          })
        } else if (isSecondary) {
          items.push({
            key: String(entry.dataKey ?? secondaryKey),
            label: secondaryName ?? String(entry.name ?? secondaryKey),
            value: valueFormatter ? valueFormatter(n) : String(rawVal),
            color: resolvedSecondaryStroke,
            shape: 'dot',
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

      const matchedMarkers =
        rawLabel !== undefined
          ? markersByTime?.get(Number(rawLabel))
          : undefined
      if (matchedMarkers?.length) {
        for (const marker of matchedMarkers) {
          const arrow =
            marker.direction === 'up'
              ? '▲ '
              : marker.direction === 'down'
                ? '▼ '
                : '● '
          const markerColor =
            marker.direction === 'up'
              ? theme.vars.palette.market.upChart
              : marker.direction === 'down'
                ? theme.vars.palette.market.downChart
                : theme.vars.palette.signal.main
          items.push({
            key: `sig-${marker.at}`,
            label: `${arrow}${marker.headline}`,
            value: marker.outcome15m ? `15m ${marker.outcome15m}` : '',
            color: markerColor,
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
    },
    [
      color,
      compactTooltip,
      labelFormatter,
      markersByTime,
      resolvedSecondaryStroke,
      secondaryKey,
      secondaryName,
      t.chart.price,
      t.chart.volume,
      theme.vars.palette.market.downChart,
      theme.vars.palette.market.upChart,
      theme.vars.palette.signal.main,
      valueFormatter,
      valueName,
      volumeColor,
      volumeFormatter,
      volumeKey,
      yKey,
    ],
  )

  const useComposed = Boolean(volumeKey || secondaryKey)
  const valueAxisId = useComposed ? 'value' : undefined
  const Chart = useComposed ? ComposedChart : AreaChart

  return (
    <ResponsiveContainer width={width} height={height}>
      <Chart
        data={data}
        syncId={syncId}
        syncMethod={syncMethod}
        margin={label ? MARGIN_LABELED : MARGIN_DEFAULT}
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
          yAxisId={valueAxisId}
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
          // synced charts feel sluggish as the pointer moves across them.
          isAnimationActive={false}
          offset={14}
          cursor={cursorStyle}
          wrapperStyle={TOOLTIP_WRAPPER_STYLE}
          content={tooltipContent}
        />
        {/* Declared before the area so the stroke crosses over it. */}
        {referenceY !== undefined && (
          <ReferenceLine
            yAxisId={valueAxisId}
            y={referenceY}
            stroke={theme.vars.palette.surface.marker}
            strokeDasharray="3 3"
          />
        )}
        {levelLines?.map((line) => (
          <ReferenceLine
            key={`lvl-${line.y}-${line.label}`}
            yAxisId={valueAxisId}
            y={line.y}
            ifOverflow="hidden"
            stroke={theme.vars.palette.surface.marker}
            strokeOpacity={0.85}
            strokeDasharray="2 3"
            label={{
              value: line.label,
              position: 'insideTopLeft',
              fill: theme.vars.palette.text.secondary,
              fontSize: 10,
            }}
          />
        ))}
        {alertLines?.map((line) => (
          <ReferenceLine
            key={`${line.y}-${line.label}`}
            yAxisId={valueAxisId}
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
          yAxisId={valueAxisId}
          type="monotone"
          dataKey={yKey}
          connectNulls={Boolean(secondaryKey)}
          stroke={color}
          fillOpacity={1}
          fill={`url(#${gradientId})`}
          activeDot={primaryActiveDot}
          label={renderLabel}
          isAnimationActive={false}
        />
        {secondaryKey && (
          <Line
            yAxisId={valueAxisId}
            type="monotone"
            dataKey={secondaryKey}
            connectNulls
            stroke={resolvedSecondaryStroke}
            strokeWidth={1.75}
            strokeDasharray="4 2"
            dot={false}
            activeDot={secondaryActiveDot}
            isAnimationActive={false}
          />
        )}
        {signalMarkers?.map((marker) => {
          const dotFill =
            marker.direction === 'up'
              ? theme.vars.palette.market.upChart
              : marker.direction === 'down'
                ? theme.vars.palette.market.downChart
                : theme.vars.palette.signal.main
          return (
            <ReferenceDot
              key={`dot-${marker.at}`}
              yAxisId={valueAxisId}
              x={marker.x}
              y={marker.y}
              r={marker.tier === 'high' ? 4.5 : 3.25}
              fill={dotFill}
              stroke={
                marker.tier === 'high'
                  ? theme.vars.palette.signal.main
                  : theme.vars.palette.background.paper
              }
              strokeWidth={marker.tier === 'high' ? 1.75 : 1.25}
              ifOverflow="hidden"
            />
          )
        })}
      </Chart>
    </ResponsiveContainer>
  )
}

export default memo(BaseAreaChart)
