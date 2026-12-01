import { Box, Stack, Tooltip, Typography, type Theme } from '@mui/material'
import { memo, useCallback, useMemo, type CSSProperties } from 'react'

import { numericFont } from '../fonts'
import { useMessages } from '../i18n'

const MARKER_WIDTH = 3
/** Quantize track positions to 0.25% (~0.5px on a 220px card) so sub-pixel price jitter skips DOM style writes. */
const POSITION_STEPS = 400

const quantizeRatio = (ratio: number | null): number | null =>
  ratio === null ? null : Math.round(ratio * POSITION_STEPS) / POSITION_STEPS

const rootSx = { gap: 0.75 } as const
const labelsRowSx = {
  alignItems: 'baseline',
  justifyContent: 'space-between',
} as const
const boundLabelSx = [
  { fontSize: 12, color: 'text.secondary' },
  ...(Array.isArray(numericFont) ? numericFont : [numericFont]),
]
const dayTrackSx = {
  position: 'relative',
  height: 3,
  borderRadius: 1.5,
  backgroundColor: 'surface.subtle',
} as const
const changeBarBaseSx = {
  position: 'absolute',
  top: 0,
  left: 'var(--change-left)',
  width: 'var(--change-width)',
  height: '100%',
  borderRadius: 'inherit',
} as const
const changeBarUpSx = {
  ...changeBarBaseSx,
  backgroundColor: 'market.up',
} as const
const changeBarDownSx = {
  ...changeBarBaseSx,
  backgroundColor: 'market.down',
} as const
const referenceMarkerSx = (theme: Theme) => ({
  position: 'absolute',
  top: -1,
  left: 'var(--marker-left)',
  width: MARKER_WIDTH,
  height: 5,
  borderRadius: 1,
  backgroundColor: 'surface.marker',
  // The same ring the live marker carries, for the same reason it needs one
  // more than it used to: this mark spends most of its life inside the
  // coloured run now, and a neutral grey on a saturated up/down fill was the
  // one thing on the track you had to hunt for. Against the ring it reads as a
  // notch cut into the run, which is also what it means — the traded average
  // splits the session's travel in two.
  boxShadow: `0 0 0 1.5px ${theme.vars.palette.background.paper}`,
})
const liveMarkerUpSx = (theme: Theme) => ({
  position: 'absolute',
  top: -2,
  left: 'var(--marker-left)',
  width: MARKER_WIDTH,
  height: 7,
  borderRadius: 1,
  backgroundColor: 'market.up',
  // Separates the marker from the track behind it at this size.
  boxShadow: `0 0 0 1.5px ${theme.vars.palette.background.paper}`,
})
const liveMarkerDownSx = (theme: Theme) => ({
  position: 'absolute',
  top: -2,
  left: 'var(--marker-left)',
  width: MARKER_WIDTH,
  height: 7,
  borderRadius: 1,
  backgroundColor: 'market.down',
  boxShadow: `0 0 0 1.5px ${theme.vars.palette.background.paper}`,
})
const monthTrackSx = {
  position: 'relative',
  height: 2,
  mt: -0.25,
  borderRadius: 1,
  // The same surface as the track above, not a fainter one. Held back by being
  // thinner and by carrying no colour; dimming it as well left the marker
  // looking like a stray dot rather than a position on something, which is the
  // one thing it has to be.
  backgroundColor: 'surface.subtle',
} as const
const monthMarkerSx = {
  position: 'absolute',
  top: -1,
  left: 'var(--marker-left)',
  width: MARKER_WIDTH,
  height: 4,
  borderRadius: 1,
  backgroundColor: 'surface.marker',
} as const

/**
 * The 24h range used to be plain text, which left the reader to work out where
 * the current price sat inside it. The track answers that at a glance: hard
 * left means the price is pinned to the low, hard right means it is at the high.
 */
