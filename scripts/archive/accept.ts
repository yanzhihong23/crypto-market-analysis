// P2-D only. Run trusted producer CLIs as isolated processes. No shared database,
// no runtime imports from the producer, no cache, live data or network fallback.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { openArchive, type ArchiveFact } from './reader.ts'

const [repo, python] = process.argv.slice(2)
if (!repo || !python)
  throw Error(
    'Expected an isolated archive producer checkout and a Python executable with PyArrow',
  )
const root = resolve(repo)
const vigil = fileURLToPath(new URL('../../', import.meta.url))
const tmp = mkdtempSync(join(tmpdir(), 'p2-accept-'))
const opts = {
  cwd: tmp,
  encoding: 'utf8',
  timeout: 30000,
  env: { PATH: process.env.PATH, HOME: tmp, TMPDIR: tmp },
  stdio: 'pipe',
} as const
const producer = (script: string, ...args: string[]) =>
  execFileSync(
    resolve(python),
    ['-I', '-B', join(root, 'scripts', script), ...args],
    opts,
  ).trim()
const cli = (...args: string[]) =>
  JSON.parse(producer('market_archive.py', ...args))
const sha = (file: string) =>
  createHash('sha256').update(readFileSync(file)).digest('hex')
const key = (f: ArchiveFact) =>
  JSON.stringify([f.series_id, f.event_ms, f.subkey])
async function timeline() {
  const input = join(root, 'contracts/market-archive/v1/sample')
  const mirror = join(tmp, 'mirror'),
    store = join(tmp, 'catalog'),
    output = join(tmp, 'oi')
  assert.equal(cli('sync', input, mirror).copied, 1)
  assert.equal(cli('sync', input, mirror).copied, 0)
  cli('normalize', mirror, store)
  const digest = cli('export', store, output).manifest_sha256
  const reader = await openArchive(join(output, 'manifest.json'), digest)
  try {
    assert.equal(reader.manifest.source, 'synthetic')
    const changes = []
    for await (const c of reader.changes('observed')) changes.push(c)
    const times = [
      7000, 7999, 8000, 10000, 150000, 180000, 240000, 479999, 480000, 540000,
    ]
    const results = []
    for (const offset of times) {
      const at = 1704103800000 + offset
      const expected = cli('replay', store, '--decision-ms', String(at))
      const visible = new Map<string, ArchiveFact>()
      for (const { atMs, fact } of changes) {
        if (atMs > at) break
        if (fact.state === 'withdrawn') visible.delete(key(fact))
        else visible.set(key(fact), fact)
      }
      assert.deepEqual([...visible.values()], expected)
      results.push(expected[0]?.payload.oi ?? null)
    }
    assert.deepEqual(results, [
      null,
      null,
      '100',
      '100',
      '101',
      null,
      null,
      null,
      '102',
      '102',
    ])
    return { times, results }
  } finally {
    reader.close()
  }
}

function breakout() {
  const fixture = join(vigil, 'tests/fixtures/market-breakout-v1/manifest.json')
  const results = []
  for (const scenario of ['normal', 'rebuilt', 'delayed']) {
    const folder = join(tmp, scenario)
    const digest = producer(
      'market_archive_demo.py',
      folder,
      ...(scenario === 'delayed' ? ['--delayed'] : []),
    )
    const file = join(folder, 'manifest.json')
    if (scenario !== 'delayed')
      assert.equal(digest, sha(fixture), 'producer drift, review independently')
    function run(...args: string[]) {
      return JSON.parse(
        execFileSync(
          process.execPath,
          [
            '--experimental-transform-types',
            '--import',
            join(vigil, 'scripts/ts-resolve-hook.mjs'),
            '--import',
            'data:text/javascript,globalThis.fetch%3D()%3D%3E%7Bthrow%20Error(%22unexpected-network%22)%7D',
            join(vigil, 'scripts/backtest-signals.ts'),
            '--source',
            'archive',
            '--snapshot',
            file,
            '--sha256',
            digest,
            ...args,
          ],
          opts,
        ),
      )
    }
    const observed = run('--coverage', 'available')
    const historical = run(
      '--coverage',
      'available',
      '--mode',
      'historical',
      '--lag-ms',
      '0',
    )
    const strict = run('--coverage', 'strict')
    const n = scenario === 'delayed' ? 0 : 1
    for (const [report, expected] of [
      [observed, n],
      [historical, 1],
      [strict, 0],
    ] as const) {
      assert.equal(report.provenance, 'synthetic')
      assert.equal(report.samples, expected)
      assert.equal(report.labels.complete, expected)
      const stats = report.stats['TEST-USDT-SWAP']
      assert.deepEqual([stats.expected, stats.evaluated], [1, expected])
    }
    assert.equal(strict.stats['TEST-USDT-SWAP'].missing.board, 1)
    if (n) assert.equal(observed.decisionDigest, historical.decisionDigest)
    const broken = join(folder, 'facts/grid.jsonl.gz')
    const before = readFileSync(broken)
    writeFileSync(broken, before.subarray(0, -8))
    const dest = join(tmp, 'rejected.json')
    assert.throws(
      () => run('--out', dest),
      /unexpected end|integrity|compressed|gzip/i,
    )
    assert.throws(() => readFileSync(dest), { code: 'ENOENT' })
    results.push({
      scenario,
      manifest: digest,
      observed: observed.samples,
      historical: historical.samples,
      strict: strict.samples,
      digest: historical.decisionDigest,
    })
  }
  // Catch synchronized drift across all three runs as well as disagreement.
  for (const result of results)
    assert.equal(
      result.digest,
      '5899a153c1f1849e1def5fcee7219516a94076f95d09cef64d6b1b907b1c7214',
    )
  return results
}
try {
  console.log(
    JSON.stringify(
      { timeline: await timeline(), breakout: breakout() },
      null,
      2,
    ),
  )
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
