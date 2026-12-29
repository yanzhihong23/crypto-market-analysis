import { useEffect } from 'react'

import { registerRisk, updateRisk, useRiskJournal } from '../store/riskJournal'
import { currentLocale } from '../i18n'
import { useAlertStore } from '../store/useAlertStore'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { openOkxDetail } from '../store/useOkxDetailStore'
import {
  getOkxLatestTicker,
  subscribeOkxLivePrice,
} from '../store/okxRealtimeTicker'
import {
  advanceRisk,
  crossed,
  startRisk,
  structuralBoundary,
  GAP_MS,
  TRACK_MS,
  type RiskClock,
  type Boundary,
} from '../utils/breakoutRisk'
import { resolveSymbolAlertPolicy } from '../utils/alertEngine'
import { beep, isAway, showNotification } from '../utils/alarm'
import type { FlagState } from '../utils/signals'

const levels = new Map<string, Boundary & { ts: number }>()

export function riskAtTrigger(id: string, flag: FlagState, now: number) {
  const s = useOkxMarketStore.getState(),
    last = Number(getOkxLatestTicker(id)?.last)
  const level = flag.reasons.some((x) => x.kind === 'range-break')
    ? structuralBoundary(last, s.dailyStats[id])
    : flag.reasons.some((x) => x.kind === 'breakout')
      ? levels.get(id)
      : undefined
  if (
    !level ||
    ('ts' in level && now - Number(level.ts) > GAP_MS) ||
    !(last > 0) ||
    (level.side === 'up' ? last < level.level : last > level.level)
  )
    return
  return startRisk(
    level,
    s.momentumBaseline[id]?.sigma ?? 0,
    Number(s.instruments.find((x) => x.instId === id)?.tickSz),
  )
}

export default function useBreakoutRisk() {
  useEffect(() => {
    for (const a of useAlertStore.getState().alerts)
      if (a.risk) registerRisk({ ...a, risk: a.risk })
    const prev = new Map<
      string,
      { ts: number; last: number; high: number; low: number }
    >()
    const clocks = new Map<string, RiskClock>()
    const step = (id: string, price: number, ts: number) => {
      const store = useAlertStore.getState()
      for (const a of useRiskJournal.getState().active) {
        if (
          a.instId !== id ||
          !a.risk ||
          (a.risk.state === 'failed' &&
            (a.risk.recoveredAt || ts - a.at >= TRACK_MS)) ||
          a.risk.state === 'expired'
        )
          continue
        const c = clocks.get(a.id) ?? { last: a.at }
        clocks.set(a.id, c)
        const r = advanceRisk(a.risk, c, price, ts, a.at)
        if (r === a.risk) continue
        const notify =
          !!r.failedAt &&
          !a.risk.failedAt &&
          resolveSymbolAlertPolicy(
            store.symbolAlertModes[id],
            a.tier ?? 'standard',
            store.highPriorityOnly,
          ).notifyUser &&
          (!store.quietWhenPresent || isAway()) &&
          (store.notificationsEnabled || store.soundEnabled)
        const risk = notify
          ? { ...r, noticeAttempts: (r.noticeAttempts ?? 0) + 1 }
          : r
        updateRisk(a.id, risk)
        if (store.alerts.some((x) => x.id === a.id))
          useAlertStore.setState((s) => ({
            alerts: s.alerts.map((item) =>
              item.id === a.id ? { ...item, risk } : item,
            ),
          }))
        if (!notify) continue
        const title = currentLocale() === 'zh' ? '突破失效' : 'Breakout failed'
        if (store.notificationsEnabled)
          showNotification(
            id.split('-')[0] + ' · ' + title,
            r.window + ' · ' + r.level,
            'risk-' + a.id,
            () => openOkxDetail(id),
          )
        if (store.soundEnabled) beep('price')
      }
    }
    const off = subscribeOkxLivePrice((id, last) => {
      const t = getOkxLatestTicker(id)
      if (!t) return
      const ts = Number(t.ts),
        now = Date.now()
      if (
        !Number.isFinite(ts) ||
        ts <= (prev.get(id)?.ts ?? 0) ||
        Math.abs(now - ts) > GAP_MS
      )
        return
      const next = { ts, last, high: Number(t.high24h), low: Number(t.low24h) }
      const level = crossed(prev.get(id), next)
      const prior = levels.get(id)
      if (
        level &&
        (!prior || ts - prior.ts > GAP_MS || prior.side !== level.side)
      )
        levels.set(id, { ...level, ts })
      prev.set(id, next)
      step(id, last, ts)
    })
    const timer = setInterval(() => {
      const now = Date.now(),
        watched = useWatchlistStore.getState().instIds
      const active = new Set<string>()
      const list = useRiskJournal.getState().active
      const keep = list.filter((a) => !a.risk.failedAt || now - a.at < TRACK_MS)
      if (list.length !== keep.length) useRiskJournal.setState({ active: keep })
      for (const a of useRiskJournal.getState().active) {
        if (!a.risk || a.risk.state === 'failed' || a.risk.state === 'expired')
          continue
        active.add(a.id)
        if (!watched.includes(a.instId) || now - a.at >= TRACK_MS)
          step(a.instId, 0, now)
        else if (now - (clocks.get(a.id)?.last ?? a.at) > GAP_MS)
          step(a.instId, 0, now)
      }
      for (const key of clocks.keys()) if (!active.has(key)) clocks.delete(key)
      for (const key of prev.keys())
        if (!watched.includes(key)) {
          prev.delete(key)
          levels.delete(key)
        }
    }, 5000)
    return () => {
      off()
      clearInterval(timer)
      levels.clear()
    }
  }, [])
}
