import { useEffect } from 'react'

import type { SignalSample } from '../utils/signalAnalytics'
import { startOkxMonitor } from '../store/okxMonitor'
import { trackQuotes } from '../store/observedQuotes'
import {
  type OkxMarketStore,
  useOkxMarketStore,
} from '../store/useOkxMarketStore'
import { groupIdOf, useWatchlistStore } from '../store/useWatchlistStore'
import { useAlertStore } from '../store/useAlertStore'
import { openOkxDetail } from '../store/useOkxDetailStore'
import { readSignalFrame } from '../store/okxSignalInput'
import { boardExcess30d, readBackdropInput } from '../store/okxBackdropInput'
import {
  boardMedianPricePercent,
  subscribeOkxSeriesAny,
} from '../store/okxRealtimeSeries'
import { subscribeOkxLiquidationAny } from '../store/okxRealtimeLiquidation'
import { subscribeOkxBasisAny } from '../store/okxRealtimeBasis'
import { subscribeOkxSpreadAny } from '../store/okxRealtimeSpread'
import { decisionFields } from '../utils/signalDecision'
import {
  markJournalMacroBurst,
  commitLiveAlerts,
} from '../store/signalJournalDb'
import {
  type SignalActivity,
  updateOkxSignalActivities,
} from '../store/okxSignalActivity'
import {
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
  macroBurstThreshold,
  memoryOfFlag,
  resolveSymbolAlertPolicy,
  scoreSignalActivity,
  shouldEmitAlert,
} from '../utils/alertEngine'
import { collectSignals } from '../utils/detectors'
import { type FlagState, flagStateOf } from '../utils/signals'
import { collectBackdrop, type BackdropReading } from '../utils/backdrop'
import { currentMessages } from '../i18n'
import { registerRisk } from '../store/riskJournal'

import useBreakoutRisk, { riskAtTrigger } from './useBreakoutRisk'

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
 * is crossed, subject to the hard per-symbol cooldown. Risk updates are
 * independent of this entry gate.
 *
 * Evaluates incrementally: single-symbol market/basis/spread/liquidation updates
 * only re-run the dirty symbol(s); full-board passes run only when peer medians,
 * benchmark daily stats, or watchlist/group membership change.
 */
export default function useOkxAlerts() {
  useBreakoutRisk()
  useEffect(() => {
    const flagged = new Map<string, boolean>()
    const lastAlert = new Map<string, AlertMemory>()
    const recentEmitted: MacroBurstCandidate[] = []
    const lastBurstNotifiedAt = new Map<'up' | 'down', number>()
    const dirtyInstIds = new Set<string>()
    let allDirty = true
    const startedAt = Date.now()
    const monitor = startOkxMonitor(startedAt, STARTUP_GRACE_MS)
    let passTimer: ReturnType<typeof setTimeout> | undefined

    interface EmittedEntry {
      id: string
      instId: string
      at: number
      flag: FlagState
      backdropReadings: BackdropReading[]
      move: ReturnType<typeof readSignalFrame>['move']
      decision: ReturnType<typeof decisionFields>
      triggerPrice?: number
    }

    let disposed = false
    const evaluate = async () => {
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
            boardPercentByGroup.set(gid, boardMedianPricePercent(peers, now))
            boardExcessByGroup.set(gid, boardExcess30d(peers))
          }
          return {
            boardPercent: boardPercentByGroup.get(gid),
            boardExcess: boardExcessByGroup.get(gid),
          }
        }

        const t = currentMessages()
        const candidates: EmittedEntry[] = []
        const activityUpdates = new Map<string, SignalActivity | null>()

        for (const instId of targets) {
          const gid = groups.length
            ? groupIdOf(instId, groups, symbolGroup)
            : ''
          const { boardPercent, boardExcess } = getGroupPeerStats(gid)
          const { input, move, tickerAt, oiWindow, evidence } = readSignalFrame(
            instId,
            {
              boardPercent,
              now,
            },
          )
          const signals = collectSignals(input, t)
          const backdropInput = readBackdropInput(instId, { boardExcess })
          const backdropReadings = collectBackdrop(backdropInput, t).readings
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

          const livePrice = input.last
          const triggerPrice =
            Number.isFinite(livePrice) && livePrice > 0 ? livePrice : undefined
          candidates.push({
            id: `${instId}-${now}`,
            instId,
            at: now,
            move,
            decision: decisionFields(flag, input, backdropInput, {
              ...evidence(),
              tickerAt,
              oiWindow,
            }),
            flag,
            backdropReadings,
            triggerPrice,
          })
        }

        updateOkxSignalActivities(activityUpdates, watched)

        if (candidates.length) {
          const batch = candidates.map((entry) => {
            const {
              id: alertId,
              instId,
              triggerPrice,
              flag,
              backdropReadings,
            } = entry
            return {
              ...entry,
              sample: triggerPrice
                ? ({
                    ...entry.move,
                    sessionId: monitor.sessionId,
                    burstThreshold: macroBurstThreshold(instIds.length),
                    id: alertId,
                    instId,
                    at: now,
                    headline: flag.headline,
                    tier: flag.tier,
                    regime: flag.regime,
                    direction: flag.direction,
                    families: flag.families,
                    kinds: flag.reasons.map((reason) => reason.kind),
                    backdropKinds: backdropReadings.map(
                      (reading) => reading.kind,
                    ),
                    ...entry.decision,
                    context: backdropReadings.map((reading) => ({
                      kind: reading.kind,
                      label: reading.label,
                      detail: reading.detail,
                    })),
                    triggerPrice,
                    analyticsVersion: 2,
                    source: 'live',
                  } satisfies SignalSample)
                : undefined,
            }
          })
          const emittedBatch = await commitLiveAlerts(batch).catch((error) => {
            console.error('Live alert transaction failed', error)
            for (const { instId } of candidates) flagged.set(instId, false)
            return []
          })
          if (disposed || !emittedBatch.length) return
          for (const { instId, flag } of emittedBatch)
            lastAlert.set(instId, memoryOfFlag(flag, now))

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
              direction: entry.move.marketDirection ?? 'neutral',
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
          }
          if (burstIds.size) void markJournalMacroBurst([...burstIds])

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

            const risk = riskAtTrigger(instId, flag, now)
            if (risk)
              registerRisk({
                id: alertId,
                instId,
                at: now,
                tier: flag.tier,
                risk,
              })
            if (policy.recordAlert) {
              useAlertStore.getState().push({
                risk,
                ...entry.move,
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
              trackQuotes(alertId, instId, now)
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
        void evaluate()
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

    void evaluate()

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

    const unsubscribeMode = onBackgroundModeChange((mode) => {
      if (mode === 'hibernated') {
        if (passTimer) {
          clearTimeout(passTimer)
          passTimer = undefined
        }
        allDirty = true
      } else if (mode === 'active') {
        if (allDirty || dirtyInstIds.size) schedulePass()
      }
    })

    return () => {
      disposed = true
      monitor.stop()
      if (passTimer) clearTimeout(passTimer)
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
