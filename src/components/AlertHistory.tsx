import {
  Box,
  Button,
  ButtonBase,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material'
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded'
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded'
import NotificationsNoneRounded from '@mui/icons-material/NotificationsNoneRounded'
import { useEffect, useState } from 'react'

import { numericFont } from '../fonts'
import { useMessages, useLocale } from '../i18n'
import { useAlertStore, type Alert } from '../store/useAlertStore'
import { summarizeAlertOutcomes } from '../utils/alertEngine'
import { formatRelativeTime } from '../utils/dateFormat'

import SymbolAvatar from './SymbolAvatar'

const formatSignedPercent = (value: number) =>
  `${value > 0 ? '+' : ''}${value.toFixed(2)}%`

export default function AlertHistory({
  alerts,
  openDetail,
}: {
  alerts: Alert[]
  openDetail: (id: string) => void
}) {
  const t = useMessages()
  const clear = useAlertStore((s) => s.clear)
  const [confirm, setConfirm] = useState(false)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15000)
    return () => window.clearInterval(timer)
  }, [])
  const summary = summarizeAlertOutcomes(alerts)
  if (!alerts.length)
    return (
      <Stack sx={{ alignItems: 'center', textAlign: 'center', py: 7, gap: 1 }}>
        <NotificationsNoneRounded
          sx={{ fontSize: 36, color: 'text.secondary' }}
        />
        <Typography variant="subtitle2">{t.alerts.empty}</Typography>
        <Typography
          sx={{ fontSize: 13, color: 'text.secondary', maxWidth: 260 }}
        >
          {t.alerts.what}
        </Typography>
      </Stack>
    )
  return (
    <>
      {summary && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: '1fr 1.4fr 1.25fr',
            bgcolor: 'surface.subtle',
            borderRadius: '12px',
            py: 1.75,
            mb: 1.5,
          }}
        >
          {[
            summary.count,
            summary.hitRate + '%',
            formatSignedPercent(summary.avgDirectionalMove),
          ].map((value, i) => (
            <Box
              key={i}
              sx={{
                textAlign: 'center',
                borderLeft: i ? 1 : 0,
                borderColor: 'divider',
                px: 0.5,
              }}
            >
              <Typography
                sx={{ ...numericFont, fontWeight: 600, fontSize: 17 }}
              >
                {value}
              </Typography>
              <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
                {t.alerts.metrics[i]}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
      <Stack
        direction="row"
        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
      >
        <Typography
          sx={{ fontSize: 13, fontWeight: 600, color: 'text.secondary' }}
        >
          {t.alerts.recent}
        </Typography>
        <Button
          size="small"
          onClick={() => setConfirm(true)}
          sx={{
            color: 'text.secondary',
            minWidth: 0,
            '&:hover': { color: 'error.main' },
          }}
        >
          {t.common.clear}
        </Button>
      </Stack>
      {alerts.map((alert) => (
        <HistoryEntry
          key={alert.id}
          alert={alert}
          now={now}
          openDetail={openDetail}
        />
      ))}
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        maxWidth="xs"
        fullWidth
        aria-describedby="clear-alerts-description"
        slotProps={{
          paper: {
            sx: (theme) => ({
              border: `1px solid ${theme.vars.palette.surface.border}`,
              m: { xs: 1.5, sm: 4 },
              width: { xs: 'calc(100% - 24px)', sm: '100%' },
              backgroundImage: 'none',
            }),
          },
        }}
      >
        <DialogTitle sx={{ fontSize: 16, fontWeight: 600 }}>
          {t.alerts.clearTitle}
        </DialogTitle>
        <DialogContent>
          <Typography
            id="clear-alerts-description"
            sx={{ fontSize: 14, lineHeight: 1.65, color: 'text.secondary' }}
          >
            {t.alerts.clearHint}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 2, pb: 2 }}>
          <Button autoFocus size="small" onClick={() => setConfirm(false)}>
            {t.common.cancel}
          </Button>
          <Button
            size="small"
            variant="contained"
            color="error"
            onClick={() => {
              setConfirm(false)
              clear()
            }}
          >
            {t.alerts.confirmClear}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}

