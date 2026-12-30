import {
  Box,
  ButtonBase,
  Collapse,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded'
import TuneRoundedIcon from '@mui/icons-material/TuneRounded'
import { Fragment, Suspense, useId, useMemo, useState } from 'react'

import { numericFont } from '../fonts'
import { type BoardFilter, OpenTime, SortBy } from '../types/okx'
import { useOkxSignalActivitySummary } from '../store/okxSignalActivity'
import { useAlertStore } from '../store/useAlertStore'
import {
  openMarketRadar,
  openWorkspaceBackup,
} from '../store/useOkxDetailStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { lazyPage } from '../utils/lazyPage'
import { useLocale, useMessages } from '../i18n'
import type { Messages } from '../i18n/en'

import MarketToolbarIcon from './MarketToolbarIcon'
import SegmentedToggle, { SegmentedOption } from './SegmentedToggle'
import OkxBoardBreadth from './OkxBoardBreadth'

const OkxGroupDialog = lazyPage(() => import('./OkxGroupDialog'))

// Built per language rather than held as a constant, so the segments are named
// in whichever one is on. Gainers and losers are separate segments rather than
// one Change segment with a direction: the sort ran descending only, so the
// worst movers of the day were the one thing the board could not be asked for.
const sortOptions = (t: Messages): SegmentedOption<SortBy>[] => [
  { value: SortBy.DEFAULT, label: t.toolbar.sortDefault },
  { value: SortBy.GAINERS, label: t.toolbar.sortGainers },
  { value: SortBy.LOSERS, label: t.toolbar.sortLosers },
  { value: SortBy.VOLUME, label: t.toolbar.sortVolume },
  { value: SortBy.RATIO, label: t.toolbar.sortRatio },
  { value: SortBy.FUNDING, label: t.toolbar.sortFunding },
  { value: SortBy.SIGNALS, label: t.toolbar.sortSignals },
]

const openTimeOptions = (t: Messages): SegmentedOption<OpenTime>[] => [
  { value: OpenTime.OPEN24H, label: t.toolbar.open24h },
  { value: OpenTime.UTC0, label: t.toolbar.openUtc0 },
  { value: OpenTime.UTC8, label: t.toolbar.openUtc8 },
]

export default function OkxMarketToolbar() {
  const instIds = useWatchlistStore((state) => state.instIds)
  const openTime = useWatchlistStore((state) => state.openTime)
  const sortBy = useWatchlistStore((state) => state.sortBy)
  const boardFilter = useWatchlistStore((state) => state.boardFilter)
  const klineVolume = useWatchlistStore((state) => state.klineVolume)
  const compactCard = useWatchlistStore((state) => state.compactCard)
  const setOpenTime = useWatchlistStore((state) => state.setOpenTime)
  const setSortBy = useWatchlistStore((state) => state.setSortBy)
  const setBoardFilter = useWatchlistStore((state) => state.setBoardFilter)
  const setKlineVolume = useWatchlistStore((state) => state.setKlineVolume)
  const setCompactCard = useWatchlistStore((state) => state.setCompactCard)
  const addGroup = useWatchlistStore((state) => state.addGroup)
  const priceRules = useAlertStore((state) => state.priceRules)
  const activity = useOkxSignalActivitySummary(instIds)
  const t = useMessages()
  const theme = useTheme()
  const english = useLocale() === 'en'
  const compact = useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true })
  const [expanded, setExpanded] = useState(false)
  const [newGroupOpen, setNewGroupOpen] = useState(false)
  const panelId = useId()

  const watchedAlertSymbols = useMemo(() => {
    if (!priceRules.length) return 0
    const watched = new Set(instIds)
    const unique = new Set<string>()
    for (const rule of priceRules) {
      if (watched.has(rule.instId)) unique.add(rule.instId)
    }
    return unique.size
  }, [instIds, priceRules])

  const sorts = sortOptions(t)
  const openTimes = openTimeOptions(t)

  const toggleFilter = (next: Exclude<BoardFilter, 'all'>) => {
    setBoardFilter(boardFilter === next ? 'all' : next)
  }

  const newGroupDialog = newGroupOpen ? (
    <Suspense fallback={null}>
      <OkxGroupDialog
        open
        title={t.groups.newGroup}
        submitLabel={t.common.add}
        onClose={() => setNewGroupOpen(false)}
        onSubmit={addGroup}
      />
    </Suspense>
  ) : null

  const displayButtons = (
    <Stack
      direction="row"
      role="group"
      aria-label={t.toolbar.displayLabel}
      sx={controlRow}
    >
      <ToolbarToggle
        icon="compact"
        label={t.toolbar.compact}
        hint={t.toolbar.compactHint}
        pressed={compactCard}
        onClick={() => setCompactCard(!compactCard)}
      />
      <ToolbarToggle
        icon="volume"
        label={t.toolbar.klineVolume}
        hint={t.toolbar.klineVolumeHint}
        pressed={klineVolume && !compactCard}
        disabled={compactCard}
        onClick={() => setKlineVolume(!klineVolume)}
      />
    </Stack>
  )
  const focusFilterButtons = (
    <Stack
      direction="row"
      role="group"
      aria-label={t.toolbar.filterLabel}
      sx={controlRow}
    >
      <ToolbarToggle
        label={t.toolbar.filterActive}
        hint={t.toolbar.filterActiveHint}
        count={activity.activeCount}
        pressed={boardFilter === 'active'}
        onClick={() => toggleFilter('active')}
      />
      <ToolbarToggle
        label={t.toolbar.filterAlerts}
        hint={t.toolbar.filterAlertsHint}
        count={watchedAlertSymbols}
        pressed={boardFilter === 'alerts'}
        onClick={() => toggleFilter('alerts')}
      />
    </Stack>
  )
  const actions = [
    {
      icon: 'radar',
      label: t.radar.action,
      caption: t.toolbar.radar,
      hint: t.radar.actionHint,
      run: openMarketRadar,
    },
    {
      icon: 'backup',
      label: t.backup.title,
      caption: t.toolbar.backup,
      hint: t.backup.actionHint,
      run: openWorkspaceBackup,
    },
    {
      icon: 'group',
      label: t.groups.newGroup,
      caption: t.groups.newGroup,
      hint: t.groups.newGroup,
      run: () => setNewGroupOpen(true),
    },
  ] as const

  if (compact) {
    // On a phone the three controls stack to ~200px, pushing the second card
    // below the fold. Collapse them into a single bar that still prints the
    // active sort, open-time baseline and card mode so nothing about how the
    // board is being read is hidden while folded.
    const activeSort = sorts.find((o) => o.value === sortBy)?.label
    const activeOpenTime = openTimes.find((o) => o.value === openTime)?.label
    const summaryItems = [
      activeSort,
      activeOpenTime,
      ...(boardFilter === 'active'
        ? [t.toolbar.filterActive]
        : boardFilter === 'alerts'
          ? [t.toolbar.filterAlerts]
          : []),
      ...(compactCard
        ? [t.toolbar.compact]
        : klineVolume
          ? [t.toolbar.klineVolume]
          : []),
    ].filter((item): item is string => Boolean(item))

    const sectionLabelSx = {
      fontSize: 11.5,
      fontWeight: 600,
      letterSpacing: 0.4,
      textTransform: 'uppercase',
      color: 'text.disabled',
    } as const

    const hasActiveFilter = boardFilter !== 'all'

    const mobileToolbar = (
      <Box
        sx={(th) => ({
          mb: 2,
          borderRadius: '14px',
          border: `1px solid ${th.vars.palette.surface.border}`,
          backgroundColor: 'background.paper',
          overflow: 'hidden',
        })}
      >
        <ButtonBase
          aria-expanded={expanded}
          aria-controls={panelId}
          aria-label={`${t.toolbar.controls}${t.common.colon}${summaryItems.join(' · ')}`}
          onClick={() => setExpanded((prev) => !prev)}
          sx={{
            width: '100%',
            minHeight: 44,
            px: 1.5,
            py: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            textAlign: 'left',
            '&:hover': {
              backgroundColor: 'action.hover',
            },
          }}
        >
          <Stack
            direction="row"
            sx={{ alignItems: 'center', gap: 1, minWidth: 0 }}
          >
            <Box
              sx={(th) => ({
                width: 26,
                height: 26,
                borderRadius: '7px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                bgcolor: hasActiveFilter
                  ? th.vars.palette.signal.surface
                  : 'surface.subtle',
                color: hasActiveFilter
                  ? th.vars.palette.signal.main
                  : 'text.secondary',
              })}
            >
              <TuneRoundedIcon sx={{ fontSize: 15 }} />
            </Box>
            <Typography
              component="span"
              noWrap
              sx={{
                fontSize: 13,
                fontWeight: 500,
                color: 'text.primary',
              }}
            >
              {summaryItems.map((item, index) => (
                <Fragment key={item}>
                  {index > 0 && (
                    <Box
                      component="span"
                      aria-hidden
                      sx={{ mx: 0.75, color: 'text.secondary', opacity: 0.45 }}
                    >
                      ·
                    </Box>
                  )}
                  {item}
                </Fragment>
              ))}
            </Typography>
          </Stack>
          <ExpandMoreRoundedIcon
            sx={{
              fontSize: 18,
              color: 'text.secondary',
              flexShrink: 0,
              transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 200ms ease',
            }}
          />
        </ButtonBase>

        <Collapse in={expanded} id={panelId}>
          <Stack
            sx={(th) => ({
              gap: 2,
              px: 1.5,
              py: 1.75,
              borderTop: `1px solid ${th.vars.palette.surface.border}`,
            })}
          >
            {/* Sort: wrapping pill selector so all 7 options stay legible in both zh & en */}
            <Stack sx={{ gap: 0.875 }}>
              <Typography component="span" sx={sectionLabelSx}>
                {t.toolbar.sortBy}
              </Typography>
              <Box
                role="radiogroup"
                aria-label={t.toolbar.sortBy}
                sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}
              >
                {sorts.map((option) => {
                  const selected = sortBy === option.value
                  return (
                    <ButtonBase
                      key={option.value}
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setSortBy(option.value)}
                      sx={(th) => ({
                        px: 1.375,
                        py: 0.625,
                        borderRadius: '8px',
                        fontSize: 12.5,
                        lineHeight: 1.3,
                        fontWeight: selected ? 600 : 500,
                        color: selected
                          ? th.vars.palette.text.primary
                          : th.vars.palette.text.secondary,
                        backgroundColor: selected
                          ? th.vars.palette.surface.raised
                          : th.vars.palette.surface.subtle,
                        border: `1px solid ${
                          selected
                            ? th.vars.palette.primary.main
                            : th.vars.palette.surface.border
                        }`,
                        boxShadow: selected
                          ? th.vars.palette.surface.segmentShadow
                          : 'none',
                        transition:
                          'background-color 140ms ease, border-color 140ms ease, color 140ms ease',
                      })}
                    >
                      {option.label}
                    </ButtonBase>
                  )
                })}
              </Box>
            </Stack>

            {/* Open-time baseline: 3 segments fit evenly across mobile width */}
            <Stack sx={{ gap: 0.875 }}>
              <Typography component="span" sx={sectionLabelSx}>
                {t.toolbar.openTime}
              </Typography>
              <ToggleButtonGroup
                exclusive
                size="small"
                fullWidth
                value={openTime}
                aria-label={t.toolbar.openTime}
                onChange={(_, next: OpenTime | null) => {
                  if (next !== null) setOpenTime(next)
                }}
                sx={{
                  '& .MuiToggleButton-root': {
                    flex: 1,
                    fontSize: 12.5,
                    py: 0.5,
                  },
                }}
              >
                {openTimes.map((option) => (
                  <ToggleButton key={option.value} value={option.value}>
                    {option.label}
                  </ToggleButton>
                ))}
              </ToggleButtonGroup>
            </Stack>

            <Stack sx={{ gap: 0.875 }}>
              <Typography component="span" sx={sectionLabelSx}>
                {t.toolbar.filterLabel}
              </Typography>
              {focusFilterButtons}
            </Stack>
            <Stack sx={{ gap: 0.875 }}>
              <Typography component="span" sx={sectionLabelSx}>
                {t.toolbar.displayLabel}
              </Typography>
              {displayButtons}
            </Stack>
            {/* Backup is available in the mobile navigation drawer. */}
            <Stack
              direction="row"
              sx={{ gap: 1, pt: 1.5, borderTop: 1, borderColor: 'divider' }}
            >
              {actions
                .filter((action) => action.icon !== 'backup')
                .map((action) => (
                  <ButtonBase
                    key={action.icon}
                    onClick={() => {
                      setExpanded(false)
                      action.run()
                    }}
                    sx={{ ...buttonStyle, color: 'text.primary' }}
                  >
                    <MarketToolbarIcon name={action.icon} />
                    {action.label}
                  </ButtonBase>
                ))}
            </Stack>
          </Stack>
        </Collapse>
      </Box>
    )

    // Keep the dialog mounted when rotating across the mobile breakpoint.
    return (
      <>
        {mobileToolbar}
        {newGroupDialog}
      </>
    )
  }

  // Reserve a full row before the first quote arrives. Live counts should
  // never push the summary below the controls or move the cards under a pointer.
  const singleRow = english ? 1680 : theme.breakpoints.values.xl
  const denseRow = theme.breakpoints.between(singleRow, singleRow + 192)
  return (
    <>
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          flexWrap: 'wrap',
          columnGap: 2,
          rowGap: 1.25,
          mb: 2.5,
        }}
      >
        <Stack
          direction="row"
          sx={{
            alignItems: 'center',
            gap: 2,
            flexWrap: 'wrap',
            rowGap: 1,
            whiteSpace: 'nowrap',
            '& > *': { flexShrink: 0 },
            '& .MuiToggleButtonGroup-root .MuiToggleButton-root': {
              [denseRow]: { px: 0.75 },
              [theme.breakpoints.down(840)]: { px: 0.75 },
            },
            [theme.breakpoints.down(710)]: {
              gap: 1,
              '& .MuiToggleButtonGroup-root .MuiToggleButton-root': {
                px: 0.375,
                fontSize: 12,
              },
            },
          }}
        >
          <SegmentedToggle
            label={t.toolbar.sortBy}
            value={sortBy}
            options={sorts}
            onChange={setSortBy}
          />
          <SegmentedToggle
            label={t.toolbar.openTime}
            value={openTime}
            options={openTimes}
            onChange={setOpenTime}
          />
        </Stack>
        <Stack
          direction="row"
          sx={{
            flex: '1 0 100%',
            [theme.breakpoints.up(singleRow)]: { flexBasis: 'auto' },
            alignItems: 'center',
            gap: 1.25,
            [denseRow]: { '& button': { px: 0.625, gap: 0.5 } },
            [theme.breakpoints.down(1040)]: {
              gap: 0.75,
              '& button': { px: 0.5, gap: 0.5, fontSize: 12 },
              [theme.breakpoints.down(640)]: { '& button': { px: 0.375 } },
            },
          }}
        >
          {displayButtons}
          {focusFilterButtons}
          <OkxBoardBreadth />
          <Stack
            direction="row"
            sx={{ alignItems: 'center', gap: 0.25, ml: 'auto' }}
          >
            {actions.map((action) => (
              <Tooltip key={action.icon} title={action.hint} arrow>
                <ButtonBase
                  aria-label={action.label}
                  onClick={action.run}
                  sx={{
                    ...buttonStyle,
                    px: 0.875,
                    gap: 0.625,
                    bgcolor: 'transparent',
                    '&:hover': {
                      color: 'text.primary',
                      bgcolor: 'surface.subtle',
                    },
                  }}
                >
                  <MarketToolbarIcon name={action.icon} />
                  {action.caption}
                </ButtonBase>
              </Tooltip>
            ))}
          </Stack>
        </Stack>
      </Stack>
      {newGroupDialog}
    </>
  )
}

