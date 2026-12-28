import {
  Box,
  ButtonBase,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  Stack,
  Typography,
  useColorScheme,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import BackupOutlinedIcon from '@mui/icons-material/BackupOutlined'
import CandlestickChartOutlinedIcon from '@mui/icons-material/CandlestickChartOutlined'
import ChecklistRoundedIcon from '@mui/icons-material/ChecklistRounded'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'
import CloseIcon from '@mui/icons-material/CloseRounded'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded'
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined'
import MenuIcon from '@mui/icons-material/MenuRounded'
import PublicOutlinedIcon from '@mui/icons-material/PublicOutlined'
import QueryStatsIcon from '@mui/icons-material/QueryStats'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import Logo from '../assets/logo.svg?react'
import { useLocale, useMessages, useSetLocale } from '../i18n'
import type { Messages } from '../i18n/en'
import { otherLocale } from '../i18n/locale'
import {
  openCommandPalette,
  openWorkspaceBackup,
} from '../store/useOkxDetailStore'

import { NAV_ITEMS, type NavGroup } from './navItems'

const NAV_ICONS: Record<keyof Messages['nav'], ReactNode> = {
  okx: <CandlestickChartOutlinedIcon sx={{ fontSize: 18 }} />,
  binance: <PublicOutlinedIcon sx={{ fontSize: 18 }} />,
  signals: <QueryStatsIcon sx={{ fontSize: 18 }} />,
  theories: <MenuBookOutlinedIcon sx={{ fontSize: 18 }} />,
  indicators: <InsightsRoundedIcon sx={{ fontSize: 18 }} />,
  discipline: <ChecklistRoundedIcon sx={{ fontSize: 18 }} />,
}

const GROUPS: NavGroup[] = ['market', 'guides']

/**
 * Navigation tabs do not fit across a phone toolbar, so below `md` the routes
 * move into a right-anchored drawer grouped by role, with quick search,
 * workspace backup, and theme/language controls anchored at thumb reach.
 */
export default function MobileNavMenu() {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const theme = useTheme()
  const t = useMessages()
  const locale = useLocale()
  const setLocale = useSetLocale()
  const { mode, systemMode, setMode } = useColorScheme()

  // Unmounted rather than hidden: a drawer left open while the viewport grows
  // past the breakpoint would outlive the button that opens it.
  const desktop = useMediaQuery(theme.breakpoints.up('md'))
  if (desktop) return null

  const resolvedMode = mode === 'system' ? systemMode : mode
  const nextMode = resolvedMode === 'dark' ? 'light' : 'dark'
  const nextLocale = otherLocale(locale)

  const handleOpenSearch = () => {
    setOpen(false)
    openCommandPalette()
  }

  const handleOpenBackup = () => {
    setOpen(false)
    openWorkspaceBackup()
  }

  return (
    <>
      <IconButton
        size="small"
        aria-label={t.navMenu.open}
        onClick={() => setOpen(true)}
        sx={{ color: 'text.secondary' }}
      >
        <MenuIcon sx={{ fontSize: 22 }} />
      </IconButton>

      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        slotProps={{
          backdrop: {
            sx: {
              backdropFilter: 'blur(4px)',
              backgroundColor: 'rgba(8, 12, 20, 0.56)',
            },
          },
          paper: {
            sx: {
              width: 'min(304px, 84vw)',
              backgroundImage: 'none',
              borderLeft: '1px solid',
              borderColor: 'surface.border',
              display: 'flex',
              flexDirection: 'column',
            },
          },
        }}
      >
        {/* Matches the toolbar's height and safe-area inset so the close button
            lands on the button that opened it and the rule continues the app bar's. */}
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            pt: 'env(safe-area-inset-top, 0px)',
            minHeight: 'calc(64px + env(safe-area-inset-top, 0px))',
            px: 2,
            borderBottom: '1px solid',
            borderColor: 'surface.border',
            flexShrink: 0,
          }}
        >
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
            <Box
              component={Logo}
              sx={(th) => ({
                color: 'primary.main',
                '--logo-accent': th.vars.palette.secondary.main,
                width: 22,
                height: 22,
              })}
            />
            <Typography
              sx={{
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: -0.1,
                color: 'text.primary',
              }}
            >
              Vigil
            </Typography>
          </Stack>

          <IconButton
            size="small"
            aria-label={t.navMenu.close}
            onClick={() => setOpen(false)}
            sx={{
              width: 32,
              height: 32,
              borderRadius: '8px',
              bgcolor: 'surface.subtle',
              border: '1px solid',
              borderColor: 'surface.border',
              color: 'text.secondary',
              '&:hover': { color: 'text.primary' },
            }}
          >
            <CloseIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Stack>

        {/* Scrollable body: quick search + grouped routes */}
        <Box sx={{ flex: 1, overflowY: 'auto', px: 1.5, py: 1.75 }}>
          <ButtonBase
            onClick={handleOpenSearch}
            sx={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              px: 1.5,
              py: 1,
              mb: 2,
              borderRadius: '10px',
              bgcolor: 'surface.subtle',
              border: '1px solid',
              borderColor: 'surface.border',
              color: 'text.secondary',
              textAlign: 'left',
              transition: 'border-color 140ms ease, color 140ms ease',
              '&:hover': {
                borderColor: 'surface.marker',
                color: 'text.primary',
              },
            }}
          >
            <SearchRoundedIcon sx={{ fontSize: 17, opacity: 0.8 }} />
            <Typography
              variant="body2"
              sx={{ fontSize: 13, color: 'inherit', flex: 1 }}
              noWrap
            >
              {t.navMenu.searchPlaceholder}
            </Typography>
          </ButtonBase>

          <Stack component="nav" sx={{ gap: 2 }}>
            {GROUPS.map((group) => {
              const items = NAV_ITEMS.filter((item) => item.group === group)
              const groupLabel =
                group === 'market'
                  ? t.navMenu.groupMarket
                  : t.navMenu.groupGuides
              return (
                <Box key={group}>
                  <Typography
                    variant="caption"
                    sx={{
                      display: 'block',
                      px: 1.25,
                      mb: 0.75,
                      fontSize: 11,
                      fontWeight: 600,
                      letterSpacing: 0.5,
                      textTransform: 'uppercase',
                      color: 'text.disabled',
                    }}
                  >
                    {groupLabel}
                  </Typography>
                  <List disablePadding sx={{ display: 'grid', gap: 0.5 }}>
                    {items.map((item) => {
                      const selected = item.path === location.pathname
                      return (
                        <ListItemButton
                          key={item.path}
                          component={Link}
                          to={item.path}
                          selected={selected}
                          aria-current={selected ? 'page' : undefined}
                          onClick={() => setOpen(false)}
                          sx={{
                            position: 'relative',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1.25,
                            pl: 1.5,
                            pr: 1,
                            py: 1,
                            borderRadius: '12px',
                            border: '1px solid',
                            borderColor: selected
                              ? 'surface.border'
                              : 'transparent',
                            transition:
                              'background-color 140ms ease, border-color 140ms ease',
                            '&::before': {
                              content: '""',
                              position: 'absolute',
                              left: 4,
                              top: '50%',
                              transform: 'translateY(-50%)',
                              width: 3,
                              height: selected ? 22 : 0,
                              borderRadius: '999px',
                              bgcolor: 'primary.main',
                              opacity: selected ? 1 : 0,
                              transition:
                                'height 140ms ease, opacity 140ms ease',
                            },
                            '&.Mui-selected, &.Mui-selected:hover': {
                              backgroundColor: 'surface.subtle',
                            },
                            '&:hover': {
                              backgroundColor: 'surface.subtle',
                            },
                          }}
                        >
                          <Box
                            sx={{
                              width: 34,
                              height: 34,
                              borderRadius: '9px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              bgcolor: selected
                                ? 'surface.raised'
                                : 'surface.subtle',
                              color: selected
                                ? 'primary.main'
                                : 'text.secondary',
                              transition:
                                'background-color 140ms ease, color 140ms ease',
                            }}
                          >
                            {NAV_ICONS[item.key]}
                          </Box>

                          <Box sx={{ minWidth: 0, flex: 1 }}>
                            <Typography
                              sx={{
                                fontSize: 14,
                                fontWeight: selected ? 600 : 500,
                                lineHeight: 1.3,
                                color: selected
                                  ? 'text.primary'
                                  : 'text.primary',
                                opacity: selected ? 1 : 0.88,
                              }}
                              noWrap
                            >
                              {t.nav[item.key]}
                            </Typography>
                            <Typography
                              sx={{
                                fontSize: 11.5,
                                lineHeight: 1.35,
                                color: 'text.secondary',
                                mt: 0.15,
                              }}
                              noWrap
                            >
                              {t.navMenu.descriptions[item.key]}
                            </Typography>
                          </Box>

                          <ChevronRightRoundedIcon
                            sx={{
                              fontSize: 17,
                              color: selected
                                ? 'primary.main'
                                : 'text.disabled',
                              opacity: selected ? 0.9 : 0.55,
                              flexShrink: 0,
                            }}
                          />
                        </ListItemButton>
                      )
                    })}
                  </List>
                </Box>
              )
            })}
          </Stack>
        </Box>

        {/* Thumb-reachable utility footer */}
        <Stack
          sx={{
            flexShrink: 0,
            px: 1.5,
            pt: 1.5,
            pb: 'max(16px, env(safe-area-inset-bottom, 0px))',
            gap: 1,
            borderTop: '1px solid',
            borderColor: 'surface.border',
            bgcolor: 'background.paper',
          }}
        >
          <ButtonBase
            onClick={handleOpenBackup}
            sx={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              px: 1.25,
              py: 1,
              borderRadius: '10px',
              color: 'text.secondary',
              justifyContent: 'space-between',
              transition: 'background-color 140ms ease, color 140ms ease',
              '&:hover': {
                bgcolor: 'surface.subtle',
                color: 'text.primary',
              },
            }}
          >
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
              <BackupOutlinedIcon sx={{ fontSize: 18 }} />
              <Typography sx={{ fontSize: 13, fontWeight: 500 }}>
                {t.navMenu.backup}
              </Typography>
            </Stack>
            <ChevronRightRoundedIcon sx={{ fontSize: 16, opacity: 0.55 }} />
          </ButtonBase>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 1,
            }}
          >
            {mode && (
              <ButtonBase
                onClick={() => setMode(nextMode)}
                aria-label={
                  nextMode === 'light'
                    ? t.colorScheme.toLight
                    : t.colorScheme.toDark
                }
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 0.75,
                  py: 1,
                  px: 1,
                  borderRadius: '10px',
                  bgcolor: 'surface.subtle',
                  border: '1px solid',
                  borderColor: 'surface.border',
                  color: 'text.secondary',
                  transition: 'border-color 140ms ease, color 140ms ease',
                  '&:hover': {
                    borderColor: 'surface.marker',
                    color: 'text.primary',
                  },
                }}
              >
                {resolvedMode === 'dark' ? (
                  <LightModeOutlinedIcon sx={{ fontSize: 16 }} />
                ) : (
                  <DarkModeOutlinedIcon sx={{ fontSize: 16 }} />
                )}
                <Typography sx={{ fontSize: 12.5, fontWeight: 500 }} noWrap>
                  {nextMode === 'light'
                    ? t.navMenu.themeLight
                    : t.navMenu.themeDark}
                </Typography>
              </ButtonBase>
            )}

            <ButtonBase
              onClick={() => setLocale(nextLocale)}
              aria-label={t.language.switchTo}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.75,
                py: 1,
                px: 1,
                borderRadius: '10px',
                bgcolor: 'surface.subtle',
                border: '1px solid',
                borderColor: 'surface.border',
                color: 'text.secondary',
                gridColumn: mode ? undefined : '1 / -1',
                transition: 'border-color 140ms ease, color 140ms ease',
                '&:hover': {
                  borderColor: 'surface.marker',
                  color: 'text.primary',
                },
              }}
            >
              <LanguageOutlinedIcon sx={{ fontSize: 16 }} />
              <Typography sx={{ fontSize: 12.5, fontWeight: 500 }} noWrap>
                {t.navMenu.switchLanguage}
              </Typography>
            </ButtonBase>
          </Box>
        </Stack>
      </Drawer>
    </>
  )
}
