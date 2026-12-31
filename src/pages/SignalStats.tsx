import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  InputAdornment,
  Divider,
  ListItemIcon,
  ListSubheader,
  Menu,
  MenuItem,
  Paper,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import TuneRounded from '@mui/icons-material/TuneRounded'
import InsightsRounded from '@mui/icons-material/InsightsRounded'
import CloseRoundedIcon from '@mui/icons-material/CloseRounded'
import CloudDownloadOutlinedIcon from '@mui/icons-material/CloudDownloadOutlined'
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined'
import FilterAltOffOutlinedIcon from '@mui/icons-material/FilterAltOffOutlined'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
import SearchRoundedIcon from '@mui/icons-material/SearchRounded'
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react'
import { useNavigate } from 'react-router'

import {
  preferencesKey,
  readFilters,
} from '../components/signal-stats/filterPreferences'
import ObservationStats from '../components/signal-stats/ObservationStats'
import SignalStatsCharts from '../components/signal-stats/SignalStatsCharts'
import SignalStatsKpis, {
  MonitorDetails,
} from '../components/signal-stats/SignalStatsKpis'
import {
  horizonLabel,
  LOW_CONFIDENCE_SAMPLES,
  signalStatsCardSx,
} from '../components/signal-stats/shared'
import {
  type BreakdownTab,
  SignalStatsBreakdownTable,
  SignalStatsRecentSamplesTable,
} from '../components/signal-stats/SignalStatsTables'
import { numericFont } from '../fonts'
import { backfillJournalOutcomes } from '../hooks/useOkxJournalBackfill'
import { useMessages } from '../i18n'
import {
  clearJournal,
  getAllJournalSamples,
  getMonitorSegments,
  putJournalSamples,
  subscribeJournal,
} from '../store/signalJournalDb'
import {
  scopeSegments,
  clipSegments,
  MONITOR_RETENTION_MS,
  type MonitorSegment,
} from '../utils/monitorCoverage'
import { burstIndex } from '../utils/signalSampling'
import { openOkxDetail } from '../store/useOkxDetailStore'
import {
  buildAnalyticsReport,
  SIGNAL_WINDOW_MS,
  filterSignalSamples,
  samplesToCsv,
  sortBreakdownRows,
  type BreakdownRow,
  type BreakdownSortKey,
  type OutcomeHorizon,
  type SignalDirectionFilter,
  type SignalDrilldown,
  type SignalMacroFilter,
  type SignalSample,
  type SignalSourceFilter,
  type SignalTierFilter,
  type SignalWindowFilter,
  type SortOrder,
} from '../utils/signalAnalytics'

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function isSignalSample(value: unknown): value is SignalSample {
  if (!value || typeof value !== 'object') return false
  const row = value as Partial<SignalSample>
  return (
    typeof row.id === 'string' &&
    typeof row.instId === 'string' &&
    typeof row.at === 'number' &&
    typeof row.triggerPrice === 'number' &&
    Array.isArray(row.kinds)
  )
}

