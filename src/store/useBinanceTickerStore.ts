import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { SortBy } from '../types/binance'

import { coalescedLocalStorage } from './coalescedStorage'

interface TickerStore {
  symbols: string[]
  setSymbols: (symbols: string[]) => void
  sortBy: SortBy
  setSortBy: (sortBy: SortBy) => void
  ratio: Record<
    string,
    {
      value: string
      /** Standard deviations from this symbol's own recent range, or null. */
      deviation: number | null
      updatedAt: number
    }
  >
  setRatio: (symbol: string, ratio: string, deviation: number | null) => void
}

export const useBinanceTickerStore = create<TickerStore>()(
  persist(
    (set) => ({
      symbols: [],
      setSymbols: (symbols: string[]) => set({ symbols }),
      sortBy: SortBy.VOLUME,
      setSortBy: (sortBy: SortBy) => set({ sortBy }),
      ratio: {},
      setRatio: (symbol: string, ratio: string, deviation: number | null) =>
        set((state) => ({
          ratio: {
            ...state.ratio,
            [symbol]: { value: ratio, deviation, updatedAt: Date.now() },
          },
        })),
    }),
    {
      name: 'binance-tickers',
      // Coalesced so walking 300+ symbols on the ratio poller does not trigger
      // 300 synchronous localStorage JSON.stringify writes in a burst.
      storage: coalescedLocalStorage<TickerStore>(),
    },
  ),
)
