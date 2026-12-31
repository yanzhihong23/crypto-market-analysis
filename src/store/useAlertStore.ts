import { useCallback, useRef, useSyncExternalStore } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import {
  formatDeviation,
  formatSigmas,
  type FlagTier,
  type SignalDirection,
  type SignalRegime,
} from '../utils/signals'
import type { AlertOutcomes, SymbolAlertMode } from '../utils/alertEngine'
import type { BackdropReading } from '../utils/backdrop'
import { currentMessages } from '../i18n'

export type PriceAlertDirection = 'above' | 'below'

/**
 * A user-defined target price level for one OKX perpetual. One-shot by design:
 * once live price crosses it, the rule fires into the shared alert stream and
 * clears itself so oscillation around a level does not spam the log.
 */
export interface PriceAlertRule {
  id: string
  instId: string
  price: number
  direction: PriceAlertDirection
  note?: string
  createdAt: number
}

export interface AlertReason {
  kind: string
  deviation?: number | null
  label: string
  detail: string
}

export interface Alert {
  risk?: import('../utils/breakoutRisk').Risk
  marketDirection?: SignalDirection
  observedMovePct?: number
  observedAt?: number

  id: string
  instId: string
  at: number
  /** The combination in words, e.g. "Move with flow behind it". */
  headline: string
  /**
   * Every reading that was out of range when it fired, with the sentence each
   * wrote for itself. Stored rather than recomputed: the series behind a reading
   * has rolled off long before anyone scrolls back to it, and an entry that
   * changed its mind about what happened would be worse than no entry.
   */
  reasons: AlertReason[]
  /**
   * What had been true of this instrument for weeks when it fired, if anything.
   *
   * The readings above are why the card rang; these are not, and could not be —
   * a state that has held for days cannot be the news. They are what decides
   * whether the news is worth acting on: the same five-minute burst is a
   * different event on a symbol that has been coiled for three days at the top
   * of its month than on one in the middle of nowhere.
   *
   * Captured at the moment of firing and stored with the rest, for the reason
   * the readings are: an entry that changed its mind about the state of the
   * market when it fired would be worse than one carrying no state at all.
   * Optional, because entries written before this existed have none.
   */
  context?: BackdropReading[]
  /** Priority tier when fired (`high` for liquidations, 3-family, major breakouts, or backdrop confluence). */
  tier?: FlagTier
  /** Interpreted trading regime when fired. */
  regime?: SignalRegime | null
  /** Dominant directional lean when fired, used to measure follow-through. */
  direction?: SignalDirection
  /** True when fired alongside a synchronized multi-symbol board burst. */
  macroBurst?: boolean
  /** Live contract price when the alert fired, for +5m/+15m/+1h outcome tracking. */
  triggerPrice?: number
  /** Realized percent returns measured after the alert fired. */
  outcomes?: AlertOutcomes
}

/** Alerts as they were stored before a reading other than the two could fire. */
interface LegacyAlert {
  id: string
  instId: string
  at: number
  ratioDeviation: number
  fundingDeviation: number
}

/**
 * Enough to answer "what happened while I was out" and no more. The list is a
 * log of moments, not a dataset — an unbounded one persisted to localStorage
 * would grow forever for a page nobody scrolls to the bottom of.
 */
const MAX_ALERTS = 50

