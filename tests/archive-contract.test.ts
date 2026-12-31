import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { it } from 'node:test'
import { gunzipSync } from 'node:zlib'

import {
  archiveContract as contract,
  requiredByRule,
} from '../scripts/archive/contract.ts'
import { HORIZON_MS } from '../src/utils/signalAnalytics.ts'
import { MIN_BOARD_SYMBOLS } from '../src/utils/signals.ts'
import { DEFAULT_COOLDOWN_MS } from '../src/utils/alertEngine.ts'

const root = new URL('./fixtures/market-archive-v1/', import.meta.url)
const read = (name: string) => readFileSync(new URL(name, root))
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')
const manifest = read('manifest.json')
const files = [
  'series.json',
  'facts/oi.jsonl.gz',
  'barriers.jsonl.gz',
  'quality.json',
]

// Fixed test package only. Never follow a path supplied by an external archive.
function verify(bytes: Buffer, load = read) {
  assert.equal(sha(bytes), contract.sampleSha256)
  const m = JSON.parse(bytes.toString())
  assert.equal(m.schema, contract.schema)
  assert.equal(m.source, 'synthetic')
  assert.equal(m.merge_version, contract.mergeVersion)
  assert.equal(m.mapping_version, contract.mappingVersion)
  assert.equal(m.files.length, files.length)
  for (const [i, name] of files.entries()) {
    const f = m.files[i]
    assert.equal(f.path, name)
    const data = load(name)
    assert.equal(sha(data), f.sha256)
    assert.equal(data.length, f.bytes)
    const rows = name.endsWith('.gz')
      ? gunzipSync(data).toString().trim().split('\n')
      : [data.toString()]
    assert.equal(rows.length, f.rows)
  }
  return BigInt(m.cutoff_seq)
}

type Fact = {
  series_id: string
  seq: string
  usable_ms: number
  recorded_ms: number
  state: string
  payload: { oi: string } | null
}
type Barrier = { published_ms: number; visible_seq: string }
function lines<T>(name: string): T[] {
  return gunzipSync(read(name))
    .toString()
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
}

it('pins the synthetic archive package, mappings and OI units', () => {
  const cutoff = verify(manifest)
  assert(cutoff > BigInt(Number.MAX_SAFE_INTEGER))
  const [s] = JSON.parse(read('series.json').toString())
  assert.equal(s.unit, 'contracts,coin,USD')
  assert.equal(s.dataset, 'oi5m')
  const q = JSON.parse(read('quality.json').toString()).series[0]
  assert.deepEqual(
    [q.series_id, q.expected, q.complete, q.on_time, q.revisions],
    [s.series_id, 1, 1, 1, 3],
  )
  assert(
    lines<Fact>('facts/oi.jsonl.gz').every((f) => f.series_id === s.series_id),
  )
})

it('rejects altered manifests, truncated gzip and missing files before replay', () => {
  assert.throws(() => verify(Buffer.concat([manifest, Buffer.from(' ')])))
  assert.throws(() =>
    verify(manifest, (n) =>
      n.endsWith('.gz') ? read(n).subarray(1) : read(n),
    ),
  )
  assert.throws(
    () =>
      verify(manifest, (n) => {
        if (n === 'barriers.jsonl.gz') throw Error('missing')
        return read(n)
      }),
    /missing/,
  )
})

it('honours the completed barrier, cutoff and withdrawal for one synthetic OI key', () => {
  const cutoff = verify(manifest)
  const facts = lines<Fact>('facts/oi.jsonl.gz')
  const barriers = lines<Barrier>('barriers.jsonl.gz')
  const start = Date.parse('2024-01-01T10:10:00Z')
  function observed(ms: number, limit = cutoff) {
    const at = start + ms
    const barrier = barriers.filter((b) => b.published_ms <= at).at(-1)
    if (!barrier) return null
    const latest = facts
      .filter(
        (f) =>
          BigInt(f.seq) <= BigInt(barrier.visible_seq) &&
          BigInt(f.seq) <= limit &&
          f.usable_ms <= at &&
          f.recorded_ms <= at,
      )
      .at(-1)
    return latest?.state === 'final' ? latest.payload?.oi : null
  }
  assert.deepEqual(
    [
      7000, 7999, 8000, 10000, 150000, 180000, 240000, 479999, 480000, 540000,
    ].map((t) => observed(t)),
    [null, null, '100', '100', '101', null, null, null, '102', '102'],
  )
  assert.equal(observed(540000, BigInt(facts[0].seq)), '100')
  assert.equal(observed(540000, BigInt(facts[2].seq)), null)
})

it('keeps detector budgets and label horizons explicit without enabling WS-only rules', () => {
  assert.equal(contract.minBoardSymbols, MIN_BOARD_SYMBOLS)
  assert.equal(contract.stateWarmupMs, DEFAULT_COOLDOWN_MS)
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(contract.labelMinutes).map(([h, m]) => [h, m * 60000]),
    ),
    HORIZON_MS,
  )
  assert.equal(Object.keys(requiredByRule).length, 17)
  assert.deepEqual(
    Object.entries(requiredByRule)
      .filter(([, v]) => v.status === 'event-adapter-required')
      .map(([k]) => k),
    ['liquidation', 'basis', 'spread'],
  )
})
