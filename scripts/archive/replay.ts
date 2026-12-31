import type { Messages } from '../../src/i18n/en'
import type { OkxKline } from '../../src/types/okx'
import {
  computeOutcomesFromKlines,
  HORIZON_MS,
  type SignalSample,
} from '../../src/utils/signalAnalytics'
import {
  runBacktest,
  type ReplayFrame,
  type SymbolHistory,
} from '../../src/utils/signalBacktest'
import type { SignalKind } from '../../src/utils/signals'

import { archiveContract as profile, requiredByRule } from './contract'
import type {
  ArchiveFact,
  ArchiveMode,
  ArchiveReader,
  ArchiveSeries,
} from './reader'

const minute = 60_000
const step = 5 * minute
const day = 1440 * minute
type Dataset = keyof typeof profile.history
type Window = { series: ArchiveSeries; rows: Map<number, ArchiveFact> }
const gridKinds = (Object.keys(requiredByRule) as SignalKind[]).filter(
  (k) => requiredByRule[k].status === 'grid',
)

export interface ReplayOptions {
  fromMs: number
  toMs: number
  delayMs: number
  mode: ArchiveMode
  lagMs?: number
  coverage: 'strict' | 'available'
  symbols?: string[]
}

function field(f: ArchiveFact, key: string) {
  const v = f.payload?.[key]
  if (typeof v !== 'string' || !v.length || !Number.isFinite(Number(v)))
    throw Error('Invalid ' + key)
  return v
}

function bar(f: ArchiveFact): OkxKline {
  return [
    String(f.event_ms),
    field(f, 'open'),
    field(f, 'high'),
    field(f, 'low'),
    field(f, 'close'),
    field(f, 'volume'),
    field(f, 'volumeCcy'),
    field(f, 'volumeQuote'),
    '1',
  ]
}

// Retain the visible version per grid point. Late corrections only replace that point.
function apply(window: Window, fact: ArchiveFact) {
  if (fact.subkey !== '') throw Error('Grid rows must have an empty subkey')
  if (fact.state === 'withdrawn') window.rows.delete(fact.event_ms)
  else window.rows.set(fact.event_ms, fact)
}

function duration(key: Dataset, series: ArchiveSeries) {
  if (key === 'settlement') {
    // Never infer a schedule from past gaps. An irregular series needs a calendar.
    const match = /^([1-9]\d?)h$/.exec(series.interval)
    return match ? Number(match[1]) * 60 * minute : 0
  }
  return key === 'daily' || key === 'dailyOi' ? day : step
}

function historyAt(w: Window, key: Dataset, close: number) {
  const length = profile.history[key]
  const width = duration(key, w.series)
  if (!width) return []
  const shift = key === 'dailyOi' ? 8 * 60 * minute : 0
  const end = Math.floor((close + shift) / width) * width - shift
  const first = end - width * (length - 1)
  for (const [ts, row] of w.rows) if (row.end_ms < first) w.rows.delete(ts)
  const rows = [...w.rows.values()]
    .filter((r) => r.end_ms <= end)
    .sort((a, b) => a.end_ms - b.end_ms)
  if (
    rows.length !== length ||
    rows.some(
      (r, i) =>
        r.end_ms !== first + i * width ||
        (key !== 'settlement' && r.event_ms !== r.end_ms - width),
    )
  )
    return []
  return rows
}

function historyFor(id: string, inputs: Map<Dataset, ArchiveFact[]>) {
  const get = (key: Dataset) => inputs.get(key) ?? []
  const oi = (key: Dataset) =>
    get(key).map((r): [string, string, string, string] => [
      String(r.end_ms),
      field(r, 'oi'),
      field(r, 'oiCcy'),
      field(r, 'oiUsd'),
    ])
  const ratio = (key: Dataset) =>
    get(key).map((r): [string, string] => [String(r.end_ms), field(r, 'ratio')])
  const history: SymbolHistory = {
    instId: id,
    klines5m: get('candle5m').map(bar),
    klines1d: get('daily').map(bar),
    oi5m: oi('oi5m'),
    oi1d: oi('dailyOi'),
    taker5m: get('taker5m').map((r) => [
      String(r.end_ms),
      field(r, 'sellVol'),
      field(r, 'buyVol'),
    ]),
    ratio5m: ratio('ratio5m'),
    contractRatio5m: ratio('contractRatio5m'),
    eliteRatio5m: ratio('eliteRatio5m'),
    funding: get('settlement').map((r) => ({
      fundingTime: String(r.end_ms),
      fundingRate: field(r, 'fundingRate'),
      realizedRate: r.payload?.realizedRate ?? undefined,
    })),
  }
  return history
}

