import {
  ALL_HORIZONS,
  HORIZON_MS,
  type OutcomeHorizon,
  type BoundaryQuotes,
} from '../utils/signalAnalytics'

type Snapshot = { ts: number; price: number }
interface TrackingRow {
  instId: string
  at: number
  edges?: BoundaryQuotes
  quotes: Partial<Record<OutcomeHorizon, Snapshot>>
}
const tracked = new Map<string, TrackingRow>()

const active = new Map<string, Set<string>>()
function index(id: string, instId: string) {
  const set = active.get(instId) ?? new Set<string>()
  set.add(id)
  active.set(instId, set)
}
// Persist only changed events. Rewriting a whole week of snapshots on every
// boundary tick also lets an idle tab overwrite another tab's fresh quotes.
const legacyKey = 'vigil-quote-endpoints-v2'
const prefix = 'vigil-quote-row-v3:'
const retention = 7 * 86400000
const dirty = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined

function merge(id: string, row: TrackingRow) {
  if (
    !row?.quotes ||
    !Number.isFinite(row.at) ||
    Date.now() - row.at >= retention
  )
    return
  const local = tracked.get(id)
  if (!local) {
    tracked.set(id, row)
    if (Date.now() - row.at < HORIZON_MS.h4) index(id, row.instId)
    return
  }
  for (const h of ALL_HORIZONS) {
    const q = row.quotes[h]
    if (q && q.ts > (local.quotes[h]?.ts ?? 0)) local.quotes[h] = q
  }
  for (const key of ['start', ...ALL_HORIZONS] as const) {
    const edge = row.edges?.[key]
    if (!edge) continue
    const edges = (local.edges ??= {})
    const current = edges[key]
    if (!current) edges[key] = edge
    else {
      current.high = Math.max(current.high, edge.high)
      current.low = Math.min(current.low, edge.low)
      current.first = Math.min(current.first, edge.first)
      current.last = Math.max(current.last, edge.last)
    }
  }
}
function restore(id: string, value: string | null) {
  try {
    if (value) merge(id, JSON.parse(value))
    else {
      tracked.delete(id)
      dirty.delete(id)
    }
  } catch {
    /* A damaged entry must not block other events. */
  }
}
function save() {
  try {
    for (const id of dirty) {
      const row = tracked.get(id)
      if (row) localStorage.setItem(prefix + id, JSON.stringify(row))
    }
    dirty.clear()
  } catch {
    /* Keep pending quotes in memory if storage is full. */
  }
}
try {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i)
    if (!key?.startsWith(prefix)) continue
    const id = key.slice(prefix.length)
    restore(id, localStorage.getItem(key))
    if (!tracked.has(id)) localStorage.removeItem(key)
  }
  for (const [id, row] of JSON.parse(localStorage.getItem(legacyKey) ?? '[]')) {
    if (typeof id === 'string') merge(id, row)
  }
} catch {
  /* storage unavailable */
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', save)
  window.addEventListener('storage', (event) => {
    if (event.key?.startsWith(prefix))
      restore(event.key.slice(prefix.length), event.newValue)
  })
}

function forget(id: string) {
  tracked.delete(id)
  dirty.delete(id)
  try {
    localStorage.removeItem(prefix + id)
  } catch {
    /* memory only */
  }
}

export function clearQuoteTracking() {
  active.clear()
  for (const id of tracked.keys()) forget(id)
  try {
    localStorage.removeItem(legacyKey)
  } catch {
    /* memory only */
  }
}

export function trackQuotes(id: string, instId: string, at: number) {
  tracked.set(id, { instId, at, quotes: {} })
  index(id, instId)
  for (const [key, row] of tracked) if (at - row.at > retention) forget(key)
  dirty.add(id)
  save()
}

function scheduleSave(id: string) {
  dirty.add(id)
  timer ??= setTimeout(() => {
    timer = undefined
    save()
  }, 250)
}

export function observeQuote(instId: string, price: number, ts: number) {
  if (!(price > 0 && Number.isFinite(price) && Number.isFinite(ts))) return
  const ids = active.get(instId)
  if (!ids) return
  for (const id of ids) {
    const row = tracked.get(id)
    if (!row || row.instId !== instId || ts - row.at > HORIZON_MS.h4 + 15000) {
      ids.delete(id)
      continue
    }
    if (ts < row.at) continue
    // Keep only extrema and time bounds for the two fractional minutes.
    const offset = row.at % 60000
    const capture = (key: 'start' | OutcomeHorizon) => {
      const edges = (row.edges ??= {})
      const range = edges[key]
      if (!range) edges[key] = { first: ts, last: ts, high: price, low: price }
      else {
        range.first = Math.min(range.first, ts)
        range.last = Math.max(range.last, ts)
        range.high = Math.max(range.high, price)
        range.low = Math.min(range.low, price)
      }
      scheduleSave(id)
    }
    if (offset && ts - row.at < 60000 - offset) capture('start')
    for (const h of ALL_HORIZONS) {
      const age = row.at + HORIZON_MS[h] - ts
      if (offset && age >= 0 && age <= offset) capture(h)
      if (age >= 0 && age <= 10000 && ts > (row.quotes[h]?.ts ?? 0)) {
        row.quotes[h] = { price, ts }
        scheduleSave(id)
      }
    }
  }
}

export const quotesFor = (id: string) => tracked.get(id)?.quotes

export const edgesFor = (id: string) => tracked.get(id)?.edges