interface AlertStore {
  alerts: Alert[]
  push: (alert: Alert) => void
  markMacroBurst: (ids: string[]) => void
  recordOutcomes: (updates: Record<string, AlertOutcomes>) => void
  clear: () => void
  priceRules: PriceAlertRule[]
  addPriceRule: (rule: Omit<PriceAlertRule, 'id' | 'createdAt'>) => void
  updatePriceRule: (
    id: string,
    changes: Pick<PriceAlertRule, 'price' | 'direction' | 'note'>,
  ) => void
  removePriceRule: (id: string) => void
  removePriceRulesForInstId: (instId: string) => void
  /** Per-symbol notification overrides (`muted` / `high-only`). Omitted means `default`. */
  symbolAlertModes: Record<string, SymbolAlertMode>
  setSymbolAlertMode: (instId: string, mode: SymbolAlertMode) => void
  removeSymbolAlertMode: (instId: string) => void
  /** When the list was last opened, which is what the badge counts against. */
  seenAt: number
  markSeen: () => void
  /**
   * Whether the strip along the bottom runs at all. On, because it is the only
   * one of these channels that cannot interrupt anything — it says its piece on
   * the page you are already looking at. Off is for the reader who cannot read
   * a board with something moving on it, and it has to be a setting rather than
   * the strip's own dismissal: that one clears the batch in front of you, so
   * without this they would be closing it again every time a card fired.
   */
  tapeEnabled: boolean
  setTapeEnabled: (enabled: boolean) => void
  /**
   * When the tape along the bottom was last waved away, which every entry on it
   * is dated against. Separate from `seenAt` because the two answer different
   * questions: opening the list means you have read it, while dismissing the
   * tape only means you are done being shown it — and a later alert brings the
   * strip back on its own, which is the whole reason this is a timestamp rather
   * than a flag.
   */
  tapeDismissedAt: number
  dismissTape: () => void
  notificationsEnabled: boolean
  setNotificationsEnabled: (enabled: boolean) => void
  soundEnabled: boolean
  setSoundEnabled: (enabled: boolean) => void
  /**
   * Whether the two channels above hold their fire while the window is the one
   * in front. On by default, which is how they behaved before this was a choice:
   * being pinged about a card you are already watching is noise. Off is for a
   * board on a second monitor, where nothing is watching it closely enough for
   * the ring on the card to count as having been told.
   */
  quietWhenPresent: boolean
  setQuietWhenPresent: (quiet: boolean) => void
  /**
   * When enabled, desktop notifications and sound only fire for `high`-tier
   * regimes (liquidations, 3-family convergence, major breakouts, or backdrop
   * confluence); routine alerts still appear on cards, the tape and the log.
   */
  highPriorityOnly: boolean
  setHighPriorityOnly: (enabled: boolean) => void
}

