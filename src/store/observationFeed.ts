import { dailyStatsOf } from '../utils/klineStats'
import { dailyBarOf } from '../utils/session'
import { fetchOkxHistoryKlines, fetchOkxKlines, fetchOkxSplits } from '../apis'
import { Period, type OkxKline } from '../types/okx'
import {
  addTrade,
  minute,
  returnsByTime,
  type Trade,
  type TradeBucket,
} from '../utils/observation'

import { useWatchlistStore } from './useWatchlistStore'
import { getBackgroundMode, onBackgroundModeChange } from './backgroundMode'

export interface Book {
  trades: TradeBucket[]
  recent: Set<string>
  volume: number
  latest?: { ts: number; price: number }
  ticks: { ts: number; price: number }[]
  started: number
}

export function observationFeed(
  ids: string[],
  hidden: string[],
  contracts: Map<string, number>,
  books: Map<string, Book>,
) {
  let controller = new AbortController()
  for (const id of books.keys())
    if (!ids.includes(id) && !hidden.includes(id)) books.delete(id)
  const returns = new Map<string, Map<number, number>>()
  const history = new Map<string, OkxKline[]>()
  const daily = new Map<string, number>()
  const priorSessions = new Map<string, OkxKline[]>()
  const cutovers = new Map<string, number>()
  let universe = [...new Set([...hidden, ...ids])]
  let socket: WebSocket | undefined,
    lastMessage = 0,
    lastLoad = 0,
    running = false
  let lastContext = 0
  const load = async () => {
    if (
      running ||
      Date.now() - lastLoad < 5 * minute ||
      getBackgroundMode() !== 'active'
    )
      return
    const signal = controller.signal
    running = true
    lastLoad = Date.now()
    try {
      for (const id of universe) {
        if (signal.aborted) break
        try {
          const rows = await fetchOkxKlines(
            { instId: id, period: Period.MINUTE_5, limit: 300 },
            { signal },
          )
          if (!rows?.length || !universe.includes(id)) continue
          const previous = history.get(id) ?? []
          const merged = [
            ...rows,
            ...previous.filter((r) => +r[0] < +rows[rows.length - 1][0]),
          ].slice(0, 2400)
          history.set(id, merged)
          returns.set(id, returnsByTime(merged, Date.now() - 5 * minute))
        } catch {
          continue
        }
      }
      if (Date.now() - lastContext >= 60 * minute) {
        lastContext = Date.now()
        for (const id of universe) {
          if (signal.aborted) break
          const options = { signal }
          try {
            if (hidden.includes(id)) {
              daily.delete(id)
              const res = await fetchOkxKlines(
                {
                  instId: id,
                  period: dailyBarOf(useWatchlistStore.getState().openTime),
                  limit: 40,
                },
                options,
              )
              const stats = dailyStatsOf(res)
              if (stats) daily.set(id, stats.return30d)
            }
            if (!/^(MU|NVDA|SNDK|SKHYNIX)-/.test(id)) continue
            const splits = await fetchOkxSplits(id)
            cutovers.set(id, Math.max(0, ...splits.map((s) => s.cutoverMs)))
            const long = history.get(id)
            if (long && long.length < 1800) {
              for (
                let i = 0;
                i < 6 && !signal.aborted && universe.includes(id);
                i++
              ) {
                const tail = long[long.length - 1][0]
                const more = await fetchOkxHistoryKlines(
                  {
                    instId: id,
                    period: Period.MINUTE_5,
                    limit: 300,
                    after: tail,
                  },
                  options,
                )
                const older = more?.filter((x) => +x[0] < +tail)
                if (!older?.length) break
                long.push(...older)
                await new Promise((resolve) => setTimeout(resolve, 200))
              }
              if (universe.includes(id))
                returns.set(id, returnsByTime(long, Date.now() - 5 * minute))
            }
            const sessionBars: OkxKline[] = []
            for (let i = 0; i < 6 && !signal.aborted; i++) {
              const batch: OkxKline[] = await fetchOkxHistoryKlines(
                {
                  instId: id,
                  period: Period.MINUTE_15,
                  limit: 300,
                  after: sessionBars[sessionBars.length - 1]?.[0],
                },
                options,
              )
              if (!batch?.length) break
              sessionBars.push(...batch)
              await new Promise((resolve) => setTimeout(resolve, 200))
            }
            if (universe.includes(id)) priorSessions.set(id, sessionBars)
          } catch {
            continue
          }
        }
      }
    } finally {
      running = false
    }
  }
  function connect() {
    lastMessage = Date.now()
    const ws = new WebSocket('wss://ws.okx.com:8443/ws/v5/public')
    socket = ws
    ws.onopen = () => {
      if (socket !== ws) return
      const args = [
        ...ids.map((instId) => ({ channel: 'trades', instId })),
        ...hidden.map((instId) => ({ channel: 'tickers', instId })),
      ]
      for (let i = 0; i < args.length; i += 40)
        ws.send(
          JSON.stringify({ op: 'subscribe', args: args.slice(i, i + 40) }),
        )
    }
    ws.onmessage = (e) => {
      if (socket !== ws) return
      lastMessage = Date.now()
      if (e.data === 'pong') return
      let msg
      try {
        msg = JSON.parse(e.data)
      } catch {
        return
      }
      const id = msg?.arg?.instId
      if (
        !id ||
        !Array.isArray(msg.data) ||
        !(msg.arg.channel === 'trades' ? ids : hidden).includes(id)
      )
        return
      let b = books.get(id)
      if (!b) {
        b = {
          recent: new Set(),
          trades: [],
          ticks: [],
          volume: 0,
          started: lastMessage,
        }
        books.set(id, b)
      }
      if (msg.arg.channel === 'trades') {
        for (const trade of msg.data as Trade[]) {
          if (
            !trade.tradeId ||
            b.recent.has(trade.tradeId) ||
            Math.abs(lastMessage - Number(trade.ts)) > 15000
          )
            continue
          const ct = contracts.get(id)
          if (
            !ct ||
            !(+trade.sz > 0 && +trade.px > 0) ||
            !Number.isFinite(+trade.ts) ||
            !['buy', 'sell'].includes(trade.side)
          )
            continue
          b.recent.add(trade.tradeId)
          if (b.recent.size > 2048)
            b.recent.delete(b.recent.values().next().value!)
          addTrade(b.trades, trade, ct)
          b.volume += +trade.px * +trade.sz * ct
        }
      } else if (msg.arg.channel === 'tickers') {
        const row = msg.data[0]
        if (!(Number(row?.last) > 0)) return
        b.latest = { ts: Number(row.ts), price: Number(row.last) }
        const ts = Number(row.ts),
          ticks = b.ticks
        if (
          !Number.isFinite(ts) ||
          ts - (ticks[ticks.length - 1]?.ts ?? 0) < 5000
        )
          return
        ticks.push({ ts, price: Number(row.last) })
        while (ticks.length && ts - ticks[0].ts > 315000) ticks.shift()
      }
    }
    ws.onclose = () => {
      if (socket === ws) {
        socket = undefined
        books.clear()
      }
    }
  }
  const tick = () => {
    if (getBackgroundMode() !== 'active') {
      socket?.close()
      return
    }
    void load()
    if (!socket && ids.length) connect()
    else if (Date.now() - lastMessage > 35000) socket?.close()
    else if (
      socket?.readyState === WebSocket.OPEN &&
      Date.now() - lastMessage > 20000
    )
      socket.send('ping')
  }
  const off = onBackgroundModeChange((mode) => {
    if (mode !== 'active') {
      controller.abort()
      socket?.close()
      socket = undefined
      books.clear()
      lastLoad = lastContext = 0
    } else {
      controller = new AbortController()
      tick()
    }
  })
  const timer = setInterval(tick, 10000)
  tick()
  return {
    books,
    history,
    returns,
    daily,
    priorSessions,
    cutovers,
    configure: (
      next: string[],
      refs: string[],
      specs: Map<string, number>,
      resetDaily: boolean,
    ) => {
      const removed = [
        ...ids
          .filter((x) => !next.includes(x))
          .map((instId) => ({ channel: 'trades', instId })),
        ...hidden
          .filter((x) => !refs.includes(x))
          .map((instId) => ({ channel: 'tickers', instId })),
      ]
      const added = [
        ...next
          .filter((x) => !ids.includes(x))
          .map((instId) => ({ channel: 'trades', instId })),
        ...refs
          .filter((x) => !hidden.includes(x))
          .map((instId) => ({ channel: 'tickers', instId })),
      ]
      ids = next
      hidden = refs
      contracts = specs
      universe = [...new Set([...refs, ...next])]
      if (resetDaily) {
        daily.clear()
        lastContext = 0
        lastLoad = 0
      }
      if (!removed.length && !added.length) return
      for (const { instId } of removed) {
        books.delete(instId)
        if (!universe.includes(instId))
          for (const map of [history, daily, returns, priorSessions, cutovers])
            map.delete(instId)
      }
      if (socket?.readyState === WebSocket.OPEN) {
        if (removed.length)
          socket.send(JSON.stringify({ op: 'unsubscribe', args: removed }))
        if (added.length)
          socket.send(JSON.stringify({ op: 'subscribe', args: added }))
      }
      if (added.length) {
        lastLoad = 0
        lastContext = 0
        void load()
      }
    },
    stop: () => {
      off()
      controller.abort()
      clearInterval(timer)
      socket?.close()
      socket = undefined
    },
  }
}
