import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { type OkxInstrument, type OkxKline, OpenTime } from '../types/okx'
import {
  type BetaBaseline,
  type Coil,
  type DailyStats,
  isDailyStats,
} from '../utils/klineStats'
import type { PollEvidence } from '../utils/signalDecision'
import type { Baseline } from '../utils/signals'

import { coalescedLocalStorage } from './coalescedStorage'

export interface OkxMarketStore {
  instruments: OkxInstrument[]
  setInstruments: (instruments: OkxInstrument[]) => void
  /** Drops every per-instrument market record when a symbol leaves the board. */
  clearInstId: (instId: string) => void
  klineData: Record<string, OkxKline[]>
  volCcyQuote: Record<string, string>
  setKlines: (
    instId: string,
    klineData: OkxKline[],
    volCcyQuote: string,
  ) => void
  /** Batches session quote-volume recomputations (e.g. on `openTime` switch). */
  setVolCcyQuotes: (updates: Record<string, string>) => void
  ratio: Record<
    string,
    {
      value: string
      deviation: number | null
      updatedAt: number
    } & PollEvidence
  >
  setRatio: (
    instId: string,
    ratio: string,
    deviation: number | null,
    evidence?: PollEvidence,
  ) => void
  takerFlow: Record<
    string,
    {
      imbalance: number
      deviation: number | null
      updatedAt: number
    } & PollEvidence
  >
  setTakerFlow: (
    instId: string,
    imbalance: number,
    deviation: number | null,
    evidence?: PollEvidence,
  ) => void
  divergence: Record<
    string,
    { gap: number; deviation: number | null; updatedAt: number } & PollEvidence
  >
  setDivergence: (
    instId: string,
    gap: number,
    deviation: number | null,
    evidence?: PollEvidence,
  ) => void
  fundingRate: Record<string, string>
  fundingTime: Record<string, string>
  setFunding: (instId: string, fundingRate: string, fundingTime: string) => void
  fundingBaseline: Record<string, Baseline | null>
  fundingShiftBaseline: Record<string, Baseline | null>
  fundingPrev: Record<string, string>
  fundingCarry: Record<string, number | null>
  setFundingBaseline: (
    instId: string,
    baseline: Baseline | null,
    shiftBaseline: Baseline | null,
    previous: string,
    carry: number | null,
    settlesAt: number,
  ) => void
  fundingBaselineAt: Record<string, number>
  fundingSettlesAt: Record<string, number>
  momentumBaseline: Record<string, Baseline | null>
  momentumBaselineAt: Record<string, number>
  coil: Record<string, Coil | null>
  betaBaseline: Record<string, BetaBaseline | null>
  setMomentumBaseline: (
    instId: string,
    baseline: Baseline | null,
    coil: Coil | null,
    beta?: BetaBaseline | null,
  ) => void
  oiChangeBaseline: Record<string, Baseline | null>
  setOiChangeBaseline: (instId: string, baseline: Baseline | null) => void
  dailyStats: Record<string, DailyStats | null>
  dailyStatsAt: Record<string, number>
  dailyStatsOpenTime: Record<string, OpenTime>
  dailyOiPercentile: Record<string, number | null>
  setDailyStats: (
    instId: string,
    stats: DailyStats | null,
    oiPercentile: number | null,
    openTime: OpenTime,
  ) => void
  benchmarkDaily: DailyStats | null
  benchmarkDailyAt: number
  benchmarkDailyOpenTime: OpenTime | null
  setBenchmarkDaily: (stats: DailyStats | null, openTime: OpenTime) => void
  openInterestOpen: Record<
    string,
    { value: string; openTime: OpenTime; fetchedAt: number }
  >
  setOpenInterestOpen: (
    instId: string,
    value: string,
    openTime: OpenTime,
  ) => void
}

/**
 * Every store field that is a Record keyed by instId.
 *
 * Enforces compile-time exhaustiveness in `clearInstIdRecords` so any new
 * per-instrument cache added to `OkxMarketStore` is cleaned on removal.
 */
type InstIdRecordKey = {
  [K in keyof OkxMarketStore]-?: OkxMarketStore[K] extends Record<
    string,
    unknown
  >
    ? OkxMarketStore[K] extends readonly unknown[]
      ? never
      : OkxMarketStore[K] extends (...args: never[]) => unknown
        ? never
        : K
    : never
}[keyof OkxMarketStore]

const withoutInstId = <T>(record: Record<string, T>, instId: string) => {
  if (!(instId in record)) return record
  const rest = { ...record }
  delete rest[instId]
  return rest
}

