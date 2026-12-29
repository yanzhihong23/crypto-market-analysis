import { useEffect } from 'react'

import { fetchOkxHistoryKlines, fetchOkxKlines } from '../apis'
import {
  getBackgroundMode,
  onBackgroundModeChange,
} from '../store/backgroundMode'
import {
  getAllJournalSamples,
  getJournalSamplesSince,
  subscribeJournal,
  updateJournalOutcomes,
} from '../store/signalJournalDb'
import { useAlertStore } from '../store/useAlertStore'
import { OkxKline, Period } from '../types/okx'
import type { AlertOutcomes } from '../utils/alertEngine'
import {
  ALL_HORIZONS,
  HORIZON_MS,
  computeOutcomesFromKlines,
  type HorizonOutcomes,
  type SignalSample,
} from '../utils/signalAnalytics'

const BAR_5M_MS = 5 * 60 * 1000
const BACKFILL_INTERVAL_MS = 1000 * 60 * 5
const FIRST_RUN_DELAY_MS = 1000 * 12
const RECENT_CANDLE_WINDOW_MS = 23 * 60 * 60 * 1000
const MAX_BACKFILL_PAGES = 3

function needsBackfill(sample: SignalSample, now: number) {
  if (!(sample.triggerPrice > 0)) return false
  return ALL_HORIZONS.some(
    (horizon) =>
      sample.outcomes?.[horizon] === undefined &&
      now >= sample.at + HORIZON_MS[horizon] + BAR_5M_MS,
  )
}

async function fetchCandlesForRange(
  instId: string,
  minAt: number,
  maxEndTs: number,
  now: number,
): Promise<OkxKline[]> {
  if (now - minAt <= RECENT_CANDLE_WINDOW_MS) {
    const recent = await fetchOkxKlines({
      instId,
      period: Period.MINUTE_5,
      limit: 300,
    })
    return Array.isArray(recent) ? recent : []
  }

  const rows: OkxKline[] = []
  let after: string | undefined = String(
    Math.min(now, maxEndTs + 2 * BAR_5M_MS),
  )
  for (let page = 0; page < MAX_BACKFILL_PAGES; page++) {
    const batch = await fetchOkxHistoryKlines({
      instId,
      period: Period.MINUTE_5,
      limit: 300,
      after,
    })
    if (!Array.isArray(batch) || !batch.length) break
    rows.push(...batch)
    const oldest = Number(batch[batch.length - 1][0])
    if (oldest <= minAt || batch.length < 100) break
    after = String(oldest)
  }
  return rows
}

function incompleteBoundsOf(
  samples: SignalSample[],
  journalUpdates?: Record<string, HorizonOutcomes>,
): { nextMatureAt: number; earliestIncompleteAt: number } {
  let nextMatureAt = Infinity
  let earliestIncompleteAt = Infinity
  for (const sample of samples) {
    if (!(sample.triggerPrice > 0)) continue
    const outcomes = journalUpdates?.[sample.id]
      ? { ...sample.outcomes, ...journalUpdates[sample.id] }
      : sample.outcomes
    let hasMissing = false
    for (const horizon of ALL_HORIZONS) {
      if (outcomes?.[horizon] !== undefined) continue
      hasMissing = true
      const matureAt = sample.at + HORIZON_MS[horizon] + BAR_5M_MS
      if (matureAt < nextMatureAt) nextMatureAt = matureAt
    }
    if (hasMissing && sample.at < earliestIncompleteAt) {
      earliestIncompleteAt = sample.at
    }
  }
  return { nextMatureAt, earliestIncompleteAt }
}

/**
 * Fetches closed 5m OKX candles for any journal samples with matured but
 * missing +5m/+15m/+1h/+4h outcomes (including windows missed while the tab
 * was closed), computing exact close returns plus MFE and MAE.
 */
export async function backfillJournalOutcomes(
  now = Date.now(),
): Promise<number> {
  const result = await backfillJournalWithSchedule(now, 0)
  return result.updated
}

async function backfillJournalWithSchedule(
  now = Date.now(),
  since = 0,
): Promise<{
  updated: number
  nextMatureAt: number
  earliestIncompleteAt: number
}> {
  if (since === Infinity) {
    return {
      updated: 0,
      nextMatureAt: Infinity,
      earliestIncompleteAt: Infinity,
    }
  }

  const samples =
    since > 0
      ? await getJournalSamplesSince(since)
      : await getAllJournalSamples()
  const pending = samples.filter((sample) => needsBackfill(sample, now))
  if (!pending.length) {
    return { updated: 0, ...incompleteBoundsOf(samples) }
  }

  const byInst = new Map<string, SignalSample[]>()
  for (const sample of pending) {
    const bucket = byInst.get(sample.instId)
    if (bucket) bucket.push(sample)
    else byInst.set(sample.instId, [sample])
  }

  const journalUpdates: Record<string, HorizonOutcomes> = {}
  const alertUpdates: Record<string, AlertOutcomes> = {}

  for (const [instId, items] of byInst) {
    let minAt = Infinity
    let maxEndTs = 0
    for (const item of items) {
      if (item.at < minAt) minAt = item.at
      const itemEnd = item.at + HORIZON_MS.h4
      if (itemEnd > maxEndTs) maxEndTs = itemEnd
    }

    try {
      const klines = await fetchCandlesForRange(instId, minAt, maxEndTs, now)
      if (!klines.length) continue

      for (const sample of items) {
        const computed = computeOutcomesFromKlines(sample, klines, now)
        const changed = ALL_HORIZONS.some(
          (horizon) =>
            computed[horizon] !== undefined &&
            sample.outcomes?.[horizon] === undefined,
        )
        if (!changed) continue

        journalUpdates[sample.id] = computed
        alertUpdates[sample.id] = {
          ...(computed.m5 ? { m5: computed.m5.ret } : {}),
          ...(computed.m15 ? { m15: computed.m15.ret } : {}),
          ...(computed.h1 ? { h1: computed.h1.ret } : {}),
        }
      }
    } catch (error) {
      console.error(`Failed to backfill outcomes for ${instId}:`, error)
    }
  }

  const updatedCount = await updateJournalOutcomes(journalUpdates)
  if (Object.keys(alertUpdates).length) {
    useAlertStore.getState().recordOutcomes(alertUpdates)
  }

  // Recompute the next maturity and earliest-incomplete bounds in-memory from
  // what we just updated so subsequent runs only range-scan recent IDB records
  // and quiet periods avoid IndexedDB reads altogether.
  return {
    updated: updatedCount,
    ...incompleteBoundsOf(samples, journalUpdates),
  }
}

