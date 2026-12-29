import {
  Box,
  Button,
  Stack,
  Typography,
  TextField,
  MenuItem,
} from '@mui/material'
import { useEffect, useState } from 'react'

import { useLocale } from '../../i18n'
import {
  clearObservations,
  setObservationEnabled,
  coverageRows,
  loadObservations,
  observationRows,
  useObservations,
} from '../../store/observationJournal'
import { ALL_HORIZONS, type OutcomeHorizon } from '../../utils/signalAnalytics'
import { medianOf } from '../../utils/signals'
import { names, flowLabel } from '../../i18n/observation'
import { useRiskJournal } from '../../store/riskJournal'
import { summarize } from '../../utils/observationStats'
const fmt = (n: number | null) => (n == null ? '—' : n.toFixed(2) + '%')

export default function ObservationStats() {
  const zh = useLocale() === 'zh'
  const [open, setOpen] = useState(false)
  const [h, setH] = useState<OutcomeHorizon>('m15')
  const [filter, setFilter] = useState('')
  const enabled = useObservations((s) => s.enabled)
  const volatile = useObservations((s) => s.volatile)
  useObservations((s) => s.revision)
  const alerts = useRiskJournal((s) => s.entries)
  useEffect(() => {
    void loadObservations()
  }, [])
  const risk = alerts.filter(
    (a) => a.risk && a.instId.includes(filter.trim().toUpperCase()),
  )
  const failed = risk.filter((a) => a.risk?.failedAt)
  const attempted = failed.filter((a) => a.risk?.noticeAttempts)
  const riskSummary = {
    tracked: risk.length,
    failed: failed.length,
    recovered: failed.filter((a) => a.risk?.recoveredAt).length,
    attempted: attempted.length,
    duplicateRate: attempted.length
      ? (100 * attempted.filter((a) => a.risk!.noticeAttempts! > 1).length) /
        attempted.length
      : null,
    confirmationSeconds: medianOf(
      failed.flatMap((a) =>
        a.risk?.invalidSince
          ? [(a.risk.failedAt! - a.risk.invalidSince) / 1000]
          : [],
      ),
    ),
  }
  const query = filter.trim().toUpperCase()
  const samples = open
    ? observationRows().filter((r) => r.instId.includes(query))
    : []
  const coverage = coverageRows().filter((r) => r.instId.includes(query))
  const [daily, setDaily] = useState(false)
  const totals: Record<string, number> = {}
  for (const row of coverage)
    for (const [k, v] of Object.entries(
      daily ? (row.dailyCounts ?? {}) : row.counts,
    ))
      totals[k] = (totals[k] ?? 0) + v
  const total = Object.values(totals).reduce((a, b) => a + b, 0)
  const summary = summarize(samples, h)
  function download() {
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify({
            schema: 2,
            generatedAt: Date.now(),
            riskSummary,
            h,
            summary,
            coverage,
            events: samples,
            risks: risk
              .filter((a) => a.instId.includes(query))
              .map((a) => ({
                id: a.id,
                instId: a.instId,
                at: a.at,
                ...a.risk,
              })),
          }),
        ],
        { type: 'application/json' },
      ),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'vigil-observations-' + Date.now() + '.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
      <Button size="small" onClick={() => setOpen(!open)} aria-expanded={open}>
        {zh ? '候选信号与双模型对照' : 'Observations & model comparison'}{' '}
        {open ? '−' : '+'}
      </Button>
      {open && (
        <Stack sx={{ gap: 1.5, p: 1 }}>
          <Button
            sx={{ alignSelf: 'flex-start' }}
            onClick={() => setObservationEnabled(!enabled)}
          >
            {enabled
              ? zh
                ? '暂停候选采集'
                : 'Pause observations'
              : zh
                ? '恢复候选采集'
                : 'Resume observations'}
          </Button>
          {volatile && (
            <Typography color="warning.main">
              {zh
                ? '存储不可用，部分数据仅保存在内存中。'
                : 'Storage unavailable. Some data is temporary.'}
            </Typography>
          )}
          <Stack
            direction="row"
            sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
          >
            <TextField
              size="small"
              label={zh ? '合约' : 'Contract'}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <TextField
              select
              size="small"
              value={h}
              onChange={(e) => setH(e.target.value as OutcomeHorizon)}
            >
              {ALL_HORIZONS.map((x) => (
                <MenuItem key={x} value={x}>
                  {x}
                </MenuItem>
              ))}
            </TextField>
            <Button onClick={download}>
              {zh ? '导出验证数据' : 'Export observations'}
            </Button>
            <Button
              color="inherit"
              onClick={() => {
                if (
                  window.confirm(
                    zh
                      ? '清空全部候选样本及对照记录？正式日志保留。'
                      : 'Clear all observations and comparisons? Official logs are retained.',
                  )
                )
                  clearObservations()
              }}
            >
              {zh ? '清空全部验证数据' : 'Clear all observations'}
            </Button>
          </Stack>
          <Stack direction="row">
            <Button
              aria-pressed={!daily}
              variant={daily ? 'text' : 'outlined'}
              onClick={() => setDaily(false)}
            >
              {zh ? '5 分钟异动' : '5m moves'}
            </Button>
            <Button
              aria-pressed={daily}
              variant={daily ? 'outlined' : 'text'}
              onClick={() => setDaily(true)}
            >
              {zh ? '30 日背景' : '30d context'}
            </Button>
          </Stack>
          <Typography variant="body2">
            {zh
              ? '近七天相对强弱 · 每分钟采样'
              : 'Strength · minute samples over seven days'}{' '}
            · {total} · {zh ? '新模型覆盖率' : 'Coverage'}{' '}
            {total
              ? (((total - (totals.missing ?? 0)) * 100) / total).toFixed(1) +
                '%'
              : '—'}
          </Typography>
          <Stack direction="row" sx={{ gap: 2, flexWrap: 'wrap' }}>
            {Object.entries({
              both: '共同触发',
              conflict: '方向冲突',
              old: '仅旧版',
              new: '仅新版',
              unavailable: '旧版不可算',
              missing: '新版不可算',
              neither: '均未触发',
            }).map(([k, v]) => (
              <Typography key={k} variant="caption">
                {zh ? v : k} {totals[k] ?? 0}
              </Typography>
            ))}
          </Stack>
          <Typography variant="body2">
            {zh ? '近期正式突破跟踪 · 失效' : 'Recent breakouts · failed'}{' '}
            {failed.length} / {risk.length} ·{' '}
            {zh ? '触发至失效中位时长' : 'Median time to failure'}{' '}
            {failed.length
              ? Math.round(
                  medianOf(failed.map((a) => a.risk!.failedAt! - a.at))! / 1000,
                ) + 's'
              : '—'}
          </Typography>
          <Typography variant="caption">
            {zh ? '失效后重新站回' : 'Recovered after failure'}{' '}
            {failed.filter((a) => a.risk?.recoveredAt).length} / {failed.length}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {zh
              ? '候选事件与正式统计分开。方向性事件按方向计算，中性事件仅统计绝对涨跌。每 5 秒观察一次，缺失结果不补零。'
              : 'Separate journal. Signed returns for directional events, absolute moves for neutral ones. Sampled every 5s, missing outcomes excluded.'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {zh
              ? '越界率以触发前 15 分钟价格区间为界，括号内为有效数。提前量为首次越界的中位等待时间。'
              : 'Exit rate uses the prior 15m range (eligible count). Lead is median time to first exit.'}
          </Typography>
          <Typography variant="caption">
            {zh ? '反向越界至确认中位时长' : 'Median confirmation'}{' '}
            {riskSummary.confirmationSeconds == null
              ? '—'
              : riskSummary.confirmationSeconds.toFixed(1) + 's'}{' '}
            · {zh ? '重复提醒尝试率' : 'Duplicate attempt rate'}{' '}
            {fmt(riskSummary.duplicateRate)} (n={riskSummary.attempted})
          </Typography>
          <Typography variant="caption">
            {zh
              ? '以下为短周期事件。任一模型触发即配对，冲突按双方方向分别评价。相对均值使用冻结的新基准，金银比新版主列按比值评价。覆盖按分钟采样，事件每 5 秒检测。'
              : 'Either trigger creates a pair. Relative returns use the frozen new reference. Gold/silver uses ratio returns. Coverage sampled each minute, events every 5s.'}
          </Typography>
          {!summary.length ? (
            <Typography variant="body2">
              {zh
                ? '暂无符合条件的候选事件。'
                : 'No matching observations yet.'}
            </Typography>
          ) : (
            <Box
              sx={{
                overflow: 'auto',
                maxHeight: 360,
                '& td, & th': {
                  px: 1,
                  py: 0.75,
                  whiteSpace: 'nowrap',
                  textAlign: 'left',
                  fontSize: 12,
                },
              }}
            >
              <table>
                <thead>
                  <tr>
                    {(zh
                      ? [
                          '合约',
                          '事件 / 版本',
                          '模型 / 对照',
                          '资产 / 时段 / 同类行情',
                          '有效 / 总计',
                          '均值',
                          '中位',
                          'MFE',
                          'MAE',
                          '合约均值',
                          '相对均值 (n)',
                          '振幅',
                          '越界率',
                          '提前量',
                          '有缺口',
                          '基准',
                        ]
                      : [
                          'Symbol',
                          'Event / version',
                          'Model / comparison',
                          'Asset / session / breadth',
                          'N / total',
                          'Mean',
                          'Median',
                          'MFE',
                          'MAE',
                          'Own',
                          'Relative (n)',
                          'Range',
                          'Exit rate',
                          'Lead',
                          'Gaps',
                          'Reference',
                        ]
                    ).map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {summary.map((r, i) => (
                    <tr key={i}>
                      <td>{r.instId.split('-')[0]}</td>
                      <td>
                        {flowLabel(r.flowSide, zh)}
                        {names[r.kind][zh ? 0 : 1]} v{r.version}{' '}
                        {r.side > 0 ? '↑' : r.side < 0 ? '↓' : ''}
                      </td>
                      <td>
                        {r.model === 'event'
                          ? '—'
                          : (zh
                              ? r.model === 'old'
                                ? '旧版'
                                : '新版'
                              : r.model) +
                            ' / ' +
                            (zh
                              ? ((
                                  {
                                    both: '共同',
                                    conflict: '冲突',
                                    old: '仅旧',
                                    new: '仅新',
                                    missing: '新版缺失',
                                    unavailable: '旧版缺失',
                                  } as Record<string, string>
                                )[r.comparison ?? ''] ?? '—')
                              : r.comparison)}
                      </td>
                      <td>
                        {[r.asset, r.session, r.market]
                          .map((k) =>
                            zh
                              ? ((
                                  {
                                    crypto: '加密',
                                    stock: '股票',
                                    commodity: '商品',
                                    unknown: '未知',
                                    open: '开盘',
                                    off: '休市',
                                    regular: '常规',
                                    weekend: '周末',
                                    holiday: '假日',
                                    continuous: '连续',
                                    up: '普涨',
                                    down: '普跌',
                                    mixed: '分化',
                                  } as Record<string, string>
                                )[k] ?? k)
                              : k,
                          )
                          .join(' / ')}
                      </td>
                      <td>
                        {r.evaluated} / {r.total}
                      </td>
                      {[r.mean, r.median, r.mfe, r.mae].map((v, j) => (
                        <td key={j}>{fmt(v)}</td>
                      ))}
                      <td>{fmt(r.ownMean)}</td>
                      <td>
                        {fmt(r.relativeMean)} ({r.relativeCount})
                      </td>
                      <td>{fmt(r.range)}</td>
                      <td>
                        {fmt(r.exitRate)} ({r.bounded})
                      </td>
                      <td>
                        {r.leadSeconds == null
                          ? '—'
                          : Math.round(r.leadSeconds) + 's'}
                      </td>
                      <td>{r.gaps}</td>
                      <td>{r.reference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Box>
          )}
        </Stack>
      )}
    </Box>
  )
}
