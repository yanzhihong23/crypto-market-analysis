import { useAlertStore } from './useAlertStore'
import { isDocumentVisible, onVisibilityChange } from './uiFrameScheduler'

/**
 * Operating mode for background network/polling pipelines:
 * - `active`: tab/window is visible and painting on screen — full WebSocket &
 *   normal REST polling.
 * - `light`: hidden/occluded/asleep past the grace period while desktop
 *   notifications or sound alerts are enabled — WebSocket is closed to prevent
 *   Safari WebContent IPC/memory growth, replaced by low-frequency batch REST
 *   checks and slowed pollers so alerts & price rules keep firing.
 * - `hibernated`: hidden/occluded/asleep past the grace period with no alert
 *   channels enabled — WebSocket closed and all pollers paused (zero traffic).
 */
export type BackgroundMode = 'active' | 'light' | 'hibernated'

/** Grace period before tearing down the WebSocket so routine tab/Space switches stay seamless. */
export const BACKGROUND_GRACE_MS = 1000 * 60 * 5

type ModeListener = (mode: BackgroundMode) => void

const listeners = new Set<ModeListener>()
let currentMode: BackgroundMode = 'active'
let graceTimer: ReturnType<typeof setTimeout> | null = null
let initialized = false
let unsubVisibility: (() => void) | null = null
let unsubAlerts: (() => void) | null = null

const wantsBackgroundAlerts = (): boolean => {
  const { notificationsEnabled, soundEnabled } = useAlertStore.getState()
  return notificationsEnabled || soundEnabled
}

const targetBackgroundMode = (): BackgroundMode =>
  wantsBackgroundAlerts() ? 'light' : 'hibernated'

const setMode = (next: BackgroundMode) => {
  if (next === currentMode) return
  currentMode = next
  listeners.forEach((listener) => listener(next))
}

const clearGraceTimer = () => {
  if (graceTimer !== null) {
    clearTimeout(graceTimer)
    graceTimer = null
  }
}

const handleVisibility = (visible: boolean) => {
  if (visible) {
    clearGraceTimer()
    setMode('active')
    return
  }

  // Already in a background mode: nothing to re-arm.
  if (currentMode !== 'active') return
  clearGraceTimer()
  graceTimer = setTimeout(() => {
    graceTimer = null
    if (!isDocumentVisible()) {
      setMode(targetBackgroundMode())
    }
  }, BACKGROUND_GRACE_MS)
}

const ensureInitialized = () => {
  if (initialized) return
  initialized = true
  currentMode = 'active'

  unsubVisibility = onVisibilityChange(handleVisibility)
  unsubAlerts = useAlertStore.subscribe((next, prev) => {
    if (
      next.notificationsEnabled === prev.notificationsEnabled &&
      next.soundEnabled === prev.soundEnabled
    ) {
      return
    }
    if (currentMode !== 'active' && !isDocumentVisible()) {
      setMode(targetBackgroundMode())
    }
  })

  if (!isDocumentVisible()) {
    handleVisibility(false)
  }
}

export function getBackgroundMode(): BackgroundMode {
  ensureInitialized()
  return currentMode
}

export function onBackgroundModeChange(listener: ModeListener): () => void {
  ensureInitialized()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Test-only helper to reset timers and state between isolated test cases. */
export function resetBackgroundModeForTests(): void {
  clearGraceTimer()
  unsubVisibility?.()
  unsubVisibility = null
  unsubAlerts?.()
  unsubAlerts = null
  listeners.clear()
  currentMode = 'active'
  initialized = false
}
