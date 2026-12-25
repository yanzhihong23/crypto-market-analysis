import { useEffect } from 'react'

import {
  type OkxMarketStore,
  useOkxMarketStore,
} from '../store/useOkxMarketStore'
import { groupIdOf, useWatchlistStore } from '../store/useWatchlistStore'
import { useAlertStore } from '../store/useAlertStore'
import { openOkxDetail } from '../store/useOkxDetailStore'
import { readSignalInput } from '../store/okxSignalInput'
import { boardExcess30d, readBackdrop } from '../store/okxBackdropInput'
import {
  boardMedianPricePercent,
  subscribeOkxSeriesAny,
} from '../store/okxRealtimeSeries'
import { subscribeOkxLiquidationAny } from '../store/okxRealtimeLiquidation'
import { subscribeOkxBasisAny } from '../store/okxRealtimeBasis'
import { subscribeOkxSpreadAny } from '../store/okxRealtimeSpread'
import { getOkxLatestTicker } from '../store/okxRealtimeTicker'
import {
  markJournalMacroBurst,
  putJournalSample,
} from '../store/signalJournalDb'
import {
  type SignalActivity,
  updateOkxSignalActivities,
} from '../store/okxSignalActivity'
import {
  type BackgroundMode,
  getBackgroundMode,
  onBackgroundModeChange,
} from '../store/backgroundMode'
import { beep, isAway, showNotification } from '../utils/alarm'
import {
  AlertMemory,
  DEFAULT_COOLDOWN_MS,
  MACRO_BURST_WINDOW_MS,
  type MacroBurstCandidate,
  detectMacroBurstIds,
  evaluateAlertOutcomes,
  memoryOfFlag,
  resolveSymbolAlertPolicy,
  scoreSignalActivity,
  shouldEmitAlert,
} from '../utils/alertEngine'
import { collectSignals } from '../utils/detectors'
import { type FlagState, flagStateOf } from '../utils/signals'
import type { BackdropReading } from '../utils/backdrop'
import { currentMessages } from '../i18n'

/**
 * Nothing fires in the first minute. The readings a flag is built from are
 * fetched per instrument on a loop, so a cold start walks the whole watchlist
 * from nothing to its real state — without this, opening the page on an empty
 * cache would announce everything that was already true.
 */
const STARTUP_GRACE_MS = 1000 * 60

/**
 * Feeds write in bursts — the candle poll walks the whole watchlist, and the
 * realtime buffers republish several instruments at once — so collapsing a
 * burst into one pass saves redundant work at negligible latency.
 */
const PASS_DEBOUNCE_MS = 500

/** How often realized +5m/+15m/+1h outcomes are checked for recent alerts. */
const OUTCOME_TICK_MS = 1000 * 30
const LIGHT_OUTCOME_TICK_MS = 1000 * 60

/** How many readings a notification body carries before it stops being one line. */
const MAX_NOTIFIED_REASONS = 3

/** Per-instrument market records whose updates only affect that instrument. */
const LOCAL_MARKET_FIELDS: ReadonlyArray<keyof OkxMarketStore> = [
  'klineData',
  'ratio',
  'takerFlow',
  'divergence',
  'fundingRate',
  'fundingBaseline',
  'fundingShiftBaseline',
  'fundingPrev',
  'fundingCarry',
  'momentumBaseline',
  'coil',
  'betaBaseline',
  'oiChangeBaseline',
  'dailyOiPercentile',
]

/**
 * Watches the same bar the card's ring is drawn from and reports the moment it
 * is crossed — or when an already-ringing symbol escalates into a higher tier,
 * adds a third family, flips direction, or hits a liquidation/major breakout.
 *
 * Evaluates incrementally: single-symbol market/basis/spread/liquidation updates
 * only re-run the dirty symbol(s); full-board passes run only when peer medians,
 * benchmark daily stats, or watchlist/group membership change.
 */
