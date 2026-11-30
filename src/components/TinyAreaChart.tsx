import { memo, useId, useMemo } from 'react'
import { Box } from '@mui/material'
import { useTheme } from '@mui/material/styles'

const VIEWBOX_WIDTH = 300
const VIEWBOX_HEIGHT = 100
/** Vertical padding in viewBox units so the 1.5px stroke never clips at top/bottom. */
const PAD_Y = 2

interface Point {
  x: number
  y: number
}

/**
 * Fritsch–Carlson monotone cubic spline path — matches Recharts' `monotone`
 * curve without overshooting local extrema, rendered as a single SVG path.
 */
function buildMonotoneLinePath(points: Point[]): string {
  const n = points.length
  if (n === 0) return ''
  if (n === 1) {
    const y = points[0].y.toFixed(2)
    return `M0 ${y} L${VIEWBOX_WIDTH} ${y}`
  }

  const dx = new Float64Array(n - 1)
  const dy = new Float64Array(n - 1)
  const slope = new Float64Array(n - 1)

  for (let i = 0; i < n - 1; i++) {
    dx[i] = points[i + 1].x - points[i].x
    dy[i] = points[i + 1].y - points[i].y
    slope[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0
  }

  const m = new Float64Array(n)
  m[0] = slope[0]
  m[n - 1] = slope[n - 2]

  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      m[i] = 0
    } else {
      const w1 = dx[i - 1] + 2 * dx[i]
      const w2 = 2 * dx[i - 1] + dx[i]
      m[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i])
    }
  }

  const parts: string[] = [
    `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`,
  ]
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    const c1x = points[i].x + h
    const c1y = points[i].y + m[i] * h
    const c2x = points[i + 1].x - h
    const c2y = points[i + 1].y - m[i + 1] * h
    parts.push(
      `C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${points[i + 1].x.toFixed(2)} ${points[i + 1].y.toFixed(2)}`,
    )
  }
  return parts.join(' ')
}

/**
 * Lightweight native SVG sparkline for grid cards.
 *
 * Replaces a full Recharts `<ResponsiveContainer><ComposedChart>` per card:
 * zero ResizeObservers, zero animation state updates, one `<path>` for the
 * price curve, one for its fill, and one merged `<path>` for all volume bars.
 * Keeps Recharts out of the initial `/` bundle altogether.
 */
function TinyAreaChart({
  data,
  yKey,
  volumeKey,
  width = '100%',
  height = 100,
}: {
  data: { [key: string]: number | string }[]
  xKey: string
  yKey: string
  /**
   * When set, volume rides under the series as a background histogram: no axis,
   * no tooltip, no scale. At this size a bar cannot be read as a figure — the
   * card carries the day's total as a chip for that — so this is only here to
   * say which stretch of the session the trading happened in.
   */
  volumeKey?: string
  label?: string
  width?: number | `${number}%`
  height?: number | `${number}%`
}) {
  const theme = useTheme()
  // Unique per instance: with a fixed id, every chart on the page resolves to
  // the first one's <defs>. Colons are stripped for the url() reference.
  const gradientId = `area-${useId().replace(/:/g, '')}`

  const geometry = useMemo(() => {
    if (!data?.length) return null

    const values: number[] = []
    const volumes: number[] = []
    for (const row of data) {
      const v = Number(row[yKey])
      if (!Number.isFinite(v)) continue
      values.push(v)
      if (volumeKey) {
        const vol = Number(row[volumeKey])
        volumes.push(Number.isFinite(vol) && vol > 0 ? vol : 0)
      }
    }

    if (!values.length) return null

    const open = values[0]
    const last = values[values.length - 1]
    const isUp = last >= open

    let min = Infinity
    let max = -Infinity
    for (const v of values) {
      if (v < min) min = v
      if (v > max) max = v
    }

    const span = max - min
    const usableHeight = VIEWBOX_HEIGHT - PAD_Y * 2
    const toY = (v: number) =>
      span > 0 ? PAD_Y + ((max - v) / span) * usableHeight : VIEWBOX_HEIGHT / 2

    const count = values.length
    const stepX = count > 1 ? VIEWBOX_WIDTH / (count - 1) : VIEWBOX_WIDTH
    const points: Point[] = values.map((v, index) => ({
      x: count > 1 ? index * stepX : VIEWBOX_WIDTH / 2,
      y: toY(v),
    }))

    const linePath = buildMonotoneLinePath(points)
    const areaPath =
      count === 1
        ? `M0 ${points[0].y.toFixed(2)} L${VIEWBOX_WIDTH} ${points[0].y.toFixed(2)} L${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT} L0 ${VIEWBOX_HEIGHT} Z`
        : `${linePath} L${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT} L0 ${VIEWBOX_HEIGHT} Z`

    const openY = toY(open)

    let volumePath = ''
    if (volumeKey && volumes.length) {
      let peak = 0
      for (const vol of volumes) {
        if (vol > peak) peak = vol
      }
      if (peak > 0) {
        // Four times the peak parks the tallest bar a quarter of the way up,
        // matching the previous Recharts `[0, peak * 4]` volume domain.
        const maxBarHeight = VIEWBOX_HEIGHT / 4
        const slotWidth = VIEWBOX_WIDTH / volumes.length
        const barWidth = Math.max(0.8, slotWidth * 0.72)
        const offset = (slotWidth - barWidth) / 2
        const bars: string[] = []
        for (let i = 0; i < volumes.length; i++) {
          const vol = volumes[i]
          if (vol <= 0) continue
          const h = (vol / peak) * maxBarHeight
          const x = (i * slotWidth + offset).toFixed(2)
          const y = (VIEWBOX_HEIGHT - h).toFixed(2)
          bars.push(
            `M${x} ${VIEWBOX_HEIGHT}V${y}h${barWidth.toFixed(2)}V${VIEWBOX_HEIGHT}Z`,
          )
        }
        volumePath = bars.join('')
      }
    }

    return { isUp, linePath, areaPath, openY, volumePath }
  }, [data, yKey, volumeKey])

  const color =
    !geometry || geometry.isUp
      ? theme.vars.palette.market.upChart
      : theme.vars.palette.market.downChart

  return (
    <Box
      sx={{
        width,
        height,
        display: 'block',
        overflow: 'hidden',
      }}
    >
      {geometry && (
        <svg
          viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
          preserveAspectRatio="none"
          width="100%"
          height="100%"
          aria-hidden="true"
          style={{ display: 'block' }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.35} />
              <stop offset="95%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <line
            x1={0}
            x2={VIEWBOX_WIDTH}
            y1={geometry.openY}
            y2={geometry.openY}
            stroke={theme.vars.palette.surface.marker}
            strokeWidth={1}
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
          {geometry.volumePath && (
            <path
              d={geometry.volumePath}
              fill={theme.vars.palette.text.secondary}
              fillOpacity={0.25}
            />
          )}
          <path d={geometry.areaPath} fill={`url(#${gradientId})`} />
          <path
            d={geometry.linePath}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
    </Box>
  )
}

export default memo(TinyAreaChart)
