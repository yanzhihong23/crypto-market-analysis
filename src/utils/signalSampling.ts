import { MACRO_BURST_WINDOW_MS } from './alertEngine'
import type { OutcomeHorizon, SignalSample } from './signalAnalytics'

const chronological = (a: SignalSample, b: SignalSample) =>
  a.at - b.at || a.id.localeCompare(b.id)

/** Greedy by trigger time, never based on a future outcome or its availability. */
export function nonOverlapping(samples: SignalSample[], windowMs: number) {
  const until = new Map<string, number>()
  return [...samples].sort(chronological).filter((s) => {
    const key = s.source + '|' + s.instId
    if (s.at < (until.get(key) ?? -Infinity)) return false
    until.set(key, s.at + windowMs)
    return true
  })
}

// Only merge qualifying windows that share a member. Two close but
// independent bursts need not form a qualifying window across their boundary.
// Build the index before filtering so a drilldown cannot remove the bridge.
export function burstIndex(samples: SignalSample[]) {
  const index = new Map<string, string>()
  const windows = new Map<string, SignalSample[]>()
  const candidates = samples
    .filter(
      (s) =>
        s.macroBurst &&
        (s.marketDirection === 'up' || s.marketDirection === 'down'),
    )
    .sort(chronological)
  for (const s of candidates) {
    const key = s.source + '|' + s.marketDirection
    const window = windows.get(key) ?? []
    while (window.length && window[0].at < s.at - MACRO_BURST_WINDOW_MS)
      window.shift()
    window.push(s)
    windows.set(key, window)
    // Historical V2 did not record watchlist size. Use the audited large-board rule.
    if (new Set(window.map((r) => r.instId)).size < (s.burstThreshold ?? 4))
      continue
    const id = index.get(window[0].id) ?? window[0].id
    for (const r of window) index.set(r.id, id)
  }
  return index
}

export function burstSummary(
  samples: SignalSample[],
  horizon: OutcomeHorizon,
  index: Map<string, string>,
) {
  const grouped = new Map<string, SignalSample[]>()
  let ungrouped = 0
  for (const s of samples.filter((r) => r.macroBurst).sort(chronological)) {
    const id = index.get(s.id)
    if (!id) {
      ungrouped++
      continue
    }
    const group = grouped.get(id) ?? []
    group.push(s)
    grouped.set(id, group)
  }
  const groups = Array.from(grouped, ([id, rows]) => {
    const values: number[] = []
    for (const row of rows) {
      const ret = row.outcomes?.[horizon]?.ret
      if (
        ret !== undefined &&
        Number.isFinite(ret) &&
        row.direction !== 'neutral'
      )
        values.push(row.direction === 'down' ? -ret : ret)
    }
    return {
      id,
      marketDirection: rows[0].marketDirection,
      members: rows.map((r) => r.id),
      directionalCount: values.length,
      avgDirectionalRet: values.length
        ? values.reduce((a, b) => a + b, 0) / values.length
        : null,
    }
  })
  const means = groups.flatMap((g) =>
    g.avgDirectionalRet === null ? [] : [g.avgDirectionalRet],
  )
  return {
    groups,
    ungrouped,
    directionalGroups: means.length,
    equalWeightRet: means.length
      ? means.reduce((a, b) => a + b, 0) / means.length
      : null,
  }
}
