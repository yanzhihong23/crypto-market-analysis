import { Box, Stack, Typography } from '@mui/material'
import { memo } from 'react'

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
 * Uses a solid elevated surface without `backdrop-filter: blur(...)` because
 * four synchronized charts move four tooltip overlays simultaneously on every
 * pointer frame; GPU backdrop blurs across four moving SVG layers cause
 * visible stutter on macOS/WebKit.
 */
function ChartTooltipCard({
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
        backgroundColor: theme.vars.palette.background.paper,
        boxShadow: theme.vars.palette.surface.shadow,
        pointerEvents: 'none',
        contain: 'layout style paint',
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

export default memo(ChartTooltipCard)
