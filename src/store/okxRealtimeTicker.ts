import type { OkxTicker, OkxTickerFormatted } from '../types/okx'

import { observeQuote } from './observedQuotes'
import { removeOkxSeries } from './okxRealtimeSeries'
import { removeOkxBasis } from './okxRealtimeBasis'
import { removeOkxSpread } from './okxRealtimeSpread'
import { removeOkxLiquidation } from './okxRealtimeLiquidation'
import { isDocumentVisible, scheduleUiFlush } from './uiFrameScheduler'

type Listener = () => void
type LivePriceListener = (instId: string, last: number) => void
type TickerFormatter = (input: { ticker: OkxTicker }) => OkxTickerFormatted

interface PendingRawTicker {
  raw: OkxTicker
  isUp: boolean
  format: TickerFormatter
}

const tickers = new Map<string, OkxTickerFormatted>()
const percent = new Map<string, number>()
/**
 * Live open interest, in contracts. Out here with the tickers rather than in
 * the persisted store: it arrives every few seconds per instrument, and each of
 * those would otherwise be a write through to localStorage. The session-open
 * figure it gets compared against is polled, so that one does live in the store.
 */
const openInterest = new Map<string, string>()
const tickerListeners = new Map<string, Set<Listener>>()
const percentListeners = new Map<string, Set<Listener>>()
const percentBatchListeners = new Set<Listener>()
const openInterestListeners = new Map<string, Set<Listener>>()
/**
 * Fires synchronously on every arriving websocket tick, bypassing the
 * `requestAnimationFrame` render flush so price-level alerts still fire while
 * the tab is in the background.
 */
const livePriceListeners = new Set<LivePriceListener>()

const subscribeByInstId = (
  registry: Map<string, Set<Listener>>,
  instId: string,
  listener: Listener,
) => {
  let listeners = registry.get(instId)
  if (!listeners) {
    listeners = new Set()
    registry.set(instId, listeners)
  }
  listeners.add(listener)
  return () => {
    listeners?.delete(listener)
    if (listeners?.size === 0) {
      registry.delete(instId)
    }
  }
}

const notify = (registry: Map<string, Set<Listener>>, instId: string) => {
  registry.get(instId)?.forEach((listener) => listener())
}

export const getEmptyTicker = (instId: string): OkxTickerFormatted => ({
  instType: 'SWAP',
  instId,
  last: '',
  lastSz: '',
  askPx: '',
  askSz: '',
  bidPx: '',
  bidSz: '',
  open24h: '',
  high24h: '',
  low24h: '',
  volCcy24h: '',
  vol24h: '',
  sodUtc0: '',
  sodUtc8: '',
  ts: '',
  dif: '',
  percent: '',
  vol: '',
  color: '',
  open: '',
})

export const subscribeOkxTicker = (instId: string, listener: Listener) => {
  const unsub = subscribeByInstId(tickerListeners, instId, listener)
  if (pendingRawTickers.size || pendingTickers.size) {
    scheduleUiFlush(flushTickers)
  }
  return unsub
}

export const subscribeOkxPercent = (instId: string, listener: Listener) => {
  const unsub = subscribeByInstId(percentListeners, instId, listener)
  if (pendingRawTickers.size || pendingTickers.size) {
    scheduleUiFlush(flushTickers)
  }
  return unsub
}

/**
 * Whole-board percent notification, fired once per 3s batch commit instead of
 * once per instrument — keeps `OkxBoardBreadth` and percent-sorted grids from
 * re-sorting N times inside a single flush.
 */
export const subscribeOkxPercentBatch = (listener: Listener) => {
  percentBatchListeners.add(listener)
  if (pendingRawTickers.size || pendingTickers.size) {
    scheduleUiFlush(flushTickers)
  }
  return () => {
    percentBatchListeners.delete(listener)
  }
}

export const subscribeOkxOpenInterest = (instId: string, listener: Listener) =>
  subscribeByInstId(openInterestListeners, instId, listener)