const controlRow = { gap: { xs: 1, sm: 0.5 } }
const buttonStyle = {
  flex: { xs: 1, sm: 'none' },
  gap: 0.75,
  px: { xs: 0.75, sm: 1.125 },
  minHeight: { xs: 40, sm: 34 },
  borderRadius: '8px',
  fontWeight: 500,
  fontSize: 13,
  whiteSpace: 'nowrap',
  color: 'text.secondary',
  bgcolor: 'surface.subtle',
  transition: 'background-color 140ms ease, color 140ms ease',
  '&:hover': { color: 'text.primary', bgcolor: 'surface.raised' },
  '&.Mui-focusVisible': {
    outline: '2px solid',
    outlineColor: 'primary.main',
    outlineOffset: 2,
  },
}

function ToolbarToggle({
  icon,
  label,
  hint,
  pressed,
  disabled = false,
  count,
  onClick,
}: {
  icon?: 'volume' | 'compact'
  label: string
  hint: string
  pressed: boolean
  disabled?: boolean
  count?: number
  onClick: () => void
}) {
  return (
    <Tooltip title={hint} arrow describeChild>
      <Box
        component="span"
        sx={{ display: 'flex', flex: { xs: 1, sm: 'none' } }}
      >
        <ButtonBase
          aria-pressed={pressed}
          disabled={disabled}
          onClick={onClick}
          sx={(theme) => ({
            ...buttonStyle,
            '&.Mui-disabled': { opacity: 0.45 },
            '&[aria-pressed="true"]': {
              color: icon ? 'primary.main' : 'signal.main',
              bgcolor: icon
                ? `rgba(${theme.vars.palette.primary.mainChannel} / 0.16)`
                : 'signal.surface',
              '&:hover': { boxShadow: 'inset 0 0 0 1px currentColor' },
            },
          })}
        >
          {icon && <MarketToolbarIcon name={icon} />}
          {label}
          {count !== undefined && (
            <Box
              component="span"
              sx={{
                ...numericFont,
                fontSize: 11,
                fontWeight: 600,
                px: 0.625,
                minWidth: 18,
                borderRadius: '5px',
                lineHeight: '18px',
                bgcolor: 'action.hover',
                display: count === 0 ? { xs: 'inline', sm: 'none' } : 'inline',
              }}
            >
              {count}
            </Box>
          )}
        </ButtonBase>
      </Box>
    </Tooltip>
  )
}