/**
 * Periodically backfills realized K-line outcomes + MFE/MAE for persisted
 * IndexedDB signal samples so closing or reloading the tab never creates gaps.
 */
export default function useOkxJournalBackfill() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let cancelled = false
    /** Earliest timestamp at which any incomplete sample matures, or 0 if unknown. */
    let nextMatureAt = 0
    /** Earliest `sample.at` with any missing horizon, or 0 until the initial scan. */
    let earliestIncompleteAt = 0
    let putGeneration = 0
    let pendingPutMinAt = Infinity

    const clearTimer = () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    }

    const schedule = (delayMs: number) => {
      if (cancelled || getBackgroundMode() !== 'active') return
      clearTimer()
      timer = setTimeout(() => {
        timer = null
        void run()
      }, delayMs)
    }

    const run = async () => {
      if (cancelled || getBackgroundMode() !== 'active') return
      if (nextMatureAt > Date.now()) {
        if (Number.isFinite(nextMatureAt)) {
          schedule(Math.max(BACKFILL_INTERVAL_MS, nextMatureAt - Date.now()))
        }
        return
      }

      const gen = putGeneration
      const scanSince = earliestIncompleteAt
      pendingPutMinAt = Infinity

      try {
        const result = await backfillJournalWithSchedule(Date.now(), scanSince)
        if (putGeneration === gen) {
          nextMatureAt = result.nextMatureAt
          earliestIncompleteAt = result.earliestIncompleteAt
        } else {
          earliestIncompleteAt = Math.min(
            result.earliestIncompleteAt,
            pendingPutMinAt,
          )
          nextMatureAt = Math.min(
            result.nextMatureAt,
            pendingPutMinAt + HORIZON_MS.m5 + BAR_5M_MS,
          )
        }
      } catch (error) {
        console.error('Failed to backfill journal outcomes:', error)
        nextMatureAt = 0
        earliestIncompleteAt = 0
      } finally {
        if (
          !cancelled &&
          getBackgroundMode() === 'active' &&
          Number.isFinite(nextMatureAt)
        ) {
          const waitMs = Math.max(
            BACKFILL_INTERVAL_MS,
            nextMatureAt - Date.now(),
          )
          schedule(waitMs)
        }
      }
    }

    const unsubscribeJournal = subscribeJournal((event) => {
      if (event.kind === 'clear') {
        if (!event.source) {
          putGeneration++
          pendingPutMinAt = Infinity
          earliestIncompleteAt = Infinity
          nextMatureAt = Infinity
          clearTimer()
        }
        return
      }

      if (event.kind !== 'put') return

      putGeneration++
      if (event.minAt < pendingPutMinAt) pendingPutMinAt = event.minAt
      if (event.minAt < earliestIncompleteAt) {
        earliestIncompleteAt = event.minAt
      }

      // A newly recorded or imported sample matures at `minAt + 5m (+ 5m buffer)`.
      // Only re-arm if active and either completely idle or scheduled further out.
      const soonest = event.minAt + HORIZON_MS.m5 + BAR_5M_MS
      if (soonest < nextMatureAt || !Number.isFinite(nextMatureAt)) {
        nextMatureAt = soonest
        if (getBackgroundMode() === 'active') {
          schedule(Math.max(BACKFILL_INTERVAL_MS, soonest - Date.now()))
        }
      }
    })

    // Historical outcome backfill is only read on `/signals`; pausing it while
    // hidden/occluded avoids IndexedDB IPC and extra candle fetches in Safari.
    const unsubscribeMode = onBackgroundModeChange((mode) => {
      if (mode !== 'active') {
        clearTimer()
        return
      }
      if (!Number.isFinite(nextMatureAt)) return
      const delay = Math.max(0, nextMatureAt - Date.now())
      schedule(delay)
    })

    if (getBackgroundMode() === 'active') {
      schedule(FIRST_RUN_DELAY_MS)
    }

    return () => {
      cancelled = true
      unsubscribeJournal()
      unsubscribeMode()
      clearTimer()
    }
  }, [])
}
