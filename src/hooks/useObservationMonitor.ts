import { useEffect, useRef } from 'react'

import { peerInstIdsOf, useWatchlistStore } from '../store/useWatchlistStore'
import { useOkxMarketStore } from '../store/useOkxMarketStore'
import { getOkxLatestTicker } from '../store/okxRealtimeTicker'
import { historicalOi, currentOi, marketMove } from '../store/okxRealtimeSeries'
import { liquidationPace } from '../store/okxRealtimeLiquidation'
import { getOkxBasis } from '../store/okxRealtimeBasis'
import { observationFeed, type Book } from '../store/observationFeed'
import { getFeedStatus } from '../store/useConnectionStore'
import { getBackgroundMode } from '../store/backgroundMode'
import { readSignalInput } from '../store/okxSignalInput'
import { currentMessages } from '../i18n'
import { medianOf } from '../utils/signals'
import { strengthSignal } from '../utils/detectors'
import { coilOf } from '../utils/klineStats'
import {
  absorption,
  aligned,
  matchSessions,
  comparisonOf,
  compareReference,
  minute,
  positioning,
  referenceFor,
  referenceMove,
  sessionOf,
  sessionReading,
  updateCoil,
  type CoilTrack,
  type Point,
  type Reading,
} from '../utils/observation'
import {
  loadObservations,
  recordObservations,
  useObservations,
  type Monitor,
} from '../store/observationJournal'

const sessionCache = new Map<number, string | null>()
function candleSession(id: string, at: number) {
  const key = at + (id.startsWith('SKHYNIX-') ? 1 : 0)
  if (!sessionCache.has(key)) {
    if (sessionCache.size >= 6000) sessionCache.clear()
    sessionCache.set(key, sessionOf(id, at))
  }
  return sessionCache.get(key)
}
interface State {
  points: Point[]
  coil?: CoilTrack
  coilStamp?: string
  lastCoilAt?: number
  cascades?: Map<number, { at: number; level: number; reclaimed?: boolean }>
  bases: Map<string, number[]>
  lastBasis?: number
  tradeStart?: number
}

function flows(
  s: State,
  id: string,
  point: Point,
  readings: Reading[],
  sigma?: number,
) {
  const { at, price, oi } = point
  if (!oi) return
  const last = s.points[s.points.length - 1]
  if (last && at - last.at > 45000) {
    s.points = []
    s.coil = undefined
    s.cascades = undefined
  }
  if (!last || at - last.at >= 25000) {
    s.points.push(point)
    while (s.points.length > 150) s.points.shift()
  } else last.volume += point.volume
  readings.push(
    ...positioning(
      s.points,
      sigma,
      useOkxMarketStore.getState().oiChangeBaseline[id]?.sigma,
    ).filter(
      (r) =>
        r.kind !== 'exit' ||
        (s.tradeStart != null && at - s.tradeStart >= r.window * minute),
    ),
  )
  if (getFeedStatus('okx') !== 'live') {
    s.cascades = undefined
    return
  }
  s.cascades ??= new Map()
  const totals = liquidationPace(id, at)
  const anchor = s.points.find((p) => p.at >= at - minute)
  if (!anchor || at - anchor.at < 30000) return
  for (const side of [-1, 1]) {
    const flowSide = side < 0 ? 'long' : 'short'
    const offset = side < 0 ? 0 : 2
    const recent = totals[offset],
      before = totals[offset + 1]
    let event = s.cascades.get(side)
    if (event && at - event.at > 5 * minute) {
      s.cascades.delete(side)
      event = undefined
    }
    const advancing = (price - anchor.price) * side > 0
    const oiSigma = useOkxMarketStore.getState().oiChangeBaseline[id]?.sigma
    const minShare = Math.max(0.0012, (oiSigma ?? 0) / 100 / Math.sqrt(5))
    const material = (recent + before) / oi >= minShare
    const surge = material && recent > before * 1.5 && advancing
    if (surge && !event) {
      event = { at, level: anchor.price }
      s.cascades.set(side, event)
    }
    if (
      material &&
      (surge || (before > 0 && recent > 0 && recent < before * 0.5))
    )
      readings.push({
        kind: surge ? (before ? 'accelerating' : 'burst') : 'fading',
        flowSide,
        side: 0,
        window: 1,
        evidence: {
          type: 'pace',
          before: (100 * before) / oi,
          recent: (100 * recent) / oi,
          minimum: 100 * minShare,
        },
        detail:
          ((100 * before) / oi).toFixed(3) +
          '% → ' +
          ((100 * recent) / oi).toFixed(3) +
          '% OI',
      })
    if (!event || at - event.at < 30000) continue
    const recovered = (price - event.level) * side < 0
    if (recovered && recent < before && recent > 0) event.reclaimed = true
    if (event.reclaimed) {
      readings.push({
        kind: recovered ? 'reclaim' : 'relapse',
        flowSide,
        origin: event.at,
        side: recovered ? -side : side,
        window: 5,
        evidence: { type: 'level', level: event.level, price },
        detail: '↩ ' + event.level,
      })
      if (!recovered) s.cascades.delete(side)
    }
  }
}

