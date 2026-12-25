import { useEffect, useState } from 'react'

import {
  fetchOkxFundingRate,
  fetchOkxKlines,
  fetchOkxOpenInterest,
  fetchOkxOpenInterestHistory,
  fetchOkxRatio,
  fetchOkxTicker,
} from '../apis'
import { isAbortError } from '../apis/util'
import { useWatchlistStore } from '../store/useWatchlistStore'
import { type DailyStats, dailyStatsOf } from '../utils/klineStats'
import { dailyBarOf, sessionStartMs } from '../utils/session'

export interface OkxUnwatchedSnapshot {
  instId: string
  last: string
  lastNum: number
  percent: string
  percentNum: number
  dif: string
  color: string
  isUp: boolean
  high24h: number
  low24h: number
  open: number
  volCcyQuote?: string
  ratio?: string
  fundingRate?: string
  fundingTime?: string
  openInterest?: string
  openInterestOpen?: string
  dailyStats?: DailyStats | null
}

const CACHE_TTL_MS = 30_000
const MAX_CACHE_ENTRIES = 16

const difFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 6,
})

const snapshotCache = new Map<
  string,
  { fetchedAt: number; data: OkxUnwatchedSnapshot }
>()

const readCache = (key: string) => {
  const entry = snapshotCache.get(key)
  if (!entry) return null
  if (Date.now() - entry.fetchedAt > CACHE_TTL_MS) {
    snapshotCache.delete(key)
    return null
  }
  return entry.data
}

const writeCache = (key: string, data: OkxUnwatchedSnapshot) => {
  if (snapshotCache.has(key)) snapshotCache.delete(key)
  snapshotCache.set(key, { fetchedAt: Date.now(), data })
  while (snapshotCache.size > MAX_CACHE_ENTRIES) {
    const oldest = snapshotCache.keys().next().value
    if (oldest === undefined) break
    snapshotCache.delete(oldest)
  }
}

/**
 * Fetches an on-demand live snapshot (ticker, funding, OI + session open,
 * L/S ratio, and daily stats) when opening `OkxTickerDetail` for an instrument
 * that is not currently subscribed on the watchlist.
 */
export default function useOkxUnwatchedSnapshot(
  instId: string,
  enabled: boolean,
): OkxUnwatchedSnapshot | null {
  const openTime = useWatchlistStore((state) => state.openTime)
  const [snapshot, setSnapshot] = useState<OkxUnwatchedSnapshot | null>(null)

  useEffect(() => {
    if (!enabled) {
      setSnapshot(null)
      return
    }

    const cacheKey = `${instId}:${openTime}`
    const cached = readCache(cacheKey)
    if (cached) {
      setSnapshot(cached)
      return
    }

    setSnapshot(null)
    const controller = new AbortController()
    const requestOptions = {
      signal: controller.signal,
      priority: 'high' as const,
    }

    void Promise.allSettled([
      fetchOkxTicker(instId, requestOptions),
      fetchOkxFundingRate(instId, requestOptions),
      fetchOkxOpenInterest(instId, requestOptions),
      fetchOkxOpenInterestHistory(
        { instId, period: '1H', limit: 36 },
        requestOptions,
      ),
      fetchOkxRatio(
        { coin: instId.split('-')[0], period: '5m' },
        requestOptions,
      ),
      fetchOkxKlines(
        { instId, period: dailyBarOf(openTime), limit: 120 },
        requestOptions,
      ),
    ]).then(([tickerRes, fundingRes, oiRes, oiHistRes, ratioRes, dailyRes]) => {
      if (controller.signal.aborted) return

      for (const res of [
        tickerRes,
        fundingRes,
        oiRes,
        oiHistRes,
        ratioRes,
        dailyRes,
      ]) {
        if (res.status === 'rejected' && !isAbortError(res.reason)) {
          console.error('Failed to fetch unwatched snapshot:', res.reason)
        }
      }

      const ticker =
        tickerRes.status === 'fulfilled' && Array.isArray(tickerRes.value)
          ? tickerRes.value[0]
          : undefined
      const funding =
        fundingRes.status === 'fulfilled' && Array.isArray(fundingRes.value)
          ? fundingRes.value[0]
          : undefined
      const oi =
        oiRes.status === 'fulfilled' && Array.isArray(oiRes.value)
          ? oiRes.value[0]
          : undefined
      const oiHist =
        oiHistRes.status === 'fulfilled' && Array.isArray(oiHistRes.value)
          ? oiHistRes.value
          : []
      const ratioRows =
        ratioRes.status === 'fulfilled' && Array.isArray(ratioRes.value)
          ? ratioRes.value
          : []
      const dailyKlines =
        dailyRes.status === 'fulfilled' && Array.isArray(dailyRes.value)
          ? dailyRes.value
          : []

      const lastText = ticker?.last ?? ''
      const lastNum = Number(lastText)
      const openNum = Number(ticker?.[openTime] || ticker?.open24h)
      const hasValidPrice =
        lastText !== '' && Number.isFinite(lastNum) && lastNum > 0
      const hasValidOpen = Number.isFinite(openNum) && openNum > 0
      const change = hasValidPrice && hasValidOpen ? lastNum - openNum : 0
      const percentNum =
        hasValidPrice && hasValidOpen ? (change / openNum) * 100 : 0
      const percent = percentNum.toFixed(2)
      const dif = `${change > 0 ? '+' : ''}${difFormatter.format(change)}`
      const isUp = change >= 0

      const volCcy = Number(ticker?.volCcy24h)
      const volCcyQuote =
        hasValidPrice && Number.isFinite(volCcy) && volCcy > 0
          ? String(volCcy * lastNum)
          : undefined

      const fundingRateNum = Number(funding?.fundingRate)
      const fundingRate =
        funding?.fundingRate !== undefined && Number.isFinite(fundingRateNum)
          ? (fundingRateNum * 10000).toFixed(1)
          : undefined

      // Locate session-open OI row (newest row at or before sessionStartMs,
      // falling back to the oldest fetched hourly row).
      const startMs = sessionStartMs(openTime)
      const openOiRow =
        oiHist.find((row) => Number(row[0]) <= startMs) ??
        oiHist[oiHist.length - 1]
      const openInterestOpen = openOiRow?.[1]

      const next: OkxUnwatchedSnapshot = {
        instId,
        last: lastText,
        lastNum: hasValidPrice ? lastNum : 0,
        percent,
        percentNum,
        dif,
        color: isUp ? 'market.up' : 'market.down',
        isUp,
        high24h: Number(ticker?.high24h) || 0,
        low24h: Number(ticker?.low24h) || 0,
        open: hasValidOpen ? openNum : 0,
        volCcyQuote,
        ratio: ratioRows[0]?.[1],
        fundingRate,
        fundingTime: funding?.fundingTime,
        openInterest: oi?.oi,
        openInterestOpen,
        dailyStats: dailyStatsOf(dailyKlines),
      }

      writeCache(cacheKey, next)
      setSnapshot(next)
    })

    return () => {
      controller.abort()
    }
  }, [instId, enabled, openTime])

  if (!enabled || snapshot?.instId !== instId) return null
  return snapshot
}