const clearInstIdRecords = (
  state: OkxMarketStore,
  instId: string,
): Pick<OkxMarketStore, InstIdRecordKey> => ({
  klineData: withoutInstId(state.klineData, instId),
  volCcyQuote: withoutInstId(state.volCcyQuote, instId),
  ratio: withoutInstId(state.ratio, instId),
  takerFlow: withoutInstId(state.takerFlow, instId),
  divergence: withoutInstId(state.divergence, instId),
  fundingRate: withoutInstId(state.fundingRate, instId),
  fundingTime: withoutInstId(state.fundingTime, instId),
  fundingBaseline: withoutInstId(state.fundingBaseline, instId),
  fundingShiftBaseline: withoutInstId(state.fundingShiftBaseline, instId),
  fundingPrev: withoutInstId(state.fundingPrev, instId),
  fundingCarry: withoutInstId(state.fundingCarry, instId),
  fundingBaselineAt: withoutInstId(state.fundingBaselineAt, instId),
  fundingSettlesAt: withoutInstId(state.fundingSettlesAt, instId),
  momentumBaseline: withoutInstId(state.momentumBaseline, instId),
  momentumBaselineAt: withoutInstId(state.momentumBaselineAt, instId),
  coil: withoutInstId(state.coil, instId),
  betaBaseline: withoutInstId(state.betaBaseline, instId),
  oiChangeBaseline: withoutInstId(state.oiChangeBaseline, instId),
  dailyStats: withoutInstId(state.dailyStats, instId),
  dailyStatsAt: withoutInstId(state.dailyStatsAt, instId),
  dailyStatsOpenTime: withoutInstId(state.dailyStatsOpenTime, instId),
  dailyOiPercentile: withoutInstId(state.dailyOiPercentile, instId),
  openInterestOpen: withoutInstId(state.openInterestOpen, instId),
})

/**
 * Polled OKX market data and statistical baselines.
 *
 * Separated from `useWatchlistStore` so user preferences never churn under
 * live feed writes, while slow monthly/30m baselines survive page reloads via
 * coalesced `localStorage` persistence (with volatile `instruments` and
 * `klineData` excluded via `partialize`).
 */
