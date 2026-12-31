import { Box, Stack } from '@mui/material'
import { Link } from 'react-router'

import Logo from '../assets/logo.svg?react'
import { useMessages } from '../i18n'

export default function HomeLogo({
  compact = false,
  onNavigate,
}: {
  compact?: boolean
  onNavigate?: () => void
}) {
  const t = useMessages()
  const size = compact ? 22 : 24
  return (
    <Stack
      component={Link}
      to="/"
      direction="row"
      aria-label={`Vigil · ${t.common.backHome} (OKX)`}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return
        onNavigate?.()
        window.scrollTo({ top: 0, behavior: 'instant' })
      }}
      sx={{
        alignItems: 'center',
        gap: 1,
        minHeight: 44,
        mr: compact ? 0 : { xs: 0, md: 3 },
        color: 'text.primary',
        textDecoration: 'none',
        fontSize: compact ? 15 : 16,
        fontWeight: 600,
        letterSpacing: -0.1,
        borderRadius: '6px',
        '&:hover': { color: 'primary.main' },
        '&:focus-visible': {
          outline: '2px solid',
          outlineColor: 'primary.main',
          outlineOffset: 2,
        },
      }}
    >
      <Box
        component={Logo}
        aria-hidden
        sx={(theme) => ({
          color: 'primary.main',
          '--logo-accent': theme.vars.palette.secondary.main,
          width: size,
          height: size,
        })}
      />
      Vigil
    </Stack>
  )
}
