import {
  Box,
  Button,
  Chip,
  Paper,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material'

import { numericFont } from '../../fonts'
import { useMessages } from '../../i18n'
import { formatNumber } from '../../utils'
import { formatDateTime } from '../../utils/dateFormat'
import type {
  BreakdownRow,
  HorizonMetric,
  SignalSample,
} from '../../utils/signalAnalytics'

import { fmtPct, fmtRatio, signalStatsCardSx } from './shared'

export type BreakdownTab = 'regime' | 'kind' | 'backdrop' | 'session' | 'symbol'

function OutcomeCell({ metric }: { metric?: HorizonMetric }) {
  if (!metric) {
    return (
      <Typography
        component="span"
        sx={{ fontSize: 12, color: 'text.secondary', ...numericFont }}
      >
        -
      </Typography>
    )
  }
  const color =
    metric.ret > 0
      ? 'market.up'
      : metric.ret < 0
        ? 'market.down'
        : 'text.secondary'
  return (
    <Tooltip
      arrow
      title={`MFE +${metric.mfe.toFixed(2)}% · MAE -${metric.mae.toFixed(2)}%`}
    >
      <Typography
        component="span"
        sx={{ fontSize: 12, fontWeight: 600, color, ...numericFont }}
      >
        {fmtPct(metric.ret, true)}
      </Typography>
    </Tooltip>
  )
}

export function SignalStatsBreakdownTable({
  tab,
  onTabChange,
  rows,
}: {
  tab: BreakdownTab
  onTabChange: (tab: BreakdownTab) => void
  rows: Array<{ label: string; row: BreakdownRow }>
}) {
  const t = useMessages()

  return (
    <Paper sx={{ ...signalStatsCardSx, p: 0, overflow: 'hidden' }}>
      <Box
        sx={{
          px: 2,
          pt: 1,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Tabs
          value={tab}
          onChange={(_, next: BreakdownTab) => onTabChange(next)}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab value="regime" label={t.signalLab.tabRegime} />
          <Tab value="kind" label={t.signalLab.tabKind} />
          <Tab value="backdrop" label={t.signalLab.tabBackdrop} />
          <Tab value="session" label={t.signalLab.tabSession} />
          <Tab value="symbol" label={t.signalLab.tabSymbol} />
        </Tabs>
      </Box>
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>{t.signalLab.colGroup}</TableCell>
              <TableCell align="right">{t.signalLab.colTotal}</TableCell>
              <TableCell align="right">{t.signalLab.colEval}</TableCell>
              <TableCell align="right">{t.signalLab.colCont}</TableCell>
              <TableCell align="right">{t.signalLab.colAvgDir}</TableCell>
              <TableCell align="right">{t.signalLab.colMedDir}</TableCell>
              <TableCell align="right">{t.signalLab.colMfe}</TableCell>
              <TableCell align="right">{t.signalLab.colMae}</TableCell>
              <TableCell align="right">{t.signalLab.colRatio}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map(({ label, row }) => (
              <TableRow key={row.key} hover>
                <TableCell sx={{ fontWeight: 600 }}>{label}</TableCell>
                <TableCell align="right" sx={numericFont}>
                  {row.stats.total}
                </TableCell>
                <TableCell align="right" sx={numericFont}>
                  {row.stats.evaluated}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{
                    ...numericFont,
                    fontWeight: 600,
                    color:
                      row.stats.continuationRate === null
                        ? 'text.secondary'
                        : row.stats.continuationRate >= 50
                          ? 'market.up'
                          : 'market.down',
                  }}
                >
                  {fmtPct(row.stats.continuationRate)}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{
                    ...numericFont,
                    color:
                      row.stats.avgDirectionalRet === null
                        ? 'text.secondary'
                        : row.stats.avgDirectionalRet >= 0
                          ? 'market.up'
                          : 'market.down',
                  }}
                >
                  {fmtPct(row.stats.avgDirectionalRet, true)}
                </TableCell>
                <TableCell align="right" sx={numericFont}>
                  {fmtPct(row.stats.medianDirectionalRet, true)}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{ ...numericFont, color: 'market.up' }}
                >
                  {fmtPct(row.stats.avgMfe)}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{ ...numericFont, color: 'market.down' }}
                >
                  {fmtPct(row.stats.avgMae)}
                </TableCell>
                <TableCell
                  align="right"
                  sx={{ ...numericFont, fontWeight: 600 }}
                >
                  {fmtRatio(row.stats.mfeMaeRatio)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  )
}

export function SignalStatsRecentSamplesTable({
  samples,
  onSelectSymbol,
}: {
  samples: SignalSample[]
  onSelectSymbol: (instId: string) => void
}) {
  const t = useMessages()

  return (
    <Paper sx={{ ...signalStatsCardSx, p: 0, overflow: 'hidden' }}>
      <Box
        sx={{
          px: 2,
          py: 1.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Typography sx={{ fontSize: 14, fontWeight: 600 }}>
          {t.signalLab.recentTitle} ({Math.min(50, samples.length)}/
          {samples.length})
        </Typography>
      </Box>
      <TableContainer sx={{ maxHeight: 440 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell>{t.signalLab.colTime}</TableCell>
              <TableCell>{t.signalLab.colSymbol}</TableCell>
              <TableCell>{t.signalLab.colSource}</TableCell>
              <TableCell>{t.signalLab.colRegime}</TableCell>
              <TableCell align="right">{t.signalLab.colEntry}</TableCell>
              <TableCell align="right">{t.signalLab.colM5}</TableCell>
              <TableCell align="right">{t.signalLab.colM15}</TableCell>
              <TableCell align="right">{t.signalLab.colH1}</TableCell>
              <TableCell align="right">{t.signalLab.colH4}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {samples.slice(0, 50).map((sample) => (
              <TableRow key={sample.id} hover>
                <TableCell
                  sx={{
                    ...numericFont,
                    fontSize: 12,
                    color: 'text.secondary',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {formatDateTime(sample.at, 'MM-dd HH:mm')}
                </TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => onSelectSymbol(sample.instId)}
                    sx={{
                      minWidth: 0,
                      px: 0.5,
                      height: 'auto',
                      fontWeight: 600,
                      fontSize: 13,
                    }}
                  >
                    {sample.instId.split('-')[0]}
                  </Button>
                  {sample.tier === 'high' && (
                    <Chip
                      size="small"
                      label={t.alerts.highPriorityTag}
                      sx={{
                        ml: 0.5,
                        height: 18,
                        fontSize: 10,
                        color: 'signal.main',
                        backgroundColor: 'signal.surface',
                      }}
                    />
                  )}
                  {sample.macroBurst && (
                    <Chip
                      size="small"
                      label={t.alerts.macroBurstTag}
                      sx={{
                        ml: 0.5,
                        height: 18,
                        fontSize: 10,
                        color: 'text.secondary',
                        backgroundColor: 'surface.subtle',
                      }}
                    />
                  )}
                </TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={
                      sample.source === 'live'
                        ? t.signalLab.badgeLive
                        : t.signalLab.badgeBacktest
                    }
                    sx={{
                      height: 18,
                      fontSize: 10,
                      backgroundColor: 'surface.subtle',
                    }}
                  />
                </TableCell>
                <TableCell>
                  <Typography sx={{ fontSize: 12, fontWeight: 500 }}>
                    {sample.headline}
                  </Typography>
                  <Typography sx={{ fontSize: 11, color: 'text.secondary' }}>
                    {sample.kinds.join(' · ')}
                  </Typography>
                </TableCell>
                <TableCell align="right" sx={{ ...numericFont, fontSize: 12 }}>
                  {formatNumber(sample.triggerPrice, 6)}
                </TableCell>
                <TableCell align="right">
                  <OutcomeCell metric={sample.outcomes?.m5} />
                </TableCell>
                <TableCell align="right">
                  <OutcomeCell metric={sample.outcomes?.m15} />
                </TableCell>
                <TableCell align="right">
                  <OutcomeCell metric={sample.outcomes?.h1} />
                </TableCell>
                <TableCell align="right">
                  <OutcomeCell metric={sample.outcomes?.h4} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  )
}
