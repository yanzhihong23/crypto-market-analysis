import { useCallback, useSyncExternalStore } from 'react'

import { getOkxBasis, subscribeOkxBasis } from '../store/okxRealtimeBasis'

export function useOkxBasisRead(instId: string) {
  const subscribe = useCallback(
    (listener: () => void) => subscribeOkxBasis(instId, listener),
    [instId],
  )
  const getSnapshot = useCallback(() => getOkxBasis(instId), [instId])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
