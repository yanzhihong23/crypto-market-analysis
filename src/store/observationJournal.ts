import { create } from 'zustand'

import { MIN_RELATIVE_EXCESS } from '../utils/backdrop'
import {
  comparisonOf,
  aligned,
  benchmarkOutcome,
  minute,
  type Reading,
  type Reference,
  type Override,
  type ModelPair,
} from '../utils/observation'
import {
  ALL_HORIZONS,
  HORIZON_MS,
  type HorizonOutcomes,
} from '../utils/signalAnalytics'

export interface Observation extends Reading {
  id: string
  instId: string
  at: number
  lastAt: number
  endedAt?: number
  version: 1 | 2
  refEntry?: number[]
  lastRef?: number[]
  relativeMax?: number
  relativeMin?: number
  refGapAt?: number
  reference: string
  asset: string
  session: string
  market?: string
  price: number
  comparison?: string
  pair?: ModelPair
  outcomes: HorizonOutcomes
  max: number
  min: number
  sampleAt: number
  gap?: boolean
  gapAt?: number
  lastPrice?: number
  lastQuoteAt?: number
  firstExitAt?: number
  bounds?: [number, number]
}

export interface Monitor {
  benchmark?: Reference
  override?: Override
  readings: Reading[]
  reference: string
  status: 'ready' | 'warming' | 'missing' | 'stale'
  session: string
  market?: string
  daily?: number
  flowReady: boolean
  bounds?: [number, number]
  comparison?: string
  pair?: ModelPair
}

const enabledKey = 'vigil-observations-enabled'
function isEnabled() {
  try {
    return localStorage.getItem(enabledKey) !== '0'
  } catch {
    return true
  }
}

export function setObservationEnabled(enabled: boolean) {
  try {
    localStorage.setItem(enabledKey, enabled ? '1' : '0')
  } catch {
    useObservations.setState({ volatile: true })
  }
  if (!enabled) {
    for (const row of running.values()) {
      row.endedAt = row.lastAt
      dirty.add(row.id)
    }
    running.clear()
    flushObservations()
  }
  useObservations.setState({ enabled, cards: {} })
}

export const useObservations = create<{
  enabled: boolean
  cards: Record<string, Monitor>
  revision: number
  volatile: boolean
}>(() => ({ enabled: isEnabled(), cards: {}, revision: 0, volatile: false }))
const rows = new Map<string, Observation>()
const running = new Map<string, Observation>()
const pending = new Set<Observation>()
const dirty = new Set<string>()
let database: IDBDatabase | undefined
let loading: Promise<void> | undefined
const limit = 10000
const volatile = () => {
  database = undefined
  useObservations.setState({ volatile: true })
}
const refresh = () =>
  useObservations.setState((s) => ({ revision: s.revision + 1 }))
const keyFor = (r: Observation) =>
  [
    r.version,
    r.instId,
    r.kind,
    r.side,
    r.reference,
    r.flowSide,
    r.origin,
    r.pair?.oldSide,
    r.pair?.newSide,
    r.pair?.sessions?.join(),
    r.pair?.oldSide != null ? r.pair.oldPeers?.join() : '',
  ].join('|')

export function loadObservations() {
  return (loading ??= new Promise<void>((resolve) => {
    const failed = () => {
      volatile()
      resolve()
    }
    try {
      const req = indexedDB.open('vigil-observations', 1)
      req.onupgradeneeded = () =>
        req.result.createObjectStore('events', { keyPath: 'id' })
      req.onerror = failed
      req.onsuccess = () => {
        database = req.result
        database.onversionchange = () => {
          database?.close()
          volatile()
        }
        const all = database
          .transaction('events')
          .objectStore('events')
          .getAll()
        all.onerror = failed
        all.onsuccess = () => {
          const now = Date.now()
          for (const r of all.result as Observation[]) {
            rows.set(r.id, r)
            if (
              useObservations.getState().enabled &&
              !r.endedAt &&
              now - r.lastAt < 30000
            )
              running.set(keyFor(r), r)
            else if (!r.endedAt) {
              r.endedAt = r.lastAt
              dirty.add(r.id)
            }
            if (now - r.at <= HORIZON_MS.h4) pending.add(r)
          }
          refresh()
          resolve()
        }
      }
    } catch {
      failed()
    }
  }))
}