export default function useOkxAlerts() {
  useEffect(() => {
    const flagged = new Map<string, boolean>()
    const lastAlert = new Map<string, AlertMemory>()
    const recentEmitted: MacroBurstCandidate[] = []
    const lastBurstNotifiedAt = new Map<'up' | 'down', number>()
    const dirtyInstIds = new Set<string>()
    let allDirty = true
    const startedAt = Date.now()
    let passTimer: ReturnType<typeof setTimeout> | undefined

    interface EmittedEntry {
      id: string
      instId: string
      at: number
      flag: FlagState
      backdropReadings: BackdropReading[]
      triggerPrice?: number
    }

    const evaluate = () => {
      const { instIds, groups, symbolGroup } = useWatchlistStore.getState()
      const watched = new Set(instIds)

      let targets: string[]
      if (allDirty) {
        targets = instIds
      } else {
        targets = []
        for (const instId of dirtyInstIds) {
          if (watched.has(instId)) targets.push(instId)
        }
      }
      allDirty = false
      dirtyInstIds.clear()

      if (targets.length) {
        const now = Date.now()
        const peersByGroup = new Map<string, string[]>()
        for (const instId of instIds) {
          const gid = groups.length
            ? groupIdOf(instId, groups, symbolGroup)
            : ''
          const bucket = peersByGroup.get(gid)
          if (bucket) bucket.push(instId)
          else peersByGroup.set(gid, [instId])
        }

        const boardPercentByGroup = new Map<string, number | null>()
        const boardExcessByGroup = new Map<string, number | null>()
        const getGroupPeerStats = (gid: string) => {
          if (!boardPercentByGroup.has(gid)) {
            const peers = peersByGroup.get(gid) ?? []
            boardPercentByGroup.set(gid, boardMedianPricePercent(peers))
            boardExcessByGroup.set(gid, boardExcess30d(peers))
          }
          return {
            boardPercent: boardPercentByGroup.get(gid),
            boardExcess: boardExcessByGroup.get(gid),
          }
        }

        const t = currentMessages()
        const emittedBatch: EmittedEntry[] = []
        const activityUpdates = new Map<string, SignalActivity | null>()

        for (const instId of targets) {
          const gid = groups.length
            ? groupIdOf(instId, groups, symbolGroup)
            : ''
          const { boardPercent, boardExcess } = getGroupPeerStats(gid)
          const signals = collectSignals(
            readSignalInput(instId, { boardPercent, now }),
            t,
          )
          const backdropReadings = readBackdrop(instId, t, {
            boardExcess,
          }).readings
          const flag = flagStateOf(signals, t, backdropReadings)
          const isNow = flag !== null

          activityUpdates.set(
            instId,
            signals.length || flag
              ? {
                  score: scoreSignalActivity(signals, flag),
                  flagged: isNow,
                  high: flag?.tier === 'high',
                  count: signals.length,
                }
              : null,
          )

          const known = flagged.has(instId)
          const was = flagged.get(instId) ?? false
          flagged.set(instId, isNow)

          if (!known || !flag) continue
          if (now - startedAt < STARTUP_GRACE_MS) continue

          const previous = lastAlert.get(instId)
          if (
            !shouldEmitAlert(previous, flag, now, {
              wasFlagged: was,
              cooldownMs: DEFAULT_COOLDOWN_MS,
            })
          ) {
            continue
          }

          lastAlert.set(instId, memoryOfFlag(flag, now))

          const livePrice = Number(getOkxLatestTicker(instId)?.last)
          const triggerPrice =
            Number.isFinite(livePrice) && livePrice > 0 ? livePrice : undefined
          emittedBatch.push({
            id: `${instId}-${now}`,
            instId,
            at: now,
            flag,
            backdropReadings,
            triggerPrice,
          })
        }

        updateOkxSignalActivities(activityUpdates, watched)

        if (emittedBatch.length) {
          // Prune expired entries from the rolling macro-burst buffer.
          const burstCutoff = now - MACRO_BURST_WINDOW_MS
          while (recentEmitted.length && recentEmitted[0].at < burstCutoff) {
            recentEmitted.shift()
          }

          const priorIds = new Set(recentEmitted.map((item) => item.id))
          const batchCandidates: MacroBurstCandidate[] = emittedBatch.map(
            (entry) => ({
              id: entry.id,
              instId: entry.instId,
              at: entry.at,
              direction: entry.flag.direction,
              tier: entry.flag.tier,
            }),
          )

          const { burstIds, groups: burstGroups } = detectMacroBurstIds(
            [...recentEmitted, ...batchCandidates],
            now,
            instIds.length,
          )

          // Retroactively tag earlier peers that initiated this macro burst.
          const retroBurstIds = [...burstIds].filter((id) => priorIds.has(id))
          if (retroBurstIds.length) {
            useAlertStore.getState().markMacroBurst(retroBurstIds)
            void markJournalMacroBurst(retroBurstIds)
          }

          for (const candidate of batchCandidates) {
            recentEmitted.push(candidate)
          }

          const {
            notificationsEnabled,
            soundEnabled,
            quietWhenPresent,
            highPriorityOnly,
            symbolAlertModes,
          } = useAlertStore.getState()
          const canAlertUser = !quietWhenPresent || isAway()
          let shouldBeep = false

          for (const entry of emittedBatch) {
            const {
              id: alertId,
              instId,
              flag,
              backdropReadings,
              triggerPrice,
            } = entry
            const isMacroBurst = burstIds.has(alertId)
            const policy = resolveSymbolAlertPolicy(
              symbolAlertModes[instId],
              flag.tier,
              highPriorityOnly,
            )

            if (policy.recordAlert) {
              useAlertStore.getState().push({
                id: alertId,
                instId,
                at: now,
                headline: flag.headline,
                reasons: flag.reasons,
                context: backdropReadings,
                tier: flag.tier,
                regime: flag.regime,
                direction: flag.direction,
                macroBurst: isMacroBurst || undefined,
                triggerPrice,
              })
            }

            if (triggerPrice) {
              void putJournalSample({
                id: alertId,
                instId,
                at: now,
                headline: flag.headline,
                tier: flag.tier,
                regime: flag.regime,
                direction: flag.direction,
                macroBurst: isMacroBurst || undefined,
                families: flag.families,
                kinds: flag.reasons.map((reason) => reason.kind),
                backdropKinds: backdropReadings.map((reading) => reading.kind),
                reasons: flag.reasons.map((reason) => ({
                  kind: reason.kind,
                  label: reason.label,
                  detail: reason.detail,
                  deviation: reason.deviation,
                })),
                context: backdropReadings.map((reading) => ({
                  kind: reading.kind,
                  label: reading.label,
                  detail: reading.detail,
                })),
                triggerPrice,
                source: 'live',
              })
            }

            if (isMacroBurst) continue
            if (!policy.notifyUser) continue
            if (!canAlertUser) continue

            if (notificationsEnabled) {
              showNotification(
                `${instId.split('-')[0]} — ${flag.headline}`,
                flag.reasons
                  .slice(0, MAX_NOTIFIED_REASONS)
                  .map((reason) => reason.detail)
                  .join(' · '),
                instId,
                () => openOkxDetail(instId),
              )
            }
            if (soundEnabled) shouldBeep = true
          }

          // Emit at most one aggregated notification per burst direction per window.
          if (canAlertUser && burstGroups.size) {
            for (const [dir, members] of burstGroups) {
              const lastSent = lastBurstNotifiedAt.get(dir) ?? 0
              if (now - lastSent < MACRO_BURST_WINDOW_MS) continue
              const eligibleMembers = members.filter(
                (member) =>
                  resolveSymbolAlertPolicy(
                    symbolAlertModes[member.instId],
                    member.tier,
                    highPriorityOnly,
                  ).notifyUser,
              )
              if (!eligibleMembers.length) continue

              lastBurstNotifiedAt.set(dir, now)
              const uniqueSymbols: string[] = []
              const seen = new Set<string>()
              let leadInstId = eligibleMembers[0].instId
              for (const member of members) {
                if (
                  member.tier === 'high' &&
                  symbolAlertModes[member.instId] !== 'muted'
                ) {
                  leadInstId = member.instId
                }
                const sym = member.instId.split('-')[0]
                if (!seen.has(sym)) {
                  seen.add(sym)
                  uniqueSymbols.push(sym)
                }
              }

              if (notificationsEnabled) {
                const shown = uniqueSymbols.slice(0, 4)
                const extra = Math.max(0, uniqueSymbols.length - shown.length)
                showNotification(
                  t.alerts.macroBurstNotificationTitle(
                    uniqueSymbols.length,
                    dir === 'up',
                  ),
                  t.alerts.macroBurstNotificationBody(shown, extra),
                  `macro-burst-${dir}`,
                  () => openOkxDetail(leadInstId),
                )
              }
              if (soundEnabled) shouldBeep = true
            }
          }

          if (shouldBeep) beep()
        }
      }

      // Drop memory for symbols removed from the board.
      for (const instId of flagged.keys()) {
        if (!watched.has(instId)) {
          flagged.delete(instId)
          lastAlert.delete(instId)
        }
      }
    }

    const schedulePass = () => {
      if (getBackgroundMode() === 'hibernated') {
        allDirty = true
        return
      }
      if (passTimer) return
      passTimer = setTimeout(() => {
        passTimer = undefined
        if (getBackgroundMode() === 'hibernated') {
          allDirty = true
          return
        }
        evaluate()
      }, PASS_DEBOUNCE_MS)
    }

    const markAllDirty = () => {
      allDirty = true
      schedulePass()
    }

    const markInstIdsDirty = (ids: readonly string[]) => {
      if (!ids.length) return
      for (const id of ids) dirtyInstIds.add(id)
      schedulePass()
    }

    evaluate()

    const unsubscribeMarket = useOkxMarketStore.subscribe((next, prev) => {
      // Benchmark and dailyStats move peer-group `boardExcess30d`.
      if (
        next.benchmarkDaily !== prev.benchmarkDaily ||
        next.dailyStats !== prev.dailyStats
      ) {
        markAllDirty()
        return
      }

      let found = false
      for (const field of LOCAL_MARKET_FIELDS) {
        const nextRec = next[field] as Record<string, unknown>
        const prevRec = prev[field] as Record<string, unknown>
        if (nextRec === prevRec) continue
        for (const key of Object.keys(nextRec)) {
          if (!Object.is(nextRec[key], prevRec[key])) {
            dirtyInstIds.add(key)
            found = true
          }
        }
      }
      if (found) schedulePass()
    })

    const unsubscribeWatchlist = useWatchlistStore.subscribe((next, prev) => {
      if (
        next.instIds !== prev.instIds ||
        next.groups !== prev.groups ||
        next.symbolGroup !== prev.symbolGroup
      ) {
        markAllDirty()
      }
    })

    // Series updates can shift `boardMedianPricePercent` across the group.
    const unsubscribeSeries = subscribeOkxSeriesAny(markAllDirty)
    const unsubscribeLiquidation = subscribeOkxLiquidationAny(markInstIdsDirty)
    const unsubscribeBasis = subscribeOkxBasisAny(markInstIdsDirty)
    const unsubscribeSpread = subscribeOkxSpreadAny(markInstIdsDirty)

    let outcomeInterval: ReturnType<typeof setInterval> | null = null

    const runOutcomes = () => {
      const store = useAlertStore.getState()
      const updates = evaluateAlertOutcomes(
        store.alerts,
        (instId) => Number(getOkxLatestTicker(instId)?.last),
        Date.now(),
      )
      if (Object.keys(updates).length) {
        store.recordOutcomes(updates)
      }
    }

    const syncOutcomeTimer = (mode: BackgroundMode) => {
      if (outcomeInterval) {
        clearInterval(outcomeInterval)
        outcomeInterval = null
      }
      if (mode === 'hibernated') return
      const cadence = mode === 'light' ? LIGHT_OUTCOME_TICK_MS : OUTCOME_TICK_MS
      outcomeInterval = setInterval(runOutcomes, cadence)
    }

    syncOutcomeTimer(getBackgroundMode())

    const unsubscribeMode = onBackgroundModeChange((mode) => {
      syncOutcomeTimer(mode)
      if (mode === 'hibernated') {
        if (passTimer) {
          clearTimeout(passTimer)
          passTimer = undefined
        }
        allDirty = true
      } else if (mode === 'active') {
        runOutcomes()
        if (allDirty || dirtyInstIds.size) schedulePass()
      }
    })

    return () => {
      if (passTimer) clearTimeout(passTimer)
      if (outcomeInterval) clearInterval(outcomeInterval)
      unsubscribeMode()
      unsubscribeMarket()
      unsubscribeWatchlist()
      unsubscribeSeries()
      unsubscribeLiquidation()
      unsubscribeBasis()
      unsubscribeSpread()
    }
  }, [])
}
