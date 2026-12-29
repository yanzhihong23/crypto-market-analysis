import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import type { Override } from '../utils/observation'
import { type BoardFilter, OpenTime, SortBy } from '../types/okx'
import {
  DEFAULT_GROUP_ID,
  groupIdOf,
  orderedGroupIds,
  type TickerGroup,
} from '../utils/watchlistOrder'

export { DEFAULT_GROUP_ID, groupIdOf, orderedGroupIds, type TickerGroup }

export interface WatchlistStore {
  instIds: string[]
  setInstIds: (instIds: string[]) => void
  removeInstId: (instId: string) => void
  /**
   * Tickers that hold the front of the board whatever the sort is.
   */
  pinnedInstIds: string[]
  togglePinned: (instId: string) => void
  openTime: OpenTime
  setOpenTime: (openTime: OpenTime) => void
  sortBy: SortBy
  setSortBy: (sortBy: SortBy) => void
  /** Ephemeral focus filter (not persisted so reload always restores full board). */
  boardFilter: BoardFilter
  setBoardFilter: (boardFilter: BoardFilter) => void
  /** Whether each card's sparkline carries volume bars behind the price line. */
  klineVolume: boolean
  setKlineVolume: (klineVolume: boolean) => void
  /** Collapses cards down to symbol, 24h change, and last price. */
  compactCard: boolean
  setCompactCard: (compactCard: boolean) => void
  /**
   * User-defined watchlist sections, rendered alongside the implicit default
   * group. Keeping `instIds` as the single subscription list lets sockets and
   * pollers stay unaware of grouping while `symbolGroup` assigns each symbol
   * to at most one section.
   */
  groups: TickerGroup[]
  /** Display order of sections, including `DEFAULT_GROUP_ID` and custom group ids. */
  groupOrder: string[]
  defaultGroupCollapsed: boolean
  referenceOverrides: Record<string, Override>
  symbolGroup: Record<string, string>
  addGroup: (name: string) => string
  renameGroup: (id: string, name: string) => void
  deleteGroup: (id: string) => void
  moveGroup: (id: string, direction: 'up' | 'down') => void
  toggleGroupCollapsed: (id: string) => void
  setSymbolGroup: (instId: string, groupId: string) => void
}

const withoutKey = <T>(record: Record<string, T>, key: string) => {
  if (!(key in record)) return record
  const rest = { ...record }
  delete rest[key]
  return rest
}

/**
 * Every watched symbol in the same section as `instId`. When no custom groups
 * exist, the whole watchlist is one group.
 */
export const peerInstIdsOf = (
  instId: string,
  state: Pick<WatchlistStore, 'instIds' | 'groups' | 'symbolGroup'>,
): string[] => {
  if (!state.groups.length) return state.instIds
  const target = groupIdOf(instId, state.groups, state.symbolGroup)
  return state.instIds.filter(
    (id) => groupIdOf(id, state.groups, state.symbolGroup) === target,
  )
}

/**
 * Pure user preferences and watchlist structure, isolated from polled market
 * caches so high-frequency market writes never serialize or touch user config.
 */