function counts() {
  return {
    expected: 0,
    evaluated: 0,
    missing: {} as Record<string, number>,
    eligibleByKind: Object.fromEntries(gridKinds.map((k) => [k, 0])),
  }
}
type ResultSample = SignalSample & {
  decisionMs: number
  entryMs: number
  entryPrice?: number
}

// Labels use a separate pass over the final 1m snapshot. They cannot feed features.
async function label(reader: ArchiveReader, samples: ResultSample[]) {
  const windows = new Map<string, Map<number, OkxKline | null>>()
  const ids = new Map(
    reader.series
      .filter((s) => s.dataset === 'candle1m')
      .map((s) => [s.series_id, s.inst_ids]),
  )
  if (
    !ids.size ||
    !samples.length ||
    !reader.manifest.modes.includes('historical')
  )
    return
  // Only retain minutes requested by actual signals.
  for (const sample of samples)
    for (
      let t = sample.entryMs;
      t < sample.entryMs + HORIZON_MS.h4;
      t += minute
    ) {
      if (!windows.has(sample.instId)) windows.set(sample.instId, new Map())
      windows.get(sample.instId)!.set(t, null)
    }
  for await (const { fact } of reader.changes('historical', 0)) {
    if (!ids.has(fact.series_id) || fact.state !== 'final') continue
    for (const id of ids.get(fact.series_id)!) {
      const slot = windows.get(id)
      if (!slot?.has(fact.event_ms)) continue
      if (slot.get(fact.event_ms))
        throw Error('Overlapping minute series: ' + id)
      slot.set(fact.event_ms, bar(fact))
    }
  }
  for (const sample of samples) {
    const bars: OkxKline[] = []
    for (
      let t = sample.entryMs;
      t < sample.entryMs + HORIZON_MS.h4;
      t += minute
    ) {
      const row = windows.get(sample.instId)?.get(t)
      if (row) bars.push(row)
    }
    if (bars[0]?.[0] !== String(sample.entryMs)) continue
    sample.entryPrice = Number(bars[0][1])
    sample.outcomes = computeOutcomesFromKlines(
      {
        at: sample.entryMs,
        triggerPrice: sample.entryPrice,
        direction: sample.direction,
      },
      bars,
      reader.manifest.labels_until_ms,
      minute,
    )
  }
}

