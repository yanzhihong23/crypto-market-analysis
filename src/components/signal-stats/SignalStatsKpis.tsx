import { Box, Paper, Stack, Typography } from '@mui/material'

import type { MonitorSegment } from '../../utils/monitorCoverage'
import { numericFont } from '../../fonts'
import { useMessages } from '../../i18n'
import type {
  AnalyticsReport,
  OutcomeHorizon,
} from '../../utils/signalAnalytics'

import { horizonLabel, fmtPct, fmtRatio, signalStatsCardSx } from './shared'

export default function SignalStatsKpis({
  report,
  horizon,
}: {
  report: AnalyticsReport
  horizon: OutcomeHorizon
}) {
  const lab = useMessages().signalLab
  const { overall, byTier, alertsPerDay } = report
  const period = horizonLabel[horizon]
  const { bursts } = report
  const comparisons = [
    [lab.independent, report.nonOverlapping],
    [lab.macroOnly, report.macro],
    [lab.macroExclude, report.outsideMacro],
  ] as const
  const metrics = [
    {
      title: lab.kpiSamples,
      value: overall.total,
      detail: lab.kpiEvaluated(
        overall.evaluated,
        alertsPerDay === null ? '-' : alertsPerDay.toFixed(1),
      ),
    },
    {
      title: `${lab.kpiContinuation} (${period}) · n=${overall.directionalCount}`,
      value: fmtPct(overall.continuationRate),
      color:
        overall.continuationRate === null
          ? 'text.secondary'
          : overall.continuationRate >= 50
            ? 'market.up'
            : 'market.down',
      detail: lab.kpiDirectionalDetail(
        fmtPct(overall.avgDirectionalRet, true),
        fmtPct(overall.medianDirectionalRet, true),
      ),
    },
    {
      title: `${lab.kpiExcursion} (${period}) · n=${overall.excursionCount}`,
      value: fmtRatio(overall.mfeMaeRatio),
      detail: lab.kpiExcursionDetail(
        fmtPct(overall.avgMfe),
        fmtPct(overall.avgMae),
      ),
    },
  ]
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: 'repeat(2,minmax(0,1fr))',
          lg: 'repeat(4,minmax(0,1fr))',
        },
        gap: { xs: 1, sm: 2 },
        '& > .MuiPaper-root': {
          p: { xs: 1.5, sm: 2 },
          overflowWrap: 'anywhere',
        },
      }}
    >
      {metrics.map(({ title, value, color, detail }) => (
        <Paper key={title} sx={signalStatsCardSx}>
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
            {title}
          </Typography>
          <Typography
            sx={{
              fontSize: { xs: 21, sm: 26 },
              fontWeight: 700,
              mt: 0.5,
              color,
              ...numericFont,
            }}
          >
            {value}
          </Typography>
          <Details lines={detail} />
        </Paper>
      ))}
      <Paper sx={signalStatsCardSx}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {lab.kpiTierCompare}
        </Typography>
        {(['high', 'standard'] as const).map((tier) => {
          const row = byTier[tier]
          return (
            <Details
              key={tier}
              highlight={tier === 'high'}
              lines={lab.kpiTierLine(
                tier === 'high' ? lab.tierHigh : lab.tierStandard,
                fmtPct(row.continuationRate),
                fmtPct(row.avgDirectionalRet, true),
                row.directionalCount,
              )}
            />
          )
        })}
      </Paper>
      <Paper sx={{ ...signalStatsCardSx, gridColumn: '1 / -1' }}>
        <Stack
          spacing={0.5}
          sx={{
            typography: 'caption',
            color: 'text.secondary',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <span>
            {lab.colDirN} n={overall.directionalCount} · {lab.colCont}{' '}
            {fmtPct(overall.continuationRate)} ({overall.continuationCount}) ·{' '}
            {lab.colReverse} {fmtPct(overall.reversionRate)} (
            {overall.reversionCount}) · {lab.colFlat} {fmtPct(overall.flatRate)}{' '}
            ({overall.flatCount})
            {overall.roundedZeroCount > 0 &&
              ` · ${lab.qRounded} (n=${overall.roundedZeroCount})`}
          </span>
          <span>
            {lab.qEndpoint} n={overall.evaluated} · {lab.qQuote}{' '}
            {overall.quoteCount} · {lab.qCandle} {overall.candleCount} ·{' '}
            {lab.qUnknown} {overall.unknownEndpointCount}
          </span>
          <span>
            {lab.qPath} · {lab.qComplete} {overall.excursionCount} ·{' '}
            {lab.qUnknown} {overall.unknownCoverageCount} · {lab.qPartial} n=
            {overall.partialCount}
            {overall.partialCount > 0 &&
              ` · MFE ${fmtPct(overall.partialAvgMfe)} / MAE ${fmtPct(overall.partialAvgMae)}`}
          </span>
        </Stack>
      </Paper>
      <Paper sx={{ ...signalStatsCardSx, gridColumn: '1 / -1' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(3,1fr)' },
            gap: 1,
          }}
        >
          {comparisons.map(([label, stats]) => (
            <Box key={label}>
              <Typography variant="caption" color="text.secondary">
                {label} · {lab.colDirN} {stats.directionalCount}/{stats.total}
              </Typography>
              <Typography sx={{ fontSize: 13, ...numericFont }}>
                {lab.colCont} {fmtPct(stats.continuationRate)} · {lab.colAvgDir}{' '}
                {fmtPct(stats.avgDirectionalRet, true)}
              </Typography>
            </Box>
          ))}
        </Box>
        <Typography sx={{ mt: 1, fontSize: 12 }}>
          {lab.burstGroups} {bursts.groups.length} · {lab.burstN}{' '}
          {bursts.directionalGroups} · {lab.weighted}{' '}
          {fmtPct(bursts.equalWeightRet, true)} · {lab.unlinked}{' '}
          {bursts.ungrouped}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {lab.scopeNote}
        </Typography>
      </Paper>
    </Box>
  )
}

