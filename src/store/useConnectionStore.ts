import { create } from 'zustand'

export type FeedStatus = 'idle' | 'connecting' | 'live' | 'reconnecting'

export type FeedSource = 'okx' | 'binance'

interface ConnectionStore {
  statuses: Record<FeedSource, FeedStatus>
  setFeedStatus: (source: FeedSource, status: FeedStatus) => void
}

export const useConnectionStore = create<ConnectionStore>()((set) => ({
  statuses: { okx: 'idle', binance: 'idle' },
  setFeedStatus: (source, status) =>
    set((state) =>
      state.statuses[source] === status
        ? state
        : { statuses: { ...state.statuses, [source]: status } },
    ),
}))

export const getFeedStatus = (source: FeedSource = 'okx') =>
  useConnectionStore.getState().statuses[source]

export const setFeedStatus = (status: FeedStatus, source: FeedSource = 'okx') =>
  useConnectionStore.getState().setFeedStatus(source, status)

/**
 * Message timestamps live outside the store on purpose: they move several times
 * a second and nothing should re-render on them. The indicator reads this on
 * the one-second tick it already runs for its own label.
 */
const lastMessageAt: Record<FeedSource, number> = {
  okx: 0,
  binance: 0,
}

export const markFeedMessage = (source: FeedSource = 'okx') => {
  lastMessageAt[source] = Date.now()
}

export const getLastFeedMessage = (source: FeedSource = 'okx') =>
  lastMessageAt[source]

export const resetFeed = (source: FeedSource = 'okx') => {
  lastMessageAt[source] = 0
  setFeedStatus('idle', source)
}
