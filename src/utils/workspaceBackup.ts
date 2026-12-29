import type { Locale } from '../i18n/locale'
import { okxTickerActions } from '../okx/okxTickerActions'
import { removeOkxTicker } from '../store/okxRealtimeTicker'
import { indexInstIdOf } from '../store/okxRealtimeSeries'
import { type PriceAlertRule, useAlertStore } from '../store/useAlertStore'
import { useLocaleStore } from '../store/useLocaleStore'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import {
  DEFAULT_GROUP_ID,
  orderedGroupIds,
  type TickerGroup,
  useWatchlistStore,
} from '../store/useWatchlistStore'
import { OpenTime, SortBy } from '../types/okx'

import { validOverride, type Override } from './observation'
import type { SymbolAlertMode } from './alertEngine'

export const WORKSPACE_BACKUP_APP = 'vigil'

export const WORKSPACE_BACKUP_VERSION = 1

export interface WorkspaceBackup {
  app: typeof WORKSPACE_BACKUP_APP
  version: typeof WORKSPACE_BACKUP_VERSION
  exportedAt: number
  watchlist: {
    instIds: string[]
    pinnedInstIds: string[]
    openTime: OpenTime
    sortBy: SortBy
    klineVolume: boolean
    compactCard: boolean
    groups: TickerGroup[]
    groupOrder: string[]
    defaultGroupCollapsed: boolean
    referenceOverrides?: Record<string, Override>
    symbolGroup: Record<string, string>
  }
  alerts: {
    priceRules: PriceAlertRule[]
    symbolAlertModes: Record<string, SymbolAlertMode>
    tapeEnabled: boolean
    quietWhenPresent: boolean
    highPriorityOnly: boolean
  }
  locale: Locale | null
}

const VALID_OPEN_TIMES = new Set<string>(Object.values(OpenTime))
const VALID_SORT_BY = new Set<string>(Object.values(SortBy))
const VALID_ALERT_MODES = new Set<SymbolAlertMode>(['high-only', 'muted'])

export function buildWorkspaceBackup(now = Date.now()): WorkspaceBackup {
  const wl = useWatchlistStore.getState()
  const al = useAlertStore.getState()
  const locale = useLocaleStore.getState().preference

  return {
    app: WORKSPACE_BACKUP_APP,
    version: WORKSPACE_BACKUP_VERSION,
    exportedAt: now,
    watchlist: {
      instIds: [...wl.instIds],
      pinnedInstIds: [...wl.pinnedInstIds],
      openTime: wl.openTime,
      sortBy: wl.sortBy,
      klineVolume: wl.klineVolume,
      compactCard: wl.compactCard,
      groups: wl.groups.map((g) => ({ ...g })),
      groupOrder: [...wl.groupOrder],
      defaultGroupCollapsed: wl.defaultGroupCollapsed,
      referenceOverrides: { ...wl.referenceOverrides },
      symbolGroup: { ...wl.symbolGroup },
    },
    alerts: {
      priceRules: al.priceRules.map((rule) => ({ ...rule })),
      symbolAlertModes: { ...al.symbolAlertModes },
      tapeEnabled: al.tapeEnabled,
      quietWhenPresent: al.quietWhenPresent,
      highPriorityOnly: al.highPriorityOnly,
    },
    locale,
  }
}

export type ParseWorkspaceBackupResult =
  | { ok: true; backup: WorkspaceBackup }
  | { ok: false; reason: 'invalid-json' | 'invalid-schema' }

/**
 * Parses and defensively sanitizes a serialized Vigil workspace backup JSON
 * string so malformed or hand-edited files can never corrupt persisted stores.
 */