export const subscribeOkxLivePrice = (listener: LivePriceListener) => {
  livePriceListeners.add(listener)
  return () => {
    livePriceListeners.delete(listener)
  }
}

export const getOkxTickerSnapshot = (instId: string) => tickers.get(instId)

/**
 * Unthrottled latest ticker off the websocket, falling back to the committed
 * snapshot. Unlike `getOkxTickerSnapshot` (which only updates on visible
 * animation frames so hidden tabs skip React redraws and display formatting),
 * this stays fresh in background tabs — required by signal evaluation (`basis`,
 * `breakout`, `range-break`) and alert `triggerPrice` recording.
 */
const latestRaw = new Map<string, OkxTicker>()

export const getOkxLatestTicker = (
  instId: string,
): OkxTicker | OkxTickerFormatted | undefined =>
  latestRaw.get(instId) ?? pendingTickers.get(instId) ?? tickers.get(instId)

export const getOkxOpenInterestSnapshot = (instId: string) =>
  openInterest.get(instId)

const dirtyOpenInterest = new Set<string>()
const flushOpenInterest = () => {
  const batch = [...dirtyOpenInterest]
  dirtyOpenInterest.clear()
  for (const instId of batch) {
    notify(openInterestListeners, instId)
  }
}

export const setOkxOpenInterest = (instId: string, oi: string) => {
  if (openInterest.get(instId) === oi) return
  openInterest.set(instId, oi)
  // Snapshot is updated immediately for background alerts; UI notification
  // waits for a visible animation frame so hidden tabs do zero React work.
  dirtyOpenInterest.add(instId)
  scheduleUiFlush(flushOpenInterest)
}

export const getOkxPercentSnapshot = (instId: string) =>
  percent.get(instId) ?? 0

/** Null until the first ticker message lands, so breadth skips unloaded symbols. */
export const getOkxPercentOrNull = (instId: string) =>
  percent.get(instId) ?? null

const notifyPercentBatch = () => {
  percentBatchListeners.forEach((listener) => listener())
}

const applyOkxPercent = (instId: string, value: number): boolean => {
  if (percent.get(instId) === value) return false
  percent.set(instId, value)
  notify(percentListeners, instId)
  return true
}

export const setOkxPercent = (instId: string, value: number) => {
  if (applyOkxPercent(instId, value)) {
    notifyPercentBatch()
  }
}

/**
 * The percent drives the gainers/losers sort, so publishing it on every ticker
 * message would re-sort the whole board several times a second. The delay is
 * shared by every instrument rather than owned per instrument: one timer means
 * the board reorders once, as a whole, instead of a card at a time.
 *
 * Gated on visibility/rAF so background tabs neither wake timers nor re-sort
 * an invisible grid.
 */
const PERCENT_FLUSH_MS = 3000
const pendingPercent = new Map<string, number>()
let percentFlushTimer: ReturnType<typeof setTimeout> | undefined

const commitPercent = () => {
  if (!pendingPercent.size) return
  const flushing = [...pendingPercent]
  pendingPercent.clear()
  let anyChanged = false
  for (const [instId, value] of flushing) {
    if (applyOkxPercent(instId, value)) anyChanged = true
  }
  if (anyChanged) notifyPercentBatch()
}

const flushPercent = () => {
  percentFlushTimer = undefined
  if (!pendingPercent.size) return
  scheduleUiFlush(commitPercent)
}

const schedulePercentUpdate = (instId: string, value: number) => {
  if (percent.get(instId) === value) {
    pendingPercent.delete(instId)
    if (!pendingPercent.size && percentFlushTimer) {
      clearTimeout(percentFlushTimer)
      percentFlushTimer = undefined
    }
    return
  }
  pendingPercent.set(instId, value)
  if (!isDocumentVisible()) {
    if (percentFlushTimer) {
      clearTimeout(percentFlushTimer)
      percentFlushTimer = undefined
    }
    scheduleUiFlush(commitPercent)
    return
  }
  percentFlushTimer ??= setTimeout(flushPercent, PERCENT_FLUSH_MS)
}