function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: Record<T, string>
  onChange: (value: T) => void
}) {
  return (
    <Stack sx={{ gap: 0.75, minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary">
        {label}
      </Typography>
      <ToggleButtonGroup
        aria-label={label}
        size="small"
        exclusive
        fullWidth
        value={value}
        onChange={(_, next: T | null) => {
          if (next) onChange(next)
        }}
        sx={{
          '& .MuiToggleButton-root': {
            px: 0.5,
            minHeight: { xs: 36, md: 30 },
            lineHeight: 1.25,
            fontSize: 13,
          },
        }}
      >
        {Object.keys(options).map((key) => (
          <ToggleButton key={key} value={key}>
            {options[key as T]}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Stack>
  )
}

export default function SignalStats() {
  const t = useMessages()
  const [saved] = useState(readFilters)
  const [version, setVersion] = useState(saved.version)
  const [dataAnchor, setDataAnchor] = useState<HTMLElement | null>(null)
  const [moreFilters, setMoreFilters] = useState(false)
  const [compare, setCompare] = useState(false)
  const lab = t.signalLab
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [allSamples, setAllSamples] = useState<SignalSample[]>([])
  const [windowFilter, setWindowFilter] = useState<SignalWindowFilter>(
    saved.window,
  )
  const [segments, setSegments] = useState<MonitorSegment[]>([])
  useEffect(() => {
    let disposed = false
    const refresh = async () => {
      const now = Date.now()
      const start =
        now -
        (windowFilter === 'all'
          ? MONITOR_RETENTION_MS
          : SIGNAL_WINDOW_MS[windowFilter])
      const rows = await getMonitorSegments(start)
      if (!disposed) setSegments(clipSegments(rows, start, now))
    }
    const tick = () => {
      if (document.visibilityState === 'hidden') return
      void refresh().catch((error) =>
        console.error('Cannot read monitor coverage', error),
      )
    }
    tick()
    const timer = setInterval(tick, 30000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', tick)
      clearInterval(timer)
    }
  }, [windowFilter])
  const [horizon, setHorizon] = useState<OutcomeHorizon>(saved.horizon)
  const [sourceFilter, setSourceFilter] = useState<SignalSourceFilter>(
    saved.source,
  )
  const [tierFilter, setTierFilter] = useState<SignalTierFilter>(saved.tier)
  const [macroFilter, setMacroFilter] = useState<SignalMacroFilter>(saved.macro)
  const [directionFilter, setDirectionFilter] = useState<SignalDirectionFilter>(
    saved.direction,
  )
  const [symbolQuery, setSymbolQuery] = useState(saved.symbolQuery)
  const [drilldown, setDrilldown] = useState<SignalDrilldown | null>(
    saved.drilldown,
  )
  const [tab, setTab] = useState<BreakdownTab>('regime')
  const [sortKey, setSortKey] = useState<BreakdownSortKey>('total')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [backfilling, setBackfilling] = useState(false)
  const [clearDialogOpen, setClearDialogOpen] = useState(false)
  const [notice, setNotice] = useState<{
    severity: 'info' | 'success' | 'error'
    text: string
  } | null>(null)

  const reload = useCallback(async () => {
    const items = await getAllJournalSamples()
    setAllSamples(items)
  }, [])

  useEffect(() => {
    void reload()
    return subscribeJournal(() => {
      void reload()
    })
  }, [reload])

  useEffect(() => {
    try {
      localStorage.setItem(
        preferencesKey,
        JSON.stringify({
          window: windowFilter,
          horizon,
          source: sourceFilter,
          tier: tierFilter,
          macro: macroFilter,
          direction: directionFilter,
          symbolQuery,
          version,
          drilldown,
        }),
      )
    } catch {
      /* Filtering still works without storage. */
    }
  }, [
    windowFilter,
    horizon,
    sourceFilter,
    tierFilter,
    macroFilter,
    directionFilter,
    symbolQuery,
    version,
    drilldown,
  ])

  const baseSamples = useMemo(
    () =>
      filterSignalSamples(
        allSamples.filter(
          (s) =>
            version === 'all' ||
            (version === 'v2') === (s.analyticsVersion === 2),
        ),
        {
          window: windowFilter,
          source: sourceFilter,
          tier: tierFilter,
          macro: macroFilter,
          direction: directionFilter,
          symbolQuery,
        },
      ),
    [
      allSamples,
      version,
      windowFilter,
      sourceFilter,
      tierFilter,
      macroFilter,
      directionFilter,
      symbolQuery,
    ],
  )

  const activeSamples = useMemo(
    () =>
      drilldown
        ? filterSignalSamples(baseSamples, { drilldown, horizon })
        : baseSamples,
    [baseSamples, drilldown, horizon],
  )

  const burstIds = useMemo(() => burstIndex(allSamples), [allSamples])
  const options = useMemo(
    () => ({ segments: sourceFilter === 'backtest' ? [] : segments, burstIds }),
    [segments, burstIds, sourceFilter],
  )
  const baseReport = useMemo(
    () => buildAnalyticsReport(baseSamples, horizon, options),
    [baseSamples, horizon, options],
  )

  const activeSegments = useMemo(
    () =>
      sourceFilter === 'backtest' ? [] : scopeSegments(segments, drilldown),
    [segments, drilldown, sourceFilter],
  )
  const activeReport = useMemo(
    () =>
      drilldown
        ? buildAnalyticsReport(activeSamples, horizon, {
            segments: activeSegments,
            burstIds,
          })
        : baseReport,
    [drilldown, activeSamples, horizon, baseReport, activeSegments, burstIds],
  )

  const versions = { all: lab.allVersions, v2: lab.windowed, old: lab.legacy }
  const sources = {
    all: lab.sourceAll,
    live: lab.sourceLive,
    backtest: lab.sourceBacktest,
  }
  const tiers = {
    all: lab.tierAll,
    high: lab.tierHigh,
    standard: lab.tierStandard,
  }
  const macros = {
    all: lab.macroAll,
    exclude: lab.macroExclude,
    only: lab.macroOnly,
  }
  const directions = { all: lab.dirAll, up: lab.dirUp, down: lab.dirDown }
  const applied = [
    {
      value: version,
      label: versions[version],
      reset: () => setVersion('all'),
    },
    {
      value: sourceFilter,
      label: sources[sourceFilter],
      reset: () => setSourceFilter('all'),
    },
    {
      value: tierFilter,
      label: tiers[tierFilter],
      reset: () => setTierFilter('all'),
    },
    {
      value: macroFilter,
      label: macros[macroFilter],
      reset: () => setMacroFilter('all'),
    },
    {
      value: directionFilter,
      label: directions[directionFilter],
      reset: () => setDirectionFilter('all'),
    },
  ].filter((item) => item.value !== 'all')
  const hasActiveFilters =
    windowFilter !== '30d' ||
    horizon !== 'm15' ||
    applied.length > 0 ||
    symbolQuery.trim().length > 0 ||
    drilldown !== null

  const handleResetFilters = useCallback(
    (range: SignalWindowFilter = '30d') => {
      setWindowFilter(range)
      setHorizon('m15')
      setVersion('all')
      setSourceFilter('all')
      setTierFilter('all')
      setMacroFilter('all')
      setDirectionFilter('all')
      setSymbolQuery('')
      setDrilldown(null)
    },
    [],
  )

  const handleBackfill = useCallback(async () => {
    setBackfilling(true)
    setNotice(null)
    try {
      const updated = await backfillJournalOutcomes()
      setNotice({
        severity: 'success',
        text: t.signalLab.backfillDone(updated),
      })
    } finally {
      setBackfilling(false)
    }
  }, [t.signalLab])

  const handleImportFile = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return

      try {
        const raw = JSON.parse(await file.text()) as unknown
        const candidate = Array.isArray(raw)
          ? raw
          : raw && typeof raw === 'object' && 'samples' in raw
            ? (raw as { samples: unknown }).samples
            : null
        if (!Array.isArray(candidate)) {
          setNotice({ severity: 'error', text: t.signalLab.importFailed })
          return
        }
        const valid = candidate.filter(isSignalSample).map((sample) => ({
          ...sample,
          source: sample.source ?? ('backtest' as const),
          backdropKinds: sample.backdropKinds ?? [],
          families: sample.families ?? [],
          reasons: sample.reasons ?? [],
          tier: sample.tier ?? ('standard' as const),
          direction: sample.direction ?? ('neutral' as const),
          regime: sample.regime ?? null,
        }))
        if (!valid.length) {
          setNotice({ severity: 'error', text: t.signalLab.importFailed })
          return
        }
        await putJournalSamples(valid)
        setNotice({
          severity: 'success',
          text: t.signalLab.importDone(valid.length),
        })
      } catch {
        setNotice({ severity: 'error', text: t.signalLab.importFailed })
      }
    },
    [t.signalLab],
  )

  const handleExportCsv = useCallback(() => {
    downloadText(
      `signal-samples-${horizon}.csv`,
      samplesToCsv(activeSamples, horizon, burstIds),
      'text/csv;charset=utf-8',
    )
  }, [activeSamples, horizon, burstIds])

  const handleExportJson = useCallback(() => {
    downloadText(
      `signal-report-${horizon}.json`,
      JSON.stringify({
        generatedAt: Date.now(),
        horizon,
        report: activeReport,
        monitorSegments: activeSegments,
        samples: activeSamples,
      }),
      'application/json',
    )
  }, [activeSamples, horizon, activeReport, activeSegments])

  const clearTargetCount = useMemo(() => {
    if (sourceFilter === 'all') return allSamples.length
    return allSamples.filter((sample) => sample.source === sourceFilter).length
  }, [allSamples, sourceFilter])

  const clearScopeLabel = sources[sourceFilter]

  const handleConfirmClear = useCallback(async () => {
    setClearDialogOpen(false)
    await clearJournal(sourceFilter === 'all' ? undefined : sourceFilter)
    handleResetFilters()
    setNotice(null)
  }, [sourceFilter, handleResetFilters])

  const openSymbolDetail = useCallback(
    (instId: string) => {
      openOkxDetail(instId)
      void navigate('/')
    },
    [navigate],
  )

  const regimeLabel = useCallback(
    (key: string) =>
      t.signalLab.regimes[key as keyof typeof t.signalLab.regimes] ?? key,
    [t],
  )

  const kindLabel = useCallback(
    (key: string) =>
      t.signalLab.kinds[key as keyof typeof t.signalLab.kinds] ?? key,
    [t],
  )

  const backdropLabel = useCallback(
    (key: string) =>
      t.signalLab.backdrops[key as keyof typeof t.signalLab.backdrops] ?? key,
    [t],
  )

  const sessionLabel = useCallback(
    (key: string) => {
      if (key === 'asia') return t.signalLab.sessionAsia
      if (key === 'europe') return t.signalLab.sessionEurope
      if (key === 'us') return t.signalLab.sessionUs
      return key
    },
    [t.signalLab],
  )

  const dimensionTitle = useCallback(
    (dimension: SignalDrilldown['dimension']) => {
      switch (dimension) {
        case 'date':
          return t.signalLab.utcDay
        case 'bucket':
          return t.signalLab.chartDistTitle
        case 'regime':
          return t.signalLab.tabRegime
        case 'kind':
          return t.signalLab.tabKind
        case 'backdrop':
          return t.signalLab.tabBackdrop
        case 'session':
          return t.signalLab.tabSession
        case 'symbol':
          return t.signalLab.tabSymbol
      }
    },
    [t.signalLab],
  )

  const formatDrilldownValue = useCallback(
    (d: SignalDrilldown) => {
      switch (d.dimension) {
        case 'date':
        case 'bucket':
          return d.key
        case 'regime':
          return regimeLabel(d.key)
        case 'kind':
          return kindLabel(d.key)
        case 'backdrop':
          return backdropLabel(d.key)
        case 'session':
          return sessionLabel(d.key)
        case 'symbol':
          return d.key.split('-')[0]
      }
    },
    [backdropLabel, kindLabel, regimeLabel, sessionLabel],
  )

  const handleToggleDrilldown = useCallback(
    (dimension: SignalDrilldown['dimension'], key: string) => {
      setDrilldown((prev) =>
        prev && prev.dimension === dimension && prev.key === key
          ? null
          : { dimension, key },
      )
    },
    [],
  )

  const handleSortChange = useCallback((nextKey: BreakdownSortKey) => {
    setSortKey((prevKey) => {
      if (prevKey === nextKey) {
        setSortOrder((prevOrder) => (prevOrder === 'desc' ? 'asc' : 'desc'))
        return prevKey
      }
      setSortOrder('desc')
      return nextKey
    })
  }, [])

  // Keep sibling rows visible on the active drilldown dimension so the user can
  // switch or clear selections in place; cross-tabulate on all other tabs.
  const breakdownSourceReport =
    drilldown && drilldown.dimension === tab ? baseReport : activeReport

  const breakdownRows: Array<{ label: string; row: BreakdownRow }> =
    useMemo(() => {
      let raw: Array<{ label: string; row: BreakdownRow }>
      if (tab === 'regime') {
        raw = breakdownSourceReport.byRegime.map((row) => ({
          label: regimeLabel(row.key),
          row,
        }))
      } else if (tab === 'kind') {
        raw = breakdownSourceReport.byKind.map((row) => ({
          label: kindLabel(row.key),
          row,
        }))
      } else if (tab === 'backdrop') {
        raw = breakdownSourceReport.byBackdrop.map((row) => ({
          label: backdropLabel(row.key),
          row,
        }))
      } else if (tab === 'session') {
        raw = breakdownSourceReport.bySession.map((row) => ({
          label: sessionLabel(row.key),
          row,
        }))
      } else {
        raw = breakdownSourceReport.bySymbol.map((row) => ({
          label: row.key.split('-')[0],
          row,
        }))
      }
      return sortBreakdownRows(raw, sortKey, sortOrder)
    }, [
      tab,
      breakdownSourceReport,
      regimeLabel,
      kindLabel,
      backdropLabel,
      sessionLabel,
      sortKey,
      sortOrder,
    ])

  // A click replaces the current drilldown. Keep every bar on that same base.
  const regimeChartData = useMemo(
    () =>
      baseReport.byRegime
        .filter((r) => r.stats.continuationRate !== null)
        .map((r) => ({
          key: r.key,
          name: regimeLabel(r.key),
          continuation: r.stats.continuationRate ?? 0,
          avgDir: r.stats.avgDirectionalRet ?? 0,
          count: r.stats.directionalCount,
        })),
    [baseReport.byRegime, regimeLabel],
  )

  const drilldownChip = drilldown && (
    <Chip
      size="small"
      color="primary"
      variant="outlined"
      label={t.signalLab.drilldownActive(
        dimensionTitle(drilldown.dimension),
        formatDrilldownValue(drilldown),
      )}
      onDelete={() => setDrilldown(null)}
    />
  )

  return (
    <Stack sx={{ maxWidth: 1280, mx: 'auto', gap: { xs: 1.5, md: 2 } }}>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        sx={{
          gap: 1.5,
          alignItems: { md: 'center' },
          justifyContent: 'space-between',
        }}
      >
        <Box>
          <Typography
            component="h1"
            sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3 }}
          >
            {lab.title}
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.5 }}>
            {lab.subtitle}
          </Typography>
        </Box>
        <Stack
          direction="row"
          sx={{
            gap: 1,
            flexShrink: 0,
            '& .MuiButton-root': {
              flex: { xs: 1, md: 'none' },
              minHeight: { xs: 42, md: 36 },
              px: 1.5,
              color: 'text.primary',
              borderColor: 'surface.border',
              bgcolor: 'background.paper',
            },
          }}
        >
          <Button
            variant="outlined"
            size="small"
            aria-expanded={compare}
            sx={{
              '&&': {
                borderColor: compare ? 'text.secondary' : 'surface.border',
              },
            }}
            aria-controls="model-comparison"
            startIcon={<InsightsRounded />}
            onClick={() => setCompare(!compare)}
          >
            {lab.compareModels}
          </Button>
          {allSamples.length > 0 && (
            <Button
              variant="outlined"
              size="small"
              endIcon={<ExpandMoreRounded />}
              aria-haspopup="menu"
              aria-expanded={Boolean(dataAnchor)}
              onClick={(event) => setDataAnchor(event.currentTarget)}
            >
              {backfilling ? lab.backfilling : lab.manageData}
            </Button>
          )}
        </Stack>
      </Stack>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(e) => void handleImportFile(e)}
      />
      <Menu
        anchorEl={dataAnchor}
        open={Boolean(dataAnchor)}
        onClose={() => setDataAnchor(null)}
        onClick={() => setDataAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { mt: 0.75, minWidth: 208 } } }}
      >
        <MenuItem disabled={backfilling} onClick={() => void handleBackfill()}>
          <ListItemIcon>
            <RefreshRoundedIcon fontSize="small" />
          </ListItemIcon>
          {backfilling ? lab.backfilling : lab.backfill}
        </MenuItem>
        <MenuItem onClick={() => fileInputRef.current?.click()}>
          <ListItemIcon>
            <UploadFileOutlinedIcon fontSize="small" />
          </ListItemIcon>
          {lab.importJson}
        </MenuItem>
        <Divider />
        <ListSubheader
          disableSticky
          sx={{ fontSize: 12, lineHeight: '28px', color: 'text.secondary' }}
        >
          {lab.exportScope(activeSamples.length)}
        </ListSubheader>
        <MenuItem disabled={!activeSamples.length} onClick={handleExportCsv}>
          <ListItemIcon>
            <CloudDownloadOutlinedIcon fontSize="small" />
          </ListItemIcon>
          {lab.exportCsv}
        </MenuItem>
        <MenuItem disabled={!activeSamples.length} onClick={handleExportJson}>
          <ListItemIcon>
            <CloudDownloadOutlinedIcon fontSize="small" />
          </ListItemIcon>
          {lab.exportJson}
        </MenuItem>
        {clearTargetCount > 0 && <Divider />}
        {clearTargetCount > 0 && (
          <MenuItem
            sx={{ color: 'error.main' }}
            onClick={() => setClearDialogOpen(true)}
          >
            <ListItemIcon>
              <DeleteForeverOutlinedIcon fontSize="small" color="error" />
            </ListItemIcon>
            {lab.clear} · {clearScopeLabel} ({clearTargetCount})
          </MenuItem>
        )}
      </Menu>
      <ObservationStats open={compare} />
      {allSamples.length > 0 && (
        <Paper sx={signalStatsCardSx}>
          <Stack sx={{ gap: 1.5 }}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: {
                  xs: '1fr',
                  sm: 'repeat(2,minmax(0,1fr))',
                  md: '1fr 1fr 1.25fr',
                },
                gap: 1.5,
                alignItems: 'end',
              }}
            >
              <Choice
                label={lab.timeRange}
                value={windowFilter}
                onChange={setWindowFilter}
                options={{
                  '24h': lab.window24h,
                  '7d': lab.window7d,
                  '30d': lab.window30d,
                  all: lab.windowAll,
                }}
              />
              <Choice
                label={lab.horizon}
                value={horizon}
                onChange={setHorizon}
                options={horizonLabel}
              />
              <Stack
                direction="row"
                sx={{
                  gap: 1,
                  minWidth: 0,
                  containerType: 'inline-size',
                  gridColumn: { sm: '1/-1', md: 'auto' },
                }}
              >
                <TextField
                  size="small"
                  value={symbolQuery}
                  onChange={(event) => setSymbolQuery(event.target.value)}
                  placeholder={t.signalLab.symbolPlaceholder}
                  fullWidth
                  slotProps={{
                    htmlInput: { 'aria-label': lab.symbolPlaceholder },
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchRoundedIcon
                            sx={{ fontSize: 16, color: 'text.secondary' }}
                          />
                        </InputAdornment>
                      ),
                      endAdornment: symbolQuery ? (
                        <InputAdornment position="end">
                          <IconButton
                            size="small"
                            edge="end"
                            aria-label={t.common.clear}
                            onClick={() => setSymbolQuery('')}
                          >
                            <CloseRoundedIcon sx={{ fontSize: 14 }} />
                          </IconButton>
                        </InputAdornment>
                      ) : undefined,
                      sx: {
                        height: { xs: 42, md: 36 },
                        fontSize: 14,
                        '@container (max-width: 310px)': {
                          '& .MuiInputAdornment-positionStart': {
                            display: symbolQuery ? 'none' : 'flex',
                          },
                        },
                      },
                    },
                  }}
                />

                <Button
                  size="small"
                  color="inherit"
                  variant="outlined"
                  aria-expanded={moreFilters}
                  aria-controls="signal-filters"
                  onClick={() => setMoreFilters(!moreFilters)}
                  startIcon={<TuneRounded />}
                  sx={{
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                    '@container (max-width: 310px)': {
                      '& .MuiButton-startIcon': { display: 'none' },
                    },
                    borderColor: moreFilters ? 'text.secondary' : 'divider',
                  }}
                >
                  {lab.filters}
                  {applied.length > 0 && ' · ' + applied.length}
                </Button>
                {hasActiveFilters && (
                  <Button
                    size="small"
                    color="inherit"
                    aria-label={lab.resetFilters}
                    title={lab.resetFilters}
                    onClick={() => handleResetFilters()}
                    sx={{
                      color: 'text.secondary',
                      whiteSpace: 'nowrap',
                      flexShrink: 0,
                      gap: 1,
                      '@container (max-width: 380px)': {
                        minWidth: 42,
                        '& > .reset-label': { display: 'none' },
                      },
                    }}
                  >
                    <FilterAltOffOutlinedIcon sx={{ fontSize: 18 }} />
                    <span className="reset-label">{lab.resetFilters}</span>
                  </Button>
                )}
              </Stack>
            </Box>
            {moreFilters && (
              <Box
                id="signal-filters"
                sx={{
                  display: 'grid',
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(2,minmax(0,1fr))',
                    lg: 'repeat(3,minmax(0,1fr))',
                  },
                  gap: 1.5,
                  pt: 1.5,
                  borderTop: 1,
                  borderColor: 'divider',
                }}
              >
                <Choice
                  label={lab.version}
                  value={version}
                  options={versions}
                  onChange={setVersion}
                />
                <Choice
                  label={lab.colSource}
                  value={sourceFilter}
                  options={sources}
                  onChange={setSourceFilter}
                />
                <Choice
                  label={lab.tier}
                  value={tierFilter}
                  options={tiers}
                  onChange={setTierFilter}
                />
                <Choice
                  label={lab.event}
                  value={macroFilter}
                  options={macros}
                  onChange={setMacroFilter}
                />
                <Choice
                  label={lab.direction}
                  value={directionFilter}
                  options={directions}
                  onChange={setDirectionFilter}
                />
              </Box>
            )}
            {((!moreFilters && applied.length > 0) || drilldownChip) && (
              <Stack
                direction="row"
                sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}
              >
                {!moreFilters &&
                  applied.map((item) => (
                    <Chip
                      key={item.label}
                      label={item.label}
                      size="small"
                      onDelete={item.reset}
                    />
                  ))}
                {drilldownChip}
              </Stack>
            )}
          </Stack>
        </Paper>
      )}

      {notice && (
        <Alert
          severity={notice.severity}
          variant="outlined"
          onClose={() => setNotice(null)}
        >
          {notice.text}
        </Alert>
      )}

      {sourceFilter !== 'backtest' && (
        <MonitorDetails rows={activeSegments} report={activeReport} />
      )}
      {allSamples.length === 0 ? (
        <Paper sx={{ ...signalStatsCardSx, p: 4, textAlign: 'center' }}>
          <Typography sx={{ fontSize: 16, fontWeight: 600 }}>
            {t.signalLab.emptyTitle}
          </Typography>
          <Typography
            sx={{
              fontSize: 13,
              color: 'text.secondary',
              mt: 1,
              maxWidth: 640,
              mx: 'auto',
            }}
          >
            {t.signalLab.emptyBody}
          </Typography>
          <Button
            variant="contained"
            startIcon={<UploadFileOutlinedIcon />}
            sx={{ mt: 2 }}
            onClick={() => fileInputRef.current?.click()}
          >
            {lab.importJson}
          </Button>
          <Box component="details" sx={{ mt: 2 }}>
            <Typography
              component="summary"
              sx={{
                cursor: 'pointer',
                fontSize: 13,
                color: 'text.secondary',
                display: 'list-item',
              }}
            >
              {lab.backtestHelp}
            </Typography>
            <Box
              component="pre"
              sx={{
                ...numericFont,
                display: 'inline-block',
                mt: 2,
                px: 2,
                py: 1,
                borderRadius: '8px',
                backgroundColor: 'surface.subtle',
                fontSize: 12,
                color: 'text.primary',
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
                maxWidth: '100%',
              }}
            >
              pnpm backtest --days 7 --out backtest-reports/report.json
            </Box>
          </Box>
        </Paper>
      ) : activeSamples.length === 0 ? (
        <Paper sx={{ ...signalStatsCardSx, p: 4, textAlign: 'center' }}>
          <Typography sx={{ fontSize: 16, fontWeight: 600 }}>
            {t.signalLab.filteredEmptyTitle}
          </Typography>
          <Typography
            sx={{
              fontSize: 13,
              color: 'text.secondary',
              mt: 1,
              maxWidth: 560,
              mx: 'auto',
            }}
          >
            {t.signalLab.filteredEmptyBody(allSamples.length)}
          </Typography>
          <Button
            size="small"
            variant="outlined"
            startIcon={<FilterAltOffOutlinedIcon sx={{ fontSize: 16 }} />}
            onClick={() => handleResetFilters('all')}
            sx={{ mt: 2 }}
          >
            {lab.showAll}
          </Button>
        </Paper>
      ) : (
        <>
          <SignalStatsKpis report={activeReport} horizon={horizon} />
          <Stack
            direction="row"
            sx={{
              flexWrap: 'wrap',
              gap: 1,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Typography variant="caption" color="text.secondary">
              {lab.chartHint}
            </Typography>
            {activeReport.overall.directionalCount < LOW_CONFIDENCE_SAMPLES && (
              <Typography
                role="status"
                variant="caption"
                sx={{ color: 'signal.main' }}
              >
                {lab.smallSample(activeReport.overall.directionalCount)}
              </Typography>
            )}
            {drilldownChip}
          </Stack>
          <SignalStatsCharts
            selected={drilldown}
            onSelect={handleToggleDrilldown}
            regimeChartData={regimeChartData}
            distribution={baseReport.distribution}
            dailyTrend={baseReport.dailyTrend}
            horizon={horizon}
          />
          <SignalStatsBreakdownTable
            tab={tab}
            onTabChange={setTab}
            rows={breakdownRows}
            activeDrilldown={drilldown}
            drilldownChip={drilldownChip}
            onSelectRow={handleToggleDrilldown}
            sortKey={sortKey}
            sortOrder={sortOrder}
            onSortChange={handleSortChange}
          />
          <SignalStatsRecentSamplesTable
            samples={activeSamples}
            onSelectSymbol={openSymbolDetail}
            kindLabel={kindLabel}
            backdropLabel={backdropLabel}
          />
        </>
      )}

      <Dialog
        open={clearDialogOpen}
        onClose={() => setClearDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>{t.signalLab.clearDialogTitle}</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ fontSize: 13 }}>
            {t.signalLab.clearDialogBody(clearTargetCount, clearScopeLabel)}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button
            autoFocus
            variant="outlined"
            onClick={() => setClearDialogOpen(false)}
          >
            {t.signalLab.clearCancel}
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => void handleConfirmClear()}
          >
            {t.signalLab.clearConfirm}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}
