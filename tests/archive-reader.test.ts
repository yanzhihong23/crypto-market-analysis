import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'

import { archiveContract } from '../scripts/archive/contract.ts'
import {
  openArchive,
  type ArchiveFact,
  type ArchiveManifest,
  type ArchiveSeries,
  type ArchiveQuality,
} from '../scripts/archive/reader.ts'

const fixture = fileURLToPath(
  new URL('./fixtures/market-archive-v1/', import.meta.url),
)
const t0 = Date.parse('2024-01-01T10:10:00Z')
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex')

async function collect<T>(iter: AsyncIterable<T>) {
  const output: T[] = []
  for await (const item of iter) output.push(item)
  return output
}

function sample(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'archive-offline-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  cpSync(fixture, root, { recursive: true })
  const path = join(root, 'manifest.json')
  const m: ArchiveManifest = JSON.parse(readFileSync(path, 'utf8'))
  function rows<T>(name: string): T[] {
    return gunzipSync(readFileSync(join(root, name)))
      .toString()
      .trim()
      .split('\n')
      .map((x) => JSON.parse(x))
  }
  function replace(name: string, value: unknown) {
    const lines = name.endsWith('.gz')
    assert(!lines || Array.isArray(value))
    const data = lines
      ? gzipSync(
          (value as unknown[]).map((row) => JSON.stringify(row)).join('\n') +
            '\n',
        )
      : Buffer.from(JSON.stringify(value))
    const entry = {
      path: name,
      bytes: data.length,
      rows: Array.isArray(value) ? value.length : 1,
      sha256: sha(data),
    }
    m.files = m.files.filter((f) => f.path !== name).concat(entry)
    writeFileSync(join(root, name), data)
  }
  async function open() {
    const body = Buffer.from(JSON.stringify(m))
    writeFileSync(path, body)
    const reader = await openArchive(path, sha(body))
    t.after(() => reader.close())
    return reader
  }
  return {
    m,
    root,
    open,
    replace,
    facts: rows<ArchiveFact>('facts/oi.jsonl.gz'),
    barriers: rows<{ visible_seq: string; published_ms: number }>(
      'barriers.jsonl.gz',
    ),
    series: JSON.parse(
      readFileSync(join(root, 'series.json'), 'utf8'),
    ) as ArchiveSeries[],
    quality: JSON.parse(
      readFileSync(join(root, 'quality.json'), 'utf8'),
    ) as ArchiveQuality,
  }
}

it('streams the pinned large-sequence fixture using completed barriers; historical needs explicit lag', async (t) => {
  const reader = await openArchive(
    join(fixture, 'manifest.json'),
    archiveContract.sampleSha256,
  )
  t.after(() => reader.close())
  const events = await collect(reader.changes('observed'))
  assert.deepEqual(
    events.map((c) => [c.atMs - t0, c.fact.payload?.oi ?? null]),
    [
      [8000, '100'],
      [120000, '101'],
      [180000, null],
      [480000, '102'],
    ],
  )
  await assert.rejects(collect(reader.changes('historical')), /lagMs/)
  const final = await collect(reader.changes('historical', 1500))
  assert.deepEqual(
    final.map((c) => [c.atMs - t0, c.fact.payload?.oi]),
    [[1500, '102']],
  )
})

it('retains the verified snapshot after disk changes, including final withdrawals', async (t) => {
  const { root, open, facts, replace, quality } = sample(t)
  Object.assign(quality.series[0], { complete: 0, revisions: 2 })
  replace('quality.json', quality)
  replace('facts/oi.jsonl.gz', facts.slice(0, 3))
  const reader = await open()
  rmSync(join(root, 'facts'), { recursive: true })
  assert.deepEqual(await collect(reader.changes('historical', 0)), [])
  const observed = await collect(reader.changes('observed'))
  assert.equal(observed.at(-1)?.fact.state, 'withdrawn')
})

it('merges shards by effective publication and prevents a stale revision from undoing a correction', async (t) => {
  const { open, facts, barriers, replace, quality } = sample(t)
  quality.series[0].on_time = 0
  replace('quality.json', quality)
  facts[0].usable_ms = t0 + 130000
  barriers[3].published_ms = barriers[4].published_ms
  replace('barriers.jsonl.gz', barriers)
  replace('facts/oi.jsonl.gz', [facts[0], facts[2]])
  replace('facts/second.jsonl.gz', [facts[1], facts[3]])
  const changes = await collect((await open()).changes('observed'))
  assert.deepEqual(
    changes.map((c) => [c.atMs - t0, c.fact.payload?.oi]),
    [
      [120000, '101'],
      [480000, '102'],
    ],
  )
})

