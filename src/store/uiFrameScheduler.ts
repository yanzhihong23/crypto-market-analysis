/**
 * Shared visibility- and animation-frame-gated UI flush scheduler.
 *
 * Background tabs and sleeping displays receive no animation frames, yet every
 * non-rAF store notification (index prices, open interest, basis, spread,
 * series, liquidations, and polled Zustand fields) still woke React and mutated
 * DOM/SVG trees continuously. Over hours in Safari, background allocations and
 * deferred layer/GC reclamation cause WebContent to hit the memory watchdog and
 * reload the page.
 *
 * Routing every UI subscription through this single scheduler keeps background
 * state fresh for alerts and price rules while holding UI redraws at zero while
 * hidden, then coalescing every dirty subscriber into one frame on return.
 */

type Callback = () => void
type VisibilityListener = (visible: boolean) => void

const pendingFlushes = new Set<Callback>()
const visibilityListeners = new Set<VisibilityListener>()

let frameId: number | undefined
let attachedDocument: Document | null = null

export function isDocumentVisible(): boolean {
  if (typeof document === 'undefined') return true
  return document.visibilityState !== 'hidden'
}

const drainFlushes = () => {
  frameId = undefined
  if (!isDocumentVisible()) return
  if (!pendingFlushes.size) return

  const batch = [...pendingFlushes]
  pendingFlushes.clear()
  for (const flush of batch) {
    flush()
  }
}

const handleVisibilityChange = () => {
  const visible = isDocumentVisible()
  if (!visible) {
    if (frameId !== undefined && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(frameId)
      frameId = undefined
    }
  } else if (pendingFlushes.size > 0 && frameId === undefined) {
    if (typeof requestAnimationFrame === 'function') {
      frameId = requestAnimationFrame(drainFlushes)
    } else {
      drainFlushes()
    }
  }

  visibilityListeners.forEach((listener) => listener(visible))
}

const ensureVisibilityListener = () => {
  if (typeof document === 'undefined' || attachedDocument === document) return
  attachedDocument = document
  document.addEventListener('visibilitychange', handleVisibilityChange)
}

export function onVisibilityChange(listener: VisibilityListener): () => void {
  ensureVisibilityListener()
  visibilityListeners.add(listener)
  return () => {
    visibilityListeners.delete(listener)
  }
}

/**
 * Schedules `flush` to run on the next visible animation frame.
 *
 * Each callback is deduplicated in a Set, so thousands of arriving messages
 * while the tab is hidden hold O(1) pending state and trigger zero React work
 * until the tab returns to the foreground.
 */
export function scheduleUiFlush(flush: Callback): void {
  ensureVisibilityListener()
  pendingFlushes.add(flush)

  if (!isDocumentVisible()) return
  if (frameId !== undefined) return

  if (typeof requestAnimationFrame === 'function') {
    frameId = requestAnimationFrame(drainFlushes)
  } else {
    drainFlushes()
  }
}

/** Exposed for tests to inspect or clear pending flushes cleanly. */
export function pendingUiFlushCount(): number {
  return pendingFlushes.size
}
