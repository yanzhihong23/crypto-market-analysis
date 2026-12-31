import {
  MONITOR_RETENTION_MS,
  type MonitorSegment,
} from '../utils/monitorCoverage'
import { DEFAULT_COOLDOWN_MS } from '../utils/alertEngine'
import type { HorizonOutcomes, SignalSample } from '../utils/signalAnalytics'

const DB_NAME = 'vigil-signal-journal'
const DB_VERSION = 5
const MONITOR = 'monitorSegments'
const COOLDOWNS = 'liveCooldowns'
const STORE_NAME = 'samples'

/** Keep enough samples for multi-month cross-regime statistics without unbounded growth. */
export const MAX_JOURNAL_SAMPLES = 10000

export type JournalChangeEvent =
  | { kind: 'put'; minAt: number }
  | { kind: 'update' }
  | { kind: 'clear'; source?: SignalSample['source'] }

type Listener = (event: JournalChangeEvent) => void
const listeners = new Set<Listener>()
const notify = (event: JournalChangeEvent) =>
  listeners.forEach((listener) => listener(event))

/** In-memory fallback when IndexedDB is unavailable (e.g. private browsing / tests). */
const memoryFallback = new Map<string, SignalSample>()

let dbPromise: Promise<IDBDatabase | null> | null = null

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  if (dbPromise) return dbPromise

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        const store = db.objectStoreNames.contains(STORE_NAME)
          ? request.transaction!.objectStore(STORE_NAME)
          : db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        if (!store.indexNames.contains('at')) {
          store.createIndex('at', 'at')
        }
        if (!store.indexNames.contains('source')) {
          store.createIndex('source', 'source')
        }
        if (!store.indexNames.contains('instId_at')) {
          store.createIndex('instId_at', ['instId', 'at'])
        }
        if (!db.objectStoreNames.contains(MONITOR)) {
          db.createObjectStore(MONITOR, {
            keyPath: ['sessionId', 'seq'],
          }).createIndex('end', 'end')
        }
        // Upgrade in place. Replay recent live timestamps oldest first without
        // touching the samples or interpreting their outcome version.
        if (!db.objectStoreNames.contains(COOLDOWNS)) {
          const cooldowns = db.createObjectStore(COOLDOWNS)
          const now = Date.now()
          const recent = store
            .index('at')
            .openCursor(IDBKeyRange.bound(now - DEFAULT_COOLDOWN_MS, now))
          recent.onsuccess = () => {
            const cursor = recent.result
            if (!cursor) return
            const row = cursor.value as SignalSample
            if (row.source === 'live' && row.instId)
              cooldowns.put(row.at, row.instId)
            cursor.continue()
          }
        }
      }
      request.onsuccess = () => {
        const db = request.result
        // Safari may close IndexedDB handles across sleep or memory pressure;
        // clearing the cached promise lets the next call reopen cleanly instead
        // of throwing InvalidStateError indefinitely.
        db.onclose = () => {
          dbPromise = null
        }
        db.onversionchange = () => {
          db.close()
          dbPromise = null
        }
        resolve(db)
      }
      request.onerror = () => {
        dbPromise = null
        resolve(null)
      }
    } catch {
      resolve(null)
    }
  })

  return dbPromise
}

