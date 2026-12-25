import { useCallback, useRef, useSyncExternalStore } from 'react'

import { scheduleUiFlush } from './uiFrameScheduler'

export interface SignalActivity {
  /** Sort score: high-tier ring >= 300, standard ring >= 200, single signals < 200. */
  score: number
  flagged: boolean
  high: boolean
  count: number
}

export interface SignalActivitySummary {
  flaggedCount: number
  activeCount: number
}

const EMPTY_SUMMARY: SignalActivitySummary = { flaggedCount: 0, activeCount: 0 }

type Listener = () => void

const activities = new Map<string, SignalActivity>()
const listeners = new Set<Listener>()
let revision = 0

const flushListeners = () => {
  listeners.forEach((listener) => listener())
}

const sameActivity = (
  a: SignalActivity | undefined,
  b: SignalActivity | undefined,
) => {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.flagged === b.flagged &&
    a.high === b.high &&
    a.count === b.count &&
    a.score === b.score
  )
}

/**
 * Updates live per-symbol signal activity from the debounced `useOkxAlerts`
 * pass. Emits at most one frame-gated notification only when a symbol's
 * activity actually changes.
 */
export function updateOkxSignalActivities(
  updates: ReadonlyMap<string, SignalActivity | null>,
  watched?: ReadonlySet<string>,
) {
  let changed = false

  for (const [instId, next] of updates) {
    const prev = activities.get(instId)
    if (!next || next.count === 0) {
      if (prev !== undefined) {
        activities.delete(instId)
        changed = true
      }
    } else if (!sameActivity(prev, next)) {
      activities.set(instId, next)
      changed = true
    }
  }

  if (watched) {
    for (const instId of activities.keys()) {
      if (!watched.has(instId)) {
        activities.delete(instId)
        changed = true
      }
    }
  }

  if (changed) {
    revision += 1
    if (listeners.size) scheduleUiFlush(flushListeners)
  }
}

export function getOkxSignalActivity(
  instId: string,
): SignalActivity | undefined {
  return activities.get(instId)
}

export function getOkxSignalScore(instId: string): number {
  return activities.get(instId)?.score ?? 0
}

export function clearOkxSignalActivities() {
  if (!activities.size) return
  activities.clear()
  revision += 1
  if (listeners.size) scheduleUiFlush(flushListeners)
}

const subscribe = (listener: Listener) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * Subscribes only when `enabled` is true (e.g. when sorting by signals or
 * filtering to active cards) so default board views pay zero signal-sort
 * re-renders.
 */
export function useOkxSignalActivityRevision(enabled: boolean): number {
  const sub = useCallback(
    (listener: Listener) => (enabled ? subscribe(listener) : () => {}),
    [enabled],
  )
  const getSnapshot = useCallback(() => (enabled ? revision : 0), [enabled])
  return useSyncExternalStore(sub, getSnapshot, getSnapshot)
}

/** Counts currently ringing / signal-active symbols across the watchlist. */
export function useOkxSignalActivitySummary(
  instIds: readonly string[],
): SignalActivitySummary {
  const snapshotRef = useRef<SignalActivitySummary>(EMPTY_SUMMARY)

  const getSnapshot = useCallback(() => {
    let flaggedCount = 0
    let activeCount = 0
    for (const instId of instIds) {
      const entry = activities.get(instId)
      if (!entry || entry.count === 0) continue
      activeCount += 1
      if (entry.flagged) flaggedCount += 1
    }
    const prev = snapshotRef.current
    if (
      prev.flaggedCount === flaggedCount &&
      prev.activeCount === activeCount
    ) {
      return prev
    }
    const next = { flaggedCount, activeCount }
    snapshotRef.current = next
    return next
  }, [instIds])

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
