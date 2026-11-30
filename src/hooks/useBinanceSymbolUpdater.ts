import { useEffect } from 'react'

import { fetchBinanceExchangeInfo } from '../apis'
import { isAbortError } from '../apis/util'
import { useBinanceTickerStore } from '../store/useBinanceTickerStore'

export default function useBinanceSymbolUpdater() {
  const setSymbols = useBinanceTickerStore((state) => state.setSymbols)

  useEffect(() => {
    const controller = new AbortController()
    fetchBinanceExchangeInfo(controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !Array.isArray(res?.symbols)) return
        setSymbols(
          res.symbols
            .map((symbol) => symbol.symbol)
            .filter((symbol) => symbol.endsWith('USDT')),
        )
      })
      .catch((error) => {
        if (isAbortError(error)) return
        console.error('Failed to fetch Binance exchange info:', error)
      })
    return () => {
      controller.abort()
    }
  }, [setSymbols])
}
