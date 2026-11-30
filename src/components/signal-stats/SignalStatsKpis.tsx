import { Box, Paper, Stack, Typography } from '@mui/material'

import { numericFont } from '../../fonts'
import { useMessages } from '../../i18n'
import type {
  AnalyticsReport,
  OutcomeHorizon,
} from '../../utils/signalAnalytics'

import { fmtPct, fmtRatio, signalStatsCardSx } from './shared'

export default function SignalStatsKpis({
  report,
  horizon,
}: {
  report: AnalyticsReport
  horizon: OutcomeHorizon
}) {
  const t = useMessages()

  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(2, minmax(0, 1fr))',
          lg: 'repeat(4, minmax(0, 1fr))',
        },
        gap: 2,
      }}
    >
      <Paper sx={signalStatsCardSx}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {t.signalLab.kpiSamples}
        </Typography>
        <Typography
          sx={{ fontSize: 26, fontWeight: 700, mt: 0.5, ...numericFont }}
        >
          {report.overall.total}
        </Typography>
        <Typography
          sx={{
            fontSize: 12,
            color: 'text.secondary',
            mt: 0.5,
            ...numericFont,
          }}
        >
          {t.signalLab.kpiEvaluated(
            report.overall.evaluated,
            report.alertsPerDay === null ? '-' : report.alertsPerDay.toFixed(1),
          )}
        </Typography>
      </Paper>

      <Paper sx={signalStatsCardSx}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {t.signalLab.kpiContinuation} ({horizon})
        </Typography>
        <Typography
          sx={{
            fontSize: 26,
            fontWeight: 700,
            mt: 0.5,
            color:
              (report.overall.continuationRate ?? 50) >= 50
                ? 'market.up'
                : 'market.down',
            ...numericFont,
          }}
        >
          {fmtPct(report.overall.continuationRate)}
        </Typography>
        <Typography
          sx={{
            fontSize: 12,
            color: 'text.secondary',
            mt: 0.5,
            ...numericFont,
          }}
        >
          {t.signalLab.kpiDirectionalDetail(
            fmtPct(report.overall.avgDirectionalRet, true),
            fmtPct(report.overall.medianDirectionalRet, true),
          )}
        </Typography>
      </Paper>

      <Paper sx={signalStatsCardSx}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {t.signalLab.kpiExcursion} ({horizon})
        </Typography>
        <Typography
          sx={{ fontSize: 26, fontWeight: 700, mt: 0.5, ...numericFont }}
        >
          {fmtRatio(report.overall.mfeMaeRatio)}
        </Typography>
        <Typography
          sx={{
            fontSize: 12,
            color: 'text.secondary',
            mt: 0.5,
            ...numericFont,
          }}
        >
          {t.signalLab.kpiExcursionDetail(
            fmtPct(report.overall.avgMfe),
            fmtPct(report.overall.avgMae),
          )}
        </Typography>
      </Paper>

      <Paper sx={signalStatsCardSx}>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
          {t.signalLab.kpiTierCompare}
        </Typography>
        <Stack sx={{ gap: 0.5, mt: 1 }}>
          <Typography
            sx={{
              fontSize: 13,
              fontWeight: 600,
              color: 'signal.main',
              ...numericFont,
            }}
          >
            {t.signalLab.kpiTierLine(
              t.alerts.highPriorityTag,
              fmtPct(report.byTier.high.continuationRate),
              fmtPct(report.byTier.high.avgDirectionalRet, true),
              report.byTier.high.evaluated,
            )}
          </Typography>
          <Typography
            sx={{
              fontSize: 13,
              color: 'text.secondary',
              ...numericFont,
            }}
          >
            {t.signalLab.kpiTierLine(
              'STD',
              fmtPct(report.byTier.standard.continuationRate),
              fmtPct(report.byTier.standard.avgDirectionalRet, true),
              report.byTier.standard.evaluated,
            )}
          </Typography>
        </Stack>
      </Paper>
    </Box>
  )
}
