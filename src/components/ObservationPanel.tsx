import {
  Autocomplete,
  Box,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'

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
  const row = useObservations((s) => s.cards[instId])
  const enabled = useObservations((s) => s.enabled)
  const manual = useWatchlistStore((s) => s.referenceOverrides[instId])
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
  const status = row?.status ?? 'warming'
  const title = zh
    ? {
        ready: '可用',
        warming: '等待有效基线',
        missing: '暂无可比基准',
        stale: '等待同步行情',
      }[status]
    : status
  return (
    <Stack sx={{ gap: 1, px: 2, py: 1.5 }}>
      <Stack
        direction="row"
        sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}
      >
        <Box sx={{ flex: '1 1 160px' }}>
          <Typography sx={{ fontSize: 13, fontWeight: 600 }}>
            {zh ? '验证中的相对强弱' : 'Experimental strength'}
          </Typography>
          <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
            {row?.reference} · {title}
            {row?.daily != null ? ' · 30d Δ ' + row.daily.toFixed(2) + '%' : ''}
          </Typography>
        </Box>
        <Autocomplete
          size="small"
          sx={{ minWidth: 155, flex: '0 1 190px' }}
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
                manual
                  ? zh
                    ? '手动基准'
                    : 'Override'
                  : zh
                    ? '自动匹配'
                    : 'Automatic'
              }
              placeholder={zh ? '搜索合约' : 'Search'}
            />
          )}
        />
      </Stack>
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
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
        {zh
          ? '清除手动基准可恢复自动匹配。'
          : 'Clear the override to restore automatic matching.'}{' '}
        {!row?.flowReady &&
          (zh ? '成交吸收样本不足。' : 'Waiting for trade history.')}
      </Typography>
      {row?.readings.map((r) => (
        <Typography key={r.kind + (r.flowSide ?? '')} sx={{ fontSize: 12 }}>
          {flowLabel(r.flowSide, zh)}
          {names[r.kind][zh ? 0 : 1]} · {r.detail}
        </Typography>
      ))}
    </Stack>
  )
}
