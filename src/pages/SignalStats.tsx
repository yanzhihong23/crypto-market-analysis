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
  Paper,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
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

import { useLocale } from '../i18n'
import ObservationStats from '../components/signal-stats/ObservationStats'
import SignalStatsCharts from '../components/signal-stats/SignalStatsCharts'
import SignalStatsKpis from '../components/signal-stats/SignalStatsKpis'
import { signalStatsCardSx } from '../components/signal-stats/shared'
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
  putJournalSamples,
  subscribeJournal,
} from '../store/signalJournalDb'
import { openOkxDetail } from '../store/useOkxDetailStore'
import {
  buildAnalyticsReport,
  filterSignalSamples,
  samplesToCsv,
  sortBreakdownRows,
  type BreakdownDimension,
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

export default function SignalStats() {
  const t = useMessages()
  const lang = useLocale()
  const [version, setVersion] = useState<'all' | 'old' | 'v2'>('all')
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [allSamples, setAllSamples] = useState<SignalSample[]>([])
  const [windowFilter, setWindowFilter] = useState<SignalWindowFilter>('30d')
  const [horizon, setHorizon] = useState<OutcomeHorizon>('m15')
  const [sourceFilter, setSourceFilter] = useState<SignalSourceFilter>('all')
  const [tierFilter, setTierFilter] = useState<SignalTierFilter>('all')
  const [macroFilter, setMacroFilter] = useState<SignalMacroFilter>('all')
  const [directionFilter, setDirectionFilter] =
    useState<SignalDirectionFilter>('all')
  const [symbolQuery, setSymbolQuery] = useState('')
  const [drilldown, setDrilldown] = useState<SignalDrilldown | null>(null)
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
      drilldown ? filterSignalSamples(baseSamples, { drilldown }) : baseSamples,
    [baseSamples, drilldown],
  )

  const partial = useMemo(() => {
    const rows = activeSamples.flatMap((s) => {
      const m = s.outcomes?.[horizon]
      return m?.coverage === 'partial' ? [m] : []
    })
    const avg = (k: 'mfe' | 'mae') =>
      rows.length
        ? (rows.reduce((v, m) => v + m[k], 0) / rows.length).toFixed(2) + '%'
        : '—'
    return { n: rows.length, mfe: avg('mfe'), mae: avg('mae') }
  }, [activeSamples, horizon])
  const baseReport = useMemo(
    () => buildAnalyticsReport(baseSamples, horizon),
    [baseSamples, horizon],
  )

  const activeReport = useMemo(
    () =>
      drilldown ? buildAnalyticsReport(activeSamples, horizon) : baseReport,
    [drilldown, activeSamples, horizon, baseReport],
  )

  const hasActiveFilters =
    windowFilter !== '30d' ||
    sourceFilter !== 'all' ||
    tierFilter !== 'all' ||
    macroFilter !== 'all' ||
    directionFilter !== 'all' ||
    symbolQuery.trim().length > 0 ||
    drilldown !== null

  const handleResetFilters = useCallback(() => {
    setWindowFilter('all')
    setSourceFilter('all')
    setTierFilter('all')
    setMacroFilter('all')
    setDirectionFilter('all')
    setSymbolQuery('')
    setDrilldown(null)
  }, [])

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
      samplesToCsv(activeSamples),
      'text/csv;charset=utf-8',
    )
  }, [activeSamples, horizon])

  const handleExportJson = useCallback(() => {
    downloadText(
      `signal-report-${horizon}.json`,
      JSON.stringify({
        generatedAt: Date.now(),
        horizon,
        report: activeReport,
        samples: activeSamples,
      }),
      'application/json',
    )
  }, [activeSamples, horizon, activeReport])

  const clearTargetCount = useMemo(() => {
    if (sourceFilter === 'all') return allSamples.length
    return allSamples.filter((sample) => sample.source === sourceFilter).length
  }, [allSamples, sourceFilter])

  const clearScopeLabel =
    sourceFilter === 'live'
      ? t.signalLab.sourceLive
      : sourceFilter === 'backtest'
        ? t.signalLab.sourceBacktest
        : t.signalLab.sourceAll

  const handleConfirmClear = useCallback(async () => {
    setClearDialogOpen(false)
    await clearJournal(sourceFilter === 'all' ? undefined : sourceFilter)
    setDrilldown(null)
    setNotice(null)
  }, [sourceFilter])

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
    (dimension: BreakdownDimension) => {
      switch (dimension) {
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
    (dimension: BreakdownDimension, key: string) => {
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

  const regimeChartData = useMemo(
    () =>
      activeReport.byRegime
        .filter((r) => r.stats.continuationRate !== null)
        .map((r) => ({
          key: r.key,
          name: regimeLabel(r.key),
          continuation: r.stats.continuationRate ?? 0,
          avgDir: r.stats.avgDirectionalRet ?? 0,
          count: r.stats.directionalCount,
        })),
    [activeReport.byRegime, regimeLabel],
  )

  return (
    <Stack sx={{ maxWidth: 1280, mx: 'auto', gap: 2.5 }}>
      {/* Header + actions */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        sx={{
          alignItems: { xs: 'stretch', md: 'flex-start' },
          justifyContent: 'space-between',
          gap: 1.5,
        }}
      >
        <Box>
          <Typography
            component="h1"
            sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.25 }}
          >
            {t.signalLab.title}
          </Typography>
          <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.5 }}>
            {t.signalLab.subtitle}
          </Typography>
        </Box>

        <Stack
          direction="row"
          sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => void handleImportFile(e)}
          />
          <Button
            size="small"
            variant="outlined"
            startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
            disabled={backfilling}
            onClick={() => void handleBackfill()}
          >
            {backfilling ? t.signalLab.backfilling : t.signalLab.backfill}
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<UploadFileOutlinedIcon sx={{ fontSize: 16 }} />}
            onClick={() => fileInputRef.current?.click()}
          >
            {t.signalLab.importJson}
          </Button>
          <Button
            size="small"
            variant="outlined"
            disabled={!activeSamples.length}
            startIcon={<CloudDownloadOutlinedIcon sx={{ fontSize: 16 }} />}
            onClick={handleExportCsv}
          >
            {t.signalLab.exportCsv}
          </Button>
          <Button
            size="small"
            variant="outlined"
            disabled={!activeSamples.length}
            onClick={handleExportJson}
          >
            {t.signalLab.exportJson}
          </Button>
          {clearTargetCount > 0 && (
            <Button
              size="small"
              color="inherit"
              startIcon={<DeleteForeverOutlinedIcon sx={{ fontSize: 16 }} />}
              onClick={() => setClearDialogOpen(true)}
              sx={{ color: 'text.secondary' }}
            >
              {t.signalLab.clear}
            </Button>
          )}
        </Stack>
      </Stack>

      <ObservationStats />
      <Stack
        direction="row"
        sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
      >
        <Typography variant="caption">
          {lang === 'zh' ? '正式统计口径' : 'Official metrics'}
        </Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={version}
          onChange={(_, v) => v && setVersion(v)}
        >
          <ToggleButton value="v2">
            {lang === 'zh' ? '新版 · 窗口内' : 'Windowed'}
          </ToggleButton>
          <ToggleButton value="old">
            {lang === 'zh' ? '历史 / 未标记' : 'Legacy'}
          </ToggleButton>
          <ToggleButton value="all">
            {lang === 'zh' ? '合并查看' : 'All versions'}
          </ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      {/* Filter bar */}
      <Stack sx={{ gap: 1.25 }}>
        <Stack
          direction="row"
          sx={{ flexWrap: 'wrap', gap: 1.25, alignItems: 'center' }}
        >
          <ToggleButtonGroup
            size="small"
            exclusive
            value={windowFilter}
            onChange={(_, next: SignalWindowFilter | null) => {
              if (next) setWindowFilter(next)
            }}
          >
            <ToggleButton value="24h">{t.signalLab.window24h}</ToggleButton>
            <ToggleButton value="7d">{t.signalLab.window7d}</ToggleButton>
            <ToggleButton value="30d">{t.signalLab.window30d}</ToggleButton>
            <ToggleButton value="all">{t.signalLab.windowAll}</ToggleButton>
          </ToggleButtonGroup>

          <ToggleButtonGroup
            size="small"
            exclusive
            value={horizon}
            onChange={(_, next: OutcomeHorizon | null) => {
              if (next) setHorizon(next)
            }}
          >
            <ToggleButton value="m5">5m</ToggleButton>
            <ToggleButton value="m15">15m</ToggleButton>
            <ToggleButton value="h1">1h</ToggleButton>
            <ToggleButton value="h4">4h</ToggleButton>
          </ToggleButtonGroup>

          <ToggleButtonGroup
            size="small"
            exclusive
            value={sourceFilter}
            onChange={(_, next: SignalSourceFilter | null) => {
              if (next) setSourceFilter(next)
            }}
          >
            <ToggleButton value="all">{t.signalLab.sourceAll}</ToggleButton>
            <ToggleButton value="live">{t.signalLab.sourceLive}</ToggleButton>
            <ToggleButton value="backtest">
              {t.signalLab.sourceBacktest}
            </ToggleButton>
          </ToggleButtonGroup>
        </Stack>

        <Stack
          direction="row"
          sx={{ flexWrap: 'wrap', gap: 1.25, alignItems: 'center' }}
        >
          <ToggleButtonGroup
            size="small"
            exclusive
            value={tierFilter}
            onChange={(_, next: SignalTierFilter | null) => {
              if (next) setTierFilter(next)
            }}
          >
            <ToggleButton value="all">{t.signalLab.tierAll}</ToggleButton>
            <ToggleButton value="high">{t.signalLab.tierHigh}</ToggleButton>
            <ToggleButton value="standard">
              {t.signalLab.tierStandard}
            </ToggleButton>
          </ToggleButtonGroup>

          <ToggleButtonGroup
            size="small"
            exclusive
            value={macroFilter}
            onChange={(_, next: SignalMacroFilter | null) => {
              if (next) setMacroFilter(next)
            }}
          >
            <ToggleButton value="all">{t.signalLab.macroAll}</ToggleButton>
            <ToggleButton value="exclude">
              {t.signalLab.macroExclude}
            </ToggleButton>
            <ToggleButton value="only">{t.signalLab.macroOnly}</ToggleButton>
          </ToggleButtonGroup>

          <ToggleButtonGroup
            size="small"
            exclusive
            value={directionFilter}
            onChange={(_, next: SignalDirectionFilter | null) => {
              if (next) setDirectionFilter(next)
            }}
          >
            <ToggleButton value="all">{t.signalLab.dirAll}</ToggleButton>
            <ToggleButton value="up">{t.signalLab.dirUp}</ToggleButton>
            <ToggleButton value="down">{t.signalLab.dirDown}</ToggleButton>
          </ToggleButtonGroup>

          <TextField
            size="small"
            value={symbolQuery}
            onChange={(event) => setSymbolQuery(event.target.value)}
            placeholder={t.signalLab.symbolPlaceholder}
            sx={{ width: { xs: '100%', sm: 168 } }}
            slotProps={{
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
                      onClick={() => setSymbolQuery('')}
                    >
                      <CloseRoundedIcon sx={{ fontSize: 14 }} />
                    </IconButton>
                  </InputAdornment>
                ) : undefined,
                sx: { height: 34, fontSize: 13 },
              },
            }}
          />

          {drilldown && (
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
          )}

          {hasActiveFilters && (
            <Button
              size="small"
              color="inherit"
              startIcon={<FilterAltOffOutlinedIcon sx={{ fontSize: 15 }} />}
              onClick={handleResetFilters}
              sx={{ color: 'text.secondary' }}
            >
              {t.signalLab.resetFilters}
            </Button>
          )}
        </Stack>
      </Stack>

      {notice && (
        <Alert
          severity={notice.severity}
          variant="outlined"
          onClose={() => setNotice(null)}
        >
          {notice.text}
        </Alert>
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
              overflowX: 'auto',
              maxWidth: '100%',
            }}
          >
            pnpm backtest --days 7 --out backtest-reports/report.json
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
            onClick={handleResetFilters}
            sx={{ mt: 2 }}
          >
            {t.signalLab.resetFilters}
          </Button>
        </Paper>
      ) : (
        <>
          {partial.n > 0 && (
            <Typography variant="caption" color="text.secondary">
              {lang === 'zh'
                ? '边界覆盖不完整，仅用于收益统计。下列估算单独列示'
                : 'Partial windows contribute returns only. Separate estimates'}{' '}
              · n={partial.n} · MFE {partial.mfe} / MAE {partial.mae}
            </Typography>
          )}
          <SignalStatsKpis report={activeReport} horizon={horizon} />
          <SignalStatsCharts
            regimeChartData={regimeChartData}
            distribution={activeReport.distribution}
            dailyTrend={activeReport.dailyTrend}
            horizon={horizon}
          />
          <SignalStatsBreakdownTable
            tab={tab}
            onTabChange={setTab}
            rows={breakdownRows}
            activeDrilldown={drilldown}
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
        <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
          {t.signalLab.clearDialogTitle}
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ fontSize: 13 }}>
            {t.signalLab.clearDialogBody(clearTargetCount, clearScopeLabel)}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            size="small"
            color="inherit"
            onClick={() => setClearDialogOpen(false)}
          >
            {t.signalLab.clearCancel}
          </Button>
          <Button
            size="small"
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