export function flushObservations() {
  if (!dirty.size) return
  const removed: string[] = []
  if (rows.size > limit) {
    const drop = [...rows.values()]
      .filter((x) => x.endedAt)
      .sort((a, b) => a.at - b.at)
      .slice(0, rows.size - limit)
    for (const r of drop) {
      rows.delete(r.id)
      pending.delete(r)
      removed.push(r.id)
    }
  }
  if (database)
    try {
      const tx = database.transaction('events', 'readwrite')
      tx.onabort = volatile
      const store = tx.objectStore('events')
      removed.forEach((id) => store.delete(id))
      dirty.forEach((id) => {
        if (rows.has(id)) store.put(rows.get(id))
      })
    } catch {
      volatile()
    }
  dirty.clear()
  refresh()
}

export function clearObservations() {
  lastSample = -1
  coverage = []
  try {
    localStorage.removeItem(coverageKey)
  } catch {
    useObservations.setState({ volatile: true })
  }
  if (database) {
    const tx = database.transaction('events', 'readwrite')
    tx.onabort = volatile
    tx.objectStore('events').clear()
  }
  rows.clear()
  pending.clear()
  running.clear()
  dirty.clear()
  refresh()
}

export const observationRows = () =>
  [...rows.values()].sort((a, b) => b.at - a.at)

function referencePrices(
  id: string,
  pair: ModelPair,
  prices: Map<string, number>,
  times?: Map<string, number>,
) {
  if (times && !aligned([id, ...pair.ref.ids], times)) return
  const values = pair.ref.ids.map((x) => prices.get(x) ?? NaN)
  return values.every((v) => v > 0) ? values : undefined
}

export function recordObservations(
  cards: Record<string, Monitor>,
  prices: Map<string, number>,
  assets: Map<string, string>,
  now: number,
  times?: Map<string, number>,
) {
  if (!useObservations.getState().enabled) return
  const live = new Set<string>()
  sampleCoverage(cards, now)
  for (const [instId, card] of Object.entries(cards)) {
    const price = prices.get(instId)
    if (!price) continue
    const readings = card.readings.slice()
    if (
      card.pair?.oldSide &&
      !card.pair.newSide &&
      !readings.some((r) => r.kind === 'relative')
    )
      readings.push({
        kind: 'relative',
        side: card.pair.oldSide,
        detail: 'legacy',
        window: 5,
      })
    for (const r of readings) {
      const pair = r.kind === 'relative' ? card.pair : undefined
      const refEntry = pair
        ? referencePrices(instId, pair, prices, times)
        : undefined
      const entry: Observation = {
        ...r,
        version: 2,
        pair,
        refEntry,
        instId,
        at: now,
        lastAt: now,
        id: '',
        asset: assets.get(instId) ?? 'unknown',
        session: card.session,
        market: card.market,
        price,
        reference: r.kind === 'relative' ? card.reference : '',
        bounds: card.bounds,
        comparison: r.kind === 'relative' ? card.comparison : undefined,
        outcomes: {},
        max: price,
        min: price,
        sampleAt: now,
      }
      const key = keyFor(entry)
      live.add(key)
      const prior = running.get(key)
      if (prior && now - prior.lastAt < 30000) {
        prior.lastAt = now
        if (now % 30000 < 5000) dirty.add(prior.id)
        continue
      }
      if (prior) {
        prior.endedAt = prior.lastAt
        dirty.add(prior.id)
      }
      entry.id = now + '|' + key
      rows.set(entry.id, entry)
      running.set(key, entry)
      pending.add(entry)
      dirty.add(entry.id)
    }
  }
  for (const [key, row] of running) {
    if (live.has(key)) continue
    row.endedAt = row.lastAt
    running.delete(key)
    dirty.add(row.id)
  }
  for (const row of pending) {
    const price = prices.get(row.instId)
    if (now - row.at > HORIZON_MS.h4 + 15000) {
      pending.delete(row)
      continue
    }
    if (!price) continue
    if (now - row.sampleAt > 15000) {
      row.gap = true
      row.gapAt ??= row.sampleAt + 15000
      dirty.add(row.id)
    }
    if (
      row.bounds &&
      !row.firstExitAt &&
      (price > row.bounds[1] || price < row.bounds[0])
    ) {
      row.firstExitAt = now
      dirty.add(row.id)
    }
    const current = row.pair
      ? referencePrices(row.instId, row.pair, prices, times)
      : undefined
    if (row.pair && !current) row.refGapAt ??= now
    const relative = (p: number, legs?: number[]) =>
      row.pair && row.refEntry && legs
        ? benchmarkOutcome(
            row.pair,
            row.refEntry,
            legs,
            100 * (p / row.price - 1),
          )
        : undefined
    for (const h of ALL_HORIZONS) {
      const targetAt = row.at + HORIZON_MS[h]
      if (
        row.outcomes[h] ||
        now < targetAt ||
        targetAt - row.sampleAt > 15000 ||
        row.sampleAt > targetAt
      )
        continue
      const observedAt =
        now === targetAt
          ? (times?.get(row.instId) ?? now)
          : (row.lastQuoteAt ?? row.sampleAt)
      if (observedAt > targetAt || targetAt - observedAt > 15000) continue
      const prior = now === targetAt ? price : (row.lastPrice ?? row.price)
      const up = (Math.max(prior, row.max) / row.price - 1) * 100,
        down = (1 - Math.min(prior, row.min) / row.price) * 100
      const paired = relative(prior, now === targetAt ? current : row.lastRef)
      const hi = Math.max(row.relativeMax ?? 0, paired?.relative ?? 0)
      const lo = Math.min(row.relativeMin ?? 0, paired?.relative ?? 0)
      row.outcomes[h] = {
        ...paired,
        range: up + down,
        ...(paired && (!row.refGapAt || row.refGapAt > targetAt)
          ? { relativeMax: hi, relativeMin: lo }
          : {}),
        ret: 100 * (prior / row.price - 1),
        mfe: row.side < 0 ? down : up,
        mae: row.side < 0 ? up : down,
        targetAt,
        observedAt,
        coverage: 'partial',
        resolutionMs: 5000,
        source: 'quote',
      }
      dirty.add(row.id)
    }
    const rel = relative(price, current)
    if (rel) {
      row.relativeMax = Math.max(row.relativeMax ?? 0, rel.relative)
      row.relativeMin = Math.min(row.relativeMin ?? 0, rel.relative)
    }
    row.lastRef = current
    row.max = Math.max(row.max, price)
    row.min = Math.min(row.min, price)
    row.lastQuoteAt = times?.get(row.instId) ?? now
    row.lastPrice = price
    row.sampleAt = now
    if (now % 30000 < 5000) dirty.add(row.id)
  }
  flushObservations()
}

