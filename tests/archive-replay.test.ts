import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { it, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'

import { compareP1 } from '../scripts/archive/cli.ts'
import { openArchive, type ArchiveReader } from '../scripts/archive/reader.ts'
import { replayArchive } from '../scripts/archive/replay.ts'
import { en } from '../src/i18n/en.ts'

const manifest = fileURLToPath(
  new URL('./fixtures/market-breakout-v1/manifest.json', import.meta.url),
)
// Generated through the archive producer's offline demo pipeline.
const sha = 'c079be222ad1c7ab9b779c6e454612a3dd8840723083b5e7f6b9f01f50d30715'
const id = 'TEST-USDT-SWAP'
const close = 1704181500000
const options = {
  fromMs: close - 300000,
  toMs: close,
  mode: 'observed',
  coverage: 'available',
  delayMs: 10000,
} as const
async function fixture(t: TestContext) {
  const r = await openArchive(manifest, sha)
  t.after(() => r.close())
  return r
}

it('replays the offline producer breakout with separate one-minute labels and a P1 audit', async (t) => {
  const reader = await fixture(t)
  const { samples, stats } = await replayArchive(reader, en, options)
  assert.equal(stats[id].coverage, 1)
  assert.equal(stats[id].missing.oi5m, 1)
  assert.equal(stats[id].eligibleByKind['open-interest'], 0)
  assert.equal(samples.length, 1)
  const [hit] = samples
  assert.deepEqual(hit.kinds, ['momentum', 'volatility', 'volume'])
  assert.equal(hit.at, close)
  assert.equal(hit.decisionMs, close + 10000)
  assert.equal(hit.entryMs, close + 60000)
  assert.equal(hit.triggerPrice, 102.8)
  assert.equal(hit.entryPrice, 103.01)
  assert.equal(hit.outcomes?.m15?.resolutionMs, 60000)
  assert.equal(hit.outcomes?.h4?.targetAt, hit.entryMs + 14400000)
  const row = { ...hit, at: close - 10, source: 'live' as const }
  const matched = compareP1(
    [row, hit, { ...row, ruleVersion: 'unknown' }],
    samples,
    en,
    close - 300000,
    close,
  )
  assert.deepEqual(matched, {
    live: 2,
    reproduced: 1,
    unavailable: 1,
    changed: 0,
    sameGrid: 2,
    sameDirection: 2,
  })
})

it('does not use late bars or fill a missing label minute; historical lag is explicit', async (t) => {
  const r = await fixture(t)
  const late: ArchiveReader = {
    ...r,
    async *changes(mode, lag) {
      for await (const change of r.changes(mode, lag)) {
        if (change.fact.event_ms === close + 120000) continue
        if (mode === 'observed' && change.fact.end_ms === close)
          yield { ...change, atMs: close + 15000 }
        else yield change
      }
    },
  }
  const observed = await replayArchive(late, en, options)
  assert.equal(observed.stats[id].evaluated, 0)
  assert.equal(observed.samples.length, 0)
  const historical = await replayArchive(late, en, {
    ...options,
    mode: 'historical',
    lagMs: 0,
  })
  assert.equal(historical.samples.length, 1)
  assert.equal(historical.samples[0].outcomes?.m15, undefined)
  const delayed = await replayArchive(late, en, {
    ...options,
    mode: 'historical',
    lagMs: 15000,
  })
  assert.equal(delayed.samples.length, 0)
})

it('rejects unqualified joint coverage, invalid windows and absent state warmup', async (t) => {
  const r = await fixture(t)
  const strict = await replayArchive(r, en, { ...options, coverage: 'strict' })
  assert.equal(strict.samples.length, 0)
  assert.equal(strict.stats[id].coverage, 0)
  assert.equal(strict.stats[id].missing.board, 1)
  await assert.rejects(
    replayArchive(r, en, { ...options, toMs: close + 1 }),
    /grid/,
  )
  await assert.rejects(
    replayArchive(r, en, { ...options, symbols: ['BTC-USDT-SWAP'] }),
    /Unknown/,
  )
  const cold: ArchiveReader = {
    ...r,
    async *changes(mode, lag) {
      for await (const x of r.changes(mode, lag)) {
        if (x.fact.end_ms > close - 301 * 300000) yield x
      }
    },
  }
  const coldRun = await replayArchive(cold, en, options)
  assert.equal(coldRun.stats[id].missing.stateWarmup, 1)
  assert.equal(coldRun.samples.length, 0)
})

it('keeps the archive CLI offline, rejects untrusted or incomplete input and refuses overwrite', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'p2-cli-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const out = join(dir, 'report.json')
  const run = (args: string[], injectWriteFailure = false) =>
    execFileSync(
      process.execPath,
      [
        '--experimental-transform-types',
        '--import',
        './scripts/ts-resolve-hook.mjs',
        '--import',
        'data:text/javascript,globalThis.fetch%3D()%3D%3E%7Bthrow%20Error(%22unexpected-network%22)%7D',
        ...(injectWriteFailure
          ? [
              '--import',
              'data:text/javascript,' +
                encodeURIComponent(`
                  import fs from 'node:fs'
                  import { syncBuiltinESMExports } from 'node:module'
                  const write = fs.writeFileSync
                  fs.writeFileSync = (file, data, options) => {
                    if (!String(file).endsWith('/report.json')) return write(file, data, options)
                    write(file, String(data).slice(0, 16), options)
                    throw Object.assign(new Error('simulated full disk'), { code: 'ENOSPC' })
                  }
                  syncBuiltinESMExports()
                `),
            ]
          : []),
        'scripts/backtest-signals.ts',
        '--source',
        'archive',
        '--snapshot',
        manifest,
        ...args,
      ],
      { encoding: 'utf8', stdio: 'pipe' },
    )
  const args = ['--sha256', sha, '--coverage', 'available', '--out', out]
  assert.throws(
    () => run(['--sha256', '0'.repeat(64)]),
    /digest|SHA|integrity/i,
  )
  assert.throws(() => run(['--mode', 'historical', '--sha256', sha]), /lag-ms/)
  assert.throws(() => run(args, true), /ENOSPC/)
  assert.throws(() => readFileSync(out), { code: 'ENOENT' })
  assert.deepEqual(readdirSync(dir), [])
  const first = JSON.parse(run(args))
  assert.equal(first.samples, 1)
  const saved = readFileSync(out, 'utf8')
  assert.equal(JSON.parse(saved).samples.length, 1)
  assert.throws(() => run(args), /EEXIST/)
  assert.equal(readFileSync(out, 'utf8'), saved)
  assert.deepEqual(readdirSync(dir), ['report.json'])
  assert.equal(
    JSON.parse(run(['--sha256', sha, '--coverage', 'available']))
      .decisionDigest,
    first.decisionDigest,
  )
})