export const useAlertStore = create<AlertStore>()(
  persist(
    (set) => ({
      alerts: [],
      push: (alert: Alert) =>
        set((state) => ({
          alerts: [alert, ...state.alerts].slice(0, MAX_ALERTS),
        })),
      markMacroBurst: (ids: string[]) =>
        set((state) => {
          if (!ids.length) return state
          const target = new Set(ids)
          let changed = false
          const alerts = state.alerts.map((alert) => {
            if (!target.has(alert.id) || alert.macroBurst) return alert
            changed = true
            return { ...alert, macroBurst: true }
          })
          return changed ? { alerts } : state
        }),
      recordOutcomes: (updates: Record<string, AlertOutcomes>) =>
        set((state) => {
          const keys = Object.keys(updates)
          if (!keys.length) return state
          let changed = false
          const alerts = state.alerts.map((alert) => {
            const next = updates[alert.id]
            if (!next) return alert
            changed = true
            return { ...alert, outcomes: { ...next, ...alert.outcomes } }
          })
          return changed ? { alerts } : state
        }),
      clear: () => set({ alerts: [], seenAt: Date.now() }),
      priceRules: [],
      addPriceRule: (rule) =>
        set((state) => ({
          priceRules: [
            {
              ...rule,
              note: rule.note?.trim() || undefined,
              id: `pr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              createdAt: Date.now(),
            },
            ...state.priceRules,
          ],
        })),
      updatePriceRule: (id, changes) =>
        set((state) => ({
          priceRules: state.priceRules.map((rule) =>
            rule.id === id
              ? { ...rule, ...changes, note: changes.note?.trim() || undefined }
              : rule,
          ),
        })),
      removePriceRule: (id) =>
        set((state) => ({
          priceRules: state.priceRules.filter((rule) => rule.id !== id),
        })),
      removePriceRulesForInstId: (instId) =>
        set((state) => {
          if (!state.priceRules.some((rule) => rule.instId === instId)) {
            return state
          }
          return {
            priceRules: state.priceRules.filter(
              (rule) => rule.instId !== instId,
            ),
          }
        }),
      symbolAlertModes: {},
      setSymbolAlertMode: (instId, mode) =>
        set((state) => {
          if (mode === 'default') {
            if (!(instId in state.symbolAlertModes)) return state
            const next = { ...state.symbolAlertModes }
            delete next[instId]
            return { symbolAlertModes: next }
          }
          if (state.symbolAlertModes[instId] === mode) return state
          return {
            symbolAlertModes: { ...state.symbolAlertModes, [instId]: mode },
          }
        }),
      removeSymbolAlertMode: (instId) =>
        set((state) => {
          if (!(instId in state.symbolAlertModes)) return state
          const next = { ...state.symbolAlertModes }
          delete next[instId]
          return { symbolAlertModes: next }
        }),
      seenAt: 0,
      markSeen: () => set({ seenAt: Date.now() }),
      tapeEnabled: true,
      setTapeEnabled: (tapeEnabled: boolean) => set({ tapeEnabled }),
      tapeDismissedAt: 0,
      dismissTape: () => set({ tapeDismissedAt: Date.now() }),
      // Off until asked for. Turning either on is what gets the browser's own
      // permission prompt in front of someone who is expecting it.
      notificationsEnabled: false,
      setNotificationsEnabled: (notificationsEnabled: boolean) =>
        set({ notificationsEnabled }),
      soundEnabled: false,
      setSoundEnabled: (soundEnabled: boolean) => set({ soundEnabled }),
      quietWhenPresent: true,
      setQuietWhenPresent: (quietWhenPresent: boolean) =>
        set({ quietWhenPresent }),
      highPriorityOnly: false,
      setHighPriorityOnly: (highPriorityOnly: boolean) =>
        set({ highPriorityOnly }),
    }),
    {
      name: 'alerts',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      /**
       * Alerts written before the list could hold anything but the positioning
       * pair. Rewritten rather than dropped: the point of the list is to answer
       * what happened while you were out, and clearing it on an upgrade answers
       * it wrongly.
       */
      migrate: (persisted, version) => {
        const state = persisted as Omit<AlertStore, 'alerts'> & {
          alerts: LegacyAlert[]
        }
        if (version >= 1) return persisted as AlertStore

        // Rewritten in the language in force at the upgrade, which is the only
        // one available: the old entries stored two deviations and no words.
        const t = currentMessages()

        return {
          ...state,
          alerts: (state.alerts ?? []).map(
            ({ id, instId, at, ratioDeviation, fundingDeviation }): Alert => ({
              id,
              instId,
              at,
              headline: t.headline.positioning,
              reasons: [
                {
                  kind: 'ratio',
                  deviation: ratioDeviation,
                  label: t.signal.ratio(formatSigmas(ratioDeviation, t)),
                  detail: t.signal.ratioDetail(
                    formatDeviation(ratioDeviation, t),
                  ),
                },
                {
                  kind: 'funding',
                  deviation: fundingDeviation,
                  label: t.signal.funding(formatSigmas(fundingDeviation, t)),
                  detail: t.signal.fundingDetail(
                    formatDeviation(fundingDeviation, t),
                  ),
                },
              ],
            }),
          ),
        }
      },
    },
  ),
)

const EMPTY_PRICE_RULES: PriceAlertRule[] = []

const samePriceRules = (a: PriceAlertRule[], b: PriceAlertRule[]): boolean => {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

/**
 * Per-instrument price-rule subscription that keeps a stable array reference
 * when unrelated symbols add, edit, or trigger rules.
 */
export function usePriceRulesForInstId(instId: string): PriceAlertRule[] {
  const snapshotRef = useRef<PriceAlertRule[]>(EMPTY_PRICE_RULES)

  const subscribe = useCallback(
    (listener: () => void) =>
      useAlertStore.subscribe((state, prevState) => {
        if (state.priceRules === prevState.priceRules) return
        const next = state.priceRules.filter((rule) => rule.instId === instId)
        const resolved = next.length ? next : EMPTY_PRICE_RULES
        if (!samePriceRules(snapshotRef.current, resolved)) {
          snapshotRef.current = resolved
          listener()
        }
      }),
    [instId],
  )

  const getSnapshot = useCallback(() => {
    const next = useAlertStore
      .getState()
      .priceRules.filter((rule) => rule.instId === instId)
    const resolved = next.length ? next : EMPTY_PRICE_RULES
    if (!samePriceRules(snapshotRef.current, resolved)) {
      snapshotRef.current = resolved
    }
    return snapshotRef.current
  }, [instId])

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/** Per-symbol alert override subscription (`default` | `high-only` | `muted`). */
export function useSymbolAlertMode(instId: string): SymbolAlertMode {
  return useAlertStore((state) => state.symbolAlertModes[instId] ?? 'default')
}
