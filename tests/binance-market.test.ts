import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import type { FullTicker } from '../src/types'
import { SortBy } from '../src/types/binance'
import {
  binanceBaseAsset,
  computeBinanceBreadth,
  isActiveUsdtPerpetual,
  prioritizeRatioSymbols,
  rankAndFilterBinanceTickers,
  resolveOkxInstId,
} from '../src/utils/binanceMarket'

function makeTicker(symbol: string, pct: number, quoteVol: number): FullTicker {
  return {
    e: '24hrTicker',
    E: 1_700_000_000_000,
    s: symbol,
    p: String(pct),
    P: String(pct),
    w: '100',
    c: '100',
    Q: '10',
    o: '100',
    h: '105',
    l: '95',
    v: '1000',
    q: String(quoteVol),
    O: 0,
    C: 0,
    F: 0,
    L: 0,
    n: 10,
  }
}

describe('binanceMarket helpers', () => {
  it('filters active USDT perpetuals and extracts base assets cleanly', () => {
    assert.equal(binanceBaseAsset('BTCUSDT'), 'BTC')
    assert.equal(binanceBaseAsset('USDTUSDT'), 'USDT')

    assert.equal(
      isActiveUsdtPerpetual({
        symbol: 'BTCUSDT',
        contractType: 'PERPETUAL',
        status: 'TRADING',
      }),
      true,
    )
    assert.equal(
      isActiveUsdtPerpetual({
        symbol: 'BTCUSDT_260626',
        contractType: 'CURRENT_QUARTER',
        status: 'TRADING',
      }),
      false,
    )
    assert.equal(
      isActiveUsdtPerpetual({
        symbol: 'OLDUSDT',
        contractType: 'PERPETUAL',
        status: 'SETTLING',
      }),
      false,
    )
  })

  it('resolves Binance symbols including 1000x contracts to OKX instIds', () => {
    const okxSet = new Set([
      'BTC-USDT-SWAP',
      'PEPE-USDT-SWAP',
      '1000SATS-USDT-SWAP',
    ])

    assert.equal(resolveOkxInstId('BTCUSDT', okxSet), 'BTC-USDT-SWAP')
    assert.equal(resolveOkxInstId('1000PEPEUSDT', okxSet), 'PEPE-USDT-SWAP')
    assert.equal(resolveOkxInstId('1000SATSUSDT', okxSet), '1000SATS-USDT-SWAP')
    assert.equal(resolveOkxInstId('UNKNOWNUSDT', okxSet), null)
  })

  it('computes whole-market breadth and ranks/filters tickers across all sort modes', () => {
    const tickers = [
      makeTicker('BTCUSDT', 3.5, 5_000_000),
      makeTicker('ETHUSDT', -4.2, 3_000_000),
      makeTicker('SOLUSDT', 8.1, 2_000_000),
      makeTicker('DOGEUSDT', -1.0, 1_000_000),
    ]
    const ratios = {
      BTCUSDT: { value: '1.20', deviation: 0.4 },
      ETHUSDT: { value: '2.80', deviation: 3.6 },
      SOLUSDT: { value: '0.70', deviation: -3.2 },
    }

    const breadth = computeBinanceBreadth(tickers)
    assert.deepEqual(breadth, { up: 2, down: 2, total: 4, median: 1.25 })

    assert.deepEqual(
      rankAndFilterBinanceTickers(tickers, {
        sortBy: SortBy.VOLUME,
        filter: 'all',
        query: '',
        ratios,
        count: 10,
      }).symbols,
      ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'DOGEUSDT'],
    )

    assert.deepEqual(
      rankAndFilterBinanceTickers(tickers, {
        sortBy: SortBy.PERCENT,
        filter: 'all',
        query: '',
        ratios,
        count: 10,
      }).symbols,
      ['SOLUSDT', 'BTCUSDT', 'DOGEUSDT', 'ETHUSDT'],
    )

    assert.deepEqual(
      rankAndFilterBinanceTickers(tickers, {
        sortBy: SortBy.LOSERS,
        filter: 'all',
        query: '',
        ratios,
        count: 10,
      }).symbols,
      ['ETHUSDT', 'DOGEUSDT', 'BTCUSDT', 'SOLUSDT'],
    )

    assert.deepEqual(
      rankAndFilterBinanceTickers(tickers, {
        sortBy: SortBy.RATIO,
        filter: 'all',
        query: '',
        ratios,
        count: 10,
      }).symbols,
      ['ETHUSDT', 'SOLUSDT', 'BTCUSDT', 'DOGEUSDT'],
    )

    const anomalousOnly = rankAndFilterBinanceTickers(tickers, {
      sortBy: SortBy.VOLUME,
      filter: 'anomalous',
      query: '',
      ratios,
      count: 10,
    })
    assert.deepEqual(anomalousOnly.symbols, ['ETHUSDT', 'SOLUSDT'])
    assert.equal(anomalousOnly.total, 2)
    assert.equal(anomalousOnly.marketTotal, 4)

    const searched = rankAndFilterBinanceTickers(tickers, {
      sortBy: SortBy.VOLUME,
      filter: 'all',
      query: 'sol',
      ratios,
      count: 10,
    })
    assert.deepEqual(searched.symbols, ['SOLUSDT'])
  })

  it('prioritizes visible symbols ahead of top-volume leaders within cap', () => {
    const ordered = prioritizeRatioSymbols(
      ['DOGEUSDT', 'SOLUSDT'],
      ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT'],
      4,
    )
    assert.deepEqual(ordered, ['DOGEUSDT', 'SOLUSDT', 'BTCUSDT', 'ETHUSDT'])
  })
})
