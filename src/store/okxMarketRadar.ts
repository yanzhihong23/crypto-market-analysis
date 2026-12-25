/**
 * Lightweight, timer-free exchange-wide 5-minute liquidation ledger backing
 * the un-watched Market Radar.
 *
 * The OKX `liquidation-orders` channel already streams every swap contract on
 * the exchange. Rather than discarding un-watched rows outright — or spawning
 * per-symbol expiry timers across hundreds of contracts — this store keeps a
 * bounded in-memory buffer that prunes lazily on read and notifies UI
 * listeners only while the radar is mounted.
 */

import { LIQUIDATION_WINDOW_MS } from './okxRealtimeLiquidation'

export interface MarketLiquidationEvent {
  ts: number
  /** Contracts liquidated, in the same unit as `OkxOpenInterest.oi`. */
  sz: number
  long: boolean
}

export interface MarketLiquidationSummary {
  long: number
  short: number
  total: number
  lastAt: number
}

const MAX_TRACKED_SYMBOLS = 160
const NOTIFY_THROTTLE_MS = 3000

const eventsByInstId = new Map<string, MarketLiquidationEvent[]>()
const listeners = new Set<() => void>()
let notifyTimer: ReturnType<typeof setTimeout> | undefined

const scheduleNotify = () => {
  if (!listeners.size || notifyTimer) return
  notifyTimer = setTimeout(() => {
    notifyTimer = undefined
    listeners.forEach((listener) => listener())
  }, NOTIFY_THROTTLE_MS)
}

const pruneBuffer = (buffer: MarketLiquidationEvent[], cutoff: number) => {
  let drop = 0
  while (drop < buffer.length && buffer[drop].ts < cutoff) drop++
  if (drop > 0) buffer.splice(0, drop)
}

const evictIfNeeded = (cutoff: number) => {
  if (eventsByInstId.size <= MAX_TRACKED_SYMBOLS) return
  for (const [instId, buffer] of eventsByInstId) {
    pruneBuffer(buffer, cutoff)
    if (!buffer.length) eventsByInstId.delete(instId)
  }
  while (eventsByInstId.size > MAX_TRACKED_SYMBOLS) {
    const oldestKey = eventsByInstId.keys().next().value
    if (oldestKey === undefined) break
    eventsByInstId.delete(oldestKey)
  }
}

export function recordMarketLiquidations(
  instId: string,
  details: readonly MarketLiquidationEvent[],
  now = Date.now(),
) {
  const cutoff = now - LIQUIDATION_WINDOW_MS
  let buffer = eventsByInstId.get(instId)
  let added = false

  for (const detail of details) {
    if (!(detail.sz > 0) || !Number.isFinite(detail.ts) || detail.ts < cutoff) {
      continue
    }
    if (!buffer) {
      buffer = []
      eventsByInstId.set(instId, buffer)
    }
    let at = buffer.length
    while (at > 0 && buffer[at - 1].ts > detail.ts) at--
    buffer.splice(at, 0, detail)
    added = true
  }

  if (!added || !buffer) return

  pruneBuffer(buffer, cutoff)
  // Refresh Map insertion order so eviction drops the least recently active symbols.
  eventsByInstId.delete(instId)
  if (buffer.length) {
    eventsByInstId.set(instId, buffer)
    evictIfNeeded(cutoff)
  }

  scheduleNotify()
}

export function getMarketLiquidationSnapshot(
  now = Date.now(),
): Map<string, MarketLiquidationSummary> {
  const cutoff = now - LIQUIDATION_WINDOW_MS
  const result = new Map<string, MarketLiquidationSummary>()

  for (const [instId, buffer] of eventsByInstId) {
    pruneBuffer(buffer, cutoff)
    if (!buffer.length) {
      eventsByInstId.delete(instId)
      continue
    }
    let long = 0
    let short = 0
    let lastAt = 0
    for (const event of buffer) {
      if (event.long) long += event.sz
      else short += event.sz
      if (event.ts > lastAt) lastAt = event.ts
    }
    const total = long + short
    if (total > 0) {
      result.set(instId, { long, short, total, lastAt })
    }
  }

  return result
}

export function subscribeMarketRadar(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (!listeners.size && notifyTimer) {
      clearTimeout(notifyTimer)
      notifyTimer = undefined
    }
  }
}

export function clearMarketLiquidations() {
  eventsByInstId.clear()
  if (notifyTimer) {
    clearTimeout(notifyTimer)
    notifyTimer = undefined
  }
}