// Build the remaining *logical* series after validation to exercise the strict
// eligibility gate, including non-midnight OI and a declared settlement clock.
it('admits a fully warmed strict panel and rejects a gap in only one required OI grid', async (t) => {
  const r = await fixture(t)
  const btc = 'BTC-USDT-SWAP'
  const series = [...r.series]
  const price = series.find((s) => s.dataset === 'candle5m')!
  const changes: import('../scripts/archive/reader.ts').ArchiveChange[] = []
  for await (const c of r.changes('observed')) changes.push(c)
  const prices = changes.filter((c) => c.fact.series_id === price.series_id)
  for (const symbol of [
    btc,
    ...Array.from({ length: 6 }, (_, i) => 'P' + i + '-USDT-SWAP'),
  ]) {
    const key = 'price-' + symbol
    series.push({
      ...price,
      subject: symbol,
      inst_ids: [symbol],
      benchmark: symbol === btc,
      series_id: key,
    })
    for (const c of prices)
      changes.push({ ...c, fact: { ...c.fact, series_id: key } })
  }
  const day = 86400000
  const grid = 300000
  const daily = Math.floor(close / day) * day
  function add(
    dataset: typeof price.dataset,
    inst: string,
    last: number,
    width: number,
    n: number,
    payload: Record<string, string | null>,
  ) {
    const sid = dataset + '-' + inst
    const event = dataset === 'settlement'
    const start = last - width * (n - 1)
    series.push({
      ...price,
      series_id: sid,
      subject: inst,
      inst_ids: [inst],
      dataset,
      interval: event ? '8h' : price.interval,
      from_ms: start - width,
      to_ms: event ? last + width : last,
    })
    for (let i = 0; i < n; i++) {
      const end = start + i * width
      changes.push({
        atMs: end,
        fact: {
          ...prices[0].fact,
          series_id: sid,
          event_ms: event ? end : end - width,
          end_ms: end,
          payload,
        },
      })
    }
  }
  for (const symbol of [btc, id])
    add('daily', symbol, daily, day, 120, prices[0].fact.payload!)
  const oi = { oi: '100', oiCcy: '10', oiUsd: '1000' }
  const shift = day / 3
  add(
    'dailyOi',
    id,
    Math.floor((close + shift) / day) * day - shift,
    day,
    100,
    oi,
  )
  add('settlement', id, Math.floor(close / shift) * shift, shift, 101, {
    fundingRate: '0.0001',
    realizedRate: null,
  })
  add('oi5m', id, close, grid, 108, oi)
  add('taker5m', id, close, grid, 107, { sellVol: '1', buyVol: '2' })
  for (const key of ['ratio5m', 'contractRatio5m', 'eliteRatio5m'] as const)
    add(key, id, close, grid, 107, { ratio: '1.2' })
  changes.sort((a, b) => a.atMs - b.atMs)
  const full: ArchiveReader = {
    ...r,
    series,
    async *changes(mode, lag) {
      if (mode === 'historical') yield* r.changes(mode, lag)
      else yield* changes
    },
  }
  const strict = { ...options, symbols: [id], coverage: 'strict' as const }
  const good = await replayArchive(full, en, strict)
  assert.equal(good.stats[id].evaluated, 1)
  assert.deepEqual(good.stats[id].missing, {})
  assert.equal(good.samples.length, 1)
  changes.splice(
    changes.findIndex(
      (c) => c.fact.series_id === 'oi5m-' + id && c.fact.end_ms === close,
    ),
    1,
  )
  const gap = await replayArchive(full, en, strict)
  assert.deepEqual(gap.stats[id].missing, { oi5m: 1 })
  assert.equal(gap.stats[id].evaluated, 0)
  assert.equal(gap.samples.length, 0)
})