it('does not accept external paths, links, broken gzip files, or untrusted hashes', async (t) => {
  await assert.rejects(
    openArchive(join(fixture, 'manifest.json'), '0'.repeat(64)),
    /digest/,
  )
  const traversal = sample(t)
  traversal.m.files[0].path = '../series.json'
  await assert.rejects(traversal.open(), /format/)
  const link = sample(t)
  renameSync(join(link.root, 'facts'), join(link.root, 'data'))
  symlinkSync('data', join(link.root, 'facts'), 'dir')
  await assert.rejects(link.open(), /symlink/)
  const linkedFile = sample(t)
  const file = join(linkedFile.root, 'series.json')
  rmSync(file)
  symlinkSync(join(fixture, 'series.json'), file)
  await assert.rejects(linkedFile.open(), /regular file/)
  const truncated = sample(t)
  writeFileSync(
    join(truncated.root, 'facts/oi.jsonl.gz'),
    Buffer.from([31, 139, 8]),
  )
  await assert.rejects(truncated.open())
  const oversized = sample(t)
  oversized.replace('facts/oi.jsonl.gz', ['A'.repeat(65536)])
  await assert.rejects(oversized.open(), /limit|long/)
})

it('rejects inconsistent manifests and quality before reporting any observations', async (t) => {
  const missing = sample(t)
  missing.m.files = missing.m.files.filter(
    (f) => f.path !== 'barriers.jsonl.gz',
  )
  await assert.rejects(missing.open(), /barriers/)
  const order = sample(t)
  order.barriers[3].visible_seq = '1'
  order.replace('barriers.jsonl.gz', order.barriers)
  await assert.rejects(order.open(), /barrier/)
  const wrong = sample(t)
  wrong.series[0].unit = 'USD'
  wrong.replace('series.json', wrong.series)
  await assert.rejects(wrong.open(), /series metadata/)
  const outside = sample(t)
  outside.m.warmup_from_ms++
  outside.m.from_ms++
  await assert.rejects(outside.open(), /outside snapshot/)
  const quality = sample(t)
  quality.quality.series[0].on_time = 2
  quality.replace('quality.json', quality.quality)
  await assert.rejects(quality.open(), /quality/)
  const rows = sample(t)
  rows.m.files.find((f) => f.path === 'facts/oi.jsonl.gz')!.rows++
  await assert.rejects(rows.open(), /integrity/)
  const duplicate = sample(t)
  duplicate.replace('facts/second.jsonl.gz', duplicate.facts.slice(0, 1))
  await assert.rejects(duplicate.open(), /UNIQUE/)
})

it('rejects bad revisions even with fresh checksums', async (t) => {
  for (const patch of [
    { seq: '9007199254740997' },
    { seq: '9007199254740993e0' },
    { origin: 'legacy' },
    { series_id: 'missing' },
    { payload: { oi: '', oiUsd: '2', oiCcy: '3' } },
    { state: 'withdrawn' },
    { usable_ms: t0 - 1 },
    { extra: 1 },
  ]) {
    const s = sample(t)
    Object.assign(s.facts[0], patch)
    s.replace('facts/oi.jsonl.gz', s.facts)
    await assert.rejects(s.open(), /Archive:/)
  }
})

it('keeps settlement times as events and validates candle prices, units and close status', async (t) => {
  const settlement = sample(t)
  Object.assign(settlement.series[0], {
    dataset: 'settlement',
    unit: 'rate',
    interval: '4h',
    to_ms: settlement.series[0].from_ms + 14400000,
    time_semantics: 'event',
  })
  Object.assign(settlement.quality.series[0], { on_time: 0, revisions: 0 })
  settlement.replace('quality.json', settlement.quality)
  settlement.replace('series.json', settlement.series)
  const first = settlement.facts[0]
  settlement.replace('facts/oi.jsonl.gz', [
    {
      ...first,
      end_ms: first.event_ms,
      payload: { fundingRate: '-0.001', realizedRate: null },
    },
  ])
  const changes = await collect(
    (await settlement.open()).changes('historical', 0),
  )
  assert.equal(changes[0].atMs, first.event_ms)
  assert.equal(changes[0].fact.payload?.fundingRate, '-0.001')

  for (const patch of [
    { high: '2' },
    { confirm: '0' },
    { volumeQuote: '-1' },
    { volumeCcy: null },
  ]) {
    const s = sample(t)
    Object.assign(s.series[0], {
      dataset: 'candle5m',
      unit: 'price,contracts,coin,quote',
    })
    s.replace('series.json', s.series)
    s.replace('facts/oi.jsonl.gz', [
      {
        ...first,
        payload: {
          open: '1',
          high: '3',
          low: '1',
          close: '3',
          volume: '1',
          volumeCcy: '1',
          volumeQuote: '2',
          confirm: '1',
          ...patch,
        },
      },
    ])
    await assert.rejects(s.open(), /Archive:/)
  }
})

it('rejects contradictory coverage counters even after recomputing every file digest', async (t) => {
  for (const patch of [
    { complete: 0 },
    { on_time: 0 },
    { revisions: 4 },
    { expected: 2 },
  ]) {
    const s = sample(t)
    Object.assign(s.quality.series[0], patch)
    s.replace('quality.json', s.quality)
    await assert.rejects(s.open(), /quality/)
  }
})

it('rejects a pre-close receipt or a publication barrier before the batch record', async (t) => {
  const receipt = sample(t)
  receipt.facts[0].received_ms = t0 - 1
  receipt.replace('facts/oi.jsonl.gz', receipt.facts)
  await assert.rejects(receipt.open(), /availability/)
  const barrier = sample(t)
  barrier.barriers[1].published_ms = t0 + 1000
  barrier.replace('barriers.jsonl.gz', barrier.barriers)
  await assert.rejects(barrier.open(), /barrier/)
})