interface Coverage {
  instId: string
  reference: string
  hour: number
  counts: Record<string, number>
  dailyCounts?: Record<string, number>
  lastMinute?: number
  daily?: number
  oldDaily?: number
}
const coverageKey = 'vigil-observation-coverage-v2'
function loadCoverage(): Coverage[] {
  try {
    const value = JSON.parse(localStorage.getItem(coverageKey) ?? '[]')
    return Array.isArray(value)
      ? value.filter((r) => r?.counts && Number.isFinite(r.hour))
      : []
  } catch {
    return []
  }
}
let coverage = loadCoverage()
let lastSample = 0

export const coverageRows = () => coverage
function sampleCoverage(cards: Record<string, Monitor>, now: number) {
  const bucket = Math.floor(now / minute)
  if (bucket === lastSample) return
  lastSample = bucket
  const hour = Math.floor(now / 3600000) * 3600000
  coverage = coverage.filter((r) => r.hour >= hour - 7 * 24 * 60 * minute)
  for (const [instId, c] of Object.entries(cards)) {
    const reference = c.reference
    if (!reference) continue
    let row = coverage.find(
      (r) =>
        r.hour === hour && r.instId === instId && r.reference === reference,
    )
    if (!row) {
      row = { hour, instId, reference, counts: {} }
      coverage.push(row)
    }
    if (row.lastMinute === bucket) continue
    row.lastMinute = bucket
    const dailySide = (v?: number) =>
      v == null ? null : Math.abs(v) >= MIN_RELATIVE_EXCESS ? Math.sign(v) : 0
    const dailyKey = comparisonOf(
      dailySide(c.pair?.oldDaily),
      dailySide(c.daily),
    )
    row.dailyCounts ??= {}
    row.dailyCounts[dailyKey] = (row.dailyCounts[dailyKey] ?? 0) + 1
    row.daily = c.daily
    row.oldDaily = c.pair?.oldDaily
    const k = c.comparison ?? 'missing'
    row.counts[k] = (row.counts[k] ?? 0) + 1
  }
  try {
    localStorage.setItem(coverageKey, JSON.stringify(coverage))
  } catch {
    useObservations.setState({ volatile: true })
  }
  refresh()
}