function txDone(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

// All requests, including cursor deletions, belong to the caller's transaction.
// Its completion/abort is the single success or failure signal.
function pruneOldestInStore(store: IDBObjectStore) {
  const count = store.count()
  count.onsuccess = () => {
    let excess = count.result - MAX_JOURNAL_SAMPLES
    if (excess <= 0) return
    const oldest = store.index('at').openKeyCursor()
    oldest.onsuccess = () => {
      const cursor = oldest.result
      if (!cursor) return
      store.delete(cursor.primaryKey)
      if (--excess > 0) cursor.continue()
    }
  }
}

export function subscribeJournal(listener: Listener) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export async function getAllJournalSamples(): Promise<SignalSample[]> {
  const db = await openDb()
  if (!db) {
    return [...memoryFallback.values()].sort((a, b) => b.at - a.at)
  }

  const tx = db.transaction(STORE_NAME, 'readonly')
  const store = tx.objectStore(STORE_NAME)
  const items = await new Promise<SignalSample[]>((resolve, reject) => {
    const req = store.getAll()
    req.onsuccess = () => resolve(req.result as SignalSample[])
    req.onerror = () => reject(req.error)
  })
  return items.sort((a, b) => b.at - a.at)
}

/**
 * Returns samples recorded at or after `since`, ordered newest-first.
 * Uses the `at` index range scan to avoid deserializing the entire store.
 */
export async function getJournalSamplesSince(
  since: number,
): Promise<SignalSample[]> {
  if (!(since > 0)) return getAllJournalSamples()

  const db = await openDb()
  if (!db) {
    return [...memoryFallback.values()]
      .filter((sample) => sample.at >= since)
      .sort((a, b) => b.at - a.at)
  }

  const tx = db.transaction(STORE_NAME, 'readonly')
  const index = tx.objectStore(STORE_NAME).index('at')
  const items = await new Promise<SignalSample[]>((resolve, reject) => {
    const req = index.getAll(IDBKeyRange.lowerBound(since))
    req.onsuccess = () => resolve(req.result as SignalSample[])
    req.onerror = () => reject(req.error)
  })
  return items.sort((a, b) => b.at - a.at)
}

/**
 * Returns samples for one instrument at or after `since`, ordered oldest-first
 * for chart marker overlays.
 */
export async function getJournalSamplesByInstId(
  instId: string,
  since = 0,
): Promise<SignalSample[]> {
  const db = await openDb()
  if (!db) {
    return [...memoryFallback.values()]
      .filter((sample) => sample.instId === instId && sample.at >= since)
      .sort((a, b) => a.at - b.at)
  }

  const tx = db.transaction(STORE_NAME, 'readonly')
  const store = tx.objectStore(STORE_NAME)

  if (store.indexNames.contains('instId_at')) {
    const index = store.index('instId_at')
    const range = IDBKeyRange.bound([instId, since], [instId, Infinity])
    const items = await new Promise<SignalSample[]>((resolve, reject) => {
      const req = index.getAll(range)
      req.onsuccess = () => resolve(req.result as SignalSample[])
      req.onerror = () => reject(req.error)
    })
    return items.sort((a, b) => a.at - b.at)
  }

  const recent = await getJournalSamplesSince(since)
  return recent
    .filter((sample) => sample.instId === instId)
    .sort((a, b) => a.at - b.at)
}

interface LiveCandidate {
  instId: string
  at: number
  // Price-less notifications still consume cooldown, but cannot be evaluated.
  sample?: SignalSample
}

const memoryCooldowns = new Map<string, number>()

/**
 * The read, claim and journal insert share one readwrite transaction across
 * connections. Only committed winners may notify, track risk or join bursts.
 * Imports, backfills and journal clearing never reset the live gate.
 */
export async function commitLiveAlerts<T extends LiveCandidate>(
  batch: T[],
): Promise<T[]> {
  if (!batch.length) return []
  const db = await openDb()
  const accepted: T[] = []
  const claimed = new Set<string>()
  const accept = (row: T, last?: number) => {
    if (
      claimed.has(row.instId) ||
      (last !== undefined && row.at - last < DEFAULT_COOLDOWN_MS)
    )
      return false
    claimed.add(row.instId)
    accepted.push(row)
    return true
  }
  if (!db) {
    for (const row of batch) {
      if (accept(row, memoryCooldowns.get(row.instId)))
        memoryCooldowns.set(row.instId, row.at)
    }
    await putJournalSamples(
      accepted.flatMap((row) => (row.sample ? [row.sample] : [])),
    )
    return accepted
  }

  const tx = db.transaction([COOLDOWNS, STORE_NAME], 'readwrite')
  const cooldowns = tx.objectStore(COOLDOWNS)
  const samples = tx.objectStore(STORE_NAME)
  let minAt = Infinity
  let remaining = batch.length
  for (const row of batch) {
    const req = cooldowns.get(row.instId)
    req.onsuccess = () => {
      if (accept(row, req.result)) {
        cooldowns.put(row.at, row.instId)
        if (row.sample) {
          samples.add(row.sample)
          minAt = Math.min(minAt, row.at)
        }
      }
      if (--remaining === 0 && minAt !== Infinity) {
        pruneOldestInStore(samples)
      }
    }
  }
  await txDone(tx)
  if (minAt !== Infinity) notify({ kind: 'put', minAt })
  return accepted
}

export async function putJournalSample(sample: SignalSample): Promise<void> {
  await putJournalSamples([sample])
}

export async function putJournalSamples(
  samples: SignalSample[],
): Promise<void> {
  if (!samples.length) return
  let minAt = Infinity
  for (const sample of samples) {
    if (sample.at < minAt) minAt = sample.at
  }

  const db = await openDb()
  if (!db) {
    for (const sample of samples) memoryFallback.set(sample.id, sample)
    while (memoryFallback.size > MAX_JOURNAL_SAMPLES) {
      const oldest = [...memoryFallback.values()].sort((a, b) => a.at - b.at)[0]
      if (!oldest) break
      memoryFallback.delete(oldest.id)
    }
    notify({ kind: 'put', minAt })
    return
  }

  const tx = db.transaction(STORE_NAME, 'readwrite')
  const store = tx.objectStore(STORE_NAME)
  for (const sample of samples) {
    store.put(sample)
  }
  pruneOldestInStore(store)
  await txDone(tx)
  notify({ kind: 'put', minAt })
}

export async function updateJournalOutcomes(
  updates: Record<string, HorizonOutcomes>,
): Promise<number> {
  const ids = Object.keys(updates)
  if (!ids.length) return 0

  const db = await openDb()
  if (!db) {
    let updated = 0
    for (const id of ids) {
      const existing = memoryFallback.get(id)
      if (!existing) continue
      memoryFallback.set(id, {
        ...existing,
        outcomes: { ...updates[id], ...existing.outcomes },
      })
      updated++
    }
    if (updated) notify({ kind: 'update' })
    return updated
  }

  const tx = db.transaction(STORE_NAME, 'readwrite')
  const store = tx.objectStore(STORE_NAME)
  let updated = 0

  for (const id of ids) {
    const existing = await new Promise<SignalSample | undefined>(
      (resolve, reject) => {
        const req = store.get(id)
        req.onsuccess = () => resolve(req.result as SignalSample | undefined)
        req.onerror = () => reject(req.error)
      },
    )
    if (!existing) continue
    store.put({
      ...existing,
      outcomes: { ...updates[id], ...existing.outcomes },
    })
    updated++
  }

  await txDone(tx)
  if (updated) notify({ kind: 'update' })
  return updated
}

/**
 * Retroactively tags samples that initiated a synchronized macro burst once
 * enough sibling symbols fired within the burst window.
 */
export async function markJournalMacroBurst(ids: string[]): Promise<number> {
  if (!ids.length) return 0
  const db = await openDb()
  if (!db) {
    let updated = 0
    for (const id of ids) {
      const existing = memoryFallback.get(id)
      if (!existing || existing.macroBurst) continue
      memoryFallback.set(id, { ...existing, macroBurst: true })
      updated++
    }
    if (updated) notify({ kind: 'update' })
    return updated
  }

  const tx = db.transaction(STORE_NAME, 'readwrite')
  const store = tx.objectStore(STORE_NAME)
  let updated = 0

  for (const id of ids) {
    const existing = await new Promise<SignalSample | undefined>(
      (resolve, reject) => {
        const req = store.get(id)
        req.onsuccess = () => resolve(req.result as SignalSample | undefined)
        req.onerror = () => reject(req.error)
      },
    )
    if (!existing || existing.macroBurst) continue
    store.put({ ...existing, macroBurst: true })
    updated++
  }

  await txDone(tx)
  if (updated) notify({ kind: 'update' })
  return updated
}

export async function clearJournal(
  source?: SignalSample['source'],
): Promise<void> {
  const db = await openDb()
  if (!db) {
    if (!source) {
      memoryFallback.clear()
    } else {
      for (const [id, sample] of memoryFallback) {
        if (sample.source === source) memoryFallback.delete(id)
      }
    }
    notify({ kind: 'clear', source })
    return
  }

  if (!source) {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).clear()
    await txDone(tx)
    notify({ kind: 'clear' })
    return
  }

  const tx = db.transaction(STORE_NAME, 'readwrite')
  const store = tx.objectStore(STORE_NAME)
  const index = store.index('source')
  await new Promise<void>((resolve, reject) => {
    const cursorReq = index.openKeyCursor(IDBKeyRange.only(source))
    cursorReq.onsuccess = () => {
      const cursor = cursorReq.result
      if (!cursor) {
        resolve()
        return
      }
      store.delete(cursor.primaryKey)
      cursor.continue()
    }
    cursorReq.onerror = () => reject(cursorReq.error)
  })
  await txDone(tx)
  notify({ kind: 'clear', source })
}

