// UTC boundaries are inclusive through the last minute printed in the tuning log.
import { readFileSync } from 'node:fs'
const slices = [
  ['02T11:35', '06T09:36', 860],
  ['06T10:13', '09T11:28', 541],
  ['09T11:57', '16T15:04', 1069],
  ['17T05:01', '25T11:08', 1268],
]
const stamp = (value) => Date.parse('2026-12-' + value + ':00Z')
const seen = new Set(),
  selected = new Map(),
  all = new Map()
const horizons = ['m5', 'm15', 'h1', 'h4']
const directional = (s) => s.direction === 'up' || s.direction === 'down'
const metrics = (rows) => ({
  directional: rows.filter(directional).length,
  byHorizon: Object.fromEntries(
    horizons.map((h) => [
      h,
      {
        missing: rows.filter((s) => !s.outcomes?.[h]).length,
        evaluated: rows.filter((s) => directional(s) && s.outcomes?.[h]).length,
      },
    ]),
  ),
})
const counts = slices.map(([start, end, expected], i) => {
  const file = 'signal-report-m15-' + (4 + i) + '.json'
  const { samples } = JSON.parse(
    readFileSync((process.argv[2] || '.signal-report') + '/' + file, 'utf8'),
  )
  const subset = []
  let overlap = 0,
    outside = 0,
    duplicate = 0,
    rows = 0
  for (const s of samples) {
    if (seen.has(s.id)) overlap++
    seen.add(s.id)
    all.set(s.id, s)
    if (s.at < stamp(start) || s.at >= stamp(end) + 60000) {
      outside++
      continue
    }
    if (selected.has(s.id)) {
      duplicate++
      continue
    }
    subset.push(s)
    selected.set(s.id, s)
    rows++
  }
  return {
    file,
    version: 'r' + (4 + i),
    startUtc: new Date(stamp(start)).toISOString(),
    endExclusiveUtc: new Date(stamp(end) + 60000).toISOString(),
    ...metrics(subset),
    raw: samples.length,
    overlap,
    outside,
    duplicate,
    rows,
    expected,
    delta: rows - expected,
  }
})
const rows = [...selected.values()]
const excluded = [...all.values()].filter((s) => !selected.has(s.id))
console.log(
  JSON.stringify(
    {
      counts,
      ...metrics(rows),
      documented: 3793,
      documentedSlices: slices.reduce((n, s) => n + s[2], 0),
      unique: all.size,
      selected: rows.length,
      neutral: rows.filter((s) => s.direction === 'neutral').length,
      available: Object.fromEntries(
        ['m5', 'm15', 'h1', 'h4'].map((h) => [
          h,
          rows.filter((s) => s.outcomes?.[h]).length,
        ]),
      ),
      excluded: excluded.map((s) => ({
        id: s.id,
        reason: 'outside-fresh-windows',
      })),
    },
    null,
    2,
  ),
)