export const useWatchlistStore = create<WatchlistStore>()(
  persist(
    (set) => ({
      instIds: [
        'BTC-USDT-SWAP',
        'ETH-USDT-SWAP',
        'ZEC-USDT-SWAP',
        'SOL-USDT-SWAP',
        'PUMP-USDT-SWAP',
        'XAU-USDT-SWAP',
        'XAG-USDT-SWAP',
        'SNDK-USDT-SWAP',
        'SPCX-USDT-SWAP',
        'OKB-USDT-SWAP',
      ],
      setInstIds: (instIds: string[]) => set({ instIds }),
      removeInstId: (instId: string) =>
        set((state) => ({
          instIds: state.instIds.filter((id) => id !== instId),
          // Otherwise the pin outlives the card and reappears if added back later.
          referenceOverrides: withoutKey(state.referenceOverrides, instId),
          pinnedInstIds: state.pinnedInstIds.filter((id) => id !== instId),
          symbolGroup: withoutKey(state.symbolGroup, instId),
        })),
      pinnedInstIds: [],
      togglePinned: (instId: string) =>
        set((state) => ({
          pinnedInstIds: state.pinnedInstIds.includes(instId)
            ? state.pinnedInstIds.filter((id) => id !== instId)
            : [...state.pinnedInstIds, instId],
        })),
      openTime: OpenTime.UTC0,
      setOpenTime: (openTime: OpenTime) => set({ openTime }),
      sortBy: SortBy.VOLUME,
      setSortBy: (sortBy: SortBy) => set({ sortBy }),
      boardFilter: 'all',
      setBoardFilter: (boardFilter: BoardFilter) => set({ boardFilter }),
      klineVolume: true,
      setKlineVolume: (klineVolume: boolean) => set({ klineVolume }),
      compactCard: false,
      setCompactCard: (compactCard: boolean) => set({ compactCard }),
      groups: [],
      groupOrder: [DEFAULT_GROUP_ID],
      defaultGroupCollapsed: false,
      referenceOverrides: {},
      symbolGroup: {},
      addGroup: (name: string) => {
        const trimmed = name.trim()
        const id = `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
        set((state) => {
          const nextGroups = [...state.groups, { id, name: trimmed }]
          return {
            groups: nextGroups,
            groupOrder: orderedGroupIds(nextGroups, [...state.groupOrder, id]),
          }
        })
        return id
      },
      renameGroup: (id: string, name: string) => {
        const trimmed = name.trim()
        if (!trimmed) return
        set((state) => ({
          groups: state.groups.map((group) =>
            group.id === id ? { ...group, name: trimmed } : group,
          ),
        }))
      },
      deleteGroup: (id: string) =>
        set((state) => {
          const nextSymbolGroup: Record<string, string> = {}
          for (const [instId, groupId] of Object.entries(state.symbolGroup)) {
            if (groupId !== id) nextSymbolGroup[instId] = groupId
          }
          const nextGroups = state.groups.filter((group) => group.id !== id)
          return {
            groups: nextGroups,
            groupOrder: orderedGroupIds(
              nextGroups,
              state.groupOrder.filter((gid) => gid !== id),
            ),
            symbolGroup: nextSymbolGroup,
          }
        }),
      moveGroup: (id: string, direction: 'up' | 'down') =>
        set((state) => {
          const fullOrder = orderedGroupIds(state.groups, state.groupOrder)
          const hasDefaultSymbols = state.instIds.some(
            (instId) =>
              groupIdOf(instId, state.groups, state.symbolGroup) ===
              DEFAULT_GROUP_ID,
          )
          // Swap against the adjacent *visible* section so moving past a
          // hidden empty Default group never takes an invisible extra click.
          const visible = fullOrder.filter(
            (gid) => gid !== DEFAULT_GROUP_ID || hasDefaultSymbols,
          )
          const visIndex = visible.indexOf(id)
          if (visIndex === -1) return state
          const neighborVisIndex =
            direction === 'up' ? visIndex - 1 : visIndex + 1
          if (neighborVisIndex < 0 || neighborVisIndex >= visible.length) {
            return state
          }
          const neighborId = visible[neighborVisIndex]
          const a = fullOrder.indexOf(id)
          const b = fullOrder.indexOf(neighborId)
          const next = [...fullOrder]
          ;[next[a], next[b]] = [next[b], next[a]]
          return { groupOrder: next }
        }),
      toggleGroupCollapsed: (id: string) =>
        set((state) => {
          if (id === DEFAULT_GROUP_ID) {
            return { defaultGroupCollapsed: !state.defaultGroupCollapsed }
          }
          return {
            groups: state.groups.map((group) =>
              group.id === id
                ? { ...group, collapsed: !group.collapsed }
                : group,
            ),
          }
        }),
      setSymbolGroup: (instId: string, groupId: string) =>
        set((state) => {
          if (
            groupId === DEFAULT_GROUP_ID ||
            !state.groups.some((group) => group.id === groupId)
          ) {
            if (!(instId in state.symbolGroup)) return state
            return { symbolGroup: withoutKey(state.symbolGroup, instId) }
          }
          if (state.symbolGroup[instId] === groupId) return state
          return {
            symbolGroup: { ...state.symbolGroup, [instId]: groupId },
          }
        }),
    }),
    {
      name: 'vigil-watchlist',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      partialize: (state) => ({
        instIds: state.instIds,
        pinnedInstIds: state.pinnedInstIds,
        openTime: state.openTime,
        sortBy: state.sortBy,
        klineVolume: state.klineVolume,
        compactCard: state.compactCard,
        groups: state.groups,
        groupOrder: state.groupOrder,
        defaultGroupCollapsed: state.defaultGroupCollapsed,
        referenceOverrides: state.referenceOverrides,
        symbolGroup: state.symbolGroup,
      }),
    },
  ),
)