const monitorMemory = new Map<string, MonitorSegment>()
let nextCleanup = 0

export async function writeMonitorSegment(row: MonitorSegment) {
  const db = await openDb()
  const cutoff = row.end - MONITOR_RETENTION_MS
  if (!db) {
    monitorMemory.set(row.sessionId + '-' + row.seq, row)
    for (const [key, r] of monitorMemory)
      if (r.end < cutoff) monitorMemory.delete(key)
    return
  }
  const tx = db.transaction(MONITOR, 'readwrite')
  const store = tx.objectStore(MONITOR)
  store.put(row)
  if (row.end >= nextCleanup) {
    nextCleanup = row.end + 86400000
    const expired = store
      .index('end')
      .openKeyCursor(IDBKeyRange.upperBound(cutoff, true))
    expired.onsuccess = () => {
      const cursor = expired.result
      if (!cursor) return
      store.delete(cursor.primaryKey)
      cursor.continue()
    }
  }
  await txDone(tx)
}

export async function getMonitorSegments(since = 0): Promise<MonitorSegment[]> {
  const db = await openDb()
  if (!db) return [...monitorMemory.values()].filter((r) => r.end >= since)
  const tx = db.transaction(MONITOR, 'readonly')
  const req = tx
    .objectStore(MONITOR)
    .index('end')
    .getAll(IDBKeyRange.lowerBound(since))
  await txDone(tx)
  return req.result
}