function HistoryEntry({
  alert,
  now,
  openDetail,
}: {
  alert: Alert
  now: number
  openDetail: (id: string) => void
}) {
  const t = useMessages()
  const locale = useLocale()
  const [expanded, setExpanded] = useState(false)
  const symbol = alert.instId.split('-')[0]
  const outcomeParts = [
    alert.outcomes?.m5 !== undefined
      ? '5m ' + formatSignedPercent(alert.outcomes.m5)
      : null,
    alert.outcomes?.m15 !== undefined
      ? '15m ' + formatSignedPercent(alert.outcomes.m15)
      : null,
    alert.outcomes?.h1 !== undefined
      ? '1h ' + formatSignedPercent(alert.outcomes.h1)
      : null,
  ].filter((item): item is string => item !== null)
  const extra =
    alert.reasons.length > 1 ||
    !!alert.context?.length ||
    outcomeParts.length > 0
  return (
    <Box
      component="article"
      sx={{
        py: 1.75,
        borderBottom: 1,
        borderColor: 'divider',
        overflowWrap: 'anywhere',
      }}
    >
      <ButtonBase
        aria-label={t.alerts.openDetail(symbol)}
        onClick={() => openDetail(alert.instId)}
        sx={{
          width: '100%',
          justifyContent: 'start',
          gap: 1,
          '&:hover': { color: 'primary.main' },
        }}
      >
        <SymbolAvatar instId={alert.instId} size={26} />
        <Stack
          component="span"
          direction="row"
          sx={{ gap: 0.75, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}
        >
          <Typography component="span" sx={{ fontSize: 15, fontWeight: 600 }}>
            {symbol}
          </Typography>
          {alert.tier === 'high' && (
            <Box
              component="span"
              sx={{ ...tag, bgcolor: 'signal.surface', color: 'signal.main' }}
            >
              {t.alerts.highPriorityTag}
            </Box>
          )}
          {alert.macroBurst && (
            <Box
              component="span"
              sx={{
                ...tag,
                bgcolor: 'surface.subtle',
                color: 'text.secondary',
              }}
            >
              {t.alerts.macroBurstTag}
            </Box>
          )}
        </Stack>
        <Typography
          component="span"
          sx={{ fontSize: 12, color: 'text.secondary' }}
        >
          {formatRelativeTime(alert.at, locale, Math.max(now, alert.at))}
        </Typography>
        <ChevronRightRounded sx={{ fontSize: 17, color: 'text.secondary' }} />
      </ButtonBase>
      <Stack sx={{ pl: 4.25, mt: 0.5, gap: 0.5, color: 'text.secondary' }}>
        <Typography
          sx={{ fontSize: 14, fontWeight: 500, color: 'text.primary' }}
        >
          {alert.headline}
        </Typography>
        {!alert.risk &&
          alert.reasons.some(
            (r) => r.kind === 'range-break' || r.kind === 'breakout',
          ) && (
            <Typography variant="caption" color="text.secondary">
              {locale === 'zh'
                ? '突破跟踪不可用 · 缺少关键位或波动基线'
                : 'Tracking unavailable · missing boundary or baseline'}
            </Typography>
          )}
        {alert.risk && (
          <Typography
            sx={{
              fontSize: 12,
              color: alert.risk.failedAt ? 'warning.main' : 'text.secondary',
            }}
          >
            {alert.risk.window} · {alert.risk.level} ±{' '}
            {Number(alert.risk.tolerance.toPrecision(3))} ·{' '}
            {locale === 'zh'
              ? {
                  watch: '跟踪突破',
                  holding: '突破站稳',
                  testing: '回撤确认中',
                  failed: '突破失效',
                  expired: '跟踪结束',
                  unknown: '行情中断',
                }[alert.risk.state]
              : alert.risk.state}
            {alert.risk.failedAt
              ? ' · ' +
                new Date(alert.risk.failedAt).toLocaleTimeString() +
                (alert.risk.recoveredAt
                  ? (locale === 'zh' ? ' · 已收复 ' : ' · Recovered ') +
                    new Date(alert.risk.recoveredAt).toLocaleTimeString()
                  : '')
              : ''}
          </Typography>
        )}
        {alert.reasons[0] && (
          <Typography sx={{ fontSize: 13 }}>
            {alert.reasons[0].detail}
          </Typography>
        )}
        {extra && (
          <>
            <Collapse in={expanded} unmountOnExit>
              <Stack sx={{ gap: 0.75 }}>
                {alert.reasons.slice(1).map((reason) => (
                  <Typography key={reason.kind} sx={{ fontSize: 13 }}>
                    {reason.detail}
                  </Typography>
                ))}
                {alert.context?.map((reading) => (
                  <Typography
                    key={reading.kind}
                    sx={{
                      fontSize: 13,
                      pl: 1,
                      borderLeft: 2,
                      borderColor: 'surface.marker',
                    }}
                  >
                    {reading.detail}
                  </Typography>
                ))}
                {outcomeParts.length > 0 && (
                  <Typography sx={{ fontSize: 12, ...numericFont }}>
                    {t.alerts.outcomeLine(outcomeParts)}
                  </Typography>
                )}
              </Stack>
            </Collapse>
            <ButtonBase
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              sx={{
                alignSelf: 'start',
                minHeight: 30,
                fontSize: 12,
                gap: 0.25,
                color: 'primary.main',
              }}
            >
              {expanded ? t.alerts.collapse : t.alerts.expand}
              <ExpandMoreRounded
                sx={{
                  fontSize: 16,
                  transform: expanded ? 'rotate(180deg)' : 'none',
                }}
              />
            </ButtonBase>
          </>
        )}
      </Stack>
    </Box>
  )
}
const tag = {
  px: 0.75,
  py: 0.25,
  fontSize: 11,
  fontWeight: 600,
  borderRadius: '5px',
}