export function parseWorkspaceBackup(
  rawText: string,
): ParseWorkspaceBackupResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    return { ok: false, reason: 'invalid-json' }
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, reason: 'invalid-schema' }
  }
  const obj = parsed as Record<string, unknown>
  if (
    obj.app !== WORKSPACE_BACKUP_APP ||
    obj.version !== WORKSPACE_BACKUP_VERSION ||
    !obj.watchlist ||
    typeof obj.watchlist !== 'object'
  ) {
    return { ok: false, reason: 'invalid-schema' }
  }

  const rawWl = obj.watchlist as Record<string, unknown>
  if (!Array.isArray(rawWl.instIds)) {
    return { ok: false, reason: 'invalid-schema' }
  }

  const instIds: string[] = []
  const seenInst = new Set<string>()
  for (const item of rawWl.instIds) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim().toUpperCase()
    if (!trimmed || seenInst.has(trimmed)) continue
    seenInst.add(trimmed)
    instIds.push(trimmed)
  }

  const pinnedInstIds: string[] = []
  if (Array.isArray(rawWl.pinnedInstIds)) {
    const seenPinned = new Set<string>()
    for (const item of rawWl.pinnedInstIds) {
      if (typeof item !== 'string') continue
      const id = item.trim().toUpperCase()
      if (seenInst.has(id) && !seenPinned.has(id)) {
        seenPinned.add(id)
        pinnedInstIds.push(id)
      }
    }
  }

  const groups: TickerGroup[] = []
  const validGroupIds = new Set<string>()
  if (Array.isArray(rawWl.groups)) {
    for (const entry of rawWl.groups) {
      if (!entry || typeof entry !== 'object') continue
      const g = entry as Record<string, unknown>
      const id = typeof g.id === 'string' ? g.id.trim() : ''
      const name = typeof g.name === 'string' ? g.name.trim() : ''
      if (!id || id === DEFAULT_GROUP_ID || !name || validGroupIds.has(id)) {
        continue
      }
      validGroupIds.add(id)
      groups.push({
        id,
        name,
        ...(g.collapsed === true ? { collapsed: true } : {}),
      })
    }
  }

  const rawOrder = Array.isArray(rawWl.groupOrder)
    ? rawWl.groupOrder.filter((id): id is string => typeof id === 'string')
    : []
  const groupOrder = orderedGroupIds(groups, rawOrder)

  const symbolGroup: Record<string, string> = {}
  if (rawWl.symbolGroup && typeof rawWl.symbolGroup === 'object') {
    for (const [instId, gid] of Object.entries(
      rawWl.symbolGroup as Record<string, unknown>,
    )) {
      if (
        typeof gid === 'string' &&
        seenInst.has(instId) &&
        validGroupIds.has(gid)
      ) {
        symbolGroup[instId] = gid
      }
    }
  }

  const openTime =
    typeof rawWl.openTime === 'string' && VALID_OPEN_TIMES.has(rawWl.openTime)
      ? (rawWl.openTime as OpenTime)
      : OpenTime.UTC0
  const sortBy =
    typeof rawWl.sortBy === 'string' && VALID_SORT_BY.has(rawWl.sortBy)
      ? (rawWl.sortBy as SortBy)
      : SortBy.VOLUME

  const rawAlerts =
    obj.alerts && typeof obj.alerts === 'object'
      ? (obj.alerts as Record<string, unknown>)
      : {}

  const priceRules: PriceAlertRule[] = []
  if (Array.isArray(rawAlerts.priceRules)) {
    const seenRuleIds = new Set<string>()
    for (const entry of rawAlerts.priceRules) {
      if (!entry || typeof entry !== 'object') continue
      const r = entry as Record<string, unknown>
      const instId =
        typeof r.instId === 'string' ? r.instId.trim().toUpperCase() : ''
      const price = Number(r.price)
      const direction =
        r.direction === 'above' || r.direction === 'below' ? r.direction : null
      if (!instId || !(price > 0) || !Number.isFinite(price) || !direction) {
        continue
      }
      const id =
        typeof r.id === 'string' && r.id.trim() && !seenRuleIds.has(r.id.trim())
          ? r.id.trim()
          : `pr-${Date.now().toString(36)}-${priceRules.length}`
      seenRuleIds.add(id)
      const note =
        typeof r.note === 'string' && r.note.trim() ? r.note.trim() : undefined
      const createdAt =
        typeof r.createdAt === 'number' && Number.isFinite(r.createdAt)
          ? r.createdAt
          : Date.now()
      priceRules.push({ id, instId, price, direction, note, createdAt })
    }
  }

  const symbolAlertModes: Record<string, SymbolAlertMode> = {}
  if (
    rawAlerts.symbolAlertModes &&
    typeof rawAlerts.symbolAlertModes === 'object'
  ) {
    for (const [instId, mode] of Object.entries(
      rawAlerts.symbolAlertModes as Record<string, unknown>,
    )) {
      if (
        seenInst.has(instId) &&
        typeof mode === 'string' &&
        VALID_ALERT_MODES.has(mode as SymbolAlertMode)
      ) {
        symbolAlertModes[instId] = mode as SymbolAlertMode
      }
    }
  }

  const locale: Locale | null =
    obj.locale === 'en' || obj.locale === 'zh' ? obj.locale : null

  return {
    ok: true,
    backup: {
      app: WORKSPACE_BACKUP_APP,
      version: WORKSPACE_BACKUP_VERSION,
      exportedAt:
        typeof obj.exportedAt === 'number' && Number.isFinite(obj.exportedAt)
          ? obj.exportedAt
          : Date.now(),
      watchlist: {
        instIds,
        pinnedInstIds,
        openTime,
        sortBy,
        klineVolume:
          typeof rawWl.klineVolume === 'boolean' ? rawWl.klineVolume : true,
        compactCard:
          typeof rawWl.compactCard === 'boolean' ? rawWl.compactCard : false,
        groups,
        groupOrder,
        defaultGroupCollapsed:
          typeof rawWl.defaultGroupCollapsed === 'boolean'
            ? rawWl.defaultGroupCollapsed
            : false,
        referenceOverrides: Object.fromEntries(
          Object.entries(rawWl.referenceOverrides ?? {}).filter(
            (pair): pair is [string, Override] =>
              instIds.includes(pair[0]) && validOverride(pair[0], pair[1]),
          ),
        ),
        symbolGroup,
      },
      alerts: {
        priceRules,
        symbolAlertModes,
        tapeEnabled:
          typeof rawAlerts.tapeEnabled === 'boolean'
            ? rawAlerts.tapeEnabled
            : true,
        quietWhenPresent:
          typeof rawAlerts.quietWhenPresent === 'boolean'
            ? rawAlerts.quietWhenPresent
            : true,
        highPriorityOnly:
          typeof rawAlerts.highPriorityOnly === 'boolean'
            ? rawAlerts.highPriorityOnly
            : false,
      },
      locale,
    },
  }
}

