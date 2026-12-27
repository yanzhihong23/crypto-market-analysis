import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { type BinanceFilter, SortBy } from '../types/binance'

import { coalescedLocalStorage } from './coalescedStorage'

interface TickerStore {
  symbols: string[]
  setSymbols: (symbols: string[]) => void
  sortBy: SortBy
  setSortBy: (sortBy: SortBy) => void
  filter: BinanceFilter
  setFilter: (filter: BinanceFilter) => void
  searchQuery: string
  setSearchQuery: (query: string) => void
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
      filter: 'all',
      setFilter: (filter: BinanceFilter) => set({ filter }),
      searchQuery: '',
      setSearchQuery: (searchQuery: string) => set({ searchQuery }),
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
      partialize: (state) => ({
        symbols: state.symbols,
        sortBy: state.sortBy,
        ratio: state.ratio,
      }),
      // Coalesced so walking symbols on the ratio poller does not trigger
      // synchronous localStorage JSON.stringify writes in a burst.
      storage:
        coalescedLocalStorage<
          Pick<TickerStore, 'symbols' | 'sortBy' | 'ratio'>
        >(),
    },
  ),
)