export function useObservationMonitor() {
  const enabled = useObservations((s) => s.enabled)
  const stateRef = useRef(new Map<string, State>())
  const feedRef = useRef<ReturnType<typeof observationFeed> | null>(null)
  const openTime = useWatchlistStore((s) => s.openTime)
  const previousOpen = useRef(openTime)
  useEffect(
    () => () => {
      feedRef.current?.stop()
      feedRef.current = null
    },
    [],
  )
  const bookRef = useRef(new Map<string, Book>())
  const ids = useWatchlistStore((s) => s.instIds)
  const overrides = useWatchlistStore((s) => s.referenceOverrides)
  const instruments = useOkxMarketStore((s) => s.instruments)
  useEffect(() => {
    if (!enabled || !ids.length || !instruments.length) {
      feedRef.current?.stop()
      feedRef.current = null
      stateRef.current.clear()
      bookRef.current.clear()
      useObservations.setState({ cards: {} })
      return
    }
    const cats = new Map(instruments.map((i) => [i.instId, i.instCategory]))
    const contracts = new Map(
      instruments.map((i) => [i.instId, Number(i.ctVal)]),
    )
    const refs = new Map(
      ids.map((id) => [id, referenceFor(id, ids, overrides, cats)]),
    )
    const hidden = [
      ...new Set([...refs.values()].flatMap((r) => r?.ids ?? [])),
    ].filter((id) => !ids.includes(id) && cats.has(id))
    const assets = new Map(
      ids.map((id) => [
        id,
        cats.get(id) === '1'
          ? 'crypto'
          : cats.get(id) === '3'
            ? 'stock'
            : cats.get(id) === '4'
              ? 'commodity'
              : 'unknown',
      ]),
    )
    const feed = (feedRef.current ??= observationFeed(
      ids,
      hidden,
      contracts,
      bookRef.current,
    ))
    feed.configure(ids, hidden, contracts, previousOpen.current !== openTime)
    previousOpen.current = openTime
    const states = stateRef.current
    for (const key of states.keys()) if (!ids.includes(key)) states.delete(key)
    const matched = new Map<
      string,
      { key: string; data: typeof feed.returns }
    >()
    let stopped = false
    let ready = false
    void loadObservations().then(() => {
      ready = true
    })
    const tick = () => {
      if (stopped || !ready || getBackgroundMode() !== 'active') return
      const now = Date.now(),
        market = useOkxMarketStore.getState()
      const moves = new Map<string, number>(),
        prices = new Map<string, number>()
      const times = new Map<string, number>(),
        anchors = new Map<string, number>()
      const cards: Record<string, Monitor> = {}
      for (const id of ids) {
        const t = getOkxLatestTicker(id)
        if (
          !t ||
          !(+t.last > 0) ||
          !Number.isFinite(+t.ts) ||
          +t.ts - now > 1000 ||
          now - Number(t.ts) > 15000
        )
          continue
        times.set(id, +t.ts)
        prices.set(id, +t.last)
        const move = marketMove(id, now)
        if (move.observedMovePct != null) {
          moves.set(id, move.observedMovePct)
          anchors.set(id, move.anchorAt!)
        }
      }
      for (const id of hidden) {
        const ticks = feed.books.get(id)?.ticks ?? [],
          last = feed.books.get(id)?.latest
        if (!last || now - last.ts > 15000 || last.ts - now > 1000) continue
        times.set(id, last.ts)
        prices.set(id, last.price)
        const first = ticks.find((x) => x.ts >= last.ts - 305000)
        if (first && last.ts - first.ts >= 290000) {
          moves.set(id, 100 * (last.price / first.price - 1))
          anchors.set(id, first.ts)
        }
      }
      for (const id of ids) {
        const price = prices.get(id),
          ref = refs.get(id),
          book = feed.books.get(id)
        const session =
          sessionOf(id, now) ??
          (assets.get(id) === 'stock' ? 'unknown' : 'continuous')
        const readings: Reading[] = []
        const card: Monitor = {
          benchmark: ref ?? undefined,
          override: overrides[id],
          reference: ref
            ? ref.mode +
              ' ' +
              ref.ids
                .map(
                  (x, i) =>
                    x.split('-')[0] +
                    (ref.weights && ref.ids.length > 1
                      ? '×' + ref.weights[i]
                      : ''),
                )
                .join('/') +
              (ref.lookback ? ' · ' + ref.lookback + '×5m' : '')
            : '',
          status: !price ? 'stale' : !ref ? 'missing' : 'warming',
          session,
          readings,
          flowReady: false,
        }
        const marketMoves = ids
          .filter((x) => assets.get(x) === assets.get(id))
          .map((x) => moves.get(x))
          .filter((x): x is number => x != null)
        const count = marketMoves.length
        card.market =
          count < 2
            ? 'unknown'
            : marketMoves.filter((x) => x > 0).length / count >= 2 / 3
              ? 'up'
              : marketMoves.filter((x) => x < 0).length / count >= 2 / 3
                ? 'down'
                : 'mixed'
        cards[id] = card
        if (!price) continue
        const s: State = states.get(id) ?? { points: [], bases: new Map() }
        states.set(id, s)
        const cutover = feed.cutovers.get(id) ?? 0
        if (now - cutover < 60 * minute) {
          states.delete(id)
          card.status = 'stale'
          continue
        }
        const oi = currentOi(id, now)
        const freshTrade = book?.trades[book.trades.length - 1]
        s.tradeStart =
          freshTrade && now - freshTrade.at < 2 * minute
            ? Math.max(book!.started, s.tradeStart ?? now)
            : undefined
        const point = { at: now, price, oi, volume: book?.volume ?? 0 }
        if (book) book.volume = 0
        const history = feed.history.get(id)
        const stamp = history?.[0]?.[0]
        if (
          stamp &&
          now - Number(stamp) < 10 * minute &&
          s.coilStamp !== stamp &&
          history &&
          oi
        ) {
          s.coilStamp = stamp
          const closed = history.filter((r) => r[8] === '1').slice(0, 100)
          const coil = coilOf(closed)
          if (
            coil &&
            coil.quieterThan >= 0.9 &&
            coil.recent <= coil.typical * 0.8 &&
            oi
          ) {
            const range = closed.slice(0, 24)
            const start = +range[23][0]
            s.lastCoilAt = now
            s.coil ??= {
              at: start,
              baselineOi: historicalOi(id, start),
              baselineVolume: range.reduce((n, r) => n + Number(r[7]), 0),
              low: Math.min(...closed.slice(0, 24).map((r) => +r[3])),
              high: Math.max(...closed.slice(0, 24).map((r) => +r[2])),
              volume: 0,
              oi,
            }
          }
        }
        const recent = s.points.filter((p) => now - p.at <= 15 * minute)
        if (
          recent.length >= 30 &&
          now - recent[0].at >= 870000 &&
          now - recent[recent.length - 1].at <= 45000
        )
          card.bounds = [
            Math.min(...recent.map((p) => p.price)),
            Math.max(...recent.map((p) => p.price)),
          ]
        if (s.points.length && now - s.points[s.points.length - 1].at > 45000)
          s.coil = undefined
        if (s.coil && oi) {
          s.coil.baselineOi ??= historicalOi(id, s.coil.at)
          const r = updateCoil(s.coil, point)
          if (
            now - (s.coil.returned ?? s.coil.brokenAt ?? s.lastCoilAt ?? 0) >
            15 * minute
          )
            s.coil = undefined
          else if (r.kind !== 'coil') readings.push(r)
        }
        flows(s, id, point, readings, market.momentumBaseline[id]?.sigma)
        if (book && now - book.started >= 21 * minute) {
          card.flowReady =
            book.trades.length >= 21 &&
            now - book.trades[book.trades.length - 1].at < 2 * minute
          const hit = absorption(book.trades, now)
          if (hit) readings.push(hit)
        }
        if (session !== 'continuous' && session !== 'unknown') {
          const live = market.klineData[id] ?? []
          const older = feed.priorSessions.get(id) ?? []
          const bars = [
            ...live,
            ...older.filter(
              (x) => +x[0] < Number(live[live.length - 1]?.[0] ?? Infinity),
            ),
          ].filter(
            (r) =>
              r[8] === '1' &&
              +r[0] >= cutover &&
              candleSession(id, +r[0]) === session,
          )
          const bases = s.bases.get(session) ?? []
          s.bases.set(session, bases)
          const basis = getOkxBasis(id)?.percent
          if (bars.length && now - Number(bars[0][0]) <= 30 * minute) {
            const hit = sessionReading(bars, basis, bases)
            if (hit) readings.push(hit)
          }
          if (basis != null && now - (s.lastBasis ?? 0) >= minute) {
            bases.push(basis)
            if (bases.length > 240) bases.shift()
            s.lastBasis = now
          }
        }
        if (!ref) continue
        const dailyAt = (x: string) =>
          market.dailyStatsOpenTime[x] === openTime &&
          now - market.dailyStatsAt[x] < 2 * 3600000
            ? market.dailyStats[x]?.return30d
            : undefined
        const daily = dailyAt(id)
        const dailyPeers = peerInstIdsOf(id, useWatchlistStore.getState())
          .map(dailyAt)
          .filter((v): v is number => v != null && Number.isFinite(v))
        const oldDaily =
          daily != null &&
          dailyPeers.length >= 8 &&
          market.benchmarkDaily &&
          market.benchmarkDailyOpenTime === openTime
            ? daily - medianOf(dailyPeers)!
            : undefined
        const bench30 = referenceMove(
          ref,
          ref.ids.map((x) => dailyAt(x) ?? feed.daily.get(x) ?? NaN),
        )
        if (daily != null && bench30 != null)
          card.daily =
            ref.mode === 'ratio'
              ? 100 * ((100 + daily) / (100 + bench30) - 1)
              : daily - bench30
        const legs = [id, ...ref.ids]
        const sessions = legs.map((x) => sessionOf(x, now) ?? 'continuous')
        const key =
          sessions.join('/') +
          legs
            .map(
              (x) =>
                feed.history.get(x)?.[0]?.[0] + '-' + feed.returns.get(x)?.size,
            )
            .join('/')
        if (matched.get(id)?.key !== key)
          matched.set(id, {
            key,
            data: matchSessions(id, ref, feed.returns, now),
          })
        const valid =
          aligned(legs, times) &&
          aligned(legs, anchors, 10000) &&
          legs.every(
            (x) =>
              Number(feed.history.get(x)?.[0]?.[0]) > now - 15 * minute &&
              now - (feed.cutovers.get(x) ?? 0) > 100 * 5 * minute,
          )
        const result = valid
          ? compareReference(id, ref, matched.get(id)!.data, moves)
          : null
        const input = readSignalInput(id, { now })
        const peers = peerInstIdsOf(id, useWatchlistStore.getState())
          .filter((x) => moves.has(x))
          .sort()
        const board =
          peers.length >= 8 &&
          aligned(peers, times) &&
          aligned(peers, anchors, 10000)
            ? medianOf(peers.map((x) => moves.get(x)!))
            : null
        const move = moves.get(id)
        const old =
          board == null ||
          move == null ||
          !(input.betaBaseline?.sigma ?? input.momentumBaseline?.sigma)
            ? null
            : strengthSignal(
                {
                  pricePercent: move,
                  boardPercent: board,
                  baseline: input.momentumBaseline,
                  betaBaseline: input.betaBaseline,
                },
                currentMessages(),
              )?.direction
        const previous =
          old === null ? null : old === 'up' ? 1 : old === 'down' ? -1 : 0
        card.status = result
          ? 'ready'
          : !moves.has(id) || ref.ids.some((x) => !moves.has(x))
            ? 'stale'
            : 'warming'
        card.comparison = comparisonOf(previous, result?.side ?? null)
        const oldBeta = input.betaBaseline?.beta ?? 1
        card.pair = {
          oldSide: previous,
          newSide: result?.side ?? null,
          ref: { ...ref, version: 2 },
          sessions,
          daily: card.daily,
          oldDaily,
          beta: result?.beta ?? 1,
          z: result?.z,
          excess: result?.excess,
          oldBeta,
          oldPeers: peers,
          oldExcess: previous != null ? move! - oldBeta * board! : undefined,
        }
        if (ref.ids.some((x) => !cats.has(x))) card.status = 'missing'
        if (result?.side) {
          const pairDuplicate =
            ref.mode === 'ratio' &&
            id.startsWith('XAG-') &&
            refs.get(ref.ids[0])?.mode === 'ratio'
          if (!pairDuplicate)
            readings.push({
              kind: 'relative',
              evidence: {
                type: 'relative',
                excess: result.excess,
                z: result.z,
                ratio: ref.mode === 'ratio',
              },
              side: result.side,
              window: 5,
              detail:
                card.reference +
                ' · ' +
                result.excess.toFixed(2) +
                '% · ' +
                result.z.toFixed(1) +
                'σ · β ' +
                result.beta.toFixed(2),
            })
        }
      }
      recordObservations(cards, prices, assets, now, times)
      const prior = useObservations.getState().cards
      for (const id of ids)
        if (JSON.stringify(cards[id]) === JSON.stringify(prior[id]))
          cards[id] = prior[id]
      useObservations.setState({ cards })
    }
    const timer = setInterval(tick, 5000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [ids, overrides, instruments, enabled, openTime])
}
