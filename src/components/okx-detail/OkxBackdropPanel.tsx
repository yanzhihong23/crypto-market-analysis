import { Box, Stack, Typography } from '@mui/material'

import useOkxBackdrop from '../../hooks/useOkxBackdrop'
import { numericFont } from '../../fonts'
import { useMessages } from '../../i18n'
import { type Backdrop, isMonthRungReading } from '../../utils/backdrop'

const formatExcess = (points: number) =>
  `${points > 0 ? '+' : ''}${points.toFixed(1)}%`

function ExcessValue({ points }: { points: number }) {
  return (
    <Typography
      sx={{
        fontSize: 13,
        textAlign: 'right',
        ...numericFont,
        color:
          points === 0
            ? 'text.secondary'
            : points > 0
              ? 'market.up'
              : 'market.down',
      }}
    >
      {formatExcess(points)}
    </Typography>
  )
}

/**
 * Medium-term backdrop panel shown beside the multi-timeframe ladder in the
 * detail dialog.
 */
export default function OkxBackdropPanel({
  instId,
  fallbackBackdrop,
}: {
  instId: string
  fallbackBackdrop?: Backdrop | null
}) {
  const storeBackdrop = useOkxBackdrop(instId)
  const hasStoreBackdrop =
    storeBackdrop.relative !== null ||
    storeBackdrop.readings.length > 0 ||
    storeBackdrop.rangePosition !== null
  const backdrop =
    hasStoreBackdrop || !fallbackBackdrop ? storeBackdrop : fallbackBackdrop
  const t = useMessages()
  const readings = backdrop.readings.filter(
    (reading) => !isMonthRungReading(reading),
  )

  return (
    <Box>
      <Typography sx={{ fontSize: 13, fontWeight: 600, mb: 1 }}>
        {t.backdrop.title}
      </Typography>

      {!backdrop.relative && !readings.length ? (
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {t.backdrop.pending}
        </Typography>
      ) : (
        <Stack sx={{ gap: 1.25 }}>
          {backdrop.relative && (
            <Stack
              direction="row"
              sx={{
                alignItems: 'baseline',
                flexWrap: 'wrap',
                columnGap: 1,
                rowGap: 0.5,
              }}
            >
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                {t.backdrop.relativeLabel}
              </Typography>
              <Stack direction="row" sx={{ alignItems: 'baseline', gap: 0.5 }}>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  {t.backdrop.relativeWindow30d}
                </Typography>
                <ExcessValue points={backdrop.relative.excess30d} />
              </Stack>
              <Box
                component="span"
                aria-hidden
                sx={{ fontSize: 12, color: 'text.secondary', opacity: 0.45 }}
              >
                ·
              </Box>
              <Stack direction="row" sx={{ alignItems: 'baseline', gap: 0.5 }}>
                <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                  {t.backdrop.relativeWindow7d}
                </Typography>
                <ExcessValue points={backdrop.relative.excess7d} />
              </Stack>
            </Stack>
          )}

          {readings.length > 0 && (
            <Stack sx={{ gap: 1 }}>
              {readings.map((reading) => (
                <Stack
                  key={reading.kind}
                  sx={{
                    gap: 0.25,
                    pl: 1.25,
                    borderLeft: '2px solid',
                    borderColor: 'surface.marker',
                  }}
                >
                  <Typography
                    sx={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: 'text.primary',
                      lineHeight: 1.35,
                      ...numericFont,
                    }}
                  >
                    {reading.label}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: 12,
                      color: 'text.secondary',
                      lineHeight: 1.45,
                    }}
                  >
                    {reading.detail}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          )}
        </Stack>
      )}
    </Box>
  )
}
