import {
  HEARTBEAT_MS,
  nextSegment,
  type MonitorEvent,
  type MonitorSegment,
  type MonitorState,
} from '../utils/monitorCoverage'

import { getBackgroundMode, onBackgroundModeChange } from './backgroundMode'
import { getOkxLatestTicker } from './okxRealtimeTicker'
import { writeMonitorSegment } from './signalJournalDb'
import { useConnectionStore, getFeedStatus } from './useConnectionStore'
import { useWatchlistStore } from './useWatchlistStore'

/** Board-level availability only. A websocket pong does not count as a price. */
export function startOkxMonitor(startedAt: number, graceMs: number) {
  const sessionId =
    crypto.randomUUID?.() ??
    Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  let segment: MonitorSegment | undefined
  let suspended = false
  const stateAt = (now: number): MonitorState => {
    if (suspended) return 'hidden'
    if (!navigator.onLine) return 'offline'
    const mode = getBackgroundMode()
    if (mode === 'hibernated') return mode
    if (now - startedAt < graceMs) return 'warmup'
    if (mode === 'active' && getFeedStatus('okx') !== 'live')
      return 'disconnected'
    const ids = useWatchlistStore.getState().instIds
    if (!ids.length) return 'empty'
    const fresh = ids.some((id) => {
      const ticker = getOkxLatestTicker(id)
      const age = now - Number(ticker?.ts)
      return Number(ticker?.last) > 0 && age >= -1000 && age <= 30000
    })
    return fresh ? mode : 'stale'
  }
  const record = (event: MonitorEvent) => {
    const now = Date.now()
    segment = nextSegment(
      segment,
      sessionId,
      now,
      event === 'stop' ? 'stopped' : stateAt(now),
      event,
    )
    segment.visibility = document.visibilityState
    void writeMonitorSegment(segment).catch((error) =>
      console.error('Monitoring journal write failed', error),
    )
  }
  record('start')
  const onLifecycle = (e: Event) => {
    if (e.type === 'pagehide') suspended = true
    if (e.type === 'pageshow') suspended = false
    record(e.type as MonitorEvent)
  }
  const timer = setInterval(() => {
    if (!suspended && getBackgroundMode() !== 'hibernated') record('heartbeat')
  }, HEARTBEAT_MS)
  const events = ['pagehide', 'pageshow', 'online', 'offline']
  for (const event of events) window.addEventListener(event, onLifecycle)
  document.addEventListener('visibilitychange', onLifecycle)
  const mode = onBackgroundModeChange(() => record('mode'))
  const connection = useConnectionStore.subscribe((a, b) => {
    if (a.statuses.okx !== b.statuses.okx) record('connection')
  })
  return {
    sessionId,
    stop() {
      clearInterval(timer)
      mode()
      connection()
      for (const event of events) window.removeEventListener(event, onLifecycle)
      document.removeEventListener('visibilitychange', onLifecycle)
      record('stop')
    },
  }
}