export async function replayArchive(
  reader: ArchiveReader,
  t: Messages,
  o: ReplayOptions,
) {
  const { fromMs, toMs, mode, delayMs, coverage } = o
  if (
    !Number.isSafeInteger(fromMs) ||
    !Number.isSafeInteger(toMs) ||
    toMs - fromMs > 366 * day ||
    fromMs < reader.manifest.from_ms ||
    toMs > reader.manifest.to_ms ||
    fromMs >= toMs ||
    fromMs % step !== 0 ||
    toMs % step !== 0 ||
    !Number.isSafeInteger(delayMs) ||
    delayMs < 0 ||
    delayMs >= step
  )
    throw Error(
      'Expected up to 366 days on a bounded 5m grid and 0 <= delay-ms < 300000',
    )
  const windows = new Map<string, Window>()
  const symbols = new Set<string>()
  for (const s of reader.series) {
    for (const id of s.inst_ids) symbols.add(id)
    if (
      Object.hasOwn(profile.history, s.dataset) &&
      duration(s.dataset as Dataset, s)
    )
      windows.set(s.series_id, { series: s, rows: new Map() })
  }
  const benchmarkDeclared = reader.series.some(
    (s) =>
      s.dataset === 'candle5m' &&
      s.benchmark &&
      s.subject === profile.benchmark,
  )
  const requested = o.symbols ?? [...symbols].sort()
  if (
    new Set(requested).size !== requested.length ||
    !requested.length ||
    requested.some((id) => !symbols.has(id))
  )
    throw Error('Unknown archive symbol')
  const stats = Object.fromEntries(requested.map((id) => [id, counts()]))
  const memory: ReplayFrame['memory'] = new Map()
  const streak = new Map<string, number>()
  const samples: ResultSample[] = []
  const it = reader.changes(mode, o.lagMs)
  try {
    let next = await it.next()
    for (
      let close = fromMs - profile.stateWarmupMs + step;
      close <= toMs;
      close += step
    ) {
      const decisionMs = close + delayMs
      while (!next.done && next.value.atMs <= decisionMs) {
        const fact = next.value.fact
        const w = windows.get(fact.series_id)
        if (w) apply(w, fact)
        next = await it.next()
      }
      const data = new Map<string, Map<Dataset, ArchiveFact[]>>()
      for (const w of windows.values()) {
        const s = w.series
        const key = s.dataset as Dataset
        // Daily grids cover the last closed session between settlements.
        const shift = key === 'dailyOi' ? 8 * 60 * minute : 0
        const current =
          key === 'daily' || key === 'dailyOi'
            ? Math.floor((close + shift) / day) * day - shift
            : close
        if (
          key === 'settlement'
            ? close < s.from_ms || close >= s.to_ms
            : current <= s.from_ms || current > s.to_ms
        )
          continue
        const rows = historyAt(w, key, close)
        for (const id of s.inst_ids) {
          if (!data.has(id)) data.set(id, new Map())
          const sources = data.get(id)!
          if (sources.has(key))
            throw Error('Multiple active series for ' + id + ' ' + key)
          sources.set(key, rows)
        }
      }
      const histories = [...data].map(([id, inputs]) => historyFor(id, inputs))
      const board =
        histories.filter((h) => h.klines5m.length).length >=
        profile.minBoardSymbols
      const btc = benchmarkDeclared ? data.get(profile.benchmark) : undefined
      const eligible = new Map<string, Set<SignalKind>>()
      const mature = new Set<string>()
      for (const id of requested) {
        const sources = data.get(id)
        const has = (key: string) =>
          key === 'board'
            ? board
            : key === 'btc5m'
              ? !!btc?.get('candle5m')?.length
              : !!sources?.get(key as Dataset)?.length
        const available = gridKinds.filter((k) =>
          requiredByRule[k].required.every(has),
        )
        const missing = Object.keys(profile.history).filter((key) => !has(key))
        if (!board) missing.push('board')
        if (!has('btc5m')) missing.push('btc5m')
        if (!btc?.get('daily')?.length) missing.push('btcDaily')
        const ok =
          has('candle5m') && (coverage === 'available' || !missing.length)
        const prior = streak.get(id) ?? 0
        if (ok) {
          eligible.set(id, new Set(available))
          streak.set(id, prior + 1)
          if (prior * step >= profile.stateWarmupMs) mature.add(id)
        } else {
          streak.delete(id)
          memory.delete(id)
        }
        if (close <= fromMs) continue
        const c = stats[id]
        c.expected++
        if (ok && !mature.has(id)) missing.push('stateWarmup')
        for (const key of missing) c.missing[key] = (c.missing[key] ?? 0) + 1
        if (mature.has(id)) c.evaluated++
        if (mature.has(id)) for (const k of available) c.eligibleByKind[k]++
      }
      if (!eligible.size) continue
      for (const sample of runBacktest(histories, t, {
        frame: { closeMs: close, eligible, memory },
      })) {
        if (close > fromMs && mature.has(sample.instId))
          samples.push({
            ...sample,
            decisionMs,
            entryMs: Math.ceil(decisionMs / minute) * minute,
          })
      }
    }
  } finally {
    await it.return(undefined)
  }
  await label(reader, samples)
  return {
    stats: Object.fromEntries(
      Object.entries(stats).map(([id, c]) => [
        id,
        {
          ...c,
          coverage: c.expected ? c.evaluated / c.expected : null,
        },
      ]),
    ),
    samples,
    unsupported: Object.keys(requiredByRule).filter(
      (k) => !gridKinds.includes(k as SignalKind),
    ),
  }
}