function Details({
  lines,
  highlight = false,
}: {
  lines: string[]
  highlight?: boolean
}) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      sx={{
        mt: 0.5,
        fontSize: 12,
        color: highlight ? 'signal.main' : 'text.secondary',
        fontWeight: highlight ? 600 : 400,
        ...numericFont,
      }}
    >
      <span>{lines[0]}</span>
      <Box
        component="span"
        sx={{ display: { xs: 'none', sm: 'inline' }, mx: 0.75 }}
      >
        ·
      </Box>
      <span>{lines[1]}</span>
    </Stack>
  )
}

export function MonitorDetails({
  rows,
  report,
}: {
  rows: MonitorSegment[]
  report: AnalyticsReport
}) {
  const lab = useMessages().signalLab
  const { monitoring: m } = report
  const duration = (ms: number) =>
    ms < 60000
      ? Math.round(ms / 1000) + 's'
      : ms < 3600000
        ? (ms / 60000).toFixed(1) + 'm'
        : (ms / 3600000).toFixed(2) + 'h'
  return (
    <Paper component="details" sx={{ ...signalStatsCardSx, fontSize: 12 }}>
      <Box component="summary" sx={{ cursor: 'pointer' }}>
        {m.onlineMs
          ? `${lab.monitor} ${duration(m.onlineMs)} · ${lab.monitorActive} ${duration(m.activeMs)} · ${lab.monitorLight} ${duration(m.lightMs)}`
          : lab.monitorUnknown}{' '}
        · {lab.monitorN} {m.counted} · {lab.monitorMissing} {m.unverified}
      </Box>
      <Typography variant="caption" color="text.secondary">
        {lab.monitorHint}
      </Typography>
      <Stack
        spacing={0.5}
        sx={{ mt: 1, maxHeight: 220, overflow: 'auto', ...numericFont }}
      >
        {[...rows]
          .reverse()
          .slice(0, 20)
          .map((r) => (
            <span key={r.sessionId + '-' + r.seq}>
              {new Date(r.start).toLocaleString()} · {duration(r.end - r.start)}{' '}
              · {lab.monitorStates[r.state]} · {lab.monitorEvents[r.event]} ·{' '}
              {r.sessionId.slice(0, 8)}
            </span>
          ))}
      </Stack>
    </Paper>
  )
}
