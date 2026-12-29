import {
  ALL_HORIZONS,
  HORIZON_MS,
  type OutcomeHorizon,
} from '../utils/signalAnalytics'

type Snapshot = { ts: number; price: number }
const tracked = new Map<
  string,
  {
    instId: string
    at: number
    quotes: Partial<Record<OutcomeHorizon, Snapshot>>
  }
>()

const active = new Map<string, Set<string>>()
function index(id: string, instId: string) {
  const set = active.get(instId) ?? new Set<string>()
  set.add(id)
  active.set(instId, set)
}
const storageKey = 'vigil-quote-endpoints-v2'
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...tracked]))
  } catch {
    /* memory fallback */
  }
}
try {
  for (const [id, row] of JSON.parse(
    localStorage.getItem(storageKey) ?? '[]',
  )) {
    if (
      typeof id === 'string' &&
      row?.quotes &&
      Number.isFinite(row.at) &&
      Date.now() - row.at < 7 * 86400000
    ) {
      tracked.set(id, row)
      if (Date.now() - row.at < HORIZON_MS.h4) index(id, row.instId)
    }
  }
} catch {
  /* storage unavailable */
}
let timer: ReturnType<typeof setTimeout> | undefined
if (typeof window !== 'undefined') window.addEventListener('pagehide', save)

export function clearQuoteTracking() {
  active.clear()
  tracked.clear()
  save()
}

export function trackQuotes(id: string, instId: string, at: number) {
  tracked.set(id, { instId, at, quotes: {} })
  index(id, instId)
  for (const [key, row] of tracked)
    if (at - row.at > 7 * 86400000) tracked.delete(key)
  save()
}

export function observeQuote(instId: string, price: number, ts: number) {
  if (!(price > 0 && Number.isFinite(ts))) return
  const ids = active.get(instId)
  if (!ids) return
  for (const id of ids) {
    const row = tracked.get(id)
    if (!row || row.instId !== instId || ts - row.at > HORIZON_MS.h4 + 15000) {
      ids.delete(id)
      continue
    }
    for (const h of ALL_HORIZONS) {
      const age = row.at + HORIZON_MS[h] - ts
      if (age >= 0 && age <= 10000 && ts > (row.quotes[h]?.ts ?? 0)) {
        row.quotes[h] = { price, ts }
        if (!timer)
          timer = setTimeout(() => {
            timer = undefined
            save()
          }, 250)
      }
    }
  }
}

export const quotesFor = (id: string) => tracked.get(id)?.quotes
