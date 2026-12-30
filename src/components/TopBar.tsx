import {
  AppBar,
  Box,
  ButtonBase,
  Divider,
  IconButton,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import { memo, useEffect, useState } from 'react'

import Logo from '../assets/logo.svg?react'
import { numericFont } from '../fonts'
import { useMessages } from '../i18n'
import { openCommandPalette } from '../store/useOkxDetailStore'
import { formatDateTime } from '../utils/dateFormat'
import {
  isDocumentVisible,
  onVisibilityChange,
} from '../store/uiFrameScheduler'

import NavMenu from './NavMenu'
import MobileNavMenu from './MobileNavMenu'
import FeedStatus from './FeedStatus'
import AlertBell from './AlertBell'
import ColorSchemeToggle from './ColorSchemeToggle'
import LanguageToggle from './LanguageToggle'

const clockSx = [
  {
    fontSize: 13,
    color: 'text.secondary',
    // A phone already prints the time an inch above this one, and
    // the row needs the width more than it needs to repeat it.
    display: { xs: 'none', sm: 'block' },
  },
  ...(Array.isArray(numericFont) ? numericFont : [numericFont]),
]

/**
 * Isolated so the one-second tick never re-renders the whole TopBar (including
 * NavMenu, FeedStatus, and AlertBell's 50-entry drawer), and paused while the
 * tab is hidden so background tabs do zero clock renders.
 */
const TopBarClock = memo(function TopBarClock() {
  const [time, setTime] = useState(() => formatDateTime(new Date(), 'HH:mm:ss'))

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null

    const sync = () => setTime(formatDateTime(new Date(), 'HH:mm:ss'))
    const start = () => {
      if (interval !== null) return
      sync()
      interval = setInterval(sync, 1000)
    }
    const stop = () => {
      if (interval !== null) {
        clearInterval(interval)
        interval = null
      }
    }

    if (isDocumentVisible()) start()
    const unsubscribe = onVisibilityChange((visible) => {
      if (visible) start()
      else stop()
    })

    return () => {
      unsubscribe()
      stop()
    }
  }, [])

  return <Typography sx={clockSx}>{time}</Typography>
})

export default function TopBar() {
  const t = useMessages()

  return (
    <AppBar
      position="static"
      sx={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        pt: 'env(safe-area-inset-top, 0px)',
        zIndex: 1000,
      }}
    >
      <Toolbar
        disableGutters
        sx={{
          height: 64,
          minHeight: 64,
          zIndex: 10,
          px: { xs: 2, md: 3 },
          gap: { xs: 1, md: 2 },
        }}
      >
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            gap: 1,
            pr: { xs: 0, md: 3 },
          }}
        >
          <Box
            component={Logo}
            sx={(theme) => ({
              color: 'primary.main',
              '--logo-accent': theme.vars.palette.secondary.main,
              width: 24,
              height: 24,
            })}
          />
          {/* Sized down from 20px/700: the wordmark was the heaviest text on
              a page whose whole job is to make prices the heaviest text. */}
          <Typography
            sx={{
              fontSize: 16,
              fontWeight: 600,
              letterSpacing: -0.1,
            }}
          >
            Vigil
          </Typography>
        </Stack>

        <NavMenu sx={{ display: { xs: 'none', md: 'block' } }} />

        {/* Two kinds of thing sat here at one rhythm: a readout you look at and
            switches you press. Same gap between all five, so nothing said where
            reading stopped and clicking started. They are grouped and ruled
            apart now, and the clock is sized as what it is — a caption on the
            feed's state, not the loudest text in the bar. */}
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            gap: { xs: 1, md: 1.5 },
            ml: 'auto',
          }}
        >
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
            <FeedStatus />
            <TopBarClock />
          </Stack>

          {/* Below `sm` the clock is gone and the dot can be too, which would
              leave the rule opening the group on nothing. */}
          <Divider
            orientation="vertical"
            sx={{ height: 18, display: { xs: 'none', sm: 'block' } }}
          />

          <Stack
            direction="row"
            sx={{
              alignItems: 'center',
              gap: { xs: 0, md: 0.5 },
              '& .MuiIconButton-root': {
                minWidth: { xs: 44, md: 0 },
                minHeight: { xs: 44, md: 0 },
              },
            }}
          >
            <Tooltip title={t.command.triggerHint} arrow>
              <ButtonBase
                aria-label={t.command.triggerHint}
                onClick={openCommandPalette}
                sx={(theme) => ({
                  display: { xs: 'none', md: 'inline-flex' },
                  alignItems: 'center',
                  gap: 0.75,
                  px: 1,
                  py: 0.5,
                  mr: 0.5,
                  borderRadius: '8px',
                  fontSize: 12,
                  color: 'text.secondary',
                  border: `1px solid ${theme.vars.palette.surface.border}`,
                  backgroundColor: theme.vars.palette.surface.subtle,
                  transition: 'color 120ms ease, border-color 120ms ease',
                  '&:hover': {
                    color: 'text.primary',
                    borderColor: theme.vars.palette.surface.marker,
                  },
                })}
              >
                <SearchRoundedIcon sx={{ fontSize: 15 }} />
                <Box
                  component="kbd"
                  sx={{ fontSize: 11, opacity: 0.85, ...numericFont }}
                >
                  ⌘K
                </Box>
              </ButtonBase>
            </Tooltip>
            <Tooltip title={t.command.triggerHint} arrow>
              <IconButton
                size="small"
                aria-label={t.command.triggerHint}
                onClick={openCommandPalette}
                sx={{
                  display: { xs: 'inline-flex', md: 'none' },
                  color: 'text.secondary',
                }}
              >
                <SearchRoundedIcon sx={{ fontSize: 20 }} />
              </IconButton>
            </Tooltip>
            <AlertBell />
            <Stack
              direction="row"
              sx={{
                display: { xs: 'none', md: 'flex' },
                alignItems: 'center',
                gap: 0.5,
              }}
            >
              <LanguageToggle />
              <ColorSchemeToggle />
            </Stack>
            <MobileNavMenu />
          </Stack>
        </Stack>
      </Toolbar>
    </AppBar>
  )
}
