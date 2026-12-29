import type { HorizonOutcomes, SignalSample } from '../utils/signalAnalytics'

const DB_NAME = 'vigil-signal-journal'
const DB_VERSION = 3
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

function pruneOldestInStore(store: IDBObjectStore) {
  return new Promise<void>((resolve, reject) => {
    const countReq = store.count()
    countReq.onsuccess = () => {
      const excess = countReq.result - MAX_JOURNAL_SAMPLES
      if (excess <= 0) {
        resolve()
        return
      }
      const index = store.index('at')
      let removed = 0
      const cursorReq = index.openKeyCursor()
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result
        if (!cursor || removed >= excess) {
          resolve()
          return
        }
        store.delete(cursor.primaryKey)
        removed++
        cursor.continue()
      }
      cursorReq.onerror = () => reject(cursorReq.error)
    }
    countReq.onerror = () => reject(countReq.error)
  })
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
  await pruneOldestInStore(store)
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
