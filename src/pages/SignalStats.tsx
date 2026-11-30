import {
  Alert,
  Box,
  Button,
  Paper,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import CloudDownloadOutlinedIcon from '@mui/icons-material/CloudDownloadOutlined'
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined'
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded'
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
  samplesToCsv,
  type BreakdownRow,
  type OutcomeHorizon,
  type SignalSample,
} from '../utils/signalAnalytics'

type WindowFilter = 'all' | '24h' | '7d' | '30d'
type SourceFilter = 'all' | 'live' | 'backtest'

const WINDOW_MS: Record<Exclude<WindowFilter, 'all'>, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
}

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
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [allSamples, setAllSamples] = useState<SignalSample[]>([])
  const [windowFilter, setWindowFilter] = useState<WindowFilter>('30d')
  const [horizon, setHorizon] = useState<OutcomeHorizon>('m15')
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all')
  const [tab, setTab] = useState<BreakdownTab>('regime')
  const [backfilling, setBackfilling] = useState(false)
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

  const filteredSamples = useMemo(() => {
    const cutoff =
      windowFilter === 'all' ? 0 : Date.now() - WINDOW_MS[windowFilter]
    return allSamples.filter((sample) => {
      if (sample.at < cutoff) return false
      if (sourceFilter !== 'all' && sample.source !== sourceFilter) return false
      return true
    })
  }, [allSamples, windowFilter, sourceFilter])

  const report = useMemo(
    () => buildAnalyticsReport(filteredSamples, horizon),
    [filteredSamples, horizon],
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
      samplesToCsv(filteredSamples),
      'text/csv;charset=utf-8',
    )
  }, [filteredSamples, horizon])

  const handleExportJson = useCallback(() => {
    downloadText(
      `signal-report-${horizon}.json`,
      JSON.stringify(
        { generatedAt: Date.now(), horizon, report, samples: filteredSamples },
        null,
        2,
      ),
      'application/json',
    )
  }, [filteredSamples, horizon, report])

  const handleClear = useCallback(async () => {
    await clearJournal(sourceFilter === 'all' ? undefined : sourceFilter)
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

  const sessionLabel = useCallback(
    (key: string) => {
      if (key === 'asia') return t.signalLab.sessionAsia
      if (key === 'europe') return t.signalLab.sessionEurope
      if (key === 'us') return t.signalLab.sessionUs
      return key
    },
    [t.signalLab],
  )

  const breakdownRows: Array<{ label: string; row: BreakdownRow }> =
    useMemo(() => {
      if (tab === 'regime') {
        return report.byRegime.map((row) => ({
          label: regimeLabel(row.key),
          row,
        }))
      }
      if (tab === 'kind') {
        return report.byKind.map((row) => ({ label: row.key, row }))
      }
      if (tab === 'backdrop') {
        return report.byBackdrop.map((row) => ({
          label: row.key === 'none' ? t.signalLab.backdropNone : row.key,
          row,
        }))
      }
      if (tab === 'session') {
        return report.bySession.map((row) => ({
          label: sessionLabel(row.key),
          row,
        }))
      }
      return report.bySymbol.map((row) => ({
        label: row.key.split('-')[0],
        row,
      }))
    }, [tab, report, regimeLabel, sessionLabel, t.signalLab.backdropNone])

  const regimeChartData = useMemo(
    () =>
      report.byRegime
        .filter((r) => r.stats.continuationRate !== null)
        .map((r) => ({
          name: regimeLabel(r.key),
          continuation: r.stats.continuationRate ?? 0,
          avgDir: r.stats.avgDirectionalRet ?? 0,
          count: r.stats.directionalCount,
        })),
    [report.byRegime, regimeLabel],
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
          <Typography sx={{ fontSize: 22, fontWeight: 700, lineHeight: 1.25 }}>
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
            disabled={!filteredSamples.length}
            startIcon={<CloudDownloadOutlinedIcon sx={{ fontSize: 16 }} />}
            onClick={handleExportCsv}
          >
            {t.signalLab.exportCsv}
          </Button>
          <Button
            size="small"
            variant="outlined"
            disabled={!filteredSamples.length}
            onClick={handleExportJson}
          >
            {t.signalLab.exportJson}
          </Button>
          {allSamples.length > 0 && (
            <Button
              size="small"
              color="inherit"
              startIcon={<DeleteForeverOutlinedIcon sx={{ fontSize: 16 }} />}
              onClick={() => void handleClear()}
              sx={{ color: 'text.secondary' }}
            >
              {t.signalLab.clear}
            </Button>
          )}
        </Stack>
      </Stack>

      {/* Filter bar */}
      <Stack
        direction="row"
        sx={{ flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}
      >
        <ToggleButtonGroup
          size="small"
          exclusive
          value={windowFilter}
          onChange={(_, next: WindowFilter | null) => {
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
          onChange={(_, next: SourceFilter | null) => {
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

      {notice && (
        <Alert
          severity={notice.severity}
          variant="outlined"
          onClose={() => setNotice(null)}
        >
          {notice.text}
        </Alert>
      )}

      {filteredSamples.length === 0 ? (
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
      ) : (
        <>
          <SignalStatsKpis report={report} horizon={horizon} />
          <SignalStatsCharts
            regimeChartData={regimeChartData}
            distribution={report.distribution}
            horizon={horizon}
          />
          <SignalStatsBreakdownTable
            tab={tab}
            onTabChange={setTab}
            rows={breakdownRows}
          />
          <SignalStatsRecentSamplesTable
            samples={filteredSamples}
            onSelectSymbol={openSymbolDetail}
          />
        </>
      )}
    </Stack>
  )
}
