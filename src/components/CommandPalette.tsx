import {
  Box,
  ButtonBase,
  Dialog,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import { useColorScheme } from '@mui/material/styles'
import AddRoundedIcon from '@mui/icons-material/AddRounded'
import BackupOutlinedIcon from '@mui/icons-material/BackupOutlined'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import FilterListRoundedIcon from '@mui/icons-material/FilterListRounded'
import KeyboardReturnRoundedIcon from '@mui/icons-material/KeyboardReturnRounded'
import LanguageRoundedIcon from '@mui/icons-material/LanguageRounded'
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined'
import NavigationOutlinedIcon from '@mui/icons-material/NavigationOutlined'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import TrackChangesRoundedIcon from '@mui/icons-material/TrackChangesRounded'
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useLocation, useNavigate } from 'react-router'

import { numericFont } from '../fonts'
import { useLocale, useMessages } from '../i18n'
import { okxTickerActions } from '../okx/okxTickerActions'
import { getOkxTickerSnapshot } from '../store/okxRealtimeTicker'
import { useLocaleStore } from '../store/useLocaleStore'
import {
  openMarketRadar,
  openOkxDetail,
  openOkxPriceAlert,
  openWorkspaceBackup,
} from '../store/useOkxDetailStore'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { filterAndRankCommands } from '../utils/commandSearch'
import { GUIDE_ANCHORS } from '../utils/guideAnchors'
import { useDialogViewport } from '../hooks/useDialogViewport'

import { PriceAlertIcon } from './TickerAlertIcons'
import { NAV_ITEMS } from './navItems'
import SymbolAvatar from './SymbolAvatar'

interface PaletteItem {
  id: string
  section: 'watched' | 'actions' | 'pages' | 'guides' | 'market'
  label: string
  keywords: string
  meta?: string
  metaColor?: string
  instId?: string
  icon?: ReactNode
  onSelect: () => void
  secondaryAction?: {
    label: string
    icon: ReactNode
    onClick: () => void
  }
}

const MAX_MARKET_RESULTS = 8

