import {
  Box,
  ButtonBase,
  Collapse,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import BackupOutlinedIcon from '@mui/icons-material/BackupOutlined'
import CreateNewFolderOutlinedIcon from '@mui/icons-material/CreateNewFolderOutlined'
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded'
import TrackChangesRoundedIcon from '@mui/icons-material/TrackChangesRounded'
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
import { useMessages } from '../i18n'
import type { Messages } from '../i18n/en'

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

  const focusFilterButtons = (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
      <Tooltip title={t.toolbar.filterActiveHint} arrow>
        <ButtonBase
          aria-pressed={boardFilter === 'active'}
          onClick={() => toggleFilter('active')}
          sx={(th) => ({
            px: 1.125,
            py: 0.4375,
            borderRadius: '8px',
            fontSize: 12,
            fontWeight: 500,
            ...numericFont,
            border: `1px solid ${
              boardFilter === 'active'
                ? th.vars.palette.signal.main
                : th.vars.palette.surface.border
            }`,
            color:
              boardFilter === 'active'
                ? th.vars.palette.signal.main
                : th.vars.palette.text.secondary,
            backgroundColor:
              boardFilter === 'active'
                ? th.vars.palette.signal.surface
                : 'transparent',
            transition: 'all 120ms ease',
            '&:hover': {
              color:
                boardFilter === 'active'
                  ? th.vars.palette.signal.main
                  : th.vars.palette.text.primary,
            },
          })}
        >
          {activity.activeCount > 0
            ? `${t.toolbar.filterActive} (${activity.activeCount})`
            : t.toolbar.filterActive}
        </ButtonBase>
      </Tooltip>
      <Tooltip title={t.toolbar.filterAlertsHint} arrow>
        <ButtonBase
          aria-pressed={boardFilter === 'alerts'}
          onClick={() => toggleFilter('alerts')}
          sx={(th) => ({
            px: 1.125,
            py: 0.4375,
            borderRadius: '8px',
            fontSize: 12,
            fontWeight: 500,
            ...numericFont,
            border: `1px solid ${
              boardFilter === 'alerts'
                ? th.vars.palette.signal.main
                : th.vars.palette.surface.border
            }`,
            color:
              boardFilter === 'alerts'
                ? th.vars.palette.signal.main
                : th.vars.palette.text.secondary,
            backgroundColor:
              boardFilter === 'alerts'
                ? th.vars.palette.signal.surface
                : 'transparent',
            transition: 'all 120ms ease',
            '&:hover': {
              color:
                boardFilter === 'alerts'
                  ? th.vars.palette.signal.main
                  : th.vars.palette.text.primary,
            },
          })}
        >
          {watchedAlertSymbols > 0
            ? `${t.toolbar.filterAlerts} (${watchedAlertSymbols})`
            : t.toolbar.filterAlerts}
        </ButtonBase>
      </Tooltip>
    </Stack>
  )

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

    return (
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

            {/* Focus filters: balanced 2-column pills with tabular count badges */}
            <Stack sx={{ gap: 0.875 }}>
              <Typography component="span" sx={sectionLabelSx}>
                {t.toolbar.filterLabel}
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 1,
                }}
              >
                {[
                  {
                    key: 'active' as const,
                    label: t.toolbar.filterActive,
                    count: activity.activeCount,
                  },
                  {
                    key: 'alerts' as const,
                    label: t.toolbar.filterAlerts,
                    count: watchedAlertSymbols,
                  },
                ].map((item) => {
                  const active = boardFilter === item.key
                  return (
                    <ButtonBase
                      key={item.key}
                      aria-pressed={active}
                      onClick={() => toggleFilter(item.key)}
                      sx={(th) => ({
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                        px: 1.25,
                        py: 0.875,
                        borderRadius: '10px',
                        fontSize: 13,
                        fontWeight: active ? 600 : 500,
                        border: `1px solid ${
                          active
                            ? th.vars.palette.signal.main
                            : th.vars.palette.surface.border
                        }`,
                        color: active
                          ? th.vars.palette.signal.main
                          : th.vars.palette.text.secondary,
                        backgroundColor: active
                          ? th.vars.palette.signal.surface
                          : th.vars.palette.surface.subtle,
                        transition:
                          'background-color 140ms ease, border-color 140ms ease, color 140ms ease',
                      })}
                    >
                      <Typography
                        component="span"
                        noWrap
                        sx={{
                          fontSize: 13,
                          fontWeight: 'inherit',
                          color: 'inherit',
                        }}
                      >
                        {item.label}
                      </Typography>
                      <Box
                        component="span"
                        sx={(th) => ({
                          px: 0.75,
                          py: 0.125,
                          minWidth: 22,
                          textAlign: 'center',
                          borderRadius: '999px',
                          fontSize: 11.5,
                          fontWeight: 600,
                          lineHeight: 1.4,
                          ...numericFont,
                          bgcolor: active
                            ? th.vars.palette.signal.main
                            : th.vars.palette.surface.raised,
                          color: active
                            ? th.vars.palette.background.paper
                            : th.vars.palette.text.secondary,
                        })}
                      >
                        {item.count}
                      </Box>
                    </ButtonBase>
                  )
                })}
              </Box>
            </Stack>

            {/* Display toggles: compact 2-column switch tiles */}
            <Stack sx={{ gap: 0.875 }}>
              <Typography component="span" sx={sectionLabelSx}>
                {t.toolbar.displayLabel}
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 1,
                }}
              >
                <FormControlLabel
                  labelPlacement="start"
                  control={
                    <Switch
                      size="small"
                      checked={compactCard}
                      onChange={(event) => setCompactCard(event.target.checked)}
                    />
                  }
                  label={t.toolbar.compact}
                  sx={(th) => ({
                    m: 0,
                    px: 1.25,
                    py: 0.5,
                    minHeight: 38,
                    borderRadius: '10px',
                    bgcolor: 'surface.subtle',
                    border: `1px solid ${th.vars.palette.surface.border}`,
                    justifyContent: 'space-between',
                    '& .MuiFormControlLabel-label': {
                      fontSize: 13,
                      fontWeight: 500,
                      color: compactCard ? 'text.primary' : 'text.secondary',
                    },
                  })}
                />
                <FormControlLabel
                  labelPlacement="start"
                  disabled={compactCard}
                  control={
                    <Switch
                      size="small"
                      checked={klineVolume}
                      onChange={(event) => setKlineVolume(event.target.checked)}
                    />
                  }
                  label={t.toolbar.klineVolume}
                  sx={(th) => ({
                    m: 0,
                    px: 1.25,
                    py: 0.5,
                    minHeight: 38,
                    borderRadius: '10px',
                    bgcolor: 'surface.subtle',
                    border: `1px solid ${th.vars.palette.surface.border}`,
                    justifyContent: 'space-between',
                    opacity: compactCard ? 0.5 : 1,
                    '& .MuiFormControlLabel-label': {
                      fontSize: 13,
                      fontWeight: 500,
                      color:
                        klineVolume && !compactCard
                          ? 'text.primary'
                          : 'text.secondary',
                    },
                  })}
                />
              </Box>
            </Stack>

            {/* Board actions: clean 2-column solid row (Backup lives in mobile drawer footer) */}
            <Box
              sx={(th) => ({
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 1,
                pt: 1.5,
                borderTop: `1px solid ${th.vars.palette.surface.border}`,
              })}
            >
              <ButtonBase
                onClick={() => {
                  setExpanded(false)
                  openMarketRadar()
                }}
                sx={(th) => ({
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 0.75,
                  py: 1,
                  px: 1.25,
                  borderRadius: '10px',
                  fontSize: 13,
                  fontWeight: 500,
                  color: 'text.primary',
                  bgcolor: 'surface.subtle',
                  border: `1px solid ${th.vars.palette.surface.border}`,
                  transition:
                    'border-color 140ms ease, background-color 140ms ease',
                  '&:hover': {
                    borderColor: th.vars.palette.surface.marker,
                  },
                })}
              >
                <TrackChangesRoundedIcon
                  sx={{ fontSize: 16, color: 'primary.main' }}
                />
                {t.radar.action}
              </ButtonBase>
              <ButtonBase
                onClick={() => {
                  setExpanded(false)
                  setNewGroupOpen(true)
                }}
                sx={(th) => ({
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 0.75,
                  py: 1,
                  px: 1.25,
                  borderRadius: '10px',
                  fontSize: 13,
                  fontWeight: 500,
                  color: 'text.primary',
                  bgcolor: 'surface.subtle',
                  border: `1px solid ${th.vars.palette.surface.border}`,
                  transition:
                    'border-color 140ms ease, background-color 140ms ease',
                  '&:hover': {
                    borderColor: th.vars.palette.surface.marker,
                  },
                })}
              >
                <CreateNewFolderOutlinedIcon
                  sx={{ fontSize: 16, color: 'text.secondary' }}
                />
                {t.groups.newGroup}
              </ButtonBase>
            </Box>
          </Stack>
        </Collapse>
        {newGroupDialog}
      </Box>
    )
  }

  return (
    <>
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          gap: 3,
          flexWrap: 'wrap',
          mb: 2.5,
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
        {/* Switches rather than segmented tracks: the controls to the left each
            pick one of several readings of the board, and these only toggle a
            display layer. Labels go after the control so they line up with the
            labels to their left, which sit before their tracks. */}
        <Stack direction="row" sx={{ alignItems: 'center', gap: 2 }}>
          <Tooltip title={t.toolbar.compactHint} arrow>
            <FormControlLabel
              control={
                <Switch
                  size="small"
                  checked={compactCard}
                  onChange={(event) => setCompactCard(event.target.checked)}
                />
              }
              label={t.toolbar.compact}
              sx={{
                ml: 0,
                mr: 0,
                '& .MuiFormControlLabel-label': {
                  ml: 0.5,
                  fontSize: 13,
                  color: 'text.secondary',
                },
              }}
            />
          </Tooltip>
          <Tooltip title={t.toolbar.klineVolumeHint} arrow>
            <FormControlLabel
              disabled={compactCard}
              control={
                <Switch
                  size="small"
                  checked={klineVolume}
                  onChange={(event) => setKlineVolume(event.target.checked)}
                />
              }
              label={t.toolbar.klineVolume}
              sx={{
                ml: 0,
                mr: 0,
                '& .MuiFormControlLabel-label': {
                  // The switch's own padding is all that separates it from its
                  // label otherwise, and the two read as one glyph.
                  ml: 0.5,
                  fontSize: 13,
                  color: 'text.secondary',
                },
              }}
            />
          </Tooltip>
          {focusFilterButtons}
          <Tooltip title={t.radar.actionHint} arrow>
            <IconButton
              size="small"
              aria-label={t.radar.action}
              onClick={openMarketRadar}
              sx={{ color: 'text.secondary' }}
            >
              <TrackChangesRoundedIcon sx={{ fontSize: 19 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title={t.backup.actionHint} arrow>
            <IconButton
              size="small"
              aria-label={t.backup.title}
              onClick={openWorkspaceBackup}
              sx={{ color: 'text.secondary' }}
            >
              <BackupOutlinedIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Tooltip>
          <Tooltip title={t.groups.newGroup} arrow>
            <IconButton
              size="small"
              aria-label={t.groups.newGroup}
              onClick={() => setNewGroupOpen(true)}
              sx={{ color: 'text.secondary' }}
            >
              <CreateNewFolderOutlinedIcon sx={{ fontSize: 19 }} />
            </IconButton>
          </Tooltip>
        </Stack>
        <OkxBoardBreadth />
      </Stack>
      {newGroupDialog}
    </>
  )
}
