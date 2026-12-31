import { Box, Paper, Stack, Typography } from '@mui/material'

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
      title: `${lab.kpiContinuation} (${period})`,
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
      title: `${lab.kpiExcursion} (${period})`,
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
                row.evaluated,
              )}
            />
          )
        })}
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
