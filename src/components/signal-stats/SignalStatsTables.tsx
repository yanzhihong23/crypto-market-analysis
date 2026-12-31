import {
  Box,
  Button,
  ButtonBase,
  Chip,
  IconButton,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Tabs,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material'
import KeyboardArrowDownRoundedIcon from '@mui/icons-material/KeyboardArrowDownRounded'
import KeyboardArrowRightRoundedIcon from '@mui/icons-material/KeyboardArrowRightRounded'
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded'
import { Fragment, useEffect, useState, type ReactNode } from 'react'

import { numericFont } from '../../fonts'
import { useMessages } from '../../i18n'
import { formatNumber } from '../../utils'
import { formatDateTime } from '../../utils/dateFormat'
import {
  ALL_HORIZONS,
  directionalReturnOf,
  type BreakdownDimension,
  type BreakdownRow,
  type BreakdownSortKey,
  type HorizonMetric,
  type SignalDrilldown,
  type SignalSample,
  type SortOrder,
} from '../../utils/signalAnalytics'
import type { SignalDirection } from '../../utils/signals'

import { horizonLabel, fmtPct, fmtRatio, signalStatsCardSx } from './shared'

export type BreakdownTab = BreakdownDimension

const PAGE_SIZE = 50

function DirectionBadge({ direction }: { direction: SignalDirection }) {
  const t = useMessages()
  const label =
    direction === 'up'
      ? `↑ ${t.signalLab.dirUpShort}`
      : direction === 'down'
        ? `↓ ${t.signalLab.dirDownShort}`
        : `· ${t.signalLab.dirNeutralShort}`

  const color =
    direction === 'up'
      ? 'market.up'
      : direction === 'down'
        ? 'market.down'
        : 'text.secondary'

  const bg =
    direction === 'up'
      ? 'market.upSurface'
      : direction === 'down'
        ? 'market.downSurface'
        : 'surface.subtle'

  return (
    <Chip
      size="small"
      label={label}
      sx={{
        ml: 0.5,
        height: 18,
        fontSize: 10,
        fontWeight: 600,
        color,
        backgroundColor: bg,
        '& .MuiChip-label': { px: 0.75 },
      }}
    />
  )
}

function OutcomeCell({
  metric,
  direction,
}: {
  metric?: HorizonMetric
  direction: SignalDirection
}) {
  const t = useMessages()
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

  // Color reflects whether price moved WITH the signal's direction, while the
  // displayed number stays the signed price return so Entry + move stays clear.
  const dirRet =
    direction === 'neutral'
      ? metric.ret
      : directionalReturnOf(metric, direction)

  const color =
    dirRet > 0 ? 'market.up' : dirRet < 0 ? 'market.down' : 'text.secondary'

  const tooltip =
    direction === 'neutral'
      ? `${t.signalLab.tooltipRawRet} ${fmtPct(metric.ret, true)} · MFE +${metric.mfe.toFixed(2)}% · MAE -${metric.mae.toFixed(2)}%`
      : `${t.signalLab.tooltipDirRet} ${fmtPct(dirRet, true)} · ${t.signalLab.tooltipRawRet} ${fmtPct(metric.ret, true)} · MFE +${metric.mfe.toFixed(2)}% · MAE -${metric.mae.toFixed(2)}%`

  return (
    <Tooltip
      arrow
      title={[
        tooltip,
        t.signalLab.qEndpoint +
          ' · ' +
          (metric.source === 'quote'
            ? t.signalLab.qQuote
            : metric.source === 'candle'
              ? t.signalLab.qCandle
              : t.signalLab.qUnknown),
        metric.targetAt != null && metric.observedAt != null
          ? t.signalLab.qLag +
            ' ' +
            (metric.targetAt - metric.observedAt) +
            ' ms'
          : null,
        t.signalLab.qPath +
          ' · ' +
          (metric.coverage === 'complete'
            ? t.signalLab.qComplete
            : metric.coverage === 'partial'
              ? t.signalLab.qPartial
              : t.signalLab.qUnknown),
        metric.startGapMs != null && metric.endGapMs != null
          ? t.signalLab.qGap +
            ' ' +
            metric.startGapMs +
            ' / ' +
            metric.endGapMs +
            ' ms'
          : null,
      ]
        .filter(Boolean)
        .join(' · ')}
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

const SORTABLE_COLUMNS: Array<{
  key: BreakdownSortKey
  labelKey:
    | 'colTotal'
    | 'colEval'
    | 'colDirN'
    | 'colExtN'
    | 'colReverse'
    | 'colFlat'
    | 'colCont'
    | 'colAvgDir'
    | 'colMedDir'
    | 'colMfe'
    | 'colMae'
    | 'colRatio'
}> = [
  { key: 'total', labelKey: 'colTotal' },
  { key: 'evaluated', labelKey: 'colEval' },
  { key: 'directionalCount', labelKey: 'colDirN' },
  { key: 'continuationRate', labelKey: 'colCont' },
  { key: 'reversionRate', labelKey: 'colReverse' },
  { key: 'flatRate', labelKey: 'colFlat' },
  { key: 'avgDirectionalRet', labelKey: 'colAvgDir' },
  { key: 'medianDirectionalRet', labelKey: 'colMedDir' },
  { key: 'excursionCount', labelKey: 'colExtN' },
  { key: 'avgMfe', labelKey: 'colMfe' },
  { key: 'avgMae', labelKey: 'colMae' },
  { key: 'mfeMaeRatio', labelKey: 'colRatio' },
]

export function SignalStatsBreakdownTable({
  tab,
  onTabChange,
  rows,
  activeDrilldown,
  drilldownChip,
  onSelectRow,
  sortKey,
  sortOrder,
  onSortChange,
}: {
  tab: BreakdownTab
  onTabChange: (tab: BreakdownTab) => void
  rows: Array<{ label: string; row: BreakdownRow }>
  activeDrilldown: SignalDrilldown | null
  drilldownChip: ReactNode
  onSelectRow: (dimension: BreakdownDimension, key: string) => void
  sortKey: BreakdownSortKey
  sortOrder: SortOrder
  onSortChange: (key: BreakdownSortKey) => void
}) {
  const t = useMessages()

  return (
    <Paper sx={{ ...signalStatsCardSx, p: 0, overflow: 'hidden' }}>
      <Stack
        direction="row"
        sx={{
          px: 2,
          pt: 1,
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Tabs
          value={tab}
          onChange={(_, next: BreakdownTab) => onTabChange(next)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ minWidth: 0 }}
        >
          <Tab value="regime" label={t.signalLab.tabRegime} />
          <Tab value="kind" label={t.signalLab.tabKind} />
          <Tab value="backdrop" label={t.signalLab.tabBackdrop} />
          <Tab value="session" label={t.signalLab.tabSession} />
          <Tab value="symbol" label={t.signalLab.tabSymbol} />
        </Tabs>
        <Typography
          sx={{
            fontSize: 11,
            color: 'text.secondary',
            whiteSpace: 'nowrap',
            display: { xs: 'none', sm: 'block' },
            pb: 1,
          }}
        >
          {t.signalLab.drilldownHint}
        </Typography>
      </Stack>
      {drilldownChip && (
        <Box sx={{ px: 2, py: 1, borderBottom: 1, borderColor: 'divider' }}>
          {drilldownChip}
        </Box>
      )}
      <TableContainer>
        <Table
          size="small"
          sx={{
            '& tr > :first-child': {
              position: 'sticky',
              left: 0,
              zIndex: 1,
              bgcolor: 'background.paper',
              borderRight: 1,
              borderColor: 'divider',
              minWidth: 128,
            },
            '& tr.Mui-selected > :first-child': { bgcolor: 'surface.subtle' },
            '& td': { whiteSpace: 'nowrap', fontSize: 13 },
            '& td:first-of-type': {
              whiteSpace: 'normal',
              overflowWrap: 'anywhere',
            },
          }}
        >
          <TableHead>
            <TableRow>
              <TableCell>{t.signalLab.colGroup}</TableCell>
              {SORTABLE_COLUMNS.map((col) => (
                <TableCell
                  key={col.key}
                  align="right"
                  sortDirection={sortKey === col.key ? sortOrder : false}
                  sx={{ whiteSpace: 'nowrap' }}
                >
                  <TableSortLabel
                    active={sortKey === col.key}
                    direction={sortKey === col.key ? sortOrder : 'desc'}
                    onClick={() => onSortChange(col.key)}
                  >
                    {t.signalLab[col.labelKey]}
                  </TableSortLabel>
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map(({ label, row }) => {
              const selected =
                activeDrilldown?.dimension === tab &&
                activeDrilldown.key === row.key
              return (
                <TableRow
                  key={row.key}
                  hover
                  selected={selected}
                  onClick={() => onSelectRow(tab, row.key)}
                  sx={{
                    cursor: 'pointer',
                    ...(selected && {
                      backgroundColor: 'surface.subtle',
                    }),
                  }}
                >
                  <TableCell
                    sx={{
                      fontWeight: 600,
                      borderLeft: '2px solid',
                      borderLeftColor: selected
                        ? 'primary.main'
                        : 'transparent',
                    }}
                  >
                    <ButtonBase
                      aria-pressed={selected}
                      sx={{
                        display: 'block',
                        textAlign: 'left',
                        font: 'inherit',
                        minHeight: { xs: 32, md: 24 },
                        width: '100%',
                      }}
                      onClick={(event) => {
                        event.stopPropagation()
                        onSelectRow(tab, row.key)
                      }}
                    >
                      {label}
                    </ButtonBase>
                  </TableCell>
                  <TableCell align="right" sx={numericFont}>
                    {row.stats.total}
                  </TableCell>
                  <TableCell align="right" sx={numericFont}>
                    {row.stats.evaluated}
                  </TableCell>
                  <TableCell align="right" sx={numericFont}>
                    {row.stats.directionalCount}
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
                  <TableCell align="right" sx={numericFont}>
                    {fmtPct(row.stats.reversionRate)}
                  </TableCell>
                  <TableCell align="right" sx={numericFont}>
                    {fmtPct(row.stats.flatRate)}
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
                  <TableCell align="right" sx={numericFont}>
                    {row.stats.excursionCount}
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
              )
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  )
}

export function SignalStatsRecentSamplesTable({
  samples,
  onSelectSymbol,
  kindLabel,
  backdropLabel,
}: {
  samples: SignalSample[]
  onSelectSymbol: (instId: string) => void
  kindLabel: (key: string) => string
  backdropLabel: (key: string) => string
}) {
  const t = useMessages()
  const compact = useMediaQuery(useTheme().breakpoints.down('md'))
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [samples])

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const visibleSamples = samples.slice(0, visibleCount)
  const remaining = Math.max(0, samples.length - visibleSamples.length)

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
          {t.signalLab.recentTitle} ({visibleSamples.length}/{samples.length})
        </Typography>
      </Box>
      <TableContainer sx={{ maxHeight: 540 }}>
        <Table
          size="small"
          stickyHeader
          sx={{ tableLayout: compact ? 'fixed' : 'auto' }}
        >
          {!compact && (
            <TableHead>
              <TableRow>
                <TableCell sx={{ width: 32, px: 0.75 }} />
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
          )}
          <TableBody>
            {visibleSamples.map((sample) => {
              const expanded = expandedIds.has(sample.id)
              const hasDetails =
                sample.reasons.length > 0 ||
                (sample.context?.length ?? 0) > 0 ||
                sample.backdropKinds.length > 0

              const expandButton = (
                <IconButton
                  size="small"
                  aria-label={t.signalLab.expandRow}
                  aria-expanded={expanded}
                  onClick={(event) => {
                    event.stopPropagation()
                    toggleExpand(sample.id)
                  }}
                  sx={{ p: compact ? 1.25 : 0.25, color: 'text.secondary' }}
                >
                  {expanded ? (
                    <KeyboardArrowDownRoundedIcon sx={{ fontSize: 16 }} />
                  ) : (
                    <KeyboardArrowRightRoundedIcon sx={{ fontSize: 16 }} />
                  )}
                </IconButton>
              )
              const symbol = (
                <>
                  {' '}
                  <Button
                    size="small"
                    variant="text"
                    onClick={(event) => {
                      event.stopPropagation()
                      onSelectSymbol(sample.instId)
                    }}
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
                  <DirectionBadge direction={sample.direction} />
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
                        '& .MuiChip-label': { px: 0.75 },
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
                        '& .MuiChip-label': { px: 0.75 },
                      }}
                    />
                  )}
                </>
              )
              return (
                <Fragment key={sample.id}>
                  <TableRow
                    hover
                    onClick={() => toggleExpand(sample.id)}
                    sx={{ cursor: 'pointer' }}
                  >
                    {compact ? (
                      <TableCell sx={{ p: 1.5 }}>
                        <Stack
                          direction="row"
                          sx={{
                            gap: 0.5,
                            alignItems: 'center',
                            flexWrap: 'wrap',
                          }}
                        >
                          {symbol}
                          <Box sx={{ ml: 'auto' }} />
                          {expandButton}
                        </Stack>
                        <Typography
                          sx={{
                            fontSize: 12,
                            color: 'text.secondary',
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {formatDateTime(sample.at, 'MM-dd HH:mm')} ·{' '}
                          {sample.source === 'live'
                            ? t.signalLab.badgeLive
                            : t.signalLab.badgeBacktest}{' '}
                          · {t.signalLab.colEntry}{' '}
                          {formatNumber(sample.triggerPrice, 6)}
                        </Typography>
                        <Typography
                          sx={{ fontSize: 13, my: 1, overflowWrap: 'anywhere' }}
                        >
                          {sample.headline} ·{' '}
                          {sample.kinds.map(kindLabel).join(' · ')}
                        </Typography>
                        <Box
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(4,minmax(0,1fr))',
                            borderRadius: '8px',
                            bgcolor: 'surface.subtle',
                            py: 0.75,
                          }}
                        >
                          {ALL_HORIZONS.map((h) => (
                            <Stack key={h} sx={{ textAlign: 'center' }}>
                              <Typography
                                variant="caption"
                                sx={{ fontSize: 11, color: 'text.secondary' }}
                              >
                                {horizonLabel[h]}
                              </Typography>
                              <OutcomeCell
                                metric={sample.outcomes?.[h]}
                                direction={sample.direction}
                              />
                            </Stack>
                          ))}
                        </Box>
                      </TableCell>
                    ) : (
                      <>
                        <TableCell sx={{ px: 0.75 }}>{expandButton}</TableCell>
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
                          {symbol}{' '}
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
                          <Typography
                            sx={{ fontSize: 11, color: 'text.secondary' }}
                          >
                            {sample.kinds.map(kindLabel).join(' · ')}
                          </Typography>
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ ...numericFont, fontSize: 12 }}
                        >
                          {formatNumber(sample.triggerPrice, 6)}
                        </TableCell>
                        <TableCell align="right">
                          <OutcomeCell
                            metric={sample.outcomes?.m5}
                            direction={sample.direction}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <OutcomeCell
                            metric={sample.outcomes?.m15}
                            direction={sample.direction}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <OutcomeCell
                            metric={sample.outcomes?.h1}
                            direction={sample.direction}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <OutcomeCell
                            metric={sample.outcomes?.h4}
                            direction={sample.direction}
                          />
                        </TableCell>
                      </>
                    )}
                  </TableRow>

                  {expanded && (
                    <TableRow>
                      <TableCell
                        colSpan={compact ? 1 : 10}
                        sx={{
                          py: 1.5,
                          px: 2.5,
                          backgroundColor: 'surface.subtle',
                        }}
                      >
                        <Stack
                          direction={{ xs: 'column', sm: 'row' }}
                          sx={{
                            gap: 2,
                            alignItems: { xs: 'stretch', sm: 'flex-start' },
                            justifyContent: 'space-between',
                          }}
                        >
                          <Stack sx={{ gap: 1.25, flex: 1, minWidth: 0 }}>
                            {!hasDetails ? (
                              <Typography
                                sx={{ fontSize: 12, color: 'text.secondary' }}
                              >
                                {t.signalLab.noDetails}
                              </Typography>
                            ) : (
                              <>
                                <Stack
                                  direction="row"
                                  sx={{
                                    gap: 1,
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    fontSize: 12,
                                  }}
                                >
                                  <span>
                                    {t.signalLab.ruleVersion}{' '}
                                    {sample.ruleVersion ?? t.signalLab.qUnknown}
                                  </span>
                                  <span>
                                    {t.signalLab.marketMove}{' '}
                                    {sample.marketDirection ? (
                                      <DirectionBadge
                                        direction={sample.marketDirection}
                                      />
                                    ) : (
                                      t.signalLab.qUnknown
                                    )}{' '}
                                    {fmtPct(sample.observedMovePct, true)}
                                  </span>
                                  <span>
                                    {t.signalLab.eventDirection}{' '}
                                    {sample.eventDirection ? (
                                      <DirectionBadge
                                        direction={sample.eventDirection}
                                      />
                                    ) : (
                                      t.signalLab.qUnknown
                                    )}
                                  </span>
                                  <span>
                                    {t.signalLab.strategyDirection}{' '}
                                    <DirectionBadge
                                      direction={sample.direction}
                                    />
                                  </span>
                                </Stack>
                                {sample.detectorSnapshot && (
                                  <Box
                                    component="details"
                                    sx={{ fontSize: 12 }}
                                  >
                                    <Box
                                      component="summary"
                                      sx={{ cursor: 'pointer' }}
                                    >
                                      {t.signalLab.detectorInput}
                                    </Box>
                                    <Box
                                      component="pre"
                                      sx={{
                                        whiteSpace: 'pre-wrap',
                                        overflowWrap: 'anywhere',
                                        maxHeight: 240,
                                        overflow: 'auto',
                                      }}
                                    >
                                      {JSON.stringify(
                                        {
                                          anchorAt: sample.anchorAt,
                                          anchorPrice: sample.anchorPrice,
                                          observedAt: sample.observedAt,
                                          observedPrice: sample.observedPrice,
                                          moveUnavailable:
                                            sample.moveUnavailable,
                                          ...sample.detectorSnapshot,
                                        },
                                        null,
                                        2,
                                      )}
                                    </Box>
                                  </Box>
                                )}
                                {sample.reasons.length > 0 && (
                                  <Stack sx={{ gap: 0.75 }}>
                                    <Typography
                                      sx={{
                                        fontSize: 11,
                                        fontWeight: 600,
                                        color: 'text.secondary',
                                      }}
                                    >
                                      {t.signalLab.reasonsLabel}
                                    </Typography>
                                    <Stack sx={{ gap: 0.5 }}>
                                      {sample.reasons.map((reason, idx) => (
                                        <Stack
                                          key={`${reason.kind}-${idx}`}
                                          direction="row"
                                          sx={{
                                            alignItems: 'center',
                                            gap: 1,
                                            flexWrap: 'wrap',
                                          }}
                                        >
                                          <Chip
                                            size="small"
                                            label={kindLabel(reason.kind)}
                                            sx={{
                                              height: 20,
                                              fontSize: 11,
                                              fontWeight: 500,
                                              backgroundColor:
                                                'background.paper',
                                              border: '1px solid',
                                              borderColor: 'surface.border',
                                            }}
                                          />
                                          <Typography
                                            sx={{
                                              fontSize: 12,
                                              fontWeight: 500,
                                            }}
                                          >
                                            {reason.label}{' '}
                                            {reason.direction && (
                                              <DirectionBadge
                                                direction={reason.direction}
                                              />
                                            )}
                                          </Typography>
                                          {reason.detail &&
                                            reason.detail !== reason.label && (
                                              <Typography
                                                sx={{
                                                  fontSize: 12,
                                                  color: 'text.secondary',
                                                }}
                                              >
                                                — {reason.detail}
                                              </Typography>
                                            )}
                                        </Stack>
                                      ))}
                                    </Stack>
                                  </Stack>
                                )}

                                {((sample.context?.length ?? 0) > 0 ||
                                  sample.backdropKinds.length > 0) && (
                                  <Stack sx={{ gap: 0.75 }}>
                                    <Typography
                                      sx={{
                                        fontSize: 11,
                                        fontWeight: 600,
                                        color: 'text.secondary',
                                      }}
                                    >
                                      {t.signalLab.contextLabel}
                                    </Typography>
                                    {sample.context?.length ? (
                                      <Stack sx={{ gap: 0.5 }}>
                                        {sample.context.map((ctx, idx) => (
                                          <Stack
                                            key={`${ctx.kind}-${idx}`}
                                            direction="row"
                                            sx={{
                                              alignItems: 'center',
                                              gap: 1,
                                              flexWrap: 'wrap',
                                            }}
                                          >
                                            <Chip
                                              size="small"
                                              label={backdropLabel(ctx.kind)}
                                              sx={{
                                                height: 20,
                                                fontSize: 11,
                                                backgroundColor:
                                                  'background.paper',
                                                border: '1px solid',
                                                borderColor: 'surface.border',
                                              }}
                                            />
                                            <Typography
                                              sx={{
                                                fontSize: 12,
                                                color: 'text.secondary',
                                              }}
                                            >
                                              {ctx.detail || ctx.label}
                                            </Typography>
                                          </Stack>
                                        ))}
                                      </Stack>
                                    ) : (
                                      <Stack
                                        direction="row"
                                        sx={{ gap: 0.75, flexWrap: 'wrap' }}
                                      >
                                        {sample.backdropKinds.map((kind) => (
                                          <Chip
                                            key={kind}
                                            size="small"
                                            label={backdropLabel(kind)}
                                            sx={{
                                              height: 20,
                                              fontSize: 11,
                                              backgroundColor:
                                                'background.paper',
                                              border: '1px solid',
                                              borderColor: 'surface.border',
                                            }}
                                          />
                                        ))}
                                      </Stack>
                                    )}
                                  </Stack>
                                )}
                              </>
                            )}
                          </Stack>

                          <Button
                            size="small"
                            variant="outlined"
                            endIcon={
                              <OpenInNewRoundedIcon sx={{ fontSize: 14 }} />
                            }
                            onClick={() => onSelectSymbol(sample.instId)}
                            sx={{ flexShrink: 0, alignSelf: 'flex-start' }}
                          >
                            {t.signalLab.openChart}
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              )
            })}
          </TableBody>
        </Table>
      </TableContainer>

      {remaining > 0 && (
        <Box
          sx={{
            p: 1.5,
            textAlign: 'center',
            borderTop: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Button
            size="small"
            variant="outlined"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
          >
            {t.signalLab.loadMore(remaining)}
          </Button>
        </Box>
      )}
    </Paper>
  )
}
