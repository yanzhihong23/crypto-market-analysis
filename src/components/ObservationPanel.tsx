import { useState } from 'react'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import {
  Autocomplete,
  Button,
  Divider,
  Box,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'

import { numericFont } from '../fonts'
import { useLocale } from '../i18n'
import { useObservations } from '../store/observationJournal'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { names, flowLabel } from '../i18n/observation'

export function ObservationBadge({
  instId,
  occupied,
}: {
  instId: string
  occupied: boolean
}) {
  const row = useObservations((s) => s.cards[instId])
  const zh = useLocale() === 'zh'
  if (!row?.readings.length) return null
  const text = row.readings.map(
    (x) =>
      flowLabel(x.flowSide, zh) + names[x.kind][zh ? 0 : 1] + ' ' + x.detail,
  )
  return (
    <Tooltip arrow title={text.join(' · ')}>
      <Box
        sx={{
          position: 'absolute',
          left: 0,
          ...(occupied ? { bottom: 0 } : { top: 0 }),
          zIndex: 2,
          bgcolor: 'signal.surface',
          color: 'signal.main',
          px: 0.75,
          py: 0.125,
          fontSize: 11,
          fontWeight: 600,
          borderRadius: '6px',
          whiteSpace: 'nowrap',
        }}
      >
        {zh ? '验证' : 'Lab'} · {flowLabel(row.readings[0].flowSide, zh)}
        {names[row.readings[0].kind][zh ? 0 : 1]}
        {text.length > 1 ? ' +' + (text.length - 1) : ''}
      </Box>
    </Tooltip>
  )
}

export function ObservationSettings({ instId }: { instId: string }) {
  const zh = useLocale() === 'zh'
  const snapshot = useObservations((s) => s.cards[instId])
  const [editing, setEditing] = useState(false)
  const enabled = useObservations((s) => s.enabled)
  const manual = useWatchlistStore((s) => s.referenceOverrides[instId])
  const row = snapshot?.override === manual ? snapshot : undefined
  const watched = useWatchlistStore((s) => s.instIds.includes(instId))
  const instruments = useOkxMarketStore((s) => s.instruments)
  if (!watched || !enabled) return null
  const options = instruments
    .map((i) => i.instId)
    .filter((id) => id !== instId && id.endsWith('-USDT-SWAP'))
  const custom =
    typeof manual === 'string'
      ? { ids: [manual], weights: [1], lookback: 97 }
      : manual
  function save(ids: string[], weights: number[], lookback: number) {
    useWatchlistStore.setState((s) => {
      const next = { ...s.referenceOverrides }
      if (!ids.length) delete next[instId]
      else next[instId] = { ids, weights, lookback, version: 2 }
      return { referenceOverrides: next }
    })
  }
  const ref = row?.benchmark
  const pair = row?.status === 'ready' ? row.pair : undefined
  const excess = pair?.excess
  const beta = ref?.mode === 'beta' ? pair?.beta : undefined
  const ratio = ref?.mode === 'ratio'
  const status =
    row?.status === 'missing'
      ? zh
        ? '暂无可比基准'
        : 'No benchmark'
      : row?.status === 'stale'
        ? zh
          ? '等待同步行情'
          : 'Syncing quotes'
        : zh
          ? '等待有效基线'
          : 'Warming up'
  const method =
    ref?.mode === 'median'
      ? zh
        ? '中位数'
        : 'Median'
      : ref?.weights
        ? zh
          ? '加权'
          : 'Weighted'
        : zh
          ? '均值'
          : 'Mean'
  const benchmark =
    ref &&
    (ref.ids.length === 1
      ? ref.ids[0].split('-')[0]
      : method + ' ×' + ref.ids.length)
  const toggle = manual
    ? zh
      ? '手动基准'
      : 'Manual'
    : zh
      ? '自动匹配'
      : 'Automatic'
  const metric = ratio ? (zh ? '比值变化' : 'ratio') : zh ? '超额' : 'excess'
  const relative = row?.readings.find((r) => r.kind === 'relative')
  const numberStyle = { ...numericFont, color: 'text.primary', fontWeight: 500 }
  return (
    <Stack sx={{ gap: 0.75, mt: 1.5, containerType: 'inline-size' }}>
      <Divider />
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          gap: 1.5,
          whiteSpace: 'nowrap',
          fontSize: 12,
          color: 'text.secondary',
          '& .compact': { display: 'none' },
          '@container (max-width: 520px)': {
            gap: 1,
            '& .wide': { display: 'none' },
          },
          '@container (max-width: 390px)': {
            gap: 0.75,
            '& .full': { display: 'none' },
            '& .compact': { display: 'inline' },
          },
          '@container (max-width: 300px)': {
            gap: 0.5,
            fontSize: 11,
            '& .compact': { display: 'none' },
          },
        }}
      >
        <Box
          component="span"
          className="full"
          sx={{ fontSize: 13, fontWeight: 600, color: 'text.primary' }}
        >
          {zh ? '相对强弱' : 'Relative strength'}
        </Box>
        <Box
          component="span"
          className="compact"
          sx={{ fontWeight: 600, color: 'text.primary' }}
        >
          {zh ? '强弱' : 'RS'}
        </Box>
        <Box
          component="span"
          sx={{
            fontSize: 11,
            bgcolor: 'action.hover',
            borderRadius: '4px',
            px: 0.5,
            lineHeight: '18px',
          }}
        >
          {zh ? '验证中' : 'Lab'}
        </Box>
        {benchmark && (
          <Tooltip title={row?.reference} arrow>
            <Box
              component="span"
              sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}
            >
              <span className="wide">{zh ? '基准 ' : 'Ref '}</span>
              <Box
                component="span"
                sx={{ fontWeight: 600, color: 'text.primary' }}
              >
                {benchmark}
              </Box>
            </Box>
          </Tooltip>
        )}
        {excess != null && Number.isFinite(excess) ? (
          <>
            <Box component="span">
              5m {metric}{' '}
              <Box
                component="span"
                sx={{
                  ...numberStyle,
                  ...(relative && { color: 'signal.main' }),
                }}
              >
                {excess > 0 ? '+' : ''}
                {excess.toFixed(2)}%
              </Box>
            </Box>
            {beta != null && Number.isFinite(beta) && (
              <Box component="span">
                β{' '}
                <Box component="span" sx={numberStyle}>
                  {beta.toFixed(2)}
                </Box>
              </Box>
            )}
          </>
        ) : (
          <span>{status}</span>
        )}
        <Button
          size="small"
          aria-label={toggle}
          aria-expanded={editing}
          onClick={() => setEditing(!editing)}
          sx={{
            fontSize: 12,
            color: 'text.secondary',
            textTransform: 'none',
            minHeight: 32,
            minWidth: 32,
            px: 0.75,
            ml: 'auto',
            flexShrink: 0,
            '&:hover': { color: 'text.primary' },
          }}
        >
          <span className="wide">{toggle}</span>
          <ExpandMoreRounded
            sx={{
              fontSize: 18,
              transform: editing ? 'rotate(180deg)' : 'none',
            }}
          />
        </Button>
      </Stack>
      {editing && (
        <Stack sx={{ gap: 1.5, pt: 0.5, pb: 0.5 }}>
          {!manual && ref && ref.ids.length > 1 && (
            <Typography
              sx={{
                fontSize: 12,
                color: 'text.secondary',
                overflowWrap: 'anywhere',
              }}
            >
              {ref.ids.map((x) => x.split('-')[0]).join(' / ')}
            </Typography>
          )}
          <Autocomplete
            size="small"
            fullWidth
            options={options}
            multiple
            value={custom?.ids ?? []}
            getOptionDisabled={(x) =>
              (custom?.ids.length ?? 0) >= 8 && !custom?.ids.includes(x)
            }
            getOptionLabel={(id) => id.split('-')[0]}
            onChange={(_, v) =>
              save(
                v,
                v.map((id) => custom?.weights[custom.ids.indexOf(id)] ?? 1),
                custom?.lookback ?? 97,
              )
            }
            renderInput={(params) => (
              <TextField
                {...params}
                label={
                  zh
                    ? '选择基准合约（最多 8 个）'
                    : 'Benchmark contracts (up to 8)'
                }
                placeholder={zh ? '搜索合约' : 'Search'}
              />
            )}
          />
          {custom && (
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
              {custom.ids.length > 1 &&
                custom.ids.map((id, i) => (
                  <TextField
                    key={id + custom.weights[i]}
                    sx={{ width: 105 }}
                    size="small"
                    type="number"
                    label={id.split('-')[0] + (zh ? ' 权重' : ' weight')}
                    defaultValue={custom.weights[i]}
                    onBlur={(e) => {
                      const w = Number(e.target.value)
                      if (!(w > 0 && w <= 10000)) {
                        e.target.value = String(custom.weights[i])
                        return
                      }
                      if (w !== custom.weights[i])
                        save(
                          custom.ids,
                          custom.weights.map((x, j) => (i === j ? w : x)),
                          custom.lookback,
                        )
                    }}
                  />
                ))}
              <TextField
                key={instId + custom.lookback}
                size="small"
                sx={{ width: 170 }}
                label={zh ? '历史窗口 (5m 根数)' : 'Lookback (5m bars)'}
                type="number"
                defaultValue={custom.lookback}
                onBlur={(e) => {
                  const n = Number(e.target.value)
                  if (!Number.isInteger(n) || n < 30 || n > 240) {
                    e.target.value = String(custom.lookback)
                    return
                  }
                  if (n !== custom.lookback) save(custom.ids, custom.weights, n)
                }}
              />
            </Stack>
          )}
          {custom && (
            <Button
              size="small"
              sx={{
                alignSelf: 'flex-start',
                fontSize: 12,
                textTransform: 'none',
              }}
              onClick={() => save([], [], 97)}
            >
              {zh ? '恢复自动匹配' : 'Restore automatic matching'}
            </Button>
          )}
        </Stack>
      )}
      {row?.readings.map((r) => (
        <Typography
          key={r.kind + (r.flowSide ?? '')}
          title={r.detail}
          noWrap
          sx={{ fontSize: 12 }}
        >
          {flowLabel(r.flowSide, zh)}
          {names[r.kind][zh ? 0 : 1]} ·{' '}
          {r.kind === 'relative' && pair?.z != null
            ? pair.z.toFixed(1) + 'σ'
            : r.detail}
        </Typography>
      ))}
    </Stack>
  )
}
