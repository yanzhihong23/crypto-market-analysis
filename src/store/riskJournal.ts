import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { type Risk, TRACK_MS } from '../utils/breakoutRisk'
import type { FlagTier } from '../utils/signals'

export interface RiskEntry {
  id: string
  instId: string
  at: number
  tier?: FlagTier
  risk: Risk
}

export const useRiskJournal = create<{
  entries: RiskEntry[]
  active: RiskEntry[]
}>()(
  persist(() => ({ entries: [] as RiskEntry[], active: [] as RiskEntry[] }), {
    name: 'vigil-breakout-risks-v1',
    partialize: (s) => ({ entries: s.entries }),
    merge: (raw, state) => {
      const entries = (raw as { entries?: RiskEntry[] })?.entries ?? []
      return {
        ...state,
        entries,
        active: entries.filter(
          (a) =>
            !a.risk.recoveredAt &&
            a.risk.state !== 'expired' &&
            (!a.risk.failedAt || Date.now() - a.at < TRACK_MS),
        ),
      }
    },
  }),
)

export function registerRisk(entry: RiskEntry) {
  const { entries, active } = useRiskJournal.getState()
  if (entries.some((a) => a.id === entry.id)) return
  useRiskJournal.setState({
    entries: [entry, ...entries].slice(0, 2000),
    active: [entry, ...active],
  })
}

export function updateRisk(id: string, risk: Risk) {
  useRiskJournal.setState((s) => {
    const patch = (a: RiskEntry) => (a.id === id ? { ...a, risk } : a)
    return {
      entries: s.entries.map(patch),
      active: s.active
        .map(patch)
        .filter((a) => a.risk.state !== 'expired' && !a.risk.recoveredAt),
    }
  })
}
