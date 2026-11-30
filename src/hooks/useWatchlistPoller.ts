import { useCallback, useEffect, useRef } from 'react'

import { isAbortError } from '../apis/util'

interface WatchlistPollerOptions<TContext = void> {
  /** Label used in error logs so failures name which poller failed. */
  label: string
  /** Returns the current list of symbols to walk on each pass. */
  getItems: () => string[]
  /** Delay between the end of one pass and the start of the next. */
  intervalMs: number
  /** Optional delay before the initial mount pass (skipped on `resetKey` changes). */
  initialDelayMs?: number
  /** Changing this value aborts any in-flight pass and immediately runs a fresh one. */
  resetKey?: unknown
  /** Optional per-pass preparation (e.g. fetching a shared BTC benchmark once). */
  beforePass?: (signal: AbortSignal) => Promise<TContext>
  /** Per-symbol work; errors are isolated per symbol so one failure never aborts the pass. */
  fetchItem: (
    item: string,
    context: TContext | undefined,
    signal: AbortSignal,
  ) => Promise<void>
}

/**
 * Shared polling loop for watchlist-walking updaters.
 *
 * Centralises the four invariants every poller needs:
 * 1. Per-symbol error isolation: one timeout or 502 never skips the remaining symbols.
 * 2. Generation/AbortController cancellation: switching `resetKey` (e.g. session
 *    open) aborts the prior walk cleanly instead of running two loops concurrently.
 * 3. Per-symbol in-flight deduplication: an imperative add-symbol fill and a
 *    scheduled pass never issue duplicate requests for the same symbol.
 * 4. Post-completion scheduling: slow networks or display sleep never stack passes.
 */
export function useWatchlistPoller<TContext = void>({
  label,
  getItems,
  intervalMs,
  initialDelayMs = 0,
  resetKey,
  beforePass,
  fetchItem,
}: WatchlistPollerOptions<TContext>) {
  const getItemsRef = useRef(getItems)
  const beforePassRef = useRef(beforePass)
  const fetchItemRef = useRef(fetchItem)
  getItemsRef.current = getItems
  beforePassRef.current = beforePass
  fetchItemRef.current = fetchItem

  const inFlightRef = useRef(new Map<string, Promise<void>>())
  const controllerRef = useRef<AbortController | null>(null)
  const lastResetKeyRef = useRef<{ set: boolean; value: unknown }>({
    set: false,
    value: undefined,
  })

  const runItem = useCallback(
    async (
      item: string,
      context?: TContext,
      signal?: AbortSignal,
    ): Promise<void> => {
      const existing = inFlightRef.current.get(item)
      if (existing) return existing

      const effectiveSignal = signal ?? controllerRef.current?.signal
      const ownController = effectiveSignal ? null : new AbortController()
      const taskSignal = effectiveSignal ?? ownController!.signal

      const promise = (async () => {
        try {
          await fetchItemRef.current(item, context, taskSignal)
        } catch (error) {
          if (taskSignal.aborted || isAbortError(error)) return
          console.error(`[${label}] Failed for ${item}:`, error)
        } finally {
          inFlightRef.current.delete(item)
        }
      })()

      inFlightRef.current.set(item, promise)
      return promise
    },
    [label],
  )

  useEffect(() => {
    const controller = new AbortController()
    controllerRef.current = controller
    const { signal } = controller
    let timer: ReturnType<typeof setTimeout> | null = null

    const isResetChange =
      lastResetKeyRef.current.set &&
      !Object.is(lastResetKeyRef.current.value, resetKey)
    lastResetKeyRef.current = { set: true, value: resetKey }

    const runPass = async () => {
      if (signal.aborted) return

      let context: TContext | undefined
      if (beforePassRef.current) {
        try {
          context = await beforePassRef.current(signal)
        } catch (error) {
          if (signal.aborted || isAbortError(error)) return
          console.error(`[${label}] Failed pass setup:`, error)
        }
      }

      for (const item of getItemsRef.current()) {
        if (signal.aborted) return
        await runItem(item, context, signal)
      }

      if (signal.aborted) return
      timer = setTimeout(() => {
        timer = null
        void runPass()
      }, intervalMs)
    }

    if (!isResetChange && initialDelayMs > 0) {
      timer = setTimeout(() => {
        timer = null
        void runPass()
      }, initialDelayMs)
    } else {
      void runPass()
    }

    return () => {
      controller.abort()
      if (controllerRef.current === controller) {
        controllerRef.current = null
      }
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    }
  }, [initialDelayMs, intervalMs, label, resetKey, runItem])

  return { runItem }
}