export const useOkxMarketStore = create<OkxMarketStore>()(
  persist(
    (set) => ({
      instruments: [],
      setInstruments: (instruments: OkxInstrument[]) => set({ instruments }),
      clearInstId: (instId: string) =>
        set((state) => clearInstIdRecords(state, instId)),
      klineData: {},
      volCcyQuote: {},
      setKlines: (instId: string, klineData: OkxKline[], volCcyQuote: string) =>
        set((state) => ({
          klineData: { ...state.klineData, [instId]: klineData },
          volCcyQuote:
            state.volCcyQuote[instId] === volCcyQuote
              ? state.volCcyQuote
              : { ...state.volCcyQuote, [instId]: volCcyQuote },
        })),
      setVolCcyQuotes: (updates: Record<string, string>) =>
        set((state) => {
          let changed = false
          const next = { ...state.volCcyQuote }
          for (const [instId, value] of Object.entries(updates)) {
            if (next[instId] !== value) {
              next[instId] = value
              changed = true
            }
          }
          return changed ? { volCcyQuote: next } : state
        }),
      ratio: {},
      setRatio: (
        instId: string,
        ratio: string,
        deviation: number | null,
        evidence?: PollEvidence,
      ) =>
        set((state) => ({
          ratio: {
            ...state.ratio,
            [instId]: {
              value: ratio,
              deviation,
              ...evidence,
              updatedAt: Date.now(),
            },
          },
        })),
      takerFlow: {},
      setTakerFlow: (
        instId: string,
        imbalance: number,
        deviation: number | null,
        evidence?: PollEvidence,
      ) =>
        set((state) => ({
          takerFlow: {
            ...state.takerFlow,
            [instId]: {
              imbalance,
              deviation,
              ...evidence,
              updatedAt: Date.now(),
            },
          },
        })),
      divergence: {},
      setDivergence: (
        instId: string,
        gap: number,
        deviation: number | null,
        evidence?: PollEvidence,
      ) =>
        set((state) => ({
          divergence: {
            ...state.divergence,
            [instId]: { gap, deviation, ...evidence, updatedAt: Date.now() },
          },
        })),
      fundingRate: {},
      fundingTime: {},
      // Guarded against unchanged values: the funding channel republishes
      // identical rounded rates continuously.
      setFunding: (instId: string, fundingRate: string, fundingTime: string) =>
        set((state) => {
          if (
            state.fundingRate[instId] === fundingRate &&
            state.fundingTime[instId] === fundingTime
          ) {
            return state
          }
          return {
            fundingRate: { ...state.fundingRate, [instId]: fundingRate },
            fundingTime: { ...state.fundingTime, [instId]: fundingTime },
          }
        }),
      fundingBaseline: {},
      fundingShiftBaseline: {},
      fundingPrev: {},
      fundingCarry: {},
      fundingBaselineAt: {},
      fundingSettlesAt: {},
      setFundingBaseline: (
        instId: string,
        baseline: Baseline | null,
        shiftBaseline: Baseline | null,
        previous: string,
        carry: number | null,
        settlesAt: number,
      ) =>
        set((state) => ({
          fundingBaseline: { ...state.fundingBaseline, [instId]: baseline },
          fundingShiftBaseline: {
            ...state.fundingShiftBaseline,
            [instId]: shiftBaseline,
          },
          fundingPrev: { ...state.fundingPrev, [instId]: previous },
          fundingCarry: { ...state.fundingCarry, [instId]: carry },
          fundingBaselineAt: {
            ...state.fundingBaselineAt,
            [instId]: Date.now(),
          },
          fundingSettlesAt: {
            ...state.fundingSettlesAt,
            [instId]: settlesAt,
          },
        })),
      momentumBaseline: {},
      momentumBaselineAt: {},
      coil: {},
      betaBaseline: {},
      setMomentumBaseline: (
        instId: string,
        baseline: Baseline | null,
        coil: Coil | null,
        beta: BetaBaseline | null = null,
      ) =>
        set((state) => ({
          momentumBaseline: { ...state.momentumBaseline, [instId]: baseline },
          coil: { ...state.coil, [instId]: coil },
          betaBaseline: { ...state.betaBaseline, [instId]: beta },
          momentumBaselineAt: {
            ...state.momentumBaselineAt,
            [instId]: Date.now(),
          },
        })),
      oiChangeBaseline: {},
      setOiChangeBaseline: (instId: string, baseline: Baseline | null) =>
        set((state) => ({
          oiChangeBaseline: { ...state.oiChangeBaseline, [instId]: baseline },
        })),
      dailyStats: {},
      dailyStatsAt: {},
      dailyStatsOpenTime: {},
      dailyOiPercentile: {},
      setDailyStats: (
        instId: string,
        stats: DailyStats | null,
        oiPercentile: number | null,
        openTime: OpenTime,
      ) =>
        set((state) => ({
          dailyStats: { ...state.dailyStats, [instId]: stats },
          dailyOiPercentile: {
            ...state.dailyOiPercentile,
            [instId]: oiPercentile,
          },
          dailyStatsAt: { ...state.dailyStatsAt, [instId]: Date.now() },
          dailyStatsOpenTime: {
            ...state.dailyStatsOpenTime,
            [instId]: openTime,
          },
        })),
      benchmarkDaily: null,
      benchmarkDailyAt: 0,
      benchmarkDailyOpenTime: null,
      setBenchmarkDaily: (stats: DailyStats | null, openTime: OpenTime) =>
        set({
          benchmarkDaily: stats,
          benchmarkDailyAt: Date.now(),
          benchmarkDailyOpenTime: openTime,
        }),
      openInterestOpen: {},
      setOpenInterestOpen: (
        instId: string,
        value: string,
        openTime: OpenTime,
      ) =>
        set((state) => ({
          openInterestOpen: {
            ...state.openInterestOpen,
            [instId]: { value, openTime, fetchedAt: Date.now() },
          },
        })),
    }),
    {
      name: 'vigil-okx-cache',
      storage: coalescedLocalStorage<OkxMarketStore>(),
      version: 1,
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<OkxMarketStore>
        const usable = Object.entries(saved.dailyStats ?? {}).filter(
          ([, stats]) => stats === null || isDailyStats(stats),
        )
        const keep = new Set(usable.map(([instId]) => instId))

        return {
          ...current,
          ...saved,
          dailyStats: Object.fromEntries(usable),
          dailyStatsAt: Object.fromEntries(
            Object.entries(saved.dailyStatsAt ?? {}).filter(([instId]) =>
              keep.has(instId),
            ),
          ),
          dailyStatsOpenTime: Object.fromEntries(
            Object.entries(saved.dailyStatsOpenTime ?? {}).filter(([instId]) =>
              keep.has(instId),
            ),
          ),
          benchmarkDaily: isDailyStats(saved.benchmarkDaily)
            ? saved.benchmarkDaily
            : null,
          benchmarkDailyAt: isDailyStats(saved.benchmarkDaily)
            ? (saved.benchmarkDailyAt ?? 0)
            : 0,
          benchmarkDailyOpenTime: isDailyStats(saved.benchmarkDaily)
            ? (saved.benchmarkDailyOpenTime ?? null)
            : null,
        }
      },
      partialize: (state) => ({ ...state, instruments: [], klineData: {} }),
    },
  ),
)
