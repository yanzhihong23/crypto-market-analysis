import type { Observation } from '../store/observationJournal'

import { HORIZON_MS, type OutcomeHorizon } from './signalAnalytics'
import { medianOf } from './signals'

const average = (a: number[]) =>
  a.length ? a.reduce((s, x) => s + x, 0) / a.length : null
type Model = 'old' | 'new' | 'event'
type Group = { model: Model; side: number; rows: Observation[] }

export function summarize(rows: Observation[], h: OutcomeHorizon) {
  const groups = new Map<string, Group>()
  for (const r of rows) {
    function add(model: Model, side: number) {
      const key = [
        r.version,
        r.instId,
        r.kind,
        r.session,
        side,
        r.reference,
        r.market,
        r.comparison,
        model,
        r.flowSide,
        r.pair?.sessions?.join(),
        r.pair?.oldPeers?.join(),
      ].join('|')
      const group = groups.get(key) ?? { model, side, rows: [] }
      group.rows.push(r)
      groups.set(key, group)
    }
    if (!r.pair) add('event', r.side)
    if (r.pair?.oldSide) add('old', r.pair.oldSide)
    if (r.pair?.newSide) add('new', r.pair.newSide)
  }
  return Array.from(groups.values(), ({ model, side, rows: g }) => {
    const {
      instId,
      kind,
      asset,
      session,
      reference,
      market,
      version,
      comparison,
      flowSide,
      pair,
    } = g[0]
    const valid = g.filter((r) => r.outcomes[h])
    const complete = (r: Observation) =>
      !r.gap || (r.gapAt ?? 0) > r.at + HORIZON_MS[h]
    const bounded = valid.filter((r) => complete(r) && r.bounds)
    const times = bounded.flatMap((r) =>
      r.firstExitAt && r.firstExitAt - r.at <= HORIZON_MS[h]
        ? [(r.firstExitAt - r.at) / 1000]
        : [],
    )
    const metrics = valid.map((r) => r.outcomes[h]!)
    const own = metrics.map((m) => (side ? side * m.ret : Math.abs(m.ret)))
    const relative = metrics.flatMap((m) =>
      m.relative == null ? [] : [side * m.relative],
    )
    const paths = valid.filter(complete).map((r) => r.outcomes[h]!)
    const reverse = g[0].side !== side
    const ratio = model === 'new' && pair?.ref.mode === 'ratio'
    const values = ratio ? relative : own
    const hi = paths.flatMap((m) =>
      m.relativeMax == null ? [] : [m.relativeMax],
    )
    const lo = paths.flatMap((m) =>
      m.relativeMin == null ? [] : [-m.relativeMin],
    )
    return {
      instId,
      kind,
      asset,
      session,
      reference,
      market: market ?? 'unknown',
      side,
      model,
      version,
      comparison,
      flowSide,
      sessions: pair?.sessions,
      oldPeers: pair?.oldPeers,
      total: g.length,
      evaluated: values.length,
      bounded: bounded.length,
      exitRate: bounded.length ? (times.length * 100) / bounded.length : null,
      leadSeconds: medianOf(times),
      mean: average(values),
      median: medianOf(values),
      ownMean: average(own),
      relativeMean: average(relative),
      relativeCount: relative.length,
      range: average(paths.flatMap((m) => (m.range == null ? [] : [m.range]))),
      mfe: !side
        ? null
        : ratio
          ? average(side > 0 ? hi : lo)
          : average(paths.map((m) => (reverse ? m.mae : m.mfe))),
      mae: !side
        ? null
        : ratio
          ? average(side > 0 ? lo : hi)
          : average(paths.map((m) => (reverse ? m.mfe : m.mae))),
      gaps: g.filter(
        (r) =>
          !complete(r) ||
          (ratio && r.refGapAt != null && r.refGapAt <= r.at + HORIZON_MS[h]),
      ).length,
    }
  })
}
