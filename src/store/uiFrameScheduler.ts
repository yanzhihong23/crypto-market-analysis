/**
 * Shared visibility-, occlusion-, and animation-frame-gated UI flush scheduler.
 *
 * Background tabs, inactive macOS Fullscreen Spaces, and sleeping displays
 * receive no animation frames. On macOS Safari in Fullscreen mode, switching
 * to another Space/window or turning off the display can occasionally lag or
 * omit `visibilityState === 'hidden'` while `requestAnimationFrame` stops
 * firing. Pairing `visibilitychange` with a lightweight rAF liveness probe
 * reliably detects both hidden tabs and occluded fullscreen windows without
 * falsely pausing a visible window on a second monitor (where rAF keeps firing).
 */

type Callback = () => void
type VisibilityListener = (visible: boolean) => void

/** How long a rAF liveness probe waits before concluding the window is occluded/asleep. */
const RAF_PROBE_TIMEOUT_MS = 2500
/** Periodic check while active to detect display sleep even when the window stays focused. */
const ACTIVE_RAF_PROBE_INTERVAL_MS = 15_000

const pendingFlushes = new Set<Callback>()
const visibilityListeners = new Set<VisibilityListener>()

let frameId: number | undefined
let attachedDocument: Document | null = null
let attachedWindow: Window | null = null
let pageOccluded = false
let lastVisible = true
let probeFrameId: number | undefined
let probeTimerId: ReturnType<typeof setTimeout> | undefined
let periodicProbeId: ReturnType<typeof setInterval> | undefined

export function isDocumentVisible(): boolean {
  if (typeof document === 'undefined') return true
  return document.visibilityState !== 'hidden' && !pageOccluded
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

const clearProbe = () => {
  if (
    probeFrameId !== undefined &&
    typeof cancelAnimationFrame === 'function'
  ) {
    cancelAnimationFrame(probeFrameId)
  }
  probeFrameId = undefined
  if (probeTimerId !== undefined) {
    clearTimeout(probeTimerId)
    probeTimerId = undefined
  }
}

const emitVisibilityIfChanged = () => {
  const visible = isDocumentVisible()
  if (visible === lastVisible) return
  lastVisible = visible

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

const markVisible = () => {
  clearProbe()
  pageOccluded = false
  emitVisibilityIfChanged()
}

/**
 * Probes whether the compositor is actually painting frames for this window.
 *
 * If the window sits on a second monitor, `requestAnimationFrame` fires within
 * ~16ms and clears the watchdog immediately. If it is on an inactive macOS
 * Fullscreen Space or the display is asleep, the watchdog fires and marks the
 * page occluded — while leaving the rAF callback armed so the very first frame
 * painted on return wakes the page immediately.
 */
const runRafLivenessProbe = () => {
  if (
    typeof document === 'undefined' ||
    document.visibilityState === 'hidden' ||
    typeof requestAnimationFrame !== 'function'
  ) {
    return
  }
  if (probeFrameId !== undefined) return

  probeFrameId = requestAnimationFrame(() => {
    probeFrameId = undefined
    if (probeTimerId !== undefined) {
      clearTimeout(probeTimerId)
      probeTimerId = undefined
    }
    if (pageOccluded) {
      pageOccluded = false
      emitVisibilityIfChanged()
    }
  })

  probeTimerId = setTimeout(() => {
    probeTimerId = undefined
    if (probeFrameId !== undefined && !pageOccluded) {
      // Keep `probeFrameId` armed so the first frame painted when the user
      // swipes back or wakes the display clears `pageOccluded` automatically.
      pageOccluded = true
      emitVisibilityIfChanged()
    }
  }, RAF_PROBE_TIMEOUT_MS)
}

const handleVisibilityChange = () => {
  if (
    typeof document !== 'undefined' &&
    document.visibilityState === 'hidden'
  ) {
    clearProbe()
    pageOccluded = false
    emitVisibilityIfChanged()
    return
  }
  markVisible()
}

const handleBlur = () => {
  if (
    typeof document !== 'undefined' &&
    document.visibilityState !== 'hidden'
  ) {
    runRafLivenessProbe()
  }
}

const ensureVisibilityListener = () => {
  if (typeof document !== 'undefined' && attachedDocument !== document) {
    attachedDocument = document
    pageOccluded = false
    lastVisible = isDocumentVisible()
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  if (typeof window !== 'undefined' && attachedWindow !== window) {
    attachedWindow = window
    window.addEventListener('blur', handleBlur)
    window.addEventListener('focus', markVisible)
    window.addEventListener('pageshow', markVisible)
    if (
      typeof requestAnimationFrame === 'function' &&
      periodicProbeId === undefined
    ) {
      periodicProbeId = setInterval(() => {
        if (isDocumentVisible()) {
          runRafLivenessProbe()
        }
      }, ACTIVE_RAF_PROBE_INTERVAL_MS)
    }
  }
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

/** Exposed for tests to inspect or simulate occlusion cleanly. */
export function pendingUiFlushCount(): number {
  return pendingFlushes.size
}

/** Test-only helper to reset probe/occlusion state across mock environments. */
export function resetUiVisibilityForTests(): void {
  clearProbe()
  if (periodicProbeId !== undefined) {
    clearInterval(periodicProbeId)
    periodicProbeId = undefined
  }
  pageOccluded = false
  attachedDocument = null
  attachedWindow = null
  lastVisible = isDocumentVisible()
}
