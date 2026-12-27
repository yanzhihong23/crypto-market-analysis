import { pathcat } from 'pathcat'

const BINANCE_BASE = 'https://fapi.binance.com'
const FETCH_TIMEOUT_MS = 10_000

type Params = Record<string, string | number | boolean | undefined>

const binanceGet = async <T>(
  path: string,
  params?: Params,
  signal?: AbortSignal,
): Promise<T> => {
  const controller = new AbortController()
  const onExternalAbort = () => controller.abort()

  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onExternalAbort, { once: true })
  }

  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(pathcat(BINANCE_BASE, path, params ?? {}), {
      signal: controller.signal,
    })
    if (!res.ok) {
      throw new Error(`Binance HTTP ${res.status} on ${path}`)
    }
    return (await res.json()) as T
  } finally {
    clearTimeout(timeoutId)
    signal?.removeEventListener('abort', onExternalAbort)
  }
}

interface KlineParams {
  symbol: string
  interval?: string
  period?: string
  limit: number
}

export interface Ratio {
  symbol: string
  longAccount: string
  longShortRatio: string
  shortAccount: string
  timestamp: number
  [key: string]: string | number
}

/**
 *
 * @param params
 * @param params.symbol eg. BTCUSDT
 * @param params.period eg. 15m
 * @param params.limit eg. 96
 * @returns
 */
export const fetchBinanceRatio = (
  {
    symbol,
    period = '15m',
    limit = 1,
  }: {
    symbol: string
    period?: string
    limit?: number
  },
  signal?: AbortSignal,
): Promise<Ratio[]> =>
  binanceGet<Ratio[]>(
    '/futures/data/globalLongShortAccountRatio',
    {
      symbol: symbol.toUpperCase(),
      period,
      limit,
    },
    signal,
  )

export interface ExchangeInfo {
  symbols: { symbol: string; contractType?: string; status?: string }[]
}

export const fetchBinanceExchangeInfo = (
  signal?: AbortSignal,
): Promise<ExchangeInfo> =>
  binanceGet<ExchangeInfo>('/fapi/v1/exchangeInfo', undefined, signal)

type Kline = [
  openTime: number,
  open: string,
  high: string,
  low: string,
  close: string,
  closeTime: number,
  trades: number,
  takerBaseVolume: string,
  takerQuoteVolume: string,
]

export const fetchBinanceKlines = (
  params: KlineParams,
  signal?: AbortSignal,
): Promise<Kline[]> =>
  binanceGet<Kline[]>('/fapi/v1/klines', { ...params }, signal)

export interface OpenInterestHist {
  symbol: string
  sumOpenInterest: string
  sumOpenInterestValue: string
  timestamp: string
}

export const fetchBinanceOpenInterestHist = (
  params: KlineParams,
  signal?: AbortSignal,
): Promise<OpenInterestHist[]> =>
  binanceGet<OpenInterestHist[]>(
    '/futures/data/openInterestHist',
    { ...params },
    signal,
  )