/**
 * How long a price may sit unpublished.
 *
 * Roughly three frames a second matches the Binance board (`350ms`) and keeps
 * live prints crisp while halving foreground React, Emotion, and WebKit style
 * churn across long-running Safari sessions.
 */
const TICKER_FLUSH_MS = 300

const sameDisplayedTicker = (
  a: OkxTickerFormatted | undefined,
  b: OkxTickerFormatted,
): boolean =>
  Boolean(
    a &&
    a.last === b.last &&
    a.lastSz === b.lastSz &&
    a.open === b.open &&
    a.high24h === b.high24h &&
    a.low24h === b.low24h &&
    a.percent === b.percent &&
    a.dif === b.dif &&
    a.color === b.color &&
    a.isUp === b.isUp,
  )

/** Newest raw arrival per instrument, formatted lazily on a visible frame. */
const pendingRawTickers = new Map<string, PendingRawTicker>()
/** Pre-formatted arrivals (placeholders and direct test inputs). */
const pendingTickers = new Map<string, OkxTickerFormatted>()
let tickerFlushTimer: ReturnType<typeof setTimeout> | undefined

/**
 * One pass for every instrument that ticked inside the window, so React commits
 * the board once rather than once per message — and formatting (`Intl`) runs
 * only for the snapshot that will actually be painted.
 */
const flushTickers = () => {
  const rawBatch = [...pendingRawTickers]
  pendingRawTickers.clear()
  const formattedBatch = [...pendingTickers]
  pendingTickers.clear()

  for (const [instId, { raw, isUp, format }] of rawBatch) {
    const formatted = format({ ticker: raw })
    formatted.isUp = isUp
    if (!sameDisplayedTicker(tickers.get(instId), formatted)) {
      tickers.set(instId, formatted)
      notify(tickerListeners, instId)
    }
    const pct = Number(formatted.percent)
    if (Number.isFinite(pct)) {
      schedulePercentUpdate(instId, pct)
    }
  }

  for (const [instId, ticker] of formattedBatch) {
    if (!sameDisplayedTicker(tickers.get(instId), ticker)) {
      tickers.set(instId, ticker)
      notify(tickerListeners, instId)
    }
  }
}

const hasUiTickerSubscribers = () =>
  tickerListeners.size > 0 ||
  percentListeners.size > 0 ||
  percentBatchListeners.size > 0

/**
 * The interval says how often at most; visibility + frame + mounted UI
 * subscribers say whether at all. While hidden or while the user is on another
 * route (e.g. `/binance` or `/signals`), no timer or `Intl` formatting runs —
 * `pendingRawTickers` keeps `getOkxLatestTicker` fresh for alerts and flushes
 * immediately when cards mount again.
 */
const scheduleTickerFlush = () => {
  if (!hasUiTickerSubscribers()) {
    if (tickerFlushTimer) {
      clearTimeout(tickerFlushTimer)
      tickerFlushTimer = undefined
    }
    return
  }
  if (!isDocumentVisible()) {
    if (tickerFlushTimer) {
      clearTimeout(tickerFlushTimer)
      tickerFlushTimer = undefined
    }
    scheduleUiFlush(flushTickers)
    return
  }
  if (tickerFlushTimer) return
  tickerFlushTimer = setTimeout(() => {
    tickerFlushTimer = undefined
    if (
      hasUiTickerSubscribers() &&
      (pendingRawTickers.size || pendingTickers.size)
    ) {
      scheduleUiFlush(flushTickers)
    }
  }, TICKER_FLUSH_MS)
}

const computeIsUp = (instId: string, nextLast: string): boolean => {
  const prevRaw = pendingRawTickers.get(instId)
  if (prevRaw) {
    return +nextLast === +prevRaw.raw.last
      ? prevRaw.isUp
      : +nextLast > +prevRaw.raw.last
  }
  const lastTicker = pendingTickers.get(instId) ?? tickers.get(instId)
  if (!lastTicker) return true
  return +nextLast === +lastTicker.last
    ? Boolean(lastTicker.isUp)
    : +nextLast > +lastTicker.last
}

