import { useCallback, useEffect, useRef } from 'react'

import { isAbortError } from '../apis/util'
import {
  type BackgroundMode,
  getBackgroundMode,
  onBackgroundModeChange,
} from '../store/backgroundMode'

interface WatchlistPollerOptions<TContext = void> {
  /** Label used in error logs so failures name which poller failed. */
  label: string
  /** Returns the current list of symbols to walk on each pass. */
  getItems: () => string[]
  /** Delay between the end of one pass and the start of the next while active. */
  intervalMs: number
  /**
   * Cadence while in `'light'` background mode (alerts enabled), or `'pause'`
   * (default) to pause until returning to `'active'`. In `'hibernated'` mode
   * every poller pauses.
   */
  lightIntervalMs?: number | 'pause'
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
  lightIntervalMs = 'pause',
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
    const effectController = new AbortController()
    controllerRef.current = effectController
    let passController: AbortController | null = null
    let timer: ReturnType<typeof setTimeout> | null = null
    let running = false
    let lastCompletedAt = 0

    const isResetChange =
      lastResetKeyRef.current.set &&
      !Object.is(lastResetKeyRef.current.value, resetKey)
    lastResetKeyRef.current = { set: true, value: resetKey }

    const effectiveIntervalFor = (mode: BackgroundMode): number | null => {
      if (mode === 'active') return intervalMs
      if (mode === 'light') {
        return lightIntervalMs === 'pause' ? null : lightIntervalMs
      }
      return null
    }

    const clearTimer = () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
    }

    const scheduleNext = (delayMs: number) => {
      clearTimer()
      if (effectController.signal.aborted) return
      timer = setTimeout(() => {
        timer = null
        void runPass()
      }, delayMs)
    }

    const runPass = async () => {
      if (effectController.signal.aborted || running) return
      const currentInterval = effectiveIntervalFor(getBackgroundMode())
      if (currentInterval === null) return

      running = true
      const currentPass = new AbortController()
      passController = currentPass
      const onEffectAbort = () => currentPass.abort()
      effectController.signal.addEventListener('abort', onEffectAbort, {
        once: true,
      })

      const { signal } = currentPass
      try {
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

        if (!signal.aborted) {
          lastCompletedAt = Date.now()
        }
      } finally {
        effectController.signal.removeEventListener('abort', onEffectAbort)
        if (passController === currentPass) passController = null
        running = false

        if (!effectController.signal.aborted) {
          const nextInterval = effectiveIntervalFor(getBackgroundMode())
          if (nextInterval !== null) {
            scheduleNext(nextInterval)
          }
        }
      }
    }

    const handleModeChange = (mode: BackgroundMode) => {
      if (effectController.signal.aborted) return
      const nextInterval = effectiveIntervalFor(mode)

      if (nextInterval === null) {
        // Hibernate/pause: drop pending timers and abort any in-flight pass so
        // hidden Safari tabs stop issuing background fetches cleanly.
        clearTimer()
        passController?.abort()
        passController = null
        return
      }

      if (running) return
      const elapsed = lastCompletedAt ? Date.now() - lastCompletedAt : Infinity
      if (elapsed >= nextInterval) {
        clearTimer()
        void runPass()
      } else {
        scheduleNext(Math.max(0, nextInterval - elapsed))
      }
    }

    const unsubscribeMode = onBackgroundModeChange(handleModeChange)

    const initialInterval = effectiveIntervalFor(getBackgroundMode())
    if (initialInterval !== null) {
      if (!isResetChange && initialDelayMs > 0) {
        scheduleNext(initialDelayMs)
      } else {
        void runPass()
      }
    }

    return () => {
      unsubscribeMode()
      effectController.abort()
      passController?.abort()
      if (controllerRef.current === effectController) {
        controllerRef.current = null
      }
      clearTimer()
    }
  }, [initialDelayMs, intervalMs, lightIntervalMs, label, resetKey, runItem])

  return { runItem }
}
