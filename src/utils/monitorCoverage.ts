import type { SignalSample } from './signalAnalytics'

export type MonitorState =
  | 'active'
  | 'light'
  | 'warmup'
  | 'disconnected'
  | 'stale'
  | 'hibernated'
  | 'offline'
  | 'hidden'
  | 'stopped'
  | 'empty'

export type MonitorEvent =
  | 'start'
  | 'heartbeat'
  | 'mode'
  | 'connection'
  | 'online'
  | 'offline'
  | 'pagehide'
  | 'pageshow'
  | 'visibilitychange'
  | 'stop'
  | 'gap'

export interface MonitorSegment {
  sessionId: string
  seq: number
  start: number
  end: number
  state: MonitorState
  event: MonitorEvent
  visibility?: DocumentVisibilityState
}

export const HEARTBEAT_MS = 15000

export const MONITOR_RETENTION_MS = 90 * 86400000

// Extend only a confirmed state. Sleep, clock changes and feed transitions
// end the previous segment at its last heartbeat, never at the next wakeup.
export function nextSegment(
  previous: MonitorSegment | undefined,
  sessionId: string,
  at: number,
  state: MonitorState,
  event: MonitorEvent,
): MonitorSegment {
  const gap =
    previous && (at < previous.end || at - previous.end > HEARTBEAT_MS * 2)
  if (previous && !gap && previous.state === state && event === 'heartbeat')
    return { ...previous, end: at }
  return {
    sessionId,
    seq: (previous?.seq ?? -1) + 1,
    start: at,
    end: at,
    state,
    event: gap && event === 'heartbeat' ? 'gap' : event,
  }
}

function unionMs(rows: MonitorSegment[]) {
  let end = -Infinity,
    ms = 0
  for (const row of rows) {
    ms += Math.max(0, row.end - Math.max(row.start, end))
    end = Math.max(end, row.end)
  }
  return ms
}

export function monitorSummary(
  rows: MonitorSegment[],
  samples: SignalSample[],
) {
  const online = rows
    .filter(
      (r) => r.end > r.start && (r.state === 'active' || r.state === 'light'),
    )
    .sort((a, b) => a.start - b.start)
  const bySession = new Map<string, MonitorSegment[]>()
  for (const row of online) {
    const list = bySession.get(row.sessionId) ?? []
    list.push(row)
    bySession.set(row.sessionId, list)
  }
  const onlineMs = unionMs(online)
  const activeMs = unionMs(online.filter((r) => r.state === 'active'))
  const live = samples.filter((s) => s.source === 'live')
  const counted = live.filter(
    (s) =>
      s.sessionId &&
      bySession.get(s.sessionId)?.some((r) => r.start <= s.at && s.at <= r.end),
  ).length
  return {
    onlineMs,
    activeMs,
    lightMs: onlineMs - activeMs,
    counted,
    unverified: live.length - counted,
    alertsPerDay:
      onlineMs > 0 && (counted > 0 || !live.length)
        ? Number(((counted * 86400000) / onlineMs).toFixed(2))
        : null,
  }
}

export function clipSegments(
  rows: MonitorSegment[],
  start: number,
  end: number,
) {
  return rows
    .filter((r) => r.end >= start && r.start <= end)
    .map((r) => ({
      ...r,
      start: Math.max(start, r.start),
      end: Math.min(end, r.end),
    }))
}

/** Match the report's UTC day/session drilldown in the time denominator. */
export function scopeSegments(
  rows: MonitorSegment[],
  scope?: { dimension: string; key: string } | null,
) {
  const day = 86400000
  if (scope?.dimension === 'date') {
    const start = Date.parse(scope.key + 'T00:00:00Z')
    return clipSegments(rows, start, start + day)
  }
  if (scope?.dimension !== 'session') return rows
  const offset = (['asia', 'europe', 'us'].indexOf(scope.key) * day) / 3
  if (offset < 0) return []
  return rows.flatMap((row) => {
    const parts: MonitorSegment[] = []
    for (
      let t = Math.floor(row.start / day) * day + offset;
      t < row.end;
      t += day
    ) {
      parts.push(...clipSegments([row], t, t + day / 3))
    }
    return parts
  })
}