const notifyLivePrice = (instId: string, rawLast: string) => {
  if (livePriceListeners.size === 0) return
  const last = Number(rawLast)
  if (Number.isFinite(last) && last > 0) {
    livePriceListeners.forEach((listener) => listener(instId, last))
  }
}

/**
 * Hot websocket path: records the raw ticker with zero `Intl.NumberFormat`
 * calls or display-string allocations. While the tab is hidden or the display
 * is asleep, millions of arriving ticks overwrite one map slot per symbol and
 * allocate nothing for the UI until a visible animation frame flushes.
 */
export const ingestOkxRawTicker = (
  instId: string,
  raw: OkxTicker,
  format: TickerFormatter,
) => {
  const ts = Number(raw.ts)
  const price = Number(raw.last)
  if (!(price > 0 && Number.isFinite(price) && Number.isFinite(ts) && ts > 0))
    return false
  observeQuote(instId, price, ts)
  if (ts < Number(latestRaw.get(instId)?.ts ?? 0)) return false
  latestRaw.set(instId, raw)
  const isUp = computeIsUp(instId, raw.last)
  pendingTickers.delete(instId)
  pendingRawTickers.set(instId, { raw, isUp, format })
  scheduleTickerFlush()
  notifyLivePrice(instId, raw.last)
  return true
}

export const updateOkxTicker = (instId: string, ticker: OkxTickerFormatted) => {
  latestRaw.delete(instId)
  ticker.isUp = computeIsUp(instId, ticker.last)
  pendingRawTickers.delete(instId)
  pendingTickers.set(instId, ticker)
  scheduleTickerFlush()
  if (ticker.percent !== '') {
    const pct = Number(ticker.percent)
    if (Number.isFinite(pct)) schedulePercentUpdate(instId, pct)
  }
  notifyLivePrice(instId, ticker.last)
}

/**
 * Recomputes all held tickers immediately when `openTime` or `instruments`
 * changes so quiet symbols update their session change/diff without waiting
 * for another websocket tick.
 */
export const reformatAllOkxTickers = (format: TickerFormatter) => {
  for (const entry of pendingRawTickers.values()) {
    entry.format = format
  }

  let anyPercentChanged = false
  for (const [instId, current] of tickers) {
    if (!current.last) continue
    const formatted = format({ ticker: current })
    formatted.isUp = current.isUp
    tickers.set(instId, formatted)
    notify(tickerListeners, instId)
    const pct = Number(formatted.percent)
    if (Number.isFinite(pct)) {
      pendingPercent.delete(instId)
      if (applyOkxPercent(instId, pct)) anyPercentChanged = true
    }
  }

  if (anyPercentChanged) notifyPercentBatch()
}

export const removeOkxTicker = (instId: string, keepIndex = false) => {
  latestRaw.delete(instId)
  tickers.delete(instId)
  pendingTickers.delete(instId)
  pendingRawTickers.delete(instId)
  const hadPercent = percent.delete(instId)
  pendingPercent.delete(instId)
  openInterest.delete(instId)
  dirtyOpenInterest.delete(instId)

  if (!pendingTickers.size && !pendingRawTickers.size && tickerFlushTimer) {
    clearTimeout(tickerFlushTimer)
    tickerFlushTimer = undefined
  }
  if (!pendingPercent.size && percentFlushTimer) {
    clearTimeout(percentFlushTimer)
    percentFlushTimer = undefined
  }

  // Everything realtime about this symbol goes at once, so a symbol added back
  // later starts from nothing rather than from a five-minute-old buffer that
  // brackets a window it was not on the board for.
  removeOkxSeries(instId, keepIndex)
  removeOkxBasis(instId)
  removeOkxSpread(instId)
  removeOkxLiquidation(instId)
  notify(tickerListeners, instId)
  notify(percentListeners, instId)
  if (hadPercent) notifyPercentBatch()
  notify(openInterestListeners, instId)
}