/**
 * Applies a validated backup atomically across watchlist, alerts, locale, and
 * active OKX WebSocket subscriptions.
 */
export function applyWorkspaceBackup(backup: WorkspaceBackup) {
  const prevInstIds = useWatchlistStore.getState().instIds
  const prevSet = new Set(prevInstIds)
  const nextSet = new Set(backup.watchlist.instIds)

  for (const instId of prevInstIds) {
    if (nextSet.has(instId)) continue
    const indexId = indexInstIdOf(instId)
    const keepIndex = backup.watchlist.instIds.some(
      (other) => indexInstIdOf(other) === indexId,
    )
    void okxTickerActions.remove(instId)
    removeOkxTicker(instId, keepIndex)
    useOkxMarketStore.getState().clearInstId(instId)
  }

  useWatchlistStore.setState({
    instIds: backup.watchlist.instIds,
    pinnedInstIds: backup.watchlist.pinnedInstIds,
    openTime: backup.watchlist.openTime,
    sortBy: backup.watchlist.sortBy,
    boardFilter: 'all',
    klineVolume: backup.watchlist.klineVolume,
    compactCard: backup.watchlist.compactCard,
    groups: backup.watchlist.groups,
    groupOrder: backup.watchlist.groupOrder,
    defaultGroupCollapsed: backup.watchlist.defaultGroupCollapsed,
    referenceOverrides: backup.watchlist.referenceOverrides ?? {},
    symbolGroup: backup.watchlist.symbolGroup,
  })

  useAlertStore.setState({
    priceRules: backup.alerts.priceRules,
    symbolAlertModes: backup.alerts.symbolAlertModes,
    tapeEnabled: backup.alerts.tapeEnabled,
    quietWhenPresent: backup.alerts.quietWhenPresent,
    highPriorityOnly: backup.alerts.highPriorityOnly,
  })

  if (backup.locale) {
    useLocaleStore.getState().setPreference(backup.locale)
  } else {
    useLocaleStore.setState({ preference: null })
  }

  for (const instId of backup.watchlist.instIds) {
    if (!prevSet.has(instId)) {
      void okxTickerActions.add(instId)
    }
  }
}
