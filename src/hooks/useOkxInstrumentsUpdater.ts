import { useEffect } from 'react'

import { fetchOkxInstruments } from '../apis/okx'
import { isAbortError } from '../apis/util'
import { useOkxMarketStore } from '../store/useOkxMarketStore'

export default function useOkxInstrumentsUpdater() {
  const setInstruments = useOkxMarketStore((state) => state.setInstruments)

  useEffect(() => {
    const controller = new AbortController()
    fetchOkxInstruments({ signal: controller.signal })
      .then((instruments) => {
        if (controller.signal.aborted || !Array.isArray(instruments)) return
        setInstruments(
          instruments.filter((instrument) => instrument.settleCcy === 'USDT'),
        )
      })
      .catch((error) => {
        if (isAbortError(error)) return
        console.error('Failed to fetch OKX instruments:', error)
      })
    return () => {
      controller.abort()
    }
  }, [setInstruments])
}
