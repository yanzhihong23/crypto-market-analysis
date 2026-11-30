import { Box, Stack, Typography } from '@mui/material'

import { numericFont } from '../fonts'

export interface ChartTooltipItem {
  key: string
  label: string
  value: string
  color?: string
  /** Distinguishes volume/histogram bars from line/area series. */
  shape?: 'dot' | 'bar'
  /** Muted secondary series (e.g. volume bars under a price stroke). */
  secondary?: boolean
}

/**
 * Compact, theme-aware tooltip surface shared by all Recharts views.
 *
 * Replaces Recharts' unstyled default box — which inherited browser 16px type
 * and generous vertical padding that swallowed half of a 150px synced chart —
 * with a tight key-value readout in tabular numerals that tracks the cursor
 * cleanly in both light and dark schemes.
 */
export default function ChartTooltipCard({
  title,
  items,
  compact = false,
}: {
  title?: string
  items: ChartTooltipItem[]
  compact?: boolean
}) {
  if (!items.length) return null

  return (
    <Box
      sx={(theme) => ({
        px: compact ? 1 : 1.25,
        py: compact ? 0.625 : 0.75,
        borderRadius: compact ? '8px' : '10px',
        border: `1px solid ${theme.vars.palette.surface.border}`,
        // Slight translucency lets the grid/curve peek through beneath the
        // floating card without dropping text contrast.
        backgroundColor: theme.vars.palette.background.paper,
        '@supports (background-color: color-mix(in srgb, white 50%, transparent))':
          {
            backgroundColor: `color-mix(in srgb, ${theme.vars.palette.background.paper} 92%, transparent)`,
            backdropFilter: 'blur(8px)',
          },
        boxShadow: theme.vars.palette.surface.shadow,
        pointerEvents: 'none',
        minWidth: compact ? 112 : 136,
      })}
    >
      {title !== undefined && title !== '' && (
        <Typography
          sx={{
            fontSize: 11,
            lineHeight: 1.3,
            color: 'text.secondary',
            mb: 0.5,
            whiteSpace: 'nowrap',
            ...numericFont,
          }}
        >
          {title}
        </Typography>
      )}
      <Stack sx={{ gap: 0.375 }}>
        {items.map((item) => (
          <Stack
            key={item.key}
            direction="row"
            sx={{
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: compact ? 1.25 : 2,
              whiteSpace: 'nowrap',
            }}
          >
            <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
              {item.color && (
                <Box
                  aria-hidden
                  sx={{
                    width: item.shape === 'bar' ? 5 : 6,
                    height: item.shape === 'bar' ? 8 : 6,
                    borderRadius: item.shape === 'bar' ? '1.5px' : '50%',
                    backgroundColor: item.color,
                    opacity: item.secondary ? 0.65 : 1,
                    flexShrink: 0,
                  }}
                />
              )}
              <Typography
                component="span"
                sx={{
                  fontSize: compact ? 11 : 12,
                  lineHeight: 1.35,
                  color: 'text.secondary',
                }}
              >
                {item.label}
              </Typography>
            </Stack>
            <Typography
              component="span"
              sx={{
                fontSize: compact ? 11 : 12,
                lineHeight: 1.35,
                fontWeight: item.secondary ? 500 : 600,
                color: item.secondary ? 'text.secondary' : 'text.primary',
                ...numericFont,
              }}
            >
              {item.value}
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Box>
  )
}
