import { createHash } from 'node:crypto'
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve, isAbsolute } from 'node:path'
import { parseArgs } from 'node:util'

import { en, type Messages } from '../../src/i18n/en'
import { zh } from '../../src/i18n/zh'
import {
  buildAnalyticsReport,
  HORIZON_MS,
  type SignalSample,
  type OutcomeHorizon,
} from '../../src/utils/signalAnalytics'
import {
  replayDecision,
  SIGNAL_RULE_VERSION,
} from '../../src/utils/signalDecision'

import { archiveContract } from './contract'
import { openArchive } from './reader'
import { replayArchive } from './replay'

function ms(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
    throw Error('Expected non-negative integer milliseconds')
  return Number(value)
}

function utc(value: string | undefined, fallback: number) {
  if (value === undefined) return fallback
  if (
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString() !== value.replace('Z', '.000Z')
  )
    throw Error('Expected UTC timestamp YYYY-MM-DDTHH:mm:ssZ')
  return Date.parse(value)
}

// Grid proximity is descriptive only. The P1 detector is replayed independently.
export function compareP1(
  records: SignalSample[],
  samples: SignalSample[],
  messages: Messages,
  from: number,
  to: number,
) {
  const hits = new Map(samples.map((s) => [s.instId + '@' + s.at, s]))
  const summary = {
    live: 0,
    unavailable: 0,
    reproduced: 0,
    changed: 0,
    sameGrid: 0,
    sameDirection: 0,
  }
  for (const row of records) {
    if (
      row.source !== 'live' ||
      !Number.isSafeInteger(row.at) ||
      row.at < from ||
      row.at >= to
    )
      continue
    summary.live++
    const flag = replayDecision(row, messages)
    if (flag === undefined) summary.unavailable++
    else if (
      flag &&
      flag.direction === row.direction &&
      flag.tier === row.tier &&
      flag.regime === row.regime &&
      JSON.stringify(flag.reasons.map((r) => r.kind)) ===
        JSON.stringify(row.kinds)
    )
      summary.reproduced++
    else summary.changed++
    const hit = hits.get(
      row.instId + '@' + (Math.floor(row.at / 300000) + 1) * 300000,
    )
    if (hit) {
      summary.sameGrid++
      if (hit.direction === row.direction) summary.sameDirection++
    }
  }
  return summary
}

export async function archiveCli(args: string[]) {
  const string = { type: 'string' } as const
  const { values: v } = parseArgs({
    args,
    strict: true,
    options: {
      source: string,
      snapshot: string,
      sha256: string,
      from: string,
      to: string,
      'delay-ms': string,
      'lag-ms': string,
      mode: string,
      coverage: string,
      horizon: string,
      lang: string,
      symbols: string,
      p1: string,
      out: string,
    },
  })
  if (v.source !== 'archive' || !v.snapshot || !v.sha256)
    throw Error(
      'Supply --source archive --snapshot <manifest.json> --sha256 <trusted digest>',
    )
  const mode = v.mode ?? 'observed'
  const coverage = v.coverage ?? 'strict'
  const horizon = v.horizon ?? 'm15'
  if (mode !== 'historical' && mode !== 'observed') throw Error('Invalid mode')
  if ((mode === 'historical') !== (v['lag-ms'] !== undefined))
    throw Error('Specify --lag-ms only and always in historical mode')
  if (coverage !== 'available' && coverage !== 'strict')
    throw Error('Invalid coverage')
  if (!Object.hasOwn(HORIZON_MS, horizon)) throw Error('Invalid horizon')
  if (v.lang !== undefined && !['en', 'zh'].includes(v.lang))
    throw Error('Invalid lang')
  const messages = v.lang === 'en' ? en : zh
  const reader = await openArchive(v.snapshot, v.sha256)
  try {
    const m = reader.manifest
    const options = {
      fromMs: utc(v.from, m.from_ms),
      toMs: utc(v.to, m.to_ms),
      delayMs: ms(v['delay-ms'], 10_000),
      lagMs: mode === 'historical' ? ms(v['lag-ms'], 0) : undefined,
      symbols: v.symbols?.split(',').map((s) => s.trim().toUpperCase()),
      coverage,
      mode,
    } as const
    const result = await replayArchive(reader, messages, options)
    const h = horizon as OutcomeHorizon
    const report = buildAnalyticsReport(result.samples, h)
    const labels = { complete: 0, pending: 0, missing: 0 }
    for (const s of result.samples) {
      if (s.outcomes?.[h]) labels.complete++
      else if (s.entryMs + HORIZON_MS[h] > m.labels_until_ms) labels.pending++
      else labels.missing++
    }
    let comparison
    if (v.p1) {
      if (!statSync(v.p1).isFile() || statSync(v.p1).size > 128 * 1024 * 1024)
        throw Error('Expected local P1 export under 128 MiB')
      const { samples } = JSON.parse(readFileSync(v.p1, 'utf8'))
      if (!Array.isArray(samples))
        throw Error('Expected a P1 export with samples')
      comparison = compareP1(
        samples.filter((s) => Object.hasOwn(result.stats, s.instId)),
        result.samples,
        messages,
        options.fromMs,
        options.toMs,
      )
    }
    const digest = createHash('sha256')
      .update(
        JSON.stringify(
          result.samples.map(
            ({ at, instId, kinds, tier, direction, regime }) => [
              at,
              instId,
              kinds,
              tier,
              direction,
              regime,
            ],
          ),
        ),
      )
      .digest('hex')
    const output = {
      source: 'archive',
      provenance: m.source,
      archiveId: m.archive_id,
      snapshotId: m.snapshot_id,
      manifestSha256: v.sha256,
      cutoff: m.cutoff_seq,
      ruleVersion: SIGNAL_RULE_VERSION,
      profile:
        coverage === 'strict'
          ? archiveContract.profile
          : 'vigil-closed-5m-available-v1',
      options,
      horizon,
      decisionDigest: digest,
      labelPolicy: 'final-1m-next-open',
      labels,
      quality: reader.quality,
      ...result,
      report,
      comparison,
    }
    if (v.out) {
      const dest = resolve(v.out)
      const path = relative(dirname(resolve(v.snapshot)), dest)
      if (!isAbsolute(path) && !path.startsWith('../'))
        throw Error('Keep reports outside the snapshot')
      mkdirSync(dirname(dest), { recursive: true })
      const scratch = mkdtempSync(join(dirname(dest), '.archive-report-'))
      try {
        const staged = join(scratch, 'report.json')
        writeFileSync(staged, JSON.stringify(output, null, 2) + '\n', {
          flag: 'wx',
          flush: true,
        })
        linkSync(staged, dest)
      } finally {
        rmSync(scratch, { recursive: true, force: true })
      }
    }
    console.log(
      JSON.stringify(
        {
          ...output,
          samples: result.samples.length,
          report: report.overall,
          quality: undefined,
        },
        null,
        2,
      ),
    )
  } finally {
    reader.close()
  }
}