function PriceRange({
  low,
  high,
  last,
  open,
  reference,
  up,
  monthPosition,
  monthLabel,
}: {
  low: string
  high: string
  last: string
  /**
   * Where the session opened. Given one, the track fills between it and the
   * live price, and that fill is the change: which way it points is the
   * direction, how much of the range it covers is the size.
   */
  open?: string
  /** Optional secondary value, such as a 24h weighted average. */
  reference?: string
  up?: boolean
  /**
   * Where the price sits in a longer range, 0 to 1, drawn as a second track
   * under the first.
   *
   * The day inside the month, in the idiom the card already uses for the day.
   * It cannot share the track above it — the two are different scales, and a
   * marker placed by one would be in the wrong place on the other — but it can
   * share the shape, which is what makes it readable without being learned.
   *
   * Carries no direction colour. Green and red on this card answer "which way",
   * and where a price sits in its month is not a which-way; the neutral marker
   * is the point rather than a compromise.
   */
  monthPosition?: number | null
  monthLabel?: string
}) {
  const t = useMessages()

  const positionOf = useCallback(
    (value: string | undefined) => {
      const lo = Number(low)
      const hi = Number(high)
      const cur = Number(value)
      if (
        value === undefined ||
        !Number.isFinite(lo) ||
        !Number.isFinite(hi) ||
        !Number.isFinite(cur)
      ) {
        return null
      }
      // A flat 24h leaves nowhere meaningful to put the marker.
      if (hi <= lo) return 0.5
      return Math.min(Math.max((cur - lo) / (hi - lo), 0), 1)
    },
    [low, high],
  )

  const position = quantizeRatio(positionOf(last))
  const referencePosition = quantizeRatio(positionOf(reference))
  const openPosition = quantizeRatio(positionOf(open))
  const clampedMonthPosition =
    monthPosition !== null && monthPosition !== undefined
      ? quantizeRatio(Math.min(Math.max(monthPosition, 0), 1))
      : null

  // Nudged back by its own width at the far end so a marker stays inside the
  // track when the price is sitting on the high.
  //
  // This rides in on a custom property set through the plain `style` attribute
  // rather than through `sx` (so emotion never mints new stylesheet rules) and
  // without CSS `transition` on `left`/`width`: retargeting 300ms layout
  // transitions on every live tick never let them finish and forced continuous
  // WebKit style/layout/CSSTransition churn across the entire board.
  const positionStyle = useMemo<CSSProperties | undefined>(
    () =>
      position === null
        ? undefined
        : ({
            '--marker-left': `calc(${position * 100}% - ${position * MARKER_WIDTH}px)`,
          } as CSSProperties),
    [position],
  )

  const referenceStyle = useMemo<CSSProperties | undefined>(
    () =>
      referencePosition === null
        ? undefined
        : ({
            '--marker-left': `calc(${referencePosition * 100}% - ${referencePosition * MARKER_WIDTH}px)`,
          } as CSSProperties),
    [referencePosition],
  )

  const monthStyle = useMemo<CSSProperties | undefined>(
    () =>
      clampedMonthPosition === null
        ? undefined
        : ({
            '--marker-left': `calc(${clampedMonthPosition * 100}% - ${clampedMonthPosition * MARKER_WIDTH}px)`,
          } as CSSProperties),
    [clampedMonthPosition],
  )

  // The run between the open and the live price, in the same coordinates as the
  // markers so its far end lands under the one it reaches. A flat session
  // leaves it one marker wide rather than nothing, which is the honest reading:
  // the price is where it opened.
  const changeStyle = useMemo<CSSProperties | undefined>(() => {
    if (openPosition === null || position === null) return undefined
    const start = Math.min(openPosition, position)
    const span = Math.abs(position - openPosition)
    return {
      '--change-left': `calc(${start * 100}% - ${start * MARKER_WIDTH}px)`,
      '--change-width': `calc(${span * 100}% - ${
        span * MARKER_WIDTH - MARKER_WIDTH
      }px)`,
    } as CSSProperties
  }, [openPosition, position])

  return (
    <Stack sx={rootSx}>
      <Stack direction="row" sx={labelsRowSx}>
        <Typography sx={boundLabelSx}>{low}</Typography>
        <Typography sx={boundLabelSx}>{high}</Typography>
      </Stack>
      <Box role="presentation" sx={dayTrackSx}>
        {changeStyle && (
          <Tooltip title={t.priceRange.open(open!)} arrow>
            <Box
              style={changeStyle}
              sx={up ? changeBarUpSx : changeBarDownSx}
            />
          </Tooltip>
        )}
        {referenceStyle && (
          <Tooltip title={t.priceRange.weightedAverage(reference!)} arrow>
            <Box style={referenceStyle} sx={referenceMarkerSx} />
          </Tooltip>
        )}
        {positionStyle && (
          <Box
            style={positionStyle}
            sx={up ? liveMarkerUpSx : liveMarkerDownSx}
          />
        )}
      </Box>

      {/* The month, thinner and dimmer than the day above it, and without the
          labels that track carries: a second pair of numbers on a card this
          narrow would be read as a second price rather than as a horizon. What
          it is for is the shape — a marker pinned to one end of this while the
          one above it wanders says the day is happening somewhere that matters. */}
      {monthStyle && (
        <Tooltip
          title={monthLabel ?? ''}
          arrow
          disableHoverListener={!monthLabel}
        >
          <Box role="presentation" sx={monthTrackSx}>
            <Box style={monthStyle} sx={monthMarkerSx} />
          </Box>
        </Tooltip>
      )}
    </Stack>
  )
}

export default memo(PriceRange)