export default function CommandPalette({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const t = useMessages()
  const locale = useLocale()
  const setPreference = useLocaleStore((state) => state.setPreference)
  const { mode, systemMode, setMode } = useColorScheme()
  const navigate = useNavigate()
  const location = useLocation()
  const instIds = useWatchlistStore((state) => state.instIds)
  const setInstIds = useWatchlistStore((state) => state.setInstIds)
  const boardFilter = useWatchlistStore((state) => state.boardFilter)
  const setBoardFilter = useWatchlistStore((state) => state.setBoardFilter)
  const instruments = useOkxMarketStore((state) => state.instruments)

  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const viewportRef = useDialogViewport(open)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIndex(0)
    }
  }, [open])

  const openOnBoard = useCallback(
    (action: () => void) => {
      onClose()
      action()
      if (location.pathname !== '/') void navigate('/')
    },
    [location.pathname, navigate, onClose],
  )

  const allItems = useMemo<PaletteItem[]>(() => {
    const watchedSet = new Set(instIds)
    const watchedItems: PaletteItem[] = instIds.map((instId) => {
      const symbol = instId.split('-')[0]
      const snap = getOkxTickerSnapshot(instId)
      const pct = snap?.percent ? Number(snap.percent) : null
      const meta =
        snap && snap.last !== ''
          ? `${snap.last}  ${pct !== null && pct > 0 ? '+' : ''}${snap.percent}%`
          : instId
      return {
        id: `watched:${instId}`,
        section: 'watched',
        label: symbol,
        keywords: `${symbol} ${instId}`,
        instId,
        meta,
        metaColor: snap?.color,
        onSelect: () => openOnBoard(() => openOkxDetail(instId)),
        secondaryAction: {
          label: t.priceAlert.action,
          icon: <PriceAlertIcon sx={{ fontSize: 16 }} />,
          onClick: () => openOnBoard(() => openOkxPriceAlert(instId)),
        },
      }
    })

    const resolvedDark = (mode === 'system' ? systemMode : mode) === 'dark'
    const actionItems: PaletteItem[] = [
      {
        id: 'action:radar',
        section: 'actions',
        label: t.radar.action,
        keywords: 'radar scanner liquidation extreme 雷达 扫描 强平',
        icon: <TrackChangesRoundedIcon sx={{ fontSize: 17 }} />,
        onSelect: () => openOnBoard(openMarketRadar),
      },
      {
        id: 'action:focus-active',
        section: 'actions',
        label:
          boardFilter === 'active'
            ? t.command.actionShowAll
            : t.command.actionFocusActive,
        keywords: 'filter active signals ring focus 过滤 异动 亮圈',
        icon: <FilterListRoundedIcon sx={{ fontSize: 17 }} />,
        onSelect: () =>
          openOnBoard(() =>
            setBoardFilter(boardFilter === 'active' ? 'all' : 'active'),
          ),
      },
      {
        id: 'action:backup',
        section: 'actions',
        label: t.backup.title,
        keywords: 'backup export import json config 备份 导出 导入 配置',
        icon: <BackupOutlinedIcon sx={{ fontSize: 17 }} />,
        onSelect: () => {
          onClose()
          openWorkspaceBackup()
        },
      },
      {
        id: 'action:theme',
        section: 'actions',
        label: resolvedDark ? t.colorScheme.toLight : t.colorScheme.toDark,
        keywords: 'theme dark light color scheme 主题 深色 浅色',
        icon: <DarkModeOutlinedIcon sx={{ fontSize: 17 }} />,
        onSelect: () => {
          setMode(resolvedDark ? 'light' : 'dark')
          onClose()
        },
      },
      {
        id: 'action:lang',
        section: 'actions',
        label: t.language.switchTo,
        keywords: 'language english chinese locale 语言 中文 英文',
        icon: <LanguageRoundedIcon sx={{ fontSize: 17 }} />,
        onSelect: () => {
          setPreference(locale === 'zh' ? 'en' : 'zh')
          onClose()
        },
      },
    ]

    const pageItems: PaletteItem[] = NAV_ITEMS.map((item) => ({
      id: `page:${item.path}`,
      section: 'pages',
      label: t.nav[item.key],
      keywords: `${item.key} ${item.path} ${t.nav[item.key]}`,
      meta: item.path,
      icon: <NavigationOutlinedIcon sx={{ fontSize: 16 }} />,
      onSelect: () => {
        onClose()
        void navigate(item.path)
      },
    }))

    const trimmed = query.trim()
    const guideItems: PaletteItem[] = trimmed.length
      ? filterAndRankCommands(
          GUIDE_ANCHORS.map((anchor) => ({
            id: `guide:${anchor.id}`,
            section: 'guides' as const,
            label: locale === 'zh' ? anchor.zh : anchor.en,
            keywords: `${anchor.en} ${anchor.zh} ${anchor.keywords}`,
            meta: `${anchor.path}#${anchor.hash}`,
            icon: <MenuBookOutlinedIcon sx={{ fontSize: 16 }} />,
            onSelect: () => {
              onClose()
              void navigate(`${anchor.path}#${anchor.hash}`)
            },
          })),
          query,
        ).slice(0, 8)
      : []

    const marketItems: PaletteItem[] = []
    if (trimmed.length >= 2) {
      const qLower = trimmed.toLowerCase()
      for (const inst of instruments) {
        if (watchedSet.has(inst.instId)) continue
        if (!inst.instId.toLowerCase().includes(qLower)) continue
        const symbol = inst.instId.split('-')[0]
        marketItems.push({
          id: `market:${inst.instId}`,
          section: 'market',
          label: symbol,
          keywords: `${symbol} ${inst.instId}`,
          instId: inst.instId,
          meta: inst.instId,
          onSelect: () => openOnBoard(() => openOkxDetail(inst.instId)),
          secondaryAction: {
            label: t.radar.addToWatchlist,
            icon: <AddRoundedIcon sx={{ fontSize: 17 }} />,
            onClick: () => {
              const current = useWatchlistStore.getState().instIds
              if (!current.includes(inst.instId)) {
                void okxTickerActions.add(inst.instId)
                setInstIds([...current, inst.instId])
              }
              onClose()
            },
          },
        })
        if (marketItems.length >= MAX_MARKET_RESULTS) break
      }
    }

    return [
      ...filterAndRankCommands(watchedItems, query),
      ...filterAndRankCommands(actionItems, query),
      ...filterAndRankCommands(pageItems, query),
      ...guideItems,
      ...marketItems,
    ]
  }, [
    boardFilter,
    instIds,
    instruments,
    locale,
    mode,
    navigate,
    onClose,
    openOnBoard,
    query,
    setBoardFilter,
    setInstIds,
    setPreference,
    setMode,
    systemMode,
    t,
  ])

  const clampedIndex = Math.min(activeIndex, Math.max(allItems.length - 1, 0))

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  useEffect(() => {
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-cmd-index="${clampedIndex}"]`,
    )
    activeEl?.scrollIntoView({ block: 'nearest' })
  }, [clampedIndex])

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
      return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((prev) =>
        allItems.length ? (prev + 1) % allItems.length : 0,
      )
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((prev) =>
        allItems.length ? (prev - 1 + allItems.length) % allItems.length : 0,
      )
    } else if (event.key === 'Enter') {
      const target = allItems[clampedIndex]
      if (target) {
        event.preventDefault()
        target.onSelect()
      }
    }
  }

  const sectionLabel = (section: PaletteItem['section']) => {
    if (section === 'watched') return t.command.sectionWatchlist
    if (section === 'actions') return t.command.sectionActions
    if (section === 'pages') return t.command.sectionPages
    if (section === 'guides') return t.command.sectionGuides
    return t.command.sectionMarket
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{
        transition: {
          onEntered: () => searchRef.current?.focus({ preventScroll: true }),
        },
        container: {
          ref: viewportRef,
          sx: {
            position: 'relative',
            height: '100dvh',
            boxSizing: 'border-box',
            pt: { xs: 'min(4dvh,32px)', sm: 'min(8dvh,80px)' },
            pb: 2,
          },
        },
        paper: {
          sx: (theme) => ({
            my: 0,
            maxHeight: '100%',
            verticalAlign: 'top',
            alignSelf: 'flex-start',
            borderRadius: '14px',
            border: `1px solid ${theme.vars.palette.surface.border}`,
            backgroundImage: 'none',
            boxShadow: theme.vars.palette.surface.shadow,
            overflow: 'hidden',
          }),
        },
      }}
      sx={{
        '& .MuiDialog-container': {
          alignItems: 'flex-start',
        },
      }}
    >
      <Box
        onKeyDown={handleKeyDown}
        sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}
      >
        <Box
          sx={(theme) => ({
            px: 2,
            py: 1.25,
            borderBottom: `1px solid ${theme.vars.palette.divider}`,
          })}
        >
          <TextField
            inputRef={searchRef}
            autoFocus
            fullWidth
            variant="standard"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t.command.placeholder}
            slotProps={{
              input: {
                disableUnderline: true,
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon
                      sx={{ fontSize: 19, color: 'text.secondary' }}
                    />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <Box
                      component="kbd"
                      sx={(theme) => ({
                        display: { xs: 'none', sm: 'block' },
                        px: 0.75,
                        py: 0.25,
                        borderRadius: '6px',
                        fontSize: 11,
                        color: 'text.secondary',
                        border: `1px solid ${theme.vars.palette.surface.border}`,
                        backgroundColor: theme.vars.palette.surface.subtle,
                        ...numericFont,
                      })}
                    >
                      ESC
                    </Box>
                  </InputAdornment>
                ),
                sx: { fontSize: 14 },
              },
            }}
          />
        </Box>

        <Box
          ref={listRef}
          sx={{
            maxHeight: 400,
            minHeight: 0,
            overscrollBehavior: 'contain',
            overflowY: 'auto',
            p: 1,
          }}
        >
          {allItems.length === 0 ? (
            <Typography
              sx={{
                fontSize: 13,
                color: 'text.secondary',
                py: 5,
                textAlign: 'center',
              }}
            >
              {t.command.empty}
            </Typography>
          ) : (
            <Stack sx={{ gap: 0.25 }}>
              {allItems.map((item, index) => {
                const showHeader =
                  index === 0 || allItems[index - 1].section !== item.section
                const isActive = index === clampedIndex
                return (
                  <Box key={item.id}>
                    {showHeader && (
                      <Typography
                        sx={{
                          fontSize: 11,
                          fontWeight: 600,
                          color: 'text.secondary',
                          px: 1.25,
                          pt: index === 0 ? 0.25 : 1.25,
                          pb: 0.5,
                        }}
                      >
                        {sectionLabel(item.section)}
                      </Typography>
                    )}
                    <Stack
                      data-cmd-index={index}
                      direction="row"
                      onMouseEnter={() => setActiveIndex(index)}
                      sx={(theme) => ({
                        alignItems: 'center',
                        borderRadius: '9px',
                        backgroundColor: isActive
                          ? theme.vars.palette.surface.subtle
                          : 'transparent',
                      })}
                    >
                      <ButtonBase
                        onClick={item.onSelect}
                        sx={{
                          flex: 1,
                          minWidth: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1.5,
                          px: 1.25,
                          py: 0.875,
                          borderRadius: '9px',
                          textAlign: 'left',
                        }}
                      >
                        <Stack
                          direction="row"
                          sx={{ alignItems: 'center', gap: 1.25, minWidth: 0 }}
                        >
                          {item.instId ? (
                            <SymbolAvatar instId={item.instId} size={20} />
                          ) : (
                            <Box
                              sx={{
                                display: 'flex',
                                color: 'text.secondary',
                              }}
                            >
                              {item.icon}
                            </Box>
                          )}
                          <Typography
                            noWrap
                            sx={{ fontSize: 13, fontWeight: 600 }}
                          >
                            {item.label}
                          </Typography>
                        </Stack>

                        <Stack
                          direction="row"
                          sx={{ alignItems: 'center', gap: 1, flexShrink: 0 }}
                        >
                          {item.meta && (
                            <Typography
                              sx={{
                                fontSize: 12,
                                color: item.metaColor ?? 'text.secondary',
                                ...numericFont,
                              }}
                            >
                              {item.meta}
                            </Typography>
                          )}
                          {isActive && (
                            <KeyboardReturnRoundedIcon
                              sx={{ fontSize: 14, color: 'text.secondary' }}
                            />
                          )}
                        </Stack>
                      </ButtonBase>

                      {item.secondaryAction && (
                        <Tooltip title={item.secondaryAction.label} arrow>
                          <IconButton
                            size="small"
                            aria-label={item.secondaryAction.label}
                            onClick={(event) => {
                              event.stopPropagation()
                              item.secondaryAction!.onClick()
                            }}
                            sx={{
                              color: 'text.secondary',
                              mr: 0.5,
                              '&:hover': { color: 'text.primary' },
                            }}
                          >
                            {item.secondaryAction.icon}
                          </IconButton>
                        </Tooltip>
                      )}
                    </Stack>
                  </Box>
                )
              })}
            </Stack>
          )}
        </Box>
      </Box>
    </Dialog>
  )
}
